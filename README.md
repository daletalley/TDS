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
| `/automate/` | Automation services with a local example |
| `/inventory/` | Inventory for small shops: stock, orders, activity |
| `/list-cleaner/` | Cleans up customer lists (CSV, TSV, JSON, Markdown) |
| `/spaces/` | Link organizer |
| `/cookbook/` | Recipes with scaling and a cooking view |
| `/privacy/`, `/404.html` | Privacy page and not-found page |

`/tools/cookbook/`, `/tools/inventory/`, and `/tools/exporter/` forward to the new addresses and keep the query and hash.

## Code

- `shared.css` has the marketing tokens and base components. `style.css` has the marketing layouts.
- `app-kit/` is shared by the apps: `ui.js` (rendering, dialogs, messages), `store.js` (saving and undo), `csv.js`, `backup.js`, and `app.css`.
- Each app keeps its rules in `domain.js` or `engine.js`, with no page code, and its screens in `app.js`.
- `tds-storage.js` saves to the browser. A change appears only after the save succeeds.

Saved data keys: `tds:inventory:v2`, `spaces_v1`, `tds:cookbook:recipes:v1`. Inventory also reads the older `tds:inventory:v1` once. Don't rename these without a migration, because people's data lives under them.

When you change a marketing CSS or JS file, update its `?v=` in the pages that use it.

## Contact forms

Both forms post to FormSubmit, which emails the studio. FormSubmit sends a confirmation email after the first live submission, and nothing is delivered until that link is clicked.

A message shows as sent only when the service confirms it. Otherwise the visitor's details stay in the form and an email draft opens.

## Tests

```sh
node --test tests/domain-checks.mjs

# Browser checks need the preview server running and an installed Playwright.
PLAYWRIGHT_MODULE=/path/to/node_modules/playwright node tests/browser-checks.cjs
```

| File in `tests/` | Covers |
| --- | --- |
| `domain-checks.mjs` | App rules, without a browser |
| `app-checks.cjs` | Using each app on desktop and phone, including reloads, undo, bad input, and a refused save |
| `browser-checks.cjs` | Every page at six widths, links, old addresses, contact form, automation example |
| `asset-path-checks.cjs` | The site at a root address and in a subfolder |
| `experience-checks.cjs` | Keyboard menu, 200% text, and JavaScript turned off |
| `motion-checks.cjs` | Navigation hiding and reduced motion |
| `contact-polish-checks.cjs` | Contact form focus and email drafts |

The form service is always intercepted, so tests never send a message. `capture-work.cjs` refreshes the portfolio images; set `TDS_CAPTURE_SITES=1` to include the external sites.

Optional settings: `TDS_PREVIEW_URL`, `TDS_BROWSER`, `TDS_BROWSER_PATH`, `TDS_OUTPUT_DIR`.
