# gifts
Phone-first gift list app (gifts.junyahonda.com), data kept in localStorage

Open the app online once so it can cache its files, then you can reopen it offline. Your gift list stays in this browser.

For local development, serve the repository at `http://localhost:8765/` with `python3 -m http.server 8765`. When the app shell changes, bump the cache version in `sw.js` so the worker precaches the release.
