# No Slow Charger（Decky Loader 插件）

[English](README.md) ｜ 繁體中文 ｜ [简体中文](README.zh-CN.md)

一個極輕量的 [Decky Loader](https://decky.xyz/) 插件，用來關掉 SteamOS 反覆跳出的**「充電緩慢」**警告彈窗——專治**懶得帶厚重的 45W 原廠充電器、只想拿手機充電器或行動電源邊充邊玩**的痛點。

## 痛點是什麼？

出門不想多帶一顆大磚頭，或在床上順手插 **20W 手機充電頭**（9V / 2.22A）、車充、筆電 USB 口補電時，你心裡本來就知道充得比原廠 45W 慢，只是想少掉點電、多玩一會兒。

但 SteamOS 的處理方式非常擾人：

1. **插 20W～30W 手機充電器時狂跳彈窗**：遊戲功耗剛好在 20W 上下晃動，`vpower` 每隔 30～60 秒就在 `Connected`（充電）和 `Connected slow`（放電）之間來回切換。
2. **連插 40W～45W 快充行動電源也會誤跳**：剛插上線進行 USB-C PD 握手的前 2～6 秒，供電還在爬升，`vpower` 會先短暫回報幾秒 `Connected slow`，接著才轉正常快充。
3. **沒有冷卻時間、也沒有「不再顯示」選項**：Steam UI（`sp.js`）寫死了**每次**進入 `Connected slow` 狀態就跳一次全螢幕警告視窗，一小時可以打斷遊戲幾十次。官方 repo 的功能許願（[ValveSoftware/SteamOS#936](https://github.com/ValveSoftware/SteamOS/issues/936)）從 2022 年開到現在依然沒有內建開關。

## 這個插件做什麼？

- **純記憶體層攔截**：執行期掛鉤 `window.SystemPowerStore.ShowConnectedSlowDetails()` 擋掉彈窗，並可選覆寫 `batteryState` 介面讀取器移除電池旁的慢充驚嘆號；完全不動 SteamOS 系統檔，也不改寫 `sp.js`，系統與 Steam 用戶端更新都不會壞。
- **兩個獨立開關**：
  - **關閉充電緩慢提示**（預設開啟）：攔截反覆跳出的警告視窗。
  - **隱藏電池旁的驚嘆號（`!`）**（可選開關）：開啟後將頂部狀態列與快捷選單電池旁的慢充驚嘆號改回一般充電圖示。
- **不影響任何電池保護**：不動 `vpower`、不影響電量百分比、充電預估時間、**10% / 5% / 3% 低電量警告**與低電量自動關機。
- **即時 PD 協商功率＋攔截計數**：直接讀取 `steamdeck_hwmon` 顯示目前 USB-C PD 協商功率與電壓電流（如 `19.98W (9V / 2.22A)` 或 `40.5W (15V / 2.7A)`，僅在打開插件頁時輪詢、背景零耗電），並顯示真實電源狀態與本次已攔截彈窗次數；設定持久保存、重開機自動生效。
- **無痕還原**：關掉開關或移除插件會立刻還原 Steam 原生函式與屬性，免重開機。
- **自動跟隨系統語言**：依 SteamOS 系統語言自動切換繁體中文、簡體中文與英文介面（即時切換系統語言也會自動更新）。

## 安裝方式

### 方法一：在 Decky 直接貼 URL 安裝（最簡單，免進桌面模式）

1. 按 **`•••`** → **Decky** → 右上角 **設定（齒輪）** → **一般** → 開啟 **開發者模式**。
2. 左側切到 **開發者** 分頁 → 點 **從 URL 安裝插件**。
3. 貼上最新版 Release 壓縮包網址：
   ```
   https://github.com/8eoyw/decky-no-slow-charger/releases/latest/download/no-slow-charger.zip
   ```
4. 確認安裝即可（裝完可以把開發者模式關掉）。

### 方法二：從本機 ZIP 檔安裝

1. 到 [Releases](https://github.com/8eoyw/decky-no-slow-charger/releases) 下載 `no-slow-charger.zip`。
2. 在 Decky **設定 → 開發者 → 從 ZIP 檔安裝插件** 選擇下載的檔案。

### 方法三：手動安裝（桌面模式 / SSH）

```bash
git clone https://github.com/8eoyw/decky-no-slow-charger.git
sudo cp -r decky-no-slow-charger ~/homebrew/plugins/no-slow-charger
sudo systemctl restart plugin_loader
```

## 原理簡介

SteamOS 遊戲模式下，Valve 的 `vpower` 服務會把供電狀態（`Disconnected`、`Connected`、`Connected slow`）寫入 `/run/vpower/ac_status`。只要 `eACState` 切換成 `Connected slow`（`3`），`window.SystemPowerStore.OnBatteryStateChanged()` 就會呼叫 `this.ShowConnectedSlowDetails()` 彈出警告。

本插件包裝 `window.SystemPowerStore.ShowConnectedSlowDetails` 攔截彈窗；當開啟「隱藏電池旁的驚嘆號（`!`）」時，則在 `batteryState` 介面 getter 裡將 `eACState: 3` 映射為 `2`（影響頂部狀態列與快捷選單電池圖示）。由於低電量提示 `OnBatteryLevelChange` 直接讀取原始事件 `A.eACState`，低電量警告與底層 `vpower` 均完全不更動。

## 提醒：若用原廠 45W 頭也常跳慢充

如果你用的是**原廠 45W 或足瓦 PD 充電器**卻一直跳充電緩慢，有可能是充電控制晶片（EC）卡死在低功率協商狀態（參考 [SteamOS#3170](https://github.com/ValveSoftware/SteamOS/issues/3170)）。這種情況建議先排除硬體／韌體異常（關機後按住 `音量 +` 與電源鍵進 BIOS → `Setup Utility` → `Power` → `Battery storage mode`，靜置約 1 分鐘後插原廠充電器喚醒），不要直接把警告藏起來。

## 授權條款

[MIT](LICENSE)
