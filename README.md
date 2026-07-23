# Neeter — Copy Nitter Link

> Share X posts with people who don't have an X account.

A tiny Chrome extension (Manifest V3, no build step, no dependencies) that adds
extra copy options to X/Twitter's share menu (the one with "Copy link"). Each
option copies the post URL with `https://x.com/` swapped for a different host.
Two by default:

| Menu item | Host | Why |
|---|---|---|
| **Copy Nitter link** | `nitter.net` | Readable in a browser without an X account. No Discord embed card. |
| **Copy Discord-embed link** | `fixupx.com` | [FixTweet](https://github.com/FixTweet/FxTwitter) serves the OpenGraph metadata Discord needs — rich cards with video, multi-image, and polls. Browser visitors get redirected to the real post on x.com. |

Pick the flavor that fits where you're pasting.

## Install (unpacked)

1. Open `chrome://extensions`
2. Toggle on **Developer mode** (top-right)
3. Click **Load unpacked** and select this folder
4. Reload any open x.com tabs

## Use

Open the share menu on any post (the upload/share arrow icon) — the new items
appear right below the native **Copy link**. Click one and the rewritten URL is
on your clipboard.

## Configure

Right-click the extension → **Options** (or find it on `chrome://extensions`)
to add, remove, or relabel menu items. Each row is a label + host pair; hosts
are hostname only, no `https://`. Useful hosts:

- `nitter.net` (or another Nitter instance like `nitter.poast.org` —
  `nitter.net` has had spotty uptime historically)
- `fixupx.com` / `fxtwitter.com` — FixTweet, best-in-class Discord embeds
- `vxtwitter.com` — vxTwitter/BetterTwitFix, the other popular embed fixer
- `d.fixupx.com` — FixTweet's direct-media variant: the link points straight
  at the post's video/image file

## How it works

X renders its share dropdown in a portal outside the tweet's DOM, so the menu
itself doesn't know which post it belongs to. The content script:

1. Uses a capture-phase click listener to remember the permalink of the tweet
   you last interacted with (pulled from the timestamp anchor inside
   `article[data-testid="tweet"]`).
2. Watches for dropdown menus via `MutationObserver`. When one containing a
   native **Copy link** item appears, it `cloneNode`s that item once per
   configured target — cloning keeps X's exact styling/theming but drops
   React's event handlers, so the extension's own click handler takes over.
3. On click, swaps the URL's origin for the target host, writes the clipboard,
   and dispatches Escape to close the menu.

## Notes / limitations

- The extension finds the menu item by its label text, so it expects the X UI
  language to be **English** ("Copy link"). Other locales won't get the new items.
- X ships UI changes constantly; if the share menu markup changes drastically,
  the items may stop appearing until the selectors are updated.
- No data leaves your browser — no background scripts, no network requests.
  Permissions are just `clipboardWrite` and `storage` (for your configured
  menu items).

## License

[MIT](LICENSE)
