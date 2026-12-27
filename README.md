# Paradise Web

一个在浏览器里运行你自己拥有的 **Tamagotchi Paradise** ROM 的非官方粉丝 PWA。
模拟器核心基于最新 [Capybara](https://github.com/infinition/capybara)
（H717 / Sonix SNC73410 端口），所有 ROM、存档和设备密钥都只留在你的设备上。

- 源代码：<https://github.com/syoukyokuto/tamagotchi>
- 在线站点：<https://syoukyokuto.github.io/tamagotchi/>

> 本项目与 Bandai 没有任何关联。Tamagotchi 是 Bandai 的商标。
> 本仓库和部署站点不包含 ROM、固件、存档或设备密钥。

## 功能

- 浏览器本地导入 **16 MiB 原始 ROM 备份**（需要 8 位十六进制设备密钥），
  或已准备好的 **H717ROM1 包**（不需要密钥）。
- 使用真实 Capybara CPU/外设核心运行 H717 固件；不是重写的游戏逻辑。
- 128×128 游戏画面、A/B/C、旋钮左右/按下、长按、键盘映射、双指缩放、全屏。
- PWM 蜂鸣器音频、音量控制、暂停、0.5×/1×/2×/4× 速度。
- 本地 IndexedDB 多存档、自动保存、复制、从原始 ROM 进度新建、重命名、删除、
  导出/导入 JSON 存档；关闭页面后自动补偿离线 RTC 时间，重新打开时提示离线推进了多久。
- PWA：Service Worker 离线缓存、manifest、主屏幕安装。
- 本地存档修改器（从“设置 → 存档修改器”打开）：
  - 时间跳跃（+1 小时、+6 小时、+1 天、+7 天；通过 RTC 和离线补偿实现）。
  - 金币（Tamapoints）读取、设置和设为 99,999。
  - 已有道具数量修改、全部已有道具补满（15）、添加 ROM 道具目录中缺失的普通道具
    （跳过固定道具）。
  - 道具名称从你自己的 ROM 运行时扫描，不随站点发布。
  - 宠物状态只读显示；写入前后校验宠物/进度字段不变。
  - 每次写入前自动创建“修改前备份”存档；设置页 CRC-16/ARC 重新计算；
    写入后通过重启模拟器让游戏重新读取设置。

## 先读：iOS 27 上必须使用 HTTPS

iOS 27 Safari 的 **Enhanced Security** 会对非安全上下文（`http://` 局域网地址、
`.local` 主机名）关闭 JavaScript/WebAssembly JIT。实际测试中，同一个 ROM
通过 HTTP 运行时只有约 **0.17×** 原机速度；换成 HTTPS 后实测：

- 1× 目标：**1.00×**（96 MHz）
- 2× 目标：**2.00×**（192 MHz）

这是 WebKit 已确认的预期行为，不是本应用的性能 bug：

- WebKit bug 324968：<https://bugs.webkit.org/show_bug.cgi?id=324968>
- 相关 Enhanced Security 说明：<https://github.com/mariokresic/webkit-ios27-jit-sms-repro>

因此：

- **正式使用请打开部署后的 HTTPS 地址**（GitHub Pages 默认 HTTPS）。
- `http://localhost`、`http://127.0.0.1` 在 iOS/macOS Safari 中属于安全上下文，
  本地开发可以直接用 `localhost`。
- 在普通 HTTP 局域网地址打开时，应用会显示醒目提示，并且 PWA 离线安装也不可用。
- 这个限制从 iOS 26 到 iOS 27 有变化；iOS 27.x 上尤其明显。

## 快速开始

直接打开已部署的 HTTPS 站点（本项目自带 GitHub Pages 工作流，见下文），或：

```bash
# 本地开发：localhost 属于安全上下文
cd web
python3 -m http.server 8080
# macOS: 打开 http://127.0.0.1:8080/
```

第一次打开会要求导入 ROM：

1. **原始备份**：选择正好 16 MiB 的 Sonix 原始 Flash `.bin/.rom/.dump`，
   填入你自己设备的 8 位十六进制密钥，然后“导入并开始”。
   密钥只用于在浏览器内解密启动代码；不会上传。
2. **H717 包**：选择 `.h717rom` 或内部是 H717 包的 `.bin`；不需要密钥。
3. ROM 初始化完成后会进入原机固件画面。后续从“存档”管理多个进度。

ROM 和存档在浏览器的 IndexedDB 中；清除网站数据会清除它们，请使用“导出当前存档”
保留备份。

## 在 iPhone 上安装

1. 使用 **HTTPS** 地址在 iOS Safari 中打开。
2. 点击分享按钮 → “添加到主屏幕” → “添加”。
3. 从主屏幕打开独立应用。
4. **iOS 的主屏幕 Web App 与 Safari 使用独立的存储**，所以即使 Safari 里已经导入过
   ROM，独立应用第一次打开仍会显示导入界面，需要在独立应用里再导入一次。
5. 成功加载一次后，Service Worker 会缓存应用壳；之后即使没有网络，也可以从主屏幕
   离线启动（只依赖本机 ROM/存档）。

“设置 → 安装”里的文字也会提醒这一点。若想彻底移除测试数据，请删除主屏幕应用，
并在 Safari 的网站数据中清除对应站点数据。

## 存档修改器

修改器只处理当前本机存档，并且只写入经 TamaParadiseModifier/ParaLab 验证过的
**4 KiB 设置页**：

| 功能 | 说明 |
| --- | --- |
| 时间跳跃 | 重新从当前存档启动模拟器，并让 RTC 前进指定秒数，触发固件的离线补偿。 |
| 金币 | gen1/jade/gen3/neon 对应偏移由版本家族决定；最大值 99,999。 |
| 道具数量 | 4 位 nibble 数量，0–15；按道具槽位或全部已有道具修改。 |
| 添加缺失道具 | 从 ROM 道具目录扫描普通道具，跳过固定道具，每种加入 1 个。 |
| 宠物 | 只读；不做未验证的修改。 |

安全边界：

- 每次应用前自动保存，并创建一个名称以“修改前备份”开头的存档槽。
- 写入前验证设置页 CRC-16/ARC；写入前/后比较宠物、等级等字段，若变化则拒绝。
- 非 Neon 主机写两份设置页；Neon 使用 5 页代次环（代码已实现，但尚未在实体
  Neon 主机上验证；道具名称扫描明确不支持 Neon）。
- 修改后从最新存档重建模拟器，相当于让原机固件重新读取存档，而不是热改运行中的
  RAM。
- 写入失败时请从“修改前备份”恢复。

**不提供**（因为没有经过设备验证的安全字段或实现方式）：

- 修改宠物角色/阶段/饱食/快乐等字段；
- 自动照顾、失误清零；
- 无限金币（需要拦截运行时扣款，纯改存档做不到）；
- 商店全部解锁、商品改价。

上面这些不会用猜测的偏移或伪造按钮来实现。

修改器已在桌面 Chromium 中用真实 Tropical H717 包验证：金币 1,210 → 99,999、
添加 321 种缺失普通道具、全部已有道具补满 15、时间跳跃 +1 小时、
宠物字段保持不变、CRC 校验通过、备份槽创建、写入后游戏正常重启。
不同版本/家族（尤其是 Neon）仍应自行备份后测试。

## 已验证内容

- Mac Chrome 与 Mac Safari：真实 ROM 导入、日期/时间设置、原始进度继续、
  A/B/C、旋钮、保存、离线重载、PWA 缓存。
- **实体 iPhone**（iPhone 19,4 / iOS 27.3.1 / Safari 27.3.1，Tropical ROM）：
  - HTTPS 导入 H717 包并进入真实游戏画面；
  - 1× 实测 1.00×、2× 实测 2.00×；
  - 音频 AudioContext running，A/B/C/旋钮正常，蜂鸣器可听见；
  - “添加到主屏幕”成功，独立应用确认与 Safari 存储隔离；
  - HTTP 局域网地址下确认只有约 0.17×，与 JIT 禁用结论一致。
- 修改器：Chromium 自动化测试覆盖金币、道具、添加缺失、补满、时间跳跃、
  备份和宠物保持。
- PWA/Service Worker：
  - 在 Chromium 中用 503 导航响应和真正离线模式验证回退；
  - 旧版本（v4）曾在临时隧道关闭、Cloudflare 返回 HTTP 530 时把 530 错误页
    当作导航结果，导致主屏幕 PWA 离线重开失败；
  - v5 起改为对“网络异常或任何非成功导航响应”都回退缓存，当前版本为 v8；
    此修复在 Chromium 中验证过，临时隧道对应的旧 PWA 无法自更新，需要在最终
    HTTPS 部署地址重新安装后复测。

## 当前限制

- 仅 H717/SNC73410 固件。不支持 Capybara 的 My Lab 模式或桌面端全部功能。
- 物理机测试覆盖 Tropical（gen3）。其他版本家族按同一套已验证布局实现，但尚未
  逐台测试；Neon 尤其请先备份。
- 4× 目标速度受设备 CPU 限制，实际可达速度以设置里的滚动实测为准。
- 原始 ROM 导入要求正好 16 MiB；H717 包支持到 32 MiB。
- HTTP 局域网在 iOS 27 上会禁用 JIT（见上）；这不是可通过页面脚本绕过的限制。
- 修改器不改变商店、价格、宠物字段，也不提供自动照顾/失误清零。
- 本应用是 PWA，不是原生应用；iOS 主屏幕 Web App 与 Safari 存储隔离是系统行为。

## 目录结构

```text
web/                      可直接部署的静态 PWA（含已构建的 web/pkg）
wasm/                     wasm-bindgen 封装和构建配置
vendor/capybara/          精简后的 Capybara 模拟器源码（GPL-3.0-only）
vendor/capybara/ports/h717/core/
                            H717/SNC73410 端口、H717 包/存档和本项目的修改
LICENSE                    GPL-3.0 全文
THIRD_PARTY_NOTICES.md     第三方归属和许可说明
tools/build-wasm.sh        重新构建 wasm
.github/workflows/pages.yml GitHub Pages 部署工作流
```

## 从源码构建

需要 Rust、`wasm32-unknown-unknown` 和 `wasm-pack`：

```bash
rustup target add wasm32-unknown-unknown
cargo install wasm-pack
./tools/build-wasm.sh
```

构建会直接写入 `web/pkg/`。`web/pkg` 已包含构建产物，因此 GitHub Pages 工作流
不需要在 CI 中重新编译。修改了 `web/` 中任何缓存资源或重新构建 wasm 后，请提升
`web/sw.js` 的 `VERSION`，否则已安装的 PWA 仍会使用旧 Service Worker 缓存。

Capybara 来源、提交号和精简范围见
[vendor/capybara/VENDORED.md](vendor/capybara/VENDORED.md)。

## 部署到 GitHub Pages

1. 把本仓库推送到 GitHub（建议公开仓库；GPL 要求提供对应源码）。
2. 在仓库 **Settings → Pages** 中把 Source 设为 **GitHub Actions**。
3. 推送到 `main`（或手动运行 “Deploy PWA to GitHub Pages” 工作流）。
4. 工作流只上传 `web/` 目录，站点自动获得 HTTPS。
5. 最终在实体 iPhone 上用部署后的 HTTPS 地址重新安装一次 PWA，并复测离线启动。

GitHub Pages 站点不包含 `wasm/`、`vendor/` 或测试数据；仓库本身提供 GPL 对应源码。
不要把开发工作目录里的 `test/`、`test-profile/`、`test-private/`、`desktop-home/`
或任何 ROM、存档、设备密钥发布出去。

## 许可与归属

本项目以 **GNU GPL v3.0 only** 发布，完整许可见 [LICENSE](LICENSE)。

- **Capybara**（infinition/capybara，GPL-3.0-only）：CPU/外设模拟器核心和
  H717 端口。来源提交 `071802bf754fc0440b7aa0769201f152852f89fa`。
- **Tama Paradise Modifier**（GPL-3.0-or-later）：已验证的存档设置页布局、
  CRC、版本/家族识别、金币/道具偏移和道具目录扫描。本项目的 `web/modifier.js`
  是其 JavaScript 移植。
- **ParaLab**（x43x61x69/ParaLab，GPL-3.0-or-later）：上述存档和道具目录逻辑
  的原始开源实现之一。
- `wasm-bindgen`（MIT/Apache-2.0）、`console_error_panic_hook`（MIT）、
  `serde`（MIT/Apache-2.0）。

详细第三方声明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
本项目为社区粉丝工具，不包含任何游戏 ROM、固件、存档或设备密钥。
