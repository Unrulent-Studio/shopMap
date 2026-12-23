# shopMap

Turns your shopping list into a walk through your supermarket: shortest sensible
route, cold and frozen goods towards the end.

## Run

Needs Node 22 or newer. There is nothing to install.

```bash
npm start
```

Then open http://localhost:8080. Tests: `npm test`.

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT`, `HOST` | `8080`, `127.0.0.1` | Where to listen |
| `APP_TOKEN` | | Access token. Required when `HOST` is not local. Enter it in the app under Import |
| `DATA_DIR` | `./data` | Store maps and received lists |
| `HA_URL`, `HA_TOKEN` | | Home Assistant address and a long-lived access token |
| `HA_ENTITY` | `todo.shopping_list` | The to-do list to use |

On a phone, serve it over **HTTPS** (reverse proxy, Tailscale, Cloudflare Tunnel).
Browsers only allow location and offline use on secure pages.

The `public` folder also works alone on any static host, without Home Assistant,
received lists or shared store maps.

## Where product locations come from

Our search found no German or Dutch chain with a public feed of shelf positions,
so shopMap builds the map itself:

1. **Template.** Every store starts as a typical supermarket, giving a usable route at once.
   These positions are marked "best guess".
2. **Basics you can count.** On the Store tab: number of aisles, entrance side, cross-aisle.
   Tap spots to say what is there.
3. **Shopping.** Ticking an item where the app sent you confirms its section. "Not here" plus one
   tap on the map corrects it: the whole section if it was a guess, otherwise only that product.
4. **Sharing.** Everyone using the same server improves the same map. Stores are identified by
   their OpenStreetMap id, and changes merge per section, so nobody overwrites a whole map.

## Getting lists in

- **Type or paste** anything: `2x milk`, `500 g pasta`, checklists from Notes.
- **Home Assistant**: open items are fetched, ticked items are completed there. This covers any app
  that Home Assistant exposes as a to-do list.
- **iPhone Notes**: Apple has no Notes API, so use a Shortcut: find the note, URL-encode its text,
  open `https://your-address/?items=<text>`.
- **Anything else** (n8n, Shortcuts, scripts): `POST /api/inbox` with `Authorization: Bearer <APP_TOKEN>`
  and JSON `{"items": ["milk", "bread"]}` or `{"text": "milk\nbread"}`.
- **Android**: install the app and share text to it.

## How the route is calculated

Items become stops, and distances follow aisles and corridors. The route minimises
*metres walked + metres cold goods spend in the cart*, with frozen counting more than chilled.
Up to 13 stops the result is the exact optimum of that cost (dynamic programming); beyond that, a
local search finds a good route. The route is recalculated from where you are after every tick.

Finding stores sends your position or the address you type to OpenStreetMap services
(Overpass, Nominatim), and nowhere else.
