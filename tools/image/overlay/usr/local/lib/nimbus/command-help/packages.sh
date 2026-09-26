# Other systems' package managers, for command-help: works out what the
# command was asked to do and says the apk command that does it.

# Whether $1 is a package here (anything is when the list wasn't built).
known() {
	[ ! -r "$share/packages" ] || grep -qxF -- "$1" "$share/packages"
}

# Sets $result to the package here for another system's package $1: its
# names, nothing when none is needed, or "?NAME" when there is none.
translate() {
	result=
	name=${1%%[=<>:@]*}
	name=${name##*/}
	case $name in *[A-Z]*) name=$(printf '%s' "$name" | tr 'A-Z' 'a-z') ;; esac
	[ -n "$name" ] || return
	if mapped=$(awk -v name="$name" '$1 == name { $1 = ""; print substr($0, 2); found = 1; exit }
		END { exit !found }' "$share/package-names" 2>/dev/null); then
		[ "$mapped" = - ] || result=$mapped
		return
	fi
	if known "$name"; then
		result=$name
		return
	fi
	case $name in
	python3-* | python-*) try=py3-${name#*-} ;;
	*-devel) try=${name%-devel}-dev ;;
	lib*-dev) try=${name#lib} ;;
	*) try= ;;
	esac
	if [ -n "$try" ] && known "$try"; then
		result=$try
		return
	fi
	result="?$name"
}

# What apk search should look for to find package $1.
search_word() {
	word=$1
	for suffix in -bin -git -browser -stable -desktop -full -nox; do word=${word%"$suffix"}; done
	printf '%s' "$word"
}

# Sorts package arguments into $found (names here), $unknown (not a package
# here), $skipped (not needed here) and $files (packages made for other
# systems, whose names go in $unknown too).
resolve() {
	found=
	unknown=
	skipped=
	files=
	for argument; do
		case $argument in
		-*) ;;
		*.deb | *.rpm | *.pkg.tar* | *.snap | *.flatpakref | *.xbps | *.tbz | *.txz)
			files="$files ${argument##*/}"
			base=${argument##*/}
			base=${base%%_*}
			base=${base%%-[0-9]*}
			unknown="$unknown ${base%.*}"
			;;
		*)
			translate "$argument"
			case $result in
			"") skipped="$skipped $argument" ;;
			"?"*) unknown="$unknown ${result#?}" ;;
			*) found="$found $result" ;;
			esac
			;;
		esac
	done
}

# Notes about the packages resolve couldn't find.
explain_unknown() {
	if [ -n "$files" ]; then
		note "Packages made for other systems ($(echo $files)) can't be installed here."
		note "apk search finds the same software in packages made for this one."
	elif [ -n "$unknown" ]; then
		set -- $unknown
		if [ $# -gt 1 ]; then
			note "There are no packages called $(echo $unknown) here; apk search finds what they're called."
		else
			note "There's no package called $1 here; apk search finds what it's called."
		fi
	fi
	if [ -n "$skipped" ]; then note "Not needed here:$skipped."; fi
}

search_unknown() {
	for package in $unknown; do use "apk search $(search_word "$package")"; done
}

install() {
	resolve "$@"
	if [ -z "$found$unknown" ]; then
		if [ -n "$skipped" ]; then not_needed "Nothing needs installing for$skipped."; fi
		use "${sudo}apk add PACKAGE"
	fi
	if [ -n "$found" ]; then use "${sudo}apk add$found"; fi
	search_unknown
	explain_unknown
	instead
}

# Runs the everyday package job $1 (named as apt names it, more or less)
# on the packages or words that follow.
act() {
	job=$1
	shift
	case $job in
	install) install "$@" ;;
	reinstall | remove | upgrade | info | files | depends | rdepends | download | hold | unhold)
		resolve "$@"
		command=
		case $job in
		reinstall) command="${sudo}apk fix" ;;
		remove) command="${sudo}apk del" ;;
		upgrade) if [ -n "$found$unknown" ]; then command="${sudo}apk add --upgrade"; fi ;;
		info) command="apk info -a" ;;
		files) command="apk info -L" ;;
		depends) command="apk info -R" ;;
		rdepends) command="apk info -r" ;;
		download) command="apk fetch" ;;
		hold)
			for package in $found; do use "${sudo}apk add '$package=VERSION'"; done
			note "apk keeps a package at the version its name is added with; apk policy lists them."
			;;
		unhold) command="${sudo}apk add" ;;
		esac
		if [ -z "$command" ] && [ "$job" = upgrade ]; then
			use "${sudo}apk update"
			use "${sudo}apk upgrade"
		elif [ -n "$command" ]; then
			if [ -n "$found" ]; then
				use "$command$found"
			elif [ -z "$unknown" ]; then
				use "$command PACKAGE"
			fi
		fi
		search_unknown
		explain_unknown
		;;
	refresh) use "${sudo}apk update" ;;
	search)
		words=
		for word; do case $word in -*) ;; *) words="$words $word" ;; esac; done
		use "apk search${words:- WORD}"
		;;
	owner | provides)
		for thing; do
			case $thing in
			-*) ;;
			/*) use "apk info --who-owns $thing" ;;
			*) if [ "$job" = owner ] && path=$(command -v "$thing" 2>/dev/null) && [ "${path#/}" != "$path" ]; then
				use "apk info --who-owns $path"
			else
				use "apk search cmd:${thing##*/}"
			fi ;;
			esac
		done
		if [ -z "$use" ]; then use "apk info --who-owns FILE"; fi
		;;
	installed | upgradable | available)
		words=
		for word; do case $word in -*) ;; *) words="$words '$word'" ;; esac; done
		use "apk list --$job$words"
		;;
	repos) use "cat /etc/apk/repositories" ;;
	add-repo)
		intro="Other systems' repositories can't be used here. Look for the software with:"
		use "apk search WORD"
		;;
	fix) use "${sudo}apk fix" ;;
	clean) not_needed "apk keeps no downloaded packages." ;;
	autoremove) not_needed "apk removes dependencies nothing uses any more by itself." ;;
	keys) not_needed "Packages are checked against the keys installed with the system." ;;
	build-deps)
		use "${sudo}apk add build-base"
		note "Each project's own instructions list the other packages it builds with."
		;;
	*)
		intro="Use apk:"
		use "${sudo}apk add PACKAGE         install software"
		use "${sudo}apk del PACKAGE         remove it"
		use "${sudo}apk update              get the latest package lists"
		use "${sudo}apk upgrade             upgrade everything installed"
		use "apk search WORD              find packages"
		use "apk info -a PACKAGE          about a package"
		use "apk list --installed         what's installed"
		;;
	esac
	instead
}

# The words that aren't options, for managers whose options take no values.
words() {
	for word; do case $word in -*) ;; *) printf '%s\n' "$word" ;; esac; done
}

# $1 is the command's verb, $2 what the manager calls a refresh ("update"
# in apt means refresh, in dnf it means upgrade), the rest the arguments.
verb() {
	verb=$1
	update=$2
	shift 2
	shown="$name $verb"
	case $verb in
	install | in | i | add | localinstall | build | get | satisfy)
		act install "$@"
		;;
	reinstall | rei) act reinstall "$@" ;;
	remove | rm | purge | erase | uninstall | del | delete | unmerge | autopurge)
		if [ "$verb" = autopurge ] && [ -z "$(words "$@")" ]; then act autoremove; fi
		act remove "$@"
		;;
	autoremove | autoclean | orphans)
		if [ -n "$(words "$@")" ]; then act remove "$@"; fi
		act autoremove
		;;
	clean | cleanup | clean-all | makecache-clean) act clean ;;
	update | up | refresh | ref | sync | makecache | selfupdate | check-update | check-upgrade | checkupdates)
		case $verb in
		update | up) if [ "$update" = upgrade ]; then act upgrade "$@"; fi ;;
		esac
		case $verb in
		check-update | check-upgrade | checkupdates)
			use "${sudo}apk update"
			act upgradable
			;;
		esac
		act refresh
		;;
	upgrade | full-upgrade | dist-upgrade | safe-upgrade | dup | distro-sync | dsync | upgrade-all | patch) act upgrade "$@" ;;
	outdated | list-updates | lu) act upgradable ;;
	pkgnames) act available ;;
	search | se | find | query | s) act search "$@" ;;
	show | info | if | showpkg | madison | policy | home | desc) act info "$@" ;;
	list | ls | list-installed | packages | pa)
		case " $* " in
		*" --upgradable "* | *" --upgradeable "* | *" updates "* | *" --updates "* | *" --upgrades "*) act upgradable ;;
		*" --all-versions "* | *" available "* | *" --available "* | *" -a "*) act available $(words "$@") ;;
		*) act installed $(words "$@") ;;
		esac
		;;
	files | contents | listfiles) act files "$@" ;;
	provides | whatprovides | wp | what-provides | which | owns) act provides "$@" ;;
	depends | deps | deplist | uses) act depends "$@" ;;
	rdepends | rdeps | required-by) act rdepends "$@" ;;
	download | fetch | source) act download "$@" ;;
	build-dep | builddep) act build-deps ;;
	repolist | repos | lr | sources | edit-sources | remotes | channel) act repos ;;
	addrepo | ar | remote-add | tap | bucket | config-manager | copr) act add-repo ;;
	check | fix | fix-broken | verify) act fix ;;
	hold | lock | pin | al | addlock) act hold "$@" ;;
	unhold | unlock | unpin | rl | removelock) act unhold "$@" ;;
	*) act help ;;
	esac
}

# Sets $skip to how many arguments come before the verb, and $verb to it.
shift_to_verb() {
	skip=0
	verb=
	for word; do
		skip=$((skip + 1))
		case $word in
		-*) ;;
		*)
			verb=$word
			return
			;;
		esac
	done
}

# apt, apt-get, aptitude and nala: `apt [OPTION...] VERB [PACKAGE...]`.
apt_like() {
	case " $* " in
	*" -f "* | *" --fix-broken "*) if [ -z "$(words "$@")" ] || [ "$(words "$@")" = install ]; then
		shown="$name --fix-broken"
		act fix
	fi ;;
	esac
	shift_to_verb "$@"
	if [ -z "$verb" ]; then act help; fi
	options=
	for word; do case $word in --installed | --upgradable | --upgradeable | --all-versions) options="$options $word" ;; esac; done
	shift "$skip"
	case $verb in
	moo) not_needed "There are no cows either." ;;
	esac
	verb "$verb" refresh "$@" $options
}

dpkg_like() {
	first=
	for word; do case $word in -*) first=$word && break ;; esac; done
	rest=$(words "$@")
	shown="$name $first"
	case $first in
	-i | --install | -x | --extract | --unpack) act install "$@" ;;
	-l | --list) act installed $rest ;;
	-L | --listfiles) act files $rest ;;
	-S | --search) act owner $rest ;;
	-s | --status | -p | --print-avail | -I | --info) act info $rest ;;
	-W | --show) act installed $rest ;;
	-r | --remove | -P | --purge) act remove $rest ;;
	--configure | --audit | -C) act fix ;;
	--get-selections) use "cat /etc/apk/world" ;;
	--print-architecture) use "apk --print-arch" ;;
	--add-architecture | --set-selections) not_needed "Every package is made for this system's architecture." ;;
	*) act help ;;
	esac
	instead
}

rpm_like() {
	flags=
	for word; do
		case $word in
		--query) flags="${flags}q" ;;
		--all) flags="${flags}a" ;;
		--install | --upgrade | --freshen) flags="${flags}i" ;;
		--erase) flags="${flags}e" ;;
		--import) flags="${flags}k" ;;
		--*) ;;
		-*) flags="$flags${word#-}" ;;
		esac
	done
	rest=$(words "$@")
	shown="$name -$flags"
	case $flags in
	*k*) act keys ;;
	*q*)
		case $flags in
		*a*) act installed $rest ;;
		*i*) act info $rest ;;
		*l*) act files $rest ;;
		*f*) act owner $rest ;;
		*R*) act depends $rest ;;
		*) act info $rest ;;
		esac
		;;
	*[iUF]*) act install "$@" ;;
	*e*) act remove $rest ;;
	*V*) act fix ;;
	*) act help ;;
	esac
}

# pacman and the helpers that work like it: `pacman -Syu`, `yay -S NAME`.
pacman_like() {
	flags=
	for word; do
		case $word in
		--sync) flags="${flags}S" ;;
		--remove) flags="${flags}R" ;;
		--query) flags="${flags}Q" ;;
		--upgrade) flags="${flags}U" ;;
		--files) flags="${flags}F" ;;
		--refresh) flags="${flags}y" ;;
		--sysupgrade) flags="${flags}u" ;;
		--search) flags="${flags}s" ;;
		--info) flags="${flags}i" ;;
		--list) flags="${flags}l" ;;
		--owns) flags="${flags}o" ;;
		--clean) flags="${flags}c" ;;
		--*) ;;
		-*) flags="$flags${word#-}" ;;
		esac
	done
	rest=$(words "$@")
	shown="$name${flags:+ -$flags}"
	case $flags in
	"")
		# yay and paru alone upgrade everything; with words, they search.
		case $name in
		yay | paru)
			if [ -n "$rest" ]; then act search $rest; fi
			act upgrade
			;;
		esac
		act help
		;;
	*S*)
		case $flags in
		*s*) act search $rest ;;
		*i*) act info $rest ;;
		*c*) act clean ;;
		*l*) act available ;;
		*g*) act search $rest ;;
		esac
		case $flags in *y*) use "${sudo}apk update" ;; esac
		case $flags in *u*) use "${sudo}apk upgrade" ;; esac
		if [ -n "$rest" ]; then
			resolve $rest
			if [ -n "$found" ]; then use "${sudo}apk add$found"; fi
			search_unknown
			explain_unknown
		fi
		if [ -z "$use" ]; then act help; fi
		instead
		;;
	*R*) act remove $rest ;;
	*U*) act install "$@" ;;
	*F*) act provides $rest ;;
	*Q*)
		case $flags in
		*i*) act info $rest ;;
		*l*) act files $rest ;;
		*o*) act owner $rest ;;
		*s*) act installed $(for word in $rest; do printf '*%s*\n' "$word"; done) ;;
		*u*) act upgradable ;;
		*e*) act installed ;;
		*dt*) act autoremove ;;
		*k*) act fix ;;
		*) act installed $rest ;;
		esac
		;;
	*D*) not_needed "apk keeps track of why each package is installed by itself." ;;
	*) act help ;;
	esac
}

emerge_like() {
	rest=$(words "$@")
	case " $* " in
	*" --sync "*) shown="$name --sync" && act refresh ;;
	*" --search "* | *" -s "* | *" --searchdesc "* | *" -S "*) shown="$name --search" && act search $rest ;;
	*" --unmerge "* | *" -C "* | *" --depclean "* | *" -c "*)
		shown="$name --depclean"
		if [ -n "$rest" ]; then act remove $rest; fi
		act autoremove
		;;
	*" @world "* | *" world "*) shown="$name @world" && act upgrade ;;
	*" --info "*) act info $rest ;;
	esac
	if [ -z "$rest" ]; then act help; fi
	act install $rest
}

xbps_like() {
	rest=$(words "$@")
	flags=
	for word; do case $word in --*) ;; -*) flags="$flags${word#-}" ;; esac; done
	shown="$name${flags:+ -$flags}"
	case $name in
	xbps-install)
		case $flags in *S*) use "${sudo}apk update" ;; esac
		case $flags in *u*) use "${sudo}apk upgrade" ;; esac
		if [ -z "$rest" ] && [ -n "$use" ]; then instead; fi
		act install $rest
		;;
	xbps-remove)
		if [ -n "$rest" ]; then act remove $rest; fi
		case $flags in *[oO]*) act autoremove ;; esac
		act help
		;;
	xbps-query)
		case $flags in
		*s*) act search $rest ;;
		*l*) act installed ;;
		*f*) act files $rest ;;
		*o*) act owner $rest ;;
		*x*) act depends $rest ;;
		*X*) act rdepends $rest ;;
		*) act info $rest ;;
		esac
		;;
	esac
}

# Nix names packages by attribute, like nixpkgs.hello or nixpkgs#hello.
nix_name() {
	for word; do
		word=${word#nixpkgs.}
		word=${word#nixos.}
		printf '%s\n' "${word#*#}"
	done
}

nix_like() {
	rest=$(words "$@")
	case $name in
	nix-env)
		case " $* " in
		*" -i"* | *" --install "*) shown="$name --install" && act install $(nix_name $rest) ;;
		*" -e "* | *" --uninstall "*) shown="$name --uninstall" && act remove $(nix_name $rest) ;;
		*" -u"* | *" --upgrade "*) shown="$name --upgrade" && act upgrade ;;
		*" -qa"*) shown="$name --query" && act search $(nix_name $rest) ;;
		*" -q"* | *" --query "*) shown="$name --query" && act installed ;;
		esac
		;;
	nix-shell)
		shown="$name -p"
		case " $* " in *" -p "* | *" --packages "*) act install $(nix_name $rest) ;; esac
		;;
	nix-channel)
		case " $* " in *" --update "*) shown="$name --update" && act refresh ;; esac
		act add-repo
		;;
	nix)
		shift_to_verb "$@"
		shift "$skip"
		case $verb in
		profile)
			shift_to_verb "$@"
			shift "$skip"
			shown="nix profile $verb"
			case $verb in
			install | add) act install $(nix_name $(words "$@")) ;;
			remove) act remove $(nix_name $(words "$@")) ;;
			upgrade) act upgrade ;;
			list) act installed ;;
			esac
			;;
		search) shown="nix search" && act search $(nix_name $(words "$@")) ;;
		shell | run | develop) shown="nix $verb" && act install $(nix_name $(words "$@")) ;;
		esac
		;;
	esac
	act help
}

# Flatpak and similar IDs name the program last: org.gimp.GIMP is gimp.
app_ids() {
	for word; do
		case $word in
		flathub | flathub-beta | fedora | gnome-nightly | kdeapps) ;;
		*.*) word=${word##*.} && printf '%s\n' "$word" ;;
		*) printf '%s\n' "$word" ;;
		esac
	done
}

flatpak_like() {
	shift_to_verb "$@"
	shift "$skip"
	shown="$name $verb"
	rest=$(app_ids $(words "$@"))
	case $verb in
	run)
		set -- $rest
		use "${1:-PROGRAM}"
		note "Programs here are installed with apk: ${sudo}apk add ${1:-PACKAGE}"
		instead
		;;
	install | uninstall | update | search | info | list) ;;
	remote-add | remotes | remote-ls) act add-repo ;;
	*) act help ;;
	esac
	verb "$verb" upgrade $rest
}

packages() {
	case $name in
	apt | apt-get | aptitude | nala) apt_like "$@" ;;
	apt-cache)
		shift_to_verb "$@"
		shift "$skip"
		verb "${verb:-help}" refresh "$@"
		;;
	apt-file)
		shift_to_verb "$@"
		shift "$skip"
		shown="$name $verb"
		case $verb in
		search | find) act provides "$@" ;;
		list | show) act files "$@" ;;
		update) act refresh ;;
		esac
		act help
		;;
	apt-mark)
		shift_to_verb "$@"
		shift "$skip"
		shown="$name $verb"
		case $verb in
		hold) act hold "$@" ;;
		unhold | manual) act unhold "$@" ;;
		showhold | showmanual) use "cat /etc/apk/world" && instead ;;
		auto) not_needed "apk removes what nothing needs any more by itself." ;;
		esac
		act help
		;;
	apt-key) act keys ;;
	add-apt-repository | apt-add-repository | yum-config-manager) act add-repo ;;
	dpkg | dpkg-query) dpkg_like "$@" ;;
	dpkg-reconfigure)
		shown="$name $*"
		case $* in
		*locales*) use "${sudo}apk add musl-locales" && instead ;;
		*tzdata*)
			use "${sudo}ln -sf /usr/share/zoneinfo/REGION/CITY /etc/localtime"
			note "ls /usr/share/zoneinfo lists the regions and cities."
			instead
			;;
		esac
		not_needed "Packages are set up as they're installed."
		;;
	yum | dnf | microdnf | tdnf)
		shift_to_verb "$@"
		shift "$skip"
		case $verb in
		group | groups) shift_to_verb "$@" && shift "$skip" && verb=group$verb ;;
		config-manager | copr) act add-repo ;;
		history) use "cat /etc/apk/world" && instead ;;
		esac
		case $verb in
		groupinstall | groupupdate)
			shown="$name groupinstall"
			case $(echo "$*" | tr 'A-Z' 'a-z') in
			*development*) act install build-base ;;
			*) act search "$@" ;;
			esac
			;;
		groupremove | groupdelete | grouperase) act remove "$@" ;;
		grouplist | grouplists | groupinfo | groupsummary) act search "$@" ;;
		esac
		verb "${verb:-help}" upgrade "$@"
		;;
	rpm) rpm_like "$@" ;;
	zypper)
		shift_to_verb "$@"
		shift "$skip"
		verb "${verb:-help}" upgrade "$@"
		;;
	pacman | yay | paru) pacman_like "$@" ;;
	pamac)
		shift_to_verb "$@"
		shift "$skip"
		verb "${verb:-help}" upgrade "$@"
		;;
	emerge) emerge_like "$@" ;;
	xbps-install | xbps-remove | xbps-query) xbps_like "$@" ;;
	nix-env | nix-shell | nix-channel | nix) nix_like "$@" ;;
	snap)
		shift_to_verb "$@"
		shift "$skip"
		case $verb in
		run) set -- $(words "$@") && use "${1:-PROGRAM}" && instead ;;
		refresh) shown="$name refresh" && act upgrade ;;
		esac
		verb "${verb:-help}" upgrade $(words "$@")
		;;
	flatpak) flatpak_like "$@" ;;
	brew | pkg | pkg_add)
		shift_to_verb "$@"
		shift "$skip"
		if [ "$name" = pkg_add ]; then act install "$verb" "$@"; fi
		verb "${verb:-help}" refresh $(words "$@")
		;;
	choco | winget | scoop)
		shift_to_verb "$@"
		shift "$skip"
		# Windows options take values (--id NAME, --source NAME).
		verb "${verb:-help}" upgrade $(app_ids $(words "$@"))
		;;
	esac
	act help
}
