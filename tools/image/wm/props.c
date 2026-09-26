/* The atoms the window manager uses, and reading window properties. */
#include "wm.h"

#include <X11/Xatom.h>
#include <X11/Xutil.h>
#include <stdlib.h>
#include <string.h>

static const char *atom_names[ATOM_COUNT] = {
    "WM_PROTOCOLS", "WM_DELETE_WINDOW", "WM_TAKE_FOCUS", "WM_STATE", "WM_CHANGE_STATE",
    "UTF8_STRING", "_MOTIF_WM_HINTS",
    "_NET_SUPPORTED", "_NET_SUPPORTING_WM_CHECK", "_NET_CLIENT_LIST", "_NET_ACTIVE_WINDOW",
    "_NET_CLOSE_WINDOW", "_NET_WM_NAME", "_NET_WM_ICON", "_NET_WM_PID", "_NET_WM_STATE",
    "_NET_WM_STATE_FULLSCREEN", "_NET_WM_STATE_MAXIMIZED_VERT", "_NET_WM_STATE_MAXIMIZED_HORZ",
    "_NET_WM_WINDOW_TYPE", "_NET_WM_WINDOW_TYPE_DIALOG", "_NET_WM_WINDOW_TYPE_UTILITY",
    "_NET_WM_WINDOW_TYPE_SPLASH", "_NET_WM_WINDOW_TYPE_TOOLBAR", "_NET_WM_MOVERESIZE",
    "_NET_FRAME_EXTENTS", "_NET_REQUEST_FRAME_EXTENTS",
};

Atom atoms[ATOM_COUNT];

unsigned char *get_property(Window win, Atom prop, Atom type, unsigned long *count)
{
    Atom actual;
    int format;
    unsigned long n = 0, after;
    unsigned char *data = NULL;
    if (XGetWindowProperty(dpy, win, prop, 0, 1 << 20, False, type, &actual, &format, &n,
                           &after, &data) != Success || !data || actual == None || !n) {
        if (data)
            XFree(data);
        *count = 0;
        return NULL;
    }
    *count = n;
    return data;
}

/* The window's title, UTF-8. The caller frees it. */
char *window_title(Window win)
{
    unsigned long n;
    unsigned char *name = get_property(win, atoms[NET_WM_NAME], atoms[UTF8_STRING], &n);
    if (name) {
        char *copy = strndup((char *)name, n);
        XFree(name);
        return copy;
    }
    XTextProperty text;
    char *result = NULL;
    if (XGetWMName(dpy, win, &text) && text.value) {
        char **list = NULL;
        int count = 0;
        if (Xutf8TextPropertyToTextList(dpy, &text, &list, &count) >= Success && count > 0 && list)
            result = strdup(list[0]);
        else
            result = strndup((char *)text.value, text.nitems);
        if (list)
            XFreeStringList(list);
        XFree(text.value);
    }
    return result ? result : strdup("");
}

int has_protocol(Window win, Atom protocol)
{
    Atom *list = NULL;
    int n = 0, found = 0;
    if (XGetWMProtocols(dpy, win, &list, &n)) {
        for (int i = 0; i < n; i++)
            if (list[i] == protocol)
                found = 1;
        XFree(list);
    }
    return found;
}

void send_protocol(Window win, Atom protocol)
{
    XEvent ev = {0};
    ev.xclient.type = ClientMessage;
    ev.xclient.window = win;
    ev.xclient.message_type = atoms[WM_PROTOCOLS];
    ev.xclient.format = 32;
    ev.xclient.data.l[0] = (long)protocol;
    ev.xclient.data.l[1] = CurrentTime;
    XSendEvent(dpy, win, False, NoEventMask, &ev);
}

const char *window_type(Window win)
{
    unsigned long n;
    Atom *types = (Atom *)get_property(win, atoms[NET_WM_WINDOW_TYPE], XA_ATOM, &n);
    const char *result = "normal";
    for (unsigned long i = 0; types && i < n; i++) {
        if (types[i] == atoms[NET_WM_WINDOW_TYPE_DIALOG]) { result = "dialog"; break; }
        if (types[i] == atoms[NET_WM_WINDOW_TYPE_UTILITY]) { result = "utility"; break; }
        if (types[i] == atoms[NET_WM_WINDOW_TYPE_TOOLBAR]) { result = "utility"; break; }
        if (types[i] == atoms[NET_WM_WINDOW_TYPE_SPLASH]) { result = "splash"; break; }
    }
    if (types)
        XFree(types);
    return result;
}

/* Whether the window wants a title bar (Motif hints; GTK header bars say no). */
int wants_decorations(Window win)
{
    unsigned long n;
    long *hints = (long *)get_property(win, atoms[MOTIF_WM_HINTS], atoms[MOTIF_WM_HINTS], &n);
    int result = 1;
    /* flags, functions, decorations: decorations are given when flags has bit 2. */
    if (hints && n >= 3 && (hints[0] & 2))
        result = hints[2] != 0;
    if (hints)
        XFree(hints);
    return result;
}

void load_atoms(void)
{
    XInternAtoms(dpy, (char **)atom_names, ATOM_COUNT, False, atoms);
}
