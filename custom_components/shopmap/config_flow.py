"""Set up shopMap from the Home Assistant settings."""

from __future__ import annotations

from typing import Any

import voluptuous as vol

from homeassistant.config_entries import (
    ConfigEntry,
    ConfigFlow,
    ConfigFlowResult,
    OptionsFlow,
)
from homeassistant.core import callback
from homeassistant.helpers import selector

from .const import CONF_TODO_ENTITY, DEFAULT_TODO_ENTITY, DOMAIN


def _schema(current: str) -> vol.Schema:
    return vol.Schema(
        {
            vol.Required(CONF_TODO_ENTITY, default=current): selector.EntitySelector(
                selector.EntitySelectorConfig(domain="todo")
            )
        }
    )


class ShopMapConfigFlow(ConfigFlow, domain=DOMAIN):
    """Ask which to-do list holds the shopping list."""

    VERSION = 1

    async def async_step_user(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        if user_input is not None:
            return self.async_create_entry(title="shopMap", data=user_input)
        lists = self.hass.states.async_entity_ids("todo")
        default = DEFAULT_TODO_ENTITY if DEFAULT_TODO_ENTITY in lists or not lists else lists[0]
        return self.async_show_form(step_id="user", data_schema=_schema(default))

    @staticmethod
    @callback
    def async_get_options_flow(config_entry: ConfigEntry) -> OptionsFlow:
        return ShopMapOptionsFlow()


class ShopMapOptionsFlow(OptionsFlow):
    """Change the to-do list later."""

    async def async_step_init(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        if user_input is not None:
            return self.async_create_entry(data=user_input)
        entry = self.config_entry
        current = (
            entry.options.get(CONF_TODO_ENTITY)
            or entry.data.get(CONF_TODO_ENTITY)
            or DEFAULT_TODO_ENTITY
        )
        return self.async_show_form(step_id="init", data_schema=_schema(current))
