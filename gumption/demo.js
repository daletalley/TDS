// The two Gumption ideas, in miniature: pick your energy, or just say what you want.
// Exercise names, reps and headlines match the app.
(function () {
  const plans = {
    1: { title: "Full body stretch", why: "Low battery? Just show up. Easy moves only, and you can stop after two minutes.",
         moves: [["Doorway chest stretch", "20 sec"], ["Cross-body shoulder stretch", "15 sec each side"], ["Knee-to-chest", "20 sec each side"], ["Child’s pose", "30 sec"]] },
    2: { title: "Full body strength", why: "Easy does it. Short, gentle, done.",
         moves: [["Warm-up: march & arm circles", "1:00"], ["Wall push-up", "2 × 8 reps"], ["Glute bridge", "2 × 10 reps"], ["Bird dog", "2 × 6 reps"]] },
    3: { title: "Lower body strength", why: "A solid, steady session to build some strength.",
         moves: [["Warm-up: march & arm circles", "1:00"], ["Sit-to-stand", "2 × 10 reps"], ["Glute bridge", "2 × 12 reps"], ["Calf raise", "2 × 15 reps"], ["Dead bug", "2 × 8 reps"]] },
    4: { title: "Full body cardio", why: "Feeling good. Let’s get your heart going.",
         moves: [["Warm-up: march & arm circles", "1:00"], ["Step jacks", "3 × 30 sec"], ["Shadow boxing", "3 × 45 sec"], ["Squat to reach", "3 × 30 sec"], ["Standing knee drives", "3 × 30 sec each side"]] },
    5: { title: "Upper body strength", why: "You’re fired up. Let’s build some strength!",
         moves: [["Warm-up: march & arm circles", "1:00"], ["Incline push-up", "3 × 9 reps"], ["Y-T raise", "3 × 9 reps"], ["Chair dip", "3 × 9 reps"], ["Plank", "3 × 30 sec"]] }
  };
  const btns = document.querySelectorAll(".energy button");
  const card = document.querySelector(".plan");
  // The landing page's guided-workout demo reads the plan that's showing.
  window.gumptionPlan = () => plans[current];
  let current = 3;
  function show(e, animate) {
    const p = plans[e];
    current = e;
    document.dispatchEvent(new CustomEvent("gumption:plan"));
    // One tab stop for the whole group, on the chosen level; arrow keys move within it.
    btns.forEach(b => { const on = b.dataset.e === String(e); b.setAttribute("aria-checked", String(on)); b.tabIndex = on ? 0 : -1; });
    const render = () => {
      document.getElementById("plan-title").textContent = p.title;
      document.getElementById("plan-why").textContent = p.why;
      const ol = document.getElementById("plan-moves");
      ol.replaceChildren(...p.moves.map(([n, t]) => {
        const li = document.createElement("li");
        const a = document.createElement("span"); a.textContent = n;
        const b = document.createElement("span"); b.textContent = t;
        li.append(a, b); return li;
      }));
      card.classList.remove("swap");
    };
    if (animate) { card.classList.add("swap"); setTimeout(render, 180); } else render();
  }
  btns.forEach(b => b.addEventListener("click", () => show(b.dataset.e, true)));
  // Arrow keys move between energy levels, like a native radio group.
  document.querySelector(".energy").addEventListener("keydown", ev => {
    const i = [...btns].findIndex(b => b.getAttribute("aria-checked") === "true");
    const d = ev.key === "ArrowRight" || ev.key === "ArrowDown" ? 1 : ev.key === "ArrowLeft" || ev.key === "ArrowUp" ? -1 : 0;
    const n = ev.key === "Home" ? 0 : ev.key === "End" ? btns.length - 1 : d ? Math.max(0, Math.min(btns.length - 1, i + d)) : -1;
    if (n < 0) return;
    show(btns[n].dataset.e, true); btns[n].focus(); ev.preventDefault();
  });
  show(3, false);

  // "Describe it": the same kinds of tags the app shows while you type.
  const parts = [["legs", /\b(legs?|quads?|hamstrings?|calf|calves)\b/], ["glutes", /\b(glutes?|butt|booty)\b/], ["core", /\b(core|abs?|stomach)\b/],
                 ["arms", /\b(arms?|biceps?|triceps?)\b/], ["back", /\bback\b/], ["chest", /\b(chest|pecs?)\b/], ["shoulders", /\bshoulders?\b/],
                 ["upper body", /\bupper( body)?\b/], ["lower body", /\blower( body)?\b/], ["full body", /\b(full|whole) body\b/]];
  const sorePart = /\b(?:my\s+)?(knee|knees|back|lower back|upper back|shoulder|shoulders|wrist|wrists|ankle|ankles|neck|hip|hips|legs?|arms?)\s+(?:is|are|feels?)?\s*(sore|hurts?|aching|achy|tight|tweaked|stiff)\b|\bsore\s+(knee|back|shoulder|wrist|ankle|neck|hip|legs?|arms?)\b/;
  const say = document.getElementById("say"), tags = document.getElementById("tags");
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  // Time the way people text it: "20 min", "ten minutes", "half an hour", "an hour", "1.5 hrs", "10-15 min".
  // Like the app, a session is 5 to 60 minutes, so anything outside that is pulled to the nearest end.
  const numWords = { five: 5, ten: 10, fifteen: 15, twenty: 20, "twenty-five": 25, "twenty five": 25, thirty: 30,
                     "thirty-five": 35, "thirty five": 35, forty: 40, "forty-five": 45, "forty five": 45, fifty: 50, sixty: 60 };
  function minutes(t) {
    const s = t
      .replace(/\b(?:twenty|thirty|forty)[- ]five\b|\b(?:five|ten|fifteen|twenty|thirty|forty|fifty|sixty)\b/g, w => numWords[w])
      .replace(/\b(?:an?|one|1)\s*(?:hours?|hrs?)\s+and\s+a\s+half\b|\b(?:an?|one)\s+and\s+a\s+half\s+(?:hours?|hrs?)\b/, "90 min")
      .replace(/\bhalf(?:\s+an?)?\s+(?:hour|hr)\b/, "30 min")
      .replace(/\b(?:a\s+)?quarter(?:\s+of)?(?:\s+an?)?\s+(?:hour|hr)\b/, "15 min")
      .replace(/\b(?:an?|one)\s+(?:hour|hr)\b/, "60 min")
      .replace(/(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)\b/, (_, n) => Math.round(parseFloat(n) * 60) + " min");
    const m = s.match(/\b(\d{1,4})(?:\s*(?:-|–|to)\s*(\d{1,4}))?\s*(?:min|mins|minutes?|m)\b/);
    if (!m) return null;
    return Math.min(60, Math.max(5, parseInt(m[2] || m[1], 10)));
  }
  // Energy, minding "not": "not tired at all" is a good day, "not great" is just okay.
  const energyWords = [["empty", /\b(exhausted|wiped|dead|empty|drained)\b/], ["tired", /\b(tired|sleepy|low energy|meh)\b/],
                       ["great", /\b(great|pumped|fired up|energi[sz]ed)\b/]];
  const negated = /\b(?:not|never|isn['’]?t|am not|i['’]?m not)\s+(?:(?:very|that|so|too|really|at all|feeling|super)\s+)*$/;
  function energyOf(t) {
    let flipped = null;
    for (const [level, re] of energyWords) {
      const g = new RegExp(re.source, "g");
      for (let m; (m = g.exec(t));) {
        if (!negated.test(t.slice(0, m.index))) return level;
        if (!flipped) flipped = level === "great" ? "okay" : "good";
      }
    }
    const ok = t.match(/\b(?:feel(?:ing)?|i['’]?m)\s+(?:pretty\s+|really\s+)?(good|fine|ok(?:ay)?)\b/);
    if (ok) return negated.test(t.slice(0, ok.index)) ? "tired" : ok[1] === "good" ? "good" : "okay";
    return flipped;
  }
  function read() {
    const t = say.value.toLowerCase();
    const out = [];
    const mins = minutes(t);
    if (mins) out.push([mins + " min"]);
    const sore = t.match(sorePart);
    const soreWord = sore ? (sore[1] || sore[3]) : null;
    // Like the app: a sore joint means skipping the muscles around it.
    const area = { knee: "legs", ankle: "legs", hip: "legs", leg: "legs", wrist: "arms", arm: "arms", shoulder: "shoulders", neck: "shoulders", back: "back", "lower back": "back", "upper back": "back" };
    const skip = soreWord ? (area[soreWord.replace(/s$/, "")] || soreWord) : null;
    // The sore phrase isn't a focus ("my lower back is sore" never means "work your lower body"),
    // and a focus the sore spot rules out isn't offered either.
    const rest = sore ? t.replace(sore[0], " ") : t;
    for (const [name, re] of parts) {
      if (name !== skip && re.test(rest)) { out.push([cap(name)]); break; }
    }
    if (/\b(strength|strong|weights?|lift)\b/.test(t)) out.push(["Strength"]);
    else if (/\b(cardio|sweat|heart|hiit)\b/.test(t)) out.push(["Cardio"]);
    else if (/\b(stretch|stretching|yoga|mobility|loosen)\b/.test(t)) out.push(["Stretch"]);
    const energy = energyOf(t);
    if (energy) out.push(["Energy: " + energy]);
    if (/\b(quiet|apartment|no jump(ing)?|downstairs|baby)\b/.test(t)) out.push(["No jumping"]);
    if (skip) out.push(["Skipping " + skip, "warn"]);
    if (!out.length && t.trim().length > 2) out.push(["Try a time, a body part or how you feel", "hint"]);
    const key = JSON.stringify(out);
    if (key === tags.dataset.key) return;
    tags.dataset.key = key;
    tags.replaceChildren(...out.map(([label, cls]) => {
      const s = document.createElement("span"); s.className = "tag" + (cls ? " " + cls : ""); s.textContent = label; return s;
    }));
  }
  say.addEventListener("input", read);
  // Example phrases fill the box and read it, like typing them.
  document.querySelectorAll("[data-say]").forEach(b => b.addEventListener("click", () => { say.value = b.dataset.say; read(); }));
  read();
})();
