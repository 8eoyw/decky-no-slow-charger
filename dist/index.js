(function (DFL, React) {
  "use strict";

  const STORAGE_KEY = "no_slow_charger_enabled";

  const STRINGS = {
    en: {
      sectionTitle: "Slow Charger Alert",
      toggleLabel: "Disable Slow Charger popup",
      toggleDesc:
        "Blocks the repetitive Slow Charger dialog without affecting battery icon or low-battery warnings.",
      statusLabel: "Status",
      statusActive: "Active (blocking popups)",
      statusPaused: "Paused",
      statusWaiting: "Waiting for Steam power store...",
      powerLabel: "Power",
      acDisconnected: "On battery",
      acConnected: "Charging",
      acSlowBlocked: "Slow charger (popup blocked)",
      acSlowAllowed: "Slow charger",
      acUnknown: "Unknown",
      blockedLabel: "Popups blocked this session",
      timesUnit: "",
    },
    "zh-TW": {
      sectionTitle: "慢充提示設定",
      toggleLabel: "關閉充電緩慢提示",
      toggleDesc: "攔截「充電緩慢」彈窗，不影響電量顯示與低電量警告",
      statusLabel: "狀態",
      statusActive: "已啟用攔截",
      statusPaused: "已暫停攔截",
      statusWaiting: "等待系統電源模組載入...",
      powerLabel: "目前電源",
      acDisconnected: "未插電",
      acConnected: "正常充電",
      acSlowBlocked: "慢速充電（彈窗已攔截）",
      acSlowAllowed: "慢速充電",
      acUnknown: "未知",
      blockedLabel: "本次已攔截彈窗",
      timesUnit: " 次",
    },
    "zh-CN": {
      sectionTitle: "慢充提示设置",
      toggleLabel: "关闭充电缓慢提示",
      toggleDesc: "拦截「充电缓慢」弹窗，不影响电量显示与低电量警告",
      statusLabel: "状态",
      statusActive: "已启用拦截",
      statusPaused: "已暂停拦截",
      statusWaiting: "等待系统电源模块加载...",
      powerLabel: "当前电源",
      acDisconnected: "未插电",
      acConnected: "正常充电",
      acSlowBlocked: "慢速充电（弹窗已拦截）",
      acSlowAllowed: "慢速充电",
      acUnknown: "未知",
      blockedLabel: "本次已拦截弹窗",
      timesUnit: " 次",
    },
  };

  function getLocale() {
    const raw = (
      (window.LocalizationManager &&
        window.LocalizationManager.m_rgLocalesToUse &&
        window.LocalizationManager.m_rgLocalesToUse[0]) ||
      navigator.language ||
      "en"
    ).toLowerCase();
    if (
      raw.includes("tchinese") ||
      raw.includes("zh-tw") ||
      raw.includes("zh-hk") ||
      raw.includes("zh-hant")
    ) {
      return "zh-TW";
    }
    if (
      raw.includes("schinese") ||
      raw.includes("zh-cn") ||
      raw.includes("zh-sg") ||
      raw.includes("zh-hans") ||
      raw.startsWith("zh")
    ) {
      return "zh-CN";
    }
    return "en";
  }

  function loadEnabled() {
    try {
      return window.localStorage.getItem(STORAGE_KEY) !== "false";
    } catch {
      return true;
    }
  }

  function saveEnabled(value) {
    try {
      window.localStorage.setItem(STORAGE_KEY, value ? "true" : "false");
    } catch {
      // ignore storage errors
    }
  }

  function formatACState(state, enabled, t) {
    if (!state) return t.acUnknown;
    switch (state.eACState) {
      case 1:
        return t.acDisconnected;
      case 2:
        return t.acConnected;
      case 3:
        return enabled ? t.acSlowBlocked : t.acSlowAllowed;
      default:
        return String(state.eACState);
    }
  }

  const index = DFL.definePlugin(() => {
    const { PanelSection, PanelSectionRow, ToggleField, quickAccessMenuClasses } = DFL;

    let enabled = loadEnabled();
    let blockedCount = 0;
    let patched = false;
    let retryTimer = null;
    const listeners = new Set();

    const notify = () => {
      listeners.forEach((fn) => {
        try {
          fn();
        } catch {
          // ignore listener errors
        }
      });
    };

    const applyPatch = () => {
      const store = window.SystemPowerStore;
      if (!store || typeof store.ShowConnectedSlowDetails !== "function") {
        return false;
      }
      if (!store.__noSlowChargerOrig) {
        store.__noSlowChargerOrig = store.ShowConnectedSlowDetails;
        store.__noSlowChargerHadOwn = Object.prototype.hasOwnProperty.call(
          store,
          "ShowConnectedSlowDetails"
        );
      }
      store.ShowConnectedSlowDetails = function (...args) {
        if (enabled) {
          blockedCount += 1;
          notify();
          return;
        }
        return store.__noSlowChargerOrig.apply(this, args);
      };
      patched = true;
      notify();
      return true;
    };

    const removePatch = () => {
      if (retryTimer !== null) {
        window.clearInterval(retryTimer);
        retryTimer = null;
      }
      const store = window.SystemPowerStore;
      if (store && store.__noSlowChargerOrig) {
        if (store.__noSlowChargerHadOwn) {
          store.ShowConnectedSlowDetails = store.__noSlowChargerOrig;
        } else {
          delete store.ShowConnectedSlowDetails;
        }
        delete store.__noSlowChargerOrig;
        delete store.__noSlowChargerHadOwn;
      }
      patched = false;
      notify();
    };

    if (!applyPatch()) {
      let attempts = 0;
      retryTimer = window.setInterval(() => {
        attempts += 1;
        if (applyPatch() || attempts >= 120) {
          window.clearInterval(retryTimer);
          retryTimer = null;
        }
      }, 500);
    }

    const Content = () => {
      const [, setTick] = React.useState(0);

      React.useEffect(() => {
        const refresh = () => setTick((n) => n + 1);
        listeners.add(refresh);
        const timer = window.setInterval(refresh, 2000);
        return () => {
          listeners.delete(refresh);
          window.clearInterval(timer);
        };
      }, []);

      const t = STRINGS[getLocale()] || STRINGS.en;
      const acText = formatACState(window.SystemPowerStore?.batteryState, enabled, t);
      const statusText = patched
        ? enabled
          ? t.statusActive
          : t.statusPaused
        : t.statusWaiting;

      return React.createElement(
        PanelSection,
        { title: t.sectionTitle },
        React.createElement(
          PanelSectionRow,
          null,
          React.createElement(ToggleField, {
            label: t.toggleLabel,
            description: t.toggleDesc,
            checked: enabled,
            onChange: (val) => {
              enabled = Boolean(val);
              saveEnabled(enabled);
              if (!patched) applyPatch();
              notify();
            },
          })
        ),
        React.createElement(
          PanelSectionRow,
          null,
          React.createElement(
            "div",
            {
              style: {
                fontSize: "12px",
                opacity: 0.78,
                lineHeight: 1.6,
                padding: "4px 0",
              },
            },
            React.createElement("div", null, `${t.statusLabel}: ${statusText}`),
            React.createElement("div", null, `${t.powerLabel}: ${acText}`),
            React.createElement(
              "div",
              null,
              `${t.blockedLabel}: ${blockedCount}${t.timesUnit}`
            )
          )
        )
      );
    };

    const Icon = () =>
      React.createElement(
        "svg",
        {
          viewBox: "0 0 24 24",
          width: "18",
          height: "18",
          fill: "currentColor",
        },
        React.createElement("path", {
          d: "M13 2L4 14h6l-1 8 9-12h-6l1-8z",
        })
      );

    return {
      name: "No Slow Charger",
      title: React.createElement(
        "div",
        { className: quickAccessMenuClasses?.Title },
        "No Slow Charger"
      ),
      content: React.createElement(Content, null),
      icon: React.createElement(Icon, null),
      onDismount: removePatch,
    };
  });

  return index;
})(DFL, SP_REACT);
