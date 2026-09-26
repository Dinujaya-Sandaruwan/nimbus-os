# Admin tools that other systems have and this one does things without,
# and the Windows and macOS commands people reach for, for command-help.
# Returns for commands it doesn't know.

# Debian and Ubuntu administrators are in the sudo or admin group; here it's wheel.
admins() {
	for group; do
		case $group in sudo | admin) echo wheel ;; *) echo "$group" ;; esac
	done
}

# The last argument that isn't an option, which names the user or group.
last_word() {
	last=
	for word; do case $word in -*) ;; *) last=$word ;; esac; done
	printf '%s' "$last"
}

useradd_like() {
	options=
	groups=
	previous=
	for word; do
		case $previous in
		-s | --shell) options="$options -s $word" ;;
		-d | --home-dir) options="$options -h $word" ;;
		-u | --uid) options="$options -u $word" ;;
		-c | --comment) options="$options -g '$word'" ;;
		-G | --groups) groups=$(admins $(echo "$word" | tr "," " ")) ;;
		esac
		case $word in -r | --system) options="$options -S" ;; esac
		previous=$word
	done
	user=$(last_word "$@")
	use "${sudo}adduser$options ${user:-NAME}"
	for group in $groups; do use "${sudo}addgroup ${user:-NAME} $group"; done
	note "adduser asks for the new user's password; adduser -D leaves it without one."
	instead
}

usermod_like() {
	user=$(last_word "$@")
	previous=
	for word; do
		case $previous in
		-G | --groups | -aG | -Ga)
			for group in $(admins $(echo "$word" | tr "," " ")); do use "${sudo}addgroup ${user:-NAME} $group"; done
			;;
		esac
		case $word in
		-L | --lock) use "${sudo}passwd -l ${user:-NAME}" ;;
		-U | --unlock) use "${sudo}passwd -u ${user:-NAME}" ;;
		esac
		previous=$word
	done
	if [ -z "$use" ]; then
		use "${sudo}apk add shadow"
		use "${sudo}usermod $*"
	fi
	instead
}

# Windows' `taskkill /IM name.exe /F` and `taskkill /PID 42`.
taskkill_like() {
	signal=
	for word; do case $word in /F | /f | -F | -f) signal=" -9" ;; esac; done
	previous=
	for word; do
		case $previous in
		/IM | /im | -IM | -im) use "pkill$signal ${word%.exe}" ;;
		/PID | /pid | -PID | -pid) use "kill$signal $word" ;;
		esac
		previous=$word
	done
	if [ -z "$use" ]; then use "kill PID" && use "pkill NAME"; fi
	instead
}

# Windows commands that take the same arguments as command $1 here, or
# $2 when there are none. Their /X switches mean nothing to it.
with_arguments() {
	command=$1
	fallback=$2
	shift 2
	words=
	for word; do case $word in /?) ;; *) words="$words $word" ;; esac; done
	use "$command${words:-$fallback}"
	instead
}

system() {
	case $name in
	useradd) useradd_like "$@" ;;
	usermod) usermod_like "$@" ;;
	userdel)
		user=$(last_word "$@")
		case " $* " in
		*" -r "* | *" --remove "*) use "${sudo}deluser --remove-home ${user:-NAME}" ;;
		*) use "${sudo}deluser ${user:-NAME}" ;;
		esac
		instead
		;;
	groupadd)
		group=$(last_word "$@")
		case " $* " in
		*" -g "*) use "${sudo}addgroup -g GID ${group:-NAME}" ;;
		*) use "${sudo}addgroup ${group:-NAME}" ;;
		esac
		instead
		;;
	groupdel) use "${sudo}delgroup $(last_word "$@")" && instead ;;
	gpasswd)
		case $1 in
		-a | --add) use "${sudo}addgroup ${2:-USER} ${3:-GROUP}" ;;
		-d | --delete) use "${sudo}delgroup ${2:-USER} ${3:-GROUP}" ;;
		*) use "${sudo}passwd" ;;
		esac
		instead
		;;
	visudo)
		intro="sudo here lets members of the wheel group run commands as root. Add someone with:"
		use "${sudo}addgroup NAME wheel"
		instead
		;;
	update-grub | update-grub2 | grub-install | grub-mkconfig | grub2-mkconfig | grub2-install | \
		update-initramfs | mkinitcpio | dracut | efibootmgr | bootctl | kernelstub)
		not_needed "The system starts without a boot loader here."
		;;
	update-alternatives | alternatives)
		not_needed "Run the version you want by its full name, like python3."
		;;
	locale-gen | update-locale | localectl | localedef)
		use "${sudo}apk add musl-locales"
		use "export LANG=en_US.UTF-8"
		instead
		;;
	timedatectl)
		shown="$name${1:+ $1}"
		case $1 in
		set-timezone)
			use "${sudo}ln -sf /usr/share/zoneinfo/${2:-REGION/CITY} /etc/localtime"
			note "ls /usr/share/zoneinfo lists the regions and cities."
			;;
		list-timezones) use "ls /usr/share/zoneinfo" ;;
		set-time) use "${sudo}date -s '${2:-YYYY-MM-DD HH:MM:SS}'" ;;
		set-ntp) not_needed "The clock is set as the system starts." ;;
		*) use "date" ;;
		esac
		instead
		;;
	hostnamectl)
		shown="$name${1:+ $1}"
		case $1 in
		set-hostname | hostname)
			use "${sudo}hostname ${2:-NAME}"
			use "echo ${2:-NAME} | ${sudo}tee /etc/hostname"
			;;
		*) use "hostname" ;;
		esac
		instead
		;;
	nmcli | nmtui | networkctl | resolvectl | netplan | iwconfig | wpa_cli | connmanctl | ifquery)
		intro="The network is set up for you here. These show it:"
		use "ip addr"
		use "cat /etc/resolv.conf"
		instead
		;;
	ss)
		case $* in
		-[tulpnaxw]*) use "netstat $*" ;;
		*) use "netstat -tulpn" ;;
		esac
		instead
		;;
	sestatus | getenforce | setenforce | aa-status | apparmor_status)
		not_needed "There are no SELinux or AppArmor policies here."
		;;
	# Windows
	cls) use "clear" && instead ;;
	cd..) use "cd .." && instead ;;
	dir) with_arguments "ls -l" "" "$@" ;;
	ipconfig)
		case $1 in
		/flushdns) not_needed "Nothing keeps a DNS cache here." ;;
		*) use "ip addr" && instead ;;
		esac
		;;
	tasklist) use "ps" && instead ;;
	taskkill) taskkill_like "$@" ;;
	where) with_arguments "which" " NAME" "$@" ;;
	notepad | notepad.exe) with_arguments "nano" "" "$@" ;;
	copy | xcopy | robocopy) with_arguments "cp -r" " FROM TO" "$@" ;;
	move) with_arguments "mv" " FROM TO" "$@" ;;
	del | erase) with_arguments "rm" " FILE" "$@" ;;
	ren | rename) with_arguments "mv" " OLD NEW" "$@" ;;
	md) with_arguments "mkdir -p" " FOLDER" "$@" ;;
	rd) with_arguments "rm -r" " FOLDER" "$@" ;;
	findstr) with_arguments "grep" " TEXT FILE" "$@" ;;
	mklink) with_arguments "ln -s" " TARGET LINK" "$@" ;;
	tracert) with_arguments "traceroute" " HOST" "$@" ;;
	systeminfo | ver | sw_vers)
		use "uname -a"
		use "free -m"
		instead
		;;
	# macOS
	pbcopy) use "xclip -selection clipboard" && instead ;;
	pbpaste) use "xclip -selection clipboard -o" && instead ;;
	esac
}
