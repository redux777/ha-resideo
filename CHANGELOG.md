# Changelog

## [v0.5.1] - 2026-12-04

### Added
- **Collapsible Climate, Stage Runtime & Air Quality History Graph (`show_history_graph`)**:
  - Added a toggleable **History & Runtime** section (`show_history_graph: true` in `SECTION_META` & `DEFAULT_SECTIONS`), **collapsed by default**, to both the augmented Thermostat dashboard card and the Thermostat **More Info** flyout (`<resideo-thermostat-extensions>`).
  - Lazy-fetches Home Assistant recorder history (`/api/history/period`) on first expand with a 90-second per-entity/window cache and compact `6h` / `24h` / `48h` selector pills (once loaded, collapsing retains a quick runtime summary line in the header).
  - **Indoor Temperature & Humidity**: Dual-axis monotone SVG curves for priority-averaged indoor temperature and indoor `% RH` paired with heat/cool setpoint step lines and corner min/max bounds.
  - **HVAC Mode/Stage & Moisture Runtime Swimlanes**: Color-coded timeline bars and total duration badges for **HVAC** (`Heat S1`, `Heat S2`, `Aux Heat`, `Cool S1`, `Cool S2`, and `Fan Only` per-stage breakdowns), **Humidifier**, and **Dehumidifier** runtimes across aligned time ticks.
  - **Indoor Air Quality Chart**: Dual-axis **CO₂** (`ppm`, with subtle `800`/`1200 ppm` threshold shading) and **VOC** index curves with overall air quality pill.
  - **Touch & Hover Scrubbing**: Synchronized crosshair line across all three panels paired with a pinned scrub bar showing the exact timestamp, temperature, humidity, HVAC mode/stage, humidifier/dehumidifier activity, CO₂, and VOC at the cursor.
- **Expanded `related_entities` Attributes (`climate.py`, `frontend/__init__.py`)**:
  - Exposed `indoor_temperature`, `thermostat_temperature_actual`, `indoor_humidity`, `heat_setpoint`, `cool_setpoint`, `air_quality`, `fan_running`, and `stage_1_active`–`stage_4_active` in `ResideoClimate.extra_state_attributes["related_entities"]` for direct history/card discovery.
  - Updated frontend registration (`CARD_VERSION = "0.5.1"`) so reloading the config entry or restarting Home Assistant refreshes the Lovelace module resource URL.

### Screenshots

<table>
  <tr>
    <th align="center">Expanded History &amp; Runtime Graph</th>
    <th align="center">Collapsed by Default on Card</th>
  </tr>
  <tr>
    <td align="center" valign="top">
      <img src="docs/images/thermostat-history-graph.png" width="380" alt="Resideo Thermostat card showing the expanded History &amp; Runtime section with Indoor Temp/Humidity curve, HVAC Stage + Humidifier/Dehumidifier runtime swimlanes, CO2/VOC Air Quality chart, and synchronized scrub bar" />
    </td>
    <td align="center" valign="top">
      <img src="docs/images/thermostat-card-augmented.png" width="380" alt="Augmented Resideo Thermostat dashboard card showing History &amp; Runtime collapsed by default at the bottom" />
    </td>
  </tr>
</table>

## [v0.5.0] - 2026-12-02

### Added
- **Bundled Augmented Thermostat Card & Default More-Info Flyout**: Automatically registers `/resideo/resideo-thermostat-card.js` as a Lovelace module (works out of the box with zero HACS or manual resource configuration) and provides:
  - Auto-augmentation of native Home Assistant `<hui-thermostat-card>` dashboard cards and the default Thermostat **More Info** flyout (`<resideo-thermostat-extensions surface="more-info">` under a native **System & Telemetry** header).
  - Standalone `custom:resideo-thermostat-card` plus visual Lovelace card editor (`<resideo-thermostat-card-editor>`).
  - Inline **Customize** drawer (via top-right cog button on cards or `Customize` pill in the More Info flyout) with per-card toggles saved in `localStorage` across 8 toggleable sections:
    1. **HVAC Status, Stages & Backup Heat** (`Heating` / `Cooling` / `Emergency Heat` / `Fan Running` / `Idle` + `S1`/`S2`/`AUX` stage pills, demand %, active hold pill, `Humidifying`/`Dehumidifying`, backup heat status, and conditional air filter / fault alert chips).
    2. **Room Priority & Sensor Selection** (`Pick a Room` / `Follow Me` segmented control with expandable per-room temperature and occupancy chips).
    3. **Schedule & Hold Control** (Schedule toggle switch, active schedule period + hold state, and 1-tap `Resume` button).
    4. **Emergency Heat Toggle** (Quick aux/gas backup furnace override switch when supported).
    5. **Comfort Options** (`Feels Like` and `Adaptive Recovery` compact toggles).
    6. **Humidify & Dehumidify Setpoints** (`±` target steppers + live indoor RH quality badge).
    7. **Duct Temperatures** (`Supply`, `Return`, and `ΔT` air-handler strip).
    8. **Indoor Air Quality** (`CO₂` ppm and `VOC` index chips with quality badges).
- **Rich HVAC Telemetry & Summary Entities**:
  - Added `sensor` entity `hvac_status_summary` (human-readable running mode, active stage, demand, and backup heat summary) and `binary_sensor` entity `backup_heat_active`.
  - Exposed comprehensive staging, IAQ, duct, humidity setpoint, priority room, and `related_entities` mapping in `ResideoClimate.extra_state_attributes` (with post-setup coordinator refresh so linked entity IDs populate immediately on startup).

### Screenshots

<table>
  <tr>
    <th align="center">Augmented Dashboard Card</th>
    <th align="center">More-Info Flyout &amp; Customize Drawer</th>
  </tr>
  <tr>
    <td align="center" valign="top">
      <img src="docs/images/thermostat-card-augmented.png" width="380" alt="Augmented Resideo Thermostat dashboard card showing HVAC staging, room priority chips, schedule/emergency heat controls, humidity setpoints, duct temperatures, and indoor air quality" />
    </td>
    <td align="center" valign="top">
      <img src="docs/images/thermostat-flyout-customize.png" width="380" alt="Home Assistant Thermostat More-Info flyout showing System &amp; Telemetry with the open Customize drawer" />
    </td>
  </tr>
</table>

## [v0.4.4] - 2026-11-24

### Fixed
- **`FollowMe` Room Priority Mode `400 InvalidInput` (`client.py`, `coordinator.py`, `aioresideo/__init__.py`)**:
  - Omitted `SelectedRooms` from `PUT /v1/devices/thermostats/{mac}/priority` when `PriorityType` is `"FollowMe"` (Resideo's API rejects `"FollowMe"` requests carrying `SelectedRooms` with `400 InvalidInput: FollowMe is not valid with SelectedRooms`).
  - Cached the last non-empty `SelectedRooms` per thermostat in `ResideoDataUpdateCoordinator` so switching `PickARoom` → `FollowMe` → `PickARoom` restores the user's multi-room selection instead of collapsing back to `[0]`.
  - Automatically transition `PriorityType` back to `"PickARoom"` if a per-room priority switch (`switch.*_room_priority`) is toggled while `"FollowMe"` is active.

## [v0.4.3] - 2026-11-07

### Added
- **Humidifier & Dehumidifier Setpoint Controls (`number.py`, `client.py`, `configuration.py`)**:
  - Exposed writable **Humidifier setpoint** (`number.*_humidifier_setpoint`) and **Dehumidifier setpoint** (`number.*_dehumidifier_setpoint`) slider controls under **Controls** (`PUT .../humidifier/setpoint` and `PUT .../dehumidifier/setpoint` with `{"SetPointValue": <int>}`), dynamically bounded by `HumidificationMinimumSetpoint` / `HumidificationMaximumSetpoint` and `DehumidificationMinimumSetpoint` / `DehumidificationMaximumSetpoint` in `/configuration`.
- **Standalone Fan Mode Control (`select.py`)**:
  - Exposed a standalone **Fan mode** selector (`select.*_fan_mode`) under **Controls** for switching between `Auto`, `Circulate`, and `On` directly from device and area overview cards (`PUT .../fanSwitch`).

### Fixed
- **Clean Up Wireless Sensor Motion Fallback (`rooms.py`, `merge.py`)**:
  - Removed the `OverallMotion` and `OccupancyDet` motion overrides so `ResideoAccessory.motion` strictly reflects raw `MotionDet` while preserving the EIM `AccessoryId` enumeration fix in `_sensor_push_target`.

## [v0.4.2] - 2026-11-06

### Fixed
- **Prevent Stale `Room.OverallMotion` from Locking Wireless Sensor Motion `on` (`rooms.py`, `merge.py`)**:
  - Removed the `RoomOverallMotion` fallback from `ResideoAccessory.motion` because the REST `/group/0/rooms` `Rooms[i].OverallMotion` field lags behind per-accessory `Sensor` push events (`OccupancyDet: false`), which previously prevented `binary_sensor.*_motion` from clearing when `OccupancyDet` turned `off`.
  - `ResideoAccessory.motion` on `Model 4354` sensors now strictly tracks live `MotionDet || OccupancyDet`, and live `Rooms` push events synchronize both `MotionDet` and `OccupancyDet`.

## [v0.4.1] - 2026-11-06

### Changed
- **Promote Room Priority Switches & Priority Mode Selector to Controls (`switch.py`, `select.py`)**:
  - Removed `EntityCategory.CONFIG` from `ResideoRoomPrioritySwitch`, `ResideoThermostatRoomPrioritySwitch`, and `ResideoPriorityTypeSelect` so they appear under **Controls** (instead of **Configuration**) on device pages and are automatically surfaced in Home Assistant room/area overview cards.

## [v0.4.0] - 2026-11-06

### Added
- **Room Priority Control (`switch` & `select`)**:
  - Added per-room priority switches (`switch.*_room_priority`) on every wireless room sensor sub-device and a built-in thermostat room priority switch (`switch.*_include_thermostat_room_in_priority`) to dynamically include or exclude rooms from temperature averaging (`SelectedRooms`).
  - Added a thermostat Priority Mode selector (`select.*_priority_mode`) to switch between `PickARoom` and `FollowMe`.
  - Added shared optimistic override coalescing (`priority_override`) in `ResideoDataUpdateCoordinator` so back-to-back room toggles compose into a single coherent `/priority` payload without clobbering each other during the cloud reconciliation window.
  - Added `sensor.*_active_priority_rooms` displaying the human-readable list of rooms currently participating in priority averaging.
- **EIM Duct Temperature Probes (`sensor`)**:
  - Exposed **Discharge duct temperature** (`DischargeTemperature`), **Return duct temperature** (`ReturnTemperature`), and **Duct temperature delta ($\Delta T$)** (`DischargeTemperature - ReturnTemperature`) when probes are wired to an Equipment Interface Module (EIM).
  - Added live SignalR stream merging (`_merge_duct_temperature`) for `DuctTemperature` events (`DischargeTemp` / `ReturnTemp`).
- **Whole-Home Humidifier & Dehumidifier Entities (`binary_sensor` & `sensor`)**:
  - Exposed live running binary sensors for **Humidifier** (`HumidifierRequest`) and **Dehumidifier** (`DehumidifierRequest`), plus **Dehumidification away active** (`DehumAway.Active`).
  - Exposed target setpoints (`HumidifierSetpoint`, `DehumidifierSetpoint`), **Humidifier deadband**, **Dehumidifier away setpoint**, **Dehumidifier away cool setpoint**, and **Windows protection** (frost level `1–10` and condensation protection percentage).
  - Added live SignalR stream merging (`_merge_humidification`) for `Humidification` push events.
- **HVAC Stage & Equipment Diagnostics (`binary_sensor` & `sensor`)**:
  - Exposed individual stage running binary sensors (`stage_1_active` through `stage_4_active` from `HeatAndCoolDemand.StagesOn[0..3]`), **Active demand mode** (`HeatAndCoolDemand.Mode`), **Active HVAC stages**, and **EIM status** (`Model 4353`).
- **Local Wall-Unit vs. Priority Averaged Readings (`sensor`)**:
  - Exposed **Thermostat local temperature**, **Thermostat temperature (actual)** (3-decimal precision thermistor reading), and **Thermostat local humidity** directly from the wall unit (`AccessoryId: 0`), distinct from the multi-room priority average (`DisplayedIndoorTemperature`).
- **Alert Thresholds & Maintenance Diagnostics (`sensor`)**:
  - Exposed **High/Low temperature alert thresholds** (`FaultThresholds.TemperatureHighThreshold` / `TemperatureLowThreshold`), **High/Low humidity alert thresholds** (`HumidityHighThreshold` / `HumidityLowThreshold`), **Air filter life** (`RestartDays`), **Backlight intensity**, and **Last connectivity change** timestamp.

### Fixed
- **Wireless Room Sensor (`Model 4354`) Motion & Occupancy Detection (`merge.py`, `rooms.py`)**:
  - Fixed off-by-one SignalR `Sensor` push routing on systems with a RedLINK Equipment Interface Module (`AccessoryId: 1`, `Type: "EI"`), where the first wireless room sensor (`AccessoryId: 2`) arrives under header `AccessoryId: 1`.
  - Fixed `binary_sensor.*_motion` remaining permanently `off` on `Model 4354` wireless room sensors (which report `MotionDet: false` while toggling `OccupancyDet: true` and room-level `OverallMotion: true`) by falling back to `OccupancyDet` / `RoomOverallMotion`.
  - Propagated room-level `OverallMotion` changes from `LiveFeed` `Rooms` events down to child accessories.
