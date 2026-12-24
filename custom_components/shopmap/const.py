"""Constants for shopMap."""

DOMAIN = "shopmap"
CONF_TODO_ENTITY = "todo_entity"
DEFAULT_TODO_ENTITY = "todo.shopping_list"

APP_URL = "/shopmap_app"
PANEL_PATH = "shopmap"

# Must match the section ids in app/core/sections.js (a test checks this).
SECTION_IDS = frozenset(
    (
        "produce", "bread", "bakery", "deli", "meat", "fish", "cheese",
        "dairy", "yogurt", "plant", "eggs", "breakfast", "coffee", "baking",
        "pasta", "canned", "sauces", "oil", "spices", "world", "snacks",
        "nuts", "sweets", "drinks", "juice", "alcohol", "wine", "household",
        "paper", "hygiene", "health", "cosmetics", "baby", "pet", "frozen",
        "icecream", "checkout", "flowers", "magazines", "ready", "freefrom",
        "kitchen", "stationery", "clothing", "toys", "offers", "bottles",
    )
)
