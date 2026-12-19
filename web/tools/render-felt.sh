#!/bin/sh
# Renders felt scenes side by side, two Blenders at a time so an 8 GB GPU copes.
#   sh tools/render-felt.sh [draft] scene scene ...      (BLENDER=path to override the binary)
cd "$(dirname "$0")/.." || exit 1
mkdir -p tools/_renders
mode=
[ "$1" = draft ] && { mode=draft; shift; }
export mode BLENDER="${BLENDER:-/d/blender.exe}"
printf '%s\n' "$@" | xargs -P "${JOBS:-2}" -I{} sh -c '
  t=$(date +%s)
  "$BLENDER" -b -P tools/felt_scenes.py -- {} $mode > tools/_renders/{}.log 2>&1
  if grep -q "^RENDERED" tools/_renders/{}.log; then echo "{} ok $(( $(date +%s) - t ))s"
  else echo "{} FAILED"; grep -E "Error|File .*(felt|feltlib)" tools/_renders/{}.log | tail -6; fi'
