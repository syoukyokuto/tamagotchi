#!/usr/bin/env bash
# Rebuild the WebAssembly package used by web/.
#
# Requirements:
#   rustup target add wasm32-unknown-unknown
#   cargo install wasm-pack   (or install wasm-pack another way)
#
# After rebuilding, bump the VERSION constant in web/sw.js whenever the
# cached app shell or wasm package changes, otherwise installed PWAs will
# keep serving the old cache until their next service-worker update check.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if ! command -v wasm-pack >/dev/null 2>&1; then
  echo "wasm-pack was not found on PATH." >&2
  echo "Install it, then run: rustup target add wasm32-unknown-unknown" >&2
  exit 1
fi

cd "$ROOT/wasm"
wasm-pack build --release --target web --out-dir ../web/pkg --out-name paradise_wasm
cd "$ROOT"

# wasm-pack creates web/pkg/.gitignore containing '*'. The package is part of
# the deployable static site, so remove that file. The root .gitignore also
# ignores it if wasm-pack recreates it.
rm -f web/pkg/.gitignore
echo "Built web/pkg. Remember to bump VERSION in web/sw.js if the assets changed."
