# 修改器：实现范围、分析结论与限制

本文件记录 Paradise Web 本地修改器在分析最新 **Paramix Studio** 与 **ParaLab** 后实现的功能、仍不能安全实现的功能，以及对应的真实存档/ROM 边界。完整技术报告见：

- [Paramix Studio 分析](analysis/Paramix-Studio.md)
- [ParaLab 分析](analysis/ParaLab.md)

分析基线（2026-12）：

- Paramix Studio `main` commit `8f7c6a61a9eedf2d5f9b7ceba197385dd153255f`，VERSION `1.7.8`。
- ParaLab `main` commit `e1b3e447f8885df759acb65d354033b1351e89b8`，VERSION `0.3.37`。
- 两者都是 GPL-3.0-or-later 项目；本项目使用它们的存档模型/字节布局/补丁时按 GPL-3.0 条款署名并保留来源。

## 结论摘要

最新两个项目都不是“纯存档修改器”：

- Paramix Studio 的浏览器 **Save** 页只支持等级、角色/阶段和 care 三项；金币、道具、多存档槽、LOOK、目标进度等主要由其**设备菜单固件**提供。
- Paramix 的 LOOK、AUTO CARE、商店菜谱和六区域需要 ROM 级补丁；商店没有通用的存档买旗标/价格字段；六区域必须合并 Land/Water/Sky 等 ROM。
- ParaLab 的 Save Editor 是完整得多的存档编辑器，包含 Tama File、22 个任务、Character/Cell、外观补丁、Past Tama（Stars）等；但无限 Tamapoints、持续 AUTO CARE 仍是设备菜单 hook，不是 Save 字段。ParaLab 也没有通用商店解锁或存档买旗标。
- ParaLab 的 **外观重建补丁** 是一个可独立安装的 54 字节固件补丁（不依赖设备菜单），本项目已移植。它在当前存档的模拟器 Flash 覆盖层中生效，不会写回原始 ROM 文件。
- Past Tama（星星记录）的年龄/死因在设置页，但图像是 `0xE32000`/`0xEB2000` 的 5 × 16 KiB ghost 记录；本项目暂未提供创建/删除这些 16 KiB 记录的功能。
- 本项目的多存档、自动保存、修改前备份由 PWA 自己实现，不依赖 Paramix/ParaLab 的设备菜单槽位。
- 视觉预览从 **TamaParaGenerator v2** 在线加载真实游戏角色素材（body/eyes/mouth、调色板），不把角色图片存入本仓库或 Service Worker 离线缓存。图片版权属 Bandai；离线时仍可编辑和运行游戏，只是预览图不可用。

## 功能矩阵

| 用户要求 | 本项目状态 | 说明 / 边界 |
| --- | --- | --- |
| 自定义金币、一键最大金币 | **已实现** | 0–99,999，u32 LE；gen1/jade `0xB4`，gen3/Neon `0xC0`；写入前自动重算设置页 CRC。 |
| 无限金币 | **未实现为运行时锁** | Paramix 没有；ParaLab 的 POINTS NEVER DROP 是设备菜单固件 helper（stub 页、RAM 标志、两处 4 字节分支 + 44 字节 helper）。只改 `+0xFD2=0xBA` 无效。本修改器不安装设备菜单，也不偷偷改游戏代码。 |
| 全部道具、数量修改 | **已实现** | 已有道具数量 0–15、全部补满、从用户 ROM 扫描目录后添加全部缺失普通道具；固定道具跳过。 |
| 商店解锁 / 改价 / 买旗标 | **未实现** | 两个项目都没有存档字段；Paramix 只有六区域 ROM 的 12 个菜谱 ROM 物品表修正（for-sale/等级），不是通用商店解锁。ParaLab 的 Lab Item 买价/卖价属于独立 16 KiB ARC 定义，不是游戏存档。本修改器不猜测写入。 |
| 宠物角色 | **已实现** | 角色 ID + 阶段；修改时同步更新宠物自己的 Tama File 记录；外观重建补丁使角色重绘生效。修改器提供联网“修改前/后”Tama 预览和角色选择图。 |
| 颜色 / 眼睛 / 嘴巴 / 年龄 | **部分已实现** | 颜色（0–15 或默认 31）、眼睛（同阶段角色）、年龄 0–999 已实现，需安装 ParaLab 外观重建补丁。颜色显示为 16 个中文名称 + 17 个实际色块，身体/眼睛的选择立即反映到修改前/后预览中。嘴巴属于角色精灵，没有独立存档字段。 |
| 基因 | **部分/最接近的字段** | 没有独立的 gene 字段。最接近的是 `pet+0x21` 的 field DNA / Cell 列表（数量与区域 ID，最多 11 个）；本项目在“星球等级、基因（Cell）与生态区域”中提供修改。原版 Tropical/Glacier 只有 3 个区域；六区域需要六区域 ROM 补丁。切换当前区域时会清空这组 field DNA/Cell。 |
| 饱腹、幸福、健康 | **已实现** | 饱腹 0–6、幸福 0–20、生病/治愈、维生素、清洁度 0–3、燃料 0–60、便便清除、失误次数、喂食/照顾计数；按 ParaLab/ParaMix 的计时器/事件清理规则写入。 |
| 自动照顾、自动恢复 | **仅手动一键恢复** | 持续 AUTO CARE 是 care tick 固件 hook，需要 stub/菜单安装器，两个项目都没有“只改存档”的路径；ParaLab 的 Save Editor 只提供一次性 full care。本项目提供“填入满饱腹/幸福/健康”和状态修改，不安装该 hook。 |
| 星球等级 | **已实现** | 等级 0–10；非 Neon 提高时同时保留“已庆祝”高半字节；Neon 使用同一低半字节规则。 |
| 当前 Tama 的三区域切换（Tropical/Glacier/Forest） | **已实现（成体绕过为近似实现）** | 改写设置页当前区域（gen3 `0x1F3`、gen1 `0x1B7`、Jade `0x1BB`）；按同阶段同位置把当前 body/eyes 映射到目标区域角色（如 `4096 MEOWTCHI` → Glacier `4118 WOLFTCHI` / Forest `4074 HORHOTCHI`）；清空 `pet+0x21` field DNA/Cell；解锁并更新当前 Tama 自己的 Tama File 与对应图鉴条目；自动备份。原版只在星球等级 4、青年期前开放，成体后锁定；这里明确绕过成体锁定，不模拟原版 1 小时后的形态变化。六区域 ROM 下禁用；不是 Paramix 的“每区域独立存档/切换设备版本”。 |
| 六大生态区域切换 | **不支持** | 原版 Tropical/Glacier 只有 Tropical/Glacier/Forest 三个区域；六区域必须由 Paramix/ParaLab 的 six.js 用 Land/Water/Sky donor ROM 合并并打补丁。本项目已实现当前 Tama 的三区域切换；若检测到六区域标记则显示 6 个 field DNA/Cell，但不负责合并 ROM，也不支持六区域当前 Tama 切换。 |
| 图鉴（Tama File） | **已实现当前 ROM 的三标准区域** | gen3 三区域、gen1 三区域、Jade 三区域；读取用户 ROM 角色表，逐个解锁/锁定；锁定会清除 viewed。图鉴条目带在线角色缩略图（来自 TamaParaGenerator v2）。六区域/导入 Neon 的额外 Tama File 需要设备菜单 stub 的 book helper，暂不支持。Neon 基础图鉴布局未实现。 |
| 任务 | **已实现 gen1/jade/gen3** | 22 个任务，计数器/完成标记同时调整；完成/重置/全部。Neon 使用独立 0xF8/0xFC/0x100 位图结构，暂不支持。 |
| 养成记录 | **部分已实现** | 年龄、喂食次数、照顾次数、失误次数可改。Past Tama（星星）的年龄/死因在设置页可读，但图像 16 KiB ghost 记录与槽位压缩/游标维护未实现，暂未提供 UI。 |
| 多存档 | **已实现** | PWA 自己的 IndexedDB 多槽位、复制、导出/导入、从原始 ROM 新建、重命名、删除；不是 Paramix 的 FSLT 设备菜单槽位。 |
| 保留原始进度 | **已实现** | 每次应用前自动保存并创建“修改前备份”；只写指定页/字段；CRC 校验；原始 ROM 记录不修改；外观/代码补丁写在当前存档的 H717SAV1 Flash 覆盖层中。 |

## 已实现字段来源

主要实现位于 `web/modifier.js` 和 `web/worker.js`：

- 设置页识别、主/备双写与 Neon 五页代次环、CRC-16/ARC：TamaParadiseModifier / ParaLab 的模型。
- 金币、道具 4-bit 数量、道具目录扫描：现有 TamaParadiseModifier 移植，并参考 ParaLab。
- 宠物：`pet+4` body、`+6` eyes、`+0xC` age、`+0x10` sick、`+0x14` vitamin/清洁位、`+0x18` stage bits、`+0x19` color、`+0x1B` fuel、`+0x1C` hunger、`+0x1D` happy、`+0x1E` mistakes、`+0x21` field DNA/Cells、`+0x3A/+0x3B` meals/care counts。
- 当前区域：gen3 `0x1F3`、gen1 `0x1B7`、Jade `0x1BB`；读取/显示沿用 Paramix 的 `fieldNow`。区域角色对应关系来自用户 ROM 的角色表：按 stage + field 分组，再用同组下标映射；眼睛同样处理。当前 Tama 自己的 Tama File 通过既有 `updateTamaOwnFilePages` 更新 ID/body 引用。
- 图鉴：gen3 `0x94 + 4×field`、gen1/Jade `0x88 + 4×field`；viewed 位在 +16 字节。角色/名称从用户 ROM 的 ARC 文件、30 字节角色表和文本表运行时解析，无内置游戏数据。
- 任务：`MISSION_OFFSETS`（gen3 整体 +12）、完成位偏移、目标值，按 ParaLab `editParadiseMission` 移植。
- 外观：ParaLab 的 54 字节 rebuild patch；gen3 在 ROM `0x48A50`；当前写入模拟器 Flash 覆盖层，不写原始 ROM 文件。外观字段仍来自设置页。
- 角色自己的 Tama File 更新：参考 Paramix Studio 的 `TAMA_ANY` 页扫描（活动记录及自身文件头）。

## 视觉预览

- “宠物与外观”顶部显示两幅相同尺寸的 Tama 图：“修改前”使用当前存档的 body/eyes/color，“修改后”使用表单里当前选中的角色/眼睛/颜色；改任意一项即时更新。
- 颜色选择变为 17 个实际色块：0..15 对应 红色、粉红色、洋红色、紫色、蓝色、青色、绿色、黄色、橘色、玫瑰色、薰衣草紫、天蓝色、莱姆绿、奶油色、白色、灰色；31 为原色。色块颜色来自游戏的调色板数据，名称采用 ParaLab 的中文色名。
- 角色、眼睛、颜色、年龄的下拉仍保留（辅助/键盘/可访问性），但每个选择都会立即反映到“修改后”预览。Tama File 的 66 个条目也带角色缩略图。
- 预览的 body/eyes/mouth 合成方式、眼睛/嘴巴偏移和调色板替换与 TamaParaGenerator v2 一致；实际写入游戏的效果依赖 ParaLab 的 54 字节外观重建补丁。
- 预览素材在运行时从 <https://iceomort.github.io/tamaparageneratorv2/> 加载，不写入本仓库、IndexedDB 或 Service Worker 离线缓存。离线/预览源不可用时会显示提示，修改器其他功能不受影响。
- 素材版权属 Bandai；TamaParaGenerator v2 的代码/素材来源与无独立许可证的情况见仓库的 `THIRD_PARTY_NOTICES.md`。如果希望完全离线且不依赖第三方图片，可后续改为从用户自己的 ROM 提取同样的 body/eyes/mouth 索引图。

## 一致性/安全规则

- 写入使用 `settingsWrites`：非 Neon 同时写 `0xEFE000` 和 `0xEFF000`；Neon 写五页环的下一页并增加 generation。
- 金币/时间/道具快捷操作仍比较完整 pet 对象，若意外改变宠物/进度字段则拒绝写。
- 高级修改只改用户明确提交的字段；图鉴 bit 必须属于当前 ROM 角色表；任务、Cell、角色/眼睛均验证范围/阶段。
- 修改前的“修改前备份”包含代码覆盖页；从它恢复可回退外观补丁和角色/Tama File 更新。
- 外观补丁和 Tama File 记录属于当前存档快照的一部分；在别的存档/“从原始 ROM 进度新建”中不会自动出现，首次改外观时会再安装。
- 区域切换会拒绝当前角色不在目标区域同阶段对应表中的情况（当前区域保持不变）；只有明确选中区域后才会清空 field DNA/Cell 并解锁目标 Tama File。切换不是“按区域保存/切换存档”：不会改变 ID 页/版本，也不会保留旧区域的独立进度；旧进度由自动“修改前备份”保留。

## 未实现/需设备菜单或额外 ROM 的功能

- 持续无限 Tamapoints（POINTS NEVER DROP）：ParaLab 设备菜单固件 hook；要求 stub 页、RAM 标志和 POINTS 菜单安装器。只设置 `0xFD2=0xBA` 不够。
- AUTO CARE：care tick 固件 hook；要求 stub 页和菜单安装器。
- 商店通用解锁/改价/买旗标：无存档字段。
- 六区域切换：需六区域 ROM 合并（Land/Water/Sky donor）和固件补丁；原版 Tropical/Glacier 只有 3 区域。当前 Tama 的三区域切换已实现，但成年锁定绕过是近似形态映射，不等同于原版游戏内切换。
- Paramix 的“每区域独立存档/切换设备版本”（Field switch）：会打包保存当前区域、恢复目标区域并改 ID 页；本项目未实现，当前实现只切换当前 Tama/当前存档。
- 嘴巴/独立 gene 字段：无；最接近的是角色精灵与 field DNA/Cell 列表。
- Past Tama 创建/删除：需维护 5 × 16 KiB ghost 记录与游标；暂未实现 UI。
- Neon 的 Tama File、任务、Cell 高级修改：Neon 使用独立布局/位图；本项目仅实现 Neon 的当前星球/访问位，其余高级项暂不支持。
- 安装 Paramix/ParaLab 设备菜单本身不属于本 PWA 修改器的范围；本项目不会悄悄写入菜单固件。

## 测试覆盖

- 真实 Tropical H717 包、Chromium：金币/备份/离线、高级表单、图鉴 bit、任务、Cell、角色/外观、Tama File 更新、外观 54 字节补丁、刷新后持久化、离线重载均已验证。
- 视觉预览：在线角色图（4096 → 4097/4098/青色）正常加载；17 个色块、66 个 Tama File 缩略图、修改前/后联动均验证；离线时不影响修改器其余功能。
- 区域切换：真实 Tropical H717 中当前 Tama 4096 MEOWTCHI → Glacier 4118 WOLFTCHI → 反向 4096；field byte、Tama-own Tama File、图鉴目标条目、field DNA/Cell 清空、自动备份、游戏重启均验证。成人/青年前限制为绕过近似实现，已在 UI 中提示。
- 外观补丁在真实 ROM 上从 `stock` 安装为 `patched`，设置页/活动 Tama 记录/Tama File 更新写入 4 个 H717SAV1 页，刷新后仍为 patched。
- 实体 iPhone 的最终功能回归需在部署后进行；不要在未备份的设备存档上首次尝试未验证版本。
