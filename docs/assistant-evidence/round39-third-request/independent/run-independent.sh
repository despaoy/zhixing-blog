#!/usr/bin/env bash
# In a disposable copy of dist/ + tests/ from the frozen handoff. Run serially.
# Native Chromium/Edge and Playwright must already be supplied by the operator.
set -u
status=0
here="$(cd "$(dirname "$0")";pwd)"
out="${REVIEW_OUT:-$here}"
: "${CHROMIUM_PATH:?set CHROMIUM_PATH to browser executable under test}"
app=tests/app.test.browser.cjs
run(){
 local tag="$1" p="$2" layers="$3" m="${4:-}" expected="${5:-0}"
 local log="$out/$tag.log" rc
 if [ -n "$m" ]; then
   READING_WALL_LAYERS="$layers" READING_TYPE_TRACE=1 REVIEW_CONTROL="$m" node -r "$here/mutate.cjs" --test --test-name-pattern "$p" "$app" >"$log" 2>&1; rc=$?
 else
   READING_WALL_LAYERS="$layers" READING_TYPE_TRACE=1 node --test --test-name-pattern "$p" "$app" >"$log" 2>&1; rc=$?
 fi
 printf '%s actual=%s expected=%s\n' "$tag" "$rc" "$expected" | tee -a "$out/result-codes.txt"
 if [ "$m" != "" ]; then grep '^INDEPENDENT_CONTROL' "$log" | tail -1; fi
 if [ "$rc" -ne "$expected" ]; then status=1; fi
}
case "${1:-primary}" in
 official8)
 run final-official-layers 'reading appearance: same visible paragraph, clipboard, keyboard and list at 320 light|decoded image (is not|reports and rejects)|split 200 header and|trace delayed sakura|restore (pending|settled)|a painted but wrong' 1
 ;;
 owner320)
 run final-owner-320-light 'reading type: character.*at 320 light$' 0
 ;;
 primary)
 run final-unmodified 'reading appearance: same visible paragraph, clipboard, keyboard and list at 320 (light|dark)|decoded image (is not|reports and rejects)|split 200 header and|trace delayed sakura|restore settled|painted but wrong' 0
 ;;
 layers)
 run final-layers 'trace delayed sakura|decoded image is not a painted|a painted but wrong' 1
 ;;
 mutations)
 run final-reference-early-extra 'trace delayed sakura' 0 reference-early-extra 1
 run final-reference-css-consumer 'trace delayed sakura' 1 reference-css-consumer 1
 run final-two-real-pixels 'same visible paragraph, clipboard, keyboard and list at 320 dark' 0 two-real-pixels 1
 run final-wrong-css 'same visible paragraph, clipboard, keyboard and list at 320 dark' 0 wrong-css 1
 run final-unmodified-toggle-extra 'restore settled' 0 unmodified-toggle-extra 1
 run final-reference-first-only 'trace delayed sakura' 1 reference-first-only 1
 run final-reference-repeat-only 'trace delayed sakura' 1 reference-repeat-only 1
 run final-last-close-extra 'restore settled' 0 last-close-extra 1
 ;;
 *) printf 'unknown mode: %s\n' "$1" >&2; exit 2 ;;
esac
if [ "${1:-primary}" = mutations ]; then python3 "$here/validate-controls.py" "$out" || status=1; fi
exit "$status"
