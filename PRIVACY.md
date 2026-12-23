# Privacy

shopMap has no accounts, no analytics, no advertising and no cookies.

## What stays on your device

Your shopping list, your stores and your corrections are saved in your browser.
The project runs no server that could receive them.

If you use the Home Assistant add-on or host the server yourself, the list and
store maps are also kept on **your** server, and nowhere else.

## When the app contacts someone else

| When | Who | What is sent |
| --- | --- | --- |
| You search for a supermarket | OpenStreetMap services (Overpass, Nominatim) | Your position or the address you typed |
| You open a store | GitHub, where the community maps are stored | The store's OpenStreetMap id |
| You open the app | Whoever hosts the copy you use | What every website visit reveals: your IP address |

Looking up community maps can be switched off on the Store tab
("Use maps from other shoppers"). Store search is only used when you tap it;
you can also add a store by name.

## Sharing a map

Sharing never happens on its own. When you tap **Share this map**, the app shows
the exact data first: the store's id, name and coordinates, its shape, and where
product groups are. Then it opens a prepared post on GitHub that you send with
your own GitHub account.

- The post is public and shows your GitHub name, like any GitHub issue.
- Your shopping list is never included.
- Product names are included only if they are common grocery words from the
  app's built-in list. Anything you typed freely, and everything from the
  toiletries and baby sections, stays on your device.
- The community data stores a short fingerprint of your GitHub account, so that
  each person counts once per store. It does not store your name.

To have a contribution removed, open an issue in this repository.
