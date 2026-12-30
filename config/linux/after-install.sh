#!/bin/sh
# deb postinst and rpm post: `tw` beside `two-weeks`, only when nothing else has the name (docs/cli.md).
# No percent sign in this file: the rpm spec would read it as a macro.
if [ ! -e /usr/bin/tw ] && [ ! -L /usr/bin/tw ] && ! command -v tw >/dev/null 2>&1; then
    ln -s two-weeks /usr/bin/tw || true
elif [ "$(readlink /usr/bin/tw)" != two-weeks ]; then
    echo "two-weeks: something else is called tw, so only the two-weeks command was added"
fi
exit 0
