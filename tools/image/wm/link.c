/*
 * The connection to the desktop: a Unix socket the window manager listens
 * on, and "nimbus-wm attach", which joins it to stdin and stdout.
 */
#include "wm.h"

#include <errno.h>
#include <fcntl.h>
#include <poll.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <sys/stat.h>
#include <sys/un.h>
#include <unistd.h>

#define SOCKET_PATH "/tmp/.nimbus-wm"
/* A desktop that stops reading is dropped rather than buffered forever. */
#define MAX_PENDING_OUTPUT (8 * 1024 * 1024)
#define LINE_MAX_LEN 65536

static int listen_fd = -1;
static int client_fd = -1;
static buf_t client_in, client_out;
/* The line being written, sent whole by emit(). */
buf_t line;

static void drop_client(void)
{
    if (client_fd >= 0)
        close(client_fd);
    client_fd = -1;
    client_in.len = client_out.len = 0;
}

static void flush_client(void)
{
    while (client_fd >= 0 && client_out.len) {
        ssize_t n = write(client_fd, client_out.data, client_out.len);
        if (n > 0) {
            buf_consume(&client_out, (size_t)n);
        } else if (n < 0 && errno == EINTR) {
            continue;
        } else {
            if (n < 0 && errno != EAGAIN)
                drop_client();
            return;
        }
    }
}

/* Sends the line built in `line` to the desktop, if one is attached. */
void emit(void)
{
    if (client_fd >= 0) {
        buf_append(&client_out, line.data, line.len);
        buf_puts(&client_out, "\n");
        if (client_out.len > MAX_PENDING_OUTPUT)
            drop_client();
        else
            flush_client();
    }
    line.len = 0;
}

static void read_client(void)
{
    char chunk[4096];
    ssize_t got = read(client_fd, chunk, sizeof chunk);
    if (got <= 0) {
        if (got == 0 || (errno != EINTR && errno != EAGAIN))
            drop_client();
        return;
    }
    buf_append(&client_in, chunk, (size_t)got);
    char *nl;
    while (client_fd >= 0 && (nl = memchr(client_in.data, '\n', client_in.len))) {
        *nl = 0;
        size_t used = (size_t)(nl - client_in.data) + 1;
        char *text = strdup(client_in.data);
        buf_consume(&client_in, used);
        if (!text)
            die("out of memory");
        run_command(text);
        free(text);
    }
    if (client_in.len > LINE_MAX_LEN)
        drop_client();
}

static void accept_client(void)
{
    int fd = accept(listen_fd, NULL, NULL);
    if (fd < 0)
        return;
    drop_client();
    fcntl(fd, F_SETFL, fcntl(fd, F_GETFL) | O_NONBLOCK);
    client_fd = fd;
    report_all();
}

void link_listen(void)
{
    struct sockaddr_un addr = {.sun_family = AF_UNIX};
    strncpy(addr.sun_path, SOCKET_PATH, sizeof addr.sun_path - 1);
    unlink(SOCKET_PATH);
    listen_fd = socket(AF_UNIX, SOCK_STREAM | SOCK_CLOEXEC, 0);
    if (listen_fd < 0)
        die("socket: %s", strerror(errno));
    mode_t old = umask(077);
    if (bind(listen_fd, (struct sockaddr *)&addr, sizeof addr) < 0)
        die("bind %s: %s", SOCKET_PATH, strerror(errno));
    umask(old);
    if (listen(listen_fd, 4) < 0)
        die("listen: %s", strerror(errno));
}

/* Copies everything from one descriptor to another; 0 at end of input. */
static int relay(int from, int to)
{
    char chunk[16384];
    ssize_t n = read(from, chunk, sizeof chunk);
    if (n < 0 && (errno == EINTR || errno == EAGAIN))
        return 1;
    if (n <= 0)
        return 0;
    for (ssize_t done = 0; done < n;) {
        ssize_t w = write(to, chunk + done, (size_t)(n - done));
        if (w < 0 && errno == EINTR)
            continue;
        if (w <= 0)
            return 0;
        done += w;
    }
    return 1;
}

int run_attach(void)
{
    signal(SIGPIPE, SIG_IGN);
    struct sockaddr_un addr = {.sun_family = AF_UNIX};
    strncpy(addr.sun_path, SOCKET_PATH, sizeof addr.sun_path - 1);
    int fd = socket(AF_UNIX, SOCK_STREAM, 0);
    if (fd < 0 || connect(fd, (struct sockaddr *)&addr, sizeof addr) < 0)
        die("the window manager is not running");
    for (;;) {
        struct pollfd fds[2] = {{.fd = 0, .events = POLLIN}, {.fd = fd, .events = POLLIN}};
        if (poll(fds, 2, -1) < 0) {
            if (errno == EINTR)
                continue;
            return 1;
        }
        if (fds[0].revents && !relay(0, fd))
            return 0;
        if (fds[1].revents && !relay(fd, 1))
            return 0;
    }
}

/* What to wait for: new desktops and the attached one. Returns the count. */
int link_poll_fds(struct pollfd *fds)
{
    fds[0] = (struct pollfd){.fd = listen_fd, .events = POLLIN};
    if (client_fd < 0)
        return 1;
    fds[1] = (struct pollfd){.fd = client_fd, .events = (short)(POLLIN | (client_out.len ? POLLOUT : 0))};
    return 2;
}

void link_handle(const struct pollfd *fds, int count)
{
    if (count > 1 && client_fd == fds[1].fd) {
        if (fds[1].revents & POLLOUT)
            flush_client();
        if (client_fd >= 0 && fds[1].revents & (POLLIN | POLLHUP | POLLERR))
            read_client();
    }
    if (fds[0].revents & POLLIN)
        accept_client();
}
