"""Frontend resource registration for the Resideo integration."""

from __future__ import annotations

import logging
import pathlib

from homeassistant.components.frontend import DATA_EXTRA_MODULE_URL, add_extra_js_url
from homeassistant.components.http import StaticPathConfig
from homeassistant.const import EVENT_HOMEASSISTANT_STARTED
from homeassistant.core import Event, HomeAssistant, callback
from homeassistant.helpers.event import async_call_later

from ..const import DOMAIN

_LOGGER = logging.getLogger(__name__)

URL_BASE = "/resideo"
CARD_FILENAME = "resideo-thermostat-card.js"
CARD_VERSION = "0.5.1"
CARD_PATH = f"{URL_BASE}/{CARD_FILENAME}"
CARD_URL = f"{CARD_PATH}?v={CARD_VERSION}"


async def async_register_frontend(hass: HomeAssistant) -> None:
    """Serve and register the bundled thermostat card JS module."""
    if getattr(hass, "http", None) is None:
        return

    store = hass.data.setdefault(DOMAIN, {})
    if not store.get("frontend_registered"):
        store["frontend_registered"] = True

        frontend_dir = str(pathlib.Path(__file__).parent)
        try:
            await hass.http.async_register_static_paths(
                [StaticPathConfig(URL_BASE, frontend_dir, False)]
            )
        except RuntimeError:
            _LOGGER.debug("Resideo static path %s is already registered", URL_BASE)

    async def _register_with_frontend_and_lovelace(
        _event: Event | None = None,
    ) -> None:
        if DATA_EXTRA_MODULE_URL in hass.data:
            add_extra_js_url(hass, CARD_URL)
        await _async_ensure_lovelace_resource(hass)

    if DATA_EXTRA_MODULE_URL in hass.data:
        await _register_with_frontend_and_lovelace()
    else:
        hass.bus.async_listen_once(
            EVENT_HOMEASSISTANT_STARTED, _register_with_frontend_and_lovelace
        )


async def _async_ensure_lovelace_resource(
    hass: HomeAssistant, attempt: int = 0
) -> None:
    """Register or update the card module in Lovelace storage resources."""
    lovelace = hass.data.get("lovelace")
    if lovelace is None:
        if attempt < 6:

            @callback
            def _retry(_now: object) -> None:
                hass.async_create_task(
                    _async_ensure_lovelace_resource(hass, attempt + 1)
                )

            async_call_later(hass, 5, _retry)
        return

    mode = getattr(lovelace, "resource_mode", None)
    if mode is None and isinstance(lovelace, dict):
        mode = lovelace.get("mode")
    if mode != "storage":
        return

    resources = getattr(lovelace, "resources", None)
    if resources is None and isinstance(lovelace, dict):
        resources = lovelace.get("resources")
    if resources is None:
        return

    if not getattr(resources, "loaded", True):
        if attempt < 12:

            @callback
            def _retry_load(_now: object) -> None:
                hass.async_create_task(
                    _async_ensure_lovelace_resource(hass, attempt + 1)
                )

            async_call_later(hass, 5, _retry_load)
        return

    for item in resources.async_items():
        url = str(item.get("url", ""))
        if url.split("?", 1)[0] == CARD_PATH:
            if url != CARD_URL:
                await resources.async_update_item(
                    item["id"], {"res_type": "module", "url": CARD_URL}
                )
            return

    await resources.async_create_item({"res_type": "module", "url": CARD_URL})
