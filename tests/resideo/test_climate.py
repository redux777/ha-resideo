"""Climate entity: state mapping, services, hold-status parity, optimistic writes."""

from __future__ import annotations

import pytest
from homeassistant.components.climate import (
    ATTR_HVAC_ACTION,
    ClimateEntityFeature,
    HVACAction,
    HVACMode,
)
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ServiceValidationError

from .conftest import MAC, advance_time, eid, setup_integration


@pytest.fixture
def climate_id(hass: HomeAssistant, init_integration) -> str:
    return eid(hass, "climate", f"{MAC}_climate")


async def test_state_mapping(hass: HomeAssistant, climate_id: str) -> None:
    state = hass.states.get(climate_id)
    assert state.state == HVACMode.COOL
    attrs = state.attributes
    assert attrs["current_temperature"] == 76.0
    assert attrs["current_humidity"] == 56
    assert attrs["temperature"] == 76.0  # cool setpoint in COOL mode
    assert attrs["fan_mode"] == "auto"
    assert attrs["fan_modes"] == ["auto", "Circulate", "on"]  # app order
    assert attrs[ATTR_HVAC_ACTION] == HVACAction.COOLING
    assert attrs["min_temp"] == 50.0
    assert attrs["max_temp"] == 90.0
    # Schedule is OFF -> only one reachable preset -> no preset selector offered
    # (and therefore no preset_mode attribute in the state).
    features = ClimateEntityFeature(attrs["supported_features"])
    assert not features & ClimateEntityFeature.PRESET_MODE
    assert "preset_mode" not in attrs
    assert features & ClimateEntityFeature.TARGET_TEMPERATURE
    assert features & ClimateEntityFeature.FAN_MODE
    assert features & ClimateEntityFeature.TURN_OFF
    assert features & ClimateEntityFeature.TURN_ON
    # EmergencyHeat maps to no HA mode; the rest come from SystemSwitchCapabilities.
    assert state.attributes["hvac_modes"] == [
        HVACMode.OFF,
        HVACMode.HEAT,
        HVACMode.COOL,
        HVACMode.HEAT_COOL,
    ]


async def test_turn_off_and_on_services(
    hass: HomeAssistant, climate_id: str, mock_api
) -> None:
    await hass.services.async_call(
        "climate", "turn_off", {"entity_id": climate_id}, blocking=True
    )
    mock_api.async_set_system_switch.assert_awaited_with(MAC, "Off")
    assert hass.states.get(climate_id).state == HVACMode.OFF  # optimistic

    await hass.services.async_call(
        "climate", "turn_on", {"entity_id": climate_id}, blocking=True
    )
    # The ClimateEntity default picks the first of (heat_cool, heat, cool) available.
    mock_api.async_set_system_switch.assert_awaited_with(MAC, "Auto")


async def test_set_temperature_with_schedule_off_uses_permanent_hold(
    hass: HomeAssistant, climate_id: str, mock_api
) -> None:
    await hass.services.async_call(
        "climate",
        "set_temperature",
        {"entity_id": climate_id, "temperature": 74},
        blocking=True,
    )
    mock_api.async_set_cool_setpoint.assert_awaited_once_with(
        MAC, 74.0, status="PermanentHold"
    )
    assert hass.states.get(climate_id).attributes["temperature"] == 74.0  # optimistic


async def test_set_temperature_following_schedule_uses_temporary_hold(
    hass: HomeAssistant, mock_config_entry, mock_api, device_shadow
) -> None:
    device_shadow["Reported"]["ScheduleEnabled"] = True
    device_shadow["Reported"]["Setpoint"]["SetpointStatus"] = "NoHold"
    await setup_integration(hass, mock_config_entry, mock_api)
    climate_id = eid(hass, "climate", f"{MAC}_climate")

    await hass.services.async_call(
        "climate",
        "set_temperature",
        {"entity_id": climate_id, "temperature": 74},
        blocking=True,
    )
    # App parity: while following the schedule, a setpoint change is a temporary hold.
    mock_api.async_set_cool_setpoint.assert_awaited_once_with(
        MAC, 74.0, status="TemporaryHold"
    )
    assert hass.states.get(climate_id).attributes["preset_mode"] == "temporary_hold"


async def test_set_temperature_range_in_auto(
    hass: HomeAssistant, climate_id: str, mock_api
) -> None:
    await hass.services.async_call(
        "climate",
        "set_hvac_mode",
        {"entity_id": climate_id, "hvac_mode": HVACMode.HEAT_COOL},
        blocking=True,
    )
    await hass.services.async_call(
        "climate",
        "set_temperature",
        {"entity_id": climate_id, "target_temp_low": 64, "target_temp_high": 78},
        blocking=True,
    )
    mock_api.async_set_cool_setpoint.assert_awaited_once_with(
        MAC, 78.0, status="PermanentHold"
    )
    mock_api.async_set_heat_setpoint.assert_awaited_once_with(
        MAC, 64.0, status="PermanentHold"
    )
    attrs = hass.states.get(climate_id).attributes
    assert attrs["target_temp_low"] == 64.0
    assert attrs["target_temp_high"] == 78.0


async def test_set_temperature_while_off_is_rejected(
    hass: HomeAssistant, climate_id: str, mock_api
) -> None:
    await hass.services.async_call(
        "climate", "turn_off", {"entity_id": climate_id}, blocking=True
    )
    with pytest.raises(ServiceValidationError):
        await hass.services.async_call(
            "climate",
            "set_temperature",
            {"entity_id": climate_id, "temperature": 74},
            blocking=True,
        )
    mock_api.async_set_cool_setpoint.assert_not_awaited()
    mock_api.async_set_heat_setpoint.assert_not_awaited()


async def test_unsettable_preset_is_rejected(
    hass: HomeAssistant, mock_config_entry, mock_api, device_shadow
) -> None:
    # Schedule ON so the preset selector exists and OUR validation (not HA's feature
    # gate) is what rejects the read-only vacation preset.
    device_shadow["Reported"]["ScheduleEnabled"] = True
    device_shadow["Reported"]["Setpoint"]["SetpointStatus"] = "NoHold"
    await setup_integration(hass, mock_config_entry, mock_api)
    climate_id = eid(hass, "climate", f"{MAC}_climate")
    assert hass.states.get(climate_id).attributes["preset_mode"] == "none"

    with pytest.raises(ServiceValidationError):
        await hass.services.async_call(
            "climate",
            "set_preset_mode",
            {"entity_id": climate_id, "preset_mode": "vacation"},
            blocking=True,
        )
    mock_api.async_set_hold.assert_not_awaited()

    # The settable holds go through (PUT hold).
    await hass.services.async_call(
        "climate",
        "set_preset_mode",
        {"entity_id": climate_id, "preset_mode": "permanent_hold"},
        blocking=True,
    )
    mock_api.async_set_hold.assert_awaited_once_with(MAC, "PermanentHold")


async def test_optimistic_fan_mode_held_until_confirmed(
    hass: HomeAssistant, climate_id: str, mock_api, device_shadow
) -> None:
    await hass.services.async_call(
        "climate",
        "set_fan_mode",
        {"entity_id": climate_id, "fan_mode": "on"},
        blocking=True,
    )
    mock_api.async_set_fan.assert_awaited_once_with(MAC, "On")
    assert hass.states.get(climate_id).attributes["fan_mode"] == "on"

    # The debounced resync still reads the OLD shadow -> the optimistic value must hold.
    await advance_time(hass, 4)
    assert hass.states.get(climate_id).attributes["fan_mode"] == "on"

    # The device applies; the reconcile refresh confirms and the UI stays converged.
    device_shadow["Reported"]["FanSwitch"] = {"Position": "On"}
    await advance_time(hass, 11)
    assert hass.states.get(climate_id).attributes["fan_mode"] == "on"


async def test_hvac_action_off_and_fan(
    hass: HomeAssistant, mock_config_entry, mock_api, device_shadow
) -> None:
    # System off, but the blower is running (fan set to On) -> report FAN, not OFF.
    device_shadow["Reported"]["SystemSwitch"] = "Off"
    device_shadow["Reported"]["OperationStatus"]["Mode"] = "EquipmentOff"
    device_shadow["Reported"]["OperationStatus"]["FanRequest"] = True
    await setup_integration(hass, mock_config_entry, mock_api)
    climate_id = eid(hass, "climate", f"{MAC}_climate")

    assert hass.states.get(climate_id).attributes[ATTR_HVAC_ACTION] == HVACAction.FAN


async def test_emergency_heat_reads_as_heat(
    hass: HomeAssistant, mock_config_entry, mock_api, device_shadow
) -> None:
    device_shadow["Reported"]["SystemSwitch"] = "EmergencyHeat"
    await setup_integration(hass, mock_config_entry, mock_api)
    climate_id = eid(hass, "climate", f"{MAC}_climate")

    assert hass.states.get(climate_id).state == HVACMode.HEAT
    # ... and the emergency-heat switch carries the distinction.
    switch_id = eid(hass, "switch", f"{MAC}_emergency_heat")
    assert hass.states.get(switch_id).state == "on"


async def test_extra_state_attributes_and_related_entities(
    hass: HomeAssistant, mock_config_entry, mock_api, device_shadow
) -> None:
    device_shadow["Reported"]["HumidifierSetpoint"] = 40
    device_shadow["Reported"]["DehumidifierSetpoint"] = 60
    device_shadow["Reported"]["DuctTemperature"] = {
        "DischargeTemperature": 72.9,
        "ReturnTemperature": 71.7,
    }
    await setup_integration(hass, mock_config_entry, mock_api)
    climate_id = eid(hass, "climate", f"{MAC}_climate")
    attrs = hass.states.get(climate_id).attributes

    assert attrs["integration"] == "resideo"
    assert attrs["running_mode"] == "Cooling"
    assert attrs["hvac_status_summary"] == "Cooling · Stage 1/2 (68%) · Backup Heat Inactive"
    assert attrs["current_stage"] == 1
    assert attrs["heating_stages"] == 3
    assert attrs["cooling_stages"] == 2
    assert attrs["heating_system"] == "CompressorHeat"
    assert attrs["backup_heat_active"] is False
    assert attrs["emergency_heat_active"] is False
    assert attrs["emergency_heat_supported"] is True
    assert attrs["humidifier_setpoint"] == 40
    assert attrs["dehumidifier_setpoint"] == 60
    assert attrs["discharge_temperature"] == 72.9
    assert attrs["return_temperature"] == 71.7
    assert attrs["duct_temperature_delta"] == 1.2
    assert attrs["co2"] == 425.0
    assert attrs["tvoc"] == 5.0
    assert attrs["co2_quality"] == "VeryGood"
    assert attrs["voc_quality"] == "VeryGood"
    assert attrs["humidity_quality"] == "Ideal"
    assert attrs["priority_mode"] == "PickARoom"
    assert attrs["schedule_enabled"] is False
    assert attrs["schedule_period"] == "Away"
    assert attrs["feels_like_enabled"] is True
    assert attrs["adaptive_recovery_enabled"] is True
    assert attrs["adaptive_recovery_active"] is False
    assert attrs["air_filter_remaining_days"] == 0
    assert attrs["air_filter_alert"] is False
    assert attrs["has_fault"] is False
    assert attrs["fault_count"] == 0

    rooms = attrs["priority_rooms"]
    assert len(rooms) == 2
    assert rooms[0]["id"] == 0
    assert rooms[0]["name"] == "Master Bedroom"
    assert rooms[0]["temperature"] == 76.0
    assert rooms[0]["switch_entity"] == eid(hass, "switch", f"{MAC}_room0_priority")
    assert rooms[0]["temp_entity"] == eid(
        hass, "sensor", f"{MAC}_thermostat_local_temperature"
    )
    assert rooms[0]["occupancy_entity"] == eid(hass, "binary_sensor", f"{MAC}_occupancy")
    assert rooms[1]["id"] == 1
    assert rooms[1]["name"] == "Guest Room"
    assert rooms[1]["temperature"] == 74.0
    assert rooms[1]["switch_entity"] == eid(
        hass, "switch", f"{MAC}_room1_acc1_room_priority"
    )
    assert rooms[1]["temp_entity"] == eid(hass, "sensor", f"{MAC}_room1_acc1_temperature")
    assert rooms[1]["occupancy_entity"] == eid(
        hass, "binary_sensor", f"{MAC}_room1_acc1_occupancy"
    )

    related = attrs["related_entities"]
    assert related["indoor_temperature"] == eid(hass, "sensor", f"{MAC}_indoor_temperature")
    assert related["indoor_humidity"] == eid(hass, "sensor", f"{MAC}_indoor_humidity")
    assert related["heat_setpoint"] == eid(hass, "sensor", f"{MAC}_heat_setpoint")
    assert related["cool_setpoint"] == eid(hass, "sensor", f"{MAC}_cool_setpoint")
    assert related["air_quality"] == eid(hass, "sensor", f"{MAC}_air_quality")
    assert related["fan_running"] == eid(hass, "binary_sensor", f"{MAC}_fan_running")
    assert related["stage_1_active"] == eid(hass, "binary_sensor", f"{MAC}_stage_1_active")
    assert related["stage_2_active"] == eid(hass, "binary_sensor", f"{MAC}_stage_2_active")
    assert related["emergency_heat"] == eid(hass, "switch", f"{MAC}_emergency_heat")
    assert related["humidifier_setpoint"] == eid(hass, "number", f"{MAC}_humidifier_setpoint")
    assert related["dehumidifier_setpoint"] == eid(
        hass, "number", f"{MAC}_dehumidifier_setpoint"
    )
    assert related["discharge_temperature"] == eid(
        hass, "sensor", f"{MAC}_discharge_temperature"
    )
    assert related["return_temperature"] == eid(hass, "sensor", f"{MAC}_return_temperature")
    assert related["duct_temperature_delta"] == eid(
        hass, "sensor", f"{MAC}_duct_temperature_delta"
    )
    assert related["co2"] == eid(hass, "sensor", f"{MAC}_co2")
    assert related["tvoc"] == eid(hass, "sensor", f"{MAC}_tvoc")
    assert related["hvac_status_summary"] == eid(
        hass, "sensor", f"{MAC}_hvac_status_summary"
    )
    assert related["backup_heat_active"] == eid(
        hass, "binary_sensor", f"{MAC}_backup_heat_active"
    )
    assert related["priority_mode_select"] == eid(
        hass, "select", f"{MAC}_priority_mode_select"
    )
    assert related["schedule"] == eid(hass, "switch", f"{MAC}_schedule")
    assert related["feels_like"] == eid(hass, "switch", f"{MAC}_feels_like")
    assert related["adaptive_recovery"] == eid(hass, "switch", f"{MAC}_adaptive_recovery")
    assert related["air_filter_remaining"] == eid(
        hass, "sensor", f"{MAC}_air_filter_remaining"
    )
    assert related["fault"] == eid(hass, "binary_sensor", f"{MAC}_fault")
