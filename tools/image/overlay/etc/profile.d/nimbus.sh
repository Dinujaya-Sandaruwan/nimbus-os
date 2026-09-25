# Interactive shell defaults for Nimbus OS.

export EDITOR=vi
export PAGER=less
export CLICOLOR=1

alias ls='ls --color=auto'
alias ll='ls -lh'
alias la='ls -lAh'
alias grep='grep --color=auto'

if [ "$(id -u)" -eq 0 ]; then
  PS1='\[\033[1;31m\]\u\[\033[0m\]@\[\033[1;35m\]\h\[\033[0m\]:\[\033[1;34m\]\w\[\033[0m\]# '
else
  PS1='\[\033[1;36m\]\u\[\033[0m\]@\[\033[1;35m\]\h\[\033[0m\]:\[\033[1;34m\]\w\[\033[0m\]\$ '
fi

# Greet new terminal windows opened from the desktop.
if [ -n "$NIMBUS" ] && [ -z "$NIMBUS_GREETED" ] && [ -f /etc/motd ]; then
  export NIMBUS_GREETED=1
  cat /etc/motd
fi
