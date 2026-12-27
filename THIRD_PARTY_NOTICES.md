# Third-party notices / 第三方声明

Paradise Web is an unofficial fan project. It is not affiliated with, endorsed
or sponsored by Bandai or its affiliates. Tamagotchi is a trademark of Bandai.
No game ROM, firmware image, save file or device key is included in this
repository or in the deployed site.

The project source repository is <https://github.com/syoukyokuto/tamagotchi>.
The combined project is distributed under **GNU GPL v3.0 (only)**; see
`LICENSE`. Code originating from GPL-3.0-or-later projects is used under the
GPL-3.0 terms offered by those projects. The corresponding source for the
compiled WebAssembly and the web app is in this project's repository under
`wasm/`, `vendor/` and `web/`.

## Capybara

- Source: <https://github.com/infinition/capybara>
- Version: 0.2.10, commit `071802bf754fc0440b7aa0769201f152852f89fa`
- License: GPL-3.0-only (see the vendored `LICENSE`)
- Used for: the ARM/Thumb CPU models, MMU, Sonix SNC73410 peripherals and the
  H717/Sonix emulator core. The vendored tree contains the emulator modules
  required by `ports/h717/core`, plus this project's H717 port and browser
  WebAssembly wrapper.

The H717 port and wrapper add:

- `H717ROM1` package loading (including an uncompressed 16 MiB flash image and
  packages up to 32 MiB), copy-on-write flash pages, `H717SAV1` snapshots and
  CRC-protected saves;
- the H717 idle-wait shortcuts, RTC/offline-time completion, buttons, dial,
  PWM buzzer note output and frame capture;
- local flash-page read/write and RTC accessors used by the optional local
  save modifier.

## Tama Paradise Modifier

- Project: TamaParadiseModifier (the user's native macOS modifier)
- License: GPL-3.0-or-later
- Used for: the verified Paradise settings-page layout, CRC-16/ARC page seal,
  edition/family identification, pet/points/bag field offsets, and item-catalog
  scanning. The JavaScript port is `web/modifier.js` and its worker integration
  in `web/worker.js`.

## ParaLab

- Source: <https://github.com/x43x61x69/ParaLab>
- License: GPL-3.0-or-later
- Used for: save-page layout knowledge, the settings-page CRC and item-catalog
  scanning algorithms that TamaParadiseModifier adapted and this project ported
  to JavaScript.

## Other references credited by TamaParadiseModifier

- **Paramix Studio** (`mameise/Paramix-Studio`, maintained by `x43x61x69`):
  original UART device and save research.
- **tama-para-research** (`GMMan/tama-para-research`): hardware, pinout, flash
  layout and protocol documentation used as a reference; no code was copied.
- **YMS PARTS CP2102 module documentation**: voltage confirmation reference for
  the native hardware tool; the web PWA does not use a serial port.

## WebAssembly build tooling

- `wasm-bindgen` and its generated JavaScript glue: MIT / Apache-2.0.
- `console_error_panic_hook`: MIT.
- `serde`: MIT / Apache-2.0.

These dependencies are retrieved by Cargo when building the WebAssembly module;
their source is not vendored here.

## Item names and game data

Item names shown in the local modifier are scanned at runtime from the user's
own ROM. They are not stored in this repository or served by the web app. The
web app contains no game ROM, save data, firmware, or device key.
