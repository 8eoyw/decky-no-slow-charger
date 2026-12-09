# No Slow Charger（Decky Loader 插件）

[English](README.md) ｜ [繁體中文](README.zh-TW.md) ｜ 简体中文

一个极轻量的 [Decky Loader](https://decky.xyz/) 插件，用来关掉 SteamOS 反复弹出的**「充电缓慢」**警告弹窗——专治**懒得带厚重的 45W 原装充电器、只想拿手机充电器或充电宝边充边玩**的痛点。

## 痛点是什么？

出门不想多带一颗大砖头，或在床上顺手插 **20W 手机充电头**（9V / 2.22A）、车充、笔记本 USB 口补电时，你心里本来就知道充得比原装 45W 慢，只是想少掉点电、多玩一会儿。

但 SteamOS 的处理方式非常扰人：

1. **插 20W～30W 手机充电器时狂跳弹窗**：游戏功耗刚好在 20W 上下晃动，`vpower` 每隔 30～60 秒就在 `Connected`（充电）和 `Connected slow`（放电）之间来回切换。
2. **连插 40W～45W 快充充电宝也会误跳**：刚插上线进行 USB-C PD 握手的前 2～6 秒，供电还在爬升，`vpower` 会先短暂回报几秒 `Connected slow`，接着才转正常快充。
3. **没有冷却时间、也没有「不再显示」选项**：Steam UI（`sp.js`）写死了**每次**进入 `Connected slow` 状态就跳一次全屏幕警告窗口，一小时可以打断游戏几十次。官方 repo 的功能许愿（[ValveSoftware/SteamOS#936](https://github.com/ValveSoftware/SteamOS/issues/936)）从 2022 年开到现在依然没有内置开关。

## 这个插件做什么？

- **纯内存层拦截**：运行期挂钩 `window.SystemPowerStore.ShowConnectedSlowDetails()` 挡掉弹窗，并可选覆写 `batteryState` 界面读取器移除电池旁的慢充感叹号；完全不动 SteamOS 系统文件，也不改写 `sp.js`，系统与 Steam 客户端更新都不会坏。
- **两个独立开关**：
  - **关闭充电缓慢提示**（默认开启）：拦截反复弹出的警告窗口。
  - **隐藏电池旁的感叹号（`!`）**（可选开关）：开启后将顶部状态栏与快捷菜单电池旁的慢充感叹号改回普通充电图标。
- **不影响任何电池保护**：不动 `vpower`、不影响电量百分比、充电预估时间、**10% / 5% / 3% 低电量警告**与低电量自动关机。
- **实时 PD 协商功率＋拦截计数**：直接读取 `steamdeck_hwmon` 显示当前 USB-C PD 协商功率与电压电流（如 `19.98W (9V / 2.22A)` 或 `40.5W (15V / 2.7A)`，仅在打开插件页时轮询、后台零耗电），并显示真实电源状态与本次已拦截弹窗次数；设置持久保存、重启自动生效。
- **无痕还原**：关掉开关或移除插件会立刻还原 Steam 原生函数与属性，免重启。
- **自动跟随系统语言**：依 SteamOS 系统语言自动切换简体中文、繁体中文与英文界面（即时切换系统语言也会自动更新）。

## 安装方式

### 方法一：在 Decky 直接贴 URL 安装（最简单，免进桌面模式）

1. 按 **`•••`** → **Decky** → 右上角 **设置（齿轮）** → **一般** → 打开 **开发者模式**。
2. 左侧切到 **开发者** 分页 → 点 **从 URL 安装插件**。
3. 粘贴最新版 Release 压缩包网址：
   ```
   https://github.com/8eoyw/decky-no-slow-charger/releases/latest/download/no-slow-charger.zip
   ```
4. 确认安装即可（装完可以把开发者模式关掉）。

### 方法二：从本地 ZIP 文件安装

1. 到 [Releases](https://github.com/8eoyw/decky-no-slow-charger/releases) 下载 `no-slow-charger.zip`。
2. 在 Decky **设置 → 开发者 → 从 ZIP 文件安装插件** 选择下载的文件。

### 方法三：手动安装（桌面模式 / SSH）

```bash
git clone https://github.com/8eoyw/decky-no-slow-charger.git
sudo cp -r decky-no-slow-charger ~/homebrew/plugins/no-slow-charger
sudo systemctl restart plugin_loader
```

## 原理简介

SteamOS 游戏模式下，Valve 的 `vpower` 服务会把供电状态（`Disconnected`、`Connected`、`Connected slow`）写入 `/run/vpower/ac_status`。只要 `eACState` 切换成 `Connected slow`（`3`），`window.SystemPowerStore.OnBatteryStateChanged()` 就会调用 `this.ShowConnectedSlowDetails()` 弹出警告。

本插件包装 `window.SystemPowerStore.ShowConnectedSlowDetails` 拦截弹窗；当开启「隐藏电池旁的感叹号（`!`）」时，则在 `batteryState` 界面 getter 里将 `eACState: 3` 映射为 `2`（影响顶部状态栏与快捷菜单电池图标）。由于低电量提示 `OnBatteryLevelChange` 直接读取原始事件 `A.eACState`，低电量警告与底层 `vpower` 均完全不更动。

## 提醒：若用原装 45W 头也常跳慢充

如果你用的是**原装 45W 或足瓦 PD 充电器**却一直跳充电缓慢，有可能是充电控制芯片（EC）卡死在低功率协商状态（参考 [SteamOS#3170](https://github.com/ValveSoftware/SteamOS/issues/3170)）。这种情况建议先排除硬件／固件异常（关机后按住 `音量 +` 与电源键进 BIOS → `Setup Utility` → `Power` → `Battery storage mode`，静置约 1 分钟后插原装充电器唤醒），不要直接把警告藏起来。

## 授权条款

[MIT](LICENSE)
