#!/bin/sh
set -eu
cd "$(dirname "$0")"
export PATH="$PWD/.t3/toolchain/bin:$PWD/node_modules/.bin:$PATH"
export T3CODE_DEV_INSTANCE=agentharbor
exec node scripts/dev-runner.ts dev --home-dir "$HOME/.agentharbor" --no-seed --browser "$@"
