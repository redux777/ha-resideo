"""Binary sensors — most notably the connectivity sensor's offline behavior."""

from __future__ import annotations

from homeassistant.core import HomeAssistant

from .conftest import MAC, eid, setup_integration


async def test_binary_sensor_states(hass: HomeAssistant, init_integration) -> None:
    assert hass.states.get(eid(hass, "binary_sensor", f"{MAC}_online")).state == "on"
    assert hass.states.get(eid(hass, "binary_sensor", f"{MAC}_fault")).state == "off"
    assert hass.states.get(eid(hass, "binary_sensor", f"{MAC}_vacation_hold")).state == "off"
    # Remote room sensor motion/occupancy (sub-device).
    assert hass.states.get(eid(hass, "binary_sensor", f"{MAC}_room1_acc1_motion")).state == "off"


async def test_online_sensor_reports_off_when_device_offline(
    hass: HomeAssistant, mock_config_entry, mock_api, device_shadow
) -> None:
    """The connectivity sensor's whole job is to report the offline state — it must show
    'off', not become unavailable with everything else."""
    device_shadow["Reported"]["Online"] = False
    await setup_integration(hass, mock_config_entry, mock_api)

    assert hass.states.get(eid(hass, "binary_sensor", f"{MAC}_online")).state == "off"
    # Everything else on the device is rightly unavailable.
    assert hass.states.get(eid(hass, "climate", f"{MAC}_climate")).state == "unavailable"
    assert (
        hass.states.get(eid(hass, "sensor", f"{MAC}_indoor_temperature")).state
        == "unavailable"
    )


async def test_backup_heat_active_binary_sensor(
    hass: HomeAssistant, mock_config_entry, mock_api, device_shadow
) -> None:
    await setup_integration(hass, mock_config_entry, mock_api)
    backup_eid = eid(hass, "binary_sensor", f"{MAC}_backup_heat_active")
    assert hass.states.get(backup_eid).state == "off"

    # Stage 3 on 2-cool/3-heat compressor heat pump turns backup heat ON
    device_shadow["Reported"]["SystemSwitch"] = "Heat"
    device_shadow["Reported"]["OperationStatus"]["Mode"] = "Heat"
    device_shadow["Reported"]["HeatAndCoolDemand"] = {
        "CurrentStage": 3,
        "Demand": 100,
        "Mode": "Heat",
        "StagesOn": [True, True, True, False],
    }
    await mock_config_entry.runtime_data.async_refresh()
    await hass.async_block_till_done()
    assert hass.states.get(backup_eid).state == "on"

    # Emergency heat active turns backup heat ON even on stage 1
    device_shadow["Reported"]["SystemSwitch"] = "EmergencyHeat"
    device_shadow["Reported"]["HeatAndCoolDemand"]["CurrentStage"] = 1
    device_shadow["Reported"]["HeatAndCoolDemand"]["StagesOn"] = [
        True,
        False,
        False,
        False,
    ]
    await mock_config_entry.runtime_data.async_refresh()
    await hass.async_block_till_done()
    assert hass.states.get(backup_eid).state == "on"

    # Idle turns backup heat OFF even if mode remains EmergencyHeat
    device_shadow["Reported"]["OperationStatus"]["Mode"] = "EquipmentOff"
    device_shadow["Reported"]["HeatAndCoolDemand"]["CurrentStage"] = 0
    device_shadow["Reported"]["HeatAndCoolDemand"]["StagesOn"] = [False] * 4
    await mock_config_entry.runtime_data.async_refresh()
    await hass.async_block_till_done()
    assert hass.states.get(backup_eid).state == "off"
