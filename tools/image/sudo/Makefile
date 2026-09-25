# Builds sudo as a static 32-bit x86 binary, like the guest agent.
CC ?= gcc
CFLAGS ?= -Os -Wall -Wextra
ARCHFLAGS ?= -m32
OUT ?= sudo

$(OUT): sudo.c
	$(CC) $(ARCHFLAGS) -static $(CFLAGS) -o $@ $<
	strip $@

.PHONY: clean
clean:
	rm -f sudo
