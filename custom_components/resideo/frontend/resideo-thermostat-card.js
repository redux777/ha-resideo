(() => {
  if (window.__resideoThermostatCardLoaded) {
    return;
  }
  window.__resideoThermostatCardLoaded = true;

  const PREF_PREFIX = "resideo_card_prefs:";
  const PREF_EVENT = "resideo-thermostat-prefs-changed";

  const SECTION_META = [
    {
      key: "show_hvac_status",
      label: "HVAC Status, Stages & Backup Heat",
      desc: "Running mode, demand, stage pills, maintenance alerts & aux heat",
    },
    {
      key: "show_room_priority",
      label: "Room Priority & Sensor Selection",
      desc: "Pick a Room / Follow Me mode & expandable per-room chips",
    },
    {
      key: "show_schedule_control",
      label: "Schedule & Hold Control",
      desc: "Schedule toggle, active period & 1-tap Resume button",
    },
    {
      key: "show_emergency_heat",
      label: "Emergency Heat Toggle",
      desc: "Quick gas/aux backup furnace override switch",
    },
    {
      key: "show_comfort_options",
      label: "Comfort Options (Feels Like & Adaptive Recovery)",
      desc: "Humidity-compensated Feels Like & pre-conditioning toggles",
    },
    {
      key: "show_humidity_controls",
      label: "Humidify & Dehumidify Setpoints",
      desc: "Target humidity steppers & live indoor RH badge",
    },
    {
      key: "show_duct_temps",
      label: "Duct Temperatures",
      desc: "Supply, return & ΔT air handler temperature strip",
    },
    {
      key: "show_air_quality",
      label: "Indoor Air Quality (CO₂ & VOC)",
      desc: "Live CO₂ ppm, VOC index & quality badges",
    },
  ];

  const DEFAULT_SECTIONS = {
    show_hvac_status: true,
    show_room_priority: true,
    show_schedule_control: true,
    show_emergency_heat: true,
    show_comfort_options: true,
    show_humidity_controls: true,
    show_duct_temps: true,
    show_air_quality: true,
  };

  // Standard MDI cog SVG path (mirrors native .more-info ha-icon-button pattern)
  const COG_ICON_PATH =
    "M12,15.5A3.5,3.5 0 0,1 8.5,12A3.5,3.5 0 0,1 12,8.5A3.5,3.5 0 0,1 15.5,12A3.5,3.5 0 0,1 12,15.5M19.43,12.97C19.47,12.65 19.5,12.33 19.5,12C19.5,11.67 19.47,11.34 19.43,11L21.54,9.37C21.73,9.22 21.78,8.95 21.66,8.73L19.66,5.27C19.54,5.05 19.27,4.96 19.05,5.05L16.56,6.05C16.04,5.66 15.5,5.32 14.87,5.07L14.5,2.42C14.46,2.18 14.25,2 14,2H10C9.75,2 9.54,2.18 9.5,2.42L9.13,5.07C8.5,5.32 7.96,5.66 7.44,6.05L4.95,5.05C4.73,4.96 4.46,5.05 4.34,5.27L2.34,8.73C2.21,8.95 2.27,9.22 2.46,9.37L4.57,11C4.53,11.34 4.5,11.67 4.5,12C4.5,12.33 4.53,12.65 4.57,12.97L2.46,14.63C2.27,14.78 2.21,15.05 2.34,15.27L4.34,18.73C4.46,18.95 4.73,19.03 4.95,18.95L7.44,17.94C7.96,18.34 8.5,18.68 9.13,18.93L9.5,21.58C9.54,21.82 9.75,22 10,22H14C14.25,22 14.46,21.82 14.5,21.58L14.87,18.93C15.5,18.67 16.04,18.34 16.56,17.94L19.05,18.95C19.27,19.03 19.54,18.95 19.66,18.73L21.66,15.27C21.78,15.05 21.73,14.78 21.54,14.63L19.43,12.97Z";

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function isValidState(stateObj) {
    return (
      Boolean(stateObj) &&
      stateObj.state !== "unavailable" &&
      stateObj.state !== "unknown" &&
      stateObj.state !== ""
    );
  }

  function toNumber(val) {
    if (val === null || val === undefined || val === "") return null;
    const n = Number(val);
    return Number.isFinite(n) ? n : null;
  }

  function isResideoEntity(hass, entityId) {
    if (!hass || !entityId) return false;
    const st = hass.states?.[entityId];
    if (st?.attributes?.integration === "resideo") return true;
    if (hass.entities?.[entityId]?.platform === "resideo") return true;
    return false;
  }

  function readLocalPrefs(entityId) {
    if (!entityId) return {};
    try {
      const raw = window.localStorage.getItem(PREF_PREFIX + entityId);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }

  function writeLocalPrefs(entityId, prefs) {
    if (!entityId) return;
    try {
      const cleaned = {};
      for (const { key } of SECTION_META) {
        if (typeof prefs[key] === "boolean") {
          cleaned[key] = prefs[key];
        }
      }
      if (Object.keys(cleaned).length === 0) {
        window.localStorage.removeItem(PREF_PREFIX + entityId);
      } else {
        window.localStorage.setItem(PREF_PREFIX + entityId, JSON.stringify(cleaned));
      }
    } catch {
      // Ignore storage quota or private browsing errors
    }
    window.dispatchEvent(
      new CustomEvent(PREF_EVENT, { detail: { entityId } })
    );
  }

  function getEffectivePrefs(entityId, cardConfig) {
    const base = { ...DEFAULT_SECTIONS };
    if (cardConfig) {
      for (const { key } of SECTION_META) {
        if (typeof cardConfig[key] === "boolean") {
          base[key] = cardConfig[key];
        }
      }
    }
    const local = readLocalPrefs(entityId);
    for (const { key } of SECTION_META) {
      if (typeof local[key] === "boolean") {
        base[key] = local[key];
      }
    }
    return base;
  }

  function formatCamelLabel(str) {
    if (!str || str === "unknown" || str === "unavailable") return "";
    return String(str)
      .replace(/([a-z])([A-Z])/g, "$1 $2")
      .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
      .trim();
  }

  function qualityTone(raw) {
    const v = String(raw || "").toLowerCase();
    if (!v) return "neutral";
    if (v.includes("verygood") || v === "good" || v === "ideal") return "good";
    if (v.includes("moderate") || v === "fair" || v === "dry" || v === "humid") return "warn";
    if (v.includes("poor") || v.includes("bad") || v.includes("high")) return "bad";
    return "neutral";
  }

  function fireMoreInfo(el, entityId) {
    if (!entityId) return;
    el.dispatchEvent(
      new CustomEvent("hass-more-info", {
        detail: { entityId },
        bubbles: true,
        composed: true,
      })
    );
  }

  const EXTENSIONS_STYLES = `
    :host {
      display: block;
      width: 100%;
      box-sizing: border-box;
      font-family: var(--paper-font-body1_-_font-family, inherit);
    }
    *, *::before, *::after {
      box-sizing: border-box;
    }
    .ext-root {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 0 12px 12px 12px;
      width: 100%;
    }
    .ext-root.empty {
      padding: 0;
    }
    :host([surface="more-info"]) {
      margin-top: 20px;
      padding-top: 16px;
      border-top: 1px solid color-mix(in srgb, var(--divider-color, #888) 40%, transparent);
    }
    :host([surface="more-info"]) .ext-root {
      padding: 0 0 max(12px, env(safe-area-inset-bottom)) 0;
    }
    :host([surface="more-info"]) .tile {
      background: var(--secondary-background-color, color-mix(in srgb, var(--primary-text-color) 5%, transparent));
    }
    .flyout-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 4px;
    }
    .flyout-title {
      font-size: 12px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--secondary-text-color);
    }
    .customize-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      height: 32px;
      padding: 0 11px;
      border-radius: 999px;
      border: 1px solid color-mix(in srgb, var(--divider-color, #888) 40%, transparent);
      background: var(--secondary-background-color, color-mix(in srgb, var(--primary-text-color) 5%, transparent));
      color: var(--secondary-text-color);
      font: inherit;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      touch-action: manipulation;
      transition: color 0.15s ease, border-color 0.15s ease, background-color 0.15s ease;
    }
    .customize-pill svg {
      width: 15px;
      height: 15px;
      fill: currentColor;
    }
    .customize-pill[aria-expanded="true"] {
      color: var(--primary-color, #03a9f4);
      border-color: color-mix(in srgb, var(--primary-color, #03a9f4) 45%, transparent);
      background: color-mix(in srgb, var(--primary-color, #03a9f4) 10%, transparent);
    }
    .tile {
      position: relative;
      min-width: 0;
      background: color-mix(in srgb, var(--primary-text-color) 4%, transparent);
      border: 1px solid color-mix(in srgb, var(--divider-color, #888) 28%, transparent);
      border-radius: var(--ha-card-border-radius, 12px);
      padding: 10px 12px;
      overflow: hidden;
    }
    .tile-clickable {
      cursor: pointer;
      min-height: 44px;
      touch-action: manipulation;
      transition: background-color 0.15s ease, border-color 0.15s ease, transform 0.1s ease;
    }
    .tile-clickable:hover {
      background: color-mix(in srgb, var(--primary-text-color) 7%, transparent);
    }
    .tile-clickable:active,
    .duct-col:active {
      transform: scale(0.985);
    }
    .tile-warning {
      background: color-mix(in srgb, var(--warning-color, #ff6d00) 12%, transparent);
      border-color: color-mix(in srgb, var(--warning-color, #ff6d00) 45%, transparent);
    }
    .tnums {
      font-variant-numeric: tabular-nums;
    }

    /* Drawer */
    .drawer {
      background: color-mix(in srgb, var(--primary-color, #03a9f4) 6%, var(--card-background-color, transparent));
      border: 1px solid color-mix(in srgb, var(--primary-color, #03a9f4) 30%, transparent);
      border-radius: 12px;
      padding: 10px 12px;
    }
    .drawer-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 6px;
    }
    .drawer-title {
      font-size: 12px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--primary-color, #03a9f4);
    }
    .drawer-actions {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .link-btn {
      background: none;
      border: none;
      padding: 4px 8px;
      min-height: 28px;
      border-radius: 8px;
      font: inherit;
      font-size: 12px;
      font-weight: 600;
      color: var(--primary-color, #03a9f4);
      cursor: pointer;
    }
    .link-btn:hover {
      background: color-mix(in srgb, var(--primary-color, #03a9f4) 12%, transparent);
    }
    .drawer-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      min-height: 44px;
      padding: 4px 0;
      border-top: 1px solid color-mix(in srgb, var(--divider-color, #888) 18%, transparent);
    }
    .drawer-row:first-of-type {
      border-top: none;
    }
    .drawer-row-text {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }
    .drawer-row-label {
      font-size: 13px;
      font-weight: 500;
      color: var(--primary-text-color);
    }
    .drawer-row-desc {
      font-size: 11px;
      color: var(--secondary-text-color);
    }

    /* Accessible Switch Control */
    .r-switch {
      position: relative;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 48px;
      height: 44px;
      flex: none;
      background: transparent;
      border: none;
      padding: 0;
      margin: -4px 0;
      cursor: pointer;
      -webkit-tap-highlight-color: transparent;
    }
    .r-switch-track {
      position: relative;
      width: 40px;
      height: 22px;
      border-radius: 11px;
      background: color-mix(in srgb, var(--secondary-text-color) 35%, transparent);
      transition: background-color 0.18s ease;
    }
    .r-switch[aria-checked="true"] .r-switch-track {
      background: var(--primary-color, #03a9f4);
    }
    .r-switch.warn[aria-checked="true"] .r-switch-track {
      background: var(--warning-color, #ff6d00);
    }
    .r-switch-thumb {
      position: absolute;
      top: 3px;
      left: 3px;
      width: 16px;
      height: 16px;
      border-radius: 50%;
      background: #ffffff;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.35);
      transition: transform 0.18s cubic-bezier(0.4, 0, 0.2, 1);
    }
    .r-switch[aria-checked="true"] .r-switch-thumb {
      transform: translateX(18px);
    }

    /* Section 1: HVAC Status & Stages */
    .status-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
    }
    .status-left {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }
    .status-dot {
      width: 9px;
      height: 9px;
      border-radius: 50%;
      flex: none;
      background: var(--secondary-text-color);
      opacity: 0.5;
    }
    .status-dot.heat,
    .status-dot.emergency {
      background: var(--state-climate-heat-color, #ff8100);
      opacity: 1;
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--state-climate-heat-color, #ff8100) 22%, transparent);
    }
    .status-dot.cool {
      background: var(--state-climate-cool-color, #2b9af9);
      opacity: 1;
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--state-climate-cool-color, #2b9af9) 22%, transparent);
    }
    .status-dot.fan {
      background: var(--state-climate-fan_only-color, #00bcd4);
      opacity: 1;
    }
    .status-primary {
      font-size: 14px;
      font-weight: 600;
      color: var(--primary-text-color);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .demand-chip {
      font-size: 11px;
      font-weight: 600;
      padding: 2px 6px;
      border-radius: 999px;
      background: color-mix(in srgb, var(--primary-text-color) 8%, transparent);
      color: var(--secondary-text-color);
    }
    .stage-bar {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      padding: 2px;
      border-radius: 8px;
      background: color-mix(in srgb, var(--primary-text-color) 5%, transparent);
    }
    .stage-pill {
      font-size: 11px;
      font-weight: 700;
      line-height: 1;
      padding: 4px 7px;
      border-radius: 6px;
      color: var(--secondary-text-color);
      opacity: 0.45;
      letter-spacing: 0.02em;
    }
    .stage-pill.on-heat {
      opacity: 1;
      color: #ffffff;
      background: var(--state-climate-heat-color, #ff8100);
    }
    .stage-pill.on-cool {
      opacity: 1;
      color: #ffffff;
      background: var(--state-climate-cool-color, #2b9af9);
    }
    .stage-pill.on-aux {
      opacity: 1;
      color: #ffffff;
      background: var(--warning-color, #ff6d00);
    }
    .status-bottom {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      flex-wrap: wrap;
      margin-top: 8px;
      padding-top: 7px;
      border-top: 1px solid color-mix(in srgb, var(--divider-color, #888) 18%, transparent);
    }
    .meta-badges {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 5px;
    }
    .chip {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 11px;
      font-weight: 600;
      line-height: 1.2;
      padding: 3px 8px;
      border-radius: 999px;
      color: var(--secondary-text-color);
      background: color-mix(in srgb, var(--primary-text-color) 6%, transparent);
    }
    .chip ha-icon {
      --mdc-icon-size: 13px;
      display: flex;
    }
    .chip-good {
      color: var(--success-color, #43a047);
      background: color-mix(in srgb, var(--success-color, #43a047) 14%, transparent);
    }
    .chip-warn {
      color: var(--warning-color, #ffa600);
      background: color-mix(in srgb, var(--warning-color, #ffa600) 15%, transparent);
    }
    .chip-bad {
      color: var(--error-color, #db4437);
      background: color-mix(in srgb, var(--error-color, #db4437) 15%, transparent);
    }
    .chip-info {
      color: var(--info-color, #039be5);
      background: color-mix(in srgb, var(--info-color, #039be5) 14%, transparent);
    }
    .chip-backup-inactive {
      color: var(--secondary-text-color);
      background: color-mix(in srgb, var(--state-climate-cool-color, #009688) 9%, transparent);
    }
    .chip-backup-active {
      color: var(--warning-color, #ff6d00);
      background: color-mix(in srgb, var(--warning-color, #ff6d00) 18%, transparent);
      border: 1px solid color-mix(in srgb, var(--warning-color, #ff6d00) 40%, transparent);
    }

    /* Section 2: Emergency Heat */
    .emheat-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      min-height: 44px;
      padding: 6px 12px;
      cursor: pointer;
      user-select: none;
    }
    .emheat-left {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
    }
    .icon-badge {
      width: 32px;
      height: 32px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      flex: none;
      background: color-mix(in srgb, var(--primary-text-color) 7%, transparent);
      color: var(--secondary-text-color);
    }
    .icon-badge.active {
      background: color-mix(in srgb, var(--warning-color, #ff6d00) 20%, transparent);
      color: var(--warning-color, #ff6d00);
    }
    .icon-badge ha-icon {
      --mdc-icon-size: 18px;
      display: flex;
    }
    .emheat-title {
      font-size: 13px;
      font-weight: 600;
      color: var(--primary-text-color);
      line-height: 1.25;
    }
    .emheat-sub {
      font-size: 11px;
      color: var(--secondary-text-color);
      line-height: 1.25;
    }
    .tile-warning .emheat-sub {
      color: var(--warning-color, #ff6d00);
      font-weight: 600;
    }

    /* Section 3: Humidity Controls */
    .section-hdr {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 2px 2px 4px 2px;
    }
    .section-title {
      font-size: 12px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--secondary-text-color);
    }
    .grid-2 {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px;
    }
    .grid-1 {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 8px;
    }
    .hum-tile {
      padding: 8px 10px 11px 10px;
    }
    .hum-label {
      display: flex;
      align-items: center;
      gap: 5px;
      font-size: 11px;
      font-weight: 600;
      color: var(--secondary-text-color);
      margin-bottom: 4px;
    }
    .hum-label ha-icon {
      --mdc-icon-size: 14px;
      display: flex;
    }
    .hum-controls {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 4px;
    }
    .step-btn {
      width: 40px;
      height: 44px;
      border: none;
      border-radius: 10px;
      background: color-mix(in srgb, var(--primary-text-color) 7%, transparent);
      color: var(--primary-text-color);
      font-size: 18px;
      font-weight: 600;
      line-height: 1;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      transition: background-color 0.15s ease, transform 0.1s ease;
      -webkit-tap-highlight-color: transparent;
    }
    .step-btn:hover:not(:disabled) {
      background: color-mix(in srgb, var(--primary-text-color) 13%, transparent);
    }
    .step-btn:active:not(:disabled) {
      transform: scale(0.95);
    }
    .step-btn:disabled {
      opacity: 0.3;
      cursor: default;
    }
    .hum-val {
      font-size: 17px;
      font-weight: 700;
      color: var(--primary-text-color);
      text-align: center;
      min-width: 44px;
    }
    .hum-bar-track {
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      height: 3px;
      background: color-mix(in srgb, var(--primary-text-color) 6%, transparent);
    }
    .hum-bar-fill {
      height: 100%;
      transition: width 0.25s ease;
    }
    .hum-bar-fill.humidify {
      background: var(--info-color, #039be5);
    }
    .hum-bar-fill.dehumidify {
      background: var(--amber-color, #ffb300);
    }

    /* Section 4: Duct Temperatures */
    .duct-tile {
      padding: 0;
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
    .duct-col {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-width: 0;
      padding: 9px 6px;
      min-height: 54px;
      cursor: pointer;
      touch-action: manipulation;
      transition: background-color 0.15s ease, transform 0.1s ease;
      border-right: 1px solid color-mix(in srgb, var(--divider-color, #888) 22%, transparent);
    }
    .duct-col:last-child {
      border-right: none;
    }
    .duct-col:hover {
      background: color-mix(in srgb, var(--primary-text-color) 5%, transparent);
    }
    .duct-lbl {
      font-size: 11px;
      font-weight: 500;
      color: var(--secondary-text-color);
      margin-bottom: 2px;
    }
    .duct-val {
      font-size: 15px;
      font-weight: 700;
      color: var(--primary-text-color);
    }
    .duct-val.heat {
      color: var(--state-climate-heat-color, #ff8100);
    }
    .duct-val.cool {
      color: var(--state-climate-cool-color, #2b9af9);
    }
    .duct-val.neutral {
      color: var(--secondary-text-color);
    }

    /* Section 5: IAQ */
    .iaq-tile {
      padding: 9px 11px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      min-height: 54px;
      gap: 4px;
    }
    .iaq-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 4px;
    }
    .iaq-lbl {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 11px;
      font-weight: 600;
      color: var(--secondary-text-color);
    }
    .iaq-lbl ha-icon {
      --mdc-icon-size: 14px;
      display: flex;
    }
    .iaq-val {
      font-size: 16px;
      font-weight: 700;
      color: var(--primary-text-color);
    }
    .iaq-unit {
      font-size: 12px;
      font-weight: 500;
      color: var(--secondary-text-color);
      margin-left: 2px;
    }

    /* Room Priority */
    .prio-tile {
      padding: 8px 10px;
    }
    .prio-bar {
      display: flex;
      align-items: center;
      gap: 8px;
      min-height: 36px;
    }
    .prio-seg {
      display: flex;
      flex: 1 1 auto;
      min-width: 0;
      padding: 2px;
      border-radius: 10px;
      background: color-mix(in srgb, var(--primary-text-color) 6%, transparent);
    }
    .prio-seg-btn {
      flex: 1 1 0;
      min-width: 0;
      min-height: 36px;
      padding: 0 8px;
      border: none;
      border-radius: 8px;
      background: transparent;
      color: var(--secondary-text-color);
      font: inherit;
      font-size: 12px;
      font-weight: 600;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      cursor: pointer;
      touch-action: manipulation;
      transition: background-color 0.15s ease, color 0.15s ease, box-shadow 0.15s ease;
    }
    .prio-seg-btn[aria-pressed="true"] {
      background: var(--primary-color, #03a9f4);
      color: var(--text-primary-color, #ffffff);
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2);
    }
    .prio-count-btn {
      flex: none;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      min-height: 36px;
      padding: 0 10px;
      border-radius: 10px;
      border: 1px solid color-mix(in srgb, var(--divider-color, #888) 35%, transparent);
      background: color-mix(in srgb, var(--primary-text-color) 5%, transparent);
      color: var(--primary-text-color);
      font: inherit;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      touch-action: manipulation;
      transition: background-color 0.15s ease, border-color 0.15s ease;
    }
    .prio-count-btn[aria-expanded="true"] {
      border-color: color-mix(in srgb, var(--primary-color, #03a9f4) 45%, transparent);
      color: var(--primary-color, #03a9f4);
      background: color-mix(in srgb, var(--primary-color, #03a9f4) 10%, transparent);
    }
    .prio-count-btn ha-icon {
      --mdc-icon-size: 16px;
      display: flex;
    }
    .room-tray {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 10px;
      padding-top: 10px;
      border-top: 1px solid color-mix(in srgb, var(--divider-color, #888) 20%, transparent);
    }
    .room-chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-height: 36px;
      padding: 6px 10px;
      border-radius: 999px;
      border: 1px solid color-mix(in srgb, var(--divider-color, #888) 35%, transparent);
      background: color-mix(in srgb, var(--primary-text-color) 4%, transparent);
      color: var(--secondary-text-color);
      font: inherit;
      font-size: 12px;
      font-weight: 500;
      cursor: pointer;
      touch-action: manipulation;
      transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
    }
    .room-chip[data-selected="true"] {
      color: var(--primary-text-color);
      border-color: color-mix(in srgb, var(--primary-color, #03a9f4) 45%, transparent);
      background: color-mix(in srgb, var(--primary-color, #03a9f4) 12%, transparent);
    }
    .room-chip[aria-disabled="true"] {
      opacity: 0.72;
      cursor: not-allowed;
    }
    .room-chip-temp {
      font-weight: 700;
      color: var(--primary-text-color);
    }
    .occ-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      flex: none;
      background: var(--success-color, #43a047);
      box-shadow: 0 0 0 2px color-mix(in srgb, var(--success-color, #43a047) 25%, transparent);
    }

    /* Schedule & Hold Row */
    .sched-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      min-height: 44px;
      padding: 6px 12px;
    }
    .sched-left {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
      flex: 1;
    }
    .sched-text {
      min-width: 0;
      flex: 1;
    }
    .sched-title {
      font-size: 13px;
      font-weight: 600;
      color: var(--primary-text-color);
      line-height: 1.25;
    }
    .sched-sub {
      font-size: 11px;
      color: var(--secondary-text-color);
      line-height: 1.25;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .sched-actions {
      display: flex;
      align-items: center;
      gap: 8px;
      flex: none;
    }
    .icon-badge.info {
      background: color-mix(in srgb, var(--primary-color, #03a9f4) 16%, transparent);
      color: var(--primary-color, #03a9f4);
    }
    .resume-btn {
      height: 28px;
      padding: 0 10px;
      border-radius: 999px;
      border: 1px solid color-mix(in srgb, var(--primary-color, #03a9f4) 45%, transparent);
      background: color-mix(in srgb, var(--primary-color, #03a9f4) 12%, transparent);
      color: var(--primary-color, #03a9f4);
      font: inherit;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      touch-action: manipulation;
    }
    .resume-btn:active {
      transform: scale(0.96);
    }

    /* Compact Comfort Pills */
    .comfort-pill {
      display: flex;
      align-items: center;
      gap: 9px;
      width: 100%;
      min-width: 0;
      min-height: 44px;
      padding: 7px 11px;
      text-align: left;
      font: inherit;
      cursor: pointer;
      touch-action: manipulation;
      transition: background-color 0.15s ease, border-color 0.15s ease, transform 0.1s ease;
    }
    .comfort-pill:active {
      transform: scale(0.985);
    }
    .comfort-pill.on {
      background: color-mix(in srgb, var(--primary-color, #03a9f4) 11%, transparent);
      border-color: color-mix(in srgb, var(--primary-color, #03a9f4) 40%, transparent);
    }
    .comfort-pill.precond {
      background: color-mix(in srgb, var(--warning-color, #ff6d00) 12%, transparent);
      border-color: color-mix(in srgb, var(--warning-color, #ff6d00) 42%, transparent);
    }
    .comfort-icon {
      width: 28px;
      height: 28px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      flex: none;
      background: color-mix(in srgb, var(--primary-text-color) 7%, transparent);
      color: var(--secondary-text-color);
    }
    .comfort-pill.on .comfort-icon {
      background: color-mix(in srgb, var(--primary-color, #03a9f4) 20%, transparent);
      color: var(--primary-color, #03a9f4);
    }
    .comfort-pill.precond .comfort-icon {
      background: color-mix(in srgb, var(--warning-color, #ff6d00) 20%, transparent);
      color: var(--warning-color, #ff6d00);
    }
    .comfort-icon ha-icon {
      --mdc-icon-size: 16px;
      display: flex;
    }
    .comfort-text {
      min-width: 0;
      flex: 1;
    }
    .comfort-lbl {
      font-size: 12px;
      font-weight: 600;
      color: var(--primary-text-color);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      line-height: 1.25;
    }
    .comfort-sub {
      font-size: 11px;
      color: var(--secondary-text-color);
      line-height: 1.25;
    }
    .comfort-pill.on .comfort-sub {
      color: var(--primary-color, #03a9f4);
      font-weight: 600;
    }
    .comfort-pill.precond .comfort-sub {
      color: var(--warning-color, #ff6d00);
      font-weight: 600;
    }
  `;

  class ResideoThermostatExtensions extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._customizeOpen = false;
      this._roomsExpanded = false;
      this._pending = {};
      this._pendingTimers = {};
      this._lastSig = null;

      this._onPrefChanged = (e) => {
        if (e.detail?.entityId === this._entityId) {
          this._render(true);
        }
      };

      this.shadowRoot.addEventListener("click", (e) => this._handleClick(e));
    }

    connectedCallback() {
      window.addEventListener(PREF_EVENT, this._onPrefChanged);
      this._render(true);
    }

    disconnectedCallback() {
      window.removeEventListener(PREF_EVENT, this._onPrefChanged);
      for (const id of Object.keys(this._pendingTimers)) {
        clearTimeout(this._pendingTimers[id]);
      }
      this._pendingTimers = {};
    }

    set hass(hass) {
      this._hass = hass;
      this._render(false);
    }

    get hass() {
      return this._hass;
    }

    set entityId(val) {
      if (this._entityId !== val) {
        this._entityId = val;
        this._render(true);
      }
    }

    get entityId() {
      return this._entityId;
    }

    set config(val) {
      this._config = val;
      this._render(true);
    }

    get config() {
      return this._config;
    }

    toggleCustomize() {
      this._customizeOpen = !this._customizeOpen;
      this._render(true);
      return this._customizeOpen;
    }

    _setPending(entityId, value, ttlMs = 1500) {
      this._pending[entityId] = value;
      if (this._pendingTimers[entityId]) {
        clearTimeout(this._pendingTimers[entityId]);
      }
      this._pendingTimers[entityId] = setTimeout(() => {
        delete this._pending[entityId];
        delete this._pendingTimers[entityId];
        this._render(true);
      }, ttlMs);
    }

    _readState(entityId, fallback = null) {
      if (!entityId || !this._hass) return fallback;
      const st = this._hass.states?.[entityId];
      if (!isValidState(st)) return fallback;
      return st.state;
    }

    _readNum(entityId, fallback = null) {
      if (entityId && entityId in this._pending) {
        return this._pending[entityId];
      }
      const raw = this._readState(entityId, null);
      if (raw !== null) {
        const n = toNumber(raw);
        if (n !== null) return n;
      }
      return toNumber(fallback);
    }

    _handleClick(e) {
      const target = e.target.closest("[data-action]");
      if (!target || !this._hass || !this._entityId) return;

      const action = target.dataset.action;
      if (action === "toggle-pref") {
        e.stopPropagation();
        const key = target.dataset.key;
        const prefs = getEffectivePrefs(this._entityId, this._config);
        const local = readLocalPrefs(this._entityId);
        local[key] = !prefs[key];
        writeLocalPrefs(this._entityId, local);
      } else if (action === "reset-prefs") {
        e.stopPropagation();
        writeLocalPrefs(this._entityId, {});
      } else if (action === "toggle-customize-inline") {
        e.stopPropagation();
        const open = this.toggleCustomize();
        if (open && this.getAttribute("surface") === "more-info") {
          requestAnimationFrame(() => {
            this.shadowRoot
              .querySelector(".drawer")
              ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
          });
        }
      } else if (action === "close-drawer") {
        e.stopPropagation();
        this._customizeOpen = false;
        this._render(true);
        this.dispatchEvent(
          new CustomEvent("resideo-customize-closed", { bubbles: true, composed: true })
        );
      } else if (action === "toggle-switch") {
        e.stopPropagation();
        const switchId = target.dataset.entity;
        if (!switchId) return;
        const curState =
          switchId in this._pending
            ? Boolean(this._pending[switchId])
            : this._hass.states?.[switchId]?.state === "on";
        const next = !curState;
        this._setPending(switchId, next, 1800);
        this._render(true);
        this._hass.callService("switch", next ? "turn_on" : "turn_off", {
          entity_id: switchId,
        });
      } else if (action === "set-priority-mode") {
        e.stopPropagation();
        const mode = target.dataset.mode;
        const selectId = target.dataset.entity;
        if (!mode || !selectId) return;
        this._setPending(selectId, mode, 2000);
        this._render(true);
        this._hass.callService("select", "select_option", {
          entity_id: selectId,
          option: mode,
        });
      } else if (action === "toggle-rooms-tray") {
        e.stopPropagation();
        this._roomsExpanded = !this._roomsExpanded;
        this._render(true);
      } else if (action === "toggle-room-priority") {
        e.stopPropagation();
        if (target.dataset.onlySelected === "true") return;
        const switchId = target.dataset.entity;
        if (!switchId) return;
        const curSelected =
          switchId in this._pending
            ? Boolean(this._pending[switchId])
            : this._hass.states?.[switchId]?.state === "on";
        const next = !curSelected;
        this._setPending(switchId, next, 2000);
        const modeSelectId = target.dataset.modeEntity;
        if (modeSelectId) {
          this._setPending(modeSelectId, "PickARoom", 2000);
        }
        this._render(true);
        this._hass.callService("switch", next ? "turn_on" : "turn_off", {
          entity_id: switchId,
        });
      } else if (action === "resume-schedule") {
        e.stopPropagation();
        this._setPending(`${this._entityId}:hold`, "NoHold", 1800);
        this._render(true);
        this._hass.callService("climate", "set_preset_mode", {
          entity_id: this._entityId,
          preset_mode: "none",
        });
      } else if (action === "step-number") {
        e.stopPropagation();
        const numId = target.dataset.entity;
        const delta = Number(target.dataset.delta);
        if (!numId || !Number.isFinite(delta)) return;
        const st = this._hass.states?.[numId];
        const min = toNumber(st?.attributes?.min) ?? 10;
        const max = toNumber(st?.attributes?.max) ?? 90;
        const current = this._readNum(numId, st?.state);
        if (current === null) return;
        const nextVal = Math.max(min, Math.min(max, current + delta));
        if (nextVal === current) return;
        this._setPending(numId, nextVal, 1500);
        this._render(true);
        this._hass.callService("number", "set_value", {
          entity_id: numId,
          value: nextVal,
        });
      } else if (action === "more-info") {
        e.stopPropagation();
        fireMoreInfo(this, target.dataset.entity);
      }
    }

    _collectModel() {
      const st = this._hass?.states?.[this._entityId];
      if (!st) return null;

      const attrs = st.attributes || {};
      const related = attrs.related_entities || {};
      const prefs = getEffectivePrefs(this._entityId, this._config);

      // Running mode & staging
      const equipmentStatus = this._readState(related.equipment_status, null);
      const emHeatSwitchId = related.emergency_heat || null;
      const emHeatEntity = emHeatSwitchId ? this._hass.states?.[emHeatSwitchId] : null;
      const emHeatOn = emHeatSwitchId
        ? emHeatSwitchId in this._pending
          ? Boolean(this._pending[emHeatSwitchId])
          : emHeatEntity?.state === "on"
        : Boolean(attrs.emergency_heat_active);

      const runningMode =
        attrs.running_mode ||
        (equipmentStatus === "Heat"
          ? emHeatOn
            ? "Emergency Heat"
            : "Heating"
          : equipmentStatus === "Cool"
            ? "Cooling"
            : attrs.hvac_action === "fan"
              ? "Fan Running"
              : st.state === "off"
                ? "Off"
                : "Idle");

      const currentStage = this._readNum(related.current_stage, attrs.current_stage) ?? 0;
      const demand = this._readNum(related.demand, attrs.demand);
      const heatStages = toNumber(attrs.heating_stages) ?? 2;
      const coolStages = toNumber(attrs.cooling_stages) ?? 2;
      const stagesOn = Array.isArray(attrs.stages_on) ? attrs.stages_on : [];
      const emHeatSupported =
        Boolean(emHeatEntity) || Boolean(attrs.emergency_heat_supported);

      const backupHeatEntity = related.backup_heat_active
        ? this._hass.states?.[related.backup_heat_active]
        : null;
      const backupHeatActive =
        backupHeatEntity && isValidState(backupHeatEntity)
          ? backupHeatEntity.state === "on"
          : Boolean(attrs.backup_heat_active);

      const setpointStatusKey = `${this._entityId}:hold`;
      const setpointStatus =
        setpointStatusKey in this._pending
          ? this._pending[setpointStatusKey]
          : this._readState(related.setpoint_status, attrs.setpoint_status);

      const priorityModeSelectId = related.priority_mode_select || null;
      const priorityMode = priorityModeSelectId
        ? priorityModeSelectId in this._pending
          ? this._pending[priorityModeSelectId]
          : this._readState(priorityModeSelectId, attrs.priority_mode)
        : attrs.priority_mode || null;

      const rawRooms = Array.isArray(attrs.priority_rooms) ? attrs.priority_rooms : [];
      const priorityRooms = rawRooms.map((room) => {
        const sw = room.switch_entity || null;
        const selected = sw
          ? sw in this._pending
            ? Boolean(this._pending[sw])
            : this._hass.states?.[sw]
              ? this._hass.states[sw].state === "on"
              : Boolean(room.selected)
          : Boolean(room.selected);
        const temp = this._readNum(room.temp_entity, room.temperature);
        const occupied = room.occupancy_entity
          ? this._readState(room.occupancy_entity) === "on"
          : false;
        return {
          id: room.id,
          name: room.name || `Room ${room.id}`,
          selected,
          temperature: temp,
          occupied,
          switchEntity: sw,
        };
      });

      const scheduleSwitchId = related.schedule || null;
      const scheduleOn = scheduleSwitchId
        ? scheduleSwitchId in this._pending
          ? Boolean(this._pending[scheduleSwitchId])
          : this._hass.states?.[scheduleSwitchId]?.state === "on"
        : Boolean(attrs.schedule_enabled);
      const schedulePeriod = this._readState(
        related.schedule_period,
        attrs.schedule_period
      );

      const feelsLikeSwitchId = related.feels_like || null;
      const feelsLikeOn = feelsLikeSwitchId
        ? feelsLikeSwitchId in this._pending
          ? Boolean(this._pending[feelsLikeSwitchId])
          : this._hass.states?.[feelsLikeSwitchId]?.state === "on"
        : Boolean(attrs.feels_like_enabled);

      const adaptiveRecoverySwitchId = related.adaptive_recovery || null;
      const adaptiveRecoveryOn = adaptiveRecoverySwitchId
        ? adaptiveRecoverySwitchId in this._pending
          ? Boolean(this._pending[adaptiveRecoverySwitchId])
          : this._hass.states?.[adaptiveRecoverySwitchId]?.state === "on"
        : Boolean(attrs.adaptive_recovery_enabled);
      const adaptiveRecoveryActive = related.adaptive_recovery_active
        ? this._readState(related.adaptive_recovery_active) === "on"
        : Boolean(attrs.adaptive_recovery_active);

      const filterDays = this._readNum(
        related.air_filter_remaining,
        attrs.air_filter_remaining_days
      );
      const filterAlert = related.air_filter
        ? this._readState(related.air_filter) === "on"
        : Boolean(attrs.air_filter_alert);
      const hasFault = related.fault
        ? this._readState(related.fault) === "on"
        : Boolean(attrs.has_fault);
      const faultCount = this._readNum(related.fault_count, attrs.fault_count);

      const humidRunning = related.humidifier_running
        ? this._readState(related.humidifier_running) === "on"
        : Boolean(attrs.humidifier_running);
      const dehumRunning = related.dehumidifier_running
        ? this._readState(related.dehumidifier_running) === "on"
        : Boolean(attrs.dehumidifier_running);

      const humId = related.humidifier_setpoint || null;
      const dehumId = related.dehumidifier_setpoint || null;
      const humStateObj = humId ? this._hass.states?.[humId] : null;
      const dehumStateObj = dehumId ? this._hass.states?.[dehumId] : null;
      const humTarget = humId ? this._readNum(humId, attrs.humidifier_setpoint) : toNumber(attrs.humidifier_setpoint);
      const dehumTarget = dehumId ? this._readNum(dehumId, attrs.dehumidifier_setpoint) : toNumber(attrs.dehumidifier_setpoint);

      const humMin = toNumber(humStateObj?.attributes?.min) ?? 10;
      const humMax = toNumber(humStateObj?.attributes?.max) ?? 90;
      const humStep = toNumber(humStateObj?.attributes?.step) ?? 5;
      const dehumMin = toNumber(dehumStateObj?.attributes?.min) ?? 10;
      const dehumMax = toNumber(dehumStateObj?.attributes?.max) ?? 90;
      const dehumStep = toNumber(dehumStateObj?.attributes?.step) ?? 5;

      const humQuality = this._readState(
        related.humidity_quality,
        attrs.humidity_quality
      );

      const dischargeTemp = this._readNum(
        related.discharge_temperature,
        attrs.discharge_temperature
      );
      const returnTemp = this._readNum(
        related.return_temperature,
        attrs.return_temperature
      );
      const deltaTemp = this._readNum(
        related.duct_temperature_delta,
        attrs.duct_temperature_delta
      );
      const tempUnit =
        this._hass.states?.[related.discharge_temperature]?.attributes
          ?.unit_of_measurement ||
        attrs.temperature_unit ||
        "°F";

      const co2 = this._readNum(related.co2, attrs.co2);
      const voc = this._readNum(related.tvoc, attrs.tvoc);
      const co2Quality = this._readState(related.co2_quality, attrs.co2_quality);
      const vocQuality = this._readState(related.voc_quality, attrs.voc_quality);

      return {
        state: st.state,
        currentHumidity: toNumber(attrs.current_humidity),
        prefs,
        related,
        runningMode,
        currentStage,
        demand,
        heatStages,
        coolStages,
        heatingSystem: attrs.heating_system,
        stagesOn,
        hasAuxStage:
          emHeatSupported ||
          (attrs.heating_system === "CompressorHeat" && heatStages > coolStages),
        emHeatSupported,
        emHeatSwitchId,
        emHeatOn,
        backupHeatActive,
        setpointStatus,
        priorityModeSelectId,
        priorityMode,
        priorityRooms,
        scheduleSwitchId,
        scheduleOn,
        schedulePeriod,
        feelsLikeSwitchId,
        feelsLikeOn,
        adaptiveRecoverySwitchId,
        adaptiveRecoveryOn,
        adaptiveRecoveryActive,
        filterDays,
        filterAlert,
        hasFault,
        faultCount,
        humidRunning,
        dehumRunning,
        humId,
        humTarget,
        humMin,
        humMax,
        humStep,
        dehumId,
        dehumTarget,
        dehumMin,
        dehumMax,
        dehumStep,
        humQuality,
        dischargeTemp,
        returnTemp,
        deltaTemp,
        tempUnit,
        co2,
        voc,
        co2Quality,
        vocQuality,
      };
    }

    _signature(model) {
      if (!model) return "empty";
      return JSON.stringify({
        surface: this.getAttribute("surface") || "",
        open: this._customizeOpen,
        roomsExpanded: this._roomsExpanded,
        state: model.state,
        prefs: model.prefs,
        runningMode: model.runningMode,
        stage: model.currentStage,
        stagesOn: model.stagesOn,
        demand: model.demand,
        backup: model.backupHeatActive,
        emOn: model.emHeatOn,
        hold: model.setpointStatus,
        pmode: model.priorityMode,
        prooms: model.priorityRooms,
        schedOn: model.scheduleOn,
        schedPer: model.schedulePeriod,
        feels: model.feelsLikeOn,
        adpOn: model.adaptiveRecoveryOn,
        adpAct: model.adaptiveRecoveryActive,
        filtD: model.filterDays,
        filtA: model.filterAlert,
        fault: model.hasFault,
        faultC: model.faultCount,
        hr: model.humidRunning,
        dr: model.dehumRunning,
        rh: model.currentHumidity,
        hq: model.humQuality,
        ht: model.humTarget,
        dt: model.dehumTarget,
        dis: model.dischargeTemp,
        ret: model.returnTemp,
        dlt: model.deltaTemp,
        co2: model.co2,
        voc: model.voc,
        co2q: model.co2Quality,
        vocq: model.vocQuality,
      });
    }

    _render(force) {
      if (!this._hass || !this._entityId) return;
      const model = this._collectModel();
      const sig = this._signature(model);
      if (!force && sig === this._lastSig) return;
      this._lastSig = sig;

      if (!model) {
        this.shadowRoot.innerHTML = "";
        return;
      }

      const isMoreInfo = this.getAttribute("surface") === "more-info";
      const parts = [];
      if (isMoreInfo) {
        parts.push(`
          <div class="flyout-bar">
            <span class="flyout-title">System &amp; Telemetry</span>
            <button
              type="button"
              class="customize-pill"
              aria-expanded="${this._customizeOpen ? "true" : "false"}"
              data-action="toggle-customize-inline"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="${COG_ICON_PATH}"></path></svg>
              <span>Customize</span>
            </button>
          </div>
        `);
      }
      if (this._customizeOpen) {
        parts.push(this._renderDrawer(model.prefs));
      }
      if (model.prefs.show_hvac_status) {
        parts.push(this._renderHvacStatus(model));
      }
      if (
        model.prefs.show_room_priority &&
        (model.priorityModeSelectId || model.priorityRooms.length > 0)
      ) {
        parts.push(this._renderRoomPriority(model));
      }
      if (model.prefs.show_schedule_control && model.scheduleSwitchId) {
        parts.push(this._renderScheduleControl(model));
      }
      if (model.prefs.show_emergency_heat && model.emHeatSupported && model.emHeatSwitchId) {
        parts.push(this._renderEmergencyHeat(model));
      }
      if (
        model.prefs.show_comfort_options &&
        (model.feelsLikeSwitchId || model.adaptiveRecoverySwitchId)
      ) {
        parts.push(this._renderComfortOptions(model));
      }
      if (
        model.prefs.show_humidity_controls &&
        (model.humTarget !== null || model.dehumTarget !== null)
      ) {
        parts.push(this._renderHumidity(model));
      }
      if (
        model.prefs.show_duct_temps &&
        (model.dischargeTemp !== null || model.returnTemp !== null)
      ) {
        parts.push(this._renderDuctTemps(model));
      }
      if (
        model.prefs.show_air_quality &&
        (model.co2 !== null || model.voc !== null)
      ) {
        parts.push(this._renderAirQuality(model));
      }

      const isEmpty = parts.length === 0;
      this.shadowRoot.innerHTML = `
        <style>${EXTENSIONS_STYLES}</style>
        <div class="ext-root${isEmpty ? " empty" : ""}">
          ${parts.join("")}
        </div>
      `;
    }

    _renderDrawer(prefs) {
      const rows = SECTION_META.map(
        ({ key, label, desc }) => `
          <div class="drawer-row">
            <div class="drawer-row-text">
              <span class="drawer-row-label">${escapeHtml(label)}</span>
              <span class="drawer-row-desc">${escapeHtml(desc)}</span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked="${prefs[key] ? "true" : "false"}"
              aria-label="${escapeHtml(label)}"
              class="r-switch"
              data-action="toggle-pref"
              data-key="${key}"
            >
              <span class="r-switch-track"><span class="r-switch-thumb"></span></span>
            </button>
          </div>
        `
      ).join("");

      return `
        <div class="drawer">
          <div class="drawer-header">
            <span class="drawer-title">Customize Thermostat Card</span>
            <div class="drawer-actions">
              <button type="button" class="link-btn" data-action="reset-prefs">Reset</button>
              <button type="button" class="link-btn" data-action="close-drawer">Done</button>
            </div>
          </div>
          ${rows}
        </div>
      `;
    }

    _renderStagePills(model) {
      const isCooling = model.runningMode === "Cooling";
      const isHeating =
        model.runningMode === "Heating" || model.runningMode === "Emergency Heat";
      const isCompressorHeat = model.heatingSystem === "CompressorHeat";

      const compCount = isCooling
        ? model.coolStages
        : isCompressorHeat && model.hasAuxStage && model.coolStages > 0
          ? model.coolStages
          : model.heatStages;

      const pills = [];
      for (let i = 0; i < compCount; i += 1) {
        const active =
          (isCooling || (isHeating && model.runningMode !== "Emergency Heat")) &&
          (Boolean(model.stagesOn[i]) || model.currentStage >= i + 1);
        const cls = active ? (isCooling ? "on-cool" : "on-heat") : "";
        pills.push(`<span class="stage-pill ${cls}">S${i + 1}</span>`);
      }
      if (model.hasAuxStage) {
        const cls = model.backupHeatActive ? "on-aux" : "";
        pills.push(`<span class="stage-pill ${cls}">AUX</span>`);
      }
      return `<div class="stage-bar" aria-label="HVAC Stages">${pills.join("")}</div>`;
    }

    _renderHvacStatus(model) {
      let dotCls = "";
      if (model.runningMode === "Heating") dotCls = "heat";
      else if (model.runningMode === "Emergency Heat") dotCls = "emergency";
      else if (model.runningMode === "Cooling") dotCls = "cool";
      else if (model.runningMode === "Fan Running") dotCls = "fan";

      let stageText = "Stage 0";
      if (model.runningMode === "Heating" || model.runningMode === "Emergency Heat") {
        stageText =
          model.currentStage > 0
            ? `Stage ${model.currentStage}/${model.heatStages}`
            : "Stage 0";
      } else if (model.runningMode === "Cooling") {
        stageText =
          model.currentStage > 0
            ? `Stage ${model.currentStage}/${model.coolStages}`
            : "Stage 0";
      }

      const demandHtml =
        model.demand !== null && model.demand > 0
          ? `<span class="demand-chip tnums">${model.demand}%</span>`
          : "";

      const holdLabel =
        model.setpointStatus && model.setpointStatus !== "NoHold"
          ? formatCamelLabel(model.setpointStatus)
          : "";

      const modifiers = [];
      if (model.emHeatOn) {
        modifiers.push(`<span class="chip chip-warn">Emergency Heat Armed</span>`);
      }
      if (holdLabel) {
        modifiers.push(`<span class="chip">${escapeHtml(holdLabel)}</span>`);
      }
      if (model.humidRunning) {
        modifiers.push(
          `<span class="chip chip-info"><ha-icon icon="mdi:air-humidifier"></ha-icon>Humidifying</span>`
        );
      }
      if (model.dehumRunning) {
        modifiers.push(
          `<span class="chip chip-warn"><ha-icon icon="mdi:air-humidifier-off"></ha-icon>Dehumidifying</span>`
        );
      }
      if (model.hasFault || (model.faultCount !== null && model.faultCount > 0)) {
        const faultEid = model.related.fault || model.related.fault_count || this._entityId;
        const faultLbl =
          model.faultCount !== null && model.faultCount > 0
            ? `Fault (${model.faultCount})`
            : "Fault";
        modifiers.push(
          `<span class="chip chip-bad" data-action="more-info" data-entity="${escapeHtml(faultEid)}"><ha-icon icon="mdi:alert-circle-outline"></ha-icon>${escapeHtml(faultLbl)}</span>`
        );
      }
      if (model.filterAlert || (model.filterDays !== null && model.filterDays <= 14)) {
        const filterEid =
          model.related.air_filter_remaining || model.related.air_filter || this._entityId;
        const filterLbl =
          model.filterDays !== null ? `Filter: ${Math.round(model.filterDays)}d` : "Replace Filter";
        modifiers.push(
          `<span class="chip chip-warn" data-action="more-info" data-entity="${escapeHtml(filterEid)}"><ha-icon icon="mdi:air-filter"></ha-icon>${escapeHtml(filterLbl)}</span>`
        );
      }

      const backupBadge = model.backupHeatActive
        ? `<span class="chip chip-backup-active"><ha-icon icon="mdi:fire-alert"></ha-icon>Backup Heat: ACTIVE</span>`
        : `<span class="chip chip-backup-inactive">Backup Heat: Inactive</span>`;

      const statusEntity = model.related.hvac_status_summary || this._entityId;

      return `
        <div class="tile tile-clickable" data-action="more-info" data-entity="${escapeHtml(statusEntity)}">
          <div class="status-top">
            <div class="status-left">
              <span class="status-dot ${dotCls}"></span>
              <span class="status-primary tnums">${escapeHtml(model.runningMode)} · ${escapeHtml(stageText)}</span>
              ${demandHtml}
            </div>
            ${this._renderStagePills(model)}
          </div>
          <div class="status-bottom">
            <div class="meta-badges">${modifiers.join("")}</div>
            ${backupBadge}
          </div>
        </div>
      `;
    }

    _renderRoomPriority(model) {
      const isFollowMe = model.priorityMode === "FollowMe";
      const isPickRoom = !isFollowMe;
      const rooms = model.priorityRooms;
      const selectedCount = rooms.filter((r) => r.selected).length;
      const totalRooms = rooms.length;
      const countText = isFollowMe
        ? "Motion"
        : totalRooms > 0
          ? `${selectedCount}/${totalRooms}`
          : "Rooms";

      const trayHtml =
        this._roomsExpanded && totalRooms > 0
          ? `
            <div class="room-tray">
              ${rooms
                .map((room) => {
                  const isOnlySelected = room.selected && selectedCount <= 1;
                  const tempHtml =
                    room.temperature !== null
                      ? `<span class="room-chip-temp tnums">${Math.round(room.temperature)}°</span>`
                      : "";
                  const occHtml = room.occupied ? `<span class="occ-dot" title="Occupied"></span>` : "";
                  return `
                    <button
                      type="button"
                      class="room-chip"
                      data-action="toggle-room-priority"
                      data-entity="${escapeHtml(room.switchEntity || "")}"
                      data-mode-entity="${escapeHtml(model.priorityModeSelectId || "")}"
                      data-selected="${room.selected ? "true" : "false"}"
                      data-only-selected="${isOnlySelected ? "true" : "false"}"
                      ${isOnlySelected ? 'aria-disabled="true" title="At least one room must remain active"' : ""}
                    >
                      ${occHtml}
                      <span>${escapeHtml(room.name)}</span>
                      ${tempHtml}
                    </button>
                  `;
                })
                .join("")}
            </div>
          `
          : "";

      return `
        <div class="tile prio-tile">
          <div class="prio-bar">
            <div class="prio-seg" role="group" aria-label="Room priority mode">
              <button
                type="button"
                class="prio-seg-btn"
                aria-pressed="${isPickRoom ? "true" : "false"}"
                data-action="set-priority-mode"
                data-mode="PickARoom"
                data-entity="${escapeHtml(model.priorityModeSelectId || "")}"
              >Pick a Room</button>
              <button
                type="button"
                class="prio-seg-btn"
                aria-pressed="${isFollowMe ? "true" : "false"}"
                data-action="set-priority-mode"
                data-mode="FollowMe"
                data-entity="${escapeHtml(model.priorityModeSelectId || "")}"
              >Follow Me</button>
            </div>
            ${
              totalRooms > 0
                ? `<button
                    type="button"
                    class="prio-count-btn tnums"
                    aria-expanded="${this._roomsExpanded ? "true" : "false"}"
                    data-action="toggle-rooms-tray"
                    title="Select rooms for priority averaging"
                  >
                    <span>${escapeHtml(countText)}</span>
                    <ha-icon icon="${this._roomsExpanded ? "mdi:chevron-up" : "mdi:chevron-down"}"></ha-icon>
                  </button>`
                : ""
            }
          </div>
          ${trayHtml}
        </div>
      `;
    }

    _renderScheduleControl(model) {
      const hasHold =
        model.scheduleOn &&
        Boolean(model.setpointStatus) &&
        model.setpointStatus !== "NoHold";
      const periodLbl = model.schedulePeriod ? formatCamelLabel(model.schedulePeriod) : "";
      let sub;
      if (!model.scheduleOn) {
        sub = "Off · Permanent Hold";
      } else if (hasHold) {
        const holdShort =
          model.setpointStatus === "TemporaryHold"
            ? "Temp Hold"
            : formatCamelLabel(model.setpointStatus);
        sub = periodLbl ? `${holdShort} · ${periodLbl}` : holdShort;
      } else {
        sub = periodLbl ? `Active · ${periodLbl} Period` : "Active · Following Schedule";
      }

      return `
        <div class="tile sched-row">
          <div class="sched-left">
            <div class="icon-badge${model.scheduleOn ? " info" : ""}">
              <ha-icon icon="${model.scheduleOn ? "mdi:calendar-check" : "mdi:calendar-remove"}"></ha-icon>
            </div>
            <div class="sched-text">
              <div class="sched-title">Schedule</div>
              <div class="sched-sub">${escapeHtml(sub)}</div>
            </div>
          </div>
          <div class="sched-actions">
            ${
              hasHold
                ? `<button type="button" class="resume-btn" data-action="resume-schedule">Resume</button>`
                : ""
            }
            <button
              type="button"
              role="switch"
              aria-checked="${model.scheduleOn ? "true" : "false"}"
              aria-label="Schedule"
              class="r-switch"
              data-action="toggle-switch"
              data-entity="${escapeHtml(model.scheduleSwitchId)}"
            >
              <span class="r-switch-track"><span class="r-switch-thumb"></span></span>
            </button>
          </div>
        </div>
      `;
    }

    _renderComfortOptions(model) {
      const pills = [];
      if (model.feelsLikeSwitchId) {
        pills.push(`
          <button
            type="button"
            class="tile comfort-pill${model.feelsLikeOn ? " on" : ""}"
            aria-pressed="${model.feelsLikeOn ? "true" : "false"}"
            data-action="toggle-switch"
            data-entity="${escapeHtml(model.feelsLikeSwitchId)}"
          >
            <span class="comfort-icon"><ha-icon icon="mdi:thermometer-lines"></ha-icon></span>
            <span class="comfort-text">
              <div class="comfort-lbl">Feels Like</div>
              <div class="comfort-sub">${model.feelsLikeOn ? "On" : "Off"}</div>
            </span>
          </button>
        `);
      }
      if (model.adaptiveRecoverySwitchId) {
        const cls = model.adaptiveRecoveryActive
          ? " precond"
          : model.adaptiveRecoveryOn
            ? " on"
            : "";
        const sub = model.adaptiveRecoveryActive
          ? "Pre-conditioning"
          : model.adaptiveRecoveryOn
            ? "On"
            : "Off";
        pills.push(`
          <button
            type="button"
            class="tile comfort-pill${cls}"
            aria-pressed="${model.adaptiveRecoveryOn ? "true" : "false"}"
            data-action="toggle-switch"
            data-entity="${escapeHtml(model.adaptiveRecoverySwitchId)}"
          >
            <span class="comfort-icon"><ha-icon icon="mdi:autorenew"></ha-icon></span>
            <span class="comfort-text">
              <div class="comfort-lbl">Adaptive Recovery</div>
              <div class="comfort-sub">${sub}</div>
            </span>
          </button>
        `);
      }

      return `<div class="${pills.length > 1 ? "grid-2" : "grid-1"}">${pills.join("")}</div>`;
    }

    _renderEmergencyHeat(model) {
      const sub = model.emHeatOn
        ? "ACTIVE — Compressor locked out"
        : "Gas backup furnace only";
      return `
        <div
          class="tile emheat-row${model.emHeatOn ? " tile-warning" : ""}"
          data-action="toggle-switch"
          data-entity="${escapeHtml(model.emHeatSwitchId)}"
        >
          <div class="emheat-left">
            <div class="icon-badge${model.emHeatOn ? " active" : ""}">
              <ha-icon icon="${model.emHeatOn ? "mdi:fire-alert" : "mdi:radiator"}"></ha-icon>
            </div>
            <div>
              <div class="emheat-title">Emergency Heat</div>
              <div class="emheat-sub">${escapeHtml(sub)}</div>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked="${model.emHeatOn ? "true" : "false"}"
            aria-label="Emergency Heat"
            class="r-switch warn"
            data-action="toggle-switch"
            data-entity="${escapeHtml(model.emHeatSwitchId)}"
          >
            <span class="r-switch-track"><span class="r-switch-thumb"></span></span>
          </button>
        </div>
      `;
    }

    _renderHumidityTile(cfg) {
      const val = cfg.value;
      const pct = Math.max(0, Math.min(100, val));
      const canControl = Boolean(cfg.entityId);
      return `
        <div class="tile hum-tile">
          <div class="hum-label">
            <ha-icon icon="${cfg.icon}"></ha-icon>
            <span>${cfg.label}</span>
          </div>
          <div class="hum-controls">
            <button
              type="button"
              class="step-btn"
              aria-label="Decrease ${cfg.label} setpoint"
              data-action="step-number"
              data-entity="${escapeHtml(cfg.entityId || "")}"
              data-delta="-${cfg.step}"
              ${!canControl || val <= cfg.min ? "disabled" : ""}
            >−</button>
            <span class="hum-val tnums">${val}%</span>
            <button
              type="button"
              class="step-btn"
              aria-label="Increase ${cfg.label} setpoint"
              data-action="step-number"
              data-entity="${escapeHtml(cfg.entityId || "")}"
              data-delta="${cfg.step}"
              ${!canControl || val >= cfg.max ? "disabled" : ""}
            >+</button>
          </div>
          <div class="hum-bar-track">
            <div class="hum-bar-fill ${cfg.barCls}" style="width: ${pct}%"></div>
          </div>
        </div>
      `;
    }

    _renderHumidity(model) {
      const tiles = [];
      if (model.humTarget !== null) {
        tiles.push(
          this._renderHumidityTile({
            label: "Humidify",
            icon: "mdi:water-percent",
            entityId: model.humId,
            value: model.humTarget,
            min: model.humMin,
            max: model.humMax,
            step: model.humStep,
            barCls: "humidify",
          })
        );
      }
      if (model.dehumTarget !== null) {
        tiles.push(
          this._renderHumidityTile({
            label: "Dehumidify",
            icon: "mdi:water-off-outline",
            entityId: model.dehumId,
            value: model.dehumTarget,
            min: model.dehumMin,
            max: model.dehumMax,
            step: model.dehumStep,
            barCls: "dehumidify",
          })
        );
      }

      const rhBadges = [];
      if (model.currentHumidity !== null) {
        const qual = formatCamelLabel(model.humQuality);
        const tone = qualityTone(model.humQuality);
        const chipCls =
          tone === "good" ? "chip-good" : tone === "warn" ? "chip-warn" : tone === "bad" ? "chip-bad" : "";
        const txt = qual ? `${model.currentHumidity}% · ${qual}` : `${model.currentHumidity}%`;
        rhBadges.push(`<span class="chip ${chipCls} tnums">${escapeHtml(txt)}</span>`);
      }

      return `
        <div>
          <div class="section-hdr">
            <span class="section-title">Humidity Setpoints</span>
            <div class="meta-badges">${rhBadges.join("")}</div>
          </div>
          <div class="${tiles.length > 1 ? "grid-2" : "grid-1"}">
            ${tiles.join("")}
          </div>
        </div>
      `;
    }

    _renderDuctTemps(model) {
      const fmtTemp = (v) =>
        v === null ? "--" : `${v.toFixed(1)}${escapeHtml(model.tempUnit)}`;
      const delta = model.deltaTemp;
      const fmtDelta =
        delta === null
          ? "--"
          : `${delta > 0 ? "+" : ""}${delta.toFixed(1)}${escapeHtml(model.tempUnit)}`;
      const deltaCls =
        delta === null
          ? "neutral"
          : delta >= 2
            ? "heat"
            : delta <= -2
              ? "cool"
              : "neutral";

      return `
        <div>
          <div class="section-hdr">
            <span class="section-title">Duct Temperatures</span>
          </div>
          <div class="tile duct-tile">
            <div class="duct-col" data-action="more-info" data-entity="${escapeHtml(model.related.discharge_temperature || this._entityId)}">
              <span class="duct-lbl">Supply</span>
              <span class="duct-val tnums">${fmtTemp(model.dischargeTemp)}</span>
            </div>
            <div class="duct-col" data-action="more-info" data-entity="${escapeHtml(model.related.return_temperature || this._entityId)}">
              <span class="duct-lbl">Return</span>
              <span class="duct-val tnums">${fmtTemp(model.returnTemp)}</span>
            </div>
            <div class="duct-col" data-action="more-info" data-entity="${escapeHtml(model.related.duct_temperature_delta || this._entityId)}">
              <span class="duct-lbl">ΔT</span>
              <span class="duct-val tnums ${deltaCls}">${fmtDelta}</span>
            </div>
          </div>
        </div>
      `;
    }

    _renderAirQualityTile({ label, icon, value, unit, quality, entityId }) {
      const qual = formatCamelLabel(quality);
      const tone = qualityTone(quality);
      const chipCls =
        tone === "good"
          ? "chip-good"
          : tone === "warn"
            ? "chip-warn"
            : tone === "bad"
              ? "chip-bad"
              : "";
      const displayVal = value === null ? "--" : Math.round(value);
      return `
        <div class="tile tile-clickable iaq-tile" data-action="more-info" data-entity="${escapeHtml(entityId)}">
          <div class="iaq-top">
            <span class="iaq-lbl"><ha-icon icon="${icon}"></ha-icon>${label}</span>
            ${qual ? `<span class="chip ${chipCls}">${escapeHtml(qual)}</span>` : ""}
          </div>
          <div class="iaq-val tnums">
            ${displayVal}${unit ? `<span class="iaq-unit">${escapeHtml(unit)}</span>` : ""}
          </div>
        </div>
      `;
    }

    _renderAirQuality(model) {
      const tiles = [];
      if (model.co2 !== null) {
        tiles.push(
          this._renderAirQualityTile({
            label: "CO₂",
            icon: "mdi:molecule-co2",
            value: model.co2,
            unit: "ppm",
            quality: model.co2Quality,
            entityId: model.related.co2 || this._entityId,
          })
        );
      }
      if (model.voc !== null) {
        tiles.push(
          this._renderAirQualityTile({
            label: "VOC",
            icon: "mdi:molecule",
            value: model.voc,
            unit: "",
            quality: model.vocQuality,
            entityId: model.related.tvoc || this._entityId,
          })
        );
      }

      return `
        <div>
          <div class="section-hdr">
            <span class="section-title">Indoor Air Quality</span>
          </div>
          <div class="${tiles.length > 1 ? "grid-2" : "grid-1"}">
            ${tiles.join("")}
          </div>
        </div>
      `;
    }
  }

  if (!customElements.get("resideo-thermostat-extensions")) {
    customElements.define("resideo-thermostat-extensions", ResideoThermostatExtensions);
  }

  const AUGMENT_CSS = `
    :host([data-resideo-augmented]) {
      height: auto !important;
    }
    :host([data-resideo-augmented]) ha-card {
      height: auto !important;
      min-height: 100%;
      overflow: visible;
    }
    :host([data-resideo-augmented]) .title {
      padding: 8px 76px;
    }
    :host([data-resideo-augmented]) .container {
      flex: 0 0 auto;
      width: 100%;
    }
    .resideo-customize-btn {
      cursor: pointer;
      top: 0;
      border-radius: var(--ha-border-radius-pill);
      color: var(--secondary-text-color);
      position: absolute;
      inset-inline-start: initial;
      inset-inline-end: 40px;
      z-index: 2;
    }
    .resideo-customize-btn[data-active] {
      color: var(--primary-color, #03a9f4);
    }
  `;

  function syncThermostatCard(card) {
    const entityId = card?._config?.entity;
    const hass = card?.hass;
    const shadow = card?.shadowRoot;
    if (!shadow) return;

    const haCard = shadow.querySelector("ha-card");
    const shouldAugment = Boolean(haCard && isResideoEntity(hass, entityId));

    if (!shouldAugment) {
      card.removeAttribute("data-resideo-augmented");
      shadow.getElementById("resideo-augment-style")?.remove();
      shadow.querySelector(".resideo-customize-btn")?.remove();
      shadow.querySelector("resideo-thermostat-extensions")?.remove();
      return;
    }

    card.setAttribute("data-resideo-augmented", "");

    if (!shadow.getElementById("resideo-augment-style")) {
      const styleEl = document.createElement("style");
      styleEl.id = "resideo-augment-style";
      styleEl.textContent = AUGMENT_CSS;
      shadow.appendChild(styleEl);
    }

    let ext = haCard.querySelector("resideo-thermostat-extensions");
    if (!ext) {
      ext = document.createElement("resideo-thermostat-extensions");
      ext.addEventListener("resideo-customize-closed", () => {
        const btn = haCard.querySelector(".resideo-customize-btn");
        if (btn) btn.removeAttribute("data-active");
      });
      haCard.appendChild(ext);
    }

    let customBtn = haCard.querySelector(".resideo-customize-btn");
    if (!customBtn) {
      customBtn = document.createElement("ha-icon-button");
      customBtn.className = "resideo-customize-btn";
      customBtn.label = "Customize Thermostat Card";
      customBtn.title = "Customize Thermostat Card";
      customBtn.path = COG_ICON_PATH;
      customBtn.tabIndex = 0;
      customBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        const open = ext.toggleCustomize();
        customBtn.toggleAttribute("data-active", open);
      });
      haCard.appendChild(customBtn);
    }

    customBtn.toggleAttribute("data-active", Boolean(ext._customizeOpen));
    ext.entityId = entityId;
    ext.config = card._resideoCardConfig || null;
    ext.hass = hass;
  }

  function walkMountedElements(root, selector, callback) {
    if (!root) return;
    if (root.querySelectorAll) {
      root.querySelectorAll(selector).forEach((el) => callback(el));
    }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
    let node;
    while ((node = walker.nextNode())) {
      if (node.shadowRoot) {
        walkMountedElements(node.shadowRoot, selector, callback);
      }
    }
  }

  function syncMoreInfoInfo(infoEl) {
    const entityId = infoEl?.entityId;
    const hass = infoEl?.hass;
    const shadow = infoEl?.shadowRoot;
    if (!shadow) return;

    const content = shadow.querySelector(".content");
    const shouldAugment = Boolean(
      content &&
        entityId &&
        entityId.startsWith("climate.") &&
        isResideoEntity(hass, entityId)
    );

    if (!shouldAugment) {
      content?.querySelector('resideo-thermostat-extensions[surface="more-info"]')?.remove();
      return;
    }

    let ext = content.querySelector(
      'resideo-thermostat-extensions[surface="more-info"]'
    );
    if (!ext) {
      ext = document.createElement("resideo-thermostat-extensions");
      ext.setAttribute("surface", "more-info");
      content.appendChild(ext);
    }

    ext.entityId = entityId;
    ext.config = null;
    ext.hass = hass;
  }

  customElements.whenDefined("hui-thermostat-card").then(() => {
    const HuiThermostat = customElements.get("hui-thermostat-card");
    if (!HuiThermostat || HuiThermostat.prototype.__resideoPatched) return;
    HuiThermostat.prototype.__resideoPatched = true;

    const origUpdated = HuiThermostat.prototype.updated;
    HuiThermostat.prototype.updated = function (changedProps) {
      if (origUpdated) {
        origUpdated.call(this, changedProps);
      }
      syncThermostatCard(this);
    };

    const origGetCardSize = HuiThermostat.prototype.getCardSize;
    HuiThermostat.prototype.getCardSize = function () {
      const base = origGetCardSize ? origGetCardSize.call(this) : 7;
      if (!isResideoEntity(this.hass, this._config?.entity)) return base;
      return base + 6;
    };

    const origGetGridOptions = HuiThermostat.prototype.getGridOptions;
    HuiThermostat.prototype.getGridOptions = function () {
      const base = origGetGridOptions
        ? origGetGridOptions.call(this)
        : { columns: 12, rows: 5, min_columns: 6, min_rows: 2 };
      if (!isResideoEntity(this.hass, this._config?.entity)) return base;
      return {
        ...base,
        rows: (base.rows || 5) + 5,
        min_rows: Math.max(base.min_rows || 2, 6),
      };
    };

    walkMountedElements(document, "hui-thermostat-card", syncThermostatCard);
  });

  customElements.whenDefined("ha-more-info-info").then(() => {
    const HaMoreInfoInfo = customElements.get("ha-more-info-info");
    if (!HaMoreInfoInfo || HaMoreInfoInfo.prototype.__resideoPatched) return;
    HaMoreInfoInfo.prototype.__resideoPatched = true;

    const origUpdated = HaMoreInfoInfo.prototype.updated;
    HaMoreInfoInfo.prototype.updated = function (changedProps) {
      if (origUpdated) {
        origUpdated.call(this, changedProps);
      }
      syncMoreInfoInfo(this);
    };

    walkMountedElements(document, "ha-more-info-info", syncMoreInfoInfo);
  });

  // Standalone custom:resideo-thermostat-card wrapping hui-thermostat-card
  class ResideoThermostatCard extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._creating = false;
    }

    static getConfigElement() {
      return document.createElement("resideo-thermostat-card-editor");
    }

    static getStubConfig(hass) {
      let entity = "";
      if (hass?.states) {
        entity =
          Object.keys(hass.states).find(
            (id) =>
              id.startsWith("climate.") &&
              hass.states[id]?.attributes?.integration === "resideo"
          ) ||
          Object.keys(hass.states).find((id) => id.startsWith("climate.")) ||
          "";
      }
      return {
        entity,
        ...DEFAULT_SECTIONS,
      };
    }

    setConfig(config) {
      if (!config || !config.entity) {
        throw new Error("Please specify a Resideo climate entity.");
      }
      this._config = {
        ...DEFAULT_SECTIONS,
        ...config,
      };
      this._applyInnerConfig();
    }

    set hass(hass) {
      this._hass = hass;
      if (this._innerCard) {
        this._innerCard._resideoCardConfig = this._config;
        this._innerCard.hass = hass;
      }
    }

    connectedCallback() {
      this._ensureInnerCard();
    }

    getCardSize() {
      return this._innerCard?.getCardSize ? this._innerCard.getCardSize() : 13;
    }

    getGridOptions() {
      return this._innerCard?.getGridOptions
        ? this._innerCard.getGridOptions()
        : { columns: 12, rows: 10, min_columns: 6, min_rows: 6 };
    }

    _innerThermostatConfig() {
      return {
        type: "thermostat",
        entity: this._config.entity,
        name: this._config.title || this._config.name,
        theme: this._config.theme,
        show_current_as_primary: this._config.show_current_as_primary ?? true,
        features: this._config.features ?? [
          { type: "climate-hvac-modes" },
          { type: "climate-fan-modes", style: "dropdown" },
        ],
      };
    }

    _applyInnerConfig() {
      if (!this._innerCard || !this._config) return;
      this._innerCard._resideoCardConfig = this._config;
      this._innerCard.setConfig(this._innerThermostatConfig());
      if (this._hass) {
        this._innerCard.hass = this._hass;
      }
    }

    async _ensureInnerCard() {
      if (this._innerCard || this._creating || !this._config) return;
      this._creating = true;
      try {
        const helpers = window.loadCardHelpers
          ? await window.loadCardHelpers()
          : window.cardHelpers;
        let cardEl;
        if (helpers?.createCardElement) {
          cardEl = await helpers.createCardElement(this._innerThermostatConfig());
        } else {
          cardEl = document.createElement("hui-thermostat-card");
          cardEl.setConfig(this._innerThermostatConfig());
        }
        this._innerCard = cardEl;
        this._applyInnerConfig();
        this.shadowRoot.innerHTML = `<style>:host { display: block; }</style>`;
        this.shadowRoot.appendChild(cardEl);
      } finally {
        this._creating = false;
      }
    }
  }

  class ResideoThermostatCardEditor extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this.shadowRoot.addEventListener("change", (e) => this._handleChange(e));
      this.shadowRoot.addEventListener("click", (e) => this._handleClick(e));
    }

    setConfig(config) {
      this._config = { ...DEFAULT_SECTIONS, ...(config || {}) };
      this._render();
    }

    set hass(hass) {
      const hadHass = Boolean(this._hass);
      this._hass = hass;
      if (!hadHass) {
        this._render();
      }
    }

    _emitConfig(next) {
      this._config = next;
      this.dispatchEvent(
        new CustomEvent("config-changed", {
          detail: { config: next },
          bubbles: true,
          composed: true,
        })
      );
      this._render();
    }

    _handleChange(e) {
      if (!this._config) return;
      const name = e.target?.name;
      if (!name) return;
      const val = e.target.value;
      const next = { ...this._config };
      if (name === "title" && !val) {
        delete next.title;
      } else {
        next[name] = val;
      }
      this._emitConfig(next);
    }

    _handleClick(e) {
      const btn = e.target.closest("[data-editor-toggle]");
      if (!btn || !this._config) return;
      const key = btn.dataset.editorToggle;
      const nextVal = !(this._config[key] !== false);
      const next = { ...this._config, [key]: nextVal };
      if (this._config.entity) {
        const local = readLocalPrefs(this._config.entity);
        if (key in local) {
          local[key] = nextVal;
          writeLocalPrefs(this._config.entity, local);
        }
      }
      this._emitConfig(next);
    }

    _render() {
      if (!this._config) return;
      const entities = Object.keys(this._hass?.states || {})
        .filter((id) => id.startsWith("climate."))
        .sort((a, b) => {
          const aRes = isResideoEntity(this._hass, a) ? 0 : 1;
          const bRes = isResideoEntity(this._hass, b) ? 0 : 1;
          return aRes - bRes || a.localeCompare(b);
        });

      const optionsHtml = entities
        .map((id) => {
          const fn = this._hass.states[id]?.attributes?.friendly_name || id;
          const tag = isResideoEntity(this._hass, id) ? " (Resideo)" : "";
          const sel = this._config.entity === id ? "selected" : "";
          return `<option value="${escapeHtml(id)}" ${sel}>${escapeHtml(fn)}${tag}</option>`;
        })
        .join("");

      const toggleRows = SECTION_META.map(
        ({ key, label, desc }) => `
          <div class="row">
            <div>
              <div class="lbl">${escapeHtml(label)}</div>
              <div class="desc">${escapeHtml(desc)}</div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked="${this._config[key] !== false ? "true" : "false"}"
              class="r-switch"
              data-editor-toggle="${key}"
            >
              <span class="r-switch-track"><span class="r-switch-thumb"></span></span>
            </button>
          </div>
        `
      ).join("");

      this.shadowRoot.innerHTML = `
        <style>
          :host { display: block; font-family: var(--paper-font-body1_-_font-family, inherit); }
          .editor { display: flex; flex-direction: column; gap: 12px; padding: 4px 0; }
          .field { display: flex; flex-direction: column; gap: 6px; }
          .field label { font-size: 12px; font-weight: 600; color: var(--secondary-text-color); }
          select, input {
            width: 100%;
            box-sizing: border-box;
            padding: 10px 12px;
            border-radius: 8px;
            border: 1px solid var(--divider-color, #666);
            background: var(--card-background-color, transparent);
            color: var(--primary-text-color);
            font: inherit;
          }
          .section-title {
            font-size: 12px;
            font-weight: 600;
            text-transform: uppercase;
            letter-spacing: 0.04em;
            color: var(--secondary-text-color);
            margin-top: 4px;
          }
          .row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            padding: 8px 0;
            border-bottom: 1px solid color-mix(in srgb, var(--divider-color, #888) 25%, transparent);
          }
          .lbl { font-size: 14px; font-weight: 500; color: var(--primary-text-color); }
          .desc { font-size: 12px; color: var(--secondary-text-color); }
          .r-switch {
            position: relative;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 48px;
            height: 40px;
            background: transparent;
            border: none;
            padding: 0;
            cursor: pointer;
          }
          .r-switch-track {
            position: relative;
            width: 40px;
            height: 22px;
            border-radius: 11px;
            background: color-mix(in srgb, var(--secondary-text-color) 35%, transparent);
            transition: background-color 0.18s ease;
          }
          .r-switch[aria-checked="true"] .r-switch-track {
            background: var(--primary-color, #03a9f4);
          }
          .r-switch-thumb {
            position: absolute;
            top: 3px;
            left: 3px;
            width: 16px;
            height: 16px;
            border-radius: 50%;
            background: #ffffff;
            transition: transform 0.18s ease;
          }
          .r-switch[aria-checked="true"] .r-switch-thumb {
            transform: translateX(18px);
          }
        </style>
        <div class="editor">
          <div class="field">
            <label for="resideo-entity">Thermostat Entity</label>
            <select id="resideo-entity" name="entity">
              ${optionsHtml || `<option value="${escapeHtml(this._config.entity)}">${escapeHtml(this._config.entity)}</option>`}
            </select>
          </div>
          <div class="field">
            <label for="resideo-title">Title Override (Optional)</label>
            <input id="resideo-title" name="title" type="text" value="${escapeHtml(this._config.title || "")}" placeholder="Leave blank for device name" />
          </div>
          <div class="section-title">Visible Card Sections</div>
          ${toggleRows}
        </div>
      `;
    }
  }

  if (!customElements.get("resideo-thermostat-card-editor")) {
    customElements.define("resideo-thermostat-card-editor", ResideoThermostatCardEditor);
  }
  if (!customElements.get("resideo-thermostat-card")) {
    customElements.define("resideo-thermostat-card", ResideoThermostatCard);
  }

  window.customCards = window.customCards || [];
  if (!window.customCards.some((c) => c.type === "resideo-thermostat-card")) {
    window.customCards.push({
      type: "resideo-thermostat-card",
      name: "Resideo Thermostat Card",
      description:
        "Thermostat dial augmented with Resideo staging, backup heat, emergency heat toggle, humidity setpoints, duct temps, and IAQ readouts.",
      preview: true,
    });
  }
})();
