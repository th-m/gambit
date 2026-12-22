#!/bin/sh
set -eu
cd "$(dirname "$0")"
export PATH="$HOME/.cargo/bin:$PATH"
export GAMBIT_REPO="${GAMBIT_REPO:-$PWD/shared}"
bun build.ts
cargo test --manifest-path "$GAMBIT_REPO/backend/variants/Cargo.toml" --locked
cargo clippy --manifest-path "$GAMBIT_REPO/backend/variants/Cargo.toml" --all-targets --locked -- -D warnings
# The reference rules open first. Everything from v8 to v10 describes Gambit
# classic, so those checks run on the same build with classic selected.
node qa-v11-reference.cjs
sed 's/const defaultRuleset=1;/const defaultRuleset=0;/' dist/gambit-characters.html > dist/classic-first.html
export GUIDE="$PWD/dist/classic-first.html"
for test in qa-v10-catalog v9-behavior-check qa-v9-kernel qa-v9-formats qa-v9-drafts qa-v9-avalon \
  verify-catalog catalog-scenarios social-check tactics-check salem-check copy-check \
  expansion-check injury-check experiments-check victory-check qa-saves qa-salem-filter \
  qa-editor-integration qa-win-target qa-sim qa-social-ui qa-story qa-flows qa-map \
  qa-compatibility qa-rules qa-experiments qa-injuries qa-avalon-batches; do
  echo "Running $test"
  node "$test.cjs"
done
if test -f "${OLD_GUIDE:-../../Gambit-ability-builder-v8/gambit-characters.html}"; then
  node qa-v9-transfer.cjs
else
  echo "Transfer test skipped. Set OLD_GUIDE to a v8 file."
fi
if test -f "${V9_GUIDE:-../../Gambit-ability-builder-v9/gambit-characters.html}"; then
  node qa-v10-transfer.cjs
else
  echo "Named setup migration test skipped. Set V9_GUIDE to a v9 file."
fi
bun qa-formats-evidence.ts
rm dist/classic-first.html
bun qa-formats-report.ts
echo "Guide checks passed."
