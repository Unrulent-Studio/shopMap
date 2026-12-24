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


MIN_SIDE, MAX_SIDE, MAX_ELEMENTS, MAX_NUMBER = 5, 48, 240, 99


def _whole(value: Any, low: int, high: int) -> bool:
    return isinstance(value, int) and not isinstance(value, bool) and low <= value <= high


def clean_tiles(raw: Any) -> dict[str, Any] | None:
    """Check a tile map: the same rules as cleanTiles in app/core/tiles.js."""
    if not isinstance(raw, dict):
        return None
    width, height, elements = raw.get("w"), raw.get("h"), raw.get("els")
    if not _whole(width, MIN_SIDE, MAX_SIDE) or not _whole(height, MIN_SIDE, MAX_SIDE):
        return None
    if not isinstance(elements, list) or len(elements) > MAX_ELEMENTS:
        return None
    out: list[dict[str, Any]] = []
    seen: set[tuple[Any, int]] = set()
    for el in elements:
        if not isinstance(el, dict) or el.get("t") not in ("s", "a", "i", "o"):
            return None
        kind, x, y = el["t"], el.get("x"), el.get("y")
        if not _whole(x, 0, width - 1) or not _whole(y, 0, height - 1):
            return None
        if not _whole(el.get("w"), 1, width - x) or not _whole(el.get("h"), 1, height - y):
            return None
        clean = {"t": kind, "x": x, "y": y, "w": el["w"], "h": el["h"]}
        # An area has one number. A shelf has one for each long side, plus a letter:
        # together they name the spot on the floor along that side.
        letter = el.get("z") if kind == "s" else "w"
        if letter not in ("f", "m", "b", "w"):
            return None
        for key in {"a": ("n",), "s": ("a", "b")}.get(kind, ()):
            number = el.get(key)
            if not _whole(number, 1, MAX_NUMBER) or (letter, number) in seen:
                return None
            seen.add((letter, number))
            clean[key] = number
        if kind == "s":
            clean["z"] = letter
        out.append(clean)
    return {"w": width, "h": height, "els": out}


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
    if "tiles" in patch:
        if patch["tiles"] is None:
            out.pop("tiles", None)
        elif (tiles := clean_tiles(patch["tiles"])) is not None:
            out["tiles"] = tiles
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
