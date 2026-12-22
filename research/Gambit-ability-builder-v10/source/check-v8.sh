#!/bin/sh
set -eu
cd "$(dirname "$0")"
bun build.ts
node verify-catalog.cjs
node catalog-baseline.cjs > baseline-results.txt
head -16 baseline-results.txt
tail -1 baseline-results.txt
node catalog-scenarios.cjs 5000
node pilots.cjs
node runtime-v3.cjs
node social-check.cjs
node tactics-check.cjs
node salem-check.cjs
node copy-check.cjs
node expansion-check.cjs
N=10000 node engine-check.cjs
node qa-saves.cjs
node qa-salem-filter.cjs
node qa-win-target.cjs
node qa-v3.cjs
node qa-editor-integration.cjs
node qa-sim.cjs
node qa-social-ui.cjs
node qa-story.cjs
node qa-flows.cjs
node map-check.cjs
node map-v3.cjs
node qa-map.cjs
node victory-check.cjs
node experiments-check.cjs
node injury-check.cjs
node qa-rules.cjs
node qa-experiments.cjs
node qa-injuries.cjs
node v7-study-check.cjs
node v7-report-check.cjs
node v8-avalon.cjs --verify
node avalon-chart.cjs
node qa-avalon-chart.cjs
node qa-avalon-batches.cjs
node qa-compatibility.cjs
