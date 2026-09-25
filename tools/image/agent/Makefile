# Builds the guest agent as a static 32-bit x86 binary.
#
# Inside an Alpine (musl) build root the native compiler is used. On other
# hosts gcc -m32 with glibc's static libraries works too (gcc-multilib).
CC ?= gcc
CFLAGS ?= -Os -Wall -Wextra
ARCHFLAGS ?= -m32
OUT ?= nimbus-agent

$(OUT): nimbus-agent.c
	$(CC) $(ARCHFLAGS) -static $(CFLAGS) -o $@ $<
	strip $@

.PHONY: clean
clean:
	rm -f nimbus-agent
