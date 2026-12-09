# No Slow Charger (Decky Loader Plugin)

English ｜ [繁體中文](README.zh-TW.md) ｜ [简体中文](README.zh-CN.md)

A lightweight [Decky Loader](https://decky.xyz/) plugin that silences the repetitive SteamOS **"Slow Charger"** modal dialog — built for everyone who is **too lazy to carry the bulky 45W stock brick** and just plugs their Steam Deck into a phone charger or power bank.

## The Pain Point

When you travel light or play on the couch with a **20W phone charger** (9V / 2.22A), a car charger, or a laptop USB port, you already know it's slower than the 45W stock adapter — you just want to extend your play session without lugging around an extra brick.

The problem is how SteamOS handles it:

1. **Non-stop popups on 20W–30W phone chargers**: While gaming, the Steam Deck's power draw hovers right around 20W. Every 30–60 seconds, `vpower` flips between `Connected` (`Charging`) and `Connected slow` (`Discharging`).
2. **False popups even on 40W–45W PD power banks**: During the first 2–6 seconds of USB-C PD negotiation, `vpower` briefly reports `Connected slow` before ramping up to full 15V PD charging.
3. **No cooldown, no "Don't show again" toggle**: Steam UI (`sp.js`) triggers a blocking modal dialog on **every single transition** into `Connected slow` — interrupting your game dozens of times an hour. The feature request ([ValveSoftware/SteamOS#936](https://github.com/ValveSoftware/SteamOS/issues/936)) has been open since 2022 with no official toggle yet.

## What This Plugin Does

- **In-memory interception only**: Hooks `window.SystemPowerStore.ShowConnectedSlowDetails()` at runtime to block the modal dialog, and optionally overrides `window.SystemPowerStore.batteryState` so the yellow `!` next to the battery icon becomes the normal charging icon. Never touches SteamOS system files or patches `sp.js`, so SteamOS / Steam Client updates won't break it.
- **Independent toggles**:
  - **Disable Slow Charger popup** (on by default) — stops the blocking alert dialog.
  - **Hide battery exclamation mark (`!`)** (optional toggle) — hides the slow-charger warning badge next to the battery in both the top status bar and Quick Access menu.
- **Safe by design**: Does **not** modify `vpower`, battery percentage, charging ETA, low-battery warnings (`10% / 5% / 3%`), or critical-battery auto-shutdown.
- **Live USB-C PD readout & popup counter**: Shows the real-time negotiated PD contract directly from `steamdeck_hwmon` (e.g. `19.98W (9V / 2.22A)` or `40.5W (15V / 2.7A)` — polled only while the panel is open, zero background overhead), plus live raw power status and a session counter of blocked popups. Settings persist across reboots.
- **Clean uninstall**: Toggling off or uninstalling the plugin immediately restores the original Steam methods with no restart required.
- **Follows SteamOS system language**: Automatically adapts to English, Traditional Chinese, and Simplified Chinese (including live language switches).

## Installation

### Option 1: Install from URL in Decky (Recommended, Game Mode only)

1. Press **`•••`** → **Decky** → **Settings** (gear icon) → **General** → enable **Developer Mode**.
2. Go to the **Developer** tab → **Install Plugin from URL**.
3. Paste the latest release ZIP URL:
   ```
   https://github.com/8eoyw/decky-no-slow-charger/releases/latest/download/no-slow-charger.zip
   ```
4. Confirm installation. You can disable Developer Mode afterward.

### Option 2: Install from Local ZIP

1. Download `no-slow-charger.zip` from [Releases](https://github.com/8eoyw/decky-no-slow-charger/releases).
2. In Decky **Settings → Developer → Install Plugin from ZIP**, select the downloaded file.

### Option 3: Manual Install (Desktop Mode / SSH)

```bash
git clone https://github.com/8eoyw/decky-no-slow-charger.git
sudo cp -r decky-no-slow-charger ~/homebrew/plugins/no-slow-charger
sudo systemctl restart plugin_loader
```

## How It Works

In SteamOS Game Mode, Valve's `vpower` daemon writes the current adapter status (`Disconnected`, `Connected`, or `Connected slow`) to `/run/vpower/ac_status`. Whenever `eACState` transitions to `Connected slow` (`3`), `window.SystemPowerStore.OnBatteryStateChanged()` calls `this.ShowConnectedSlowDetails()` to open the alert modal.

This plugin wraps `window.SystemPowerStore.ShowConnectedSlowDetails` to suppress the modal dialog, and when **Hide battery exclamation mark (`!`)** is enabled, maps `eACState: 3` → `2` inside the `batteryState` UI getter (used by top-bar `Battery` and Quick Access `BatteryLarge`). Because `OnBatteryStateChanged()` passes the raw `A.eACState` directly to `OnBatteryLevelChange`, low-battery toasts (`10% / 5% / 3%`) and `vpower` remain completely untouched.

## Note on Real Hardware Issues

If you **are** using the official 45W charger (or a known-good 45W+ PD adapter) and suddenly start seeing Slow Charger warnings all the time, your Deck's PD controller may be stuck in a low-power state ([SteamOS#3170](https://github.com/ValveSoftware/SteamOS/issues/3170)). Fix that first (e.g., enter **Battery Storage Mode** in BIOS via `Volume Up + Power → Setup Utility → Power → Battery storage mode`, wait 1 minute, then wake with the official charger) instead of hiding the warning.

## License

[MIT](LICENSE)
