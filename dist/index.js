(function (DFL, React) {
  "use strict";

  const STORAGE_KEY_POPUP = "no_slow_charger_enabled";
  const STORAGE_KEY_ICON = "no_slow_charger_hide_icon";

  const STRINGS = {
    en: {
      sectionTitle: "Slow Charger Alert",
      toggleLabel: "Disable Slow Charger popup",
      toggleDesc:
        "Blocks the repetitive Slow Charger dialog without affecting low-battery warnings.",
      hideIconLabel: "Hide battery exclamation mark (!)",
      hideIconDesc:
        "Replaces the slow-charger exclamation icon next to the battery with the normal charging icon.",
      statusLabel: "Status",
      statusActive: "Active",
      statusPaused: "Paused",
      statusWaiting: "Waiting for Steam power store...",
      powerLabel: "Power",
      pdLabel: "PD negotiated",
      pdLoading: "Reading...",
      pdUnavailable: "Unavailable",
      acDisconnected: "On battery",
      acConnected: "Charging",
      acSlowBlocked: "Slow charger (popup blocked)",
      acSlowAllowed: "Slow charger",
      acUnknown: "Unknown",
      blockedLabel: "Popups blocked this session",
      timesUnit: "",
      colon: ": ",
    },
    "zh-TW": {
      sectionTitle: "慢充提示設定",
      toggleLabel: "關閉充電緩慢提示",
      toggleDesc: "攔截「充電緩慢」彈窗，不影響電量顯示與低電量警告",
      hideIconLabel: "隱藏電池旁的驚嘆號（!）",
      hideIconDesc: "開啟後移除電池旁的慢充驚嘆號圖示，改顯示一般充電圖示",
      statusLabel: "狀態",
      statusActive: "已啟用攔截",
      statusPaused: "已暫停攔截",
      statusWaiting: "等待系統電源模組載入...",
      powerLabel: "目前電源",
      pdLabel: "PD 協商功率",
      pdLoading: "讀取中...",
      pdUnavailable: "不支援",
      acDisconnected: "未插電",
      acConnected: "正常充電",
      acSlowBlocked: "慢速充電（彈窗已攔截）",
      acSlowAllowed: "慢速充電",
      acUnknown: "未知",
      blockedLabel: "本次已攔截彈窗",
      timesUnit: " 次",
      colon: "：",
    },
    "zh-CN": {
      sectionTitle: "慢充提示设置",
      toggleLabel: "关闭充电缓慢提示",
      toggleDesc: "拦截「充电缓慢」弹窗，不影响电量显示与低电量警告",
      hideIconLabel: "隐藏电池旁的感叹号（!）",
      hideIconDesc: "开启后移除电池旁的慢充感叹号图标，改显示普通充电图标",
      statusLabel: "状态",
      statusActive: "已启用拦截",
      statusPaused: "已暂停拦截",
      statusWaiting: "等待系统电源模块加载...",
      powerLabel: "当前电源",
      pdLabel: "PD 协商功率",
      pdLoading: "读取中...",
      pdUnavailable: "不支持",
      acDisconnected: "未插电",
      acConnected: "正常充电",
      acSlowBlocked: "慢速充电（弹窗已拦截）",
      acSlowAllowed: "慢速充电",
      acUnknown: "未知",
      blockedLabel: "本次已拦截弹窗",
      timesUnit: " 次",
      colon: "：",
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

  function loadBool(key, defaultValue) {
    try {
      const v = window.localStorage.getItem(key);
      if (v === null) return defaultValue;
      return v === "true";
    } catch {
      return defaultValue;
    }
  }

  function saveBool(key, value) {
    try {
      window.localStorage.setItem(key, value ? "true" : "false");
    } catch {
      // ignore storage errors
    }
  }

  function formatACState(rawACState, popupBlocked, t) {
    if (typeof rawACState !== "number") return t.acUnknown;
    switch (rawACState) {
      case 1:
        return t.acDisconnected;
      case 2:
        return t.acConnected;
      case 3:
        return popupBlocked ? t.acSlowBlocked : t.acSlowAllowed;
      default:
        return String(rawACState);
    }
  }

  function trimNum(n, digits) {
    return Number(n || 0)
      .toFixed(digits)
      .replace(/(\.\d*?[1-9])0+$/, "$1")
      .replace(/\.0+$/, "");
  }

  function formatPDInfo(pdInfo, t) {
    if (!pdInfo) return t.pdLoading;
    if (!pdInfo.supported) return t.pdUnavailable;
    if (!pdInfo.online) return t.acDisconnected;
    const w = trimNum(pdInfo.watts, 2);
    const v = trimNum(pdInfo.voltage_v, 2);
    const a = trimNum(pdInfo.current_a, 2);
    return `${w}W (${v}V / ${a}A)`;
  }

  const index = DFL.definePlugin((serverApi) => {
    const { PanelSection, PanelSectionRow, ToggleField, quickAccessMenuClasses } = DFL;

    let blockPopup = loadBool(STORAGE_KEY_POPUP, true);
    let hideIcon = loadBool(STORAGE_KEY_ICON, false);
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
        if (blockPopup) {
          blockedCount += 1;
          notify();
          return;
        }
        return store.__noSlowChargerOrig.apply(this, args);
      };

      if (!store.__noSlowChargerOrigBatDesc) {
        const ownDesc = Object.getOwnPropertyDescriptor(store, "batteryState");
        const protoDesc = Object.getOwnPropertyDescriptor(
          Object.getPrototypeOf(store),
          "batteryState"
        );
        const origDesc = ownDesc || protoDesc;
        if (origDesc && typeof origDesc.get === "function") {
          store.__noSlowChargerOrigBatDesc = origDesc;
          store.__noSlowChargerHadOwnBat = Boolean(ownDesc);
          Object.defineProperty(store, "batteryState", {
            configurable: true,
            enumerable: false,
            get() {
              const state = origDesc.get.call(this);
              if (hideIcon && state && state.eACState === 3) {
                return Object.assign({}, state, { eACState: 2 });
              }
              return state;
            },
          });
        }
      }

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
      if (store) {
        if (store.__noSlowChargerOrig) {
          if (store.__noSlowChargerHadOwn) {
            store.ShowConnectedSlowDetails = store.__noSlowChargerOrig;
          } else {
            delete store.ShowConnectedSlowDetails;
          }
          delete store.__noSlowChargerOrig;
          delete store.__noSlowChargerHadOwn;
        }
        if (store.__noSlowChargerOrigBatDesc) {
          if (store.__noSlowChargerHadOwnBat) {
            Object.defineProperty(
              store,
              "batteryState",
              store.__noSlowChargerOrigBatDesc
            );
          } else {
            delete store.batteryState;
          }
          delete store.__noSlowChargerOrigBatDesc;
          delete store.__noSlowChargerHadOwnBat;
        }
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
      const [pdInfo, setPdInfo] = React.useState(null);

      React.useEffect(() => {
        let alive = true;
        const refresh = () => setTick((n) => n + 1);
        const fetchPD = async () => {
          if (!serverApi || typeof serverApi.callPluginMethod !== "function") {
            return;
          }
          try {
            const res = await serverApi.callPluginMethod("get_pd_info", {});
            if (alive && res && res.success && res.result) {
              setPdInfo(res.result);
            }
          } catch {
            // ignore transient RPC errors
          }
        };

        listeners.add(refresh);
        fetchPD();

        let locUnreg = null;
        try {
          const cbk =
            window.LocalizationManager &&
            window.LocalizationManager.m_cbkTokensChanged;
          if (cbk && typeof cbk.Register === "function") {
            locUnreg = cbk.Register(refresh);
          }
        } catch {
          // ignore if LocalizationManager callback API differs
        }

        const timer = window.setInterval(() => {
          refresh();
          fetchPD();
        }, 2000);

        return () => {
          alive = false;
          listeners.delete(refresh);
          window.clearInterval(timer);
          if (locUnreg && typeof locUnreg.Unregister === "function") {
            try {
              locUnreg.Unregister();
            } catch {
              // ignore
            }
          }
        };
      }, []);

      const t = STRINGS[getLocale()] || STRINGS.en;
      const store = window.SystemPowerStore;
      const rawACState = store ? store.m_eACState : undefined;
      const acText = formatACState(rawACState, blockPopup, t);
      const pdText = formatPDInfo(pdInfo, t);
      const statusText = patched
        ? blockPopup || hideIcon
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
            checked: blockPopup,
            onChange: (val) => {
              blockPopup = Boolean(val);
              saveBool(STORAGE_KEY_POPUP, blockPopup);
              if (!patched) applyPatch();
              notify();
            },
          })
        ),
        React.createElement(
          PanelSectionRow,
          null,
          React.createElement(ToggleField, {
            label: t.hideIconLabel,
            description: t.hideIconDesc,
            checked: hideIcon,
            onChange: (val) => {
              hideIcon = Boolean(val);
              saveBool(STORAGE_KEY_ICON, hideIcon);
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
            React.createElement("div", null, t.statusLabel + t.colon + statusText),
            React.createElement("div", null, t.powerLabel + t.colon + acText),
            React.createElement("div", null, t.pdLabel + t.colon + pdText),
            React.createElement(
              "div",
              null,
              t.blockedLabel + t.colon + blockedCount + t.timesUnit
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
