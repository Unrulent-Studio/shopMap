"""Store maps: the same merge rules as applyPatch in app/core/layout.js."""

from __future__ import annotations

import math
import re
import unicodedata
from typing import Any

from .const import SECTION_IDS

MIN_AISLES, MAX_AISLES = 2, 14
_ONE = r"(?:a\d{1,2}-[fmb]|w\d{1,2})"
SLOT = re.compile(rf"^{_ONE}$")
# A section can be in up to three spots, or "?" when its place is not known.
SECTION_SLOTS = re.compile(rf"^(?:\?|{_ONE}(?:,{_ONE}){{0,2}})$")
STORE_ID = re.compile(r"^[a-z]+-[a-z0-9]{1,40}$")


def normalize(text: str) -> str:
    """Reduce a product name to the form the app uses as a key."""
    text = unicodedata.normalize("NFD", text.lower().replace("ß", "ss"))
    text = "".join(
        c if c.isalnum() else " "
        for c in text
        if not unicodedata.category(c).startswith("M")
    )
    return " ".join(text.split())


def new_layout(store_id: str) -> dict[str, Any]:
    """Return an empty map for a store."""
    return {
        "id": store_id,
        "name": "Store",
        "aisles": 6,
        "entrance": "right",
        "checkout": "opposite",
        "gap": False,
        "sections": {},
        "products": {},
    }


def _number(value: Any) -> bool:
    return (
        isinstance(value, (int, float))
        and not isinstance(value, bool)
        and math.isfinite(value)
    )


def apply_patch(layout: dict[str, Any], patch: dict[str, Any]) -> dict[str, Any]:
    """Merge a change into a map. Anything unknown or malformed is dropped."""
    out = {
        **layout,
        "sections": dict(layout.get("sections", {})),
        "products": dict(layout.get("products", {})),
    }
    name = patch.get("name")
    if isinstance(name, str) and name.strip():
        out["name"] = name.strip()[:120]
    aisles = patch.get("aisles")
    if isinstance(aisles, int) and not isinstance(aisles, bool):
        out["aisles"] = min(MAX_AISLES, max(MIN_AISLES, aisles))
    if patch.get("entrance") in ("left", "right"):
        out["entrance"] = patch["entrance"]
    if isinstance(patch.get("gap"), bool):
        out["gap"] = patch["gap"]
    if patch.get("checkout") in ("same", "opposite"):
        out["checkout"] = patch["checkout"]
    if _number(patch.get("lat")) and _number(patch.get("lon")):
        out["lat"], out["lon"] = patch["lat"], patch["lon"]

    for field in ("sections", "products"):
        changes = patch.get(field)
        if not isinstance(changes, dict):
            continue
        for key, slot in changes.items():
            if not isinstance(key, str):
                continue
            if field == "sections":
                if key not in SECTION_IDS:
                    continue
            elif not key or len(key) > 100 or key != normalize(key):
                continue
            if slot is None:
                out[field].pop(key, None)
            elif isinstance(slot, str) and (
                SECTION_SLOTS if field == "sections" else SLOT
            ).match(slot):
                out[field][key] = slot
    return out
