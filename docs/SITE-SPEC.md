# Talley Digital Studio site: what we want

This document covers the homepage at talleydigitalstudio.com. Write the plan here before building anything new. Each future change should point to a section of this document by its name.

Screenshots for every section are in `docs/spec-shots/`:
- Files named `keep-*` show the version we liked, which is what to rebuild.
- Files named `avoid-*` show the rewrite, which is what never to do again.

**Read this first:** [Summary for Dale](#summary-for-dale), at the bottom.

---

## 1. Versions, by name

Use these names when we talk about the site, for example "make the work section feel like V1".

| Name | Code version | Date | What it was |
|---|---|---|---|
| **V1, the clean one** | `03c23a1` | Dec 17 | The look we liked: big type, full-bleed colour, paper you could almost feel, almost no interface. **This is the reference.** |
| V2, polished | `4c7cd94` | Dec 17 | V1 after a review panel. It still looked like V1, but the hand-off under the hero was what you called "beginner level". |
| V3, before the rewrite | `8bc6f8a` | Dec 18 | V2 plus swarm fixes: the "Pause demo" chip, the hero pill buttons, the "Instead of ~~…~~" lines and the "1 of 6" counter. These were the first signs of clutter. |
| **V4, the rewrite** | `c622ca5` and later (live now) | Dec 18–20 | It added chapter rails, counters, "Next" buttons, skip links, label chips and explainer headlines. **You hate this.** It is the reason for this document. |

Any version can be restored exactly. Nothing is lost.

---

## 2. Names for each part

Each part has one name. Use these names in feedback, for example "the Kinds row is too loud".

| Name | What it is | Screenshot |
|---|---|---|
| **Topbar** | The floating frosted bar with "TDS · Talley Digital Studio", the menu and "Discuss a project". | keep-hero-desk |
| **Hero** | "A website for **[Miller Collision]**", typed live with a blinking caret on an underline. | keep-hero-phone, keep-hero-desk |
| **Kinds** | The plain-text choice of business: Restaurant · Auto shop · Salon · Home services · Something else. | keep-hero-phone |
| **Room** | The soft background colour the hero takes on for the chosen kind. | — |
| **Sample** | The fake website the hero builds, shown in a browser and a phone. | keep-hero-sample-phone |
| **Bloom** | The colour wash that spreads out from where you tapped when you change kind. | — |
| **Note** | The one-line hand-off under the Sample ("I'm Dale…"). | — |
| **Shot** | The client-sites section: one pinned screen that flies through three real sites. | keep-work-dale-phone, keep-work-cms-desk |
| **Say line** | The big two-tone caption at the bottom of each client site: "**Dale's Auto Body KC** Open since 1975. Now one tap to call. ↗" | keep-work-dale-phone |
| **Offer list** | The three huge rows: Websites / Automation / Custom software. | keep-services-desk |
| **Paper story** | The dark WebGL scene: paper scraps gather, then fold into each app. | keep-paper-open-desk |
| **Scraps** | The individual papers: receipts, sticky notes, Grandma's pie card, "Missed call (6)" and so on. | keep-paper-open-phone |
| **Fold** | The moment the scraps snap together into an app screen. | keep-paper-fold-phone |
| **App slide** | One app at rest: the full colour field, the app name, one line, "Open it →" and a live screen. | keep-app-inventory-desk, keep-app-cookbook-phone |
| **Tabs** | The quiet row of app names along the bottom of the Paper story on desktop, or dots on phones. | keep-app-inventory-desk |
| **Letter** | The "Your turn" form, written as a letter: "Hi Dale, I'm ___ from ___. I need ___." | keep-yourturn-desk |
| **Phone line** | "Rather talk? I answer my own phone. 913-940-4441" | keep-footer-phone |
| **Footer** | The links, the sticky-note squares and "Play Snake". | keep-footer-phone |
| **Snake** | The hidden game in the footer. | — |

---

## 3. Taste rules (the "TDS feel")

These rules come from what you liked in V1 and what you rejected in V4. Every future change gets checked against them.

1. **One idea per screen.** Each screen says one thing, in big type. If a screen needs a label to explain it, the screen is wrong.
2. **Type does the work.** Use huge, tight, bold sans-serif headlines (letter-spacing about −0.045em, line-height about 0.98). Use contrast inside the headline (bright name, faded line) instead of extra elements.
3. **Colour is a place, not a decoration.** Every section is a full-bleed field of colour: the hero's room colour, the client's own colour, each app's colour. There are no cards floating on grey, no gradients and no glass chips over busy scenes.
4. **No interface on the marketing page.** No counters ("1 of 6"), no progress rails, no "Next: X ↓" buttons, no visible skip links, no kicker labels ("01 · Websites"), no "Instead of ~~strikethrough~~" and no pill chips on top of art. The only buttons are real actions: *Get the real one*, *Open it*, *Send it to Dale*.
5. **Motion is physical and quiet.** Paper has weight, curl, shadow and drift. Things ease in with `cubic-bezier(.22,1,.36,1)`. Nothing bounces, pulses, glows or begs for a tap. A good animation gets noticed on the second visit.
6. **Trust the scroll.** The page never explains how to use itself. The furthest it goes is a two-word whisper like "Keep scrolling." If people are not scrolling, the screen above is not interesting enough. Adding signs is not the fix.
7. **Talk like Dale.** First person, short and plain. "I answer my own phone." "Half to book, half at launch." No marketing voice and no explainer sentences ("Websites are half of it. The other half is still on paper.").
8. **Real over sample.** Real client sites, real apps you can open and a real phone number come before mockups and claims.
9. **Subtle and hidden things are allowed.** Snake in the footer, the Bloom, the caret: small rewards for people who poke around.
10. **Fewer things, done better.** When in doubt, remove. V4 failed by adding things to fix problems.

### Banned list (things V4 added)
- `avoid-chapter-kicker`: the "01 · Websites" kicker label, and the "Real sites for Kansas City businesses" explainer headline on an empty dark screen.
- `avoid-explainer-headline`: "Websites are half of it. The other half is still on paper."
- `avoid-label-chip`: black label chips ("Receipts and a parts clipboard →") floating on colour.
- `avoid-instead-of-next-rail`: "Instead of ~~receipts~~", the "Next: TDS Spaces ↓" button and the row of app icons.
- `avoid-skip-strike-rail`: "Skip to Your turn ↓" at the top of every app.
- `avoid-chip-on-chaos` and `avoid-faded-ui-clutter`: interface laid over the paper while it is still in motion.
- The 01/02/03 chapter list under the hero, which you said was terrible.
- "Site 1 of 3", "Visit site" and "Next site" button rows on the client sites.
- The numbered how-it-works list in Your turn, and the dashed "Your app" placeholder box.

---

## 4. Section by section

Each section lists: **Keep** (rebuild as V1 had it), **Problem** (what you said was wrong), **Direction** (what to try, within the taste rules) and **Open questions** for you to decide.

### 4.1 Topbar
- **Keep:**
  - The floating frosted bar: 72px tall, 16px from the top, 17px corner radius, blurred white glass.
  - "TDS" in heavy type next to "Talley Digital Studio" in small muted text.
  - Nav: Services · Work · Apps ▾ (with app icons) · Automation ▾ · Contact, then the dark "Discuss a project ↗" button.
  - On phones, a "Menu" button.
  - The bar tightens slightly after the first scroll.
- **Problem:** none raised.
- **Direction:** keep it as it is. It should not change colour per section (V4 did this).

### 4.2 Hero (Hero, Kinds, Room, Sample, Bloom)
- **Keep (V1):**
  - "A website for" over a live-typed business name, with a thin ink underline and a blinking caret.
  - The headline is size t1 (up to 120px), bold, tight.
  - The hint underneath says "Type your business name and watch."
  - The Kinds row is plain text with the chosen one underlined. It is not pills.
  - "Get the real one →" is the one dark button.
  - The Sample shows in a browser on desktop and a phone on mobile. It is fully built per kind (Miller Collision's red with the car, Rosie's Diner with the bread).
  - The Room colours are: Restaurant `#ffe7ae`, Auto shop `#ffd3c6`, Salon `#f8dbe3`, Home services `#c9e9e3`, Something else `#dcd9ff`.
  - Changing kind starts the Bloom from where you tapped.
  - The demo cycles through kinds by itself until the visitor touches it, on phones too.
- **Problem:** you said it "still feels rookie level compared to all the other subtle cool shit we have."
- **Direction (pick one; mock it before building):**
  - **A. Sharper type and fewer controls.** The typed name becomes the hero. It is bigger, and the caret and underline are the only decoration. Kinds become a single quiet line under it. The Sample is bigger, and its top already peeks above the fold.
  - **B. The Sample is the hero.** The browser or phone fills the first screen, and the business name is typed *inside the sample site's own headline*. "A website for…" becomes a small line above it.
  - **C. Paper from the start.** A few Scraps already rest in the hero's corners and react to the cursor or the phone's tilt. This hints at the Paper story and ties the page together.
  - Not allowed: the "Pause demo" chip with the red dot, or a glass pill row for Kinds (both V3/V4).
- **Open question:** A, B or C, or a mix?

### 4.3 Note (the hand-off under the Sample)
- **V1:** one muted paragraph: "I'm Dale, and I build websites for local businesses in Kansas City. These are quick samples. Yours gets designed from scratch."
- **Problem:** you called it "beginner level." V4's 01/02/03 list was worse.
- **Direction:**
  - The best option is probably no block at all. Move "Built by Dale Talley in Kansas City · From $950" to a single small line beside *Get the real one*, as V3 did, and let the Sample hand straight to the Shot.
  - If a hand-off is needed, make it a *visual* one. The client site's colour rises behind the Sample's phone as you scroll, so the fake site turns into a real one, rather than a sentence.
- **Open question:** no Note, or a visual hand-off?

### 4.4 Shot (client sites)
- **Keep (V1):**
  - One pinned screen. The page flies through Dale's Auto Body KC (navy `#0f2740`), CMS Kansas (blue `#0675be`) and Nicole Meeker (crimson `#a31f3b`).
  - Each site is cut into layered pieces that lift with real shadows.
  - The Say line sits bottom-left at t2: the name in bright text and the line in the faded `--soft` colour, ending in ↗.
  - The whole card is the link to the real site.
  - It runs at about 455vh of scroll.
- **Problem:** none raised directly, but it is part of "sections don't fit together".
- **Direction:**
  - Keep V1 exactly.
  - Remove V4's counters, "Visit site"/"Next site" buttons and explainer intro.
  - The one allowed addition is the transition *into* it from the hero (see 4.3 and section 5).

### 4.5 Offer list (Websites / Automation / Custom software)
- **V1:**
  - Three giant rows separated by thin rules, each with a tiny line and an arrow:
    - Websites: "Refreshes from $950"
    - Automation: "Replies and follow-ups that send themselves"
    - Custom software: "Five you can open right now ↓"
  - Under them: "You approve the price before I start. Half to book, half at launch."
- **Problem:**
  - It is a white island between two immersive dark sections, which is the main cohesion break.
  - V4 deleted it, and that lost the prices and the offer.
- **Direction (pick one):**
  - **A.** Keep it but move it after the Paper story, right before Your turn, on the Room colour. It reads as "here's what I do, now write to me".
  - **B.** Fold it into Your turn: the three rows become the answers to "I need ___".
- **Open question:** A or B?

### 4.6 Paper story (Scraps, Fold, App slides, Tabs)
- **Keep (V1), this is the crown jewel:**
  - It opens on dark `#15171d` with "Still running on sticky notes?" (t1, centred) and "Keep scrolling." in small text.
  - The Scraps are hand-drawn on canvas: sticky notes ("Call Maria BACK!!", "who has the key?", "VLOOKUP = ???"), receipts (SUPPLY CO. 44.13), INVOICE PAST DUE, WORK ORDER COPY 3, Grandma's pie, CHILI (mom's), "Missed call (6)", "are you open today? sent 9 days ago", a checklist ("☐ payroll ☐ call roof guy ☐ website!! ☐ sleep") and a napkin sketch.
  - They tumble with weight, curl and shadow, then gather and Fold into the app screen as the app's colour opens out from the middle.
  - Each App slide is a full colour field with the name (t2), one line and "Open it →" in the app's ink, next to the live screen (right on desktop, below on phones):
    - Inventory: `#ffc021` / `#14110a`
    - Spaces: `#ffb8a3` / `#241049`
    - List Cleaner: `#97ea76` / `#0d1a08`
    - Cookbook: `#7d2230` / `#fff1de`
    - Cellwise: `#0c5a37` / `#eafff2`
    - Yours is next: `#e2dfff` / `#17133f`
  - Tabs: tiny app names along the bottom on desktop, with the current one underlined. Dots on phones.
  - It runs at about 720vh.
- **Problem:** you said "once people get to the paper sticky note section they won't think to scroll" and "it's too dope a section to not have it be seen."
- **Direction (no interface allowed; the scene itself has to pull people forward):**
  1. **It starts moving on its own.** As soon as the section is on screen, the Scraps already drift and fall, slowly, without waiting for scroll. People keep scrolling to watch moving paper.
  2. **The headline leans in.** "Still running on sticky notes?" sits *among* the Scraps, which pile up in front of it. The first bit of scroll scatters them, so scrolling feels like playing.
  3. **The first Fold comes much sooner.** Inventory should assemble in under one screen of scroll, so the "oh, it turns into an app" moment lands before anyone decides to leave.
  4. **It appears earlier on the page.** Either the Paper story moves above the Shot, or the Shot gets shorter (about 300vh). That is a decision for you.
  5. **Scraps tease it.** A few Scraps from the hero (4.2, option C) or the Shot's last frame fall into the dark, so the section is foreshadowed without any words.
- **Open questions:**
  - Should the Paper story move above the client sites?
  - Should the Scraps move without scroll?

### 4.7 Your turn (Letter, Phone line)
- **Keep (V1):**
  - "Your turn" at t1 on the Room colour.
  - The Letter is a white card where every field is a blank in a sentence: "Hi Dale, I'm *your name* from *your business*. I need *pick one ▾*. Here's what I have in mind… Write me back at *you@email.com*."
  - Then the dark "Send it to Dale →" button.
  - Then "Rather talk? I answer my own phone. 913-940-4441".
- **Problem:** none raised. V4 added a numbered list and paragraphs, so remove those.
- **Direction:** V1 as it was, plus the price line from 4.5 if you pick option B there.

### 4.8 Footer and Snake
- **Keep (V1):** a calm footer with the TDS mark, the line "Talley Digital Studio / Websites, software, and automation.", the links, sticky-note squares that the snake lives in, "© 2026 · Privacy", the "Play Snake ↗" button, and the email and phone.
- **Direction:** unchanged. V4's dark footer goes back to V1's light one.

---

## 5. Making the sections fit together

This is your "sections aren't cohesive" note, fixed with the taste rules instead of interface:

- **One spine:** *paper → product*. The page tells one story: your business is on paper; here is what I make it into (websites, then apps); now it's your turn.
- **Hand-offs are scene changes, not dividers.** Each section ends by turning into the next:
  - The hero Sample's colour floods into the first client site.
  - The last client site breaks into Scraps that fall into the dark.
  - "Yours is next" opens into the Room colour of Your turn.
  - V1 already did the last one. The first two are new work.
- **Two kinds of surface only:**
  - *Room* (soft, the visitor's colour): Hero, Offer list, Your turn, Footer.
  - *Stage* (full-bleed, dark or brand colour): Shot, Paper story.
  - Never a plain white island.
- **One type scale:** t1 to t6 from V1 (below), used the same way everywhere:
  - t1: section-opening statements
  - t2: names (clients, apps)
  - t4: one-liners
  - t5: body
  - t6: small print
- **Same entrance for every section:** a headline at the same size and position, with the same ease.

---

## 6. Exact values (rebuild kit)

```
Font       -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif
Type       t1 min(13vw, clamp(50px,8vw,120px), max(40px,14svh))
           t2 min(10.4vw, clamp(38px,5.4vw,84px), max(32px,11svh))
           t3 clamp(24px,3.2vw,46px)   t4 clamp(20px,2vw,28px)   t5 18px   t6 14px
Headlines  weight 700, letter-spacing -.045em (t1 -.05em), line-height .94–.98, text-wrap balance
Ink        #202834 (site)  #15171d (stage dark)   Muted #59677c
Accent     #176bea / strong #1059c7 (links, focus)
Rooms      food #ffe7ae  auto #ffd3c6  salon #f8dbe3  home #c9e9e3  other #dcd9ff
Clients    Dale #0f2740/#fbf1e0 soft #a9b0b8 · CMS #0675be/#fff soft #c4def1 · Nicole #a31f3b/#fdf0e6 soft #e6b2b6
Apps       Inventory #ffc021/#14110a · Spaces #ffb8a3/#241049 · List Cleaner #97ea76/#0d1a08
           Cookbook #7d2230/#fff1de · Cellwise #0c5a37/#eafff2 · Yours #e2dfff/#17133f
Radius     buttons 11px · cards 17px · app frame 18px · pills 999px (only "Open it")
Motion     ease cubic-bezier(.22,1,.36,1) · fast 160ms · UI 240ms · enter 420ms
Scroll     Shot 455vh · Paper story 720vh (V1)
Buttons    min 48px tall; "Open it" 54px pill in app ink; nudge arrow 4px on hover, scale .96 on press
```

The source of truth for all of this is the V1 code: `git show 03c23a1:<file>` for `index.html`, `shared.css`, `style.css`, `home.css`, `home.js`, `work.css`, `work.js`, `flip.css`, `flip.js` and `snake.js`.

The engineering fixes made after V1 are worth keeping:
- Safari, WebGL and iPhone fixes
- accessibility fixes
- faster image loading
- the flip page no longer growing when you tap the Sample
- reduced-motion support

These carry forward. Only V1's *look and feel* is what we return to.

---

## 7. How we work from now on

The rewrite went wrong because a swarm of reviewers kept adding "helpful" interface, and it went live without you seeing it. From here on:

1. **Spec first.** Every change starts as an edit to this document, naming the section, what changes and why. You say "go" on the words before any code.
2. **One section at a time.** No whole-page rewrites. One section, finished and approved, then the next.
3. **Preview before publish.**
   - Design changes go to a preview branch first, and you get iPhone and desktop screenshots side by side with V1 (`before | after`).
   - They go live only after you say **"ship it"**.
   - Bug fixes and the apps can still publish straight away, as now.
4. **A short feedback language.** Reply with any of these:
   - **Keep**: lock it, never change it again (it gets added to "Keep" here).
   - **Kill**: remove it completely (it gets added to the Banned list).
   - **More / Less** plus a part name: for example "Less Bloom" or "More paper in the hero".
   - **Like V1 / Like V4**: go back to, or toward, a version.
   - **Wrong feel**: the taste rules were broken; I find which rule and explain it in one line.
   - **Score 1–10** per section, if you want to track progress over time.
5. **Reviewers check taste, not just bugs.** Any review agent gets section 3 (Taste rules and Banned list) and must fail any change that adds interface, labels or explanation to the marketing page.
6. **Change log.** Each shipped change adds one line to the log below, so "what changed and why" is always one place to look.

### Change log
| Date | Section | Change | Your verdict |
|---|---|---|---|
| Dec 20 | — | Spec written. V4 judged "AI slop". | — |

---

## 8. Decisions needed from you

1. **What's live meanwhile:** should the live site go back to V1 (or V3) now, while we rebuild from this spec?
2. **Hero:** direction A (sharper type), B (the Sample is the hero) or C (paper from the start)?
3. **Note under the hero:** none, or a visual hand-off?
4. **Offer list:** move it to just before Your turn (A), or fold it into the Letter (B)?
5. **Paper story placement:** above the client sites, or after them but reached sooner?
6. **Paper story motion:** should the Scraps drift on their own before you scroll?
7. **Publish rule:** should design changes need your "ship it" from now on, with bug fixes still going live straight away?

---

## Summary for Dale

**What happened:** V1 (Dec 17) was the good one: big type, full-colour screens, paper you could feel, and almost no buttons or labels. To make the paper section "impossible to miss", the rewrite (V4) added signs everywhere: counters, "Next" buttons, skip links, little labels, strikethrough text and explainer headlines. That is what made it feel like AI slop. The fix is to go back to V1's look and solve the real problems with the *scene itself*, not with signs.

**What we keep from V1:**
- the typed hero and its colour rooms
- the three real client sites flying by, with the big two-tone captions
- the dark paper scene with hand-drawn sticky notes folding into each app's colour
- the letter-style contact form
- "I answer my own phone"
- the light footer with Snake

**What we change:**
1. The **hero** needs to level up. Pick A, B or C in section 4.2.
2. The **line under the hero** goes away or becomes a visual hand-off.
3. **Paper section gets seen:** the paper starts moving on its own, the first app appears sooner, and the section may move higher on the page. No buttons telling people to scroll.
4. **Cohesion:** one story (paper → product → your turn). Each section turns into the next instead of stopping. There are only two kinds of background, and no white island in the middle.
5. The **services and prices list** moves next to the contact form.

**How we work now:**
- We agree on the words here first, then build one section at a time.
- You see before-and-after screenshots on a preview, and nothing about the look goes live until you say "ship it".
- Reply with short words: **Keep, Kill, More/Less [part], Like V1, Wrong feel**.

**What I need from you:** the 7 quick picks in section 8. Start with #1: should the live site go back to V1 now?
