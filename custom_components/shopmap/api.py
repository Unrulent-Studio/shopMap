"""HTTP endpoints the shopMap app talks to. All of them need a signed-in user."""

from __future__ import annotations

from http import HTTPStatus
from typing import Any

from aiohttp import web

from homeassistant.components.http import KEY_HASS, HomeAssistantView
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError

from .const import CONF_TODO_ENTITY, DEFAULT_TODO_ENTITY, DOMAIN
from .layout import STORE_ID, apply_patch, new_layout

MAX_STORES = 500


def _entity(hass: HomeAssistant) -> str:
    entry = hass.data[DOMAIN]["entry"]
    return (
        entry.options.get(CONF_TODO_ENTITY)
        or entry.data.get(CONF_TODO_ENTITY)
        or DEFAULT_TODO_ENTITY
    )


async def _body(request: web.Request) -> dict[str, Any] | None:
    try:
        data = await request.json()
    except ValueError:
        return None
    return data if isinstance(data, dict) else None


class StatusView(HomeAssistantView):
    """Tell the app what this server can do."""

    url = "/api/shopmap/status"
    name = "api:shopmap:status"

    async def get(self, request: web.Request) -> web.Response:
        return self.json({"homeAssistant": True, "inbox": False})


class ItemsView(HomeAssistantView):
    """Open items of the to-do list."""

    url = "/api/shopmap/ha/items"
    name = "api:shopmap:items"

    async def get(self, request: web.Request) -> web.Response:
        hass = request.app[KEY_HASS]
        entity = _entity(hass)
        try:
            result = await hass.services.async_call(
                "todo",
                "get_items",
                {"entity_id": entity, "status": ["needs_action"]},
                blocking=True,
                return_response=True,
            )
        except (HomeAssistantError, ValueError) as err:
            return self.json_message(
                f"Could not read {entity}: {err}", HTTPStatus.BAD_GATEWAY
            )
        items = ((result or {}).get(entity) or {}).get("items", [])
        return self.json(
            [
                {
                    "uid": item.get("uid") or item.get("summary"),
                    "name": item.get("summary", ""),
                    "note": item.get("description") or "",
                }
                for item in items
                if item.get("summary")
            ]
        )


class CompleteView(HomeAssistantView):
    """Tick an item off, or back on."""

    url = "/api/shopmap/ha/complete"
    name = "api:shopmap:complete"

    async def post(self, request: web.Request) -> web.Response:
        hass = request.app[KEY_HASS]
        data = await _body(request)
        uid = data.get("uid") if data else None
        if not isinstance(uid, str) or not uid:
            return self.json_message("uid missing", HTTPStatus.BAD_REQUEST)
        status = "needs_action" if data.get("done") is False else "completed"
        try:
            await hass.services.async_call(
                "todo",
                "update_item",
                {"entity_id": _entity(hass), "item": uid, "status": status},
                blocking=True,
            )
        except (HomeAssistantError, ValueError) as err:
            return self.json_message(str(err), HTTPStatus.BAD_GATEWAY)
        return self.json({"ok": True})


class StoreView(HomeAssistantView):
    """Store maps shared by everyone in the home."""

    url = "/api/shopmap/stores/{store_id}"
    name = "api:shopmap:store"

    async def get(self, request: web.Request, store_id: str) -> web.Response:
        stores = request.app[KEY_HASS].data[DOMAIN]["stores"]
        if store_id not in stores:
            return self.json_message(
                "Nobody has mapped this store yet", HTTPStatus.NOT_FOUND
            )
        return self.json(stores[store_id])

    async def patch(self, request: web.Request, store_id: str) -> web.Response:
        data = request.app[KEY_HASS].data[DOMAIN]
        stores = data["stores"]
        patch = await _body(request)
        if patch is None or not STORE_ID.match(store_id):
            return self.json_message("Invalid request", HTTPStatus.BAD_REQUEST)
        if store_id not in stores and len(stores) >= MAX_STORES:
            return self.json_message("Too many stores", HTTPStatus.BAD_REQUEST)
        stores[store_id] = apply_patch(stores.get(store_id) or new_layout(store_id), patch)
        data["storage"].async_delay_save(lambda: stores, 2)
        return self.json(stores[store_id])


VIEWS = (StatusView, ItemsView, CompleteView, StoreView)
