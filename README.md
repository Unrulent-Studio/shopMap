# shopMap

Your shopping list as the shortest walk through your supermarket, on a real map
of the store, with chilled and frozen items picked up last.

![List, route and sharing screens](docs/screens.png)

- **A map, not just a sorted list.** See the aisles, your route and the next stop.
- **Cold goods last.** The route weighs walking distance against how long chilled
  and frozen items sit in the cart. You choose how strict.
- **Home Assistant built in.** Reads your to-do list and ticks items off there.
- **Any phone.** It is a web app: iPhone, Android or desktop, and it works offline in the store.
- **Community maps.** Stores get better with every shopper, and the data is open.
- **Private by design.** No account, no tracking, no project server. See [PRIVACY.md](PRIVACY.md).

## Install

### Home Assistant (HACS)

Works on every kind of Home Assistant installation.

1. In HACS open the menu (⋮) → **Custom repositories**, add
   `https://github.com/Unrulent-Studio/shopMap` with type **Integration**.
2. Install **shopMap** and restart Home Assistant.
3. **Settings → Devices & services → Add integration → shopMap**, and pick the
   to-do list that holds your shopping list.

shopMap then appears in the sidebar. It uses your Home Assistant sign-in, reads
the open items of that list and ticks them off as you shop. Any list Home
Assistant knows works (Bring!, Todoist, Google Tasks, local lists). Store maps
you correct are shared by everyone in your home.

### In the browser, without a server

The folder `custom_components/shopmap/app` is the complete app and runs on any
static host over HTTPS. This repository can publish it with GitHub Pages: enable
Pages with source "GitHub Actions" and set the repository variable
`DEPLOY_PAGES` to `true`. Lists are typed, pasted or sent by link
(`?items=milk%0Abread`).

### Your own server

For use without Home Assistant's sidebar, or with lists sent from other tools.
Needs Node 22 or newer and has no dependencies.

```bash
cd server
```

```bash
npm start
```

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT`, `HOST` | `8080`, `127.0.0.1` | Where to listen |
| `APP_TOKEN` | | Access token. Required when `HOST` is not local. Enter it in the app under Import |
| `DATA_DIR` | `./data` | Store maps and received lists |
| `HA_URL`, `HA_TOKEN` | | Home Assistant address and a long-lived access token |
| `HA_ENTITY` | `todo.shopping_list` | The to-do list to use |

Put it behind HTTPS: phones only allow location and offline use on secure pages.
Other tools can send lists with `POST /api/inbox` (`Authorization: Bearer <APP_TOKEN>`,
JSON `{"items": ["milk", "bread"]}`).

## How a store gets its map

No supermarket chain we found publishes shelf positions, so the map is built by shoppers:

1. **Other shoppers.** If someone has shared the store, you start with their map.
2. **The chain's typical store** fills the gaps: a Lidl starts smaller and
   differently than a Kaufland or a dm. Chains in Germany, Austria and the
   Netherlands are recognised, including drugstores. This is clearly marked as
   "best guess".
3. **You.** Ticking an item where the app sent you confirms the spot. "Not here"
   and one tap on the map corrects it. On the Store tab you set the number of
   aisles and the entrance side.
4. **Share this map** sends your confirmed spots to the community data in
   [`community/`](community/). Each person has one vote per product group; the
   place most people reported recently wins, so a rearranged store corrects itself.

There is one community dataset, and it lives in this repository as plain files.
Maps reach it in two ways: as a GitHub issue you send with your own account, or
with one tap through an optional [relay](relay/) for people without an account.
A workflow checks and merges both. Every copy of the app, hosted or
self-hosted, reads the same files.

### Stores that are not a row of aisles

On the Store tab, **Rearrange the map** turns the map into tiles. Shelves, areas
(a counter, the bakery, the produce corner), the entrance and the checkout can be
dragged, stretched, turned, added and removed. Aisles are simply the floor left
between the shelves. Products are placed on the floor along each side of a
shelf, so the two sides of an aisle can hold different things, and the route
leads to the right side. Each side of a shelf holds one group of products: where
the products change, place another shelf, and leave a tile free for a passage.
Pinch, or use the zoom buttons, to zoom into the map while rearranging.
Everything placed on the simple map is kept. Rearranged maps cannot be shared
with other shoppers yet.

There are about fifty sections, from oil and spices to flowers and magazines.
A spot shows what is there and a few suggestions; search finds the rest, also by
product name.

## How the route is calculated

Items become stops, and distances follow aisles and corridors. The route minimises
metres walked plus the metres cold goods spend in the cart, with frozen counting
more than chilled. Up to 13 stops the result is the exact optimum of that cost;
longer lists use a local search. The route is recalculated after every tick.

## Develop

```bash
cd server
```

```bash
npm test
```

Store search uses OpenStreetMap data, © OpenStreetMap contributors.
Code: MIT. Community data: CC0.
