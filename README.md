# Talley Digital Studio

A static, dependency-free website and collection of browser-local tools. No framework, bundler, application server, or installation step is needed.

## Preview

```sh
python3 -m http.server 4174
```

Open http://localhost:4174. The existing Conductor workflow uses the same Python server (port 4173 by default). Deploy the repository as static files on a host that serves directory `index.html` files; `/automate` resolves to `automate/index.html`. Nothing in this redesign deploys or provisions a service.

All first-party asset and navigation paths are relative to their HTML page. Opening `index.html` directly or serving the project from a nested preview path loads the same styles, scripts, images, and linked pages. Keep the project folder together when previewing; the HTML references its accompanying files. Internal links use explicit `index.html` filenames so file previews work as well as HTTP hosting. The public canonical URLs remain `/` and `/automate`.

## Routes and design system

- `/`: studio homepage, contact draft, and the original Snake engine.
- `/automate`: automation services, local interactive example, FAQ, and workflow inquiry draft.
- `/spaces/`: local link/workspace organizer.
- `/tools/cookbook/`: recipe library.
- `/tools/inventory/`: stock tracking.
- `/tools/exporter/`: structured data conversion.

`shared.css` contains the semantic color/material/spacing/type tokens, base fields, buttons, badges, focus states, reduced-motion and reduced-transparency rules. `style.css` contains marketing layouts. `tools/tool-ui.css` and `tools/tool-ui.js` share tool chrome and modal accessibility. Route styles only cover their application layouts. The data editor and exported code intentionally retain monospace text for alignment; canvas positioning and generated progress indicators remain dynamic. Spaces now separates its HTML, CSS, and existing JavaScript for maintainability.

The requested lightest blue button gradient stop does not meet 4.5:1 against a white label on its own. A subtle dark tint over the specified gradient provides a minimum calculated contrast of 4.64:1. Supporting text uses a slightly darker semantic muted value for contrast on ambient backgrounds. Input boundaries use `--tds-border`, separately from decorative dividers.

## Contact behavior and optional receiving endpoint

The repository has **no configured receiving service**. Both inquiry forms therefore prepare a local email draft addressed to the existing public address, `dale@talleydigitalstudio.com`. Visitors review the draft, open their email application, and send it themselves. The UI never describes draft preparation as successful delivery. Copying is also available if no email application is configured. Email and phone links remain available, including without JavaScript.

`contact.js` is the common form boundary. A future same-origin backend can be connected using `data-endpoint="/api/contact"` on a form. It receives a JSON POST containing `name`, `email`, `interest`, `message`, `source`, and (on automation inquiries) `business` and `tools`. It must return an HTTP success status **and** JSON `{ "ok": true }` only after the receiving service accepts the inquiry. Other responses, malformed JSON, network errors, or a 15-second timeout display a failure and retain field values. No existing backend contract is changed. Configure the server's validation, abuse protection, and delivery before enabling this option; update the submit label and explanatory copy to match the live behavior. Never put service credentials in client files.

## Interactive features

The automation example uses fictional samples and deterministic templates. All input remains in memory on the current page: no email, SMS, AI requests, analytics, storage, accounts, or paid services. Reset/navigation cancel timers; reduced motion shows all four results immediately.

The completed example offers one **Run again** action. **Cancel** is available only during a run and retains the inquiry. Changing the sample or editing the message clears stale results. Snake similarly offers one **Play again** action after game over; Restart is reserved for an active or paused run.

Editing a completed example clears its outdated results. Mobile navigation remains available if JavaScript is disabled; enhanced navigation moves keyboard focus to its destination. Contact errors clear when corrected. Tool dialogs preserve their opener even in browsers that do not focus clicked buttons.

`ambient-snake.js` preserves the seeded ambient mode, movement, wraparound/collision behavior, power-ups, scoring, and `tds-snake-best-v2` score persistence. Deliberate play uses the same canvas in a native dialog. Arrows/WASD, Space/Enter, R, and F are scoped to play; editable fields are excluded and Escape exits. Only the play area captures swipes. Reduced motion disables ambient animation while allowing intentional play. The engine retains its `render_game_to_text`, `advanceTime`, and testing hooks. Game code loads only on the homepage.

Player records update as points are earned. A loss freezes the board and final score until explicit replay; held movement keys, swipes, and direction buttons cannot start another run. Play again clears the run's score, combo, level, and powerups while keeping Best. The decorative background never earns points. Best is stored in this browser when local storage is available; if storage is blocked, it remains available for the current page session.

Fullscreen expands the entire game and keeps its modal above the fullscreen document. Browsers without native fullscreen use the same layout within the browser viewport. The button and F toggle the view; Escape leaves fullscreen before exiting the game. Switching views pauses play and scales the existing logical board, preserving the snake, food, powerups, and score; Resume continues the same run.

`tds-storage.js` and the tools' data keys/formats are unchanged. Portfolio images are actual tool captures with built-in sample data, not client records or fabricated product screens. Studio projects are explicitly labeled. The former external project links lacked evidence for contribution attribution and suitable visuals, so they are not presented as case studies.

All four tools share studio navigation and header structure. Mobile layouts put working content ahead of management: Cookbook uses a recipe disclosure, Inventory opens its editor on request, Exporter follows source → columns → export, and Spaces groups secondary actions in native disclosures. Snake's ambient canvas is contained near the homepage play action; entering play still uses the original engine and canvas.

`motion.js` shares direction-aware navigation across all six pages. Scrolling down hides it, scrolling up restores it, and small movements are ignored. Keyboard focus and an open mobile menu keep navigation available. Motion tokens in `shared.css` coordinate entrances, section reveals, buttons, menus, dialogs, selection, and feedback. Reduced-motion preferences disable animation and immediately reveal pending content; no-JavaScript content remains visible. The copyright year stays at this version’s publication year rather than advancing automatically with the calendar.

Cookbook, Inventory, and Spaces apply data changes only after storage confirms the write. Failed saves retain entered values and prior data, and overlapping writes are blocked. Spaces saves a restore point before accepting an import. Cookbook ingredient and step ordering also supports keyboard-operated move buttons. Snake power-ups use distinct hourglass and shield shapes with a text legend.

## Verification

No build, lint, typecheck, or test workflow existed in the original repository. JavaScript syntax can be checked with `node --check`. Static files themselves are the deployment artifact.

Browser checks use Playwright from an existing installation, without adding runtime dependencies:

```sh
# Start the preview server first. Point to your installed Playwright package if needed.
PLAYWRIGHT_MODULE=/absolute/path/to/node_modules/playwright node tests/browser-checks.cjs
```

If Playwright resolves normally, omit `PLAYWRIGHT_MODULE`. `TDS_PREVIEW_URL` can override the default `http://127.0.0.1:4174`. Checks use isolated browser storage and intercepted local form responses, and send no inquiries. They cover all routes at 320, 375, 390, 768, 1024, and 1440 pixels; one H1 and overflow; mobile navigation; cross-route anchors; contact validation/draft/success/failure; demo repeat/reset/reduced motion; game key isolation and focus return. Run `tests/tool-checks.cjs` with the same environment for CRUD, persistence, exports, modal focus, and storage-failure retry checks. Run `tests/snake-checks.cjs` for deterministic movement, real food/scoring, pause, collision, resizing, visibility, and best-score persistence. Screenshots and check receipts are written to `output/playwright/`.

Run `tests/snake-score-checks.cjs` for scored losses, frozen game-over input, visible Play again clicks, fresh scoring, immediate Best persistence, record retention on restart/reload, ambient isolation, the production animation callback, and unavailable storage.

Run `tests/snake-fullscreen-checks.cjs` for native fullscreen, unsupported/rejected API fallbacks, visible and clickable controls, preserved runs, repeated toggles, keyboard dismissal, and desktop/mobile/landscape layouts.

The supplied Apple Materials page exposed only a JavaScript requirement to the web reader. Implementation follows the explicit material and layout specification in the brief.

Additional regression suites:

- `tests/contact-polish-checks.cjs`: desktop/mobile keyboard validation, focused email-draft handoff, exact mailto contents, edit invalidation, and primary-button hover backing. No email is sent.
- `tests/exporter-polish-checks.cjs`: collision-free data and renamed-column hints, distinct JSON/nested path identities, retained special keys and empty objects, keyboard focus, complete source Undo, invalid-format recovery, and file format detection.
- `tests/tool-polish-checks.cjs`: recipe readiness/cook boundaries, focus continuity, stable import IDs, replacement disclosure, and held/failed confirmed writes with accessible retry feedback.
- `tests/asset-path-checks.cjs`: all six pages opened directly from disk, served at an HTTP root, and served under an isolated nested URL; verifies applied CSS, scripts, project images, navigation, Snake, demo, and tool controls. Creates its own temporary local servers.
- `tests/experience-checks.cjs`: destination focus, no-JavaScript navigation/contact fallback, corrected validation, edited demo results, and 200% text on six populated routes at 390/768/1440px.
- `tests/persistence-checks.cjs`: Cookbook/Inventory rejected and false writes, retry, retained data, concurrent submissions, and keyboard reordering at 320px.
- `tests/spaces-persistence-checks.cjs`: bulk add, pin/delete, settings, concurrent writes, import/restore failures, and retry.
- `tests/refinement-checks.cjs`: expanded filter layout, mobile recipe selection and column editing, stock entry/focus, Spaces disclosure states, menu Escape, and edit focus restoration.
- `tests/motion-checks.cjs`: navigation hiding/return on all six routes, movement thresholds, keyboard/mobile-menu guards, section visibility, live reduced-motion changes, and dialog focus.

The [five-round design review](design-review.md) records findings, honest reviewer ratings, screenshots, and final verification. `tests/capture-design.cjs` and `tests/capture-design-states.cjs` reproduce visual evidence; `tests/capture-work.cjs` refreshes the authentic portfolio assets from sample data. Capture scripts use Chromium.

All suites accept `TDS_BROWSER` (`chromium` by default), optional `TDS_BROWSER_PATH`, and `TDS_OUTPUT_DIR`. Route, interaction, and tool checks were also run in WebKit. Firefox's installed binary was incompatible with the available Playwright version; no Firefox verification is claimed. Physical devices, screen readers, and browser-chrome zoom were not tested; responsive reflow and 200% text were checked separately.
