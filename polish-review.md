# Cohesion and interaction polish

September 19, 2026. This is a new review cycle, separate from the earlier five-round redesign. The user set a maximum of ten rounds. Ratings are subjective design judgments; they are not test results or guarantees.

| Round | Independent reviewer | Primary reviewer | Evidence and response |
| --- | --- | --- | --- |
| 1 | 8.4/10 | 8.2/10 | Fresh six-route screenshots revealed inconsistent control wording, disclosure marks, empty-state space, and form handoff copy. Established a targeted correction list. |
| 2 | 8.7/10 | 8.6/10 | Standardized labels and disclosure sizing, corrected automation contact navigation, simplified empty states, added reversible source replacement, and fixed lost keyboard focus and data-name collisions. |
| 3 | 9.0/10 | 9.0/10 | Fixed primary-button hover transparency; made prepared drafts visible and keyboard-focused; differentiated selected and hovered states; clarified cook mode and plural counts; protected import identity and recovery. |
| 4 | 9.1/10 | 9.1/10 | Gave mobile ambient Snake a separate strip, demoted the completed draft action, explained resolved export names, and unified confirmed-write feedback. Fresh compact/fullscreen game, import dialog, both contact flows and all route bases reviewed. |
| 5 | 9.2/10 | 9.2/10 | Reviewed refreshed portfolio, six routes, expanded states, touch instructions and enlarged text. Cross-browser and storage-failure checks exposed a responsive-test setup race and a reduced-motion layout transition; diagnosed each before the final pass. |
| 6 | 9.2/10 | 9.2/10 | Final six-route and interaction review: improved enlarged-text hyphenation, removed the unintended reduced-motion layout transition, and confirmed clear compact/fullscreen game views, import consequences and consistent action hierarchy. No material visual or semantic issue remained in reviewed states. |
| 7 | 9.2/10 | 9.2/10 | Reproduced and fixed JSON data loss from literal/nested path collisions, special keys and empty objects. Stable global field identities preserve values across reordered and disjoint rows. Desktop/mobile explanation reviewed; the complete Exporter suite passed both engines. |
| 8 | 9.2/10 | 9.2/10 | Scoped long-word wrapping to preserve complete words in normal desktop/mobile headlines; corrected Automation metadata and standardized every CSS/JS cache version. Rechecked 320/390/1440px and 200% text. Existing Live Server passed all six routes, game fullscreen and the repaired JSON case. |

Screenshots are in `output/polish/round-01` through the latest numbered round. Two code reviewers also inspected data integrity and keyboard/failure behavior. Completed eight rounds within the ten-round limit. Both final assessments are 9.2/10. The independent reviewer recommended handoff after the final targeted regression suites passed. The requested 20/10 was not assigned.


## Changes and verification

- Shared labels, typography, disclosure marks, hover/selection states, empty states and contact navigation now follow the same conventions. Homepage project images are fresh captures of the actual tools.
- Contacts prepare a clearly labeled, focused email draft with one primary next action. Exact contents and edit invalidation were verified without sending mail.
- Exporter retains colliding columns, distinct JSON keys, literal/nested path identities and empty objects, explains automatically resolved names, preserves keyboard focus, and provides complete source Undo.
- Cookbook and Inventory preserve focus and record identity; imports disclose replacements; pending and failed writes remain visible inside the active dialog and can be retried safely.
- Chromium and WebKit: six routes at 320/375/390/768/1024/1440px, contact/demo flows, direction-aware navigation, reduced motion, 200% text, no-JavaScript fallback, and all new targeted polish suites.
- Both engines: Snake earned-score/loss/replay/persistence and fullscreen native/unavailable/rejected modes, repeated toggles, pending-request cancellation and responsive controls. Game-client movement/pause capture inspected.
- Chromium: tool CRUD, expanded controls, persistence failures, concurrent-write protection and keyboard ordering. Both engines passed file/root/nested asset loading; WebKit passed when retried in isolation after a startup navigation timeout.
- All 31 JavaScript source and test scripts pass syntax checks; whitespace checks pass. No build system or dependencies were added.

## Evidence and limits

- [Homepage mobile](output/polish/round-08/home-390.png)
- [Homepage desktop](output/polish/round-08/home-1440.png)
- [Refreshed portfolio](output/polish/round-06/home-work.png)
- [Contact handoff](output/polish/round-06/automation-draft-390.png)
- [Snake fullscreen](output/polish/round-06/snake-expanded-390.png)
- [Import confirmation](output/polish/round-06/inventory-replace-390.png)
- [JSON path collision recovery](output/polish/round-07/chromium/exporter-json-path-collisions-desktop.png)
- [Resolved export names](output/polish/round-06/exporter-resolved-names-390.png)

These ratings reflect expert judgment of inspected browser states. They are not a guarantee of universal correctness. Physical-device and screen-reader testing and a human usability study were not performed. Contact remains an email-draft handoff because no receiving service is configured. No deployment occurred.

The existing preview at http://localhost:5502 serves the final `20260919g` assets on every route. Live-preview screenshots and a verification receipt are in `output/polish/live-preview/`.
