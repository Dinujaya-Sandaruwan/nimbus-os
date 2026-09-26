/* Shared declarations of nimbus-wm (see nimbus-wm.c). */
#ifndef NIMBUS_WM_H
#define NIMBUS_WM_H

#define _GNU_SOURCE
#include <X11/Xlib.h>
#include <poll.h>
#include <stddef.h>

/* util.c */

typedef struct {
    char *data;
    size_t len;
    size_t cap;
} buf_t;

void die(const char *fmt, ...) __attribute__((noreturn, format(printf, 1, 2)));
void buf_reserve(buf_t *b, size_t extra);
void buf_append(buf_t *b, const char *s, size_t n);
void buf_puts(buf_t *b, const char *s);
void buf_printf(buf_t *b, const char *fmt, ...) __attribute__((format(printf, 2, 3)));
void buf_consume(buf_t *b, size_t n);
void buf_json_str(buf_t *b, const char *s);
void b64_encode(buf_t *out, const unsigned char *in, size_t n);

/* props.c */

enum {
    WM_PROTOCOLS, WM_DELETE_WINDOW, WM_TAKE_FOCUS, WM_STATE, WM_CHANGE_STATE,
    UTF8_STRING, MOTIF_WM_HINTS,
    NET_SUPPORTED, NET_SUPPORTING_WM_CHECK, NET_CLIENT_LIST, NET_ACTIVE_WINDOW,
    NET_CLOSE_WINDOW, NET_WM_NAME, NET_WM_ICON, NET_WM_PID, NET_WM_STATE,
    NET_WM_STATE_FULLSCREEN, NET_WM_STATE_MAXIMIZED_VERT, NET_WM_STATE_MAXIMIZED_HORZ,
    NET_WM_WINDOW_TYPE, NET_WM_WINDOW_TYPE_DIALOG, NET_WM_WINDOW_TYPE_UTILITY,
    NET_WM_WINDOW_TYPE_SPLASH, NET_WM_WINDOW_TYPE_TOOLBAR, NET_WM_MOVERESIZE,
    NET_FRAME_EXTENTS, NET_REQUEST_FRAME_EXTENTS,
    ATOM_COUNT
};

extern Display *dpy;
extern Atom atoms[ATOM_COUNT];

void load_atoms(void);
/* A property's items (XFree them), or NULL when it is missing or empty. */
unsigned char *get_property(Window win, Atom prop, Atom type, unsigned long *count);
/* The window's title, UTF-8. The caller frees it. */
char *window_title(Window win);
int has_protocol(Window win, Atom protocol);
void send_protocol(Window win, Atom protocol);
const char *window_type(Window win);
int wants_decorations(Window win);

/* link.c */

/* The line being written, sent whole by emit(). */
extern buf_t line;

void emit(void);
void link_listen(void);
int link_poll_fds(struct pollfd *fds);
void link_handle(const struct pollfd *fds, int count);
int run_attach(void);

/* nimbus-wm.c, called by link.c */

void report_all(void);
void run_command(char *text);

#endif
