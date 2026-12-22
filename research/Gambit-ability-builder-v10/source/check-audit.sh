#!/bin/sh
set -eu
cd "$(dirname "$0")"
audit="${GAMBIT_PREVIOUS:-$PWD/../../Gambit-audit-corrections}"
export GAMBIT_AUDIT="$audit/checks"
export GAMBIT_SRC="$PWD"
export GAMBIT_CATALOG="$PWD/dist/gambit-characters.json"
for script in regression/check.cjs design/escort/regression.cjs design/bell/regression.cjs design/captain/regression.cjs design/views/regression.cjs; do
  node "$audit/$script" "$PWD"
done
