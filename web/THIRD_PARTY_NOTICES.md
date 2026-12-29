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
- Version: 0.3.37, commit `e1b3e447f8885df759acb65d354033b1351e89b8`
- License: GPL-3.0-or-later
- Used for: the save-page layout knowledge, settings-page CRC and item-catalog
  scanning that TamaParadiseModifier adapted; and, from the latest Save Editor,
  the Tama File/mission/Cell field model, the ROM character/text table parsing,
  the Tama-own-file appearance updates and the standalone 54-byte appearance
  rebuild patch. The new advanced save-editor code in `web/modifier.js` and
  `web/worker.js` is a JavaScript port of those verified layouts.

## Paramix Studio

- Source: <https://github.com/mameise/Paramix-Studio>
- Version: 1.7.8, commit `8f7c6a61a9eedf2d5f9b7ceba197385dd153255f`
- License: GPL-3.0-or-later
- Used for: save-page character/Tama File page scanning (the TAMA_ANY pass),
  and as the source of the device-menu analysis. The web modifier ports only
  the verified save fields and the standalone appearance rebuild patch; it does
  not install the Paramix device menu, its AUTO CARE care-tick hook, its
  POINTS NEVER DROP runtime patch, or its six-field/shop ROM patches.

## TamaParaGenerator v2 (online character previews)

- Source: <https://github.com/iceomort/tamaparageneratorv2>
- Live site used for the preview assets:
  <https://iceomort.github.io/tamaparageneratorv2/>
- Version analyzed: commit `11275185c905edd9b8ce1cb6449f50434329b10f`
- The preview feature loads character body/eyes/mouth sprites, palette index
  maps, per-character palettes, eye/mouth offsets and colour palette data from
  that public fan site at runtime.  Those character images are Bandai game
  assets and are **not** distributed in this repository or cached by this
  PWA's Service Worker.  The fan project has no separate license file in its
  repository; its character data/field mappings are credited there to the
  Tamagotchi Paradise wiki.  Rights to the character art remain with Bandai.
- The preview requires network access.  Editing, game execution and backups
  continue to work when the preview source is unavailable.

## Other references credited by TamaParadiseModifier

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

Item and character names shown in the local modifier are scanned at runtime from
the user's own ROM. Character preview pictures are fetched at runtime from the
public TamaParaGenerator v2 fan site, not stored in this repository. The web app
contains no game ROM, save data, firmware, or device key.

## xBRZ

The optional LCD filter uses [xbrz-js 1.9.2](https://github.com/Jimbly/xbrz-js), a JavaScript port of Zenju’s xBRZ, under GPL-3.0. Adapted ES module source is included in xbrz.js. See LICENSE.
