#!/bin/sh
# Run from the source checkout; output logs land beside this script.
# LEGACY_DIST and CHROMIUM_PATH must point to your verified installations.
set -u
: "${LEGACY_DIST:?required}" "${CHROMIUM_PATH:?required}"
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
full='^bibliography:|^note links:|^note link traffic:|^reading appearance:|^reading appearance traffic:|^reading type:|^reading excerpt:|^search context:|^search traffic guard:'
focus='^reading type: (trace delayed|character.*320)|^reading appearance: same visible.*320|^reading appearance traffic:'
export READING_TYPE_TRACE=1
unset READING_WALL_LAYERS
failed=0
READING_WALL_LAYERS=1 node --test --test-name-pattern="decoded image|trace delayed sakura|painted but wrong" tests/app.test.browser.cjs >"$here/layers-4.log" 2>&1 || failed=1
for name in owner-58 repeat-1 repeat-2 repeat-3; do
 if [ "$name" = owner-58 ]; then pattern=$full; else pattern=$focus; fi
 node --test --test-name-pattern="$pattern" tests/app.test.browser.cjs >"$here/$name.log" 2>&1 || failed=1
done
exit "$failed"
