"""Helpers deriving descriptive HVAC status and backup-heat activity."""

from __future__ import annotations

from typing import TYPE_CHECKING

from .aioresideo.const import SYSTEM_SWITCH_EMERGENCY_HEAT, SYSTEM_SWITCH_OFF

if TYPE_CHECKING:
    from .coordinator import ResideoDeviceData


def running_mode(data: ResideoDeviceData) -> str:
    """Human-readable label for what the HVAC system is currently running."""
    thermostat = data.thermostat
    if thermostat.operation_mode == "Heat":
        if thermostat.system_switch == SYSTEM_SWITCH_EMERGENCY_HEAT:
            return "Emergency Heat"
        return "Heating"
    if thermostat.operation_mode == "Cool":
        return "Cooling"
    if thermostat.fan_request or thermostat.circulation_fan_request:
        return "Fan Running"
    if thermostat.system_switch == SYSTEM_SWITCH_OFF:
        return "Off"
    return "Idle"


def is_backup_heat_active(data: ResideoDeviceData) -> bool:
    """Return whether auxiliary/emergency backup heat is currently active."""
    thermostat = data.thermostat
    config = data.configuration
    has_active_stage = (thermostat.current_stage or 0) > 0 or any(thermostat.stages_on)

    if thermostat.system_switch == SYSTEM_SWITCH_EMERGENCY_HEAT and (
        thermostat.operation_mode == "Heat" or has_active_stage
    ):
        return True

    is_heating = thermostat.operation_mode == "Heat" or (
        thermostat.operation_mode not in ("Cool", "Off")
        and thermostat.active_demand_mode == "Heat"
    )
    if (
        is_heating
        and config is not None
        and config.heating_system == "CompressorHeat"
        and (config.cooling_stages or 0) > 0
        and (config.heating_stages or 0) > config.cooling_stages
    ):
        cool_stages = config.cooling_stages
        if (thermostat.current_stage or 0) > cool_stages or any(
            thermostat.stages_on[cool_stages:]
        ):
            return True

    return False


def format_hvac_status_summary(data: ResideoDeviceData) -> str:
    """Format running mode, stage count/demand, and backup-heat status."""
    thermostat = data.thermostat
    config = data.configuration
    mode_label = running_mode(data)
    stage = thermostat.current_stage or 0

    if mode_label in ("Heating", "Emergency Heat"):
        total = config.heating_stages if config else None
        if stage > 0:
            stage_part = f"Stage {stage}/{total}" if total else f"Stage {stage}"
            if thermostat.demand:
                stage_part = f"{stage_part} ({thermostat.demand}%)"
        else:
            stage_part = "Stage 0"
    elif mode_label == "Cooling":
        total = config.cooling_stages if config else None
        if stage > 0:
            stage_part = f"Stage {stage}/{total}" if total else f"Stage {stage}"
            if thermostat.demand:
                stage_part = f"{stage_part} ({thermostat.demand}%)"
        else:
            stage_part = "Stage 0"
    else:
        stage_part = "Stage 0"

    backup_part = (
        "Backup Heat Active" if is_backup_heat_active(data) else "Backup Heat Inactive"
    )
    return f"{mode_label} · {stage_part} · {backup_part}"
