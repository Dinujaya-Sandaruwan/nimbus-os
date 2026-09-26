# Service managers, for command-help. No service manager runs here, so
# programs are started, stopped and checked on directly.

# Sets how to start, stop, reload and find the program behind service $1:
# $start and $stop (commands, one per line), $reload, $process, and
# $package, which installs it.
service_program() {
	unit=${1%.service}
	unit=${unit%.socket}
	unit=${unit%%@*}
	start=
	stop=
	reload=
	package=
	process=$unit
	first=
	case $unit in
	ssh | sshd | openssh | openssh-server)
		process=sshd
		package=openssh-server
		start="${sudo}ssh-keygen -A
${sudo}/usr/sbin/sshd"
		;;
	nginx)
		stop="${sudo}nginx -s stop"
		reload="${sudo}nginx -s reload"
		;;
	apache | apache2 | httpd)
		process=httpd
		package=apache2
		stop="${sudo}httpd -k stop"
		reload="${sudo}httpd -k graceful"
		;;
	docker | dockerd | containerd)
		process=dockerd
		package=docker
		start="${sudo}sh -c 'dockerd >/var/log/docker.log 2>&1 &'"
		;;
	cron | crond | cronie | anacron)
		process=crond
		start="${sudo}crond"
		;;
	mysql | mysqld | mariadb | mariadbd)
		process=mariadbd
		package=mariadb
		start="${sudo}sh -c 'mariadbd-safe --user=mysql >/dev/null 2>&1 &'"
		stop="${sudo}mariadb-admin shutdown"
		first="${sudo}mariadb-install-db --user=mysql --datadir=/var/lib/mysql"
		;;
	postgresql | postgres | postgresql-*)
		process=postgres
		package=postgresql17
		start="${sudo}mkdir -p /run/postgresql
${sudo}chown postgres /run/postgresql
${sudo}su postgres -c 'pg_ctl start -D /var/lib/postgresql/data -l /var/lib/postgresql/log'"
		stop="${sudo}su postgres -c 'pg_ctl stop -D /var/lib/postgresql/data'"
		reload="${sudo}su postgres -c 'pg_ctl reload -D /var/lib/postgresql/data'"
		first="${sudo}su postgres -c 'initdb -D /var/lib/postgresql/data'"
		;;
	redis | redis-server)
		process=redis-server
		package=redis
		start="${sudo}redis-server --daemonize yes"
		stop="redis-cli shutdown"
		;;
	dbus | dbus-daemon | messagebus)
		process=dbus-daemon
		package=dbus
		start="${sudo}mkdir -p /run/dbus
${sudo}dbus-daemon --system"
		;;
	cups | cupsd)
		process=cupsd
		package=cups
		;;
	php-fpm | php*-fpm)
		process=php-fpm83
		package=php83-fpm
		;;
	ntp | ntpd | chrony | chronyd | systemd-timesyncd)
		process=ntpd
		start="${sudo}ntpd -p pool.ntp.org"
		;;
	*)
		# Daemons are often the service's name with a d.
		if ! command -v "$unit" >/dev/null 2>&1 && command -v "${unit}d" >/dev/null 2>&1; then
			process=${unit}d
		fi
		;;
	esac
	: "${start:=${sudo}$process}"
	: "${stop:=${sudo}pkill $process}"
	: "${package:=$(provider "$process")}"
}

# Whether the service's program is installed.
installed() {
	PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin command -v "$process" >/dev/null 2>&1
}

# Says to install the service's program first, when it isn't.
install_first() {
	if [ -n "$package" ] && ! installed; then use "${sudo}apk add $package"; fi
}

starting() {
	install_first
	if [ -n "$first" ]; then note "The first time, set it up before starting it with: $first"; fi
	use "$start"
}

# Says the command for each service in the rest of the arguments.
each() {
	job=$1
	shift
	units=
	for unit; do case $unit in -*) ;; *) units="$units $unit" ;; esac; done
	if [ -z "$units" ]; then units=" NAME"; fi
	for unit in $units; do
		service_program "$unit"
		case $job in
		start) starting ;;
		stop) use "$stop" ;;
		restart)
			use "$stop"
			use "$start"
			;;
		reload)
			if [ -n "$reload" ]; then
				use "$reload"
			else
				use "$stop"
				use "$start"
			fi
			;;
		status) use "pgrep -l $process" ;;
		enable)
			intro="Nothing starts by itself here. Start it when you need it with:"
			starting
			;;
		disable) not_needed "Nothing starts by itself here." ;;
		kill) use "${sudo}pkill $process" ;;
		logs)
			use "ls /var/log"
			note "Programs here write their logs to /var/log, or print them where they're started."
			;;
		esac
	done
	instead
}

# $1 is the job as systemd and OpenRC name it, the rest the services.
job() {
	case $1 in
	start) each "$@" ;;
	stop) each "$@" ;;
	restart | try-restart | condrestart | force-reload | reload-or-restart | try-reload-or-restart) shift && each restart "$@" ;;
	reload) each "$@" ;;
	status | is-active | is-failed | show | cat | list-dependencies) shift && each status "$@" ;;
	enable | add | on | defaults | unmask | reenable) shift && each enable "$@" ;;
	disable | del | delete | off | remove | mask | is-enabled) shift && each disable "$@" ;;
	kill) each "$@" ;;
	daemon-reload | daemon-reexec | reset-failed | preset | preset-all | set-default | isolate | edit | revert)
		not_needed "No service manager runs here."
		;;
	list-units | list-unit-files | list-timers | list-sockets | --all | -a | --failed | --status-all | "")
		use "ps"
		instead
		;;
	reboot | poweroff | halt | suspend | hibernate | hybrid-sleep | kexec | emergency | rescue | default)
		power
		;;
	*) shift && each status "$@" ;;
	esac
}

power() {
	printf "%s: this command doesn't work here. Restart or shut down Nimbus from the desktop instead.\n" "$shown" >&2
	exit 127
}

# Arguments without their options, keeping the ones that name things.
plain_words() {
	for word; do
		case $word in
		--now | --user | --system | --no-pager | --no-block | --quiet | -q | --force | -f) ;;
		*) printf '%s\n' "$word" ;;
		esac
	done
}

services() {
	case $name in
	systemctl)
		set -- $(plain_words "$@")
		shown="$name${1:+ $1}"
		job "$@"
		;;
	service | rc-service)
		# service NAME JOB
		set -- $(plain_words "$@")
		case $1 in
		--status-all | "") shown="$name $1" && job "" ;;
		esac
		shown="$name $1${2:+ $2}"
		unit=$1
		shift
		action=${1:-start}
		shift 2>/dev/null
		job "$action" "$unit" "$@"
		;;
	rc-update | update-rc.d | chkconfig)
		# rc-update add NAME, update-rc.d NAME defaults, chkconfig NAME on
		set -- $(plain_words "$@")
		case $name in
		rc-update)
			shown="$name $1"
			action=$1
			shift 2>/dev/null
			# The runlevel after the name means nothing here.
			set -- "$1"
			;;
		*)
			shown="$name $*"
			action=${2:-on}
			set -- "$1"
			;;
		esac
		case $action in
		show | "") shown=$name && job "" ;;
		esac
		job "$action" "$@"
		;;
	rc-status) job "" ;;
	sv)
		# sv JOB NAME
		shown="$name $1"
		case $1 in
		up | u) action=start ;;
		down | d) action=stop ;;
		*) action=$1 ;;
		esac
		shift 2>/dev/null
		job "$action" "$@"
		;;
	journalctl)
		unit=
		previous=
		for word; do
			case $previous in -u | --unit) unit=$word ;; esac
			case $word in --unit=*) unit=${word#--unit=} ;; esac
			previous=$word
		done
		if [ -n "$unit" ]; then
			shown="$name -u $unit"
			each logs "$unit"
		fi
		intro="Kernel messages are shown by:"
		use "dmesg"
		note "Programs here write their logs to /var/log, or print them where they're started."
		instead
		;;
	shutdown) power ;;
	esac
}
