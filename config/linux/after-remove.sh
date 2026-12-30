#!/bin/sh
# deb postrm and rpm postun. dpkg passes a word and rpm the number of versions left, so an update keeps `tw`.
case "$1" in
    remove | purge | 0)
        if [ "$(readlink /usr/bin/tw)" = two-weeks ]; then rm -f /usr/bin/tw; fi
        ;;
esac
exit 0
