# Talley Digital Studio

The studio website and four small apps. Everything is static files: no framework, build step, server, or dependencies.

## Preview

```sh
python3 -m http.server 4174
```

Open http://localhost:4174. The apps are ES modules, which browsers only load over HTTP, so opening the files from disk doesn't work. GitHub Pages publishes the root of `main`, so a push to `main` goes live.

## Pages

| Address | What it is |
| --- | --- |
| `/` | Homepage, work, and contact form |
| `/kansas-city-web-design/`, `/auto-shop-websites/` | Search pages for local web design and auto shops |
| `/automate/` | Automation services with a local example |
| `/inventory/` | Inventory for small shops: parts, ordering, shelves |
| `/list-cleaner/` | Cleans up customer lists in three steps |
| `/spaces/` | Start page for links, notes, checklists, and clocks |
| `/cookbook/` | Recipes, shopping list, weekly plan, and cook mode |
| `/privacy/`, `/404.html` | Privacy page and not-found page |

`/tools/cookbook/`, `/tools/inventory/`, and `/tools/exporter/` forward to the new addresses and keep the query and hash.

## Code

- `shared.css` has the marketing tokens and base components. `style.css` has the marketing layouts.
- `app-kit/` is shared by the apps: `ui.js` (rendering, dialogs, messages), `store.js` (saving and undo), `csv.js`, `backup.js`, and `app.css`.
- Each app keeps its rules in files with no page code (starting from `domain.js` or `engine.js`), and its screens start from `app.js`.
- `app-kit/shell.js` makes each app installable, shows a message if it breaks, and registers the app's `sw.js`. `app-kit/offline.js` is the service worker they share: new files always win, and the kept copy is used only when there's no internet or it's very slow.
- `tds-storage.js` saves to the browser. A change appears only after the save succeeds.

Saved data keys, all in the visitor's browser:

- Inventory: `tds:inventory:v2`, plus `tds:inventory:count:v1` for a count in progress. It also reads the older `tds:inventory:v1` once.
- Spaces: `spaces_v1`
- Cookbook: `tds:cookbook:recipes:v1`, `:shopping:v1`, `:plan:v1`, `:kitchen:v1`, `:drafts:v1`, and `:deleted:v1`
- List Cleaner saves nothing.

Don't rename these without a migration, because people's data lives under them.

When you change a marketing CSS or JS file, update its `?v=` in the pages that use it.

## Outside services in Cookbook

Used only when someone asks for them, from `cookbook/online.js` and `cookbook/photo.js`:

- TheMealDB finds recipes by name. The site uses its free test key, `1`, which is for development and educational use. An app store release needs a paid key.
- Jina Reader fetches a linked page, at up to 20 requests a minute per visitor. Some recipe sites refuse it, and the app then explains how to paste or photograph the recipe instead.
- Tesseract.js, from jsDelivr, reads photos on the visitor's device.

## Contact forms

Both forms post to Web3Forms, which emails the studio. The access key in each form's `data-key` is public by design: it can only send mail to the studio's inbox. Change the inbox or the key in the Web3Forms dashboard.

A message shows as sent only when the service confirms it. Otherwise the visitor's details stay in the form and an email draft opens.

## Tests

```sh
# Installing, offline use and the error message, for all four apps. Needs Playwright but no preview server.
node tests/app-shell-checks.cjs

node --test tests/domain-checks.mjs

# Browser checks need the preview server running and an installed Playwright.
PLAYWRIGHT_MODULE=/path/to/node_modules/playwright node tests/browser-checks.cjs
```

| File in `tests/` | Covers |
| --- | --- |
| `domain-checks.mjs` | Shared CSV rules and saved-data promises, without a browser |
| `app-checks.cjs` | Runs every app’s own checks in `tests/apps/`. Name an app to run just that one |
| `browser-checks.cjs` | Every page at six widths, links, old addresses, contact form, automation example |
| `asset-path-checks.cjs` | The site at a root address and in a subfolder |
| `experience-checks.cjs` | Keyboard menu, 200% text, and JavaScript turned off |
| `home-checks.cjs` | Homepage sections, the paper scene with and without motion, the form, at five screen sizes |
| `motion-checks.cjs` | Navigation hiding and reduced motion |
| `contact-polish-checks.cjs` | Contact form focus and email drafts |

The form service is always intercepted, so tests never send a message. `capture-work.cjs` refreshes the portfolio images; set `TDS_CAPTURE_SITES=1` to include the external sites.

Optional settings: `TDS_PREVIEW_URL`, `TDS_BROWSER`, `TDS_BROWSER_PATH`, `TDS_OUTPUT_DIR`.

## Homepage

`site.css` and `site.js` are shared by every marketing page: the design tokens (type sizes in rem, colours, spacing, motion timings, breakpoints 600/1024/1366 and short screens up to 500px tall), the top bar and menu, the footer, the one button style and the one-time reveals. `site.js` reads the breakpoints from the CSS, so they are defined once.

`home.css` and `home.js` run only on the homepage. The paper scene in Apps (`.scene`) is pinned for about 1.4 screens: browsers with scroll-driven animations run it on the page scroll, others get `home.js` setting the same animations' time from the scroll position. It never moves on its own, and with reduced motion or a short screen it is simply the landed row of app icons. Where each scrap rests in the pile is `PILE` in `home.js`; the scrap pictures are `assets/flip/scraps-sprite.webp`, and the client and app screenshots are in `assets/work` and `assets/flip`. Check it with `node tests/home-checks.cjs`.
