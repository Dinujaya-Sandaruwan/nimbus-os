/*
 * nimbus-wm — the window manager behind Linux apps in Nimbus.
 *
 * Every top-level X window becomes a Nimbus window. X runs on one screen
 * the size of the page, which is never shown as a whole: the desktop shows
 * each window's part of it in a Nimbus window at the same place. This
 * window manager draws nothing itself. It reports windows to the desktop
 * and applies what the desktop does to them (moving, resizing, stacking,
 * focus, hiding and closing), so the X screen always matches the page and
 * windows that overlap show what they should.
 *
 * Usage: nimbus-wm            manage the windows on $DISPLAY
 *        nimbus-wm attach     connect stdin and stdout to the running one
 *
 * The desktop talks to it through "nimbus-wm attach", run by the guest
 * agent. The window manager outlives the page, so a desktop that reloads
 * attaches again and gets every window back. One desktop at a time: a new
 * attach replaces the one before.
 *
 * Desktop -> window manager (one command per line; ids are X window ids)
 *   sync                          report everything again
 *   place <id> <x> <y> <w> <h>    move and resize a window
 *   stack <id>...                 stacking order, top first
 *   focus <id>                    give a window the keyboard (0: none)
 *   show <id> | hide <id>         map or unmap (minimised, other desktop)
 *   close <id>                    ask the window to close
 *   kill <id>                     disconnect the window's program
 *
 * Window manager -> desktop (one JSON object per line)
 *   {"t":"reset","w":..,"h":..}                    a full report follows
 *   {"t":"synced"}                                 the full report is complete
 *   {"t":"screen","w":..,"h":..}
 *   {"t":"window","id":..,...}                     a new window, or new details
 *   {"t":"geom","id":..,"x":..,"y":..,"w":..,"h":..,"why":"app|host"}
 *   {"t":"icon","id":..,"w":..,"h":..,"rgba":"<base64>"}
 *   {"t":"popup","id":..,"x":..,"y":..,"w":..,"h":..}  menus and tooltips
 *   {"t":"gone","id":..}                           a window or popup went away
 *   {"t":"cursor","name":".."}                     the pointer's shape
 *   {"t":"request","id":..,"what":"..",...}        activate, minimize,
 *                                                  maximize, fullscreen, move
 */
#include "wm.h"

#include <X11/Xatom.h>
#include <X11/Xutil.h>
#include <X11/extensions/Xfixes.h>
#include <errno.h>
#include <poll.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

/* Icons are reported at about this size (the Dock draws them at 48 px). */
#define ICON_SIZE 64

/* ------------------------------------------------------------------------ */
/* X state                                                                  */
/* ------------------------------------------------------------------------ */

Display *dpy;
static Window root;
/* Holds the keyboard when no Linux window should, and names the manager. */
static Window check_win;
static int screen_w, screen_h;
static int xfixes_event;

typedef struct Client {
    Window win;
    int x, y, w, h;
    /* Override-redirect windows (menus, tooltips) are reported as popups. */
    int popup;
    /* Unmapped by the desktop (minimised, or on another desktop). */
    int hidden;
    /* Unmap events caused by hiding it, which are not the window closing. */
    int ignore_unmaps;
    struct Client *next;
} Client;

static Client *clients;

static Client *find_client(Window win)
{
    for (Client *c = clients; c; c = c->next)
        if (c->win == win)
            return c;
    return NULL;
}

/* Windows go away while their requests are in flight; that is not fatal. */
static int on_x_error(Display *d, XErrorEvent *e)
{
    (void)d;
    (void)e;
    return 0;
}

static int other_wm;

static int on_startup_error(Display *d, XErrorEvent *e)
{
    (void)d;
    if (e->error_code == BadAccess)
        other_wm = 1;
    return 0;
}


/* ------------------------------------------------------------------------ */
/* Reports                                                                  */
/* ------------------------------------------------------------------------ */

static void report_geometry(Client *c, const char *why)
{
    buf_printf(&line, "{\"t\":\"geom\",\"id\":%lu,\"x\":%d,\"y\":%d,\"w\":%d,\"h\":%d,\"why\":\"%s\"}",
               c->win, c->x, c->y, c->w, c->h, why);
    emit();
}

static void report_window(Client *c)
{
    Window win = c->win;
    char *title = window_title(win);
    XClassHint class = {0};
    XGetClassHint(dpy, win, &class);
    unsigned long n;
    long *pid = (long *)get_property(win, atoms[NET_WM_PID], XA_CARDINAL, &n);
    Window transient = None;
    XGetTransientForHint(dpy, win, &transient);
    XSizeHints hints = {0};
    long supplied = 0;
    XGetWMNormalHints(dpy, win, &hints, &supplied);

    buf_printf(&line, "{\"t\":\"window\",\"id\":%lu,\"x\":%d,\"y\":%d,\"w\":%d,\"h\":%d,", win, c->x,
               c->y, c->w, c->h);
    buf_puts(&line, "\"title\":");
    buf_json_str(&line, title);
    buf_puts(&line, ",\"class\":");
    buf_json_str(&line, class.res_class ? class.res_class : "");
    buf_puts(&line, ",\"instance\":");
    buf_json_str(&line, class.res_name ? class.res_name : "");
    buf_printf(&line, ",\"pid\":%ld,\"for\":%lu,\"type\":\"%s\",\"decorated\":%s,\"hidden\":%s",
               pid && n ? pid[0] : 0L, transient, window_type(win),
               wants_decorations(win) ? "true" : "false", c->hidden ? "true" : "false");
    if (hints.flags & PMinSize)
        buf_printf(&line, ",\"minW\":%d,\"minH\":%d", hints.min_width, hints.min_height);
    if (hints.flags & PMaxSize)
        buf_printf(&line, ",\"maxW\":%d,\"maxH\":%d", hints.max_width, hints.max_height);
    buf_puts(&line, "}");
    emit();

    free(title);
    if (class.res_class)
        XFree(class.res_class);
    if (class.res_name)
        XFree(class.res_name);
    if (pid)
        XFree(pid);
}

/* _NET_WM_ICON holds [width, height, ARGB pixels...] for each size. */
static void report_icon(Client *c)
{
    unsigned long n;
    unsigned long *data = (unsigned long *)get_property(c->win, atoms[NET_WM_ICON], XA_CARDINAL, &n);
    if (!data)
        return;
    unsigned long best = n, best_w = 0, best_h = 0;
    for (unsigned long i = 0; i + 2 <= n;) {
        unsigned long w = data[i], h = data[i + 1];
        if (!w || !h || w * h > n - i - 2)
            break;
        /* The largest icon up to ICON_SIZE, or failing that the smallest. */
        int better = best == n ||
                     (w <= ICON_SIZE ? best_w > ICON_SIZE || w > best_w : best_w > ICON_SIZE && w < best_w);
        if (better) {
            best = i;
            best_w = w;
            best_h = h;
        }
        i += 2 + w * h;
    }
    if (best < n) {
        size_t pixels = best_w * best_h;
        unsigned char *rgba = malloc(pixels * 4);
        if (!rgba)
            die("out of memory");
        for (size_t p = 0; p < pixels; p++) {
            unsigned long argb = data[best + 2 + p];
            rgba[p * 4] = argb >> 16 & 255;
            rgba[p * 4 + 1] = argb >> 8 & 255;
            rgba[p * 4 + 2] = argb & 255;
            rgba[p * 4 + 3] = argb >> 24 & 255;
        }
        buf_printf(&line, "{\"t\":\"icon\",\"id\":%lu,\"w\":%lu,\"h\":%lu,\"rgba\":\"", c->win, best_w,
                   best_h);
        b64_encode(&line, rgba, pixels * 4);
        buf_puts(&line, "\"}");
        emit();
        free(rgba);
    }
    XFree(data);
}

static void report_popup(Client *c)
{
    buf_printf(&line, "{\"t\":\"popup\",\"id\":%lu,\"x\":%d,\"y\":%d,\"w\":%d,\"h\":%d}", c->win, c->x,
               c->y, c->w, c->h);
    emit();
}

static void report_gone(Window win)
{
    buf_printf(&line, "{\"t\":\"gone\",\"id\":%lu}", win);
    emit();
}

static void report_request(Window win, const char *what, const char *extra)
{
    buf_printf(&line, "{\"t\":\"request\",\"id\":%lu,\"what\":\"%s\"%s}", win, what, extra ? extra : "");
    emit();
}

static void report_cursor(Atom name)
{
    char *text = name ? XGetAtomName(dpy, name) : NULL;
    buf_puts(&line, "{\"t\":\"cursor\",\"name\":");
    buf_json_str(&line, text ? text : "");
    buf_puts(&line, "}");
    emit();
    if (text)
        XFree(text);
}

void report_all(void)
{
    buf_printf(&line, "{\"t\":\"reset\",\"w\":%d,\"h\":%d}", screen_w, screen_h);
    emit();
    /* The list is newest first; report oldest first. */
    int count = 0;
    for (Client *c = clients; c; c = c->next)
        count++;
    Client **list = calloc((size_t)count + 1, sizeof *list);
    if (!list)
        die("out of memory");
    int i = count;
    for (Client *c = clients; c; c = c->next)
        list[--i] = c;
    for (i = 0; i < count; i++) {
        if (list[i]->popup) {
            report_popup(list[i]);
        } else {
            report_window(list[i]);
            report_icon(list[i]);
        }
    }
    free(list);
    buf_puts(&line, "{\"t\":\"synced\"}");
    emit();
}

/* ------------------------------------------------------------------------ */
/* Managing windows                                                         */
/* ------------------------------------------------------------------------ */

static void update_client_list(void)
{
    int count = 0;
    for (Client *c = clients; c; c = c->next)
        if (!c->popup)
            count++;
    Window *list = calloc((size_t)count + 1, sizeof *list);
    if (!list)
        die("out of memory");
    int i = 0;
    for (Client *c = clients; c; c = c->next)
        if (!c->popup)
            list[i++] = c->win;
    XChangeProperty(dpy, root, atoms[NET_CLIENT_LIST], XA_WINDOW, 32, PropModeReplace,
                    (unsigned char *)list, count);
    free(list);
}

static void set_wm_state(Window win, long state)
{
    long data[2] = {state, None};
    XChangeProperty(dpy, win, atoms[WM_STATE], atoms[WM_STATE], 32, PropModeReplace,
                    (unsigned char *)data, 2);
}

/* Tells the program where its window is now (ICCCM 4.1.5), which menus need. */
static void send_configure(Client *c)
{
    XConfigureEvent ev = {0};
    ev.type = ConfigureNotify;
    ev.display = dpy;
    ev.event = c->win;
    ev.window = c->win;
    ev.x = c->x;
    ev.y = c->y;
    ev.width = c->w;
    ev.height = c->h;
    ev.above = None;
    XSendEvent(dpy, c->win, False, StructureNotifyMask, (XEvent *)&ev);
}

static Client *add_client(Window win, int popup, int x, int y, int w, int h)
{
    Client *c = calloc(1, sizeof *c);
    if (!c)
        die("out of memory");
    c->win = win;
    c->popup = popup;
    c->x = x;
    c->y = y;
    c->w = w;
    c->h = h;
    c->next = clients;
    clients = c;
    return c;
}

static void remove_client(Client *c)
{
    for (Client **p = &clients; *p; p = &(*p)->next) {
        if (*p == c) {
            *p = c->next;
            break;
        }
    }
    int popup = c->popup;
    report_gone(c->win);
    free(c);
    if (!popup)
        update_client_list();
}

/* Starts managing a top-level window; `map` maps it (a new window). */
static void manage(Window win, int map)
{
    XWindowAttributes attrs;
    if (find_client(win) || !XGetWindowAttributes(dpy, win, &attrs) || attrs.override_redirect)
        return;
    int x = attrs.x, y = attrs.y, w = attrs.width, h = attrs.height;
    XSizeHints hints = {0};
    long supplied = 0;
    XGetWMNormalHints(dpy, win, &hints, &supplied);
    if (map && !(hints.flags & (USPosition | PPosition))) {
        /* Centred over the window it belongs to, or on the screen. */
        Window parent = None;
        Client *owner = XGetTransientForHint(dpy, win, &parent) ? find_client(parent) : NULL;
        if (owner) {
            x = owner->x + (owner->w - w) / 2;
            y = owner->y + (owner->h - h) / 2;
        } else {
            x = (screen_w - w) / 2;
            y = (screen_h - h) / 3;
        }
    }
    Client *c = add_client(win, 0, x, y, w, h);
    /* The desktop draws the frame; X draws no border. */
    XSetWindowBorderWidth(dpy, win, 0);
    XMoveResizeWindow(dpy, win, x, y, (unsigned)w, (unsigned)h);
    XSelectInput(dpy, win, PropertyChangeMask | StructureNotifyMask);
    XAddToSaveSet(dpy, win);
    long extents[4] = {0, 0, 0, 0};
    XChangeProperty(dpy, win, atoms[NET_FRAME_EXTENTS], XA_CARDINAL, 32, PropModeReplace,
                    (unsigned char *)extents, 4);
    set_wm_state(win, NormalState);
    if (map)
        XMapWindow(dpy, win);
    send_configure(c);
    update_client_list();
    report_window(c);
    report_icon(c);
}

static void track_popup(Window win)
{
    XWindowAttributes attrs;
    if (!XGetWindowAttributes(dpy, win, &attrs) || !attrs.override_redirect)
        return;
    Client *c = find_client(win);
    if (!c)
        c = add_client(win, 1, attrs.x, attrs.y, attrs.width, attrs.height);
    report_popup(c);
}

static void focus_window(Window win)
{
    Client *c = win ? find_client(win) : NULL;
    if (!c || c->popup) {
        XSetInputFocus(dpy, check_win, RevertToPointerRoot, CurrentTime);
        XDeleteProperty(dpy, root, atoms[NET_ACTIVE_WINDOW]);
        return;
    }
    XWMHints *hints = XGetWMHints(dpy, win);
    int input = !hints || !(hints->flags & InputHint) || hints->input;
    if (hints)
        XFree(hints);
    if (input)
        XSetInputFocus(dpy, win, RevertToPointerRoot, CurrentTime);
    if (has_protocol(win, atoms[WM_TAKE_FOCUS]))
        send_protocol(win, atoms[WM_TAKE_FOCUS]);
    XChangeProperty(dpy, root, atoms[NET_ACTIVE_WINDOW], XA_WINDOW, 32, PropModeReplace,
                    (unsigned char *)&win, 1);
}

/* Keeps menus and tooltips above the windows the desktop restacked. */
static void raise_popups(void)
{
    for (Client *c = clients; c; c = c->next)
        if (c->popup)
            XRaiseWindow(dpy, c->win);
}

/* ------------------------------------------------------------------------ */
/* Commands from the desktop                                                */
/* ------------------------------------------------------------------------ */

static Client *client_arg(char **args, int n, int i)
{
    if (i >= n)
        return NULL;
    Client *c = find_client((Window)strtoul(args[i], NULL, 10));
    return c && !c->popup ? c : NULL;
}

void run_command(char *text)
{
    char *args[512];
    int n = 0;
    for (char *save = NULL, *tok = strtok_r(text, " ", &save); tok && n < 512;
         tok = strtok_r(NULL, " ", &save))
        args[n++] = tok;
    if (!n)
        return;
    const char *cmd = args[0];
    Client *c = client_arg(args, n, 1);

    if (!strcmp(cmd, "sync")) {
        report_all();
    } else if (!strcmp(cmd, "place") && c && n == 6) {
        c->x = atoi(args[2]);
        c->y = atoi(args[3]);
        c->w = atoi(args[4]) > 0 ? atoi(args[4]) : 1;
        c->h = atoi(args[5]) > 0 ? atoi(args[5]) : 1;
        XMoveResizeWindow(dpy, c->win, c->x, c->y, (unsigned)c->w, (unsigned)c->h);
        send_configure(c);
        report_geometry(c, "host");
    } else if (!strcmp(cmd, "stack")) {
        Window list[512];
        int count = 0;
        for (int i = 1; i < n; i++) {
            Client *s = client_arg(args, n, i);
            if (s)
                list[count++] = s->win;
        }
        if (count) {
            XRaiseWindow(dpy, list[0]);
            XRestackWindows(dpy, list, count);
            raise_popups();
        }
    } else if (!strcmp(cmd, "focus") && n == 2) {
        focus_window(c ? c->win : None);
    } else if (!strcmp(cmd, "show") && c) {
        if (c->hidden) {
            c->hidden = 0;
            set_wm_state(c->win, NormalState);
            XMapWindow(dpy, c->win);
        }
    } else if (!strcmp(cmd, "hide") && c) {
        if (!c->hidden) {
            c->hidden = 1;
            c->ignore_unmaps++;
            set_wm_state(c->win, IconicState);
            XUnmapWindow(dpy, c->win);
        }
    } else if (!strcmp(cmd, "close") && c) {
        if (has_protocol(c->win, atoms[WM_DELETE_WINDOW]))
            send_protocol(c->win, atoms[WM_DELETE_WINDOW]);
        else
            XKillClient(dpy, c->win);
    } else if (!strcmp(cmd, "kill") && c) {
        XKillClient(dpy, c->win);
    }
    XFlush(dpy);
}


/* ------------------------------------------------------------------------ */
/* X events                                                                 */
/* ------------------------------------------------------------------------ */

static void on_configure_request(XConfigureRequestEvent *e)
{
    Client *c = find_client(e->window);
    if (!c || c->popup) {
        XWindowChanges changes = {
            .x = e->x, .y = e->y, .width = e->width, .height = e->height,
            .border_width = e->border_width, .sibling = e->above, .stack_mode = e->detail,
        };
        XConfigureWindow(dpy, e->window, (unsigned)e->value_mask, &changes);
        return;
    }
    /* The program moves or resizes its own window; stacking stays the desktop's. */
    if (e->value_mask & CWX)
        c->x = e->x;
    if (e->value_mask & CWY)
        c->y = e->y;
    if (e->value_mask & CWWidth)
        c->w = e->width;
    if (e->value_mask & CWHeight)
        c->h = e->height;
    XMoveResizeWindow(dpy, c->win, c->x, c->y, (unsigned)c->w, (unsigned)c->h);
    send_configure(c);
    if (e->value_mask & (CWX | CWY | CWWidth | CWHeight))
        report_geometry(c, "app");
}

static void on_client_message(XClientMessageEvent *e)
{
    Client *c = find_client(e->window);
    if (!c || c->popup)
        return;
    Atom type = e->message_type;
    if (type == atoms[NET_ACTIVE_WINDOW]) {
        report_request(c->win, "activate", NULL);
    } else if (type == atoms[WM_CHANGE_STATE] && e->data.l[0] == IconicState) {
        report_request(c->win, "minimize", NULL);
    } else if (type == atoms[NET_CLOSE_WINDOW]) {
        if (has_protocol(c->win, atoms[WM_DELETE_WINDOW]))
            send_protocol(c->win, atoms[WM_DELETE_WINDOW]);
        else
            XKillClient(dpy, c->win);
    } else if (type == atoms[NET_WM_STATE]) {
        /* data: action (0 remove, 1 add, 2 toggle), first and second property. */
        const char *action = e->data.l[0] == 0 ? "off" : e->data.l[0] == 1 ? "on" : "toggle";
        char extra[32];
        snprintf(extra, sizeof extra, ",\"state\":\"%s\"", action);
        int maximize = 0;
        for (int i = 1; i <= 2; i++) {
            Atom prop = (Atom)e->data.l[i];
            if (prop == atoms[NET_WM_STATE_FULLSCREEN])
                report_request(c->win, "fullscreen", extra);
            else if (prop == atoms[NET_WM_STATE_MAXIMIZED_HORZ] || prop == atoms[NET_WM_STATE_MAXIMIZED_VERT])
                maximize = 1;
        }
        if (maximize)
            report_request(c->win, "maximize", extra);
    } else if (type == atoms[NET_WM_MOVERESIZE]) {
        /* data: root x, root y, direction (0-7 edges clockwise from top left, 8 move, 11 cancel). */
        char extra[32];
        snprintf(extra, sizeof extra, ",\"edge\":%ld", e->data.l[2]);
        report_request(c->win, "move", extra);
    } else if (type == atoms[NET_REQUEST_FRAME_EXTENTS]) {
        long extents[4] = {0, 0, 0, 0};
        XChangeProperty(dpy, c->win, atoms[NET_FRAME_EXTENTS], XA_CARDINAL, 32, PropModeReplace,
                        (unsigned char *)extents, 4);
    }
}

static void handle_event(XEvent *ev)
{
    Client *c;
    switch (ev->type) {
    case MapRequest:
        manage(ev->xmaprequest.window, 1);
        if ((c = find_client(ev->xmaprequest.window)) && c->hidden) {
            /* A hidden window that maps itself again is shown. */
            c->hidden = 0;
            set_wm_state(c->win, NormalState);
            XMapWindow(dpy, c->win);
            report_window(c);
        }
        break;
    case MapNotify:
        if (ev->xmap.override_redirect && ev->xmap.event == root)
            track_popup(ev->xmap.window);
        break;
    case ConfigureRequest:
        on_configure_request(&ev->xconfigurerequest);
        break;
    case ConfigureNotify:
        if (ev->xconfigure.window == root) {
            screen_w = ev->xconfigure.width;
            screen_h = ev->xconfigure.height;
            buf_printf(&line, "{\"t\":\"screen\",\"w\":%d,\"h\":%d}", screen_w, screen_h);
            emit();
        } else if (ev->xconfigure.event == root && (c = find_client(ev->xconfigure.window)) &&
                   c->popup) {
            c->x = ev->xconfigure.x;
            c->y = ev->xconfigure.y;
            c->w = ev->xconfigure.width;
            c->h = ev->xconfigure.height;
            report_popup(c);
        }
        break;
    case UnmapNotify:
        if (!(c = find_client(ev->xunmap.window)))
            break;
        if (c->popup) {
            if (ev->xunmap.event == root)
                remove_client(c);
        } else if (c->ignore_unmaps && !ev->xunmap.send_event) {
            /* Reported both to the window and to the root; count it once. */
            if (ev->xunmap.event == c->win)
                c->ignore_unmaps--;
        } else if (ev->xunmap.event == c->win || ev->xunmap.send_event) {
            /* The program withdrew the window. */
            set_wm_state(c->win, WithdrawnState);
            remove_client(c);
        }
        break;
    case DestroyNotify:
        if ((c = find_client(ev->xdestroywindow.window)))
            remove_client(c);
        break;
    case PropertyNotify:
        if (!(c = find_client(ev->xproperty.window)) || c->popup)
            break;
        if (ev->xproperty.atom == atoms[NET_WM_ICON]) {
            report_icon(c);
        } else if (ev->xproperty.atom == XA_WM_NAME || ev->xproperty.atom == atoms[NET_WM_NAME] ||
                   ev->xproperty.atom == XA_WM_NORMAL_HINTS ||
                   ev->xproperty.atom == XA_WM_TRANSIENT_FOR ||
                   ev->xproperty.atom == atoms[MOTIF_WM_HINTS]) {
            report_window(c);
        }
        break;
    case ClientMessage:
        on_client_message(&ev->xclient);
        break;
    default:
        if (ev->type == xfixes_event + XFixesCursorNotify)
            report_cursor(((XFixesCursorNotifyEvent *)ev)->cursor_name);
        break;
    }
}

/* ------------------------------------------------------------------------ */
/* Start-up                                                                 */
/* ------------------------------------------------------------------------ */

static void setup_x(void)
{
    dpy = XOpenDisplay(NULL);
    if (!dpy)
        die("cannot open display %s", getenv("DISPLAY") ? getenv("DISPLAY") : "(unset)");
    root = DefaultRootWindow(dpy);
    screen_w = DisplayWidth(dpy, DefaultScreen(dpy));
    screen_h = DisplayHeight(dpy, DefaultScreen(dpy));

    XSetErrorHandler(on_startup_error);
    XSelectInput(dpy, root, SubstructureRedirectMask | SubstructureNotifyMask | StructureNotifyMask);
    XSync(dpy, False);
    if (other_wm)
        die("another window manager is running");
    XSetErrorHandler(on_x_error);

    load_atoms();

    int error_base;
    if (XFixesQueryExtension(dpy, &xfixes_event, &error_base)) {
        /* The desktop shows the page's pointer in the pointer's shape instead. */
        XFixesHideCursor(dpy, root);
        XFixesSelectCursorInput(dpy, root, XFixesDisplayCursorNotifyMask);
    } else {
        xfixes_event = -1000;
    }

    check_win = XCreateSimpleWindow(dpy, root, -10, -10, 1, 1, 0, 0, 0);
    XChangeProperty(dpy, root, atoms[NET_SUPPORTING_WM_CHECK], XA_WINDOW, 32, PropModeReplace,
                    (unsigned char *)&check_win, 1);
    XChangeProperty(dpy, check_win, atoms[NET_SUPPORTING_WM_CHECK], XA_WINDOW, 32, PropModeReplace,
                    (unsigned char *)&check_win, 1);
    XChangeProperty(dpy, check_win, atoms[NET_WM_NAME], atoms[UTF8_STRING], 8, PropModeReplace,
                    (unsigned char *)"Nimbus", 6);
    Atom supported[] = {
        atoms[NET_SUPPORTING_WM_CHECK], atoms[NET_CLIENT_LIST], atoms[NET_ACTIVE_WINDOW],
        atoms[NET_CLOSE_WINDOW], atoms[NET_WM_NAME], atoms[NET_WM_ICON], atoms[NET_WM_PID],
        atoms[NET_WM_STATE], atoms[NET_WM_STATE_FULLSCREEN], atoms[NET_WM_STATE_MAXIMIZED_VERT],
        atoms[NET_WM_STATE_MAXIMIZED_HORZ], atoms[NET_WM_WINDOW_TYPE], atoms[NET_WM_MOVERESIZE],
        atoms[NET_FRAME_EXTENTS], atoms[NET_REQUEST_FRAME_EXTENTS],
    };
    XChangeProperty(dpy, root, atoms[NET_SUPPORTED], XA_ATOM, 32, PropModeReplace,
                    (unsigned char *)supported, sizeof supported / sizeof *supported);

    /* Windows already on the screen (after a restart of the window manager). */
    Window parent, root_ret, *children = NULL;
    unsigned count = 0;
    if (XQueryTree(dpy, root, &root_ret, &parent, &children, &count)) {
        for (unsigned i = 0; i < count; i++) {
            XWindowAttributes attrs;
            if (children[i] == check_win || !XGetWindowAttributes(dpy, children[i], &attrs) ||
                attrs.map_state != IsViewable)
                continue;
            if (attrs.override_redirect)
                track_popup(children[i]);
            else
                manage(children[i], 0);
        }
        if (children)
            XFree(children);
    }
    focus_window(None);
    XSync(dpy, False);
}

static int run_manager(void)
{
    signal(SIGPIPE, SIG_IGN);
    setup_x();
    link_listen();
    int xfd = ConnectionNumber(dpy);
    for (;;) {
        while (XPending(dpy)) {
            XEvent ev;
            XNextEvent(dpy, &ev);
            handle_event(&ev);
        }
        XFlush(dpy);
        struct pollfd fds[3] = {{.fd = xfd, .events = POLLIN}};
        int count = 1 + link_poll_fds(fds + 1);
        if (poll(fds, (nfds_t)count, -1) < 0) {
            if (errno == EINTR)
                continue;
            die("poll: %s", strerror(errno));
        }
        link_handle(fds + 1, count - 1);
    }
}

int main(int argc, char **argv)
{
    if (argc == 2 && !strcmp(argv[1], "attach"))
        return run_attach();
    if (argc != 1) {
        fprintf(stderr, "usage: nimbus-wm [attach]\n");
        return 2;
    }
    return run_manager();
}
