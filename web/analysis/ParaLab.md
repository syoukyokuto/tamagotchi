# ParaLab 存档 / 存档编辑器技术分析

> 分析日期：2026-12-27（UTC+9）
> 仓库：<https://github.com/x43x61x69/ParaLab>
> 默认分支：`main`，最新提交 `e1b3a447f8885df759acb65d354033b1351e89b8`
> 提交时间：2026-12-19 05:54:23 +0800
> 提交标题：`Publish ParaLab v0.3.37 with six-field resident and shop fixes`
> `VERSION`：`0.3.37`
>
> 分析方式：只读源码；使用部分克隆（blobless）并排除 `.bin/.ARC/.webp/.gif/.png/.jpg` 等大文件。没有读取任何用户 ROM、存档或设备密钥。**没有修改 ParadiseWeb 的应用代码**。

## 0. 结论先行

1. **ParaLab 的 Save Editor 是全字段级、模型化的存档编辑器**，不是通用字节编辑器。它只改 16 MiB Flash 中的“存档页”，再通过 ROM 或 USB–UART 写回；不会改 RAM。源码集中在 `src/saves.js`（存档布局/CRC/字段模型）与 `src/save_editor.js`（UI 协调）。
2. **金币（游戏内叫 Tamapoints）**：Save Editor 可以改到 `99999`；一键“SET MAX”在设备上的 ParaLab Menu 里，不在浏览器 Save Editor 中。所谓“无限金币”实际是设备菜单补丁 **Prevent Tamapoint deductions / POINTS NEVER DROP**，它只阻止余额下降，不是无限数值。该补丁、开启开关和 on-device 菜单是一整套 ROM 补丁；浏览器 Save Editor 不提供这个开关，也不会写它的存档标记 `0xFD2 = 0xBA`。
3. **道具/商店**：可以做“修改已有数量 / 添加一个 / 添加所有缺失”；但 **ParaLab 没有实现商店解锁、购买旗标、商品价格表修改、买旗标持久化**。唯一与商店有关的实现分别是：
   - `src/six.js` 对六区域 ROM 的 12 个拓展餐食条目做 **ROM 物品表**修正（for-sale 旗标、等级），不是 Save 字段，也不是通用商店解锁器；
   - Lab Item 的 16 KiB ARC 文件里有买价/卖价字段，可编辑并重算 ARC 校验；这是物品定义文件，不是存档商店状态；
   - “Shop Codes / Lab Codes”只是参考代码，供用户在设备上输入。
4. **宠物外观**：
   - Save Editor 支持修改 **body、eyes、body color、age、stage（随 body/eyes 的 stage 编码）**；
   - **没有独立的 mouth（嘴巴）存档字段**。嘴是 body 角色资源的组成部分，颜色变更会影响 body/mouth 的固定调色板；
   - **没有名为 gene/基因 的独立字段**。最接近“基因”的是“field DNA history”，ParaLab 叫 `Cell`，在存档设置页的 `pet+0x21`；另有六区域 DNA per-field 运行时代码与 Neon food history，浏览器 Save Editor 未暴露；
   - body/eyes/color 的**有效应用需要外观重建固件补丁**（gen3 为 ROM `0x48A50` 处 54 字节，页 `0x48000`）。该补丁可独立安装，不需要菜单 stub。Save Editor 对外观签名可识别（`appearancePatchStatus` 为 `'stock'` 或 `'patched'`）且 ghost 表指针匹配的 ROM 都显示外观控件；ROM 来源点击 Apply 时会自动安装补丁。但若只导出 `.sav`，或直接给未打补丁的设备写存档，补丁不会随 `.sav` 生效，设备写入会被拒绝。
5. **自动照顾 / 自动恢复**：Save Editor 只能改“一次性的饱腹/幸福/健康/清洁”等数值；持续的 **AUTO CARE 是设备菜单中的 CARE hook**，helper 固定放在菜单 stub 页 `stub+0xC00`，且安装要求 Tama Editor 启用。未安装菜单 hook 时，存档中的 autopilot 标记不会产生任何运行时效果。
6. **星球等级 / 区域**：
   - 等级是存档设置页字段（gen1/jade `0x7C`；gen3/Neon `0x88`；低 4 位是等级，高 4 位是“已庆祝”），Save Editor 可改 0–10；
   - 六大生态区域不是原版 Tropical/Glacier 的现成属性。它由 `six.js` **合并 Land/Water/Sky 图片并打 ROM 补丁**得到；原版 Tropical/Glacier 只有 Tropical/Glacier/Forest 三个，Jade 则是把 Sky 加为第 4 个区域（不是 6 个）。六区域切换由游戏字段菜单/设备菜单及整套存档槽完成，不是简单改一个 Save 字段；
   - 三颗 Neon 星球（Cosmic / New Tamagotchi Planet / Tamagotchi Planet）的当前星球和访问位是 Save 字段（`0x207`、`0x89`），Save Editor 支持。
7. **图鉴 / 任务 / 养成记录**：
   - 基础三区域 Tama File（图鉴）解锁位、Viewed 位、22 个任务、星星（Past Tamas）的年龄/死因、Cell 历史**都在 CRC 保护的设置页内**，属于存档数据；
   - 但六区域/导入 Neon 的额外 Tama File 条目需要原生 Tama File 代码补丁，该补丁位于 ParaLab Menu 的 stub 页（`stub+0x300`），所以“额外图鉴”不是纯 Save 字段；
   - 星星的外观不是只改设置页：每颗星还有 16 KiB 的 ghost 快照记录，位于非设置页（非 Neon `0xE32000`，Neon `0xEB2000`）；记录有自己的字和校验；
   - six.js 的六区域 per-field DNA 使用额外的运行时代码和设置页 stash（如 `0xF0B/0xF0C`）；基础 Cell 列表仍是纯 Save 数据，但六区域语义依赖六区域 ROM 补丁。
8. **多存档管理**：浏览器 Save Editor 只支持“当前 live save”与“ParaLab Menu Slots”。显式的 Save Slots 是 **ParaLab Menu** 提供的功能，普通未安装菜单的 ROM 没有这些槽；Neon 的 3 个原生存档槽也需要带 `F_NEON_SAVES` 的菜单。Save Editor 没有跨会话的“存档库”，不会自动保存多个历史版本。
9. **保留原始进度**：
   - 会话内有 `original`，可下载 `Download Original Save`；
   - Apply to Current ROM 只改浏览器内存里的 ROM 副本，原始文件直到用户 Export 才落盘；
   - 写设备时只写变化的 4 KiB 页，并在写入前用设备 CRC 核对当前页；
   - 但**没有自动生成额外备份**；且写 ROM 到设备时 “Keep saves” 默认勾选，会保留设备当前存档、覆盖 ROM 中刚改的存档，必须关闭 “Keep saves” 才能让 Save Editor 的改动生效。
10. **原版 Tropical/Glacier ROM（未安装 ParaLab/Paramix 菜单）**：纯 Save 字段（金币、等级、饱腹/幸福/健康、任务、基础图鉴、星星、Cell、道具）可用；外观需要 54 字节补丁；AUTO CARE、POINTS NEVER DROP 需要菜单 stub/helper；六区域需要合并 ROM + 六区域补丁；商店解锁没有 Save 实现。
11. **版本**：Save Editor 支持 1–8 版。Tropical/Glacier 属于源码里的 `gen3` family（版号 5/6/7），Neon 是版号 8，Jade Forest 是 4。Neon 的存档是五页设置环，和经典的 A/B 双设置页不同。
12. **许可证**：根 `LICENSE` 是 GPL-3.0 文本，README 明确写 GPL-3.0-or-later；设置相关代码另夹带 MIT 通知。上游 Paramix-Studio 的根 LICENSE 也是 GPL-3.0。若要复制/改写 ParaLab 的算法、UI 或 ROM 补丁代码，需要按 GPLv3+ 处理源代码与通知义务。

---

## 1. 仓库、版本和模块

### 1.1 基线与许可证

- `VERSION`：`0.3.37`。
- 默认分支 `main`，HEAD `e1b3a447f8885df759acb65d354033b1351e89b8`（提交标题见上）。我用 `git ls-remote --symref origin HEAD` 确认远端 HEAD 也是该 commit。
- `LICENSE` 第 1–2 行是 GNU General Public License Version 3；README 第 56 行写 “licensed under GPL-3.0-or-later”。
- README 第 52 行把 ROM workspace、on-device menu、Flash Tool 归功于 **Paramix Studio by mameise**；上游 Paramix-Studio 的根 LICENSE 也是 GPL-3.0。
- README 第 56 行还提到设置代码带 **MIT notice**：`licenses/paradise-zh-patcher-MIT.txt`。
- `src/translation/` 下还有 OpenCC（Apache-2.0）、Cubic11/FusionPixel（OFL）等许可证文件。Save Editor 的算法本身不依赖这些翻译资源，但分发 UI 时需分别保留。
- README 自述是粉丝项目、非官方；GPL 允许商业使用，但 Tamagotchi 商标、角色/美术/ROM 权利属于 Bandai 等第三方。

### 1.2 主要文件

| 文件 | 作用 |
|---|---|
| `src/saves.js` | Paradise 存档格式（`.sav` v3）、16 MiB Flash 布局、设置页 CRC、A/B 与 Neon 设置环、编辑器字段模型、Neon 任务、星星、Cell、道具、版本/校验。也有 TamaEmu/T7Emu 的存档代码。 |
| `src/save_editor.js` | Save Editor 的浏览器 UI 协调：读槽、读设备、预览、参数校验、Apply to ROM、写设备、导出、原始存档下载。 |
| `src/feld.js` | 内嵌菜单查找（`feldFind`）、字段/角色/物品目录、菜单槽读写、外观补丁、Care/Points/Six/Book 等补丁的安装基础函数。 |
| `src/flash.js` | 设备 UART 连接、Flash 读写、CRC32、`crc16`、Keep saves 计划、写入顺序等。 |
| `src/paradise_residents.js` | Field/Planet Residents（成人 ghost 记录）的添加、替换、移动、删除与校验。 |
| `src/paradise_resident_banks.js` | 六区域 ROM 的额外 resident 银行存储（默认范围 `0xD01000–0xD29000`、`0xFB7000–0xFF0000`）。 |
| `src/six.js` | 六区域合并、六区域固件补丁、per-field DNA、Tama File 扩展、Expansion shop 修正。 |
| `src/core.js` | ROM 资源 ARC、角色/物品目录、精灵和文本解析；包含 ROM 资源级的眼睛/嘴巴位置工具，不是存档嘴字段。 |
| `src/visit.js` | Ghost/Playdate 数据、外观重建（glTF 记录）与校验。 |
| `src/index.html` | Save Editor 的 DOM。 |
| `build.js` | 把各模块（含 `save_editor.js` 和 ROM 菜单/补丁二进制）组装成单文件 Web 应用。 |
| `device/menu/src/feld/*` | 设备端 ParaLab Menu 的 C/汇编源码：存档槽、Autopilot、Points、Tama、Progress、Residents、Neon 槽。 |
| `device/menu/paradise-care.bin` | 584 字节 Care helper，安装时嵌入 stub。 |

`src/save_editor.js` 由 `build.js:201` 的 `/*__SAVE_EDITOR__*/` 占位符嵌入；构建为静态 Web 应用，不需要 ParaLab 服务器。README 第 7 行说明 ROM、存档、设备密钥都在浏览器本地处理。分析时我使用了只读部分克隆，没有执行任何设备/ROM 操作。

### 1.3 Save Editor 的读取路径

- 打开文件：`openSaveEditorFile`，`src/save_editor.js:1469-1492`。识别扩展名 `.tamasave/.tamastate/.mylabsave/.sav/.bin`；对 `PXML`/`PLML` My Lab 用 `ML.readDeviceSaveBackup`，否则用 `SV.paraDecode`。无版本元数据时 `saveEditorGuess` 尝试 1–8。
- 打开 ROM 内 live/slot：`src/save_editor.js:1053-1081`、`1143-1197`。
- 打开设备：`src/save_editor.js:1098-1142`（设备预读页）、`1143-1197`（live 或菜单槽）。
- 预览 ROM 只用于角色/物品预览及启用部分功能；`saveEditorCompatible` 要求双方 edition family 相同（`src/save_editor.js:103-108`）。

**范围说明**：Save Editor 还有 My Lab 分支（`saveEditorLabFields`，`src/save_editor.js:630-720`），处理 My Lab 的研究员等级、装饰、Treasure、Tama File、道具和 Garden，另有自己的 3 个菜单存档银行。本文的 CRC/设置页/字段偏移/宠物结论只适用于 **Paradise**（1–8 版）；My Lab 不适用，除了“Save Editor 支持 My Lab”这一点。

**旧式快速面板**：`Rom Save` 区域里还有 “Edit Character Save” 面板（`src/index.html:2040-2060`；`src/app.js:10605-10738`），只提供等级、角色、care 复选框和（Neon）points/missions，直接调用 `paraPetSet`/`neonProgressSet`。它不是本文所说的完整 **Save Editor**，也没有外观/物品/星星/完整任务/Cell 的 UI。

---

## 2. 16 MiB Flash 地址、版本家族和存档格式

### 2.1 版本家族、ID 页、存档范围

`src/saves.js:40-42` 的 `idPage()`/`region()` 与 `src/saves.js:57` 的 `family()` 决定以下布局：

| family | edition | ID 页 | 设置页（4 KiB） | 存档页范围（全部包含在 `.sav` 页面表） |
|---|---|---|---|---|
| `gen1` | 1 Land / 2 Water / 3 Sky | `0xD49000` | `0xEFE000` + `0xEFF000` | `0xD4A000–0xF00000` |
| `jade` | 4 Jade Forest | `0xD49000` | `0xEFE000` + `0xEFF000` | `0xD4A000–0xF00000` |
| `gen3` | 5 Tropical / 6 Glacier / 7（Tropical/Glacier 家族第三槽位） | `0xD29000` | `0xEFE000` + `0xEFF000` | `0xD2A000–0xF00000` |
| `neon` | 8 Neon Planets | `0xD85000` | 5 页设置环：`0xD86000/0xD87000/0xD88000/0xD89000/0xD8A000` | `0xD86000–0xF00000` |

关键说明：

- ID 页本身是 4 KiB，**不在**存档页范围内；存档从 `idPage+0x1000` 开始（`src/saves.js:41-42`）。字段名/当前区域等信息会涉及 ID 页，但 Save Editor 的 `.sav` 不包含它。
- 上面是基础存档范围。存在 ParaLab resident bank 补丁时，`paraRanges()` 还会加入 resident banks 的范围（`src/saves.js:43-49`）：`0xD01000–0xD29000` 和 `0xFB7000–0xFF0000`（见 `src/paradise_resident_banks.js:11`）。这属于六区域/扩展存储，不是基础存档。
- “版 7”是 Tropical/Glacier 的第三槽位，同时旧版 ParaLab 曾把 Neon 导出成 7；`paraDecode` 用 trailer 里的 region 起点区分（`src/saves.js:150-158`）。不要把它理解成 Neon。
- Save Editor 只做 family 级兼容：gen1 的 Land/Water/Sky 之间、gen3 的 5/6/7 之间共用相同固件；Jade 独立。`paraCheck` 也只按 family 判断（`src/saves.js:166-191`）。
- 在线/本地两个版本的“最新版支持 Neon”代码已实现；`src/app.js:430` 还留有一条旧文案 “Neon Planets: ROM Lab cannot edit its saves yet”，但 `src/save_editor.js` 已实际处理 Neon（`saveEditorParadiseSlots`、`neonProgress`、`neonProgressSet`、Neon 分支）。判断以当前代码为准。

### 2.2 `.sav` 容器（Paradise）

`src/saves.js:21-23、95-132、134-161`：

- Magic `TAMASAVE`，格式版本 `3`。
- 头部含：
  - `u32` 版本；
  - `u64` 时间戳（拆成两个字）；
  - `u32` 设备秒计数器、`u32` alarm、`u32` status；
  - 寄存器列表（`regs`：地址/值对）；
  - 页表：每项 `u32` 页号（页号 × `0x1000`）、`u32` 长度、数据。
- 尾部 16 字节是 trailer：`PLBE`（旧版 `PMXE`）+ 版本字号 + region start + `0xF00000`。
- **容器本身没有全局校验和**；结构是严格解析的（不能截断、版本不符会拒绝）。真正的 CRC 在设置页内部。
- `paraWrite` 会重新输出所有页和 trailer；未选中的页/寄存器原样保留。`paraEncode` 还会按设备时钟写入总是供电寄存器组、alarm/status 等，用于直接写回设备。
- Save Editor 的“原始下载”可以直接输出原字节（文件来源）或按原槽/设备快照重建的原始存档（见第 7 节）。

### 2.3 设置页 CRC（核心校验）

`src/saves.js:59-70`：

- 4 KiB 设置页格式：
  - `+0x00`：`u16 LE` CRC；
  - `+0x02`：`u16 LE` 其按位反码；
  - `+0x04..+0xFFF`：被校验数据。
- 算法：反射式 CRC-16/ARC（多项式 `0xA001`，初值 0，无最终异或），逐字节从偏移 4 到 4095。
- `settingsOk(page)` 同时验证两处；`sealSettings(page)` 重算并写入。
- 我用 Node 复核：`crc16arc("123456789", 0, 9) = 0xBB3D`；构造设置页并 `sealSettings` 后，改字段并重 seal 的合成测试也通过。
- **Save Editor 的每一次设置页修改都会重新 seal；写入 ROM/设备时写入整页 4 KiB。**

### 2.4 主/备设置页与 Neon 代次环

- 经典版（gen1/jade/gen3）：`SET_A = 0xEFE000`、`SET_B = 0xEFF000`。读取时 `paraSettings` 取 A、B 中第一个 CRC 有效者（`src/saves.js:320-327`）。Save Editor 修改后 **把同一内容同时密封写入 A 和 B**（`planParadiseClock`，`src/saves.js:388-398`）；设备端菜单的 `set_commit` 同样 A/B 双写（`device/menu/src/feld/main.c:1362-1378`）。因此它**不是**会保留旧 A/B 副本的 ring；一次正常保存后两份相同。
- Neon：`NEON_SETTINGS` 五页（`0xD86000..0xD8A000`），每页 own generation `u32 LE @ page+0xAD0`（`src/saves.js:24-25、73-81`）。`neonSettings` 选择 **CRC 有效且 generation 无符号最大**的页；相等时后出现（数组顺序靠后）的页胜出。任何设置修改会：
  1. 读取当前最高 generation 的页；
  2. 把 generation + 1；
  3. 重新 seal；
  4. 写入“下一个环槽”（`(index+1) % 5`）。
  （`neonProgressSet` `src/saves.js:272-299`；通用 `planParadiseClock` `src/saves.js:388-398`。）
- Neon 的 generation 达 `0xFFFFFFFF` 时拒绝继续写入（`src/saves.js:294、391、439`）。设备端 `set_commit` 同样递增，不同之处是它按自身读取的环槽递增；两套实现一致（`device/menu/src/feld/main.c:1327-1378`）。
- Save Editor 的 `.sav` 导出会保留五页中未改动的页；`paraCheck` 对 Neon 要求五页设置页都在（`src/saves.js:178-182`），而 `neonProgress` 要求五页均可读。
- 因此：**只有 Neon 是真正的 5 页代次环；经典 A/B 只是双份 CRC 副本。** 写入顺序/掉电恢复主要是设备菜单字段切换和槽写流程负责；Save Editor 本身没有真正的两阶段提交，只在设备写入前用 CRC 校验当前目标状态。

---

## 3. 设置页字段地图

以下除特别说明外，偏移都是 **4 KiB CRC 前缀设置页内的相对偏移**，整数均为 **little-endian**。`u8` 是 1 字节，`u16` 2 字节，`u32` 4 字节；4-bit 数量为半字节。

### 3.1 基础/规模

`src/saves.js:451-456`：

| 项 | gen1 | jade | gen3 | neon |
|---|---:|---:|---:|---:|
| Tamapoints `u32` | `0xB4` | `0xB4` | `0xC0` | `0xC0` |
| 等级 byte（低 nibble = 等级；高 nibble = 已庆祝） | `0x7C` | `0x7C` | `0x88` | `0x88` |
| 当前宠物记录基址 | `0x104` | `0x108` | `0x114` | `0x114` |
| 星星 5×u32 起始 | `0x1DC` | `0x1E0` | `0x20C` | `0x220` |
| 星星 cursor（stars−4） | `0x1D8` | `0x1DC` | `0x208` | `0x21C` |
| 道具表基址 | `0x240` | `0x244` | `0x270` | `0x284` |
| 道具数量 nibble 基址（+0x500） | `0x740` | `0x744` | `0x770` | `0x784` |
| 道具保留数量 nibble（仅 Neon，+0x640） | — | — | — | `0x8C4` |

- Tamapoints 是 `u32`，Save Editor 和普通取值上限为 `99999`（`src/save_editor.js:476`；`src/saves.js:675`）。
- 等级为 1 字节；Save Editor 上限 10。对 gen1/jade/gen3：提高等级时只改低 nibble，保留高 nibble（触发游戏升级庆祝），降低或相同时高低 nibble 都写成 `(等级 << 4) | 等级`；Neon 直接写 `等级 * 0x11`（`src/saves.js:671-674`；设备 `level_edit_at` `device/menu/src/feld/main.c:2302-2309`）。`info.level` 读取时只取低 nibble。
- 设置页还包含菜单使用的 `SAVE_OFF = 0xF06`（当前存档槽号+1，`device/menu/src/feld/main.c:91`）；Save Editor 不直接展示该值，运行时菜单会维护它。
- 六区域：set byte `0xF04`；六区域 Tama File/DNA 相关标记 `0xF0F` 等；详见第 5、6 节。

### 3.2 当前宠物记录（`PET`）

`src/saves.js:304-309` 定义偏移，`src/save_editor.js:506-531` 展示：

| 含义 | 相对基址 | 宽度/位宽 | 说明 |
|---|---:|---|---|
| Body 角色 ID | `+0x04` | `u16` | 1001–4999，需在 ROM 角色目录中且与 eyes 同 stage；实际字符 ID 包含 stage |
| Eyes 角色 ID | `+0x06` | `u16` | 1001–4999；同 stage；完整 Save Editor 用它加 PENDING 标记由固件重建外观（不直接改 ghost header 字段） |
| Age（天） | `+0x0C` | `u16` | 上限 999（Save Editor 与设备 TAMA 菜单一致） |
| 生病的健康字节 | `+0x10` | `u8` | 0=健康；Save Editor 勾“Illness”写 2（普通生病） |
| 标志字节 | `+0x14` | `u8` | bit1=维生素/免疫状态；bit4=脏污标记（dirt==3 时） |
| 成长阶段 | `+0x18` | 3 bits（bits 2..4） | 2..5；由 body/eyes 的 stage 间接控制；改 stage 会触发清理逻辑 |
| Body color | `+0x19` | 低 5 bits | 0–15=调色板变体；31=原版角色调色板；设备 UI 将 31 显示为“原色/16” |
| 旅行燃料 | `+0x1B` | `u8` | 0–60；未装 `CARE_FUEL_PATCH` 才显示 |
| 饱腹度 | `+0x1C` | `u8` | 0–6 |
| 幸福度 | `+0x1D` | `u8` | 0–20 |
| 护理失误次数 | `+0x1E` | `u8` | 0–255；另有可见控制数组 `+0x33`（数量）和 `+0x34..+0x39`（最多 6 个标记） |
| 正餐计数 | `+0x3A`（Neon `+0x3B`） | `u8` | 0–99；Neon 偏移 +1 |
| 幸福计数 | `+0x3B`（Neon `+0x3C`） | `u8` | 0–99；Neon 偏移 +1 |
| Field DNA / Cell 历史 | `+0x21` | 1 字节计数 + 最多 11 字节 ID | 计数 0–11；Neon food history 另算 |
| Vitamin | `+0x14` bit1 | 1 bit | 与生病标志独立 |

- `info.alive` 条件：body ID 在 1..65534、stage 2..5，且 Neon 还要求 `neonProgress.canCare`（`src/saves.js:520-521`）。外观编辑只在 alive 时可用。
- **两条不同的修改路径**：完整 Save Editor 的外观修改走 `changes.appearance`，直接改设置页 body/eyes/color，并把 active Tama 的 ghost 记录 `+0x10C` 标记为 PENDING；它不会立即重写 ghost 文件，由外观补丁在游戏重建时完成（`src/saves.js:640-670`）。旧式快速面板/Neon progress 的“改角色 ID”路径（`paraPetSet`/`neonProgressSet`）才调用 `changePetIdentity`，把旧 ID 传播到 ghost 文件及其他含旧 ID 的页（`src/saves.js:411-427`）；找不到旧 Tama 的 ghost 文件时会抛错。
- stage 变化（body/eyes 选择中的 stage 改变）时，Save Editor 会清空一定区域/事件位（`src/saves.js:659-669`；设备 `t_stage_set` `device/menu/src/feld/tama_tools.h:41-55`）。这些是 ParaLab 为使半改状态一致而做的模型化清理。
- `+0x1C` 饱腹变成 6 时会清 event `0x11`、清定时器；幸福变成 20 会清 event `0x12`；清洁度修改会同时写 dirt 和 `+0x14` bit4（`src/saves.js:682-709`）。
- “Full Care”按钮会写 hunger=6、happy=20、cleanliness=3、sick=false；它不清空便便、不改年龄、不改维生素（`src/save_editor.js:532-539`）。“Clear All Poop”是单独的勾选项（`src/save_editor.js:542`）。一次性的“改状态”和持续性的“自动照顾”必须区分。

### 3.3 各 family 专属的 care/poop/illness 偏移

`src/saves.js:304-309`；设备 `device/menu/src/feld/paradise_care.h:35-39`：

| 项 | gen1 | jade | gen3 | neon |
|---|---:|---:|---:|---:|
| dirt/清洁基数 | `0x142` | `0x146` | `0x152` | `0x153` |
| 8 字节 illness timers | `0x17C` | `0x180` | `0x194` | `0x19C` |
| 便便数量 | `0x140` | `0x144` | `0x150` | `0x151` |
| 12 字节便便 timers | `0x170` | `0x174` | `0x188` | `0x190` |
| elapsed（2 字节） | `0x18A` | `0x18E` | `0x1A2` | `0x1AA` |

- 清洁度 0–3 的换算：`cleanliness = flags bit4 为 1 ? 0 : max(0, 3 - dirt)`；写回时 `dirt = 3 - cleanliness`，`dirt==3` 设置 bit4（`src/saves.js:523、693-697`）。
- 生病/健康修改会清空 8 字节 illness timers，并清 `pet-9`/`pet-4` 对应事件字节的 bits 2..3（`src/saves.js:698-703`；设备 `care_heal` `device/menu/src/feld/paradise_care.h:60-65`）。
- “Clear All Poop”会清 12 字节 timers、清数量/elapsed，并清事件位 0xE/0x10（`src/saves.js:704-709`；设备 `care_clear_poop`）。
- 自动照顾的 **Auto Clean Poop** 会在运行时把便便换算为燃料并清除，**No Poop** 会阻止生成并清除事件 0xE；这需要 hook（`device/menu/src/feld/paradise_care.h:70-84`、`device/menu/src/feld/paradise_care_game.c:1-30`）。

### 3.4 道具（Bag）

字段/长度依据 `src/saves.js:512-518`、`src/feld.js:1158-1164`、`src/save_editor.js:418-473`：

- 640 个槽位（`i = 0..639`）：
  - 每个槽位的物品 ID：`u16 LE @ bagBase + i*2`；
  - 每个槽位的拥有数量：`4-bit @ countsBase + (i>>1)`，低/高 nibble 交替；
  - Neon 另有 4-bit 保留数量：`@ countsBase + 0x140 + (i>>1)`（即 `0x8C4` 起）。
- 非 Neon：读取时遇到第一个 ID=0 就停止；最大数量 15。
- Neon：遍历全部 640；每种物品有独立上限类型（道具记录 `+22` 的类型字节）：`NEON_ITEM_LIMITS = [0,10,10,10,10,5,5,5,1]`（`src/feld.js:1158`）。保留数量会从可编辑上限中扣除。
- 物品 ID 范围：目录中 5000/5001–8999；新添加 ID 必须在 5000–8999，且目录中存在、不是 fixed；装饰类（My Lab 等）也会排除。目录来源 `F.itemCatalog`（`src/feld.js:1175-1198`）或 My Lab catalog。
- 操作（UI 由 `saveEditorItemFields` 构造，`src/save_editor.js:418-473`；底层模型为 `paradiseEditorInfo`/`paradiseEditorSet` 的 `items`/`addItems`）：
  - 逐槽改数量；
  - 批量 `Set Owned Counts`（只对已有槽位有效，写当前显示的每个计数，按各槽 max 限制）；
  - `Add Item`（从目录选一个，添加 1 个）；
  - `Add All Missing`（对当前未拥有的、目录中非 fixed/非 decoration 的物品各添加 1 个）。
- Save Editor 不直接改槽位“物品 ID”。添加时只能通过上述新物品填充逻辑。
- “全部道具获取”在 ParaLab 语义下是 `Add All Missing`，但：
  - 受 640 槽位上限制约；
  - 不包含 fixed、decoration 以及目录中不存在的 ID；
  - 非 Neon 数量上限 15；Neon 各类型上限 10/5/1；
  - 它不解决“商店未上架/未解锁”问题。

### 3.5 Tama File（图鉴）位

Tama File 是 22 条/区域（部分版本 21/24/38）的解锁位图，基础条目在设置页中。`F.saveEditorRoster` 的位图映射见 `src/feld.js:1300-1329`，设备端对照见 `device/menu/src/feld/progress_tools.h:1-101`。

**位地址 = 解锁字节偏移 × 8 + 条目索引；Viewed 位在解锁位之后若干字节。**

| family / 情况 | 解锁字节起点 | 条目索引规则 | Viewed 相对解锁字节 |
|---|---|---:|---:|
| gen1（1–3） | `0x88 + 4×field` | 角色 ID % 1000（1..999） | +16 |
| Jade（4），前 3 区域 | `0x88 + 4×field` | 列表顺序（0..21） | +16 |
| Jade Sky（第 4 区域，F_BOOK_SKY） | `0xF80` | 列表顺序 | +12 |
| gen3（5–7），前 3 区域 | `0x94 + 4×field` | 列表顺序 | +16 |
| gen3 六区域额外 3 区域（field 3..5） | `0xF80 + 4×(field−3)` | 列表顺序 | +12 |
| gen3 导入 Neon 区域 | `0xF98 + 8×(field−imported)` | 列表顺序 | +24 |
| Neon（8），3 星球 | `0x94 + 4×field` | 列表顺序；数量 22 / 21 / 21 | +16（Viewed 字节即 `0xA4` 一带） |

- 例：Tropical 第一区域第 3 条解锁位是字节 `0x94` 的 bit 3；Viewed 位在 `0xA4` 的 bit 3。
- 原生容量：gen1/Jade/gen3 每区域 22 条；Neon 三星球为 22/21/21 条；导入 Neon 的额外三区域为 24/38/24 条；Jade 的 Sky 区域也是 22 条（`src/feld.js:1307-1327`）。
- 设备端 `progress_flag` 同样：gen1 用 ID%1000；Jade 及以后用 field/list index；gen3 的前 3 区域基础上 `0x94`，之后用 `0xF80`，导入 Neon 用 `0xF98+...`。
- 锁定（unlock bit 清 0）时 Save Editor 同时清 Viewed 位（`src/saves.js:762-767`）；解锁时不会自动清/设 Viewed。设备菜单也是锁定会清 Viewed（`progress_tools.h:206-209`）。
- `F.saveEditorRoster` 需要知道已安装菜单的 `F_BOOK6`/`F_BOOK_SKY` 标志、stub 内版本、是否导入 Neon 等；因此带“六区域额外 Tama File/导入 Neon”的位图**需要菜单中的 Tama File 代码补丁**才能被游戏展示。基础 3 区域位图是纯 Save 数据。
- 六区域 Tama File 补丁把代码放在 **菜单 stub 页 `stubOff + 0x300`**，并 patch 游戏增长逻辑；不是纯 Save（`src/feld.js:1834-1838`；`src/six.js:2005-2007、2226-2277`）。

### 3.6 任务（Missions）

`src/saves.js:458-465、533-535、542-559`；设备 `device/menu/src/feld/progress_tools.h:216-294`。

- 22 个任务。目标和顺序：

  `[500, 500, 100, 100, 100, 1000, 10, 7, 50, 50, 100, 50, 100, 99999, 50, 50, 18, 12, 16, 16, 16, 16]`

  名称（英文内部键，非 UI 翻译）：Feed Meals、Feed Snacks、Clean Tamas、Play Wins、Clean Poop、Collect Poop、Fast Collections、Visit Planets、Put to Sleep、Wake Tamas、Connections、Send Gifts、Minigame Wins、Earn Points、Breeding、Egg Hunt Wins、Egg Food Types、Chef Meals、Land Adults、Water Adults、Sky Adults、Tama Colors。

- 非 Neon：
  - 完成位图起点：`0xF4` 字节 → bit 偏移 `0xF4×8`；gen3 因前 12 字节插入，起点 `0x100` 字节。非 Neon 的修改函数是 `editParadiseMission`（`src/saves.js:542-559`），Neon 走 `neonMissionSet`。
  - 每个任务使用 3 个 u32 字标记（起点、−32 bit、−64 bit）；写完成时为全部 3 个置位，避免“奖励待领取”，见 `src/saves.js:558`。
  - 数量字段：
    - 0–15：`u16`，偏移 `MISSION_OFFSETS` 列表：
      `0xB8, 0xBA, 0xBC, 0xBE, 0xC0, 0xC2, 0xC4, 0xC6, 0xC8, 0xCA, 0xCC, 0xCE, 0xD0,`, 13 为 `0xD4` 的 `u32`，然后 `0xD8, 0xDA, 0xDC, 0xDF, 0xE1, 0xE3, 0xE5, 0xE7`（位图任务）。
    - gen3：以上偏移全部 +12（例如喂食在 `0xC4`，Earn Points u32 在 `0xE0` 等）。
    - 16–21 是位图计数（Egg Food Types / Chef Meals / Land-Water-Sky Adults / Tama Colors）；目标位数为 18、12、16、16、16、16。
  - Save Editor 完成时把数字计数抬到目标值；位图任务按位补足；取消时数字计数降到 target−1，位图任务清掉对应位（`src/saves.js:542-559`）。
- Neon：完全不同的布局（`src/saves.js:28-35、208-270`）：
  - 完成/Viewed/Claimed 三个 u32 位图：`0xF8`、`0xFC`、`0x100`；
  - 0–15 的数量偏移：`0xC4, 0xC6, 0xC8, 0xCA, 0xCC, 0xCE, 0xD0, 0xD2, 0xD4, 0xD6, 0xD8, 0xDA, 0xDC, 0xE0, 0xE4, 0xE6`；任务 13 为 `0xE0` 的 `u32`；
  - 16–21 是位图：`0xE8`(3 bytes)、`0xEB`(2)、`0xED`(2)、`0xEF`(2)、`0xF1`(2)、`0xF3`(2)。
  - 名称 18–20 改为 Cosmic Tamas / New Tama Kinds / Tama Planet Kinds（`src/saves.js:533-535`）。
  - 完成时必须同时写 Complete/Viewed/Claimed 三个位图，避免游戏弹出可领奖（`src/saves.js:266-269`）。
- 校验：只受设置页 CRC-16/ARC 保护。无独立任务校验和。

### 3.7 星星 / Past Tamas（养成记录）

`src/saves.js:536-539、565-628`；设备 `device/menu/src/feld/paradise_care_menu.h:217-302`、`device/menu/src/feld/paradise_residents_menu.h:355-368`。

- 设置页 5 个 `u32` 字（每个星星一个）：
  - bit 0：used；
  - bit 1–3：死因（1..4；工具中有 Tama Sick/Unknown(2)/Hunger/Unknown(4)）；
  - 非 Neon：bit 4–11 为 age（shift 4，最大 255）；bit 12 在 age > 29 时置位；
  - Neon：bit 13–22 为 age（shift 13，最大 1023）；bit 12 同样在 age > 29 时置位。
  - Save Editor 对 age 的上限分别是 255/1023（`src/save_editor.js:600-602`）；设备端相同（`paradise_care_menu.h` star_age_shift/star_age_max）。
  - 偏移/cursor 见 3.1。cursor 的 bit 3..5 表示最新/当前，bit 0..2 表示下一个分配槽（`src/saves.js:566-612`）。
- 星星外观是 16 KiB 原生 ghost 快照记录（5 个槽）：非 Neon `0xE32000`，Neon `0xEB2000`，每颗记录 `0x4000`（`src/saves.js:567`）。这些地址在存档范围内，但不是设置页。
- Ghost 记录校验（ParaLab 侧）：
  - `u32 @ 0` = 校验和（从 8..length 对 4 字节字求和）；
  - `u32 @ 4` = 该和取负（`(sum + u32(0,4)) == 0`）；
  - `u32 @ 0x10C` = 记录有效长度；`u16 @ 0x10A` = 角色 ID，`u16 @ 0x0E` 等；最多 6 个部件。
  - `src/paradise_residents.js:25-52` 的 `sumWords/nativeGhost`；`src/visit.js:888-909` 的 `ghostChecksum/verifyGhost`。
- 当前 live 宠物也有一个 ghost 零号记录：gen1/jade `0xDEE000`，gen3 `0xDCE000`，Neon `0xE4E000`（`src/saves.js:451-455`；设备 `tama_tools.h:58-78`）。外观补丁会通过 `record+0x10C = 0xFF000000` 的 PENDING 标记在重建时保留设置里的 eyes/color（见第 5.3 节）。
- Save Editor 的星星操作（设置页写入由 `editParadiseStars` 处理，`src/saves.js:565-628`）：
  - 可改 age/cause；
  - 空槽可“Add Past Tama”（用当前 ROM 的成年角色生成 ghost 记录，初始 age=0,cause=1）；
  - 可“Delete Star”（清 used 位，并清对应记录页）；
  - 非 live 时可删除当前 memorial 的检查（`!info.alive && latest===slot` 时拒绝，`src/saves.js:579-581`）；
  - Save Editor 打开时若 used 槽位次序不连续，`saveEditorNew` 会以空变更调用 `paradiseEditorSet` 重排，避免游戏以 occupied 数作为物理索引越界（`src/save_editor.js:165-173`；`src/saves.js:598-613`）。
- 这里的“record”是游戏自带的 5 条纪念槽，不是额外 JSON/日志；没有单独的“记录文件”。

> 术语说明：本文把“图鉴”对应到 **Tama File**，把“养成记录”对应到 **Stars / Past Tamas（历代星星）**，把“基因”按 **Field DNA / Cell 历史** 解释。仓库中没有另一个名为 “records/养成记录” 的独立存档模型；如果产品里的“养成记录”指其它统计字段，ParaLab 当前 Save Editor 没有对应实现，需要另行定位。

### 3.8 Field DNA / Cell 历史与“基因”

- 主 Field DNA 历史：`pet+0x21`：
  - byte 0 = 数量（≤11，Save Editor 约束）；
  - 后续为 field ID 列表。基础三区域通常为 0,1,2；gen3 六区域时为 0..5；Jade 基础为 0,1,2，Jade six/split 配置为 `[0,1,2,4]`（见 `src/saves.js:486-489`）。
  - 读取/显示：`saveEditorBit` 不用于 cells；由 `editorCellFields`/`paradiseEditorInfo` 读取（`src/saves.js:475-490、519-530`）。
  - 修改：`paradiseEditorSet` 会保留未改 field 的相对顺序，把改动的 field 追加到末尾，然后写回计数和列表；总长 ≤11；六区域旧格式会把 ID 重映射并设置 `0xF0F=0x5A`、清 `0xF10..`（`src/saves.js:733-749`）。
- **没有找到名为 gene/基因 的独立存档字段**。Game 的“DNA history”是上面的 field 历史；它影响进化路线，但不是 body/eye/mouth 的独立基因。
- six.js 的六区域 DNA 补丁进一步：
  - 将历史项解释为真实 field（slot+3 等），而不是仅按 set byte；
  - 在设置页保留每区域 stash 和标记：`dna.stash = 0xF0C`、`dna.mark = 0xF0B`（gen3），并在字段切换时交换 stash；相关设置区域（gen3）为 `[0x100,6]、[0x15E,6]、[0x1A6,72]、[0x1F4,12]`（`src/six.js:74-80`；`device/rom-patches/src/six.s:831-850`）；
  - 这段代码还包含 per-field food 和食物历史逻辑。ParaLab 浏览器 Save Editor 不直接编辑这些 stash/per-field food 历史，只改 `pet+0x21` 的主列表。
- Neon food history 在 `pet+0x2E`（计数 + 4 条目），设备菜单有 Neon FOOD 编辑页（`device/menu/src/feld/paradise_care_menu.h:87-113`），但 Save Editor 的当前 `info.cells` 不包含它，未在浏览器 UI 暴露。
- body/eyes/color 的“外观”不是 Gene：它们分别是角色 ID、眼睛角色 ID 和调色板选择。没有“基因配置对象”或基因校验。

### 3.9 其他设置页/菜单标志

这些也都在设置页内、受 CRC 保护，但多数需要对应的 ROM 补丁才生效：

| 字段 | 偏移 | 值 | 备注 |
|---|---:|---|---|
| 菜单当前槽号（Save 模式） | `0xF06` | 槽号+1 | 仅 ParaLab Menu 使用；Save Editor 不展示 |
| 六区域 set byte | `0xF04` | 0/1 | 六区域模式选择第二组字段 |
| 六区域 DNA split 标记 | `0xF0F` | `0x5A` | Save Editor 改写扩展 Cell 时迁移；不是主“gene” |
| Autopilot 标记/选项 | `0xFC8`/`0xFC9` | 0xC7 / (0x80 \| mask) | 旧版回退 `0xF80`/`0xF81`（见第 5.4 节） |
| Keep awake 标记 | `0xFC0` | 0xA7 | 菜单 F_KEEP_AWAKE；Save Editor 有复选框（条件是已装菜单） |
| Neon Planet Travel 标记 | `0xFC4` | 0xB6 | 仅 Neon；菜单 F_NEON_TRAVEL |
| Single-slot toys | `0xFCC` | 0xD3 | 菜单 F_SINGLE_SLOT_TOYS |
| Egg Hunt switch | `0xFD0` | 0xA9 | 菜单 F_EGG_HUNT |
| Points Never Drop | `0xFD2` | 0xBA | 菜单 F_POINTS_LOCK；见第 5.1 节 |

（设备源码：`device/menu/src/feld/main.c:60-91、2534-2589`；Save Editor：`src/save_editor.js:541-554`。）

- `0xFC0/0xFC4/0xFC8/0xFCC/0xFD0/0xFD2` 都紧邻 Tama File 扩展位和任务位。尤其 **旧版 autopilot 的 `0xF80` 与六区域 Tama File 的 `0xF80+` 冲突**：`careBookOverlap` 会检测，Save Editor 会显示 `ParaLab Menu Update Available` 并禁用 autopilot，`careInstall` 也会设置 `CARE_NO_LEGACY` 使 hook 不再回退到旧存储（`src/feld.js:338-343`；`src/save_editor.js:139-141、543-548`）。
- Keep awake、Planet Travel 在 Save Editor 显示；Points Never Drop、Egg Hunt、Single-slot toys 只在设备菜单/ROM 选项安装，Save Editor 不显示对应复选框。

---

## 4. 存档槽、多存档与字段切换

### 4.1 Save Editor 的槽视图

- `saveEditorSlotGroups` 把下拉框分成 “Game Data” 与 “ParaLab Menu Slots”（`src/save_editor.js:30-39`）。
- 对 ROM，`saveEditorRomSource` 调用 `saveEditorParadiseSlots`（`src/save_editor.js:1024-1028）：
  - `F.embedded()` 找到当前 ROM 的 ParaLab Menu；
  - `F.saveSlots` 返回 `{f, saves, live, list}`；
  - 如果 Neon 的切换挂起或 live 无效，直接报错（`F.neonSwitchPending`）。
- 对文件/设备，Save Editor 也能打开这些槽；设备读槽时通过 `F.slotReadAsync` 读取，再由 `saveEditorStoredPages` 补齐页。
- 没有 ParaLab Menu 时，`F.feldFind` 找不到 menu，`saveEditorParadiseSlots` 返回 null；浏览器只能读 ROM 的 live save 或用户打开的 `.sav`。因此 **多存档槽是菜单功能**。
- `F.saveSlots` 数据（`src/feld.js:1023-1033`）：
  - `saves = f.version >= 6 && (f.flags & F_SAVES) && f.nslots >= 2` 表示“槽是编号存档”而不是每区域字段；
  - 经典版 live 槽号来自设置页 `0xEFE000+0xF06`（`fieldOfSettings` 用于 field 模式）；
  - Neon 的 live 槽号来自 `neonActive`。
- 菜单槽的实际地址动态（由菜单配置决定，`F.slotAddr`，`src/feld.js:677`）。默认几何常量是 `SLOT_BASE=0x830000`、`SLOT_SIZE=0x58000`（`src/feld.js:26`），但安装后的菜单可改变，不能当固定偏移硬编码。
- 经典槽头魔数 `FSLT`（`SLOT_MAGIC`），每槽是 LZSS 压缩页 + 头（字段号、页表、总字节数、加法和校验），必要时有 clock metadata；`slotPages`/`slotBuild` 负责读/写（`src/feld.js:897-996`）。**槽内设置页仍由设置页自己的 CRC 校验**。
- Neon 槽是固定在 `0xD25000` 起的 3 个原生槽，每槽 `0x20000`（`src/feld.js:42-46`）；还有：
  - active marker `NSAV` 在 `slotOff−0x1000 = 0xD24000`；
  - switch journal 在 `0xD23000`（`slotOff−0x2000`）。
  （`src/feld.js:771-781`；`device/menu/src/feld/neon_saves.h`。）
- 经典版槽数 = `P.ids.length`：三区域为 3，Jade 原生 3，Jade + Sky 4，gen3 + 6 field 为 6；Neon 为 3（`src/feld.js:1670`；`profileOf` `src/feld.js:500-515`）。默认 `F_SAVES` 随 fields 打开（`src/feld.js:1621、1743`）。
- 浏览器不提供“存档库”；`Edit Character Save` 旧面板和 Save Editor 都一次只开一个会话（`original/working/baseline`）。

### 4.2 设备菜单的字段/存档切换（重要）

`device/menu/src/feld/main.c:12-19、497-530、1015-1130`：

1. 把当前 live save 压缩进当前字段/槽；
2. 用目标槽的 save（没有则用目标字段的出厂设置页）重写存档区；
3. 更新 ID 页；
4. 更新设置页中当前字段/存档号；
5. 释放目标槽，重启游戏。

- 切换有 journal `PSWJ` 和恢复循环；若中断，菜单提供恢复旧库存档。`switch_settings` 双写 A/B；`F_NEON_SAVES` 的 Neon 使用独立槽和 journal。
- Save Editor **不执行这种字段切换**；它只读写所选槽的数据。游戏内的字段/存档切换由设备菜单或游戏自身字段菜单完成。
- 对六区域 ROM，字段菜单由 six.js patch；设备菜单的 `field_switch` 负责整套 live 备份/恢复；GUI 无法仅靠改 `0xF04` 或某个 field byte 完成安全切换。
- 对 Neon，Save Editor **可以**直接改当前星球、解锁位（`0x207`、`0x89`），并与游戏/设备的重置语义一致（见 5.6 节）。

---

## 5. 逐项功能结论

### 5.1 金币 / Tamapoints、一键最大、无限金币

**存在并已验证的实现：**

- Save Editor 中对 Tamapoints `u32` 的编辑（`src/save_editor.js:476`；`src/saves.js:675`），范围 0..99999。
- 设备 ParaLab Menu 的 POINTS 页：
  - “SET MAX: 99999”“SET ZERO: 0”“EDIT AMOUNT”（`device/menu/src/feld/main.c:2114-2139`）。
  - 它写入设置页对应 `money_off`；`money_off` 在 gen1/jade 是 `0xB4`，gen3/Neon 是 `0xC0`。
  - `points_set` 最大值 99999（`main.c:2079-2083`）。
- “POINTS NEVER DROP”（`F_POINTS_LOCK`）：
  - 菜单配置标志 `F_POINTS_LOCK = 0x100000`（`main.c:81`）。
  - 存档开关 `POINTS_LOCK_SAVE = 0xFD2`、值 `POINTS_LOCK_ON = 0xBA`（`main.c:82-83`）。
  - 执行逻辑：`points_locked() = (flags & F_POINTS_LOCK) && g_set[0xFD2] == 0xBA`（`main.c:2075`）。
  - ROM patch 在 `feld.js:280-322`，helper **固定写到菜单 stub 页的 `stubOff+0xEB0`**，是 44 字节代码；两处游戏调用点按 family 打补丁。它只在 `F.feldApply` 中安装（`src/feld.js:1864-1869`），并要求：
    - 非 Neon 安装过 `F_BAG`（items/points 菜单）；
    - Neon 安装过 `F_NEON_EDIT`。
  - 这些检查在 `src/feld.js:1866-1867`，UI 中也会自动勾选 `state.bag`（`src/app.js:4880`）。
- 该机制不是“无限”：它只阻止余额下降；增加仍受限，UI 仍为 0..99999。
- 浏览器 Save Editor **没有** POINTS NEVER DROP 复选框，也不会写 0xFD2。它只能保留已有的标记。
- 相关但不同：**Infinite Travel Fuel** 是 care helper 的另一个选项 `CARE_FUEL_PATCH`，持续把燃料设为 60（`src/feld.js:181、358-381`；`device/menu/src/feld/paradise_care_game.c:4-5`），不是金币/点数机制。

**是否为纯 Save 字段**：当前余额和 0xFD2 标记在设置页；但使 0xFD2 生效的 `pointsLockPatch` 是 ROM/stub 代码。库存 Save 中的标记单独存在不会阻止点数下降。

### 5.2 道具、全部获取、数量、商店、价格

**纯 Save 字段/编辑器能力**（见 3.4）：

- 修改已有道具数量；
- 添加道具（1 个）；
- 添加所有缺失；
- 每个 slug 的数量上限；
- 目录来自当前 ROM 的 item table（`F.itemCatalog`，在 `src/feld.js:1175-1198`）；无 ROM 时只能改能识别出的现有槽位，不能从目录添加。

**店相关实现（不是通用商店解锁）**：

1. **six.js 的 Expansion shop 修正**：`src/six.js:133-216`。
   - 常量：
     - `SHOP_MEALS = 0x400`、`SHOP_MEALS_LEVEL = 0x800`（six helper 头 `SIX_OFF+32` 的选项位）；
     - `SHOP_ITEM_SIZE = 46`；
     - `SHOP_FLAGS_OFF = 44`；
     - `SHOP_FOR_SALE = 2`；
     - `SHOP_LEVEL_OFF = 32`；
     - 原版餐食等级 6，六区域餐食等级 3。
   - 函数：`sixShopMealFlags` 扫描物品表（`src/six.js:180-195`）；`sixShopUpdateNeeded` 判断（197-205）；`sixShopUpdate` 写入（207-216）。只对 `info.kind === 'gen3'` 的六区域 ROM 生效。
   - 它扫描 ROM 的 46 字节物品表，定位 12 个 ID `5021..5032` 的餐食；记录 `+32` 是 `u16` 商店等级（原生 6，六区域写 3），`+44` 是 `u16` 出售旗标（写 `SHOP_FOR_SALE=2`）；并写 six helper 头 `SIX_OFF+32` 的 `SHOP_MEALS`/`SHOP_MEALS_LEVEL` 位（`src/six.js:180-216`）。
   - 注释明确说配料保持原可用性、价格保持不变（`src/six.js:211`）。
   - 这是 **ROM 物品表/六区域兼容修正**，不是“解锁全部商店商品”，也不是存档保存买旗标。
2. **Lab Item 价格**：`src/lab_items.js:7、392-401`。
   - Lab Item 是固定 16 KiB 的 ARC（magic `ARC2`）。
   - 买价 `u16 LE @ 0xD2`，卖价 `u16 LE @ 0xD4`。
   - 改价后 `core.arcChecksum(bytes, 0, SIZE-16)` 写回 ARC 头 `+4`（`withPrices`）。
   - 有 UI “Buy 0 / Sell 9999”。
   - 这是物品定义（可发送/安装的 Lab Item），不是普通商店货架的买卖旗标；也不在主存档设置页。
3. **Shop Codes**：`src/index.html:744-761`、`src/app.js:6480-6515`。
   - 只是离线参考资料（`src/collection_reference.json`），列出可用 code；用户仍需在设备 SHOP → SHOP CODE 输入。
   - 不写存档、不写 ROM。
4. **没有发现**对存档里 store/purchase/buy 旗标的读写；Save Editor、saves.js、设备菜单均没有此类字段。`src/feld.js` 的启动场景白名单里仅出现 `SHOP_*` 场景名（与场景识别有关），不是商店数据修改。

结论：ParaLab **没有实现商店解锁功能**；商店相关数据在 ROM 物品表/ARC 物品定义中，且 ParaLab 只对六区域扩展做了特殊修正。所谓“买旗标”若要实现，至少需要另做 ROM 物品表研究，不能从 Save Editor 获得。

### 5.3 宠物角色、颜色、眼睛、嘴巴、年龄、基因

**Save Editor 支持**：

| 项 | 字段 | 可改 | 校验/限制 |
|---|---|---|---|
| Body / 角色 | 设置页 `pet+4`（u16） | 是 | 1001–4999；必须在当前 ROM 角色目录；与 eyes 同 stage；通过 `changes.body` 传 `角色ID:stage` |
| Eyes | `pet+6`（u16） | 是 | 同上 |
| Body color | `pet+0x19` 低 5 bit | 是 | 0–15；31=原版调色板（设备显示为“原色/16”） |
| Age | `pet+0x0C`（u16） | 是 | 0–999 天 |
| Stage | `pet+0x18` bits2..4 | 间接 | 由所选的 `角色ID:stage` 决定；改动时清理 care/事件相关区域 |
| Mouth | **无独立字段** | 否（Save Editor） | 嘴里包含在 body 角色精灵层中；只有 ROM 资源编辑可移动嘴部图层 |
| Gene / 基因 | **无独立命名/验证过的字段** | 否（作为基因） | 见下方 Cell/DNA 说明 |
| Vitamin | `pet+0x14` bit1 | 是 | 独立 checkbox |

- 外观写入详情在 `src/saves.js:640-670`：
  - 校验 `body`/`eyes` 在 1001–4999、`stage` 2..5；
  - `knownCharacter` 必须存在于当前 ROM 角色目录且 stage 相同；
  - 颜色只接受 0–15（或 31 原色）；
  - 将 active ghost 记录的 `+0x10C` 写成 `0xFF000000`（PENDING），再改设置页 body/eyes/color/stage；
  - 改变 stage 还会清一些区域和事件位。
- **为什么需要外观补丁**：
  - 原版 active Tama ghost 重建流程在重建时会用 body 覆盖 eyes、默认颜色等；ParaLab 的 54 字节补丁（`APPEARANCE_REBUILD`）识别 PENDING 标记，并保留设置页的 eyes/color（以及注释里提到的 breeding generation）。（`src/feld.js:1378-1393`。）
  - `appearancePatchStatus`/`installAppearancePatch` 在 `src/feld.js:1394-1431`；补丁是原地 54 字节，不改长度；各 family 偏移见下。
- 完整 Save Editor 的 UI 入口是 `saveEditorParadiseFields`（`src/save_editor.js:474-629`）；外观选择、任务、图鉴、星星、道具等都从该函数生成控件。
- **只读/可用性**：
  - Save Editor 只有在 `config.appearance` 为真时才显示外观控件：`SV.paradiseEditorAppearance(ed, rom) && !!F.appearancePatchStatus(ed, rom)`（`src/save_editor.js:154`）。这里 `'stock'` 和 `'patched'` 都算真；即对签名被识别的 stock ROM 也显示，而不是只对已 patch 的 ROM 显示。
  - `SV.paradiseEditorAppearance` 还要求 ROM 的 ghost 表指针匹配（gen3 为 `u32(rom, 0xACBB8) === 0x60DCE000`，`src/saves.js:497-500`）；无 ROM 上下文时不满足。
  - “Apply to Current ROM”只在 `source.kind === 'rom'` 时显示（`src/save_editor.js:78`）。因此 `.sav`/设备来源没有这个按钮：`.sav` 来源可以显示外观控件（若当前加载了匹配 ROM 作为 preview），但给 ROM 安装补丁要通过 ROM 来源的 Apply，或先刷入带补丁的 ROM。
  - 即使 ROM 补丁可装，也需要当前 ROM 的 `characters` 目录用于 body/eyes 的选择与校验；仅打开 `.sav` 而没有匹配 ROM 时不会列出角色。
  - 直接写设备时 `checkParadiseAppearanceWrite` 要求设备 ROM 的外观页已是 `patched`（`src/save_editor.js:1274-1280`）；否则抛出 `appearanceFirmwareRequired`。
- **mouth**：`save_editor.js` 只有 Body/Eyes/Color；`core.js` 有 ROM 动画层的眼睛/嘴巴位移工具（`EYE`/`mouth` 相关，Edit Character Save 的旧面板里也有“Move eyes/mouth”），但那是修改 ROM 角色资源，不是改存档 mouth 字段。`visit.js:1035` 也说明 body 与 mouth 共用调色板重置。
- **Field/Planet Residents（额外角色槽）**：`saveEditorResidentFields`（`src/save_editor.js:730-808`）和 `src/paradise_residents.js` 处理 resident 的 add/replace/move/remove；只允许成年（stage 5）角色，写的是 16 KiB 原生 ghost 记录和设置页的 roster 位。没有匹配 ROM 或 resident bank 布局时可能只读（`saveEditorResidentImage` 也会因无 ROM 而跳过此段）。
- **基因解读**：
  - 若指“field DNA / 进化历史”，那是 `pet+0x21` 的 cell 列表（3.8）。
  - 若指角色育种/遗传的 generation，仓库只在 `src/feld.js:1378-1380、1389` 注释中提到 “breeding generation”，没有暴露偏移，也没有 Save Editor 支持。
  - 因此本报告只能确认上述 body/eyes/color/age/stage/cell 字段；不建议将任何外部猜测的 gene 偏移写成既定事实。

### 5.4 饱腹、幸福、健康、生病、照顾、自动照顾

**可直接改（纯 Save）**：

- 饱腹 `0..6`、幸福 `0..20`、清洁 `0..3`、age `0..999`、sick 0/2、vitamin、fuel 0..60；
- 正餐/幸福计数；失误次数和 6 个失误显示槽；
- Clear All Poop；
- 一次性 “Full Care” 按钮（仅改上述数值，不是持续自动）。

**自动照顾（持续）**：

- UI 开关 6 个 bit（`src/save_editor.js:546-547`）：
  1. Keep Full（`CARE_FOOD=1`）
  2. Max Happiness（`CARE_JOY=2`）
  3. Prevent Illness（`CARE_HEALTH=4`）
  4. Auto Clean Poop（`CARE_AUTO_CLEAN=8`）
  5. No Poop（`CARE_NO_POOP=16`）
  6. Keep Clean（`CARE_BATHE=32`）
- 存储：典型当前位置 `0xFC8`；字节 `+0` 必须是 `0xC7`，`+1` 是 `0x80 | mask`（`CARE_EXPLICIT | mask`）。旧版位置 `0xF80`，旧格式可能出现裸值 `0x0F`，读取时映射为 `CARE_LEGACY_AUTOPILOT` → `CARE_AUTOPILOT`（47）。（`src/saves.js:457、526-527、721-726`；`device/menu/src/feld/paradise_care.h:4-16、35-45`。）
- 写入位置的判定：
  - Save Editor 的 `config.legacyCare = F.careUsesLegacyStorage(rom, menu)`（菜单 stub+0xC00+0x58 的 storage magic 是否是 `0x33524143`）；
  - 若旧存储且没有 `0xFC9` 标记，使用 `0xF80`；否则 `0xFC8`；
  - 如果旧存储又与六区域 Tama File 重叠（`careBookOverlap`），Save Editor 拒绝在旧位置写，显示需要更新菜单（`src/saves.js:721-726`；`src/save_editor.js:139-141、543-548`）。
- 运行时需要：
  - 菜单安装时启用 **Autopilot controls** 和 **Tama Editor**；
  - `careInstall` 把 584 字节 helper 写入 `stubOff+0xC00`，检查 stub 页空间并 patch 原生 tick / fuel 更新点（`src/feld.js:358-381`）；
  - 没有 Tama Editor 时 `feldApply` 直接拒绝 Autopilot（`"Autopilot requires the Tama Editor"`，`src/feld.js:1622`）。
  - helper 中的 CARE magic `0x45524143` 在 `+0x40`；storage magic `0x33524143`、options `+0x5C`；旧 options magic `0x32524143`（`device/menu/src/stub/paradise_care.S:37-53`；`src/feld.js:178-190、330-336`）。
  - 运行时 `care_game()` 每个游戏 tick 调用，按 bit 写饱腹/幸福、治疗、清洁、便便管理；`No Poop` 可改变燃料返回值（`device/menu/src/feld/paradise_care_game.c:1-30`）。
  - 设备菜单的 `AUTOPILOT` 菜单会立即调用 `t_care`/`care_manage_poop`（`main.c:2374-2400`）。
- 结论：**Save Editor 的 autopilot 位只是持久化配置；没有菜单 CARE hook 时无效。** 原版 Tropical/Glacier 无菜单时，即使手工把 0xFC8 写成 0xC7+mask，游戏也没有代码读取并执行它。

### 5.5 星球等级、Neon 星球、六生态区域

- **等级**：见 3.1；Save Editor 可改 0..10；gen1/jade 偏移 0x7C，gen3/Neon 0x88；高/低 nibble 含义与“提高时保留高 nibble”的语义见 3.1。Neon 的 UI 标签为 **Galaxy Level**，其他为 Level/Planet Level（`src/save_editor.js:477`）。
- **Neon 星球**（Save Editor 明确支持）：
  - 当前星球 byte `0x207`；
  - 访问位 `0x89` 低 3 bit；
  - 修改时检查当前星球必须在访问位中，否则抛错；切换星球会清 `0x162..0x167`，且如果当前等级低 nibble 为 4，则把等级字节写成 `0x45`（等级 5）以匹配原生切换的里程碑行为（`src/saves.js:751-760`；设备 `neon_planet_menu`，`device/menu/src/feld/progress_tools.h:455-477`）。
  - Save Editor 的 “Unlock All” 仅打开三个星球；`planet` / `planetAccess` 控件见 `src/save_editor.js:478-491`。
- **六区域**：
  - 原版 Tropical/Glacier 只有 Tropical、Glacier、Forest 三个字段；Jade 只有 Land、Water、Forest；gen1 有 Land/Water/Sky；Neon 有 3 个星球。
  - `six.js` 合并方案：
    - gen3：需要用户自己的 Land/Water/Sky ROM 作为 donor；`sixSource` 验证 donor ID 1..3 和原生代码（`src/six.js:1106-1113`）；`sixApply` 合并图片/调色板/补丁；第二 ROM 校验失败会抛 `the second ROM must be a Land, Water or Sky ROM`（`src/six.js:1822`）。
    - Jade：`sixCan` 支持，不需要额外 Land ROM；`sixApply` 的 Jade 分支使用内置 Sky 数据（`src/six.js:1801-1819`）。Jade 的 six.js 扩展最终是 **4 个区域**（Land/Water/Forest/Sky），不是 6 个。
    - gen1（1–3）和 Neon：`six.js` 的 `kindOf` 只识别 gen3/jade（`src/six.js:909-916`），不支持六区域扩展。
  - 六区域 ROM 的魔数/选项在 `0x10F000`（`SIX_MAGIC=0x31584953`），版本 7；option bits 包括 fieldMenu、games、dna、hunt、food 等（`src/six.js:24-36、917-933`）。
  - Save 中的 active 区域：
    - Tropical/Glacier 的 field byte 在设置页 `499 = 0x1F3`；
    - Jade 在 `443 = 0x1BB`；
    - Land/Water/Sky 在 `439 = 0x1B7`；
    - Neon 在 `0x207`，并有访问位 `0x89`；
    - 六区域用 `0xF04` 选择第二组三个字段；`profileOf` 的 `sixMap` 映射为 gen3 `[0,1,2,255,3,4,5,255]`、Jade `[0,1,2,255,0,3,2,255]`（`src/feld.js:471-515`）。
  - 字段切换不是只写 field byte：设备菜单会保存当前 live 整份存档、恢复目标字段存档、改 ID 页、改设置页、重启（`main.c:12-19、1108-1130`）。six.js 还 patch 游戏自身的字段菜单（`fieldMenu` 选项；`src/six.js:1-23、74-80、1197-1227`）。
  - **结论：原版 Tropical/Glacier 上不可用六区域；必须通过 `six.js` 合并 donor ROM 并安装六区域 helper/patch。** 仅改 `0xF04`/field byte 或只改 Save 不可能得到六个真实字段。Jade 也只能扩展到 4 个区域（Sky），不是 6 个。

### 5.6 Tama File、任务、星星、Cell 的页归属与校验汇总

| 数据 | 所在位置 | 是否在设置页 | 校验/保护 | 纯 Save？ |
|---|---|---|---|---|
| 金币、等级、care、Cell、基础 Tama File、任务、星星年龄/死因/used/cursor、道具 | 设置页（A/B 或 Neon 环） | 是 | CRC-16/ARC + 反码 | 是（需对应版布局） |
| 星星外观（每颗 16 KiB ghost） | 存档页 `0xE32000`/`0xEB2000` | 否 | 记录内 u32 和 / 负和（8..length）+ 长度/部件检查 | 是 |
| 当前 Tama ghost | `0xDEE000`/`0xDCE000`/`0xE4E000` | 否 | 同上 + 外观补丁 PENDING | 部分：外观需要固件补丁 |
| 基础三区域 Tama File | 设置页 `0x88`/`0x94` 等 | 是 | CRC | 是 |
| 六区域/导入 Neon 额外 Tama File | 仍是设置页 `0xF80+`/`0xF98+`，但映射/显示依赖 `F_BOOK6/F_BOOK_SKY` 和原生 Tama File 代码 patch（stub+0x300） | 是（位）；否（代码） | CRC + 菜单/firmware 版本检查 | 位是纯 Save；**额外图鉴不是** |
| 六区域 per-field DNA stash | 设置页 `0xF0B/0xF0C` 等 | 是 | 未见单独 CRC，受设置页 CRC 保护；由 six DNA 代码使用 | 数据在 Save；语义依赖 ROM patch |
| Neon food history | `pet+0x2E` | 是 | 设置页 CRC | 是，但浏览器未暴露 |

### 5.7 多存档管理结论

- Save Editor 的“ParaLab Menu Slots”只来自 ParaLab Menu；经典版通常为每字段/每编号一个槽，Neon 为 3 个原生槽。
- 槽的读写、头部格式、LZSS、校验、时钟 metadata 均在 `src/feld.js:783-996`。
- 浏览器端没有跨会话存档库、自动历史版本或自动备份文件；只有会话内 `original` 和手动下载（见第 7 节）。源码里的 IndexedDB `plStash` 只用于中断写入时的 ROM 镜像恢复，`paralab.visitors` 只存角色，不是存档库（`src/app.js:9980-10005`、`src/app.js:7212`）。
- 原版 Tropical/Glacier（无菜单）没有 Save Editor 可选的额外槽；要保留原始进度，用户应手动保存 `.sav`/备份 ROM。
- 写入设备时，菜单槽的写入要求目标与源 ROM 的菜单布局一致，并通过字段匹配校验（`fieldOfSettings`）。

---

## 6. 校验、白名单、保护与备份逻辑

### 6.1 校验

1. **设置页 CRC-16/ARC**（3.2 节）：所有 Save Editor 字段变更都会重 seal。
2. **Legality/edition**：
   - `paraDecode` 严格解析 `.sav` 结构和 trailer region；
   - `paraCheck` 拒绝：
     - 不同 family；
     - 缺少有效设置页；
     - 非 Neon 无 ed 元数据时无法确认是否同一 family；
     - Neon 设置环缺页；
     - 非法 region start/end。
   - `paraCheck` 对 “outside pages” 和 “incomplete pages” 给出 warnings，不是全部 errors；Neon 整环缺失是 error。
3. **家庭/版本指纹**（不通过则显示 "does not match this firmware" 并拒绝）：
   - Neon 存档布局：`neonSaveLayout` 检查 ROM `0x229C0` 的代码序列和 `0xA6D24` 的任务目标表（`src/saves.js:227-231`）；否则报 `Neon Planets save layout does not match this firmware`；
   - Neon 物品布局：`neonBagLayout`（`src/feld.js:1159-1164`）；
   - Neon 外观：`neonAppearance` 检查表 `0xAE954` 的三个指针（`src/feld.js:1414-1422`）；
   - 外观补丁：gen3 等检查 54 字节 stock 序列（`src/feld.js:1398-1405`）；
   - 菜单/补丁各 family 的原始指令序列（care、points、six、book、appearance 等）；
   - 这些指纹绑定具体固件版本，不是版本无关的 AR 补丁。
4. **UI 值与模型校验**：
   - 点数 0..99999、等级 0..10、饥饿 0..6、幸福 0..20、清洁 0..3、年龄 0..999、fuel 0..60、计数 0..99、mistakes 0..255；
   - stage 2..5；body/eyes 1001..4999、存在且同 stage；color 0..15 或 31；
   - Cell 总长度 ≤11；当前使用的 field ID 必须在配置中；
   - Tama File bit 必须在 roster 里；
   - mission index 必须在 22 个范围内；Neon mission 同上；
   - 星球 0..2；访问位 0..7；当前星球必须已解锁；
   - 道具只能从目录添加，ID 5000–8999；数量不超过当前槽/类型 max。
   - 以上在 `src/saves.js`（行内引用见前）与 `src/save_editor.js:311-365` 的 DOM validity 检查中体现。
5. **写入设备前/后的校验**：
   - `saveEditorPlanDevice` 对目标从零重读/`paraCheck`；外观待写时 `checkParadiseAppearanceWrite` 要求目标固件页已补丁，否则抛 `appearanceFirmwareRequired`（`src/save_editor.js:1274-1280`）；
   - 写入前用设备 `crc(address, len)` 与期望页比较（`saveEditorCompare`，`src/save_editor.js:1281-1285`）；
   - 在用户确认前后各比较一次；写入后写入 `pages`；
   - 源变化/槽布局变化会报错，不会盲写；
   - 非 live 槽写入还会核对 header 的 field 与设置页字段一致（`fieldOfSettings`，`src/save_editor.js:1355-1356`）；Neon 槽要求完整 `.sav`（`neonSaveFull`）。
6. **幽灵记录校验**：见 3.7；Paradise Residants 的 `nativeGhost` 在读取/写入时会检查长度、部件、和/负和。星星/居民的写入都经过它。
7. **存档槽校验**：`slotPages` 检查槽头、页表和加和；带 clock metadata 时还有专门的 CRC/时钟检查（`src/feld.js:943-970`）。
8. **菜单状态检查**：Neon 槽有挂起切换时 Save Editor 拒绝读取/打开（`neonSwitchPending`）；Save Editor 打开 ROM 槽也检查 recovery/pending。

### 6.2 保存前“白名单”和模型限制

- 没有任意偏移编辑 UI；Save Editor 通过固定字段模型工作。
- 它不会把未识别页写入（`paraCheck` 的 `outside` warning + `saveEditorPlanDevice` 过滤），所以外部页面/未来版本页不会被随便合并进设备。
- 道具、角色、Tama File、Cell 均以 ROM/目录/config 为白名单来源。
- 注意：这并非密码学签名，也不是防作弊安全措施；任何拥有文件/设备的用户都能使用其他工具写入，也可自行构造 CRC。ParaLab 的检查是数据完整性和兼容性检查，不是作弊防护。

### 6.3 备份 / 保留原始进度

- 会话对象 `saveEditor.session` 包含 `working`、`baseline`、`original`、`changes`（`src/save_editor.js:165-174`）。
- **Download Original Save** 使用 `session.original`；文件名后缀 `-original`；通过 `saveEditorExport(original=true)` 直接输出原始字节/原始槽重建（`src/save_editor.js:991-1000、1425`）。
- **Download Edited Save** 用 `paraWrite`/`ML.editorBackup` 生成新的 `.sav`，不覆盖原文件；`saveEditorDownload` 成功后把 `working` 作为新的 downloaded/baseline（文件来源）（`src/save_editor.js:1001-1015`）。
- 文件来源的 `original` 就是打开时的完整字节；设备/槽来源的 `original` 是读取到的原始数据（槽还会带入原始 header/clock）。
- **Apply to Current ROM**：
  - 只改浏览器内存中的 `state.ctx.rom`；不会上传，也不会覆盖磁盘原文件；用户需要自己 Export 新 ROM（`src/save_editor.js:1225-1270`，特别是 1249-1260）。
  - 如出现外观 PENDING，会自动安装外观补丁到内存 ROM（`installAppearancePatch`，1249-1250）；这是 Save Editor 自身少数会修改 ROM 固件的路径之一。
  - 对 live save，只拷贝发生变化的页（1251-1253）；对菜单槽，使用 `slotBuild/slotPlace` 重建槽（1254-1258）。
- 写设备（`saveEditorWrite`，`src/save_editor.js:1397-1418`）：
  - 只写 `pages` 中变化的 4 KiB 页；
  - 写入前会校验目标当前页 CRC，防止误覆盖；
  - 确认对话框显示“Write N flash blocks of 4 KiB each?”；写后设置 `dv.restartReason='save'`。
  - **不会自动生成设备备份**。用户需要提前在 Device Console 使用 “Back Up Save”；或者先把 ROM/存档下载下来。
- **Keep saves**：
  - 只是写 ROM 到设备时的选项，默认勾选（`src/index.html:1011`；`src/app.js:265、5477`）。
  - 其含义是保留设备中的游戏进度区域，可能覆盖 ROM 中 Save Editor 生成的改动；要写入新的保存数据，必须关闭 Keep saves。Save Editor 的旧提示也明确写：“without 'Keep saves', otherwise the device keeps its save”（`src/app.js:430`）；文档同样说明（`docs/LAB_ITEM_GUIDE.md:9`）。
  - flash.js 的 keepPlan 会复制设备存档/槽/emulator save 等范围（`src/flash.js:1875-2040`），并针对不同固件做校验和拒绝；它不是备份工具。
- **会话切换**：`saveEditorSwitchAllowed` 在切换存档前提示 “Save your changes ... / Discard Changes / Download Edited Save”（`src/save_editor.js:175-182`）；`beforeunload` 阻止有未保存修改时直接关闭（1533-1537）。
- **自动重排**：`saveEditorNew` 在打开时若星星槽次序不连续会自行修复（可能产生一个初始 dirty 状态，但仍可下载 original）；这不是备份。
- 结论：原始进度能保留的核心途径是“内存副本 + 手动导出 / 下载 original / 设备槽”；ParaLab **没有**自动版本化备份库。

### 6.4 生效时机（RAM / 重启）

- **Save Editor 不写 RAM，只在浏览器里构建新的 Flash 页/`.sav` 数据**。因此编辑不会实时反映到运行中的设备；必须导出并写入设备或 ROM。
- ROM 来源的 **Apply to Current ROM** 只更新内存中的 ROM 副本（`source.kind === 'rom'`）；用户随后 Export 或写入设备。写设备的 Save Editor 在写入后设置 `dv.restartReason = 'save'`，设备需要重新启动/重新加载才能让游戏读入新存档（`src/save_editor.js:1411-1416`）。
- 安装 ROM 菜单/补丁（Care、Points lock、six、外观等）属于修改固件代码；必须重启设备后才会运行新代码。设备菜单的字段/存档切换本来就会重启游戏（`device/menu/src/feld/main.c:12-19、1108-1130`）。
- Save 设置页/Neon 环的写入会立即落到 Flash，但游戏通常在下一次加载存档/重启时选择生效；Neon 启动扫描按最高 generation 选择页（`src/saves.js:73-81`）。
- 外观的 `APPEARANCE_PENDING` 标记由游戏原生重建流程消费；在未重启/未发生 active Tama rebuild 之前，外观记录不会改变（`src/saves.js:491-499`、`src/feld.js:1378-1393`）。
- 在 **设备菜单** 中，Care/Points lock 等开关被切换时会把标记写入设置页；已安装的 hook 在游戏 tick/点数结算时读取新值；设备菜单的对应界面会给出保存确认。通常不再需要重启来让“开关值”生效，但**安装/更新 ROM patch 本身**需要重启。`care_game` 的 flag 读取和 `points_locked` 都是按当前 Save 值判断（`device/menu/src/feld/paradise_care_game.c`、`device/menu/src/feld/main.c:2075`）。
- 设备菜单在执行字段切换时使用临时 journal 和备份槽实现掉电恢复；Save Editor 自身没有 RAM 级事务（`main.c:12-19、1037-1108`）。

---

## 7. 对补充问题的直接回答

以下默认指 **原版 Tropical/Glacier（gen3）ROM，未安装 ParaLab/Paramix Menu，固件未被其他修改**。

### (a) 外观 body/eyes/color

- **存字段存在且可写**：body/eyes/color/age/stage 等位于设置页；无菜单也能读/写保存数据。
- **要产生正确外观效果**，需要 `APPEARANCE_REBUILD` 固件补丁：
  - gen3：stock code 位于 ROM `0x48A50`（页 `0x48000`），54 字节，stock/patched 等长；**可以在不安装菜单 stub 的情况下独立安装**。
  - gen3 的 `appearancePatchStatus` 返回 `stock`/`patched`（stock 序列匹配）；`installAppearancePatch` 会切换这 54 字节，不需要菜单。
  - `installAppearancePatch` 通过 `F` 模块导出（`src/feld.js:1995`），是独立 API；而自动调用点在 `saveEditorApplyWorkspace`。
  - `saveEditorGeometry` 还要求 `SV.paradiseEditorAppearance(ed, rom)`：gen3 看 `u32(rom, 0xACBB8) == 0x60DCE000`（`src/saves.js:497-500`），即 ROM 的 ghost 表指向约定位置；不同版本可能不满足。
  - 对 Neon 还有 `neonAppearance` 表检查（`0xAE954` 三个指针）；对其他版本有各自偏移。
  - 如果仅给设备写 `.sav` 而不改设备 ROM，`checkParadiseAppearanceWrite` 会拒绝（`appearanceFirmwareRequired`，`src/save_editor.js:1274-1280`；提示文案 `src/app.js:224`）。
- **结论**：外观补丁本身是独立的 54 字节代码补丁，不需要菜单 stub；但对 **已签名 stock ROM**，Save Editor 只有在 ROM 来源的 Apply 流程里才会把它装入目标 ROM（另外，Menu 的 Tama Editor 安装流程也会打这个补丁）。若工作流只是导入 `.sav` 或直接向设备写 `.sav`，必须事先已有补丁/刷入补丁 ROM，否则外观不会生效或被设备写入检查拒绝。**嘴巴没有独立存档字段**；只能改 ROM 资源。

### (b) AUTO CARE

- **不能独立安装**。Care helper 放在 **菜单 stub 页 `stubOff+0xC00`**（默认 `0xB0000` 页），安装函数 `careInstall` 只从 `F.feldApply` 调用（`src/feld.js:358-381、1843`）；helper 二进制 `device/menu/paradise-care.bin` 584 字节。
- `careOptions`/`careSupport` 也都要求传入 menu 并读取 `menu.stubOff`（`src/feld.js:330-357`）；没有菜单就返回 0。
- 同时需要 Tama Editor（`F_TAMA` 或 Neon 的 `F_NEON_TAMA`），否则 `feldApply` 拒绝（`src/feld.js:1622`）。
- 启用后：
  - 菜单选项 `F.tama`/`F_neon_tama` 存在；
  - 存档 autopilot 标记 `0xFC8`/`0xF80` 由用户或 Save Editor 写；
  - 运行时 `care_game` 在每个 tick 生效（`device/menu/src/feld/paradise_care_game.c`）。
- 所以：**在 ParaLab 的实现范围内，无菜单时无法安装 Care hook，存档里的 AUTO CARE 标志不生效；Auto Care 不是纯 Save 功能。** 补丁主体是独立的 ROM 代码+helper，若要脱离菜单使用，需要自建 helper 页、hook 安装器与开关 UI；ParaLab 没有提供。一次性 “Full Care” 是纯 Save 的。

### (c) POINTS NEVER DROP / 无限金币

- **不能通过 ParaLab 不装菜单单独安装**。
- helper 固定放在 **菜单 stub 页 `stubOff+0xEB0`**（44 字节），两处游戏指令被 patch；安装只在 `F.feldApply` 中根据 `pointsLock` 选项执行（`src/feld.js:287-322、1864-1869`）。
- 必需的菜单配置标志：`F_POINTS_LOCK = 0x100000`（`device/menu/src/feld/main.c:81`）。
- 必需的存档标记：`settingsPage + 0xFD2 = 0xBA`（`main.c:82-83、2075`）。
- 无菜单的额外门槛：
  - 非 Neon 要求 `F_BAG`（“items and Tamapoints” 菜单）；
  - Neon 要求 `F_NEON_EDIT` 且 neon save layout 识别通过。
  - （`src/feld.js:1866-1867`）
- 其效果是“余额不下降”，不是无限；增加仍受 99999 上限。On-device Points 页面还提供 SET MAX: 99999。
- 如果只手动在 Save 里写 `0xFD2=0xBA` 而不装 patch，什么都不会发生。补丁本身不依赖 UI 才能“运行”（它检查 Save 字节），但现有 ParaLab 只会在安装菜单时放置它；若要把它移植到无菜单的 ROM，必须另找 helper 存储页并保留开关入口，不能直接复用“纯 Save”流程。

### (d) Tama File、任务、星星/养成记录、Cell 的纯 Save 属性

| 数据 | 结论 |
|---|---|
| **基础 Tama File（原生 3 区域/22 条）** | **纯 Save**。解锁位/Viewed 位在设置页，CRC 保护。原版 Tropical/Glacier 的基础字节偏移是 `0x94+4×field`（不是 gen1 的 `0x88`）；索引是列表序号，不是角色 ID 后缀。 |
| **额外 Tama File（六区域、导入 Neon、Jade Sky）** | 位仍存放在 Save，但**需要菜单中的原生 Tama File 代码 patch**（`stub+0x300`，`F_BOOK6/F_BOOK_SKY` 标志、stub 版本）。只写 Save 位，游戏不会显示/按扩展规则解锁。 |
| **任务** | **纯 Save**；全部 flags/计数都在设置页，CRC 保护。但 gen3 比 gen1/jade 整体偏移 +12；Neon 使用完全不同的 0xF8/0xFC/0x100 完成位图与 0xC4.. 记录。 |
| **星星（Past Tamas）** | **纯 Save**：used/cause/age/cursor 在设置页；外观是存档范围内的 ghost 快照（非 Neon `0xE32000`，Neon `0xEB2000`）。无额外 ROM 代码要求，但创建星星需要角色目录来生成/预览 ghost。 |
| **Cell / field DNA** | **基础列表为纯 Save**（`pet+0x21`）。六区域 per-field DNA（`0xF0B` 标记、`0xF0C` stash 等）依赖 six.js 的 DNA ROM 补丁；Neon food history (`pet+0x2E`) 也未被 Save Editor 暴露。 |
| **“基因”** | 没有独立命名的基因字段/校验。若指 field DNA，按 Cell 处理；若指育种 generation，仓库只有 patch 注释，无已验证偏移/编辑器。 |

### (e) 商店解锁是否在 Save 中

- **没有**。Save Editor、saves.js、设备菜单均没有 store/purchase/buy 字段；唯一相关的是道具列表的数量/ID。
- Shop 相关实现只在：
  - `six.js` 的 ROM 物品表 for-sale/level 修正（仅六区域 gen3 的 5021–5032 餐食）；
  - `lab_items.js` 的 Lab Item ARC 买/卖价；
  - `app.js/index.html` 的 Shop Codes 参考页。
- 因此不能用存档实现通用商店解锁/买旗标；若要做，必须另行研究 ROM 物品表并作为 ROM 修改器实现，且要处理版本指纹和校验。

### (f) 六生态区域是否必须合并多 ROM

- **Tropical/Glacier（gen3）**：是。需要用户自己的 **Land、Water 或 Sky ROM** 作为 donor；`sixSource` 验证 ID 1..3 和原始代码（`src/six.js:1106-1113`），`sixApply` 合并图片/数据并安装 `0x10F000` helper（`src/six.js:1776-1890`）。仅保存数据不够。`sixNeedsSource(rom)` 对 gen3 返回 true（`src/six.js:1115`）。
- **Jade Forest**：不需要第二个 ROM；`sixApply` 的 Jade 分支使用内置 Sky 数据（`src/six.js:1801-1819`），但仍需要安装 six.js 补丁。
- **Land/Water/Sky 或 Neon**：`kindOf` 只识别 gen3/jade（`src/six.js:909-916`），不支持 six；Neon 的“多区域”是 3 颗原生星球，由 `0x89/0x207` 存档位控制，不需要合并 ROM。
- **结论**：Tropical/Glacier 的六生态必须是从 Land/Water/Sky（任一）合并的六区域 ROM；Jade 的第四区域（Sky）不需要 donor；Neon 不适用。原版 Tropical/Glacier 只有 3 个区域。

---

## 8. 版本支持矩阵

| 功能 | gen1（1–3） | Jade（4） | Tropical/Glacier `gen3`（5–7） | Neon（8） |
|---|---|---|---|---|
| Save Editor 基础字段（点/等级/care/Cell/基础图鉴/任务/星星/道具） | 是 | 是 | 是 | 是（Neon 任务/环/物品上限另算） |
| 外观 body/eyes/color | 是，需 patch（0x41000 页） | 是，需 patch（0x43000） | 是，需 patch（0x48000） | 是，需 patch（0x49000）；另需 neon 表指纹 |
| Mouth 存档字段 | 无 | 无 | 无 | 无 |
| 外部 gene 字段 | 无（仅 Cell/DNA） | 同左 | 同左 | 同左 |
| 星级 age 最大值 | 255 | 255 | 255 | 1023 |
| Field DNA Cell | 0..2 | 基础 0..2；六区域 split 配置 [0,1,2,4] | 0..2；六区域 0..5 | 0..2 + Neon food 历史（未在 Save Editor） |
| 22 项任务格式 | 非 Neon 标准 | 非 Neon 标准 | 偏移 +12 | 另套（0xF8/0xFC/0x100） |
| 道具数量上限 | 15 | 15 | 15 | 按类型 10/5/1，另有 reserved |
| Neon 星球访问/当前星球 | 不支持 | 不支持 | 不支持 | 支持（0x89/0x207） |
| 六生态区域（six.js） | 不支持 | 支持 Sky 第 4 区域（无需 donor） | 支持 6 区域，**需 Land/Water/Sky donor** | 不支持；只有 3 星球 |
| 六区域 Tama File 扩展 | — | 支持但需菜单 book 代码补丁 | 支持但需菜单 book 代码补丁 | — |
| Autopilot / infinite fuel | 需菜单（Tama Editor） | 需菜单 | 需菜单 | 需菜单（Neon Tama Editor） |
| POINTS NEVER DROP | 需菜单，且需 F_BAG | 同左 | 同左 | 需 Neon menu + neonEdit |
| Keep awake / toys / egg hunt | 需菜单对应 flag | 同左 | 同左 | 需 Neon 菜单/支持 |
| 多 Save Slots | 菜单 3 槽 | 菜单 3 或 4 槽 | 菜单 3 或 6 槽 | 菜单原生 3 槽；均需菜单 |
| 设备/在线 Save Editor Neon 误报旧文案 | — | — | — | `app.js:430` 有旧字符串，但代码已支持 |

补充：

- **gen1** 的 1–3 版基本原生字段使用 `0x88+4×field`、character ID%1000 的图鉴位；不能通过 six.js 变成六区域。
- **Jade** 的前 3 区域图鉴用 `0x88` 且按列表序号，不是 ID 后缀；这是容易写错的坑。Jade 的 Sky 作为第 4 区域位于 `0xF80`。
- **Tropical/Glacier** 的基础图鉴用 `0x94`；gen3 的 5/6/7 版本共享同一 firmware profile，但 ID 页会随字段变化（6/4 等）。`ED_GEN3_4 = 7` 是家族第三槽位的内部编号，不等于 Neon。
- **Neon** 的 5 页设置环与 3 个原生槽是两套东西：环用于设置页代次，槽用于整套存档；不要混用。
- 所有版本都受 host/ROM 指纹约束；`SAVE_FAMILY` 只保证同一固件的不同字段可互通，不保证跨 firmware 版本可用。

---

## 9. 许可证与代码可移植性

- **许可证**：
  - ParaLab 根 `LICENSE`：GPL v3 文本；README 写明 GPL-3.0-or-later。
  - 设置代码另带 MIT 通知：`licenses/paradise-zh-patcher-MIT.txt`；`src/index.html` 设置读取/写入相关代码归功于 tamagotchi-paradise-zh-patcher。
  - Paramix Studio 上游根 LICENSE 也是 GPL-3.0（核验：<https://github.com/mameise/Paramix-Studio> 的 `LICENSE`）；ParaLab 将其 ROM workspace、菜单、Flash Tool 作为重要来源。
  - 翻译资源：OpenCC（Apache-2.0），Cubic 11/Fusion Pixel（OFL）；分发时保留各自 license。
  - 角色/美术/ROM/商标归 Bandai 等；README 明确这是非官方粉丝项目，GPL 只覆盖代码，不授予第三方商标/美术/ROM 权利。
- **可移植性**：
  - `saves.js`/`feld.js` 都是无构建依赖的 IIFE，同时导出 CommonJS（`module.exports`）或全局（`ParaLabSaves`/`ParaLabFeld`）；适合作为 Node 测试/算法参考。
  - `saves.js` 的字段模型/CRC/环逻辑可直接重写；`save_editor.js` 与 DOM/`app.js` 服务高度耦合，不能直接当库复用，但可借其顺序/校验/写失败语义。
  - 纯 save 算法只需要 `ParaLabCore`、可选的 `ParaLabFeld` 和可选的 resident bank 模块；ROM 补丁代码依赖内嵌的菜单/补丁二进制（`device/menu/*`、`device/rom-patches/*`），且带大量固件指纹。
  - **GPL 传染性**：复制/改写 ParaLab 代码进入我们的 Web PWA，整体作品需要按 GPLv3+ 分发相应代码并保留通知；MIT 部分保留 MIT 通知；Paramix 代码也需遵守 GPL。若只参考公开的格式/偏移事实而独立重写，也要注意美术/ROM 权利。
  - 许可证不影响“只读研究”这份报告；但本报告不能作为法律意见；若产品要长期分发，建议让项目负责人确认许可证策略与 GPL 合规（包括源代码提供方式）。
- **代码指纹**：
  - 很多功能不是通用算法，而是对特定固件版本原指令和数据的精确匹配。Web PWA 若支持多个固件版本，需要维护 profile/table，或明确只支持列出的 stock 版本。
  - `six.js`、`F.appearancePatchStatus`、`neonSaveLayout`、`pointsLockPatch`、`careSupport` 都是“通过指纹才安装”的范例。

---

## 10. 对我们 Web PWA 的直接建议（基于以上事实）

1. **不要宣称“商店解锁”**：除非另行做 ROM 物品表研究；存档中没有可用的 buy 旗标。
2. **把功能分为三类**：
   - 纯 Save：金币、等级、care 数值、任务、基础图鉴、Cell、星星、道具数量、Neon 星球、一次性 Full Care；
   - 需要 ROM 补丁：外观、额外图鉴、六区域、Autopilot、Points Never Drop；
   - 需要菜单 stub/helper：Autopilot、Points Never Drop、多存档槽、Keep awake/Planet Travel 等。
3. **务必用正确的版本偏移**：
   - gen3 的 Tama File 基础起点 `0x94` 而非 `0x88`；任务 +12；道具/宠物偏移、设置页环、星星记录地址均不同；请使用下面的测试用例。
4. **保存时**：
   - 重新 seal 设置页 CRC；经典版写 A/B 两份；Neon 按最高 generation 递增并写入下一环页；
   - 校验 family、设置页存在、Neon 五页环、幽灵记录和值域；
   - 不要用“全量 16 MiB 重写”替代页写入。
5. **多存档**：
   - 若不想依赖 ParaLab 菜单，PWA 最好自己维护多个 `.sav` 文件/版本；不要假定原版 Tropical/Glacier 有多个可切换槽。
   - 要读现有 ParaLab Menu 槽，需实现 F 的槽格式/LZSS/加和与头校验；否则只处理 live save。
6. **保留原始进度**：
   - 默认先导出原始文件、使用独立的 working 副本；提供明确下载原始/新档；不要在未确认时覆盖。
   - 如用户最终走 ROM 写入，提示 “Keep saves” 与 Save Editor 写的冲突。
7. **对外观/自动照顾**：
   - 外观必须明确提示需要 54 字节外观补丁（gen3 页 0x48000）和 ROM 版本指纹；
   - Autopilot/Points Never Drop 必须提示需要 ParaLab/Paramix Menu 的 helper，并区分一次性 Full Care 与持续自动照顾。
8. **许可证**：如复制算法/代码，按 GPLv3+ 处理；若团队不能接受 GPL，建议只使用本报告中的事实/偏移并独立实现，且仍需评估 ROM 内容与 UI/资源的版权。

---

## 11. 本次只读验证（合成测试，不涉及真实 ROM/存档/设备）

为核对关键事实，我在临时目录用 Node 运行了合成测试，结果如下：

1. `SV.crc16arc("123456789", 0, 9) = 0xBB3D`（CRC-16/ARC）。
2. gen3 合成设置页，在 `SET_A` 和 `SET_B` 各放一份有效页；修改：
   - Tamapoints `99999`；
   - 等级 10；
   - hunger 6、happy 20、age 999、sick true、cleanliness 3；
   后检查：`settingsOk` 为 true，A/B 内容一致；字段落在 3.1/3.2 所述偏移；`level` 从 3 提到 10 时写成 `0x3A`（低 nibble=10、高 nibble=旧 3），10→5 写 `0x55`，10→10 写 `0xAA`。
3. gen3 合成设置页，修改 `missions[[0,true]]`、`book[[bit,true]]`、`cells[[1,3]]`：
   - 任务位 bit 0 出现在 `0x100`/`0xFC`/`0xF8`，数量 `0xC4` 变 500；
   - Tama File byte `0x94` 的 bit 3 置位，Viewed `0xA4` 保持 0；
   - Cells 计数 5，内容把新 field 追加到末尾。
4. Neon 五页设置环，generation 10..14：
   - `neonSettings` 选中最高页（index 4，gen 14）；
   - 修改 points/level/mission 后写 index 0，generation 15（下一页），其他页不动；重新选最高页为 index 0；
   - mission 0 完成后 Complete 位 + count 500。
5. 合成 gen3 ROM 放入外观 stock 54 字节：
   - `F.appearancePatchStatus(5, rom)` = `stock`；`F.appearancePatchPage(5)` = `0x48000`；
   - `installAppearancePatch` 后，`0x48A50` 起 54 字节变为 patched 序列，状态变 `patched`；错误 stock 被拒绝。
   - `SV.paradiseEditorAppearance(5, rom)` 需要 `0xACBB8` 表指针，验证了该前置条件。
6. `F.careOptions(rom, null)=0`、`F.careSupport(rom, null)=0`，且 `careInstall`/`pointsLockPatch` 不在 `ParaLabFeld` 的公开导出中（只能经 `feldApply` 安装），佐证 care/points lock 不是独立 Save 功能。
7. 星星 word：age 30 写 bit 12；Neon 星星 age 以 shift 13 读写，40 能正确读回。

（上述测试均为内存中的合成数据，不包含真实游戏 ROM/存档；未连接任何设备。）

---

## 12. 关键源码索引（按主题）

- **地址/版本/格式**
  - `src/saves.js:21-42`、`166-201`、`208-231`、`272-327`、`388-448`
  - `src/saves.js:451-465`
  - `src/feld.js:471-557`、`571-583`
- **CRC/设置页/环**
  - `src/saves.js:59-70`、`73-82`、`272-299`、`320-327`、`388-398`
  - `device/menu/src/feld/main.c:1306-1379`
- **字段/编辑器**
  - `src/saves.js:501-541`、`542-628`、`630-807`
  - `src/save_editor.js:418-628`
  - `src/save_editor.js:129-156`、`926-965`
- **道具/商店**
  - `src/save_editor.js:418-473`
  - `src/saves.js:512-518`、`769-800`
  - `src/feld.js:1158-1198`
  - `src/six.js:133-216`
  - `src/lab_items.js:7`、`392-401`
  - `src/app.js:6480-6515`；`src/index.html:744-761`
- **外观**
  - `src/saves.js:640-670`
  - `src/feld.js:1378-1431`
  - `src/save_editor.js:129-156`、`492-539`、`1249-1250`、`1274-1280`
  - `src/visit.js:804-840`、`1009-1040`
- **Care / Autopilot**
  - `src/saves.js:304-319`、`501-531`、`682-726`
  - `src/feld.js:178-190`、`329-381`、`1622`、`1843`
  - `device/menu/src/feld/paradise_care.h`
  - `device/menu/src/feld/paradise_care_game.c`
  - `device/menu/src/feld/paradise_care_menu.h`
  - `device/menu/src/stub/paradise_care.S`
  - `device/menu/src/feld/main.c:2332-2400`
- **Points / Points Never Drop**
  - `device/menu/src/feld/main.c:81-83`、`2075-2140`
  - `src/feld.js:280-327`、`1864-1869`
  - `src/app.js:4880`
- **Tama File / Missions / 星星**
  - `src/feld.js:1300-1329`
  - `device/menu/src/feld/progress_tools.h:1-213`
  - `src/saves.js:452-465`、`532-628`
  - `src/saves.js:565-628`、`src/save_editor.js:572-628`
  - `src/paradise_residents.js:25-52`、`255-267`
  - `src/visit.js:888-909`
- **多存档/槽**
  - `src/feld.js:677`、`740-900`、`943-1057`
  - `src/save_editor.js:30-39`、`1016-1028`、`1053-1081`
  - `device/menu/src/feld/main.c:1015-1130`
  - `device/menu/src/feld/neon_saves.h:1-115`
- **六区域**
  - `src/six.js:1-23`、`24-80`、`1097-1115`、`1544-1672`、`1776-1890`、`2005-2301`
  - `src/feld.js:471-516`、`1300-1329`
  - `device/rom-patches/src/six.s:831-850`、`1081-1145`
- **备份/写设备**
  - `src/save_editor.js:991-1015`、`1225-1270`、`1385-1418`
  - `src/save_editor.js:175-182`、`1533-1537`
  - `src/flash.js:1875-2040`
  - `src/index.html:1011`（Keep saves 默认勾选）
  - `docs/LAB_ITEM_GUIDE.md:9`
- **构建/模块**
  - `build.js:190-290`
  - `src/index.html:765-855`

---

## 13. 最终判断（面向 ParadiseWeb 的开发决策）

- **可以实现**：Tamapoints 编辑、等级 0–10、饥饿/幸福/清洁/生病/年龄/燃料/计数、任务、基础图鉴、星星（含年龄/死因/外观记录）、道具数量/添加、Cell 历史、Neon 星球访问与当前星球、Neon 五页环读写、经典 A/B 双写、文件/菜单槽的读取与写回。
- **“一键最大金币”**：浏览器侧应实现为“写 99999”；要“无限/不掉”必须另行实现设备段 ROM 补丁或告知用户使用带 Points 菜单的 ParaLab/Paramix Menu，且不能作为纯 Save 功能。
- **“全部道具/商店解锁”**：最多做“目录内全部添加”；**商店解锁没有 ParaLab 现成算法**。若要实现，需要把研究对象从 Save 改为 ROM 物品表/商店数据，并清楚它不适用于当前 Save Editor。
- **“宠物外观/基因”**：可做 body/eyes/color/age/stage + Cell；无 mouth/独立 gene。外观需要 54 字节固件补丁和 version profile；不要把 ROM 里眼睛/嘴巴图层位移当成存档基因。
- **“自动照顾/自动恢复”**：一次性 Full Care 可以做；持续 autopilot 需要 ParaLab Menu 的 Care hook 和 Tama Editor，不能仅靠 `.sav`。
- **“六生态切换”**：原版 Tropical/Glacier 不可用；需要合并 donor ROM 的 six.js。Jade 例外，只能增加 Sky 成 4 个区域（不需 donor）；Neon 是 3 星球不是六生态。
- **“多存档”**：浏览器端可以管理多个 `.sav` 文件；若要使用设备内的多个槽，必须实现或依赖 ParaLab Menu，且槽格式/校验要完整复现。
- **“保留原始进度”**：从设计上支持原始导出和只写变更页，但**不是自动备份系统**。UI 需要显式的备份提示，尤其要提醒 Keep saves 默认勾选会覆盖 Save Editor 改动。

如果这些结论用于实现修改器，建议先以纯 Save 能力组做 MVP，并把外观、自动照顾、Points Lock、六区域、额外图鉴明确标成“需要 ROM/菜单补丁”，避免让用户误以为只要导入 `.sav` 就能全部生效。
