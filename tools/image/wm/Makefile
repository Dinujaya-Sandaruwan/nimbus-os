# Builds nimbus-wm, the window manager behind Linux apps in Nimbus.
#
# It links against the image's own X libraries, so build-rootfs.sh runs this
# inside the Alpine root filesystem it assembles, with their headers
# installed for the build only.
CC ?= gcc
CFLAGS ?= -Os -Wall -Wextra
LDLIBS = -lX11 -lXfixes
OUT ?= nimbus-wm
SOURCES = nimbus-wm.c link.c props.c util.c

$(OUT): $(SOURCES) wm.h
	$(CC) $(CFLAGS) -o $@ $(SOURCES) $(LDLIBS)
	strip $@

.PHONY: clean
clean:
	rm -f nimbus-wm
