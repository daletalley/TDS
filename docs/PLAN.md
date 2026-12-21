# The rebuild plan

This plan is built on four research reports, which are summarised in section 9:
- how top studio sites work
- a professionalism audit of the current site and of V1
- a measurement of every animation
- a check of every page and app on 25 iPhone, iPad and Home Screen setups

It replaces the "Direction" ideas in `SITE-SPEC.md` section 4. The vocabulary, version names and taste rules in `SITE-SPEC.md` still apply.

**Read first:** [Summary for Dale](#summary-for-dale) at the bottom.

---

## 1. What we're fixing (the evidence)

| Problem | Evidence |
|---|---|
| Nobody can tell in 5 seconds who you are, what you sell, or what it costs | Both V1 and V4 fail the 5-second test. "A website for [Rosie's Diner]" reads as a sample for someone else, and your name and the $950 price are in 13px grey text. |
| No person on the page | No photo, no "about", no client quotes. This is the biggest trust gap for a one-person studio. |
| Animations feel glitchy | The pinned stages keep moving for 0.4–2.5s after your finger stops, on all 25 flicks tested. Causes: speed caps, auto-snapping, a forced "hurry" at the end, and idle breathing. Paper scene: 486 of 726 phone frames were slow. Forced layout is 60–70% of the animation cost. |
| Broken on sideways iPhones and awkward on iPad | Client sites go blank on every landscape iPhone, and the apps section stacks buttons on top of each other. iPad gets a stretched phone or a shrunken desktop layout. The code has 52 different size cutoffs, and the scripts disagree with the styles. |
| Too long | Client sites take about 3 screens of scrolling, and the paper story about 9. On iPad the homepage is about 14 screens. |
| Over-engineered | Counters, rails, Next and Skip pills, kicker labels, strikethroughs and the fake "Yours is next" slide are all live. There are 5 button styles, 5 different call-to-action wordings and 25 easing curves. |
| The contact section is ugly | Grey placeholder text is the biggest text on screen, it mixes three text colours, the underlines show as broken stubs, and the faint ruled lines look like glitches. It is about two phone screens tall. |

---

## 2. Positioning and words

**One sentence:** *Websites for Kansas City businesses, designed and built by one person who answers his own phone.*

- **Main button everywhere:** **Get a quote**. Second action everywhere: **Call 913-940-4441**.
- **Retired:** "Write to Dale", "Your turn", "Talk to Dale", "Get the real one", "Discuss a project", "Send it to Dale".
- **Voice:** first person, short, plain, Kansas City. Lines to keep:
  - "I answer my own phone."
  - "Half to book, half at launch."
  - "You approve the price before I start."
  - "Are you open? Where are you? What's your number?" (from the auto-shop page)
- **Banned:** explainer sentences, labels and counters, and marketing filler ("elevate", "seamless", "solutions").

---

## 3. The new homepage, top to bottom

It is about 6 screens on a phone, down from about 20. Every section either proves something or asks for the job.

### 3.1 Topbar
- **Left:** "TDS · Talley Digital Studio".
- **Middle:** Work · Services · Apps · About.
- **Right:** "Call" as a quiet text link, then **Get a quote** as the dark button.
- **On phones:** "Menu", plus the Get a quote button.
- **Looks:** solid frosted glass. No colour changes per section, and no animating its size under the blur.

### 3.2 Hero, one screen. **Pick H1 or H2.**
- **H1, statement + real work (recommended by the audit and the studio research):**
  - Huge headline: **"Websites for Kansas City businesses."**
  - Under it, at reading size: "I'm Dale Talley. I design and build every site myself, from $950, and I answer my own phone."
  - Buttons: **[Get a quote] [Call 913-940-4441]**.
  - Under or beside it, a real client site (Dale's Auto Body) in a browser and phone, sitting still, slightly tilted, with a soft shadow.
  - One quiet motion: the site eases up into place once.
- **H2, the sticky-note peel (paper motif):**
  - The same headline and buttons.
  - The visual is a big hand-written sticky note ("Dale's Auto Body · call for hours?") stuck over the real site. Scrolling the first ~40% of a screen peels it off and shows the finished site underneath.
  - It sets up the paper story later, and it is tied to the finger with no auto-play.
- **Killed:** the typing demo, the Kinds pills, the Pause chip, the fake sample sites and the Bloom. (The typing toy could live on as a hidden extra, like Snake, if you want.)

### 3.3 Work: 3 real sites, no slideshow
- Three big full-width cards stacked in normal scroll, each in the client's own colour, using **V1's two-tone Say line** ("**Dale's Auto Body KC** Open since 1975. Now one tap to call. ↗").
- Each card adds:
  - one outcome line (owner item: for example "Calls doubled" — only if true)
  - one client quote (owner item)
- **iPad and desktop:** the screenshot sits beside the words. **Phone:** the screenshot sits under the words, cropped to the top of the site.
- **Motion:** each card's screenshot rises 24px and fades in once (480ms), and that's it. No pinning, no flying, no counters.
- **Length:** about 1 screen per client on a phone.

### 3.4 Services and prices (V1's Offer list, now with real prices)

Three giant rows with thin rules:
- **Websites:** "From $950. New site or a refresh." → kansas-city-web-design/
- **Automation:** "Replies and follow-ups that send themselves." → automate/
- **Custom apps:** "Small tools that replace the paper." → #apps

Under the rows, one line: **"You approve the price before I start. Half to book, half at launch."** (Optional, if true: "Most sites take 2–3 weeks.")

### 3.5 Apps: one short paper moment. **Pick P1 or P2.**
- **P1, short scene (recommended):**
  1. A pinned scene of at most 1.5 screens, with 4 beats tied directly to the finger: scraps drift in → "Still running on sticky notes?" → scraps fold → they land as a row of the 5 app tiles.
  2. Then a normal-scroll grid of the 5 apps. Each card is the app's colour, its name, one line, "Open it" and a real screenshot.
  3. No Yours slide, no rail, no Next, no Skip.
- **P2, no scene:** a scattered pile of real paper scraps (a still image with a tiny parallax) beside the headline, then the same app grid. Calmest and fastest.
- **Either way:** the WebGL scene loads after the page appears, pauses off-screen, falls back to a still image on weak phones, and never resizes when Safari's address bar moves.

### 3.6 About Dale (new)
- **Your photo** (owner item; marked placeholder until then).
- Two or three sentences: who you are, Kansas City, how long you've been doing this, why one person is better than an agency.
- Your phone number again.
- Client quotes can live here if there's no room in Work.

### 3.7 Contact. **Pick C1 or C2.** It replaces "Your turn" and the letter form.
- **C1, photo + phone + simple form (recommended):**
  - Headline: **"Get a quote."**
  - Left: your photo, a big tap-to-call **913-940-4441**, and your email.
  - Right: a plain 4-field form (Name, Business, What do you need?, Email or phone) and one dark **Send** button.
  - One price line underneath.
  - Calm, high contrast, one text colour, about one screen tall.
- **C2, call first:**
  - Giant "**Call me. 913-940-4441**", with "Or send a message" opening the same 4-field form below.
- **C3, booking a free 15-minute call:** only if you want to use a booking tool. Not recommended yet.

### 3.8 Footer
- Light, as in V1: links, service area ("Kansas City and nearby"), phone, email, "© 2026 · Privacy", **Snake**.

---

## 4. Design system: one set of rules for the site and the apps

- **Type:**
  - One family (the system San Francisco font on Apple devices).
  - 6 sizes, in rem, so iPhone Larger Text works.
  - Headlines: weight 700, tracking −0.04em, line-height 0.95.
  - Body: 18–20px, lines about 65 characters wide.
  - There is a proper middle size between the huge headlines and the small print. Nothing important is ever 13px grey.
- **Grid:**
  - 12 columns, and one left edge shared by every section.
  - Section spacing is the same everywhere (about 120px desktop, 72px phone).
- **Colour:**
  - Warm off-white paper and near-black ink, plus **one house colour** (to be picked in the mockups).
  - Client and app colours appear only inside their own cards.
- **One button style** (48px tall, dark, rounded), plus a text-link style. That's all.
- **Photos and screenshots:** the same corner radius (16px), the same soft shadow, and never cropped mid-word.

---

## 5. Motion rules (fixes the "glitchy")

1. **The finger is the clock.** Anything tied to scroll follows the finger exactly: no speed limits, no snapping, no "hurry to catch up", and nothing still moving once you stop.
2. **Only two kinds of motion:**
   - *reveals*, which run once when something enters the screen (480ms, one ease-out curve)
   - *one* scroll-tied moment, the paper fold (at most 4 beats)
3. Only movement and fade are animated, never size or position properties. This is what keeps it smooth.
4. **Shared timings:** 120ms (press), 200ms (hover), 300ms (menus), 480ms (reveals). One curve family, `cubic-bezier(.22,1,.36,1)`. One gentle spring, for taps only.
5. Uses Safari 26's built-in scroll animations, which run off the main work thread, so iPhone stays smooth. JavaScript is used only for the paper scene.
6. **Safari's address bar showing or hiding never changes anything on screen.**
7. Reduce Motion gives the same page with fades only.
8. **Test gate:** no frame over 20ms on a mid phone, nothing moving after scrolling stops, and zero layout shift. It is checked by the researchers' saved scripts before anything ships.

---

## 6. Device rules (fixes iPhone, iPad and Home Screen)

- **Four sizes, defined once and shared by styles and scripts:**
  - phone (under 600)
  - iPad and small laptop (600–1023)
  - laptop (1024–1365)
  - big screen (1366+)
- **Plus "short screen" (500 tall or less, e.g. a sideways phone):** no pinned scenes; everything becomes simple stacked scroll.
- **Every section gets a designed layout for each size.** iPad gets its own layouts: two columns where it helps, never a stretched phone.
- **Notch and home bar:** content never hides under them, and when the topbar hides, a soft strip keeps the clock readable.
- **Every tap target is at least 44px.**
- **Check:** all 25 device setups, re-run on every change before it ships.

---

## 7. The apps (Inventory, List Cleaner, Cookbook, Spaces)

- **iPad:** a sidebar or two-pane layout (list on the left, detail on the right) instead of a stretched phone.
- **Sideways iPhone:** headers shrink to one slim line, down from 40–100% of the screen.
- **Screen changes:** a smooth native transition between screens, and no 100–185ms hitch on each tap (Cookbook and Spaces are the worst).
- **Fixes:** too-small tap targets (Spaces checkboxes, Cookbook "Remove them"), Larger Text support, cut-off tabs at 200% text.
- **Home Screen:** a proper status-bar style, Android-safe icons, launch screens, and dark-mode colours.
- **Shared with the site:** the same button, type and motion rules as sections 4 and 5. List Cleaner is already the model.

---

## 8. How it gets built

1. **Mockups first** (next step): static screens of every new section on iPhone, iPad and desktop, with each pick shown side by side (H1/H2, P1/P2, C1/C2). You pick.
2. **Build on a preview branch** (`rebuild`), not the live site, one section at a time in page order.
3. **Every section must pass, before you see it:**
   - the taste rules and banned list
   - the motion test gate
   - all 25 device setups
   - the existing test suite
4. **You get before-and-after screenshots** for each section. It goes live only when you say **"ship it"**. Bug fixes can still go live straight away.
5. **The apps get their own pass** after the homepage, under the same rules.

**What I need from you, any time before launch:**
- a photo of yourself (a phone photo is fine)
- 1–3 client quotes (a text message from a happy client counts)
- whether "2–3 weeks" is true
- any real result from a client site (only if true)

---

## 9. Research behind this

| Report | What it covered | Main takeaway |
|---|---|---|
| Studio sites (19 references: Locomotive, Linear, Apple, Stripe, Rauno, Pentagram, Things, Panic…) | How the best handle hero, work, products, pricing, about and contact | Premium means huge confident type, real work, one accent colour, calm motion, and a person. Cheap means slideshows, chips, counters, "Next" buttons and stat tickers. *Mostly from knowledge: the network blocked most live page visits.* |
| Professionalism audit (V1 and V4, every page) | What reads amateur, what to keep, the section order | Fails the 5-second test. No person. Contact is ugly. Keep the type, the real sites, the V1 captions, the Offer list, the paper (short) and the apps. |
| Motion measurement (frame timing, traces, glitch tests) | Why it feels glitchy | Stages don't follow the finger, forced layout is heavy, and the address bar causes jumps. Fix with the motion rules above. *Chrome without a GPU, not real Safari.* |
| Apple device fit (25 setups, 1,859 screenshots) | iPhone, iPad, Home Screen, Larger Text | Sideways iPhone breaks the pinned sections, iPad gets leftovers, there are 52 conflicting cutoffs, and Larger Text is ignored. Fix with the device rules above. |

The full reports are kept outside the repo, in the session's scratch folder (`research/`), and can be added on request.

---

## Summary for Dale

**The problem in one line:** the site is clever but not clear. Nobody can tell fast who you are, what it costs, or why to trust you, and the animations fight the finger instead of following it.

**The new homepage, about 6 phone screens (down from about 20):**
1. **Hero:** "Websites for Kansas City businesses." with your name, "from $950", "I answer my own phone", **Get a quote** and **Call**. A real client site is the picture, not a fake one.
2. **Work:** your 3 real client sites as big colour cards with the V1 captions you liked. No slideshow.
3. **Services and prices:** Websites / Automation / Custom apps, plus "Half to book, half at launch."
4. **Apps:** one short paper moment, then a clean grid of the 5 apps. No "Yours is next".
5. **About Dale:** your photo and two or three sentences.
6. **Contact:** "Get a quote." Your photo, your phone number, big and tappable, and a simple 4-field form. "Write to Dale" is gone.
7. **Footer** with Snake.

**What makes it feel pro:**
- one font scale, one button, one main colour
- animations that follow your finger and stop when you stop
- layouts made for every iPhone, iPad and the Home Screen

**Your picks** (I'll show mockups of each side by side):
- **Hero:** H1 (statement + real site) or H2 (sticky-note peel)
- **Apps:** P1 (short paper scene) or P2 (no scene)
- **Contact:** C1 (photo + phone + form) or C2 (call first)

**What I need from you eventually:** a photo of you, 1–3 client quotes, and your usual turnaround time.

**Next:** I make the mockups. Nothing gets built or goes live until you've picked and said "ship it".
