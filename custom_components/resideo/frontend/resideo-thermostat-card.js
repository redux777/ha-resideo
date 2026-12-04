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
    {
      key: "show_history_graph",
      label: "Climate & Runtime History",
      desc: "Collapsible temp, humidity, HVAC stage runtime & IAQ timeline",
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
    show_history_graph: true,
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

  const HISTORY_RANGES = { "6h": 6, "24h": 24, "48h": 48 };
  const HISTORY_BUCKET_COUNT = 120;
  const HISTORY_CACHE_TTL_MS = 90000;
  const CHART_WIDTH = 320;
  const TEMP_CHART_HEIGHT = 116;
  const IAQ_CHART_HEIGHT = 84;

  const HVAC_MODE_META = {
    heat_s1: { label: "Heat S1", shortLabel: "Heat S1", color: "#ff9800", group: "heat" },
    heat_s2: { label: "Heat S2", shortLabel: "Heat S2", color: "#ff5722", group: "heat" },
    heat_aux: { label: "Aux Heat", shortLabel: "Aux", color: "#f44336", group: "heat" },
    cool_s1: { label: "Cool S1", shortLabel: "Cool S1", color: "#29b6f6", group: "cool" },
    cool_s2: { label: "Cool S2", shortLabel: "Cool S2", color: "#0288d1", group: "cool" },
    fan: { label: "Fan Only", shortLabel: "Fan", color: "#26a69a", group: "fan" },
  };
  const HVAC_STAGE_ORDER = ["heat_s1", "heat_s2", "heat_aux", "cool_s1", "cool_s2", "fan"];
  const HVAC_MODE_PRIORITY = {
    heat_aux: 6,
    heat_s2: 5,
    cool_s2: 5,
    heat_s1: 4,
    cool_s1: 4,
    fan: 2,
    idle: 0,
  };

  function formatDurationShort(ms) {
    if (!Number.isFinite(ms) || ms < 5000) return "0m";
    if (ms < 60000) return "<1m";
    const totalMin = Math.round(ms / 60000);
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    if (h === 0) return `${m}m`;
    if (m === 0) return `${h}h`;
    return `${h}h ${m}m`;
  }

  function formatChartTemp(val, unit = "°") {
    if (val === null || val === undefined || !Number.isFinite(val)) return "--";
    const rounded = Math.abs(val - Math.round(val)) < 0.05 ? Math.round(val) : Number(val.toFixed(1));
    return `${rounded}${unit}`;
  }

  function formatTickLabel(tsMs, range, isEnd) {
    if (isEnd) return "Now";
    const d = new Date(tsMs);
    const hours = d.getHours();
    const mins = d.getMinutes();
    const h12 = hours % 12 || 12;
    const ampm = hours < 12 ? "a" : "p";
    const timePart = mins === 0 || range !== "6h" ? `${h12}${ampm}` : `${h12}:${String(mins).padStart(2, "0")}${ampm}`;
    if (range === "48h") {
      const wd = d.toLocaleDateString(undefined, { weekday: "short" });
      return `${wd} ${timePart}`;
    }
    return timePart;
  }

  function formatScrubTimestamp(tsMs) {
    const d = new Date(tsMs);
    const now = new Date();
    const todayMid = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const dMid = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const diffDays = Math.round((todayMid - dMid) / 86400000);
    const dayPrefix =
      diffDays === 0
        ? "Today"
        : diffDays === 1
          ? "Yesterday"
          : d.toLocaleDateString(undefined, { weekday: "short" });
    const timeStr = d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
    return `${dayPrefix} ${timeStr}`;
  }

  function parseHistoryEvents(series) {
    if (!Array.isArray(series) || series.length === 0) return [];
    const out = [];
    for (const pt of series) {
      const ts = Date.parse(pt.last_changed || pt.last_updated || "");
      if (!Number.isFinite(ts)) continue;
      const raw = pt.state;
      const valid = raw !== undefined && raw !== null && raw !== "unknown" && raw !== "unavailable" && raw !== "";
      out.push({ ts, state: valid ? String(raw) : null });
    }
    out.sort((a, b) => a.ts - b.ts);
    return out;
  }

  function sampleNumericBuckets(events, startMs, endMs, bucketCount, liveFallback = null) {
    const stepMs = (endMs - startMs) / bucketCount;
    const pts = [];
    let rawMin = Infinity;
    let rawMax = -Infinity;
    let lastValid = null;

    for (const ev of events) {
      const n = ev.state !== null ? toNumber(ev.state) : null;
      pts.push({ ts: ev.ts, val: n });
      if (n !== null) {
        if (n < rawMin) rawMin = n;
        if (n > rawMax) rawMax = n;
        if (ev.ts <= endMs) lastValid = n;
      }
    }

    const liveNum = toNumber(liveFallback);
    if (liveNum !== null) {
      if (pts.length === 0) {
        pts.push({ ts: startMs, val: liveNum });
      }
      if (liveNum < rawMin) rawMin = liveNum;
      if (liveNum > rawMax) rawMax = liveNum;
      lastValid = liveNum;
    }

    if (pts.length === 0 || rawMin === Infinity) {
      return { values: new Array(bucketCount).fill(null), rawValues: new Array(bucketCount).fill(null), min: null, max: null, current: liveNum };
    }

    const intervals = [];
    let pIdx = 0;
    let curVal = null;
    while (pIdx < pts.length && pts[pIdx].ts <= startMs + 50) {
      curVal = pts[pIdx].val;
      pIdx += 1;
    }
    let cursor = startMs;
    while (pIdx < pts.length && pts[pIdx].ts < endMs) {
      if (pts[pIdx].ts > cursor) {
        intervals.push({ t0: cursor, t1: pts[pIdx].ts, val: curVal });
      }
      cursor = pts[pIdx].ts;
      curVal = pts[pIdx].val;
      pIdx += 1;
    }
    if (cursor < endMs) {
      intervals.push({ t0: cursor, t1: endMs, val: curVal !== null ? curVal : liveNum });
    }

    const rawValues = new Array(bucketCount).fill(null);
    let ivIdx = 0;
    for (let b = 0; b < bucketCount; b += 1) {
      const b0 = startMs + b * stepMs;
      const b1 = b === bucketCount - 1 ? endMs : b0 + stepMs;
      while (ivIdx < intervals.length && intervals[ivIdx].t1 <= b0) {
        ivIdx += 1;
      }
      let weightedSum = 0;
      let coveredMs = 0;
      let j = ivIdx;
      while (j < intervals.length && intervals[j].t0 < b1) {
        const iv = intervals[j];
        if (iv.val !== null) {
          const overlap = Math.min(b1, iv.t1) - Math.max(b0, iv.t0);
          if (overlap > 0) {
            weightedSum += iv.val * overlap;
            coveredMs += overlap;
          }
        }
        if (iv.t1 <= b1) j += 1;
        else break;
      }
      if (coveredMs > 0) {
        rawValues[b] = weightedSum / coveredMs;
      }
    }

    // Gentle 3-point binomial smoothing [0.22, 0.56, 0.22] without crossing gaps
    const values = rawValues.map((v, i) => {
      if (v === null) return null;
      const prev = i > 0 ? rawValues[i - 1] : null;
      const next = i < rawValues.length - 1 ? rawValues[i + 1] : null;
      if (prev === null || next === null) return v;
      return prev * 0.22 + v * 0.56 + next * 0.22;
    });

    return {
      values,
      rawValues,
      min: rawMin,
      max: rawMax,
      current: liveNum !== null ? liveNum : lastValid,
    };
  }

  function sampleStepBuckets(events, startMs, endMs, bucketCount, numeric = false, liveFallback = null) {
    const out = new Array(bucketCount).fill(null);
    const parsed = events.map((ev) => ({
      ts: ev.ts,
      val: numeric ? (ev.state !== null ? toNumber(ev.state) : null) : ev.state,
    }));
    const fb = numeric ? toNumber(liveFallback) : (liveFallback || null);
    if (parsed.length === 0 && fb !== null) {
      parsed.push({ ts: startMs, val: fb });
    }
    if (parsed.length === 0) return out;

    const stepMs = (endMs - startMs) / bucketCount;
    let pIdx = 0;
    let curVal = parsed[0].ts <= startMs + 50 ? parsed[0].val : null;
    while (pIdx < parsed.length && parsed[pIdx].ts <= startMs + 50) {
      curVal = parsed[pIdx].val;
      pIdx += 1;
    }

    for (let b = 0; b < bucketCount; b += 1) {
      const mid = startMs + (b + 0.5) * stepMs;
      while (pIdx < parsed.length && parsed[pIdx].ts <= mid) {
        curVal = parsed[pIdx].val;
        pIdx += 1;
      }
      out[b] = curVal;
    }
    return out;
  }

  function buildBinaryIntervals(events, startMs, endMs, bucketCount) {
    const spanMs = Math.max(1, endMs - startMs);
    const stepMs = spanMs / bucketCount;
    const intervals = [];
    let active = false;
    let onStart = startMs;

    for (let i = 0; i < events.length; i += 1) {
      const ev = events[i];
      const isOn = ev.state === "on";
      if (ev.ts <= startMs + 50) {
        active = isOn;
        onStart = startMs;
        continue;
      }
      if (ev.ts >= endMs) break;
      if (isOn && !active) {
        active = true;
        onStart = Math.max(startMs, ev.ts);
      } else if (!isOn && active) {
        const end = Math.min(endMs, ev.ts);
        if (end > onStart) {
          intervals.push({ t0: onStart, t1: end });
        }
        active = false;
      }
    }
    if (active && endMs > onStart) {
      intervals.push({ t0: onStart, t1: endMs });
    }

    // Merge adjacent blocks separated by sub-second glitches (< 1500ms)
    const merged = [];
    for (const iv of intervals) {
      const prev = merged[merged.length - 1];
      if (prev && iv.t0 - prev.t1 < 1500) {
        prev.t1 = Math.max(prev.t1, iv.t1);
      } else {
        merged.push({ ...iv });
      }
    }

    let totalMs = 0;
    const blocks = [];
    const bucketActive = new Array(bucketCount).fill(false);

    for (const iv of merged) {
      totalMs += iv.t1 - iv.t0;
      blocks.push({
        xPct: ((iv.t0 - startMs) / spanMs) * 100,
        wPct: ((iv.t1 - iv.t0) / spanMs) * 100,
      });
      const bStart = Math.max(0, Math.floor((iv.t0 - startMs) / stepMs));
      const bEnd = Math.min(bucketCount - 1, Math.floor((iv.t1 - 1 - startMs) / stepMs));
      for (let b = bStart; b <= bEnd; b += 1) {
        bucketActive[b] = true;
      }
    }

    return { totalMs, blocks, bucketActive };
  }

  function classifyHvacSnapshot(s) {
    const eq = s.equipmentStatus;
    let stageNum = toNumber(s.currentStage) ?? 0;
    if (stageNum === 0) {
      if (s.stage4 === "on") stageNum = 4;
      else if (s.stage3 === "on") stageNum = 3;
      else if (s.stage2 === "on") stageNum = 2;
      else if (s.stage1 === "on") stageNum = 1;
    }
    const backup = s.backupHeatActive === "on";
    const em = s.emergencyHeat === "on";
    const fan = s.fanRunning === "on";

    if (eq === "Heat" || eq === "EmergencyHeat") {
      if (backup || em || eq === "EmergencyHeat") return "heat_aux";
      if (stageNum >= 2) return "heat_s2";
      return "heat_s1";
    }
    if (eq === "Cool") {
      if (stageNum >= 2) return "cool_s2";
      return "cool_s1";
    }
    if (fan) return "fan";
    return "idle";
  }

  function buildHvacTimeline(byRole, startMs, endMs, bucketCount) {
    const roles = [
      "equipmentStatus",
      "currentStage",
      "backupHeatActive",
      "emergencyHeat",
      "fanRunning",
      "stage1",
      "stage2",
      "stage3",
      "stage4",
    ];
    const snap = {};
    const timeline = [];

    for (const role of roles) {
      const evs = parseHistoryEvents(byRole[role]);
      for (let i = 0; i < evs.length; i += 1) {
        const ev = evs[i];
        if (ev.ts <= startMs + 50 && i === 0) {
          snap[role] = ev.state;
        } else if (ev.ts <= startMs) {
          snap[role] = ev.state;
        } else if (ev.ts < endMs) {
          timeline.push({ ts: ev.ts, role, state: ev.state });
        }
      }
    }
    timeline.sort((a, b) => a.ts - b.ts);

    const rawSegments = [];
    let cursor = startMs;
    let i = 0;
    while (i < timeline.length) {
      const evTs = timeline[i].ts;
      if (evTs > cursor) {
        rawSegments.push({ t0: cursor, t1: evTs, mode: classifyHvacSnapshot(snap) });
      }
      while (i < timeline.length && timeline[i].ts === evTs) {
        snap[timeline[i].role] = timeline[i].state;
        i += 1;
      }
      cursor = evTs;
    }
    if (cursor < endMs) {
      rawSegments.push({ t0: cursor, t1: endMs, mode: classifyHvacSnapshot(snap) });
    }

    // Coalesce split-event micro-glitches (< 2.5s) from asynchronous entity updates
    const cleaned = [];
    for (let idx = 0; idx < rawSegments.length; idx += 1) {
      const seg = { ...rawSegments[idx] };
      const dur = seg.t1 - seg.t0;
      const next = rawSegments[idx + 1];
      const prev = cleaned[cleaned.length - 1];
      if (
        dur < 2500 &&
        next &&
        next.mode !== "idle" &&
        seg.mode !== "idle" &&
        HVAC_MODE_META[seg.mode]?.group === HVAC_MODE_META[next.mode]?.group
      ) {
        seg.mode = next.mode;
      } else if (
        dur < 2500 &&
        prev &&
        prev.mode !== "idle" &&
        seg.mode !== "idle" &&
        HVAC_MODE_META[seg.mode]?.group === HVAC_MODE_META[prev.mode]?.group
      ) {
        seg.mode = prev.mode;
      }

      if (prev && prev.mode === seg.mode && Math.abs(prev.t1 - seg.t0) < 50) {
        prev.t1 = seg.t1;
      } else {
        cleaned.push(seg);
      }
    }

    const spanMs = Math.max(1, endMs - startMs);
    const stepMs = spanMs / bucketCount;
    const stageDurations = {};
    for (const key of HVAC_STAGE_ORDER) stageDurations[key] = 0;
    const blocks = [];
    const bucketModes = new Array(bucketCount).fill("idle");
    let totalHvacMs = 0;
    let totalFanMs = 0;

    for (const seg of cleaned) {
      if (seg.mode === "idle") continue;
      const dur = seg.t1 - seg.t0;
      stageDurations[seg.mode] = (stageDurations[seg.mode] || 0) + dur;
      if (seg.mode === "fan") {
        totalFanMs += dur;
      } else {
        totalHvacMs += dur;
      }
      blocks.push({
        mode: seg.mode,
        xPct: ((seg.t0 - startMs) / spanMs) * 100,
        wPct: ((seg.t1 - seg.t0) / spanMs) * 100,
      });

      const bStart = Math.max(0, Math.floor((seg.t0 - startMs) / stepMs));
      const bEnd = Math.min(bucketCount - 1, Math.floor((seg.t1 - 1 - startMs) / stepMs));
      const prio = HVAC_MODE_PRIORITY[seg.mode] || 0;
      for (let b = bStart; b <= bEnd; b += 1) {
        if (prio >= (HVAC_MODE_PRIORITY[bucketModes[b]] || 0)) {
          bucketModes[b] = seg.mode;
        }
      }
    }

    return {
      totalHvacMs,
      totalFanMs,
      stageDurations,
      blocks,
      bucketModes,
    };
  }

  function buildMonotoneCurve(values, yMin, yMax, width, height, padTop = 8, padBot = 8) {
    const n = values.length;
    if (n === 0 || yMax <= yMin) return { linePath: "", areaPath: "", dots: [] };
    const plotH = Math.max(1, height - padTop - padBot);
    const mapX = (i) => (n === 1 ? width / 2 : (i / (n - 1)) * width);
    const mapY = (v) => padTop + (1 - (v - yMin) / (yMax - yMin)) * plotH;

    const runs = [];
    let curRun = [];
    for (let i = 0; i < n; i += 1) {
      const v = values[i];
      if (v === null || !Number.isFinite(v)) {
        if (curRun.length > 0) {
          runs.push(curRun);
          curRun = [];
        }
      } else {
        curRun.push({ x: mapX(i), y: mapY(v) });
      }
    }
    if (curRun.length > 0) runs.push(curRun);

    const lineSegs = [];
    const areaSegs = [];
    const dots = [];

    for (const pts of runs) {
      if (pts.length === 1) {
        dots.push(pts[0]);
        continue;
      }
      const len = pts.length;
      const d = new Array(len - 1);
      for (let k = 0; k < len - 1; k += 1) {
        const dx = pts[k + 1].x - pts[k].x;
        d[k] = dx > 0 ? (pts[k + 1].y - pts[k].y) / dx : 0;
      }
      const m = new Array(len);
      m[0] = d[0];
      m[len - 1] = d[len - 2];
      for (let k = 1; k < len - 1; k += 1) {
        if (d[k - 1] * d[k] <= 0) {
          m[k] = 0;
        } else {
          m[k] = 2 / (1 / d[k - 1] + 1 / d[k]);
        }
      }

      let seg = `M ${pts[0].x.toFixed(2)},${pts[0].y.toFixed(2)}`;
      for (let k = 0; k < len - 1; k += 1) {
        const p0 = pts[k];
        const p1 = pts[k + 1];
        const dx = (p1.x - p0.x) / 3;
        const c1x = p0.x + dx;
        const c1y = Math.max(padTop - 1, Math.min(height - padBot + 1, p0.y + m[k] * dx));
        const c2x = p1.x - dx;
        const c2y = Math.max(padTop - 1, Math.min(height - padBot + 1, p1.y - m[k + 1] * dx));
        seg += ` C ${c1x.toFixed(2)},${c1y.toFixed(2)} ${c2x.toFixed(2)},${c2y.toFixed(2)} ${p1.x.toFixed(2)},${p1.y.toFixed(2)}`;
      }
      lineSegs.push(seg);
      areaSegs.push(
        `${seg} L ${pts[len - 1].x.toFixed(2)},${height.toFixed(2)} L ${pts[0].x.toFixed(2)},${height.toFixed(2)} Z`
      );
    }

    return {
      linePath: lineSegs.join(" "),
      areaPath: areaSegs.join(" "),
      dots,
    };
  }

  function buildStepPath(values, yMin, yMax, width, height, padTop = 8, padBot = 8) {
    const n = values.length;
    if (n < 2 || yMax <= yMin) return "";
    const plotH = Math.max(1, height - padTop - padBot);
    const mapX = (i) => (i / (n - 1)) * width;
    const mapY = (v) => padTop + (1 - (v - yMin) / (yMax - yMin)) * plotH;

    let path = "";
    let prevY = null;
    for (let i = 0; i < n; i += 1) {
      const v = values[i];
      if (v === null || !Number.isFinite(v)) {
        prevY = null;
        continue;
      }
      const x = mapX(i).toFixed(2);
      const y = mapY(v).toFixed(2);
      if (prevY === null) {
        path += `${path ? " " : ""}M ${x},${y}`;
      } else {
        path += ` H ${x} V ${y}`;
      }
      prevY = y;
    }
    return path;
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

    /* Section 6: Collapsible Climate & Runtime History */
    .hist-tile {
      padding: 0;
    }
    .hist-hdr {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      min-height: 48px;
      padding: 6px 12px;
      cursor: pointer;
      user-select: none;
      -webkit-tap-highlight-color: transparent;
      transition: background-color 0.15s ease;
    }
    .hist-hdr:hover {
      background: color-mix(in srgb, var(--primary-text-color) 4%, transparent);
    }
    .hist-hdr-main {
      flex: 1 1 auto;
      min-width: 0;
      display: flex;
      align-items: center;
      gap: 10px;
      background: none;
      border: none;
      padding: 0;
      min-height: 36px;
      text-align: left;
      font: inherit;
      cursor: pointer;
    }
    .hist-hdr-text {
      min-width: 0;
      flex: 1;
    }
    .hist-hdr-title {
      font-size: 13px;
      font-weight: 600;
      color: var(--primary-text-color);
      line-height: 1.25;
    }
    .hist-hdr-sub {
      font-size: 11px;
      color: var(--secondary-text-color);
      line-height: 1.25;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .hist-hdr-right {
      display: flex;
      align-items: center;
      gap: 6px;
      flex: none;
    }
    .hist-range-seg {
      display: inline-flex;
      align-items: center;
      gap: 2px;
      padding: 2px;
      border-radius: 9px;
      background: color-mix(in srgb, var(--primary-text-color) 6%, transparent);
    }
    .hist-range-btn {
      min-height: 26px;
      padding: 0 8px;
      border: none;
      border-radius: 7px;
      background: transparent;
      color: var(--secondary-text-color);
      font: inherit;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
      touch-action: manipulation;
      transition: background-color 0.15s ease, color 0.15s ease;
    }
    .hist-range-btn[aria-pressed="true"] {
      background: var(--primary-color, #03a9f4);
      color: var(--text-primary-color, #ffffff);
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.2);
    }
    .hist-chev {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 28px;
      height: 28px;
      border: none;
      border-radius: 50%;
      background: transparent;
      color: var(--secondary-text-color);
      padding: 0;
      cursor: pointer;
      transition: transform 0.2s ease, color 0.15s ease;
    }
    .hist-chev ha-icon {
      --mdc-icon-size: 18px;
      display: flex;
    }
    .hist-chev[aria-expanded="true"] {
      transform: rotate(180deg);
      color: var(--primary-color, #03a9f4);
    }
    .hist-body {
      position: relative;
      border-top: 1px solid color-mix(in srgb, var(--divider-color, #888) 20%, transparent);
      padding: 10px 12px 12px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .hist-body.loading .hist-scrub-zone {
      opacity: 0.55;
      transition: opacity 0.2s ease;
    }
    .hist-progress {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 2px;
      overflow: hidden;
      background: color-mix(in srgb, var(--primary-color, #03a9f4) 15%, transparent);
    }
    .hist-progress-bar {
      width: 38%;
      height: 100%;
      background: var(--primary-color, #03a9f4);
      animation: resideo-hist-progress 1.15s infinite ease-in-out;
    }
    @keyframes resideo-hist-progress {
      0% { transform: translateX(-110%); }
      100% { transform: translateX(300%); }
    }
    .hist-scrub-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      flex-wrap: wrap;
      min-height: 22px;
      padding: 3px 8px;
      border-radius: 8px;
      background: color-mix(in srgb, var(--primary-text-color) 4%, transparent);
      font-size: 11px;
      color: var(--secondary-text-color);
    }
    .hist-scrub-bar[data-scrubbing="true"] {
      background: color-mix(in srgb, var(--primary-color, #03a9f4) 10%, transparent);
    }
    .hist-scrub-time {
      font-weight: 600;
      color: var(--secondary-text-color);
      white-space: nowrap;
    }
    .hist-scrub-bar[data-scrubbing="true"] .hist-scrub-time {
      color: var(--primary-color, #03a9f4);
    }
    .hist-scrub-vals {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
      font-weight: 600;
      color: var(--primary-text-color);
    }
    .hist-scrub-zone {
      position: relative;
      display: flex;
      flex-direction: column;
      gap: 12px;
      touch-action: pan-y;
      user-select: none;
      -webkit-user-select: none;
    }
    .hist-panel {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .hist-legend {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
      font-size: 11px;
    }
    .hist-legend-item {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      min-width: 0;
    }
    .hist-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      flex: none;
    }
    .hist-val-main {
      font-weight: 700;
      color: var(--primary-text-color);
    }
    .hist-val-sub {
      color: var(--secondary-text-color);
      font-weight: 500;
    }
    .hist-plot {
      position: relative;
      width: 100%;
      border-radius: 8px;
      background: color-mix(in srgb, var(--primary-text-color) 3%, transparent);
      border: 1px solid color-mix(in srgb, var(--divider-color, #888) 18%, transparent);
      overflow: hidden;
    }
    .hist-plot.temp {
      height: 116px;
    }
    .hist-plot.iaq {
      height: 84px;
    }
    .hist-plot svg,
    .hist-track svg {
      display: block;
      width: 100%;
      height: 100%;
    }
    .hist-axis-lbl {
      position: absolute;
      font-size: 10px;
      font-weight: 600;
      line-height: 1;
      color: var(--secondary-text-color);
      opacity: 0.78;
      pointer-events: none;
      padding: 3px 5px;
    }
    .hist-axis-lbl.tl { top: 1px; left: 1px; }
    .hist-axis-lbl.bl { bottom: 1px; left: 1px; }
    .hist-axis-lbl.tr { top: 1px; right: 1px; text-align: right; }
    .hist-axis-lbl.br { bottom: 1px; right: 1px; text-align: right; }
    .hist-crosshair {
      position: absolute;
      top: 0;
      bottom: 0;
      width: 0;
      border-left: 1px dashed color-mix(in srgb, var(--primary-text-color) 55%, transparent);
      pointer-events: none;
      display: none;
      z-index: 2;
    }
    .hist-lanes {
      display: flex;
      flex-direction: column;
      gap: 7px;
    }
    .hist-lane {
      display: flex;
      flex-direction: column;
      gap: 3px;
    }
    .hist-lane-hdr {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      flex-wrap: wrap;
      font-size: 11px;
    }
    .hist-lane-title {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-weight: 600;
      color: var(--secondary-text-color);
    }
    .hist-lane-total {
      font-size: 11px;
      font-weight: 700;
      padding: 1px 7px;
      border-radius: 999px;
      color: var(--primary-text-color);
      background: color-mix(in srgb, var(--primary-text-color) 6%, transparent);
    }
    .hist-lane-total.hum {
      color: #0097a7;
      background: color-mix(in srgb, #00bcd4 14%, transparent);
    }
    .hist-lane-total.dehum {
      color: #7e57c2;
      background: color-mix(in srgb, #7e57c2 14%, transparent);
    }
    .hist-lane-total.muted {
      color: var(--secondary-text-color);
      font-weight: 600;
    }
    .hist-stage-pills {
      display: inline-flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 7px;
      font-size: 10px;
      color: var(--secondary-text-color);
    }
    .hist-stage-item {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-weight: 600;
    }
    .hist-track {
      position: relative;
      width: 100%;
      border-radius: 4px;
      overflow: hidden;
      background: color-mix(in srgb, var(--primary-text-color) 6%, transparent);
    }
    .hist-track.hvac {
      height: 14px;
    }
    .hist-track.moisture {
      height: 8px;
    }
    .hist-xaxis {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 10px;
      color: var(--secondary-text-color);
      padding-top: 1px;
    }
    .hist-empty {
      min-height: 44px;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      font-size: 12px;
      color: var(--secondary-text-color);
      text-align: center;
      padding: 8px 4px;
    }
  `;

  class ResideoThermostatExtensions extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: "open" });
      this._customizeOpen = false;
      this._roomsExpanded = false;
      this._historyExpanded = false;
      this._historyRange = "24h";
      this._historyLoading = false;
      this._historyError = null;
      this._historyCache = {};
      this._historyData = null;
      this._scrubX = null;
      this._touchStart = null;
      this._scrubIdleTimer = null;
      this._lastModel = null;
      this._pending = {};
      this._pendingTimers = {};
      this._lastSig = null;

      this._onPrefChanged = (e) => {
        if (e.detail?.entityId === this._entityId) {
          this._render(true);
        }
      };

      this.shadowRoot.addEventListener("click", (e) => this._handleClick(e));
      this.shadowRoot.addEventListener("pointerdown", (e) => this._handlePointerDown(e));
      this.shadowRoot.addEventListener("pointermove", (e) => this._handlePointerMove(e));
      this.shadowRoot.addEventListener("pointerup", (e) => this._handlePointerUp(e));
      this.shadowRoot.addEventListener("pointercancel", () => this._cancelTouch());
      this.shadowRoot.addEventListener("pointerleave", (e) => {
        if (e.pointerType === "mouse" && this._scrubX !== null) {
          this._scrubX = null;
          this._applyScrubDom();
        }
      });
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
      if (this._scrubIdleTimer) {
        clearTimeout(this._scrubIdleTimer);
        this._scrubIdleTimer = null;
      }
      if (this.getAttribute("surface") === "more-info") {
        this._historyExpanded = false;
        this._scrubX = null;
      }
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
        this._historyExpanded = false;
        this._historyData = null;
        this._historyError = null;
        this._scrubX = null;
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
      } else if (action === "toggle-history") {
        e.stopPropagation();
        this._historyExpanded = !this._historyExpanded;
        if (!this._historyExpanded) {
          this._scrubX = null;
        } else if (this._lastModel) {
          this._ensureHistoryData(this._lastModel);
        }
        this._render(true);
      } else if (action === "set-history-range") {
        e.stopPropagation();
        const range = target.dataset.range;
        if (!range || !HISTORY_RANGES[range]) return;
        this._historyRange = range;
        this._scrubX = null;
        if (this._lastModel) {
          this._ensureHistoryData(this._lastModel);
        }
        this._render(true);
      } else if (action === "more-info") {
        e.stopPropagation();
        fireMoreInfo(this, target.dataset.entity);
      }
    }

    _handlePointerDown(e) {
      const zone = e.target?.closest?.(".hist-scrub-zone");
      if (!zone || !this._historyData) return;
      if (e.pointerType === "mouse") {
        const rect = zone.getBoundingClientRect();
        this._scrubX = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
        this._applyScrubDom();
        return;
      }
      if (this._scrubIdleTimer) {
        clearTimeout(this._scrubIdleTimer);
        this._scrubIdleTimer = null;
      }
      this._touchStart = {
        x: e.clientX,
        y: e.clientY,
        pointerId: e.pointerId,
        scrubbing: false,
      };
    }

    _handlePointerMove(e) {
      const zone = e.target?.closest?.(".hist-scrub-zone") || this.shadowRoot.querySelector(".hist-scrub-zone");
      if (!zone || !this._historyData) return;
      const rect = zone.getBoundingClientRect();
      const xNorm = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
      if (e.pointerType === "mouse") {
        this._scrubX = xNorm;
        this._applyScrubDom();
        return;
      }
      if (!this._touchStart || this._touchStart.pointerId !== e.pointerId) return;
      const dx = Math.abs(e.clientX - this._touchStart.x);
      const dy = Math.abs(e.clientY - this._touchStart.y);
      if (!this._touchStart.scrubbing) {
        if (dy > 8 && dy > dx) {
          this._touchStart = null;
          return;
        }
        if (dx >= 6) {
          this._touchStart.scrubbing = true;
          try {
            zone.setPointerCapture(e.pointerId);
          } catch {
            // Ignore capture errors on shadow targets
          }
        }
      }
      if (this._touchStart.scrubbing) {
        this._scrubX = xNorm;
        this._applyScrubDom();
      }
    }

    _handlePointerUp(e) {
      if (e.pointerType === "mouse") return;
      if (!this._touchStart || this._touchStart.pointerId !== e.pointerId) return;
      const zone = this.shadowRoot.querySelector(".hist-scrub-zone");
      if (zone && this._historyData) {
        const rect = zone.getBoundingClientRect();
        const xNorm = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
        if (!this._touchStart.scrubbing) {
          const dx = Math.abs(e.clientX - this._touchStart.x);
          const dy = Math.abs(e.clientY - this._touchStart.y);
          if (dx < 8 && dy < 8) {
            if (this._scrubX !== null && Math.abs(this._scrubX - xNorm) < 0.06) {
              this._scrubX = null;
            } else {
              this._scrubX = xNorm;
            }
          }
        }
        this._applyScrubDom();
        if (this._scrubX !== null) {
          this._scheduleScrubClear();
        }
      }
      this._touchStart = null;
    }

    _cancelTouch() {
      this._touchStart = null;
    }

    _scheduleScrubClear() {
      if (this._scrubIdleTimer) clearTimeout(this._scrubIdleTimer);
      this._scrubIdleTimer = setTimeout(() => {
        this._scrubIdleTimer = null;
        this._scrubX = null;
        this._applyScrubDom();
      }, 3200);
    }

    _applyScrubDom() {
      const bar = this.shadowRoot.querySelector(".hist-scrub-bar");
      const timeEl = bar?.querySelector(".hist-scrub-time");
      const valsEl = bar?.querySelector(".hist-scrub-vals");
      const lines = this.shadowRoot.querySelectorAll(".hist-crosshair");
      const data = this._historyData;
      const model = this._lastModel;
      if (!bar || !timeEl || !valsEl || !data || !model) return;

      if (this._scrubX === null) {
        bar.setAttribute("data-scrubbing", "false");
        timeEl.textContent = `Last ${data.range}`;
        valsEl.innerHTML = this._buildIdleScrubSummary(data, model);
        lines.forEach((el) => {
          el.style.display = "none";
        });
        return;
      }

      const idx = Math.max(
        0,
        Math.min(data.bucketCount - 1, Math.round(this._scrubX * (data.bucketCount - 1)))
      );
      const pct = `${(this._scrubX * 100).toFixed(3)}%`;
      bar.setAttribute("data-scrubbing", "true");
      timeEl.textContent = formatScrubTimestamp(data.bucketTimes[idx]);
      valsEl.innerHTML = this._buildCursorScrubSummary(data, model, idx);
      lines.forEach((el) => {
        el.style.display = "block";
        el.style.left = pct;
      });
    }

    _resolveHistoryEntities(model) {
      const rel = model?.related || {};
      const states = this._hass?.states || {};
      const prefixes = new Set();
      if (this._entityId?.includes(".")) {
        const base = this._entityId.split(".")[1];
        prefixes.add(base);
        if (base.endsWith("_kitche")) {
          prefixes.add(`${base}n`);
        }
      }
      for (const relId of [rel.equipment_status, rel.hvac_status_summary, rel.indoor_temperature]) {
        if (relId && relId.includes(".")) {
          const obj = relId.split(".")[1];
          for (const suf of ["_equipment_status", "_hvac_status", "_indoor_temperature"]) {
            if (obj.endsWith(suf)) prefixes.add(obj.slice(0, -suf.length));
          }
        }
      }

      const findEntity = (relKey, domain, ...suffixes) => {
        if (rel[relKey] && rel[relKey] in states) return rel[relKey];
        if (rel[relKey]) return rel[relKey];
        for (const pfx of prefixes) {
          for (const suf of suffixes) {
            const candidate = `${domain}.${pfx}_${suf}`;
            if (candidate in states) return candidate;
          }
        }
        return null;
      };

      return {
        indoorTemp: findEntity("indoor_temperature", "sensor", "indoor_temperature"),
        indoorHum: findEntity("indoor_humidity", "sensor", "indoor_humidity"),
        heatSetpoint: findEntity("heat_setpoint", "sensor", "heat_setpoint"),
        coolSetpoint: findEntity("cool_setpoint", "sensor", "cool_setpoint"),
        equipmentStatus: findEntity("equipment_status", "sensor", "equipment_status"),
        currentStage: findEntity("current_stage", "sensor", "current_stage"),
        backupHeatActive: findEntity("backup_heat_active", "binary_sensor", "backup_heat_active"),
        emergencyHeat: findEntity("emergency_heat", "switch", "emergency_heat"),
        fanRunning: findEntity("fan_running", "binary_sensor", "fan"),
        stage1: findEntity("stage_1_active", "binary_sensor", "stage_1_running"),
        stage2: findEntity("stage_2_active", "binary_sensor", "stage_2_running"),
        stage3: findEntity("stage_3_active", "binary_sensor", "stage_3_running"),
        stage4: findEntity("stage_4_active", "binary_sensor", "stage_4_running"),
        humidRunning: findEntity("humidifier_running", "binary_sensor", "humidifier"),
        dehumRunning: findEntity("dehumidifier_running", "binary_sensor", "dehumidifier"),
        co2: findEntity("co2", "sensor", "carbon_dioxide"),
        tvoc: findEntity("tvoc", "sensor", "voc"),
        airQuality: findEntity("air_quality", "sensor", "air_quality"),
      };
    }

    async _ensureHistoryData(model, force = false) {
      if (!this._hass || !this._entityId) return;
      const range = this._historyRange || "24h";
      const cacheKey = `${this._entityId}:${range}`;
      const cached = this._historyCache[cacheKey];
      if (!force && cached && Date.now() - cached.fetchedAt < HISTORY_CACHE_TTL_MS) {
        if (this._historyData !== cached.data) {
          this._historyData = cached.data;
          this._historyError = null;
          this._render(true);
        }
        return;
      }

      const entityMap = this._resolveHistoryEntities(model);
      const entityIds = [...new Set(Object.values(entityMap).filter(Boolean))];
      if (entityIds.length === 0) return;

      const reqId = `${cacheKey}:${Date.now()}`;
      this._activeHistReq = reqId;
      this._historyLoading = true;
      this._historyError = null;
      this._render(true);

      const hours = HISTORY_RANGES[range] || 24;
      const endMs = Date.now();
      const startMs = endMs - hours * 3600 * 1000;
      const startIso = new Date(startMs).toISOString();
      const endIso = new Date(endMs).toISOString();
      const query =
        `history/period/${encodeURIComponent(startIso)}` +
        `?filter_entity_id=${encodeURIComponent(entityIds.join(","))}` +
        `&end_time=${encodeURIComponent(endIso)}` +
        `&minimal_response&no_attributes`;

      try {
        const raw = await this._hass.callApi("GET", query);
        if (this._activeHistReq !== reqId) return;
        const parsed = this._buildHistoryModel(raw, entityMap, model, range, startMs, endMs);
        this._historyCache[cacheKey] = { fetchedAt: Date.now(), data: parsed };
        this._historyData = parsed;
        this._historyError = null;
      } catch (err) {
        if (this._activeHistReq !== reqId) return;
        this._historyError = err?.message || "Failed to load history";
      } finally {
        if (this._activeHistReq === reqId) {
          this._historyLoading = false;
          this._render(true);
        }
      }
    }

    _buildHistoryModel(rawList, entityMap, model, range, startMs, endMs) {
      const byEntity = {};
      if (Array.isArray(rawList)) {
        for (const series of rawList) {
          if (Array.isArray(series) && series.length > 0 && series[0]?.entity_id) {
            byEntity[series[0].entity_id] = series;
          }
        }
      }

      const byRole = {};
      for (const [role, eid] of Object.entries(entityMap)) {
        byRole[role] = eid && byEntity[eid] ? byEntity[eid] : [];
      }

      const N = HISTORY_BUCKET_COUNT;
      const stepMs = (endMs - startMs) / N;
      const bucketTimes = new Array(N);
      for (let b = 0; b < N; b += 1) {
        bucketTimes[b] = startMs + (b + 0.5) * stepMs;
      }

      const temp = sampleNumericBuckets(
        parseHistoryEvents(byRole.indoorTemp),
        startMs,
        endMs,
        N,
        model.currentTemp
      );
      const hum = sampleNumericBuckets(
        parseHistoryEvents(byRole.indoorHum),
        startMs,
        endMs,
        N,
        model.currentHumidity
      );
      const heatSetpoint = sampleStepBuckets(
        parseHistoryEvents(byRole.heatSetpoint),
        startMs,
        endMs,
        N,
        true,
        model.heatSetpoint
      );
      const coolSetpoint = sampleStepBuckets(
        parseHistoryEvents(byRole.coolSetpoint),
        startMs,
        endMs,
        N,
        true,
        model.coolSetpoint
      );

      const hvac = buildHvacTimeline(byRole, startMs, endMs, N);
      const humid = entityMap.humidRunning
        ? buildBinaryIntervals(parseHistoryEvents(byRole.humidRunning), startMs, endMs, N)
        : null;
      const dehum = entityMap.dehumRunning
        ? buildBinaryIntervals(parseHistoryEvents(byRole.dehumRunning), startMs, endMs, N)
        : null;

      const co2 = entityMap.co2
        ? sampleNumericBuckets(parseHistoryEvents(byRole.co2), startMs, endMs, N, model.co2)
        : null;
      const voc = entityMap.tvoc
        ? sampleNumericBuckets(parseHistoryEvents(byRole.tvoc), startMs, endMs, N, model.voc)
        : null;
      const airQualityBuckets = entityMap.airQuality
        ? sampleStepBuckets(
            parseHistoryEvents(byRole.airQuality),
            startMs,
            endMs,
            N,
            false,
            model.airQuality
          )
        : null;

      const hasAnyHistory =
        Boolean(temp.values.some((v) => v !== null)) ||
        Boolean(hum.values.some((v) => v !== null)) ||
        hvac.blocks.length > 0 ||
        Boolean(co2?.values.some((v) => v !== null)) ||
        Boolean(voc?.values.some((v) => v !== null));

      return {
        range,
        startMs,
        endMs,
        bucketCount: N,
        bucketTimes,
        hasAnyHistory,
        temp,
        hum,
        heatSetpoint,
        coolSetpoint,
        hvac,
        humid,
        dehum,
        co2,
        voc,
        airQualityBuckets,
      };
    }

    _buildIdleScrubSummary(data, model) {
      const bits = [];
      const curT = model.currentTemp ?? data.temp.current;
      if (curT !== null && curT !== undefined) bits.push(escapeHtml(formatChartTemp(curT, model.tempUnit)));
      const curH = model.currentHumidity ?? data.hum.current;
      if (curH !== null && curH !== undefined) bits.push(`${Math.round(curH)}%`);
      bits.push(escapeHtml(model.runningMode || "Idle"));
      const curC = model.co2 ?? data.co2?.current;
      if (curC !== null && curC !== undefined) bits.push(`${Math.round(curC)} ppm`);
      const curV = model.voc ?? data.voc?.current;
      if (curV !== null && curV !== undefined) bits.push(`VOC ${Math.round(curV)}`);
      return bits.join(" · ");
    }

    _buildCursorScrubSummary(data, model, idx) {
      const bits = [];
      const tVal = data.temp.rawValues[idx] ?? data.temp.values[idx];
      if (tVal !== null && tVal !== undefined) {
        bits.push(`<span style="color:#ff9800">${escapeHtml(formatChartTemp(tVal, model.tempUnit))}</span>`);
      }
      const hVal = data.hum.rawValues[idx] ?? data.hum.values[idx];
      if (hVal !== null && hVal !== undefined) {
        bits.push(`<span style="color:#00bcd4">${Math.round(hVal)}%</span>`);
      }
      const modeKey = data.hvac.bucketModes[idx] || "idle";
      if (modeKey !== "idle" && HVAC_MODE_META[modeKey]) {
        const meta = HVAC_MODE_META[modeKey];
        bits.push(`<span style="color:${meta.color}">${escapeHtml(meta.label)}</span>`);
      } else {
        bits.push(`<span>Idle</span>`);
      }
      if (data.humid?.bucketActive[idx]) {
        bits.push(`<span style="color:#00bcd4">Hum</span>`);
      }
      if (data.dehum?.bucketActive[idx]) {
        bits.push(`<span style="color:#7e57c2">Dehum</span>`);
      }
      const cVal = data.co2 ? data.co2.rawValues[idx] ?? data.co2.values[idx] : null;
      if (cVal !== null && cVal !== undefined) {
        bits.push(`<span style="color:#43a047">${Math.round(cVal)} ppm</span>`);
      }
      const vVal = data.voc ? data.voc.rawValues[idx] ?? data.voc.values[idx] : null;
      if (vVal !== null && vVal !== undefined) {
        bits.push(`<span style="color:#ab47bc">VOC ${Math.round(vVal)}</span>`);
      }
      return bits.join(" · ");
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

      const currentTemp = this._readNum(
        related.indoor_temperature,
        attrs.current_temperature
      );
      const heatSetpoint = this._readNum(
        related.heat_setpoint,
        st.state === "heat_cool"
          ? attrs.target_temp_low
          : st.state === "heat"
            ? attrs.temperature
            : null
      );
      const coolSetpoint = this._readNum(
        related.cool_setpoint,
        st.state === "heat_cool"
          ? attrs.target_temp_high
          : st.state === "cool"
            ? attrs.temperature
            : null
      );

      const co2 = this._readNum(related.co2, attrs.co2);
      const voc = this._readNum(related.tvoc, attrs.tvoc);
      const co2Quality = this._readState(related.co2_quality, attrs.co2_quality);
      const vocQuality = this._readState(related.voc_quality, attrs.voc_quality);
      const airQuality = this._readState(related.air_quality, attrs.air_quality);

      return {
        state: st.state,
        currentTemp,
        currentHumidity: toNumber(attrs.current_humidity),
        heatSetpoint,
        coolSetpoint,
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
        airQuality,
      };
    }

    _signature(model) {
      if (!model) return "empty";
      return JSON.stringify({
        surface: this.getAttribute("surface") || "",
        open: this._customizeOpen,
        roomsExpanded: this._roomsExpanded,
        histExp: this._historyExpanded,
        histRange: this._historyRange,
        histLoad: this._historyLoading,
        histErr: this._historyError,
        histEnd: this._historyData?.endMs || null,
        state: model.state,
        ct: model.currentTemp,
        hs: model.heatSetpoint,
        cs: model.coolSetpoint,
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
        aq: model.airQuality,
      });
    }

    _render(force) {
      if (!this._hass || !this._entityId) return;
      const model = this._collectModel();
      this._lastModel = model;

      if (
        this._historyExpanded &&
        !this._historyLoading &&
        !this._historyError &&
        model?.prefs?.show_history_graph
      ) {
        const cacheKey = `${this._entityId}:${this._historyRange || "24h"}`;
        const cached = this._historyCache[cacheKey];
        if (!cached || Date.now() - cached.fetchedAt > 120000) {
          this._ensureHistoryData(model);
        }
      }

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
      if (model.prefs.show_history_graph) {
        parts.push(this._renderHistoryGraph(model));
      }

      const isEmpty = parts.length === 0;
      this.shadowRoot.innerHTML = `
        <style>${EXTENSIONS_STYLES}</style>
        <div class="ext-root${isEmpty ? " empty" : ""}">
          ${parts.join("")}
        </div>
      `;
      if (this._historyExpanded && this._historyData && this._scrubX !== null) {
        this._applyScrubDom();
      }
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

    _renderHistoryGraph(model) {
      const range = this._historyRange || "24h";
      const cacheKey = `${this._entityId}:${range}`;
      const data = this._historyData || this._historyCache[cacheKey]?.data || null;

      let subText = `${range} temp, runtime & air quality`;
      let collapsedChip = "";
      if (data) {
        const parts = this._historyExpanded
          ? [`HVAC ${formatDurationShort(data.hvac.totalHvacMs)}`]
          : [`${data.range}`, `HVAC ${formatDurationShort(data.hvac.totalHvacMs)}`];
        if (data.hvac.totalHvacMs < 5000 && data.hvac.totalFanMs >= 5000) {
          parts.push(`Fan ${formatDurationShort(data.hvac.totalFanMs)}`);
        }
        if (data.humid && data.humid.totalMs >= 5000) {
          parts.push(`Hum ${formatDurationShort(data.humid.totalMs)}`);
        }
        if (data.dehum && data.dehum.totalMs >= 5000) {
          parts.push(`Dehum ${formatDurationShort(data.dehum.totalMs)}`);
        }
        subText = parts.join(" · ");
        if (!this._historyExpanded && data.hvac.totalHvacMs >= 5000) {
          collapsedChip = `<span class="chip tnums">${escapeHtml(formatDurationShort(data.hvac.totalHvacMs))} HVAC</span>`;
        }
      }

      const rangeBtns = Object.keys(HISTORY_RANGES)
        .map(
          (r) => `
            <button
              type="button"
              class="hist-range-btn tnums"
              aria-pressed="${range === r ? "true" : "false"}"
              data-action="set-history-range"
              data-range="${r}"
            >${r}</button>
          `
        )
        .join("");

      const rightHtml = this._historyExpanded
        ? `
          <div class="hist-range-seg" role="group" aria-label="History time range">
            ${rangeBtns}
          </div>
          <button
            type="button"
            class="hist-chev"
            aria-expanded="true"
            aria-label="Collapse history graph"
            data-action="toggle-history"
          ><ha-icon icon="mdi:chevron-down"></ha-icon></button>
        `
        : `
          ${collapsedChip}
          <button
            type="button"
            class="hist-chev"
            aria-expanded="false"
            aria-label="Expand history graph"
            data-action="toggle-history"
          ><ha-icon icon="mdi:chevron-down"></ha-icon></button>
        `;

      let bodyHtml = "";
      if (this._historyExpanded) {
        const progressHtml = this._historyLoading
          ? `<div class="hist-progress"><div class="hist-progress-bar"></div></div>`
          : "";

        let innerHtml = "";
        if (this._historyError && !data) {
          innerHtml = `<div class="hist-empty">${escapeHtml(this._historyError)}</div>`;
        } else if (!data && this._historyLoading) {
          innerHtml = `<div class="hist-empty">Loading ${escapeHtml(range)} history…</div>`;
        } else if (!data || !data.hasAnyHistory) {
          innerHtml = `<div class="hist-empty">No recorded history for this window</div>`;
        } else {
          const tempHumHtml = this._renderTempHumPanel(data, model);
          const lanesHtml = this._renderRuntimeLanes(data);
          const iaqHtml = this._renderAirQualityPanel(data, model);
          innerHtml = `
            <div class="hist-scrub-bar tnums" data-scrubbing="false">
              <span class="hist-scrub-time">Last ${escapeHtml(data.range)}</span>
              <span class="hist-scrub-vals">${this._buildIdleScrubSummary(data, model)}</span>
            </div>
            <div class="hist-scrub-zone">
              ${tempHumHtml}
              ${lanesHtml}
              ${iaqHtml}
            </div>
          `;
        }

        bodyHtml = `
          <div class="hist-body${this._historyLoading ? " loading" : ""}">
            ${progressHtml}
            ${innerHtml}
          </div>
        `;
      }

      return `
        <div class="tile hist-tile">
          <div class="hist-hdr">
            <button
              type="button"
              class="hist-hdr-main"
              aria-expanded="${this._historyExpanded ? "true" : "false"}"
              data-action="toggle-history"
            >
              <div class="icon-badge${this._historyExpanded ? " info" : ""}">
                <ha-icon icon="mdi:chart-timeline-variant"></ha-icon>
              </div>
              <div class="hist-hdr-text">
                <div class="hist-hdr-title">History &amp; Runtime</div>
                <div class="hist-hdr-sub tnums">${escapeHtml(subText)}</div>
              </div>
            </button>
            <div class="hist-hdr-right">
              ${rightHtml}
            </div>
          </div>
          ${bodyHtml}
        </div>
      `;
    }

    _renderTempHumPanel(data, model) {
      const hasTemp = data.temp.values.some((v) => v !== null);
      const hasHum = data.hum.values.some((v) => v !== null);
      if (!hasTemp && !hasHum) return "";

      const W = CHART_WIDTH;
      const H = TEMP_CHART_HEIGHT;
      const padT = 13;
      const padB = 14;

      // Left axis: Indoor Temp (include setpoints only when within 4° of indoor min/max)
      let tLow = data.temp.min ?? 65;
      let tHigh = data.temp.max ?? 75;
      for (const spArr of [data.heatSetpoint, data.coolSetpoint]) {
        for (const v of spArr) {
          if (v !== null && v >= tLow - 4 && v <= tHigh + 4) {
            if (v < tLow) tLow = v;
            if (v > tHigh) tHigh = v;
          }
        }
      }
      const tPad = Math.max(0.8, (tHigh - tLow) * 0.14);
      let tMin = Math.floor(tLow - tPad);
      let tMax = Math.ceil(tHigh + tPad);
      if (tMax - tMin < 4) {
        const mid = (tMax + tMin) / 2;
        tMin = Math.floor(mid - 2);
        tMax = Math.ceil(mid + 2);
      }

      // Right axis: Indoor Humidity
      let hMin = hasHum ? Math.max(0, Math.floor(data.hum.min - 3)) : 20;
      let hMax = hasHum ? Math.min(100, Math.ceil(data.hum.max + 3)) : 70;
      if (hMax - hMin < 10) {
        hMax = Math.min(100, hMax + Math.ceil((10 - (hMax - hMin)) / 2));
        hMin = Math.max(0, hMax - 10);
      }

      const tempCurve = hasTemp
        ? buildMonotoneCurve(data.temp.values, tMin, tMax, W, H, padT, padB)
        : { linePath: "", areaPath: "", dots: [] };
      const humCurve = hasHum
        ? buildMonotoneCurve(data.hum.values, hMin, hMax, W, H, padT, padB)
        : { linePath: "", areaPath: "", dots: [] };

      const heatSpPath = hasTemp
        ? buildStepPath(data.heatSetpoint, tMin, tMax, W, H, padT, padB)
        : "";
      const coolSpPath = hasTemp
        ? buildStepPath(data.coolSetpoint, tMin, tMax, W, H, padT, padB)
        : "";

      const legendLeft = hasTemp
        ? `
          <span class="hist-legend-item tnums">
            <span class="hist-dot" style="background:#ff9800"></span>
            <span class="hist-val-main">${escapeHtml(formatChartTemp(data.temp.current, model.tempUnit))}</span>
            <span class="hist-val-sub">${escapeHtml(formatChartTemp(data.temp.min, "°"))}–${escapeHtml(formatChartTemp(data.temp.max, "°"))}</span>
          </span>
        `
        : "";
      const legendRight = hasHum
        ? `
          <span class="hist-legend-item tnums">
            <span class="hist-dot" style="background:#00bcd4"></span>
            <span class="hist-val-main">${Math.round(data.hum.current)}%</span>
            <span class="hist-val-sub">${Math.round(data.hum.min)}–${Math.round(data.hum.max)}%</span>
          </span>
        `
        : "";

      const svgParts = [
        `<defs>
          <linearGradient id="resideo-temp-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#ff9800" stop-opacity="0.18"/>
            <stop offset="100%" stop-color="#ff9800" stop-opacity="0"/>
          </linearGradient>
          <linearGradient id="resideo-hum-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#00bcd4" stop-opacity="0.08"/>
            <stop offset="100%" stop-color="#00bcd4" stop-opacity="0"/>
          </linearGradient>
        </defs>`,
        `<line x1="0" y1="${(H * 0.333).toFixed(1)}" x2="${W}" y2="${(H * 0.333).toFixed(1)}" stroke="currentColor" stroke-opacity="0.08" stroke-dasharray="3 3" stroke-width="1" vector-effect="non-scaling-stroke"/>`,
        `<line x1="0" y1="${(H * 0.667).toFixed(1)}" x2="${W}" y2="${(H * 0.667).toFixed(1)}" stroke="currentColor" stroke-opacity="0.08" stroke-dasharray="3 3" stroke-width="1" vector-effect="non-scaling-stroke"/>`,
      ];

      if (heatSpPath) {
        svgParts.push(
          `<path d="${heatSpPath}" fill="none" stroke="#ff8100" stroke-width="1" stroke-dasharray="2 3" stroke-opacity="0.42" vector-effect="non-scaling-stroke"/>`
        );
      }
      if (coolSpPath) {
        svgParts.push(
          `<path d="${coolSpPath}" fill="none" stroke="#2b9af9" stroke-width="1" stroke-dasharray="2 3" stroke-opacity="0.38" vector-effect="non-scaling-stroke"/>`
        );
      }
      if (humCurve.areaPath) {
        svgParts.push(`<path d="${humCurve.areaPath}" fill="url(#resideo-hum-grad)"/>`);
      }
      if (humCurve.linePath) {
        svgParts.push(
          `<path d="${humCurve.linePath}" fill="none" stroke="#00bcd4" stroke-width="1.6" stroke-dasharray="4 3" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`
        );
      }
      if (tempCurve.areaPath) {
        svgParts.push(`<path d="${tempCurve.areaPath}" fill="url(#resideo-temp-grad)"/>`);
      }
      if (tempCurve.linePath) {
        svgParts.push(
          `<path d="${tempCurve.linePath}" fill="none" stroke="#ff9800" stroke-width="2" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`
        );
      }
      for (const dot of humCurve.dots) {
        svgParts.push(`<circle cx="${dot.x.toFixed(1)}" cy="${dot.y.toFixed(1)}" r="2.2" fill="#00bcd4"/>`);
      }
      for (const dot of tempCurve.dots) {
        svgParts.push(`<circle cx="${dot.x.toFixed(1)}" cy="${dot.y.toFixed(1)}" r="2.5" fill="#ff9800"/>`);
      }

      return `
        <div class="hist-panel">
          <div class="hist-legend">
            ${legendLeft}
            ${legendRight}
          </div>
          <div class="hist-plot temp">
            <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
              ${svgParts.join("")}
            </svg>
            ${hasTemp ? `<span class="hist-axis-lbl tl tnums">${tMax}°</span><span class="hist-axis-lbl bl tnums">${tMin}°</span>` : ""}
            ${hasHum ? `<span class="hist-axis-lbl tr tnums">${hMax}%</span><span class="hist-axis-lbl br tnums">${hMin}%</span>` : ""}
            <div class="hist-crosshair"></div>
          </div>
        </div>
      `;
    }

    _renderRuntimeLanes(data) {
      const W = CHART_WIDTH;
      const hvac = data.hvac;

      const stagePills = HVAC_STAGE_ORDER.filter(
        (key) => (hvac.stageDurations[key] || 0) >= 5000
      ).map((key) => {
        const meta = HVAC_MODE_META[key];
        return `
          <span class="hist-stage-item tnums">
            <span class="hist-dot" style="background:${meta.color}"></span>
            <span>${escapeHtml(meta.shortLabel)} ${escapeHtml(formatDurationShort(hvac.stageDurations[key]))}</span>
          </span>
        `;
      });

      const hvacRects = hvac.blocks
        .map((blk) => {
          const meta = HVAC_MODE_META[blk.mode];
          if (!meta) return "";
          const x = Math.max(0, (blk.xPct / 100) * W);
          const rawW = Math.max(1.1, (blk.wPct / 100) * W);
          const w = Math.min(W - x, rawW);
          if (w <= 0) return "";
          if (blk.mode === "fan") {
            return `<rect x="${x.toFixed(2)}" y="3" width="${w.toFixed(2)}" height="8" rx="1.5" fill="${meta.color}" opacity="0.68"/>`;
          }
          return `<rect x="${x.toFixed(2)}" y="0" width="${w.toFixed(2)}" height="14" rx="1.5" fill="${meta.color}"/>`;
        })
        .join("");

      const lanes = [
        `
          <div class="hist-lane">
            <div class="hist-lane-hdr">
              <span class="hist-lane-title">
                <span>HVAC</span>
                <span class="hist-lane-total tnums${hvac.totalHvacMs < 5000 ? " muted" : ""}">${escapeHtml(formatDurationShort(hvac.totalHvacMs))}</span>
              </span>
              ${stagePills.length > 0 ? `<div class="hist-stage-pills">${stagePills.join("")}</div>` : ""}
            </div>
            <div class="hist-track hvac">
              <svg viewBox="0 0 ${W} 14" preserveAspectRatio="none" aria-hidden="true">${hvacRects}</svg>
              <div class="hist-crosshair"></div>
            </div>
          </div>
        `,
      ];

      const renderMoistureLane = (label, laneData, color, cls) => {
        if (!laneData) return "";
        const rects = laneData.blocks
          .map((blk) => {
            const x = Math.max(0, (blk.xPct / 100) * W);
            const rawW = Math.max(1.1, (blk.wPct / 100) * W);
            const w = Math.min(W - x, rawW);
            return w > 0
              ? `<rect x="${x.toFixed(2)}" y="0" width="${w.toFixed(2)}" height="8" rx="1.5" fill="${color}"/>`
              : "";
          })
          .join("");
        return `
          <div class="hist-lane">
            <div class="hist-lane-hdr">
              <span class="hist-lane-title">
                <span>${escapeHtml(label)}</span>
                <span class="hist-lane-total ${laneData.totalMs >= 5000 ? cls : "muted"} tnums">${escapeHtml(formatDurationShort(laneData.totalMs))}</span>
              </span>
            </div>
            <div class="hist-track moisture">
              <svg viewBox="0 0 ${W} 8" preserveAspectRatio="none" aria-hidden="true">${rects}</svg>
              <div class="hist-crosshair"></div>
            </div>
          </div>
        `;
      };

      lanes.push(renderMoistureLane("Humidifier", data.humid, "#00bcd4", "hum"));
      lanes.push(renderMoistureLane("Dehumidifier", data.dehum, "#7e57c2", "dehum"));

      const span = data.endMs - data.startMs;
      const ticks = [0, 0.25, 0.5, 0.75, 1]
        .map((frac, i) => `<span>${escapeHtml(formatTickLabel(data.startMs + frac * span, data.range, i === 4))}</span>`)
        .join("");

      return `
        <div class="hist-lanes">
          ${lanes.filter(Boolean).join("")}
          <div class="hist-xaxis tnums">${ticks}</div>
        </div>
      `;
    }

    _renderAirQualityPanel(data, model) {
      const hasCo2 = Boolean(data.co2 && data.co2.values.some((v) => v !== null));
      const hasVoc = Boolean(data.voc && data.voc.values.some((v) => v !== null));
      if (!hasCo2 && !hasVoc) return "";

      const W = CHART_WIDTH;
      const H = IAQ_CHART_HEIGHT;
      const padT = 12;
      const padB = 14;

      let cMin = 400;
      let cMax = 1000;
      if (hasCo2) {
        const span = Math.max(data.co2.max - data.co2.min, 60);
        cMin = Math.max(350, Math.floor((data.co2.min - span * 0.12) / 10) * 10);
        cMax = Math.ceil((data.co2.max + span * 0.16) / 10) * 10;
      }

      let vMin = 0;
      let vMax = 100;
      if (hasVoc) {
        const vSpan = Math.max(data.voc.max - data.voc.min, 10);
        vMin = Math.max(0, Math.floor(data.voc.min - vSpan * 0.12));
        vMax = Math.ceil(data.voc.max + vSpan * 0.16);
      }

      const co2Curve = hasCo2
        ? buildMonotoneCurve(data.co2.values, cMin, cMax, W, H, padT, padB)
        : { linePath: "", areaPath: "", dots: [] };
      const vocCurve = hasVoc
        ? buildMonotoneCurve(data.voc.values, vMin, vMax, W, H, padT, padB)
        : { linePath: "", areaPath: "", dots: [] };

      const svgParts = [
        `<defs>
          <linearGradient id="resideo-co2-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#43a047" stop-opacity="0.16"/>
            <stop offset="100%" stop-color="#43a047" stop-opacity="0"/>
          </linearGradient>
          <linearGradient id="resideo-voc-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#ab47bc" stop-opacity="0.14"/>
            <stop offset="100%" stop-color="#ab47bc" stop-opacity="0"/>
          </linearGradient>
        </defs>`,
      ];

      if (hasCo2) {
        const mapY = (v) => padT + (1 - (v - cMin) / Math.max(1, cMax - cMin)) * (H - padT - padB);
        if (cMax > 800) {
          const yTopWarn = Math.max(0, mapY(Math.min(cMax, 1200)));
          const yBotWarn = Math.min(H, mapY(Math.max(cMin, 800)));
          if (yBotWarn > yTopWarn) {
            svgParts.push(
              `<rect x="0" y="${yTopWarn.toFixed(1)}" width="${W}" height="${(yBotWarn - yTopWarn).toFixed(1)}" fill="var(--warning-color, #ffa600)" fill-opacity="0.08"/>`
            );
          }
          if (cMin < 800) {
            const y800 = mapY(800);
            svgParts.push(
              `<line x1="0" y1="${y800.toFixed(1)}" x2="${W}" y2="${y800.toFixed(1)}" stroke="var(--warning-color, #ffa600)" stroke-opacity="0.28" stroke-dasharray="2 3" stroke-width="1" vector-effect="non-scaling-stroke"/>`
            );
          }
        }
        if (cMax > 1200) {
          const yTopBad = 0;
          const yBotBad = Math.min(H, mapY(Math.max(cMin, 1200)));
          if (yBotBad > yTopBad) {
            svgParts.push(
              `<rect x="0" y="0" width="${W}" height="${yBotBad.toFixed(1)}" fill="var(--error-color, #db4437)" fill-opacity="0.09"/>`
            );
          }
        }
      }

      if (hasVoc && !hasCo2 && vocCurve.areaPath) {
        svgParts.push(`<path d="${vocCurve.areaPath}" fill="url(#resideo-voc-grad)"/>`);
      }
      if (vocCurve.linePath) {
        svgParts.push(
          `<path d="${vocCurve.linePath}" fill="none" stroke="#ab47bc" stroke-width="1.5"${hasCo2 ? ' stroke-dasharray="3 2"' : ""} stroke-linecap="round" vector-effect="non-scaling-stroke"/>`
        );
      }
      if (co2Curve.areaPath) {
        svgParts.push(`<path d="${co2Curve.areaPath}" fill="url(#resideo-co2-grad)"/>`);
      }
      if (co2Curve.linePath) {
        svgParts.push(
          `<path d="${co2Curve.linePath}" fill="none" stroke="#43a047" stroke-width="1.75" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`
        );
      }
      for (const dot of vocCurve.dots) {
        svgParts.push(`<circle cx="${dot.x.toFixed(1)}" cy="${dot.y.toFixed(1)}" r="2" fill="#ab47bc"/>`);
      }
      for (const dot of co2Curve.dots) {
        svgParts.push(`<circle cx="${dot.x.toFixed(1)}" cy="${dot.y.toFixed(1)}" r="2.2" fill="#43a047"/>`);
      }

      const items = [];
      if (hasCo2) {
        items.push(`
          <span class="hist-legend-item tnums">
            <span class="hist-dot" style="background:#43a047"></span>
            <span class="hist-val-main">${Math.round(data.co2.current)} ppm</span>
            <span class="hist-val-sub">${Math.round(data.co2.min)}–${Math.round(data.co2.max)}</span>
          </span>
        `);
      }
      if (hasVoc) {
        items.push(`
          <span class="hist-legend-item tnums">
            <span class="hist-dot" style="background:#ab47bc"></span>
            <span class="hist-val-main">VOC ${Math.round(data.voc.current)}</span>
            <span class="hist-val-sub">${Math.round(data.voc.min)}–${Math.round(data.voc.max)}</span>
          </span>
        `);
      }

      const qualRaw = model.airQuality || model.co2Quality;
      const qualLabel = formatCamelLabel(qualRaw);
      const tone = qualityTone(qualRaw);
      const qualCls =
        tone === "good" ? "chip-good" : tone === "warn" ? "chip-warn" : tone === "bad" ? "chip-bad" : "";

      return `
        <div class="hist-panel">
          <div class="hist-legend">
            <div class="meta-badges">${items.join("")}</div>
            ${qualLabel ? `<span class="chip ${qualCls}">${escapeHtml(qualLabel)}</span>` : ""}
          </div>
          <div class="hist-plot iaq">
            <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
              ${svgParts.join("")}
            </svg>
            ${hasCo2 ? `<span class="hist-axis-lbl tl tnums">${cMax}</span><span class="hist-axis-lbl bl tnums">${cMin}</span>` : ""}
            ${hasVoc ? `<span class="hist-axis-lbl tr tnums">${vMax}</span><span class="hist-axis-lbl br tnums">${vMin}</span>` : ""}
            <div class="hist-crosshair"></div>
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
