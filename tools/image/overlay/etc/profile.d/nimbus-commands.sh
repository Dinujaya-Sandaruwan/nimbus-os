# Commands from other systems say what to use here instead, and missing
# commands name the package that installs them (see command-help). Only
# in interactive shells: install scripts that look for apt-get or
# systemctl to work out the system must not find them.

case $- in
*i*)
	# ash passes only the command's name, so the commands that take
	# arguments worth translating are aliases as well.
	command_not_found_handle() {
		/usr/local/libexec/nimbus/command-help "$@"
	}

	for _name in \
		apt apt-get apt-cache apt-file apt-mark apt-key aptitude nala \
		add-apt-repository apt-add-repository dpkg dpkg-query dpkg-reconfigure \
		yum dnf microdnf tdnf rpm yum-config-manager zypper \
		pacman yay paru pamac emerge xbps-install xbps-remove xbps-query \
		nix-env nix-shell nix-channel nix snap flatpak brew pkg pkg_add \
		choco winget scoop \
		systemctl service rc-service rc-update update-rc.d chkconfig sv journalctl shutdown \
		useradd usermod userdel groupadd groupdel gpasswd timedatectl hostnamectl ss \
		dir ipconfig taskkill where notepad copy xcopy move del erase ren md rd findstr mklink tracert; do
		alias "$_name=/usr/local/libexec/nimbus/command-help $_name"
	done
	unset _name
	;;
esac
