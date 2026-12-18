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
  function show(e, animate) {
    const p = plans[e];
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
  function read() {
    const t = say.value.toLowerCase();
    const out = [];
    const m = t.match(/\b(\d{1,2})\s*(?:-?\s*)?(?:min|mins|minutes?|m)\b/);
    if (m) out.push([m[1] + " min"]);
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
    if (/\b(exhausted|wiped|dead|empty)\b/.test(t)) out.push(["Energy: empty"]);
    else if (/\b(tired|sleepy|low energy|meh)\b/.test(t)) out.push(["Energy: tired"]);
    else if (/\b(great|pumped|fired up|energized)\b/.test(t)) out.push(["Energy: great"]);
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
  read();
})();
