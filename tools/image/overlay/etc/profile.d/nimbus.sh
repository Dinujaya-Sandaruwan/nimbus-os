# Interactive shell defaults for Nimbus OS.

export EDITOR=vi
export PAGER=less
export CLICOLOR=1

alias ls='ls --color=auto'
alias ll='ls -lh'
alias la='ls -lAh'
alias grep='grep --color=auto'

# What follows the folder on the line above the prompt: the Git branch and the
# code of a command that failed, then the colour of the mark on the next line.
# Git needn't be installed: the branch is read from .git/HEAD with the shell's
# own commands, as this runs at every prompt and starting programs is slow in
# the machine.
__nimbus_prompt_tail() {
	__dir=$PWD
	while [ -n "$__dir" ] && [ ! -r "$__dir/.git/HEAD" ]; do __dir=${__dir%/*}; done
	if [ -r "$__dir/.git/HEAD" ]; then
		read -r __head <"$__dir/.git/HEAD"
		case $__head in
		'ref: refs/heads/'*) __head=${__head#ref: refs/heads/} ;;
		*) __head=$(printf '%.7s' "$__head") ;;
		esac
		printf ' \033[35m%s\033[0m' "$__head"
	fi
	if [ "$1" -eq 0 ]; then
		printf '\n\\[\033[32m\\]'
	else
		printf ' \033[31mexit %s\033[0m\n\\[\033[31m\\]' "$1"
	fi
}

# A blank line, then who and where, then the mark to type after: green, or red
# when the last command failed. Output and the next command stay apart.
if [ "$(id -u)" -eq 0 ]; then
	__nimbus_who='\[\033[1;31m\]\u\[\033[0m\]'
	__nimbus_mark='#'
else
	__nimbus_who='\[\033[1;36m\]\u\[\033[0m\]'
	__nimbus_mark='❯'
fi
PS1="\\n$__nimbus_who\\[\\033[90m\\]@\\h\\[\\033[0m\\] \\[\\033[1;34m\\]\\w\\[\\033[0m\\]\$(__nimbus_prompt_tail \$?)$__nimbus_mark\\[\\033[0m\\] "
unset __nimbus_who __nimbus_mark

# Greet new terminal windows opened from the desktop.
if [ -n "$NIMBUS" ] && [ -z "$NIMBUS_GREETED" ]; then
	export NIMBUS_GREETED=1
	/usr/local/libexec/nimbus/welcome
fi
