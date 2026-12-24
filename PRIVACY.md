# Privacy

shopMap has no accounts, no analytics, no advertising and no cookies.

## What stays on your device

Your shopping list, your stores and your corrections are saved in your browser.
The project runs no server that could receive them.

If you use the Home Assistant integration or host the server yourself, the list and
store maps are also kept on **your** server, and nowhere else.

## When the app contacts someone else

| When | Who | What is sent |
| --- | --- | --- |
| You search for a supermarket | OpenStreetMap services (Overpass, Nominatim) | Your position or the address you typed |
| You open a store | jsDelivr, a free delivery network for files on GitHub, or GitHub itself | The store's OpenStreetMap id |
| You open the app | Whoever hosts the copy you use | What every website visit reveals: your IP address |

Looking up community maps can be switched off on the Store tab
("Use maps from other shoppers"). Store search is only used when you tap it;
you can also add a store by name.

## Sharing a map

Sharing never happens on its own unless you switch on automatic sharing. When
you tap **Share this map**, the app shows the exact data first: the store's id,
name and coordinates, its shape, and where product groups are.

- Your shopping list is never included.
- Product names are included only if they are common grocery words from the
  app's built-in list. Anything you typed freely, and everything from the
  toiletries, health, make-up and baby sections, stays on your device.
- Shared maps become part of the public community data in this repository.

There are two ways a map can travel:

**With your GitHub account.** The app opens a prepared post that you send
yourself. It is public and shows your GitHub name, like any GitHub issue. The
community data keeps a short fingerprint of your account, not your name, so
that each person counts once per store.

**With one tap, without an account** (where the app offers it). The map goes to
a small relay run by the project on Cloudflare, which checks it and passes it
on. The relay keeps nothing. It sees your IP address, as every web service
does, and a random id your app made up, of which only a fingerprint is passed
on so that each device counts once per store.

To have a contribution removed, open an issue in this repository.
