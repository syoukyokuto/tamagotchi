# Paramix Studio 存档 / 存档编辑器技术分析

- 仓库：<https://github.com/mameise/Paramix-Studio>
- 分析基准：默认分支 `main`，commit `8f7c6a61a9eedf2d5f9b7ceba197385dd153255f`（2026-12-07 22:53:04 +01:00），`VERSION` = 1.7.8，CHANGELOG 标注 1.7.8（2026-12-07）。
- 许可证：GPL-3.0-or-later（`NOTICE.md:3-5`；根 `LICENSE` 为 GPLv3）。
- 分析方式：blobless clone，只检出源码，排除了 `*.bin` / `*.wasm`；未下载大体积二进制、备份、ROM、存档或设备密钥，也未接触任何设备。下文行号均指上述 commit。
- 重要：这是**只读源码研究**。文中的“已支持”来自代码与仓库内测试证据，不等价于真实设备验证。

---

## 0. 结论速览

| 用户目标 | Paramix Studio 现状 | 是否“纯存档”实现 | 主要位置 |
|---|---|---|---|
| 自定义金币 / 最大金币 | 支持。设备菜单 `TAMAPOINTS` 可设 0..99999；不是无限 | 数值在设置页；需要菜单 UI 或自写存档编辑器 | `feld/src/feld/main.c:1692-1749`、`src/feld.js:155-183` |
| 无限金币 / 金币不减少 | **Paramix 没有**。只有静态赋值 | 否；需要运行时 ROM 补丁（ParaLab 有“点数只增不减”，见 §5.7） | Paramix 全仓搜索无 `pointsLockPatch` |
| 全部道具 / 数量 | 支持。按自带 ROM 物品目录补齐、设数量；每项 0..15 | 物品表/数量在设置页；目录本身是 ROM 数据 | `feld/src/feld/main.c:1395-1684,1496-1561` |
| 商店解锁 / 价格 / 购买旗标 | **不支持通用商店编辑**；没有价格、买旗标或全商店解锁字段 | 否。只有六区域 ROM 重写 12 个菜谱售卖旗标/等级的 ROM 补丁 | `src/six.js:159-160,245-287` |
| 宠物角色 / 进阶 | Web 存档编辑器可改角色 + 阶段；菜单可改，LOOK 可改 body | 角色 ID + 宠物自己的文件页可静态改 | `src/saves.js:159-198`、`src/app.js:3762-3823` |
| 颜色 / 眼睛 / 嘴 / 年龄 | 菜单 LOOK 支持 body/eyes/color/age；**没有基因编辑**；当前宠物没有独立嘴选择 | 字段在设置页；但 LOOK 的稳定生效依赖 ROM 重建补丁/菜单 | `src/feld.js:703-928`、`feld/src/feld/main.c:1998-2151` |
| 饱腹 / 幸福 / 健康 | 支持静态设为 6 / 20 / 0；健康只有“清零”而非任意状态编辑 | 纯设置页 + CRC | `src/saves.js:194`、`feld/src/feld/main.c:1881-1892` |
| 自动照顾 / 自动恢复 | 支持。设备 TAMA > CARE > AUTO CARE，可选时段 | **否**。需要游戏 care tick hook、stub 页和菜单安装器 | `feld/src/feld/paradise_care_game.c`、`src/feld.js:31-69,1171-1174` |
| 星球等级 | 支持 0..10；低半字节等级、高半字节“已庆祝” | 纯设置页 | `src/saves.js:177`、`feld/src/feld/main.c:1859-1880` |
| 六大生态区域切换 | Tropical/Glacier 可扩成六区域，但必须用 Land/Water/Sky ROM 合并并打固件补丁 | **否**。需要六区域 ROM；原版只有 3 个区域 | `src/six.js:965-984,1454-1601`、`README.md:612-624` |
| 图鉴 / 任务 | 菜单 PROGRESS 可全开/全锁 Tama File、完成任务/重置；数据是纯存档位 | 是；但 UI 依赖 LOOK block 的偏移表 | `feld/src/feld/main.c:2103-2151`、`src/feld.js:876-928` |
| Neon 星球解锁 | 设置低 3 个 planet bit 可全开；行星切换由游戏自己完成 | 是 | `src/feld.js:882,909-924`、`src/saves.js:159` |
| 多存档 | 菜单槽位（最多 6 个） + 槽位复制/清空/设备间传送；Web 可导出/写入槽位 | 仅“备份文件”纯存档；设备内多槽需要菜单固件 | `feld/src/feld/main.c:2252-2473`、`src/feld.js:332-390,506-529` |
| 保留原进度 | “Keep saves” 按设备扇区保留；`.tamasave` 备份/恢复；写 ROM 时另有保护 | 设计上支持，但有明显边界与风险（§4.9） | `src/flash.js:859-937,1149-1162` |

**一句话：Paramix Studio 不是一个“纯存档修改器”。** 浏览器里能直接改存档的只有等级、角色/阶段、饱食/幸福/健康；道具、金币、自动照顾、多存档等依赖它写入设备的 Paramix 菜单固件；六区域、LOOK 生效、商店菜谱则是 ROM 级补丁。

### 分层

| 层 | 入口 | 能做什么 |
|---|---|---|
| 浏览器 Save 标签 | `src/index.html:580-615`、`src/app.js:3762-3823,3982-4032` | 导出/导入 `.tamasave`；改存档等级、角色/阶段、care；槽位导出/清除；`.tamasave` 写设备；Keep saves |
| 设备 Paramix 菜单 | `feld/src/feld/main.c`，由 `src/feld.js` 安装 | 金币、道具、TAMA（等级/LOOK/CARE/PROGRESS/TRAVEL/TOYS）、字段切换、内部多存档 |
| ROM 级补丁 | `src/feld.js`、`src/six.js` | LOOK 重建补丁、care tick hook、六区域 helper、六区域商店菜谱 |
| 不存在的能力 | — | 通用商店/价格/买旗标编辑、基因编辑、当前宠物独立嘴编辑、无限金币、Neon 内部多存档槽 |

---

## 1. 仓库版本、许可证与代码可移植性

1. **版本/分支**：`git ls-remote` 显示默认分支 `main`；最新提交即 1.7.8。`VERSION` 第 1 行；`CHANGELOG.md:5-17` 为 1.7.8 的修复。
2. **许可证**：GPL-3.0-or-later。`NOTICE.md:3-5` 明确 “GNU GPL version 3 or (at your option) any later version”。`LICENSE` 本身是 GPLv3 正文。TamaEmu 部分(GPLv3)、TamaLIB(GPLv2+)、Peanut-GB/MIT 等各自保留许可（`NOTICE.md:10-74`）。
3. **代码结构**：
   - `src/saves.js`（369 行）：Paradise `.tamasave`、TamaEmu/T7 存档辅助；纯函数为主，可 Node `require`，末尾 `module.exports`（`src/saves.js:367-369`）。
   - `src/feld.js`：菜单程序/目录/LOOK/care/六区域等 ROM 侧安装逻辑；版本/地址高度依赖用户 ROM。
   - `src/core.js`：资产归档、精灵、文本表、角色表；`arc2Checksum` 等。
   - `src/six.js`：六区域扩展及随之而来的固件跳转、商店、Tama File。
   - `feld/src/feld/main.c`：设备端菜单真实逻辑。
   - `src/flash.js`：UART 读/写、Keep saves、写后校验。
4. **可移植性**：
   - 存档布局/CRC/写入逻辑可以直接在浏览器/Node 中重写；`saves.js` 不依赖 DOM，但 `paraPetSet`/`.tamasave` 只是浏览器编辑功能，不包含道具金币等菜单功能。
   - LOOK、自动照顾、菜单、六区域等功能依赖预先编好的 ARM 机器码（`feld/*.bin`、`six/*.bin`、`paradise-care.bin`）及针对原厂固件的精确模式匹配；仅移植 JS 存档代码不会得到这些能力。
   - 若要复制 GPL 代码到 PWA，需按 GPL-3.0-or-later 分发源码、保留通告并取得兼容许可。若只按本文的格式结论独立实现，是另一种工程/法律路径。不要分发 ROM/固件/游戏图形。
5. PR #41（“Extend the on-device menu...”）在 GitHub 上为 closed、`merged_at=null`；其文件列表与 diff 中没有 points lock。Paramix 1.7.8 仍没有 points lock。仓库无 ROM/存档上传行为（README `README.md:47-49`）。

---

## 2. 版本家族、ID 页与 16 MiB Flash 布局

### 2.1 家族/版本

`src/saves.js:29-32`：

| 家族代码 | 版本 / ID | ID 页地址 | ID 页常量 C | h0,h1 | 保存区（页） | 设置块位置 |
|---|---|---|---|---|---|---|
| `gen1` | Land 1 / Water 2 / Sky 3 | `0xD49000` | `0x70169E2C` | 1,4 | `[0xD4A000, 0xF00000)` | `0xEFE000` + `0xEFF000` |
| `jade` | Jade Forest 4 | `0xD49000` | `0x849633DB` | 2,0 | `[0xD4A000, 0xF00000)` | `0xEFE000` + `0xEFF000` |
| `gen3` | Tropical 5 / Glacier 6 / ID 7（Forest、Sky 为 ID 4 带 gen3 footer，内部称 7） | `0xD29000` | `0x96CB83B8` | 3,1 | `[0xD2A000, 0xF00000)` | `0xEFE000` + `0xEFF000` |
| `neon` | Neon Planets 8（ID 页内 ID 7） | `0xD85000` | `0x99431749` | 0,0 | `[0xD86000, 0xF00000)` | 5 页环 `0xD86000..0xD8A000` |

- 家族划分：`idPage()` 与 `family()`，`src/saves.js:29-32`；菜单侧同一套数据 `src/feld.js:155-183`、`src/feld.js:238-245`。
- ID 页写法：`idPage+0xFF4`=h0、`+0xFF6`=h1、`+0xFF8`=`C-id`、`+0xFFC`=`~(C-id)`（`feld/src/feld/main.c:451-457`，`C` 见上表）。识别器`src/core.js:23-50`、`src/feld.js:217-229`。
- 保存区是**ID 页后一页开始**到 `0xF00000`，不是“整个 Flash”。`src/saves.js:29-30`。
- **例外**：Neon 的 ID 页位于 `0xD85000`，保存从 `0xD86000`；游戏可把程序放到 `0xF00000` 之后（`NEON_HI`，`src/feld.js:1091`）。
- 版本 ID 7 与 Neon 的 ID 7 含义不同：ID 7 在 `0xD29000` 且为 gen3 footer 时是 “Tropical/Glacier with Forest/Sky”；在 `0xD85000` 且为 Neon footer 时是 Neon 8 的 ID 页（`src/core.js:27-45`）。
- **保存家族校验注意**：Paramix 不论 `.tamasave` 是否带 PMXE trailer，都会用 `u16(set, +0x0C) == 0x016D` 再检查 gen3/Neon 家族（`src/saves.js:142`）。这与同一文件把 `+0x0C` 当“自 2025-01-01 起的天数”相矛盾（`src/saves.js:202-225`）。ParaLab 0.3.37 的注释明确说该 word 会随钟推进（`x43x61x69/ParaLab` `src/saves.js:183-191`）。这是一个源码级风险，详见 §4.9。

### 2.2 菜单/程序的 Flash 位置（非存档数据）

- 默认：launcher（stub）`0x0B0000`，菜单程序从 `0x0B1000` 开始，菜单区上限通常 `0x0C0000`；有 DOOM 时菜单/目录/槽位放进 DOOM 区域空闲尾部（`src/feld.js:22-23,1005-1091`）。
- 菜单程序/目录结构：`FELD` magic 位于程序内，`Ci` 配置偏移见 `feld/src/feld/main.c:64-138,141-144`。可读取 `slot_off`, `slot_size`, `nslots`, `user_start`, `user_end`, `id_page`, `stub_off`, `flags` 等。
- LOOK block 默认紧跟目录的 PEXT 表；空间不足时落到 stub 页 `+0x400`（`src/feld.js:1027,1040-1046,1147,1168-1169`）。LOOK code cave 在 block `+232`。
- 自动照顾 hook 位于 stub 页的 16 字节对齐空位，记录 magic `CARE`（`0x45524143`），options magic `CR2`（`0x32524143`）；安装器选位见 `src/feld.js:46-63`。
- 六区域 helper 固定在 `0x10F000`（`SIX_OFF`, `SIX_MAGIC=0x31584953`，`src/feld.js:139-140`）；六区域的 rain pictures 用 `0xF00000..0xFEFFFF`（`src/six.js:45-47`）。
- Tama File helper（六区域 / Jade Sky）也放 stub 页内（`src/six.js:1849-1888`）。

### 2.3 槽位地址不是固定值

Paramix 的“已存游戏”槽位不在游戏保存区里，而是在菜单/角色数据/程序之间计算出的 Flash 区域：

- 默认 `SLOT_BASE=0x830000`，`SLOT_SIZE=0x58000`，但安装时会按 `assetEnd`、ID 页、emulator/DOOM 的占用重新计算并写入菜单配置（`src/feld.js:24,1021,1051-1091`）。
- 非六区域且带字段时：`slotOff = max(0x830000, page(assetEnd))`，`limit` 取决于主程序（TamaEmu/T18Emu/ID 页等），`slotSize = floor((limit-slotOff)/nslots/page)*page`（`src/feld.js:1070-1081`）。
- 六区域时槽位分两段：菜单后到 `0x10F000`（`slotOff`）以及角色数据后到 `idPage-0x1000`（`slotOff2`）；`slotN1` 记录第一段数量（`src/feld.js:1062-1069`，`F.nslotAddr` `src/feld.js:289-290`）。
- 因此 PWA 若处理“已装菜单的 ROM”，必须从菜单配置读槽位，不能硬编码 `0x830000`。

---

## 3. 存档格式、设置页字段、CRC 与写入策略

### 3.1 `.tamasave`（format 3）

`src/saves.js:4-10,66-123`：

- Magic `TAMASAVE`（8 字节）；版本 u32=3（LE）；u64 时间戳（低 32 位在 +12、高在 +16）；u32 seconds counter（+20）；u32 alarm（+24）；u32 status（+28）；u32 寄存器个数（+32）；随后是寄存器 `[u32 地址, u32 值]`。
- 之后是 u32 页数；每页 `[u32 页号（地址>>12）, u32 长度, 4 KiB 字节]`；页面按地址排序，包含空页。
- 尾部 `PMXE`（`0x45584D50`），u32 edition，u32 regionStart，u32 regionEnd。
- `paraDecode` 只校验 magic、版本、截断；**没有整文件哈希/CRC**。真正的内容校验依赖设置页 CRC（§3.2）。尾部的 edition 用于拒绝跨家族写入；旧文件没有尾部。
- 从 ROM 导出时若没有设备 RTC，`paraEncode(..., clock=null)` 不写入寄存器，`stamp=0`，README 也说明“不包含时钟，在 app 里设置”（`src/app.js:3835-3837`）。从设备备份时带时钟（`paraClock` `src/saves.js:150-154`）。

### 3.2 CRC-16/ARC 与设置页

- `crc16arc(d, from, to)`：reflected poly `0xA001`、init 0、无 final xor（`src/saves.js:34-39`）。`"123456789"` 的校验值是 `0xBB3D`。
- 设置页是 4 KiB；计算范围 **bytes 4..4095**（含 4，不含 4096）。偏移 0 处 u16 = CRC，偏移 2 处 u16 = `~CRC & 0xFFFF`（`src/saves.js:34-40`）。CRC 本身小端写入。
- 菜单侧相同：`stamp()`/`set_ok()`（`feld/src/feld/main.c:346-358`）。
- 仅设置页有这一层 CRC；其他保存页、`.tamasave` 容器、存档槽都无等价的整段加密校验。
- 菜单在开始编辑前还会检查 CRC 和日期字段（`+0x1C..+0x27`，年份 2020..2035；`set_load()` `feld/src/feld/main.c:1011-1018`）。
- 时间基准：设置页 `+0x0C` = 自 2025-01-01 的天数（u32），`+0x10` = 当日秒数（u32），`+0x1C` = 上次保存的 6 个 u16（年、月、日、时、分、秒）。写时钟时修改这些并重算 CRC（`src/saves.js:201-233`、`emu/src/emu/paraclock.h:73-97`）。

### 3.3 设置页内字段表（相对页首）

| 字段 | gen1 (Land/Water/Sky) | jade | gen3 (Tropical/Glacier) | neon |
|---|---:|---:|---:|---:|
| 宠物结构 `pet` | `0x104` | `0x108` | `0x114` | `0x114` |
| 星球等级 `level` | `0x7C` | `0x7C` | `0x88` | `0x88` |
| 金币 `money` (u32 LE) | `0xB4` | `0xB4` | `0xC0` | `0xC0` |
| 物品 ID 表 `list` (u16) | `0x240` | `0x244` | `0x270` | `0x284` |
| 物品数量 `count`（4 bit/项） | `0x740` | `0x744` | `0x770` | `0x784` |
| 字段索引 `fieldByte` (u8) | 439 (`0x1B7`) | 443 (`0x1BB`) | 499 (`0x1F3`) | 无（`0xFFFF`） |
| 六区域状态字节 | — | — | `0xF04` (SIX_FLAG) | — |
| 当前存档号+1 | `0xF06` | `0xF06` | `0xF06` | 不使用 |
| 自动照顾标记 | `0xFC8` | `0xFC8` | `0xFC8` | `0xFC8` |
| 自动照顾位图 | `0xFC9` | `0xFC9` | `0xFC9` | `0xFC9` |
| 日程标记/开始结束/周位图 | `0xFCA` / `0xFCE..` | 同左 | 同左 | 同左 |
| 单槽玩具标记 | `0xFE4` | `0xFE4` | `0xFE4` | `0xFE4` |

来源：`src/feld.js:155-183`（bag/tama/level/fieldByte）；`src/saves.js:157-165`（PET）；`feld/src/feld/main.c:45-64`（SAVE_OFF 等）；`main.c:47-62`（flags: F_NEON_TRAVEL 等）；`src/feld.js:745,780`；`feld/src/feld/paradise_care.h:4-28`。

其他字段：
- 宠物结构：

| 相对 `pet` | 宽度 | 含义 |
|---|---:|---|
| `+0x04` | u16 LE | 当前 body/角色 ID（`paraPet` 的 `id`） |
| `+0x06` | u16 LE | 第二角色/LOOK 中的 EYES 选择；普通 CHANGE 与 Web 编辑器会把它设成与 body 相同 |
| `+0x0C` | u16 LE | 年龄，LOOK 限制 0..999 |
| `+0x10` | u8 | 健康/疾病状态（2=感冒、3=受伤、4=DEATH 倒计时、5=dying、6=dead；否则 0） |
| `+0x18` | u8 的 bits 2..4 | 阶段：3=kid、4=teen、5=adult |
| `+0x19` | 低 5 bit | 颜色选择，0..15（显示 1..16）；31=无/默认；LOOK 保存时 16 以上写 31 |
| `+0x1C` | u8 | 饱腹度，0..6 |
| `+0x1D` | u8 | 幸福度，0..20 |
| `+0x1B` | u8 | 燃料（auto care 会补到上限 60；**未在 UI 直接编辑**） |
| `+0x14` | u8 | flags（dirt=3 时 bit 4 置位，`care_set_dirt`） |

来源：`src/saves.js:157-166,179-180`；`feld/src/feld/main.c:2063,2094-2098`；`feld/src/feld/paradise_care.h:30-40,53-57`；CARE_DYING 说明在 `paradise_care.h:63-70`。

### 3.4 设置页写入：主/备页与代次环

- 标准家族（gen1/jade/gen3）：主设置页 `0xEFE000` + 备份页 `0xEFF000`。Web `paraPetSet` 同时写 `SET_A` 和 `SET_B`（`src/saves.js:195-197`）；菜单 `set_write()` 也是两页都写（`feld/src/feld/main.c:1027-1036`）。**没有代次编号，也没有“只写主页等回写”**；两页同内容、同 CRC。
- Neon：设置块是 5 页环 `0xD86000..0xD8A000`；最新页由页内 `+0xAD0` 的 u32 sequence 最大者胜出（`src/saves.js:43-55`；`feld/src/feld/main.c:359-381`）。
  - 菜单写：`q=newest.seq+1`，写到 `ring_base + (q%5)*0x1000`，更新 seq、重算 CRC（`feld/src/feld/main.c:375-380`）。
  - Web 存档编辑：`paraPetSet` 直接把改动写回当前最新那一页，**seq 不递增**（`src/saves.js:172-198`）。因为只覆盖最新页，下一次读取仍选它；如果 `.tamasave` 缺环页，`paraCheck` 会把这些缺页补成 `0xFF` 再交给写入流程，防止设备上的旧页胜出（`src/saves.js:145-146`）。
  - 因此 Paramix 可以处理局部 Neon 存档，但会擦掉缺失的环页；PWA 若自己实现，必须采用同样的补页策略，或要求提供整环。
- 存档槽有自己的头页机制（见 §4.8），与设置页主/备无关。
- 除了设置页，Web 编辑角色时还会改“宠物自己的文件页”（不是固定页），见 §4.3；Look 修改还会动当前宠物 picture record 的长度标记，见 §4.3。

### 3.5 保存/写入链中的校验（菜单与设备写入）

- `paraCheck(save, edition)`（`src/saves.js:129-149`）：
  - 若文件带 PMXE edition，只接受同一家族（gen1/jade/gen3/neon）；跨家族会报 `saveOtherEd`（`133`）。
  - 丢弃保存区外或非 4 KiB 的页并给 warning（`134-139`）。
  - 要求存在 CRC 正确的设置页；缺页/不完整给 warning（`141,147`）。
  - 无论是否有 trailer，还使用 §2.1 的 `0x016D` 启发式，存在风险。
  - Neon 缺环页会补 `0xFF`（见上）。
  - **没有**角色/物品白名单校验、没有整档签名。
- 菜单 `set_load`: CRC + 日期字段；`set_write`: 两页写后逐字比较（`feld/src/feld/main.c:1011-1036`）。Neon ring 写后比较。
- Web 写设备：扫描当前设备页，仅写不同页（`src/app.js:3994-4005`）；`.tamasave` 无效时不写（`3983-3993`）。
- `.tamasave` 写槽：检查加载 ROM 与设备菜单配置的 6 个关键配置字一致后才动槽位（`src/app.js:4019-4023`）；头页最后写（`4024-4029`）。
- 设备端现有保护之一是 PEND 标记 + 槽头页最后发布（`feld/src/feld/main.c:815-834`、`src/feld.js:372-390`）。注意“校验 CRC”对修改器而言只是完整性检查，不是防作弊边界。

### 3.6 设置页内 vs 设置页外（字段归属）

| 数据/功能 | 位置 | 说明 |
|---|---|---|
| 宠物 body/eyes、年龄、阶段、颜色、健康、饱腹、幸福、poop/heal 计数、dirt | 设置页内 | `pet` 结构及 `CareLayout`；设置页 CRC 保护 |
| 金币、物品 ID 表/4-bit 数量 | 设置页内 | 物品“目录”（ID 数、名称、图标、图片地址/校验和）来自 ROM 资产，不在存档 |
| 星球等级（含庆祝位） | 设置页内 | `level` 低/高 nibble |
| 当前 field 索引、当前存档号、自动照顾/日程标志、单槽玩具标志 | 设置页内 | 见 §3.3 |
| Tama File open/seen、任务计数/位图/flag、Neon 行星开放位 | 设置页内 | PROGRESS 的 UI 元数据来自 LOOK block，不是这些数据本身 |
| 当前宠物自己的“文件”页 | 存档区内的其他页（地址不固定） | 页头 `+0x0C/+0x0E/+0x10A` 持角色名；改角色时必须同步（`src/saves.js:182-192`、`main.c:1772-1792`） |
| 当前宠物的图片 record | 存档区固定页：gen1/jade `0xDEE000`，gen3 `0xDCE000`，Neon `0xE4E000` | LOOK 通过写 `+0x10C` 长度 `0xFF000000` 触发游戏重建；要配 rebuild patch（`src/feld.js:835-839`，`main.c:2094`） |
| ID 页（edition/当前 field 身份证） | ID 页：`0xD49000` / `0xD29000` / `0xD85000` | 不属于设置页；字段切换/部分保存策略会改它 |
| 菜单存档槽 | 游戏保存区之外（0x830000 起，安装时动态） | 独立 `FSLT` 格式；不属于游戏存档，见 §4.8 |
| 商店售卖等级/旗标、商品价格、购买记录 | **不在 Paramix 可识别的 save 字段中** | 商店记录在 ROM 资产；购买记录未见编辑代码 |
| 角色 body/eyes/mouth 像素、色板、物品图标、目录、文本 | ROM 资产归档 | Web 角色/图片编辑器改的是 ROM；不是当前存档字段 |

---

## 4. 功能逐项

### 4.1 金币 / Tamapoints

- 字段：设置页 `money_off`，u32 小端。gen1/jade `0xB4`，gen3/Neon `0xC0`（`src/feld.js:160,167,175,183`）。菜单 `money_get/money_put` 直接 4 字节读写（`feld/src/feld/main.c:1219-1220`）。
- UI：
  - 设备菜单 `POINTS`：1.7.8 是两行菜单 `SET MAX: 99999`、`EDIT AMOUNT`。编辑是 5 位十进制，最大 99999；`points_edit()` 自身也 clamp 到 99999（`main.c:1692,1732-1749`）。写入后走 `set_write`，即写两页/下一环页并重算 CRC。
  - Web Save 标签**不提供金币字段**，只提供等级/角色/care（`src/index.html:608-613`）。
- **无“无限金币”**：没有游戏 tick 钩子保持金币；没有 points lock 标志。把 u32 写成超出 99999 的原始值在技术上可行（菜单写函数本身接受 u32），但 UI 拒绝，也没有证据表明游戏能正确显示/处理；Paramix 不支持。
- 相关的另一条路径：GPLAY 只在 DOOM/Wolf/GB/SMS/Pokémon mini/Arduboy 游玩时每 10 分钟送 Tamapoints，并不是金币锁定（`src/feld.js:71-73`、`README.md:155`）。
- **跨项目更正**：`pointsLockPatch` 属于 ParaLab，不属于 Paramix。见 §5.7。

### 4.2 道具、数量与商店

**道具（设备菜单）**
- 物品表在设置页：`list_off` 处 640 个 u16 ID（结束标记 0），数量为 `count_off` 处 4 bit/项，共 320 字节；上限 640 个（`main.c:1017,1219-1225`）。
- 物品目录由用户 ROM 的资产归档生成：搜索图片表 → 46 字节物品记录 → 英文名称表；收录 ID 5001..8999，跳过固定项（`fixed==0xFFFF`）与无图无文字的空记录（`ITEM_GAP`）（`src/feld.js:531-654`）；目录条目按 28 字节编码（`689-700`）。`fixed` 项不能加/批量改。
- 菜单：
  - ITEMS → `+ ADD ITEM`（单件，可选 1..15）；
  - `+ ADD ALL MISSING`：对全部非固定目录项，把缺失的加入、把存在但 count=0 的恢复为选定值（1..15），已拥有的数量**不改**；
  - `= SET OWNED COUNTS`：把已拥有（count>0）的非固定项全部设为选定值，不会加入缺失项；
  - 单个 count 可编辑 0..15；0 会从显示中移除（`BAG_DEL`；物品表仍保留该 slot，真实游戏也保留 eat-up 的零数量条目）。批量会先预检容量，满袋时整批不写；`+ ADD ALL` 按整个目录（不只是 512 个 UI 候选）处理。
- 源：`main.c:1403-1752`（尤其 1496-1561 bulk，1563-1684 菜单），`src/feld.js:531-700`。1.7.8 flag 汇总在 `src/app.js:212-216`（标签 `bagOn: "Items and Tamapoints"`）。

**商店**
- 没有“买旗标/价格/全商店解锁”修改。全仓 `shop` 相关只出现在：
  - 启动器场景名单和 emulator DLC 分类（不是存档）；
  - `src/six.js` 的六区域菜谱补丁。
- Paramix 的六区域模式把 12 个菜谱 ID `5021..5032` 的 **ROM** 物品表记录恢复成在售。每条 46 字节，`+44` 是 u16 售卖旗标（写 2=`SHOP_FOR_SALE`），`+32` 是 u16 解锁等级（六区域写 3，原厂为 6）；**价格不动**，也不改购买记录。
  - 校验：`sixShopUpdateNeeded()` 要求 gen3、六区域 helper 和 12 个条目全部匹配；然后 `sixShopUpdate()` 设值、OR 入 helper option `0x400`/`0x4000`，并重算 `ARC2` 数据归档校验和（`src/six.js:159-160,245-287,320-321`；ARC2 校验为字节和，`src/core.js:84-87`）。
  - 这是 ROM 补丁，不是 save 字段；只对六区域 gen3 + 菜谱做局部修复，不构成通用商店解锁。
- 一件重要但有限的旁路：只要能装菜单/改存档，就可以直接把物品写进 bag；这绕过了“在商店购买”，但不会让商店货架或价格变化，也不会修改买旗标。

### 4.3 宠物：角色 / 颜色 / 眼睛 / 嘴巴 / 年龄 / 基因

#### Web 存档编辑器能做的（只限于 Save 标签）
- 打开 `.tamasave` 或 ROM 内保存；选项来自 ROM 角色表（按 kid/teen/adult 分组），等级 0..10；勾选 `petCare`。
- 保存时：
  - level：`low nibble = level`。若升高：保留高 nibble（让游戏自己触发庆祝）；若降低：高/低都设为新等级（`src/saves.js:177`；菜单侧相同 `main.c:1872-1874`）。
  - 角色：改 `pet+4` 和 `pet+6` 为同一 ID；u16 LE；改阶段 bits（`pet+0x18`）；并在保存区所有页头里找旧角色 ID，替换页头 `+0x0C`、`+0x0E`、`+0x10A` 的旧 ID（`src/saves.js:178-193`）。找不到文件页会抛错，避免“设置改了但画面不变”（`192`）。
  - care：只写 `pet+0x1C=6`、`+0x1D=20`、`+0x10=0`（`src/saves.js:194`）；不会清生病事件位、heal 计时器、poop、dirt（见 §4.4）。
  - 成功写入后对设置页 CRC 重算，写两份；Neon 写最新环页（`195-197`）。
- Web 选项只允许同家族：`SV.family(ed) === SV.family(loaded)`（`src/app.js:3781`）；Neon 从 1.7.6 起可编辑（`NEON_PET = true`，`src/app.js:1848`；CHANGELOG 1.7.6 “Neon … Tama can be changed in the Save tab”）。
- Web 编辑器**没有** color、eyes、age、mouth、genes 控件，也不能改金币、道具、图鉴、任务、六区域状态。

#### 设备菜单 LOOK（1.7.7/1.7.8）
  - 需要 LOOK block 与可用 rebuild patch（`look_ok()`，`main.c:2014`）。TAMA 菜单有 LOOK/CHANGE 切换，`look_ok()` 为真时才进入 LOOK；PROGRESS 行和各 Tama File/mission 条目使用 LOOK block 中的元数据。
- 可选四项：`BODY`、`EYES`、`COLOR`、`AGE`（`main.c:2057-2101`）。
  - BODY 可选 kid/teen/adult 的任意角色；会同时调整 stage 并更新“宠物自己的文件”页头。
  - EYES 从同一 stage 的角色里选择（用该角色的**眼睛图层**），写入 `pet+6`；如果当前 stage 不匹配会回退到 body。
  - COLOR 在 0..15 之间循环（显示 1..16；另有“-”=无色调，存 31）。
  - AGE 0..999，u16。
  - 保存：先把当前宠物的 picture record 的 `+0x10C..+0x10F` 写成 `0xFF000000`（长度无效），再写 `pet+4/6`、`pet+0xC/D`、stage bits、`pet+0x19` color；`set_write`。这样游戏下次读时会重建当前宠物图片，而 ROM 里的 rebuild patch 在检测到该标记时保留 eyes/color（否则原重建过程会把 eyes 变 body、color 重置）。（`main.c:2092-2099`；`src/feld.js:703-833`；`test/feld_look_test.c:39-45`）
- 图片 record 固定地址（`lookRecord`，按族）：gen1/jade `0xDEE000`，gen3 `0xDCE000`，Neon `0xE4E000`（`src/feld.js:835-839`）。
- LOOK 的字符 body/eyes 图层、偏移、色板、校验和来自 ROM 资产，由 `lookBlob()` 生成；它的字段布局（PLK1）记录在 `src/feld.js:703-928`。
- **没有基因编辑**：没有基因字段或基因编辑器；只有六区域的字段 DNA 重映射（`SIX_DNA`，`src/six.js:34-41` 等），用于让合并固件的不同 field 有各自 DNA 历史，不是修改宠物 DNA 数值。
- **当前宠物没有单独嘴选择**：宠物的设置里没有 mouth ID/offset。LOOK 会显示身体自带的嘴层，并在预览中按 body record 的 mouth x/y 和 byte sum 读取（`main.c:2044-2050`）；它没有保存 mouth 的选项。Web 角色图编辑器的 “Move the mouth/eyes” 只改 ROM 的 data pack 层（`app.js:879-950,1033-1040`、`core.js` 中 `shiftEyes`），适用于之后**孵化/成长**的宠物（README 明言“already there keeps old eyes until then”，`README.md:136-140`）；不能安全地直接改当前宠物图片。
- **颜色** 不是 RGB 编辑：当前存档只存 5-bit 调色板选择；真正的颜色/图在 ROM 的 16 套色板/精灵里。ROM 角色编辑器可以改图片/调色板，但要自己保证眼睛字节大小、配色槽等规则（`README.md:87-90`、`test/unit_test.js`），且同样只对后续孵化/成长生效。
- **眼睛** 的当前宠物版本：LOOK 选另一个角色的眼睛层（不任意上传图片）；Web 图片编辑器替换角色资源（限制字节大小，否则拒绝）。两者不要混为一谈。
- **“基因”**、**“嘴”**、**任意 RGB 颜色**在当前 Paramix 中都不支持按存档直接改。
- 当前宠物通过 Web 改 body 时，它把 `+6` 也设成 body（`src/saves.js:179`），因此会覆盖 LOOK 设置的独立 EYES；若此前曾用设备菜单设置过不同的眼睛，再用 Web 改角色会重置眼睛。此点对 PWA 合并两类编辑很重要。

### 4.4 饱腹、幸福、健康、生病

- 字段（相对 `pet`）：
  - `+0x1C` 饱腹 0..6；`+0x1D` 幸福 0..20；`+0x10` 健康/疾病状态（见 §3.3）。
  - UI 的 “sick” 就是 `pet+0x10 != 0`（`src/saves.js:165`、`main.c:2193`）。游戏显示的阶段/事件另有 `pet+0x18`。
- Web 的“Fed, happy, healthy”勾选 = `6 / 20 / 0`（`src/saves.js:194`），菜单的 FULL CARE 也**只写这三个字节**（`main.c:1889-1891`）。这两者都不会清：
  - 8 字节 heal 计时器；
  - 疾病/死亡的事件位（首轮救援/请求位与完成位）；
  - 便便 timers/count/elapsed；
  - dirt/干净标记。
- 因此它可能留下“状态字节已清零但事件计时仍继续”的残余。1.7.8 在自动照顾路径加入了 `CARE_DYING`/`CARE_COLD` 处理，正是针对“只清健康字节会让 DEATH/DYING 请求反复、阻止成长”的问题（`feld/src/feld/paradise_care.h:59-87`）。**Web 存档编辑器与菜单 FULL CARE 没有使用这套更完整的清理逻辑。**
- 完整字段（自动照顾布局 `CareLayout`，`paradise_care.h:30-40`）：

| 家族 | pet | poop_count(+1) | poop_timers(12B) | poop_elapsed(+1) | stars | heal_timer(8B) | dirt |
|---|---:|---:|---:|---:|---:|---:|---:|
| gen1 | 0x104 | 0x140 | 0x170 | 0x18A | 0x1DC | 0x17C | 0x142 |
| jade | 0x108 | 0x144 | 0x174 | 0x18E | 0x1E0 | 0x180 | 0x146 |
| gen3 | 0x114 | 0x150 | 0x188 | 0x1A2 | 0x20C | 0x194 | 0x152 |
| neon | 0x114 | 0x151 | 0x190 | 0x1AA | 0x220 | 0x19C | 0x153 |

- 事件位编码：`care_event(save,pet,event)` 读取 `pet-0xA + (event>>3)` 和 `pet-5 + (event>>3)`（`paradise_care.h:47-51,71-74`）；`care_heal` 清 `pet+0x10` 和 8B heal timer，默认保留 cold/injury 的事件位，同时撤回 DEATH(8)/DYING(12) 请求；若 DEAD(13) 已置则不动（`75-87`）。这与简单的 `pet+0x10=0` 完全不同。
- UI 状态里 `SICK` 不显示具体是 cold 还是 injury；菜单没有“设为 cold/injury”的编辑。只支持清零/自动恢复。

### 4.5 自动照顾 / 自动恢复（运行时）

- 触发入口：设备菜单 `TAMA → CARE → AUTO CARE`，另有 `FULL CARE` 和 `SCHEDULE`（`main.c:1961-1996`）。检测到 care hook 时进入 CARE 子菜单；否则 `care_any()` 直接执行 `FULL CARE`（`main.c:2153-2156`）。
- 保存标记（设置页）：
  - `0xFC8 = 0xC7`（`CARE_MARK`）；`0xFC9` 是位图（`CARE_EXPLICIT` + mask）。菜单开启时写 `0x80 | 0x2F = 0xAF`；`care_enabled` 会把兼容用的裸 `0x0F` 映射为包含 BATHE 的 `0x2F`（`paradise_care.h:4-28,42-45`；`main.c:1988-1994`）。
  - 位定义：FOOD=1, JOY=2, HEALTH=4, AUTO_CLEAN=8, NO_POOP=16, BATHE=32, EXPLICIT=128；默认 autopilot mask `0x2F`。
  - 日程：`0xFCA=0x57`，后续字节为日期预设、起始小时、结束小时；`0xFCE` 起 21 字节（168 bits，周一 0 时起）周表（`main.c:1921-1958`、`paradise_care.h:7-11`）。
  - 该 mark 是保存字段；只要 hook 在，独立设置这 4 字节并重算 CRC 可让自动照顾在下次游戏读档后生效，但**安装 hook 本身不是存档操作**。
- hook 实际做什么（`care_game`，`paradise_care_game.c:16-46`）：
  - 要求 stage 2..5 且宠物 ID 有效；
  - FOOD：饱腹=6，清 `pet+0x40/0x41` 字节并清事件 0x11；
  - JOY：幸福=20，清 `pet+0x42/0x43` 并清事件 0x12；
  - HEALTH：`care_heal`（健康=0、heal timer 清零、按版本撤回 DEATH/DYING；dead 宠物保留）；
  - BATHE：dirt=0、清相关 flag；
  - CLEAN/NO_POOP（在 tick 前 fuel 参数可用时）：清 12B timers/count/elapsed/event 0x10；AUTO_CLEAN 还可把粪便换来 fuel，但上限 60；`CARE_NO_POOP` 会抑制新粪便。
  - 这些在游戏自己的 care tick 内发生，属于真正的运行时机制，不是存档里的“冻结值”。
- 安装依赖（关键）：
  - 安装条件是菜单选项 `tama=true` 且不是 start-device/launch；`feldApply0()` 仅在 `CARE_AUTO && !launch && tama && careBin` 时调用 `careInstall`（`src/feld.js:1171-1174`）。`careInstall()` 把一个 `paradise-care.bin` 放到 stub 页的 16 字节对齐空位，改写原厂 care tick 入口的 4 个字节，并填充 care 代码里的 tick 地址/布局/settings RAM 指针（`src/feld.js:42-63`）；care 程序代码见 `feld/src/stub/paradise_care.S`。
  - 原厂 tick 必须精确匹配 profile 中的 4 个 word（`CARE_PROFILES`，`src/feld.js:36-45`），不匹配就无法安装（不会报错给用户，功能会缺失）。
  - 仓库测试明确断言：没有 TAMA 菜单就没有 care hook（`test/care_test.js:17-19`）。因此 stock ROM 不能靠改存档开启自动照顾。
  - 运行时 hook 本身不依赖“菜单正在运行”；但安装器和开关 UI 在菜单里，care marker/日程也可由外部存档写入。没有 Paramix 支持的“单独安装 care”入口。
- care hook 程序/选项 magic：stub 内记录 `CARE`(0x45524143)、`CR2`(0x32524143)，patch bit `CARE_AUTOPILOT_PATCH=1`（`paradise_care.h:24-27`；`src/feld.js:35`）。
- 模拟器中的 AUTO CARE 是另一套（TamaEmu/T7Emu/T18Emu/V1Emu/V3Emu 各自的代码/选项），本文只分析 Paradise；不要在 PWA 中把它与“原版 Paradise 存档”混用。
- 风险：
  - 这是对游戏代码的侵入式修改；依赖精确固件签名。
  - CHANGELOG 1.7.8 `CHANGELOG.md:17` 特别修复“AUTO CARE 开启导致 Tama 不再成长”。这证明存在过回归。
  - 未发现 Paramix 备份自动回滚；移除菜单会还原补丁（`feldStrip`/`careStrip`），但需要用户保留原 ROM/从设备读取。
  - 若 PWA 只做存档，能提供“一次性达到满 state”，不能承诺持续自动照顾。

### 4.6 星球等级、生态区域 / 星球切换

**等级**
- 字段 `level`：gen1/jade `0x7C`，gen3/Neon `0x88`；低 nibble 是 0..10，高 nibble 是“已庆祝”标志（`src/saves.js:157-159`；`src/feld.js:160,167,175,183`）。
- 菜单 `level_edit()`：滚轮 0..10；上调保留高 nibble，下调高低都设为新值（`main.c:1859-1880`）。Web 编辑器同样遵循该规则（`src/saves.js:177`）。
- 升级/降级都写回设置页主/备（或 Neon 最新环页），CRC 重算；**无 RAM 直接写入**。
- 这段代码只证明等级字段和菜单/Web 的写入规则；它与游戏具体星球 UI 的对应关系未在本分析中确认。

**原版三区域**
- 每个版本原生 3 个 field：gen1 Land/Water/Sky；jade Land/Water/Forest；gen3 Tropical/Glacier/Forest（`README.md:607-611`、`src/feld.js:155-176`）。
- `fieldByte` 位置见 §3.3。游戏自己也可在满足条件时切换（README 官方字段菜单从 level 4 起；`README.md:619`）。Paramix 菜单 `FIELD` 行的切换是额外能力：它将当前 save 包进槽、装载目标 save/工厂页，改 ID 页和 field byte，带 PEND 恢复（`main.c:804-835,2517`）。
- 菜单 `field_switch` 的 `nslots` 取 field 数量；stock gen3 是 3，Jade 是 3（加 Sky 则 4），六区域是 6。

**六区域**
- Tropical/Glacier 原版固件自带六区域角色素材，但缺 Land/Water/Sky 的图片/地图/部分表；要通过 `src/six.js` 从用户的 Land/Water/Sky ROM（ID 1/2/3）导入图片/脚本并打多处固件跳转（`README.md:612-624`、`src/six.js:1-21,1454-1601`）。
- `sixNeedsSource()` 对 gen3 **总是 true**（`src/six.js:981-984`）；`sixSource()` 要求 donor 是 16 MiB、ID 1..3、签名匹配（`975-980`）；`sixApply()` 无 donor 会抛错（`1497`）。因此 stock Tropical/Glacier 本身不能直接获得六区域，需要“从 Land/Water/Sky ROM 合并出的六区域 ROM”。
- 六区域开关写入 helper option word `SIX_OFF+32`（`0x10F030`）并安装 helper；环境图片写 `0xF00000` 后（`src/six.js:45-49`）；field byte 为 `0xF04` 的 set 字节（`0x10F000` 区的 helper 读取）。菜单 profile 中六区域 field 表：gen3 前 3 个为 Tropical/Glacier/Forest(set=0)，后 3 个 Land/Water/Sky(set=1)（`src/feld.js:186-194,1051`）。
- 六区域时 `slotOff`/`slotOff2` 分两段，因为 0x10F000 是 helper 页（§2.3）。
- 限制：六区域不能和 DOOM、主/额外 emulator program、start device 同时安装（`src/app.js:2892,2901-2903`）；受可用 Flash 限制。
- 勾选对应选项时，游戏自己的 `Fields` 菜单可在六区域 ROM 中列出所有六区域（从 level 4 起），`Planet to match field` 让 UI 星球跟随 field；这些也是 ROM helper 行为（`README.md:619-624`）。Paramix 自己的 `FIELD` 切换不依赖游戏等级上限。可选选项还包含 DNA per field、food per field（详见 `src/six.js`），不是存档字段编辑。
- 角色素材是否已经包含六区域：README 说 Tropical/Glacier 自带六个区域角色；角色之外的图像/跳转需 donor。

**Neon**
- 没有 Paramix field 切换：Neon 的唯一 ID/profile 为 ring，`fields` 在安装时被禁用（`src/feld.js:1021`：`fields = opts.fields && !launch && !P.ring`）；因此 `nslots=0`，没有 field/保存槽行。
- 三个行星 Cosmic / New Tama / Tama 由游戏自己轮换（`src/feld.js:177-183`；UI 文案 `src/app.js:232` “the game switches its planets itself”）。
- 菜单 `TRAVEL`：安装 `NEON_TRAVEL` helper 后，年轻/成年 Tama 可在已解锁行星间移动；开关字段 `+0xFC4 = 0xB6`（`src/feld.js:741-775`、`main.c:52-54,2164-2165,2239`）。`F_NEON_TRAVEL` header flag。
- `PROGRESS → PLANETS` 的开放位在 `+0x89` 低 3 bit（见 §4.7）。
- 原版 Neon 不支持“六大生态区域”；它本来就只有三个行星。

### 4.7 图鉴（Tama File） / 任务 / 养成记录 / PROGRESS

**Tama File 位**
- 这些是设置页里按位存储的 open/seen 表，不是独立页面。`lookBlob()` 根据 ROM 角色名册算出每个 field 的位索引；`prog_apply()` 只改 `g_set`（`src/feld.js:876-915`；`main.c:2103-2123`）。
- 家族布局（bit index）：
  - gen1：`open = 0x88*8 + (characterId % 1000)`，`seen = open + 128`（`src/feld.js:889-890`）。
  - jade/gen3：`open = ((gen3?0x94:0x88) + 4*field)*8 + i`，`seen = open+128`；i 为该 field 22 个 stage 3..5 角色按 ID 排序的位置（`886-892`）。即 gen3 base open bytes `0x94/0x98/0x9C`，seen `0xA4/0xA8/0xAC`（jade 是 `0x88/0x8C/0x90`，seen `0x98/0x9C/0xA0`）。
  - 六区域额外 Land/Water/Sky：open 位在设置字节 `0xF80/0xF84/0xF88`，seen 在 `0xF8C/0xF90/0xF94`（4 字节各 22 bit；`893-900`；README `620-624`）。
  - Jade+Sky：open `0xF80`、seen `0xF8C`（`901-907`）。
  - Neon：使用专用 rosters，open/seen 同 gen3 的 `0x94+4f` / `0xA4+4f`（`878-883`；各 3 个行星 roster）。
- PROGRESS TAMA FILES：`LOCK ALL`/`OPEN ALL`。解除只清 open 和 seen；解开只设 open（清空模式见 `prog_apply`，`main.c:2103-2121`；测试 `test/feld_look_test.c:49-61`）。
- 这些位本身是纯 save；没有额外校验/保护（除设置页 CRC）。但：
  - `PROGRESS` UI 只有在存在 LOOK block 元数据时才有对应行/计数（`main.c:2161-2164,2124-2151`）；
  - 六区域和 Jade+Sky 的额外 `Tama File` **页面显示**需要 `sixBookApply` 装入的 book helper 在 stub 页（`src/six.js:1849-1888`、`src/feld.js:1170`）。数据位本身只是 save。
- Tama File 每 field 的可见条目数与具体 ROM 资产中的 22 个角色有关；如果 ROM 名册不匹配，`lookBlob` 不生成这些 pairs。

**任务**
- 任务数据全部在设置页：数值计数器（u16/u32）或位图 + 3 个 flag 位图，由 `prog_apply` 直接改。
- 默认 `MISSIONS`（`src/feld.js:720-722`）：
  - gen1/jade 基址：`0xB8..0xE7` 区域；gen3 整体 `+12`（`sh=12`，即 `0xC4..0xF3`）；任务数组 `[[offset,width,target], ...]`。width 为负表示位图（目标为 bit 数），否则表示计数器字节数。
  - 目标值：`500,500,100,100,100,1000,10,7,50,50,100,50,100,99999,50,50,18,12,16,16,16,16`（对应条目见源码）。
  - 三个 flag 位组：gen1/jade 在字节 `0xEC/0xF0/0xF4` 的同 bit，gen3 在 `0xF8/0xFC/0x100`（`src/feld.js:913-914`；`main.c:2120`）。
  - Neon：`MISSIONS_NEON` 用另一组偏移（`0xC4` 起，具体数组 `src/feld.js:723-724`）。
- “ALL DONE”把各计数器提升到 target（不超过 target 的按 target），位图任务设置目标个 bit，并设置 3 个 flag 位；“ALL FROM START”清零计数/位图并清 flag。部分位图的高位“空闲 bit”刻意不动（测试 `test/feld_look_test.c:55-61`）。
- 没有任务额外 CRC 或保护；只有设置页 CRC。无运行时 hook。UI/PROGRESS 依赖 LOOK block 元数据。
- Neon 行星开放：`+0x89` 低 3 bit；PROGRESS 的 “PLANETS OPEN ALL” 直接 OR `fl(g_look+38)`（`0x07`），随后走 `set_write`，Neon 会写到下一环页；见 `main.c:2110,2122`、`src/feld.js:922`。这是纯存档位。`src/feld.js:56`/`main.c` 的 `NEON_TRAVEL` 只让旅行可用，不开放未知行星。

**养成记录**
- 仓库没有独立的“adult/growth history record”结构或编辑 UI。与养成记录相关的可见内容只有当前宠物 age/stage/Tama File 位、任务、care 状态，以及菜单的等级/槽位。若需求中的“养成记录”指 age/stage，则可改；若指更完整的成长时间线/历史日志，本仓库没有实现，硬改未知页面风险高。

### 4.8 多存档管理

**设备内槽位**
- 只有装有菜单且 `fields` 启用、`nslots>=2` 时才启用 save 模式：`saves_mode()`（`main.c:807`）；默认项目 `saves` 为 true（`src/app.js:466-467`）；活跃存档号在设置页 `+0xF06`（u8，值+1；`main.c:64,809-814,2553-2562`）。
- 槽数量 = 可见 field 数量（`nslots = P.ids.length`，`src/feld.js:1051`）：stock gen1 3，Jade 3（加 Sky 后 4），gen3 3（六区域 6）。Neon 0，无槽。
- 槽头页（4 KiB）结构（`src/feld.js:332-390`、`main.c:147-159`）：
  - `+0x00` magic `FSLT` (`0x544C5346`)
  - `+0x04` field 索引+1
  - `+0x08` 页数（≤500）
  - `+0x0C` 压缩数据总字节数
  - `+0x10` 压缩数据字节和（u32）
  - `+0x14` “POOL” magic；`+0x18` pool 页数；`+0x1C` “PEND” 恢复标记
  - `+0x20` 每页 `(u16 page, u16 compressedLen)` 表
  - `+0x7F0` 起 pool 页列表（`DPG_OFF=2032`）
  - 旧格式无 pool 时数据紧跟头页；有 pool 时数据在共享池中。
- 槽位页由菜单/存档编辑器只写变化页；槽头最后发布；`res[2]=PEND` 用于恢复被中断的 field 切换；池页可跨槽共享以利用整个空闲区（`src/feld.js:332-390`、`main.c:471-530,815-834`）。`slotPlace` 会按目标槽优先挑 pool 页，支持已存数据迁移（`src/feld.js:372-389`）。
- 菜单 SAVES：
  - 复制/新建、加载/继续、清空（不能清 active）、发送给另一台设备、从另一台接收（`main.c:2324-2473`、`README.md:71-98`）。
  - 清空只抹槽头页，不抹数据页；数据页自动回到共享池（`feld/src/feld/save_tools.h:52-57`）。这保留其他槽。
  - 拷贝前精确预检容量；不改源槽；先写数据，最后发布头页；失败时源保留/目标失效（`save_tools.h:58-101`）。
  - 设备间传送协议有 PMS1、CRC32、ACK/重传等（`README.md:91-98`）。
  - “SEND TO TAMA”仅允许空/非活动槽接收；加载/复制会处理字段与时钟来源（`sync` 可重基时钟，`src/feld.js:440-467`）。
- 没有自动云备份/版本历史；内部分槽只活在已安装菜单的 Flash 区；不是游戏本身的多存档功能。
- 槽位的 flash 地址动态，需读菜单配置（§2.3）。Web Save 标签的 Slot 下拉可以：
  - 导出当前 live 或指定槽的数据；
  - 把 `.tamasave` 写入特定槽（头页最后写，要求槽字段匹配，检查 ROM 与设备菜单一致）；
  - 清空槽头（仅设备在线时，`src/app.js:3605-3636,4009-4031`）。
  - 浏览器侧没有“在 ROM 里新建/直接复制槽”的按钮；这只是设备/文件操作，或通过烧录后的菜单实现。

### 4.9 保留原进度与安全边界

**肯定存在的保留逻辑**
- `Keep saves`（`src/flash.js:859-937,1149-1162`）：
  - 目标设备与 ROM 必须同一版/同家族；否则拒绝（`892-896`、`flash.js:96-106`）。
  - 保存区从 ID 页后的扇区保留设备版本；跨家族但同固件时会从 ID 页本身开始，以保留设备当前 field。范围通常一直到 Flash 末尾；六区域、启动设备、Neon 则只到 `0xF00000`，因为其上方可能被程序/图片占用（`src/flash.js:907-909`）。
  - 菜单槽位若布局相同保留；布局不同则读设备槽、迁移并重排到新 ROM 槽位（`912-936`）。
  - TamaEmu/T7Emu/V1Emu/T18Emu/DOOM 保存等按各自条件保留（`948-1147`）；不要 `Keep saves` 时全靠 ROM 内容。
  - 逐 4 KiB 扇区写，写后校验（`src/flash.js:1-26` 与 `src/app.js:3994-4005`）。
- 浏览器 `.tamasave` 备份会导出保存区所有页；从设备读时附带时钟；可回写。保存子槽时头页最后写，防坏槽。
- 菜单的 field 切换头页 / PEND / 恢复路径设计，用于掉电/中断恢复（`save_tools.h`、`main.c:815-834`、`main.c:2573-2584`）。但这不是通用备份，只针对切换中的槽位。
- 写入新 ROM 时，如果加载 ROM 中改了 `.tamasave` 内容而勾了 `Keep saves`，设备上的旧保存会覆盖 ROM 里的改变。Paramix 在 ROM 内保存后明确提示：必须写设备时不要勾 Keep saves（`src/app.js:232`, `src/app.js:3816-3817`）。
- 菜单编辑若选 “YOU CAN KEEP EDITING”，改动在 flash，但游戏进程尚未重启读取；最终退出菜单会调用固件重启例程（`hw_back_to_paradise` → reboot 0x100FF568），因此需要重启才生效（`main.c:580-586,604-625`、`feld/src/feld/hw.c:307-312`）。Web 写 `.tamasave` 到设备后也提示“可重启设备”（`src/app.js:4005`）。**没有实现把修改直接写进游戏 RAM。**

**验证/白名单/备份的缺口和坑**
- 没有自动备份、没有可逆事务（除槽 PEND/头页），没有加密签名；CRC 只查设置页。建议 PWA 强制先导出原始 `.tamasave`，只对变化页写入，写后读回验证。
- **家族启发式 bug**（源码级）：`paraCheck` 用 `+0x0C` 的低 16 位判断 gen3/Neon，和时钟字段冲突（§2.1）。用合成保存（days=725，即 2026-12 附近）调用 `paraCheck` 会得到 `saveFamily`。真实设备验证前不要直接沿用。
- `.tamasave` 家族检查使用尾部 edition 且仍走该启发式；旧版 TamaParadise 导出可能没有尾部。PWA 最好根据“保存区起始页/ID 页/家族特征”判断，或要求元数据，不要依赖单个日期值。
- **Web 改角色时未处理 LOOK 的 picture record 缓存**；虽然 body ID 与宠物文件会变，颜色/EYES 需菜单 LOOK 的记录标记与重建补丁才会被按设计处理。Web 改角色会把 +6 眼 ID 重置；混用会丢眼睛设置。
- Web/菜单 FULL CARE 只清三个字节，不完整清疾病事件/定时器/poop；AUTO CARE 才用较完整的 `care_heal`/`care_manage_poop`（并且还按固件版本）。PWA 若做“一键健康”，应决定是只清状态还是要复刻完整清理。
- 自动照顾/LOOK/商店菜谱/六区域都是固件补丁，依赖精确模式匹配；固件版本/语言/版型不同就可能不安装。自动照顾还曾导致成长停止（1.7.8 修复）。
- Fork guard：ROM 若含其他 Paramix fork 的 Neon import/菜单标志，`Keep saves` 会拒绝，避免商店名称丢失（`src/feld.js:304-316`、`src/flash.js:905`）。不要忽略这类保护。

---

## 5. 针对“未安装 Paramix 菜单补丁的原版 Tropical/Glacier ROM”的逐项确认

设“原版/stock” = 没有 Paramix menu、没有 LOOK block、没有 care hook、没有 ParaLab points patch 的 Tropical/Glacier。以下把“纯 save 能做的”与“必须 ROM 补丁的”分开。

| 问题 | 结论 | 原版能否不装菜单就实现 | 关键依据 |
|---|---|---|---|
| a) LOOK body/eyes/color/age | 只有存档中的 body/eyes/color/age 字段是原生存档数据；Paramix 的 LOOK 还依赖 ROM rebuild 补丁和菜单 | **否**（按 Paramix 现有安装方式）。`lookBlob`/rebuild 只在 TAMA 菜单启用时安装；没有 LOOK-only 路径 | `src/feld.js:1027,1040-1046,1169`；`test/look_rom_test.js:23-24` |
| a) genes | 没有该功能 | 否 | 无字段/函数；仅六区域 DNA 映射 |
| a) mouth | 当前宠物没有独立 mouth 存档字段；图像层来自 body | 否（当前宠物）；Web 只能改未来孵化/成长的 ROM 图像 | `main.c:2044-2050`、`README.md:136-140` |
| b) AUTO CARE | 没有 hook 时仅能静态修改 care 字节；自动机制不可用 | **否**；`paradise-care.bin` 要放 stub 页并改写原厂 care tick，安装条件含 TAMA 菜单 | `src/feld.js:51-63,1171-1174`；`test/care_test.js:17-19` |
| c) 无限金币 / points lock | **Paramix 没有 points lock**，只有静态 99999；没有可复制的 flag magic | 原版不能。若借鉴 ParaLab：需 helper + 改游戏代码 + stub（由 ParaLab 菜单安装），不是纯存档 | Paramix：`main.c:1730-1749`；ParaLab 见 §5.7 |
| d) PROGRESS Tama File / missions / planets | 位/counter 是纯设置页字段，写入本身无需运行 hook；PROGRESS UI 依赖 LOOK block 元数据；六区域额外 Tama File 页面还需 book helper | **部分可以**：标准三区域的 Tama File 位、任务、Neon planet byte 可直接改 save；原版 Tropical/Glacier 没有 PROGRESS UI，六区域额外图鉴页不显示 | `main.c:2113-2123`；`src/feld.js:876-928`；`src/six.js:1849-1888` |
| e) 商店解锁 | 不在任何 save 字段 | **否**。Paramix 只在六区域 ROM 里改 12 个菜谱的 ROM 售卖标记/等级，价格不改；无买旗标/全商店编辑 | `src/six.js:245-287` |
| f) 六生态区域切换 | 原版只有 Tropical/Glacier/Forest 3 区域；六区域需要 Land/Water/Sky donor 合并 + 多处固件补丁 | **否**；必须是合并/打过六区域补丁的 ROM | `README.md:612-624`；`src/six.js:965-984,1497` |

### 5.1 LOOK 的独立安装可行性（技术层面）

- Paramix 的公开安装入口 `feldApply0` 计算：
  - `const ... tama = !!opts.tama && v6 && !launch;`
  - `let look = LOOK_ED && tama && opts.look !== false ? lookBlob(...) : null;`
  - 只有 `tama` 才产生 look block 与 rebuild patch；`test/look_rom_test.js:23-24` 明确断言 `tama:false` 时“无 look block，无 rebuild patch”。
- `lookBlob()` 本身**已从模块导出**（`src/feld.js:1303`），但只返回 blob/patch 元数据，不写入 Flash、不生成“当前宠物设置字段”的写入路径；并且需要 ROM 的目录/图片表/角色表，计算出的“looks”是为菜单 UI 服务的。
- rebuild patch 在运行时不调用菜单：它是代码 cave，检查 picture record 的 `+0x10C` 是否 `0xFF000000`，是则跳过默认重建（保留 eyes/color），否则走原厂恢复。cave 以绝对地址计算，在 look block 的 +232；所以**理论上有独立适用性的原语**。但：
  - 没有 Paramix 支持的“只装 LOOK”选项；
  - 仍需要一个写入者来设置宠物字段并让 record 失效（现有只有菜单 LOOK）；
  - 安装/回滚要自己管理 `lookSite` 匹配、flash 布局、6 字节替换、cave 地址；
  - 只装 rebuild patch 而不装菜单，游戏根本不产生 LOOK 入口；静态改存档字段也不会自动设置“record 失效”。
- 因此给 PWA 的结论：**不要把 LOOK 视为“纯存档功能”或 Paramix 已支持的原版独立补丁**。如果一定要做，应作为自己维护的 ROM 补丁，并补齐 record 标志和原厂重建行为的真机验证。
- 颜色仅 16 套色板，不是任意 RGB；没有 gene。
- 现有的 body 角色编辑（Web Save 标签）不依赖 LOOK block，只依赖角色文件页修改；它只能改角色/阶段，且会重设 EYES ID 为 body。

### 5.2 AUTO CARE 的独立安装可行性

- 安装器把 `paradise-care.bin` 放入 stub 页（代码需为 16 字节对齐空位），并改写原厂 care tick 的入口 4 字节；同时填充 `tick`/`settings`/`layout` 指针。`careInstall()` 是内部函数，只通过 `feldApply0` 以 `tama` 选项调用；care bin 来自构建内嵌的 `feld/paradise-care.bin`（`src/feld.js:1271,1295-1298` 的 embedded 结构，`build.js` 在构建时嵌入）。
- 设置 mark 在存档（`0xFC8/0xFC9`）；如果 hook 已被某工具写好，单靠 save 写 marker 可以让机制跑起来。但 Paramix 不提供无菜单的安装/开关/卸载路径；stock Tropical/Glacier 没有 hook。安装器失败是静默的（只返回 false）。
- 运行时 hook 自身不调用菜单；它只用游戏传入的 save 指针和设置页地址；日程使用游戏时间、RTC。因此“运行时需不需要菜单常驻？”答案是不需要；但“能不能不安装菜单就得到它？”当前 Paramix 的答案是**不能**。需要改固件/写 stub，不属于 pure save。

### 5.3 道具/金币的纯存档边界

- 如果 PWA 自己实现，物品表、数量、金币的字段在设置页 → 静态写入并重算 CRC 即可在无菜单 stock ROM 上被游戏读取（读取时间重启后）。目录/来源仍需从用户 ROM 生成。
- 但“最大值无限”没有；count 是 4 bit（0..15），金币 UI 5 位（0..99999）。超出无官方语义。
- 商店销售记录不在设置页；不要再找 save 里的 shop flags。

### 5.4 PROGRESS 的纯存档说明

- **数据是纯 save 字段**：Tama File open/seen、任务计数/位图/flag、Neon planet byte 都在设置页；`prog_apply` 只修改 `g_set` 并 `set_write`，无额外运行时调用。
- **写入必须清理 CRC**，并正确处理多字节计数宽度。 
- **映射不是固定字段表**：偏移、每 field 角色顺序、任务目标由 ROM 的游戏数据生成到 LOOK block（`lookBlob`）；PWA 需要实现同样的角色表/名册读取，或从已安装菜单的 LOOK block 读取元数据。不能只硬编码所有版本的一套 Tama File 位。
- **没有校验之外的额外保护**；设置页 CRC 是唯一一致性检查。
- **六区域 / Neon 外围**：额外 Land/Water/Sky 图鉴的“页面显示”依赖 `sixBookApply` 在 stub 的 helper；Jade Sky 同理。Neon 没有 6 field；planets 开放位是 `+0x89`。
- “PROGRESS” 菜单本身随菜单安装，并要求 `tama`；没有菜单时原版不显示 PROGRESS，但游戏仍会读取它自己的存档位。

### 5.5 商店在 save 中是否存在

没有。全仓库搜索只发现六区域 ROM 的 `SHOP_MEALS` 菜谱修复：
- 物品记录不是存在 save 中的，是 ROM 资产归档里 46 字节的记录。
- 售卖标志 `+44` 值 2、解锁等级 `+32` 值 3；价格字段未改。
- `ARC2` checksum 需要重算，否则文件损坏。
- 不存在“购买过”的 save 位、商品价格表编辑、全商品解锁函数，也没有在菜单中显示商店的界面。
- 物品可以直接注入 bag，这与编辑商店库存/买旗标是两件事。

### 5.6 六区域：必须是合并 ROM

- stock Tropical/Glacier：Tropical、Glacier、Forest 三个 field；其固件没有 Land/Water/Sky 的 field 图片/地图表；`sixCan` 通过原厂签名判断；`sixApply` 要求 `land` donor，`sixSource` 要求 donor 为 Land/Water/Sky 之一；无 donor 抛错。`sixNeedsSource(gen3)` 永远为 true。
- 菜单 option `All 6 fields` 在 Studio 中勾选时会自动打开菜单并弹出 donor 文件选择（`src/app.js:2687-2705`）；这是 ROM 级工作，不是保存页选项。
- stock Neon 和 Jade 的限制不同：Jade 已有 Sky 图片，可以不用 donor 添加 Sky（`src/six.js:981-984` 注释）；Tropical/Glacier 必须 donor。
- 六区域（及 Jade 4 区域）与 DOOM/更多 emulator 程序不兼容（`src/app.js:2892,2901-2903`），并需要 helper 页、图片、槽位空间。
- 六区域时与 field 相关的额外补丁（角色与场景、游戏 Field 菜单、商店、Tama File、DNA、食物等）由 `six.js` 执行；不能仅改 `fieldByte`/`0xF04` 或存档里的某个值来凭空得到六区域。

### 5.7 勘误：`pointsLockPatch` 不在 Paramix；ParaLab 的实现

这是本报告额外核对的重点，因为提问中使用了 `pointsLockPatch` 名称。

- Paramix Studio 1.7.8（main 8f7c6a6）全仓没有 `pointsLockPatch`、没有 points lock header flag、没有“POINTS NEVER DROP”文本、没有运行时金币保护 helper。只有静态 Tamapoints 编辑。
- 名称出现在另一个项目 **ParaLab**（x43x61x69/ParaLab，GPL-3.0-or-later）：
  - `src/feld.js:38` `F_POINTS_LOCK = 0x100000`
  - `src/feld.js:280-319` `POINTS_LOCK_HELPER = 0xEB0`、`POINTS_LOCK_SAVE = 0xFD2`、`POINTS_LOCK_PROFILES`（gen1/jade/gen3/neon）与 `pointsLockPatch(rom, stub, profile, restore=false, probe=false)`；把 helper 写进 **stub 页 +0xEB0**，并改游戏点数加/减函数。
  - 开关标记 = 保存设置页 `+0xFD2 = 0xBA`（`POINTS_LOCK_ON=0xBA`，`device/menu/src/feld/main.c:81-83,2074-2080`）；运行 helper 检查 `0xBA` 后阻断降余额，不减加。
  - 安装由 ParaLab 的 `feldApply` 在 `pointsLock`/`canPatchGameplay` 条件执行，且要求 `POINTS` 菜单（非 Neon 要求 bag；Neon 要求其编辑器）——`src/feld.js:1601,1865-1869`。它不是 stock Tropical/Glacier 上可用的存档开关。
  - ParaLab 的菜单 `POINTS` 有 `POINTS NEVER DROP` 切换（`device/menu/src/feld/main.c:2117-2135`）；`pointsLockState()` 用于 My Lab 版本；实现依赖已有 ParaLab menu。
- **能否不装菜单单独安装？**
  - 按 ParaLab 官方安装器：**不能**；没有 standalone UI/API 给普通用户只装 points lock。headless 逻辑可在自行改固件后使用，但 helper 仍需 stub、游戏代码 patch、开关字节；不是 pure save。
  - 运行时与 Paramix 的 auto care 类似：一旦 ROM 已含 helper，菜单不需要一直打开；`+0xFD2=0xBA` 可通过存档编辑器置位。但在 stock ROM 上单独写这个字节没有任何效果。
- 如果我们的 PWA 需要 points lock，应该把它当**自维护 ROM helper + 补丁**，不能从 Paramix 现成移植；ParaLab 同样 GPL-3.0-or-later，引用代码需遵守许可并保留署名。若只做 save PWA，正确范围是静态 Tamapoints，不是“只增不减”。

---

## 6. 版本支持矩阵

图例：✅ = 代码支持；⚠ = 有条件；❌ = 不支持/不适用。

| 功能 | gen1 (Land/Water/Sky) | jade | gen3 (Tropical/Glacier + ID4) | Neon |
|---|---|---|---|---|
| Web `.tamasave` 编辑/导出/写设备 | ✅ | ✅ | ✅ | ✅（1.7.6+，`NEON_PET`；5页环） |
| 静态金币/最大 99999 | ✅ | ✅ | ✅ | ✅ |
| 运行时 points lock / 无限金币 | ❌ | ❌ | ❌ | ❌（Paramix 无；ParaLab 有） |
| 道具目录/数量/Add all | ✅ | ✅ | ✅ | ✅ |
| 商店通用编辑 | ❌ | ❌ | ❌（仅六区域菜谱 ROM 修复） | ❌ |
| 角色/阶段 Web 编辑 | ✅ | ✅ | ✅ | ✅ |
| LOOK body/eyes/color/age | ⚠ 需要菜单/LOOK block + rebuild patch，且固件签名匹配；数据量/空间 | ⚠ 同左（Jade 更多元素） | ⚠ 同左 | ⚠ 同左（ring） |
| 基因 / 当前宠物 mouth / 任意 RGB | ❌ | ❌ | ❌ | ❌ |
| 静态 care 6/20/healthy | ✅ | ✅ | ✅ | ✅ |
| FULL CARE | ⚠ 同静态，只清 3 字节 | ⚠ | ⚠ | ⚠ |
| AUTO CARE + 日程 | ⚠ 需 care hook（TAMA 菜单、stub、签名匹配） | ⚠ | ⚠ | ⚠ |
| 等级 0..10 | ✅ | ✅ | ✅ | ✅ |
| 原生 field switch | ✅ 3 fields | ✅ 3，可 4（Sky） | ✅ 3，可 6（需 donor） | 无；3 行星由游戏处理 |
| 六区域 | ❌ | ❌（只有 4 区选项） | ✅ 需 Land/Water/Sky donor + 补丁 | ❌ |
| Tama File / missions（数据） | ✅ | ✅ | ✅ | ✅ |
| 额外 Tama File 页面（六/ Jade Sky） | — | ⚠ 需 book helper | ⚠ 需 book helper | — |
| Neon 行星开放 | — | — | — | ✅ 位 `+0x89` |
| Planet Travel | — | — | — | ⚠ 需 NEON_TRAVEL helper |
| 设备内多存档槽 | ✅ 3（需菜单） | ✅ 4（加 Sky 时） | ✅ 6（六区域） | ❌ 无 field/槽 |
| Save tab 槽位导出/写/清 | ✅ | ✅ | ✅ | ❌ 无槽；仅整份保存 |
| Keep saves | ✅ 同家族 | ✅ 同家族 | ✅ 同家族（ID 4 小心） | ✅ 5页环，`Keep saves` 需考虑 ring |

补充：
- “Tropical/Glacier、Neon 是否支持”答案：**支持**。Tropical/Glacier 是 gen3；Neon 作为 edition 8 有独立 ID 页、设置页环和 `.tamasave` 编辑，但 Paramix 菜单在 Neon 上没有 field/多存档槽；它支持道具、金币、TAMA（TRAVEL/TOYS/PROGRESS 部分）、自动照顾（若 hook 安装）。
- `NEON_PET` 在 1.7.8 为 `true`（`src/app.js:1848`），因此旧版字符串 `neonSave` 实际不生效；旧提示仍留在翻译表。
- LOOK 仅在 `tama` 菜单选中时存在；空间不足时 `feldApply` 会先尝试不带 LOOK 的菜单，或退回旧菜单（`src/feld.js:1280-1290`）；因此版本/ROM 可用性会随 Flash 剩余空间变化。
- 1.7.7 的“All 6 fields”功能要求库存固件，且不能和 DOOM/更多 emulator/start device 同用（`src/app.js:2892,2901-2903`）。

---

## 7. 测试证据、验证级别与局限

### 7.1 仓库自带测试

- CI 的无 ROM 自测集：`node test/unit_test.js`、`test/feld_bulk_test.js`、`test/feld_menu_test.js`、`test/feld_slot_clock_test.js`、`test/src_check_test.js`（`.github/workflows/paramix-studio.yml:66-73`）。CI 只跑这些，不含真实 ROM 的 LOOK/care/Neon 等测试。
- 真实 ROM 测试文件在仓库中但需要用户 ROM：`test/saves_test.js`、`test/look_rom_test.js`、`test/neon_test.js`、`test/care_test.js`、`test/gen3_id4_test.js` 等；本分析未运行它们。仓库里的断言能作为作者已经验证的声明，但不能代替独立真机验证。
- 合成测试：
  - `test/feld_bulk_test.c` 断言批量物品容量、CRC、固定项、取消、镜像页等。
  - `test/feld_look_test.c` 断言 LOOK 写入 body/eyes/color/age/record mark 与 PROGRESS（Tama File/missions/planets）的位偏移（`:39-61`）。其合成 fixture 的 Tama File pairs 是人工构造的两位，不能证明整个 ROM 名册映射对每版都正确。
  - `test/feld_carewin_test.c` 验证日程/周位图；`test/care_cold_test.c` 遍历四个care layout，验证 care healing/death 行为。 
  - `test/feld_menu_test.js` 只验证 UI/CRC/复制/清空/两台模拟设备间传送；不是物理设备验证。
- 本次实际运行（仅源码/合成，无 ROM/设备）：
  - `node test/saves_t7_test.js` — PASS。
  - `node test/feld_bulk_test.js` — PASS。
  - `node test/feld_look_test.js` — PASS。
  - `node test/feld_menu_test.js` — PASS。
  - `node test/feld_slot_clock_test.js` — PASS。
  - `cc test/care_cold_test.c && run` — 4 个 layout 全部 PASS。
  - `cc -DFELD_MENU7 -DFELD_CARE -DCARE_WIN test/feld_carewin_test.c && run` — PASS。
  - 自定义合成检查：gen1/gen3/Neon 的 pet/level/character/Tama file/CRC、Neon 环页更新、CRC-16/ARC 向量 `0xBB3D` — 全部 PASS。
  - `node test/unit_test.js`：由于按约束排除了 `doom/mcuwad.wasm`，在完成多项断言后于读取 wasm 处中断；**不是代码失败**，但该测试无法在本环境完整跑完。
  - `test/saves_test.js` / `test/neon_test.js` / `test/look_rom_test.js` / `test/care_test.js` 未运行（需用户 ROM）。
- 以上 pass 的结果是本地合成/源码级验证，不证明真机安全。

### 7.2 本报告特别指出的未决风险

1. **家族启发式**：`paraCheck` 的 `0x016D` 判定与时钟字段矛盾（§2.1）。本次合成调用 `paraCheck` 于 days=725 的 gen3 设置页，返回 `saveFamily`。这会直接影响把 `.tamasave` 写回设备的校验；建议 PWA 用保存起始页/版本元数据判断。
2. **LOOK patch 依赖菜单**：官方安装路径不提供 LOOK-only；自写补丁需额外处理 record 失效和原厂重建。 
3. **AUTO CARE 依赖菜单安装路径且仍可能回归**：1.7.8 changelog 刚修复成长停滞。
4. **Web/菜单 FULL CARE 不完整清理**：可能留下生病/死亡事件导致状态回弹；自动照顾路径有更完整逻辑。
5. **商店不在 save**：不要向用户宣称“解锁商店”存档功能。
6. **points lock 不在 Paramix**：不要依据 Paramix 设计；ParaLab 的机制是另一套代码，且仍依赖 stub/ROM 补丁。
7. **文档/二进制差异**：仓库部分功能通过预编译固件（`feld/*.bin` 等）运行，而本次源码分析排除这些二进制；CI 用文本/大小断言防止版本落后，但真机结果仍以内置二进制为准。

---

## 8. 对 Web PWA 的建议

### 8.1 可作为纯 `.tamasave`/ROM 存档编辑实现
- 静态金币（≤99999）、物品（目录+0..15）、宠物角色/阶段（含宠物文件页）、care 6/20/0、等级 0..10、地区 field byte（仅已存在字段）、标准 Tama File/mission 位（需自己生成偏移）。
- 必须：
  - 写设置页后重算 CRC；标准家族写两页，Neon 写最新环页（若要安全，整环都要理解）。
  - 角色变更同步角色文件页和阶段；否则画面/名字不一致。
  - 写后读回；保留原始整档。 
  - 不要依赖 `0x016D` 家族猜测。
  - 使用 u16/u32 LE，与 JS `DataView` 明确一致。
  - 保存区边界、`.tamasave` 尾、空页处理与 Paramix 对齐（如要互操作）。

### 8.2 需要 ROM 补丁/固件，不应伪装成存档功能
- LOOK（除了基础 body 角色修改）：颜色/eyes/age 的稳定恢复需要 rebuild 补丁/record invalidation；look block/元数据不是普通 save。
- AUTO CARE/自动恢复：runtime care tick hook；需要固件写入、stub、冻结版本签名。
- 商店菜谱：ROM 补丁；不是 save。
- 六区域：合并 ROM + 多处固件补丁；没有 donor 就没有六区域。
- 内部多存档槽：Paramix 菜单固件；纯存档只能外部多文件备份。
- 无限/点数不减少：需要 points lock 类运行时补丁；Paramix 没有。
- 若 PWA 不支持写固件，应把这些标为“不支持/需要 Paramix 菜单”而不是隐藏依赖。若支持写固件，要校验固件型号/签名、提供恢复备份、禁止未知机型。

### 8.3 安全/许可
- 需要用户主动备份、显示写入页、读回验证、失败时恢复/给出可恢复路径。
- 不要声称“Tama File 全开一定安全”等超出已测试范围。
- GPL：若重用 Paramix/ParaLab 的 GPL 代码，产物需符合 GPL-3.0-or-later；保留作者/贡献署名（mameise、ZW Cai/ParaLab、tamaemu、TamaLIB 等）。不要打包 ROM/固件/游戏素材。 
- 不存储/上传 ROM、存档、设备密钥；保持 off-line/local。 

---

## 9. 关键源码索引（快速核对）

### Paramix（main 8f7c6a6，1.7.8）

- 版本/许可：`VERSION:1`、`CHANGELOG.md:5-17`、`NOTICE.md:3-5`、`LICENSE:1-5`。
- 版本/地址：`src/saves.js:21-32,45-56,159`；`src/feld.js:155-183,238-245`。
- 设置 CRC：`src/saves.js:34-40`；`feld/src/feld/main.c:346-358,1011-1036`。
- `.tamasave`：`src/saves.js:4-10,66-123,129-154`。
- 存读保存/Web save tab：`src/index.html:580-615`；`src/app.js:3605-3636,3762-3823,3982-4032`。
- 宠物/角色/care：`src/saves.js:156-199`；宠物文件头：`177-193`；care 危险点：`194`；等级：`177`。
- 宠物字段：`src/saves.js:157-166`；菜单 LOOK/PROGRESS：`feld/src/feld/main.c:1998-2151`；LOOK 数据：`src/feld.js:703-928`。
- 金币/道具：`feld/src/feld/main.c:1219-1225,1395-1752`；目录：`src/feld.js:531-700`。
- care hook：`feld/src/feld/paradise_care.h:4-106`；`paradise_care_game.c:16-46`；`feld/src/stub/paradise_care.S:1-44`；安装：`src/feld.js:31-69,1171-1174`。
- 商店六区域：`src/six.js:159-160,245-287,320-321`；六区域总体：`src/six.js:965-984,1454-1601`。
- 多存档：`feld/src/feld/main.c:64,807-835,2252-2473`；`src/feld.js:332-390,506-529`；菜单配置：`feld/src/feld/main.c:64-144`。
- Keep saves：`src/flash.js:859-937,1149-1162`。
- 自动照顾/LOOK 安装约束与测试：`src/feld.js:1027,1171-1174`；`test/look_rom_test.js:23-24`；`test/care_test.js:17-19`。
- 测试：`test/feld_bulk_test.c`、`test/feld_look_test.c:39-61`、`test/feld_menu_test.c`、`test/feld_slot_clock_test.js`、`test/care_cold_test.c`、`test/feld_carewin_test.c`；CI：`.github/workflows/paramix-studio.yml:66-73`。

### ParaLab（仅用于 pointsLock 勘误；0.3.37，e1b3a44）

- `src/feld.js:38`（F_POINTS_LOCK）、`:280-319`（pointsLockPatch/helper/marker）、`:1601,1865-1869`（安装条件/要求 points 菜单）。
- `device/menu/src/feld/main.c:81-83,2074-2080,2117-2135`（POINTS NEVER DROP UI、`0xFD2=0xBA`）。
- `src/saves.js:183-191`（较新的 `.tamasave` 家族判定，说明 `+0x0C` 会随钟推进）。
- 许可证：GPL-3.0-or-later（`VERSION`, `LICENSE`, README）。

---

## 10. 最终答复摘要

1. **Paramix Studio 1.7.8 确实实现了**：静态金币/点数（最高 99999）、道具补齐/数量修改、宠物角色和阶段、饱食/幸福/健康静态修改、宠物等级、菜单内的多存档槽、Tama Look（body/eyes/color/age）、图鉴/任务/Neon 行星位的 PROGRESS、自动照顾（ROM 钩子/菜单）、六区域扩展（仅 Tropical/Glacier 加 donor）、Tropical/Glacier 和 Neon 的存档读写。
2. **没有实现**：通用商店解锁/价格/买旗标、无限金币/运行时点数冻结（Paramix 无 points lock）、宠物基因编辑、当前宠物的独立嘴选择、Neon 内部多存档槽、非菜单的 LOOK/AUTO CARE 安装路径。
3. **原版 Tropical/Glacier 上**：LOOK 与 AUTO CARE 按现有工具均需安装带相应选项的 Paramix 菜单/固件补丁；PROGRESS 的位是纯存档但 UI 依赖 LOOK block；商店不存在于存档；六区域必须是合并后的 ROM；points lock 只能从 ParaLab 的另一套实现中得到。
4. **最值得 PWA 团队注意的技术风险**：`paraCheck` 的 gen3/Neon 家族启发式与时钟字段冲突；Web 改角色会重置 LOOK 的 EYES（`+6`）；FULL CARE 不等同于自动照顾的完整清理；Keep saves 会用设备保存覆盖 ROM 内改好的保存。 
5. 许可证为 GPL-3.0-or-later，代码复用须遵守；所有源码与测试位置见上文章节和索引。
