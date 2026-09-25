/*
 * nimbus-agent — guest side of the Nimbus desktop <-> Linux bridge.
 *
 * The agent runs as root inside the Alpine guest and talks to the browser
 * over a serial port using a line based protocol. Every message is one line
 * of space separated fields terminated by '\n'; free-form payloads are
 * base64 encoded so the channel stays 8-bit clean. An empty payload is sent
 * as "-" so that every field is present.
 *
 * Host -> guest
 *   hello                                   handshake, answered with "ready"
 *   time <unix-ms>                          set the system clock
 *   pty <id> <cols> <rows> <user> <b64 cwd>  start a login shell in a PTY
 *   exec <id> <user> <b64 cwd> <b64 cmd>     run "sh -c cmd" with pipes
 *   in <id> <b64 data>                      write to a session's stdin
 *   eof <id>                                close a session's stdin
 *   resize <id> <cols> <rows>               resize a PTY session
 *   kill <id> <signal>                      signal a session's process group
 *   signal <pid> <signal>                   signal an arbitrary process
 *   stats <req>                             system and process statistics
 *   ping <req>                              liveness check, answered by pong
 *   reset                                   hang up every session (new desktop)
 *
 * Guest -> host
 *   ready <version>
 *   out <id> <b64 data>                     stdout / PTY output
 *   err <id> <b64 data>                     stderr (exec sessions only)
 *   exit <id> <status>                      exit code, or 128+signal
 *   stats <req> <b64 json>
 *   pong <req>
 *   error <id> <b64 message>
 */
#define _GNU_SOURCE
#include <ctype.h>
#include <dirent.h>
#include <errno.h>
#include <fcntl.h>
#include <grp.h>
#include <poll.h>
#include <pty.h>
#include <signal.h>
#include <stdarg.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/ioctl.h>
#include <sys/stat.h>
#include <sys/time.h>
#include <sys/types.h>
#include <sys/utsname.h>
#include <sys/wait.h>
#include <termios.h>
#include <time.h>
#include <unistd.h>

#define AGENT_VERSION "1"
#define MAX_SESSIONS 64
#define LINE_MAX_LEN (256 * 1024)
#define READ_CHUNK 4096

/* ------------------------------------------------------------------------ */
/* Small utilities                                                          */
/* ------------------------------------------------------------------------ */

static int chan_fd = -1;

static void die(const char *fmt, ...)
{
    va_list ap;
    va_start(ap, fmt);
    fprintf(stderr, "nimbus-agent: ");
    vfprintf(stderr, fmt, ap);
    fprintf(stderr, "\n");
    va_end(ap);
    exit(1);
}

typedef struct {
    char *data;
    size_t len;
    size_t cap;
} buf_t;

static void buf_reserve(buf_t *b, size_t extra)
{
    if (b->len + extra + 1 <= b->cap)
        return;
    size_t cap = b->cap ? b->cap : 256;
    while (cap < b->len + extra + 1)
        cap *= 2;
    char *p = realloc(b->data, cap);
    if (!p)
        die("out of memory");
    b->data = p;
    b->cap = cap;
}

static void buf_append(buf_t *b, const char *s, size_t n)
{
    buf_reserve(b, n);
    memcpy(b->data + b->len, s, n);
    b->len += n;
    b->data[b->len] = 0;
}

static void buf_puts(buf_t *b, const char *s) { buf_append(b, s, strlen(s)); }

static void buf_printf(buf_t *b, const char *fmt, ...)
{
    va_list ap;
    va_start(ap, fmt);
    int n = vsnprintf(NULL, 0, fmt, ap);
    va_end(ap);
    if (n < 0)
        return;
    buf_reserve(b, (size_t)n);
    va_start(ap, fmt);
    vsnprintf(b->data + b->len, (size_t)n + 1, fmt, ap);
    va_end(ap);
    b->len += (size_t)n;
}

/* JSON string literal with escaping. */
static void buf_json_str(buf_t *b, const char *s)
{
    buf_puts(b, "\"");
    for (; *s; s++) {
        unsigned char c = (unsigned char)*s;
        if (c == '"' || c == '\\') {
            char esc[3] = {'\\', (char)c, 0};
            buf_puts(b, esc);
        } else if (c < 0x20) {
            buf_printf(b, "\\u%04x", c);
        } else {
            buf_append(b, (const char *)&c, 1);
        }
    }
    buf_puts(b, "\"");
}

static const char b64_chars[] =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

static void b64_encode(buf_t *out, const unsigned char *in, size_t n)
{
    buf_reserve(out, (n + 2) / 3 * 4);
    char *o = out->data + out->len;
    size_t i = 0;
    for (; i + 2 < n; i += 3) {
        uint32_t v = (uint32_t)in[i] << 16 | (uint32_t)in[i + 1] << 8 | in[i + 2];
        *o++ = b64_chars[v >> 18 & 63];
        *o++ = b64_chars[v >> 12 & 63];
        *o++ = b64_chars[v >> 6 & 63];
        *o++ = b64_chars[v & 63];
    }
    if (i < n) {
        uint32_t v = (uint32_t)in[i] << 16;
        if (i + 1 < n)
            v |= (uint32_t)in[i + 1] << 8;
        *o++ = b64_chars[v >> 18 & 63];
        *o++ = b64_chars[v >> 12 & 63];
        *o++ = i + 1 < n ? b64_chars[v >> 6 & 63] : '=';
        *o++ = '=';
    }
    out->len = (size_t)(o - out->data);
    out->data[out->len] = 0;
}

static int b64_value(int c)
{
    if (c >= 'A' && c <= 'Z')
        return c - 'A';
    if (c >= 'a' && c <= 'z')
        return c - 'a' + 26;
    if (c >= '0' && c <= '9')
        return c - '0' + 52;
    if (c == '+')
        return 62;
    if (c == '/')
        return 63;
    return -1;
}

/* Decodes in place-safe into a freshly allocated buffer. Returns length. */
static size_t b64_decode(const char *in, unsigned char **out)
{
    size_t n = strlen(in);
    unsigned char *o = malloc(n / 4 * 3 + 4);
    if (!o)
        die("out of memory");
    size_t len = 0;
    uint32_t acc = 0;
    int bits = 0;
    for (size_t i = 0; i < n; i++) {
        int v = b64_value((unsigned char)in[i]);
        if (v < 0)
            continue;
        acc = acc << 6 | (uint32_t)v;
        bits += 6;
        if (bits >= 8) {
            bits -= 8;
            o[len++] = (unsigned char)(acc >> bits & 0xff);
        }
    }
    o[len] = 0;
    *out = o;
    return len;
}

static char *b64_decode_str(const char *in)
{
    unsigned char *out;
    b64_decode(in, &out);
    return (char *)out;
}

/* ------------------------------------------------------------------------ */
/* Channel output                                                           */
/* ------------------------------------------------------------------------ */

static void write_all(int fd, const char *p, size_t n)
{
    while (n > 0) {
        ssize_t w = write(fd, p, n);
        if (w < 0) {
            if (errno == EINTR)
                continue;
            if (errno == EAGAIN) {
                struct pollfd pfd = {.fd = fd, .events = POLLOUT};
                poll(&pfd, 1, 100);
                continue;
            }
            return;
        }
        p += w;
        n -= (size_t)w;
    }
}

static void send_line(buf_t *line)
{
    buf_append(line, "\n", 1);
    write_all(chan_fd, line->data, line->len);
    line->len = 0;
}

static void send_simple(const char *fmt, ...)
{
    buf_t line = {0};
    va_list ap;
    va_start(ap, fmt);
    int n = vsnprintf(NULL, 0, fmt, ap);
    va_end(ap);
    buf_reserve(&line, (size_t)n);
    va_start(ap, fmt);
    vsnprintf(line.data, (size_t)n + 1, fmt, ap);
    va_end(ap);
    line.len = (size_t)n;
    send_line(&line);
    free(line.data);
}

static void send_payload(const char *kind, const char *id, const unsigned char *data, size_t n)
{
    buf_t line = {0};
    buf_printf(&line, "%s %s ", kind, id);
    b64_encode(&line, data, n);
    send_line(&line);
    free(line.data);
}

static void send_error(const char *id, const char *fmt, ...)
{
    char msg[512];
    va_list ap;
    va_start(ap, fmt);
    vsnprintf(msg, sizeof msg, fmt, ap);
    va_end(ap);
    send_payload("error", id, (const unsigned char *)msg, strlen(msg));
}

/* ------------------------------------------------------------------------ */
/* Users                                                                    */
/* ------------------------------------------------------------------------ */

typedef struct {
    uid_t uid;
    gid_t gid;
    char name[64];
    char home[256];
    char shell[256];
} user_t;

/* Static binaries cannot rely on NSS, so /etc/passwd is parsed directly. */
static int lookup_user(const char *name, user_t *u)
{
    FILE *f = fopen("/etc/passwd", "r");
    if (!f)
        return -1;
    char line[1024];
    int found = -1;
    while (fgets(line, sizeof line, f)) {
        char *fields[7];
        char *p = line;
        int i;
        for (i = 0; i < 7; i++) {
            fields[i] = p;
            char *sep = strchr(p, i == 6 ? '\n' : ':');
            if (!sep) {
                if (i == 6)
                    break;
                goto next;
            }
            *sep = 0;
            p = sep + 1;
        }
        if (strcmp(fields[0], name) == 0) {
            snprintf(u->name, sizeof u->name, "%s", fields[0]);
            u->uid = (uid_t)atoi(fields[2]);
            u->gid = (gid_t)atoi(fields[3]);
            snprintf(u->home, sizeof u->home, "%s", fields[5]);
            snprintf(u->shell, sizeof u->shell, "%s", fields[6][0] ? fields[6] : "/bin/sh");
            found = 0;
            break;
        }
    next:;
    }
    fclose(f);
    return found;
}

/* Supplementary groups from /etc/group. */
static void apply_groups(const user_t *u)
{
    gid_t groups[64];
    int n = 0;
    groups[n++] = u->gid;
    FILE *f = fopen("/etc/group", "r");
    if (f) {
        char line[4096];
        while (fgets(line, sizeof line, f) && n < 64) {
            line[strcspn(line, "\n")] = 0;
            char *name = strtok(line, ":");
            strtok(NULL, ":");
            char *gid = strtok(NULL, ":");
            char *members = strtok(NULL, ":");
            (void)name;
            if (!gid || !members)
                continue;
            for (char *m = strtok(members, ","); m; m = strtok(NULL, ",")) {
                if (strcmp(m, u->name) == 0) {
                    groups[n++] = (gid_t)atoi(gid);
                    break;
                }
            }
        }
        fclose(f);
    }
    setgroups((size_t)n, groups);
}

/* Runs in the child after fork: drop privileges and prepare the env. */
static void become_user(const user_t *u, const char *cwd)
{
    apply_groups(u);
    if (setgid(u->gid) != 0 || setuid(u->uid) != 0) {
        perror("nimbus-agent: cannot switch user");
        _exit(126);
    }
    clearenv();
    setenv("HOME", u->home, 1);
    setenv("USER", u->name, 1);
    setenv("LOGNAME", u->name, 1);
    setenv("SHELL", u->shell, 1);
    setenv("PATH", u->uid == 0 ? "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
                               : "/usr/local/bin:/usr/bin:/bin:/usr/local/sbin:/usr/sbin:/sbin",
           1);
    setenv("LANG", "C.UTF-8", 1);
    setenv("TERM", "xterm-256color", 1);
    setenv("COLORTERM", "truecolor", 1);
    setenv("NIMBUS", "1", 1);
    if (!cwd || !*cwd || chdir(cwd) != 0) {
        if (chdir(u->home) != 0 && chdir("/") != 0)
            _exit(126);
    }
}

/* ------------------------------------------------------------------------ */
/* Sessions                                                                 */
/* ------------------------------------------------------------------------ */

typedef struct {
    int used;
    char id[32];
    pid_t pid;
    int is_pty;
    int in_fd;  /* PTY master or stdin pipe */
    int out_fd; /* PTY master or stdout pipe */
    int err_fd; /* stderr pipe or -1 */
    int exited;
    int status;
} session_t;

static session_t sessions[MAX_SESSIONS];

static session_t *find_session(const char *id)
{
    for (int i = 0; i < MAX_SESSIONS; i++)
        if (sessions[i].used && strcmp(sessions[i].id, id) == 0)
            return &sessions[i];
    return NULL;
}

static session_t *new_session(const char *id)
{
    if (find_session(id))
        return NULL;
    for (int i = 0; i < MAX_SESSIONS; i++) {
        if (!sessions[i].used) {
            memset(&sessions[i], 0, sizeof sessions[i]);
            sessions[i].used = 1;
            snprintf(sessions[i].id, sizeof sessions[i].id, "%s", id);
            sessions[i].in_fd = sessions[i].out_fd = sessions[i].err_fd = -1;
            return &sessions[i];
        }
    }
    return NULL;
}

static void close_fd(int *fd)
{
    if (*fd >= 0)
        close(*fd);
    *fd = -1;
}

static void finish_session(session_t *s)
{
    /* Only report the exit once all output has been drained. */
    if (!s->exited || s->out_fd >= 0 || s->err_fd >= 0)
        return;
    int code = WIFEXITED(s->status) ? WEXITSTATUS(s->status)
               : WIFSIGNALED(s->status) ? 128 + WTERMSIG(s->status)
                                        : 1;
    send_simple("exit %s %d", s->id, code);
    if (s->is_pty)
        s->in_fd = -1; /* same descriptor as out_fd, already closed */
    close_fd(&s->in_fd);
    s->used = 0;
}

static void set_nonblock(int fd)
{
    int flags = fcntl(fd, F_GETFL);
    fcntl(fd, F_SETFL, flags | O_NONBLOCK);
}

static void cmd_pty(char **argv, int argc)
{
    if (argc < 6)
        return;
    const char *id = argv[1];
    user_t u;
    if (lookup_user(argv[4], &u) != 0) {
        send_error(id, "unknown user %s", argv[4]);
        send_simple("exit %s 127", id);
        return;
    }
    session_t *s = new_session(id);
    if (!s) {
        send_error(id, "cannot allocate session");
        send_simple("exit %s 127", id);
        return;
    }
    char *cwd = b64_decode_str(argv[5]);
    struct winsize ws = {.ws_col = (unsigned short)atoi(argv[2]),
                         .ws_row = (unsigned short)atoi(argv[3])};
    int master;
    pid_t pid = forkpty(&master, NULL, NULL, &ws);
    if (pid < 0) {
        send_error(id, "forkpty failed: %s", strerror(errno));
        send_simple("exit %s 127", id);
        s->used = 0;
        free(cwd);
        return;
    }
    if (pid == 0) {
        become_user(&u, cwd);
        const char *base = strrchr(u.shell, '/');
        char argv0[272];
        snprintf(argv0, sizeof argv0, "-%s", base ? base + 1 : u.shell);
        execl(u.shell, argv0, (char *)NULL);
        execl("/bin/sh", "-sh", (char *)NULL);
        _exit(127);
    }
    free(cwd);
    set_nonblock(master);
    s->pid = pid;
    s->is_pty = 1;
    s->in_fd = s->out_fd = master;
}

static void cmd_exec(char **argv, int argc)
{
    if (argc < 5)
        return;
    const char *id = argv[1];
    user_t u;
    if (lookup_user(argv[2], &u) != 0) {
        send_error(id, "unknown user %s", argv[2]);
        send_simple("exit %s 127", id);
        return;
    }
    session_t *s = new_session(id);
    if (!s) {
        send_error(id, "cannot allocate session");
        send_simple("exit %s 127", id);
        return;
    }
    int in[2], out[2], err[2];
    if (pipe(in) || pipe(out) || pipe(err)) {
        send_error(id, "pipe failed: %s", strerror(errno));
        send_simple("exit %s 127", id);
        s->used = 0;
        return;
    }
    char *cwd = b64_decode_str(argv[3]);
    char *cmd = b64_decode_str(argv[4]);
    pid_t pid = fork();
    if (pid == 0) {
        setsid();
        dup2(in[0], 0);
        dup2(out[1], 1);
        dup2(err[1], 2);
        for (int fd = 3; fd < 1024; fd++)
            close(fd);
        become_user(&u, cwd);
        execl("/bin/sh", "sh", "-c", cmd, (char *)NULL);
        _exit(127);
    }
    free(cwd);
    free(cmd);
    close(in[0]);
    close(out[1]);
    close(err[1]);
    if (pid < 0) {
        close(in[1]);
        close(out[0]);
        close(err[0]);
        send_error(id, "fork failed: %s", strerror(errno));
        send_simple("exit %s 127", id);
        s->used = 0;
        return;
    }
    set_nonblock(in[1]);
    set_nonblock(out[0]);
    set_nonblock(err[0]);
    s->pid = pid;
    s->in_fd = in[1];
    s->out_fd = out[0];
    s->err_fd = err[0];
}

static void cmd_in(char **argv, int argc)
{
    if (argc < 3)
        return;
    session_t *s = find_session(argv[1]);
    if (!s || s->in_fd < 0)
        return;
    unsigned char *data;
    size_t n = b64_decode(argv[2], &data);
    write_all(s->in_fd, (const char *)data, n);
    free(data);
}

static void cmd_eof(char **argv, int argc)
{
    if (argc < 2)
        return;
    session_t *s = find_session(argv[1]);
    if (!s)
        return;
    if (s->is_pty) {
        write_all(s->in_fd, "\004", 1);
    } else {
        close_fd(&s->in_fd);
    }
}

static void cmd_resize(char **argv, int argc)
{
    if (argc < 4)
        return;
    session_t *s = find_session(argv[1]);
    if (!s || !s->is_pty)
        return;
    struct winsize ws = {.ws_col = (unsigned short)atoi(argv[2]),
                         .ws_row = (unsigned short)atoi(argv[3])};
    ioctl(s->out_fd, TIOCSWINSZ, &ws);
}

static void cmd_kill(char **argv, int argc)
{
    if (argc < 3)
        return;
    session_t *s = find_session(argv[1]);
    if (!s || s->exited)
        return;
    int sig = atoi(argv[2]);
    if (kill(-s->pid, sig) != 0)
        kill(s->pid, sig);
}

static void cmd_signal(char **argv, int argc)
{
    if (argc < 3)
        return;
    pid_t pid = (pid_t)atoi(argv[1]);
    if (pid <= 1 || pid == getpid())
        return;
    kill(pid, atoi(argv[2]));
}

/* A new desktop instance attached (for example after a page reload restored
 * a saved machine): sessions from the previous one have no owner anymore. */
static void cmd_reset(void)
{
    for (int i = 0; i < MAX_SESSIONS; i++) {
        session_t *s = &sessions[i];
        if (!s->used)
            continue;
        if (!s->exited && kill(-s->pid, SIGHUP) != 0)
            kill(s->pid, SIGHUP);
        if (s->is_pty)
            s->in_fd = -1;
        close_fd(&s->in_fd);
        close_fd(&s->out_fd);
        close_fd(&s->err_fd);
        s->used = 0;
    }
}

static void cmd_time(char **argv, int argc)
{
    if (argc < 2)
        return;
    long long ms = atoll(argv[1]);
    struct timeval tv = {.tv_sec = (time_t)(ms / 1000), .tv_usec = (suseconds_t)(ms % 1000) * 1000};
    settimeofday(&tv, NULL);
}

/* ------------------------------------------------------------------------ */
/* Statistics                                                               */
/* ------------------------------------------------------------------------ */

static char *read_file(const char *path, size_t *len_out)
{
    int fd = open(path, O_RDONLY);
    if (fd < 0)
        return NULL;
    buf_t b = {0};
    char tmp[4096];
    ssize_t n;
    while ((n = read(fd, tmp, sizeof tmp)) > 0)
        buf_append(&b, tmp, (size_t)n);
    close(fd);
    if (!b.data)
        buf_append(&b, "", 0);
    if (len_out)
        *len_out = b.len;
    return b.data;
}

static unsigned long long meminfo_value(const char *meminfo, const char *key)
{
    const char *p = strstr(meminfo, key);
    if (!p)
        return 0;
    p += strlen(key);
    while (*p == ' ' || *p == ':')
        p++;
    return strtoull(p, NULL, 10) * 1024ULL;
}

static const char *username_for_uid(uid_t uid, char *out, size_t cap)
{
    FILE *f = fopen("/etc/passwd", "r");
    snprintf(out, cap, "%u", (unsigned)uid);
    if (!f)
        return out;
    char line[1024];
    while (fgets(line, sizeof line, f)) {
        char *name = strtok(line, ":");
        strtok(NULL, ":");
        char *id = strtok(NULL, ":");
        if (name && id && (uid_t)atoi(id) == uid) {
            snprintf(out, cap, "%s", name);
            break;
        }
    }
    fclose(f);
    return out;
}

static void append_process(buf_t *b, const char *pid, int *first)
{
    char path[320];
    snprintf(path, sizeof path, "/proc/%s/stat", pid);
    char *stat = read_file(path, NULL);
    if (!stat)
        return;
    /* comm may contain spaces and parentheses: use the last ')' */
    char *lp = strchr(stat, '(');
    char *rp = strrchr(stat, ')');
    if (!lp || !rp) {
        free(stat);
        return;
    }
    *rp = 0;
    const char *comm = lp + 1;
    char state = 0;
    long ppid = 0, nice = 0, threads = 0;
    unsigned long long utime = 0, stime = 0, starttime = 0, vsize = 0;
    long rss = 0;
    /* fields after comm start at field 3 (state) */
    sscanf(rp + 2,
           "%c %ld %*d %*d %*d %*d %*u %*u %*u %*u %*u %llu %llu %*d %*d %*d %ld %ld %*d %llu "
           "%llu %ld",
           &state, &ppid, &utime, &stime, &nice, &threads, &starttime, &vsize, &rss);

    snprintf(path, sizeof path, "/proc/%s/status", pid);
    char *status = read_file(path, NULL);
    uid_t uid = 0;
    if (status) {
        char *u = strstr(status, "\nUid:");
        if (u)
            uid = (uid_t)strtoul(u + 5, NULL, 10);
    }

    snprintf(path, sizeof path, "/proc/%s/cmdline", pid);
    size_t cmdlen = 0;
    char *cmdline = read_file(path, &cmdlen);
    if (cmdline) {
        for (size_t i = 0; i + 1 < cmdlen; i++)
            if (cmdline[i] == 0)
                cmdline[i] = ' ';
    }

    char user[64];
    username_for_uid(uid, user, sizeof user);

    buf_printf(b, "%s{\"pid\":%s,\"ppid\":%ld,\"name\":", *first ? "" : ",", pid, ppid);
    buf_json_str(b, comm);
    buf_puts(b, ",\"cmd\":");
    buf_json_str(b, cmdline ? cmdline : "");
    buf_printf(b,
               ",\"state\":\"%c\",\"user\":",
               state ? state : '?');
    buf_json_str(b, user);
    buf_printf(b,
               ",\"utime\":%llu,\"stime\":%llu,\"start\":%llu,\"rss\":%ld,\"vsize\":%llu,"
               "\"threads\":%ld,\"nice\":%ld}",
               utime, stime, starttime, rss * sysconf(_SC_PAGESIZE), vsize, threads, nice);
    *first = 0;
    free(stat);
    free(status);
    free(cmdline);
}

static void cmd_stats(char **argv, int argc)
{
    if (argc < 2)
        return;
    buf_t b = {0};
    buf_puts(&b, "{");

    /* CPU jiffies: user nice system idle iowait irq softirq steal */
    char *stat = read_file("/proc/stat", NULL);
    unsigned long long cpu[8] = {0};
    if (stat)
        sscanf(stat, "cpu %llu %llu %llu %llu %llu %llu %llu %llu", &cpu[0], &cpu[1], &cpu[2],
               &cpu[3], &cpu[4], &cpu[5], &cpu[6], &cpu[7]);
    free(stat);
    buf_printf(&b, "\"cpu\":[%llu,%llu,%llu,%llu,%llu,%llu,%llu,%llu],", cpu[0], cpu[1], cpu[2],
               cpu[3], cpu[4], cpu[5], cpu[6], cpu[7]);
    buf_printf(&b, "\"hz\":%ld,", sysconf(_SC_CLK_TCK));

    char *mem = read_file("/proc/meminfo", NULL);
    if (mem) {
        buf_printf(&b,
                   "\"mem\":{\"total\":%llu,\"free\":%llu,\"available\":%llu,\"buffers\":%llu,"
                   "\"cached\":%llu,\"shmem\":%llu},",
                   meminfo_value(mem, "MemTotal"), meminfo_value(mem, "MemFree"),
                   meminfo_value(mem, "MemAvailable"), meminfo_value(mem, "Buffers"),
                   meminfo_value(mem, "\nCached"), meminfo_value(mem, "Shmem"));
        free(mem);
    }

    char *load = read_file("/proc/loadavg", NULL);
    double l1 = 0, l5 = 0, l15 = 0;
    if (load)
        sscanf(load, "%lf %lf %lf", &l1, &l5, &l15);
    free(load);
    buf_printf(&b, "\"load\":[%.2f,%.2f,%.2f],", l1, l5, l15);

    char *up = read_file("/proc/uptime", NULL);
    double uptime = 0;
    if (up)
        sscanf(up, "%lf", &uptime);
    free(up);
    buf_printf(&b, "\"uptime\":%.2f,", uptime);

    /* Network counters for every interface except loopback. */
    unsigned long long rx = 0, tx = 0, rxp = 0, txp = 0;
    char *net = read_file("/proc/net/dev", NULL);
    if (net) {
        char *save = NULL;
        for (char *line = strtok_r(net, "\n", &save); line; line = strtok_r(NULL, "\n", &save)) {
            char *colon = strchr(line, ':');
            if (!colon)
                continue;
            *colon = 0;
            while (*line == ' ')
                line++;
            if (strcmp(line, "lo") == 0)
                continue;
            unsigned long long v[10] = {0};
            sscanf(colon + 1, "%llu %llu %*u %*u %*u %*u %*u %*u %llu %llu", &v[0], &v[1], &v[2],
                   &v[3]);
            rx += v[0];
            rxp += v[1];
            tx += v[2];
            txp += v[3];
        }
        free(net);
    }
    buf_printf(&b, "\"net\":{\"rx\":%llu,\"tx\":%llu,\"rxPackets\":%llu,\"txPackets\":%llu},", rx,
               tx, rxp, txp);

    buf_puts(&b, "\"procs\":[");
    DIR *d = opendir("/proc");
    int first = 1;
    if (d) {
        struct dirent *e;
        while ((e = readdir(d))) {
            if (!isdigit((unsigned char)e->d_name[0]))
                continue;
            append_process(&b, e->d_name, &first);
        }
        closedir(d);
    }
    buf_puts(&b, "]}");

    send_payload("stats", argv[1], (const unsigned char *)b.data, b.len);
    free(b.data);
}

static void cmd_hello(void)
{
    struct utsname un;
    uname(&un);
    send_simple("ready %s %s", AGENT_VERSION, un.release);
}

/* ------------------------------------------------------------------------ */
/* Main loop                                                                */
/* ------------------------------------------------------------------------ */

static void dispatch(char *line)
{
    char *argv[16];
    int argc = 0;
    char *save = NULL;
    for (char *tok = strtok_r(line, " ", &save); tok && argc < 16; tok = strtok_r(NULL, " ", &save))
        argv[argc++] = tok;
    if (argc == 0)
        return;
    const char *c = argv[0];
    if (!strcmp(c, "in"))
        cmd_in(argv, argc);
    else if (!strcmp(c, "pty"))
        cmd_pty(argv, argc);
    else if (!strcmp(c, "exec"))
        cmd_exec(argv, argc);
    else if (!strcmp(c, "eof"))
        cmd_eof(argv, argc);
    else if (!strcmp(c, "resize"))
        cmd_resize(argv, argc);
    else if (!strcmp(c, "kill"))
        cmd_kill(argv, argc);
    else if (!strcmp(c, "signal"))
        cmd_signal(argv, argc);
    else if (!strcmp(c, "stats"))
        cmd_stats(argv, argc);
    else if (!strcmp(c, "time"))
        cmd_time(argv, argc);
    else if (!strcmp(c, "ping") && argc > 1)
        send_simple("pong %s", argv[1]);
    else if (!strcmp(c, "hello"))
        cmd_hello();
    else if (!strcmp(c, "reset"))
        cmd_reset();
}

static void reap_children(void)
{
    int status;
    pid_t pid;
    while ((pid = waitpid(-1, &status, WNOHANG)) > 0) {
        for (int i = 0; i < MAX_SESSIONS; i++) {
            if (sessions[i].used && sessions[i].pid == pid) {
                sessions[i].exited = 1;
                sessions[i].status = status;
            }
        }
    }
}

static int drain(session_t *s, int *fd, const char *kind)
{
    unsigned char chunk[READ_CHUNK];
    ssize_t n = read(*fd, chunk, sizeof chunk);
    if (n > 0) {
        send_payload(kind, s->id, chunk, (size_t)n);
        return 1;
    }
    if (n == 0 || (errno != EAGAIN && errno != EINTR)) {
        /* EOF, or EIO from a PTY whose slave side closed */
        if (s->is_pty && s->out_fd == *fd)
            s->in_fd = -1;
        close_fd(fd);
    }
    return 0;
}

static void open_channel(const char *path)
{
    chan_fd = open(path, O_RDWR | O_NOCTTY);
    if (chan_fd < 0)
        die("cannot open %s: %s", path, strerror(errno));
    if (isatty(chan_fd)) {
        struct termios t;
        tcgetattr(chan_fd, &t);
        cfmakeraw(&t);
        cfsetispeed(&t, B115200);
        cfsetospeed(&t, B115200);
        t.c_cflag |= CLOCAL | CREAD;
        t.c_cflag &= ~CRTSCTS;
        tcsetattr(chan_fd, TCSANOW, &t);
        tcflush(chan_fd, TCIOFLUSH);
    }
    set_nonblock(chan_fd);
}

int main(int argc, char **argv)
{
    const char *path = argc > 1 ? argv[1] : "/dev/ttyS1";
    signal(SIGPIPE, SIG_IGN);
    open_channel(path);
    cmd_hello();

    buf_t in = {0};
    for (;;) {
        struct pollfd fds[1 + MAX_SESSIONS * 2];
        session_t *owners[1 + MAX_SESSIONS * 2];
        int nfds = 0;
        fds[nfds].fd = chan_fd;
        fds[nfds].events = POLLIN;
        owners[nfds++] = NULL;
        for (int i = 0; i < MAX_SESSIONS; i++) {
            session_t *s = &sessions[i];
            if (!s->used)
                continue;
            if (s->out_fd >= 0) {
                fds[nfds].fd = s->out_fd;
                fds[nfds].events = POLLIN;
                owners[nfds++] = s;
            }
            if (s->err_fd >= 0) {
                fds[nfds].fd = s->err_fd;
                fds[nfds].events = POLLIN;
                owners[nfds++] = s;
            }
        }

        int ready = poll(fds, (nfds_t)nfds, 250);
        reap_children();
        if (ready < 0 && errno != EINTR)
            die("poll: %s", strerror(errno));

        if (ready > 0 && fds[0].revents & POLLIN) {
            char tmp[8192];
            ssize_t n;
            while ((n = read(chan_fd, tmp, sizeof tmp)) > 0) {
                buf_append(&in, tmp, (size_t)n);
            }
            char *start = in.data;
            char *nl;
            while (start && (nl = memchr(start, '\n', in.len - (size_t)(start - in.data)))) {
                *nl = 0;
                if (nl > start && nl[-1] == '\r')
                    nl[-1] = 0;
                dispatch(start);
                start = nl + 1;
            }
            if (start) {
                size_t rest = in.len - (size_t)(start - in.data);
                memmove(in.data, start, rest);
                in.len = rest;
            }
            if (in.len > LINE_MAX_LEN)
                in.len = 0; /* protocol error: drop the oversized line */
        }

        for (int i = 1; i < nfds; i++) {
            session_t *s = owners[i];
            if (!s || !(fds[i].revents & (POLLIN | POLLHUP | POLLERR)))
                continue;
            if (fds[i].fd == s->out_fd)
                drain(s, &s->out_fd, "out");
            else if (fds[i].fd == s->err_fd)
                drain(s, &s->err_fd, "err");
        }

        for (int i = 0; i < MAX_SESSIONS; i++)
            if (sessions[i].used)
                finish_session(&sessions[i]);
    }
}
