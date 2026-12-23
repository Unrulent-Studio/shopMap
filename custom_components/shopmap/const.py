"""Constants for shopMap."""

DOMAIN = "shopmap"
CONF_TODO_ENTITY = "todo_entity"
DEFAULT_TODO_ENTITY = "todo.shopping_list"

APP_URL = "/shopmap_app"
PANEL_PATH = "shopmap"

# Must match the section ids in app/core/sections.js (a test checks this).
SECTION_IDS = frozenset(
    (
        "produce", "bread", "deli", "meat", "fish", "cheese", "dairy", "plant",
        "eggs", "breakfast", "coffee", "baking", "pasta", "canned", "sauces",
        "world", "snacks", "sweets", "drinks", "alcohol", "household",
        "hygiene", "baby", "pet", "frozen", "checkout",
    )
)
