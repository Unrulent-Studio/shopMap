"""shopMap: the shopping list as a walk through the supermarket."""

from __future__ import annotations

from pathlib import Path

from homeassistant.components import frontend
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.storage import Store

from .api import VIEWS
from .const import APP_URL, DOMAIN, PANEL_PATH


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Serve the app, its endpoints and the sidebar entry."""
    data = hass.data.setdefault(DOMAIN, {})
    data["entry"] = entry
    if "storage" not in data:
        data["storage"] = Store(hass, 1, f"{DOMAIN}.stores")
        data["stores"] = await data["storage"].async_load() or {}
        # Web routes cannot be removed again, so they are added once per start.
        await hass.http.async_register_static_paths(
            [StaticPathConfig(APP_URL, str(Path(__file__).parent / "app"), False)]
        )
        for view in VIEWS:
            hass.http.register_view(view())

    frontend.async_register_built_in_panel(
        hass,
        "iframe",
        sidebar_title="shopMap",
        sidebar_icon="mdi:cart-arrow-right",
        frontend_url_path=PANEL_PATH,
        config={"url": f"{APP_URL}/index.html"},
        require_admin=False,
    )
    entry.async_on_unload(entry.add_update_listener(_async_reload))
    return True


async def _async_reload(hass: HomeAssistant, entry: ConfigEntry) -> None:
    await hass.config_entries.async_reload(entry.entry_id)


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Remove the sidebar entry."""
    frontend.async_remove_panel(hass, PANEL_PATH)
    return True
