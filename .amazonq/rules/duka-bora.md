# Duka Bora: rules for any AI agent working on this store

Read `HANDOVER.md` (project root) before changing anything. It describes the whole store: files, countries, products, layouts, order flow, tracking and deploy.

## How the owner works
- Reply in **Moroccan Darija, Latin letters**, steps included. Keep only button names as they appear on screen.
- The owner describes a change; you do it, test it, then **commit and push to `main`** in the same step, without asking. A push to `main` is a release: https://dukaabora.store updates within about a minute.
- Run `git pull` before starting any work. Another agent (Claude Code) also commits to this repository. Commit only the files you changed.
- Ask before a manual production deploy (`npx wrangler deploy`) and before anything hard to undo.

## Links
- Give product links ONLY in the short form, one per line, with flag and country:
  `🇸🇻 **El Salvador:** https://dukaabora.store/sv/<id>`
- Never `.html` in any link (it breaks Meta purchase tracking), never `?v=` or other extras.
- Keep paths relative (`images/x.webp`, not `/images/x.webp`).

## Hard rules
- One website for all countries. Never build a separate store.
- The customer must never wait longer to reach the thank-you page. Tracking runs in the background.
- Never send a valid POST to `/api/order` to test: it creates a real order and a real Meta Purchase.
- Never commit a token (Telegram, Meta). The repository is public; tokens live only in Apps Script.
- In `js/products.js`, keep each product's fields indented exactly 4 spaces (`worker.js` reads them with regex).
- No medical claims, no fake reviews, no fake counters, no other brands' logos or before/after photos. Reviews from gianova.cl are allowed (owner's own store).
- Do not commit the saved reference pages (`*.html` + `*_files/`) or loose images in the project root.

## New products
Model page: `baston-plegable` (layout `story`, all photos at best quality, all GIFs as MP4 with JPG poster, `squarePhotos: true`). The owner gives the 1-piece price and the LatinDrop SKU; suggest 2- and 3-piece prices and say they are suggestions.
