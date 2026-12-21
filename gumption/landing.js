// Landing page motion and the guided-workout demo. demo.js owns the energy picker and the "say it" box.
(function () {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Sections rise in as they scroll into view.
  const reveals = document.querySelectorAll(".reveal");
  if (reduce || !("IntersectionObserver" in window)) reveals.forEach(el => el.classList.add("in"));
  else {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px" });
    reveals.forEach(el => io.observe(el));
  }

  // The header gets a glass background once the page moves.
  const nav = document.querySelector(".nav");
  const onScroll = () => nav.classList.toggle("stuck", scrollY > 8);
  addEventListener("scroll", onScroll, { passive: true }); onScroll();

  // The hero phone leans toward the pointer.
  const tilt = document.querySelector(".tilt");
  if (tilt && !reduce && matchMedia("(hover: hover)").matches) {
    const hero = document.querySelector(".hero");
    hero.addEventListener("pointermove", ev => {
      const r = hero.getBoundingClientRect();
      const x = (ev.clientX - r.left) / r.width - 0.5, y = (ev.clientY - r.top) / r.height - 0.5;
      tilt.style.transform = `rotateY(${x * 14 - 8}deg) rotateX(${-y * 10 + 4}deg)`;
    });
    hero.addEventListener("pointerleave", () => { tilt.style.transform = ""; });
  }

  // How it works: the sticky phone shows the screen for the step in the middle of the window.
  const shots = document.querySelectorAll(".story-phone img");
  const steps = document.querySelectorAll(".step");
  if ("IntersectionObserver" in window) {
    const so = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      const i = +e.target.dataset.i;
      steps.forEach(s => s.classList.toggle("active", s === e.target));
      shots.forEach((img, j) => img.classList.toggle("on", j === i));
    }), { rootMargin: "-45% 0px -45% 0px" });
    steps.forEach(s => so.observe(s));
  }

  // Guided workout: runs the suggested plan, a few seconds per move, with an optional spoken coach.
  const SECS = 8;
  const $ = id => document.getElementById(id);
  const startBtn = $("start"), pauseBtn = $("pause"), ring = $("ring"), timeEl = $("coach-time"), moveEl = $("coach-move"), lineEl = $("coach-line"), voice = $("voice"), coach = $("coach");
  const canSpeak = "speechSynthesis" in window;
  if (!canSpeak) voice.closest(".voice").hidden = true;
  let timer = null, idx = 0, left = SECS, paused = false, running = false;
  const cheers = ["You’ve got this.", "Nice and steady.", "Breathe. Keep going.", "Look at you go.", "Strong. Keep it up."];

  function say(text) {
    lineEl.textContent = text;
    if (canSpeak && voice.checked) {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text); u.rate = 1.05; u.pitch = 1.05;
      speechSynthesis.speak(u);
    }
  }
  function paint() {
    timeEl.textContent = "0:" + String(left).padStart(2, "0");
    ring.style.strokeDashoffset = String(100 - (left / SECS) * 100);
  }
  function beginMove() {
    const p = window.gumptionPlan();
    const [name, dose] = p.moves[idx];
    left = SECS; paint();
    moveEl.textContent = name;
    say(idx === 0 ? `Let’s go. First up: ${name}.` : `Next up: ${name}. ${dose.replace(" × ", " sets of ")}.`);
  }
  function tick() {
    if (paused) return;
    left -= 1; paint();
    const moves = window.gumptionPlan().moves;
    if (left === Math.floor(SECS / 2)) say(cheers[idx % cheers.length]);
    if (left === 3 && idx < moves.length - 1) lineEl.textContent = "3… 2… 1…";
    if (left > 0) return;
    idx += 1;
    if (idx < moves.length) beginMove(); else finish();
  }
  function finish() {
    stop(false);
    moveEl.textContent = "Done!"; timeEl.textContent = "🎉";
    ring.style.strokeDashoffset = "0";
    say("Workout done. That’s gumption.");
    if (!reduce) { coach.classList.remove("party"); void coach.offsetWidth; coach.classList.add("party"); }
  }
  function stop(reset = true) {
    clearInterval(timer); timer = null; running = false; paused = false;
    startBtn.textContent = "▶ Start this workout"; pauseBtn.textContent = "Pause"; pauseBtn.disabled = true;
    coach.classList.remove("live");
    if (reset) { left = SECS; paint(); moveEl.textContent = "Press Start"; }
  }
  startBtn.addEventListener("click", () => {
    if (running) { stop(); if (canSpeak) speechSynthesis.cancel(); lineEl.textContent = "Stopped. Start again any time."; return; }
    running = true; idx = 0; coach.classList.add("live"); coach.classList.remove("party");
    startBtn.textContent = "■ Stop"; pauseBtn.disabled = false;
    beginMove(); timer = setInterval(tick, 1000);
    if (matchMedia("(max-width: 899px)").matches) coach.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
  });
  pauseBtn.addEventListener("click", () => {
    paused = !paused; pauseBtn.textContent = paused ? "Resume" : "Pause";
    if (paused && canSpeak) speechSynthesis.cancel();
    lineEl.textContent = paused ? "Paused. Take a breath." : "Back at it.";
  });
  voice.addEventListener("change", () => { if (!voice.checked && canSpeak) speechSynthesis.cancel(); });
  // A new energy level means a new plan, so a running demo stops.
  document.addEventListener("gumption:plan", () => { if (running) { stop(); lineEl.textContent = "New plan. Press Start when you’re ready."; } });
  paint();

  // Share: the phone's share sheet where there is one, otherwise copy the link.
  const share = $("share"), note = $("share-note");
  share.addEventListener("click", async () => {
    const data = { title: "Gumption", text: "Workouts for the energy you actually have. Thought of you 💪", url: "https://talleydigitalstudio.com/gumption/" };
    try {
      if (navigator.share) { await navigator.share(data); return; }
      await navigator.clipboard.writeText(data.url);
      note.textContent = "Link copied. Go send it.";
    } catch (e) { if (e && e.name !== "AbortError") note.textContent = "Copy this link: " + data.url; }
  });
})();
