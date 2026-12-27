# Vendored Capybara source

This directory contains the minimal Capybara emulator sources needed by the
Paradise Web WebAssembly build.

- Upstream: <https://github.com/infinition/capybara>
- Version: 0.2.10
- Commit: `071802bf754fc0440b7aa0769201f152852f89fa`
- License: GPL-3.0-only (see `LICENSE`)

## Included

- `src/emulator/cpu/`
- `src/emulator/mmu/`
- `src/emulator/peripherals/`
- `src/emulator/attente_te.rs`
- `ports/h717/core/` — the H717/SNC73410 port and browser-facing core, with this
  project's additional flash/RTC/wasm-facing changes.

The H717 port's `src/emulator.rs` declares the four emulator modules above via
relative `#[path]` includes, so the directory layout of the upstream source is
preserved.

## Not included

The desktop GUI, frontend, examples, tests, assets, `target/` build output and
the upstream `.git` directory are not needed by the WebAssembly build. The
upstream repository at the commit above contains the full desktop project and
its history.

The upstream examples are deliberately not vendored here: the release tree
contains no device keys, ROMs, saves, or test fixtures.
