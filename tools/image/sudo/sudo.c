/*
 * sudo for Nimbus OS: lets administrators (members of the wheel group) run
 * commands as root, or as another user, like sudo on other systems.
 *
 *   sudo [-u user] command [arg ...]    run a command
 *   sudo [-u user] -s [command ...]     run a shell (or a command in one)
 *   sudo [-u user] -i [command ...]     run a login shell
 *   sudo -v                             confirm the password, run nothing
 *   sudo -k [...]                       forget a confirmed password first
 *
 * It is installed setuid root. Callers confirm with their own password, the
 * one set in System Settings > Users; accounts without a password (the
 * default) are not asked. A confirmed password is remembered for five
 * minutes.
 *
 * Accounts are read straight from /etc/passwd, /etc/group and /etc/shadow,
 * and passwords are checked with BusyBox's cryptpw, so this static binary
 * does not depend on the C library's name service or crypt().
 */
#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <grp.h>
#include <limits.h>
#include <signal.h>
#include <stdarg.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <sys/types.h>
#include <sys/wait.h>
#include <termios.h>
#include <time.h>
#include <unistd.h>

#define LINE_LEN 4096
#define MAX_GROUPS 64
#define TIMESTAMP_DIR "/run/nimbus-sudo"
#define GRACE_SECONDS (5 * 60)
#define MAX_TRIES 3
#define SAFE_PATH "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
#define BUSYBOX "/bin/busybox"
// Says what to use instead of commands that aren't here, e.g. apt.
#define COMMAND_HELP "/usr/local/libexec/nimbus/command-help"

struct account {
  char name[64];
  uid_t uid;
  gid_t gid;
  char home[PATH_MAX];
  char shell[PATH_MAX];
};

static void die(int code, const char *format, ...) __attribute__((format(printf, 2, 3), noreturn));

static void die(int code, const char *format, ...) {
  va_list args;
  va_start(args, format);
  fputs("sudo: ", stderr);
  vfprintf(stderr, format, args);
  fputc('\n', stderr);
  va_end(args);
  exit(code);
}

static void usage(FILE *out) {
  fputs("usage: sudo [-u user] command [arg ...]\n"
        "       sudo [-u user] -s | -i [command ...]\n"
        "       sudo -v | -k [command ...]\n"
        "\n"
        "Runs a command as root (or another user). Only administrators, the\n"
        "members of the wheel group, may use it. It asks for your password if\n"
        "you have set one in System Settings > Users.\n",
        out);
}

/* Splits a colon-separated line in place, keeping empty fields. */
static int split(char *line, char **fields, int max) {
  int count = 0;
  fields[count++] = line;
  for (char *p = line; *p && count < max; p++) {
    if (*p == ':') {
      *p = '\0';
      fields[count++] = p + 1;
    }
  }
  return count;
}

static void chomp(char *line) {
  line[strcspn(line, "\r\n")] = '\0';
}

static int parse_id(const char *text, unsigned long *out) {
  char *end;
  errno = 0;
  unsigned long value = strtoul(text, &end, 10);
  if (errno || end == text || *end) return -1;
  *out = value;
  return 0;
}

/* Finds an account by name, or by uid when name is NULL. */
static int find_account(const char *name, uid_t uid, struct account *account) {
  FILE *file = fopen("/etc/passwd", "re");
  if (!file) return -1;
  char line[LINE_LEN];
  int found = -1;
  while (fgets(line, sizeof line, file)) {
    chomp(line);
    char *fields[7];
    if (split(line, fields, 7) != 7) continue;
    unsigned long id, gid;
    if (parse_id(fields[2], &id) || parse_id(fields[3], &gid)) continue;
    if (name ? strcmp(fields[0], name) != 0 : (uid_t)id != uid) continue;
    if (strlen(fields[0]) >= sizeof account->name || strlen(fields[5]) >= sizeof account->home ||
        strlen(fields[6]) >= sizeof account->shell)
      continue;
    strcpy(account->name, fields[0]);
    account->uid = (uid_t)id;
    account->gid = (gid_t)gid;
    strcpy(account->home, fields[5][0] ? fields[5] : "/");
    strcpy(account->shell, fields[6][0] ? fields[6] : "/bin/sh");
    found = 0;
    break;
  }
  fclose(file);
  return found;
}

/*
 * The groups an account belongs to: its primary group and every group that
 * lists it as a member. Returns the count, or -1 when /etc/group is missing.
 */
static int groups_of(const struct account *account, gid_t *groups, int max) {
  FILE *file = fopen("/etc/group", "re");
  if (!file) return -1;
  int count = 0;
  groups[count++] = account->gid;
  char line[LINE_LEN];
  while (fgets(line, sizeof line, file) && count < max) {
    chomp(line);
    char *fields[4];
    if (split(line, fields, 4) != 4) continue;
    unsigned long gid;
    if (parse_id(fields[2], &gid) || (gid_t)gid == account->gid) continue;
    for (char *member = strtok(fields[3], ","); member; member = strtok(NULL, ",")) {
      if (strcmp(member, account->name) == 0) {
        groups[count++] = (gid_t)gid;
        break;
      }
    }
  }
  fclose(file);
  return count;
}

static int is_administrator(const struct account *account) {
  FILE *file = fopen("/etc/group", "re");
  if (!file) return 0;
  char line[LINE_LEN];
  int allowed = 0;
  while (!allowed && fgets(line, sizeof line, file)) {
    chomp(line);
    char *fields[4];
    if (split(line, fields, 4) != 4 || strcmp(fields[0], "wheel") != 0) continue;
    unsigned long gid;
    if (!parse_id(fields[2], &gid) && (gid_t)gid == account->gid) allowed = 1;
    for (char *member = strtok(fields[3], ","); member && !allowed; member = strtok(NULL, ","))
      if (strcmp(member, account->name) == 0) allowed = 1;
  }
  fclose(file);
  return allowed;
}

/* Copies the account's password hash from /etc/shadow; "" means none. */
static int password_hash(const char *name, char *hash, size_t size) {
  FILE *file = fopen("/etc/shadow", "re");
  if (!file) return -1;
  char line[LINE_LEN];
  int found = -1;
  while (fgets(line, sizeof line, file)) {
    chomp(line);
    char *fields[9];
    if (split(line, fields, 9) < 2 || strcmp(fields[0], name) != 0) continue;
    if (strlen(fields[1]) < size) {
      strcpy(hash, fields[1]);
      found = 0;
    }
    break;
  }
  fclose(file);
  return found;
}

/* Hashes `password` with the method and salt of `hash`, as login does. */
static int password_matches(const char *password, const char *hash) {
  const char *method;
  if (strncmp(hash, "$6$", 3) == 0) method = "sha512";
  else if (strncmp(hash, "$5$", 3) == 0) method = "sha256";
  else if (strncmp(hash, "$1$", 3) == 0) method = "md5";
  else return 0;
  char salt[64];
  const char *start = hash + 3;
  const char *end = strchr(start, '$');
  if (!end || (size_t)(end - start) >= sizeof salt) return 0;
  memcpy(salt, start, (size_t)(end - start));
  salt[end - start] = '\0';

  int in[2], out[2];
  if (pipe(in) || pipe(out)) return 0;
  pid_t child = fork();
  if (child < 0) return 0;
  if (child == 0) {
    dup2(in[0], STDIN_FILENO);
    dup2(out[1], STDOUT_FILENO);
    close(in[0]);
    close(in[1]);
    close(out[0]);
    close(out[1]);
    char *const env[] = {"PATH=" SAFE_PATH, NULL};
    // BusyBox picks the applet from argv[0]; the password comes on stdin.
    execle(BUSYBOX, "cryptpw", "-m", method, "-S", salt, (char *)NULL, env);
    _exit(127);
  }
  close(in[0]);
  close(out[1]);
  // If cryptpw exits early, a failed write must not kill sudo.
  void (*previous)(int) = signal(SIGPIPE, SIG_IGN);
  (void)!write(in[1], password, strlen(password));
  (void)!write(in[1], "\n", 1);
  close(in[1]);
  signal(SIGPIPE, previous);
  char result[512];
  size_t length = 0;
  ssize_t n;
  while (length < sizeof result - 1 && (n = read(out[0], result + length, sizeof result - 1 - length)) > 0)
    length += (size_t)n;
  close(out[0]);
  result[length] = '\0';
  chomp(result);
  int status;
  while (waitpid(child, &status, 0) < 0 && errno == EINTR) {
  }
  return WIFEXITED(status) && WEXITSTATUS(status) == 0 && strcmp(result, hash) == 0;
}

/* The terminal, restored if the password prompt is interrupted. */
static int tty_fd = -1;
static struct termios tty_saved;
static volatile sig_atomic_t tty_changed = 0;

static void restore_tty(int signal) {
  if (tty_changed) tcsetattr(tty_fd, TCSAFLUSH, &tty_saved);
  (void)!write(tty_fd, "\n", 1);
  _exit(128 + signal);
}

static int read_password(const char *name, char *password, size_t size) {
  char prompt[128];
  snprintf(prompt, sizeof prompt, "[sudo] password for %s: ", name);
  (void)!write(tty_fd, prompt, strlen(prompt));
  if (tcgetattr(tty_fd, &tty_saved) == 0) {
    struct termios quiet = tty_saved;
    quiet.c_lflag &= ~(tcflag_t)(ECHO | ECHONL);
    quiet.c_lflag |= ICANON;
    struct sigaction action = {0};
    action.sa_handler = restore_tty;
    sigaction(SIGINT, &action, NULL);
    sigaction(SIGTERM, &action, NULL);
    sigaction(SIGQUIT, &action, NULL);
    sigaction(SIGHUP, &action, NULL);
    tty_changed = tcsetattr(tty_fd, TCSAFLUSH, &quiet) == 0;
  }
  size_t length = 0;
  char c;
  ssize_t n;
  while ((n = read(tty_fd, &c, 1)) == 1 && c != '\n' && c != '\r') {
    if (length < size - 1) password[length++] = c;
  }
  password[length] = '\0';
  if (tty_changed) tcsetattr(tty_fd, TCSAFLUSH, &tty_saved);
  tty_changed = 0;
  signal(SIGINT, SIG_DFL);
  signal(SIGTERM, SIG_DFL);
  signal(SIGQUIT, SIG_DFL);
  signal(SIGHUP, SIG_DFL);
  (void)!write(tty_fd, "\n", 1);
  return n < 0 ? -1 : 0;
}

static void timestamp_path(uid_t uid, char *path, size_t size) {
  snprintf(path, size, TIMESTAMP_DIR "/%lu", (unsigned long)uid);
}

static int recently_confirmed(uid_t uid) {
  char path[64];
  timestamp_path(uid, path, sizeof path);
  struct stat info;
  if (lstat(path, &info) || !S_ISREG(info.st_mode) || info.st_uid != 0) return 0;
  time_t now = time(NULL);
  return info.st_mtime <= now && now - info.st_mtime < GRACE_SECONDS;
}

static void remember_confirmation(uid_t uid) {
  // Only root can create entries in /run, so nothing can be planted there.
  // The effective group is still the caller's, hence the chown calls.
  if (mkdir(TIMESTAMP_DIR, 0700) == 0) (void)!chown(TIMESTAMP_DIR, 0, 0);
  struct stat info;
  if (lstat(TIMESTAMP_DIR, &info) || !S_ISDIR(info.st_mode) || info.st_uid != 0) return;
  char path[64];
  timestamp_path(uid, path, sizeof path);
  int fd = open(path, O_WRONLY | O_CREAT | O_TRUNC | O_NOFOLLOW | O_CLOEXEC, 0600);
  if (fd >= 0) {
    (void)!fchown(fd, 0, 0);
    futimens(fd, NULL);
    close(fd);
  }
}

static void forget_confirmation(uid_t uid) {
  char path[64];
  timestamp_path(uid, path, sizeof path);
  unlink(path);
}

/* Asks the caller for their password unless they have none or just gave it. */
static void confirm(const struct account *caller) {
  char hash[512];
  if (password_hash(caller->name, hash, sizeof hash)) die(1, "cannot read the password of %s", caller->name);
  if (hash[0] == '\0' || recently_confirmed(caller->uid)) {
    remember_confirmation(caller->uid);
    return;
  }
  if (hash[0] == '!' || hash[0] == '*') die(1, "the account %s is locked", caller->name);
  tty_fd = open("/dev/tty", O_RDWR | O_NOCTTY | O_CLOEXEC);
  if (tty_fd < 0) die(1, "a terminal is needed to ask for the password");
  for (int attempt = 1; attempt <= MAX_TRIES; attempt++) {
    char password[256];
    if (read_password(caller->name, password, sizeof password)) die(1, "cannot read the password");
    int ok = password_matches(password, hash);
    memset(password, 0, sizeof password);
    __asm__ __volatile__("" : : "r"(password) : "memory");
    if (ok) {
      close(tty_fd);
      remember_confirmation(caller->uid);
      return;
    }
    sleep(1);
    if (attempt < MAX_TRIES) fputs("Sorry, try again.\n", stderr);
  }
  die(1, "%d incorrect password attempts", MAX_TRIES);
}

static void keep_env(const char *name, char **saved, int *count, int max) {
  const char *value = getenv(name);
  if (!value || *count >= max) return;
  size_t length = strlen(name) + strlen(value) + 2;
  char *entry = malloc(length);
  if (!entry) return;
  snprintf(entry, length, "%s=%s", name, value);
  saved[(*count)++] = entry;
}

/* Replaces the environment with a clean one for the target account. */
static void set_environment(const struct account *caller, const struct account *target, const char *command) {
  static const char *const kept[] = {"TERM", "COLORTERM", "LANG", "LANGUAGE", "LC_ALL", "LC_CTYPE",
                                     "LC_MESSAGES", "TZ", "COLUMNS", "LINES", "EDITOR", "VISUAL"};
  char *saved[16];
  int count = 0;
  for (size_t i = 0; i < sizeof kept / sizeof *kept; i++) keep_env(kept[i], saved, &count, 16);
  clearenv();
  for (int i = 0; i < count; i++) {
    putenv(saved[i]);
  }
  char id[32];
  setenv("PATH", SAFE_PATH, 1);
  setenv("HOME", target->home, 1);
  setenv("USER", target->name, 1);
  setenv("LOGNAME", target->name, 1);
  setenv("SHELL", target->shell, 1);
  setenv("SUDO_USER", caller->name, 1);
  snprintf(id, sizeof id, "%lu", (unsigned long)caller->uid);
  setenv("SUDO_UID", id, 1);
  snprintf(id, sizeof id, "%lu", (unsigned long)caller->gid);
  setenv("SUDO_GID", id, 1);
  if (command) setenv("SUDO_COMMAND", command, 1);
}

static void become(const struct account *target) {
  gid_t groups[MAX_GROUPS];
  int count = groups_of(target, groups, MAX_GROUPS);
  if (count < 0) {
    count = 1;
    groups[0] = target->gid;
  }
  if (setgroups((size_t)count, groups) || setgid(target->gid) || setuid(target->uid))
    die(1, "cannot switch to %s: %s", target->name, strerror(errno));
  if (target->uid != 0 && (setuid(0) == 0)) die(1, "cannot drop root privileges");
}

/* Runs command-help for a command that isn't installed; returns if it can't. */
static void command_help(char **command) {
  if (strchr(command[0], '/')) return;
  size_t count = 0;
  while (command[count]) count++;
  char **args = calloc(count + 2, sizeof *args);
  if (!args) return;
  args[0] = COMMAND_HELP;
  memcpy(args + 1, command, (count + 1) * sizeof *args);
  execv(COMMAND_HELP, args);
  free(args);
}

/* "a b c" from argv, for `sh -c` and SUDO_COMMAND. */
static char *join(char **args) {
  size_t length = 1;
  for (char **arg = args; *arg; arg++) length += strlen(*arg) + 1;
  char *text = calloc(1, length);
  if (!text) die(1, "out of memory");
  for (char **arg = args; *arg; arg++) {
    if (arg != args) strcat(text, " ");
    strcat(text, *arg);
  }
  return text;
}

int main(int argc, char **argv) {
  if (geteuid() != 0) die(1, "sudo must be owned by root and setuid to work");

  const char *user = NULL;
  int shell = 0, login = 0, validate = 0, forget = 0;
  int index = 1;
  for (; index < argc; index++) {
    const char *arg = argv[index];
    if (strcmp(arg, "--") == 0) {
      index++;
      break;
    }
    if (arg[0] != '-' || arg[1] == '\0') break;
    if (strcmp(arg, "-u") == 0 || strcmp(arg, "--user") == 0) {
      if (++index >= argc) die(1, "option -u needs a user name");
      user = argv[index];
    } else if (strncmp(arg, "--user=", 7) == 0) {
      user = arg + 7;
    } else if (strcmp(arg, "-s") == 0 || strcmp(arg, "--shell") == 0) {
      shell = 1;
    } else if (strcmp(arg, "-i") == 0 || strcmp(arg, "--login") == 0) {
      login = 1;
    } else if (strcmp(arg, "-v") == 0 || strcmp(arg, "--validate") == 0) {
      validate = 1;
    } else if (strcmp(arg, "-k") == 0 || strcmp(arg, "--reset-timestamp") == 0) {
      forget = 1;
    } else if (strcmp(arg, "-h") == 0 || strcmp(arg, "--help") == 0) {
      usage(stdout);
      return 0;
    } else {
      fprintf(stderr, "sudo: unknown option %s\n\n", arg);
      usage(stderr);
      return 1;
    }
  }
  char **command = argv + index;
  int has_command = index < argc;

  uid_t caller_uid = getuid();
  struct account caller, target;
  if (find_account(NULL, caller_uid, &caller)) die(1, "you (uid %lu) are not in /etc/passwd", (unsigned long)caller_uid);
  if (find_account(user ? user : "root", 0, &target)) die(1, "unknown user %s", user ? user : "root");

  if (forget) {
    forget_confirmation(caller_uid);
    if (!has_command && !shell && !login && !validate) return 0;
  }
  if (!has_command && !shell && !login && !validate) {
    usage(stderr);
    return 1;
  }
  if (caller_uid != 0) {
    if (!is_administrator(&caller))
      die(1, "%s is not an administrator. Only members of the wheel group can use sudo.", caller.name);
    confirm(&caller);
  }
  if (validate && !has_command && !shell && !login) return 0;

  char *text = has_command ? join(command) : NULL;
  set_environment(&caller, &target, text);
  become(&target);

  if (shell || login) {
    const char *base = strrchr(target.shell, '/');
    base = base ? base + 1 : target.shell;
    char name[PATH_MAX + 2]; // room for the "-" of a login shell
    snprintf(name, sizeof name, "%s%s", login ? "-" : "", base);
    if (login && chdir(target.home) != 0 && chdir("/") != 0) die(1, "cannot change directory");
    if (text) execl(target.shell, name, "-c", text, (char *)NULL);
    else execl(target.shell, name, (char *)NULL);
    die(126, "%s: %s", target.shell, strerror(errno));
  }
  execvp(command[0], command);
  if (errno == ENOENT) {
    command_help(command);
    die(127, "%s: command not found", command[0]);
  }
  die(126, "%s: %s", command[0], strerror(errno));
}
