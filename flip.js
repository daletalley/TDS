/* Falling paperwork that swirls together into an app. Scroll on, and that app bursts into the papers the next one replaces.
   Drawn with WebGL, no libraries. Without it, or with reduced motion, the same apps are a plain list. */
(() => {
  const section = document.querySelector('#tools');
  const canvas = section?.querySelector('canvas');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  if (!canvas) return;
  // Opaque, and it keeps its last frame: iOS Safari can show an idle WebGL canvas as black once drawing stops.
  // Sharp screens skip antialiasing, which they do not need and which costs the most there.
  const gl = still.matches ? null : canvas.getContext('webgl2', { alpha: false, antialias: (devicePixelRatio || 1) < 2, preserveDrawingBuffer: true });
  if (!gl) return;

  const frame = section.querySelector('.flip-frame');
  const steps = [...section.querySelectorAll('.flip-step')];
  const PAGES = steps.length - 1;
  const phone = () => innerWidth <= 700 && innerHeight > innerWidth;
  const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));

  const VERTEX = `#version 300 es
  precision highp float;
  layout(location=0) in vec2 corner; layout(location=1) in vec2 cell; layout(location=2) in vec4 s; layout(location=3) in vec4 r; layout(location=4) in float paper;
  uniform vec2 view, grid, mouse, push; uniform vec4 frame; uniform vec3 ripple; uniform float time, gather, turn, wind, small, shade, job[4]; uniform vec2 sizes[24];
  out vec2 uv; out vec2 whole; out vec3 normal; flat out float kind; flat out float face; out float depth; out float settled;
  const float D = 1500.;
  vec4 spin(vec3 axis, float angle) { return vec4(normalize(axis) * sin(angle * .5), cos(angle * .5)); }
  vec4 join(vec4 a, vec4 b) { return vec4(a.w * b.xyz + b.w * a.xyz + cross(a.xyz, b.xyz), a.w * b.w - dot(a.xyz, b.xyz)); }
  vec3 rotate(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
  void main() {
    vec2 at = (cell + .5) / grid;
    vec2 size = frame.zw / grid;
    vec2 home = frame.xy + vec2(at.x - .5, .5 - at.y) * frame.zw;
    // Pieces arrive in their own time, the middle first.
    float late = .55 * length(at - .5) + .45 * s.x;
    float e = clamp(gather * 1.75 - late * .75, 0., 1.); e = e * e * (3. - 2. * e);
    // From one app to the next, a wave of pieces lets go, is paper for a moment, and lands as the next app.
    float n = clamp(turn * 1.8 - (.5 * at.x + .34 * at.y + .16 * s.w) * .8, 0., 1.);
    e *= 1. - .74 * smoothstep(0., .46, n) * (1. - smoothstep(.54, 1., n));
    float type = turn > 0. ? job[int(s.x * 3.99)] : paper;
    // Falling, swaying, around the words rather than over them.
    float z = mix(-1500., 620., s.z * s.z);
    float reach = (D - z) / D;
    vec2 area = view * vec2(1.25, 1.5) * max(reach, .5);
    // Some sheets tumble; most glide like real paper, swinging side to side and dipping at the end of each swing.
    float glide = step(.38, r.w), phase = time * (.5 + r.x * .45) + r.y * 6.3;
    vec2 fall = vec2((s.x - .5) * area.x + sin(phase) * (38. + 64. * r.w), mod(s.y * area.y - time * (24. + 40. * r.z) - abs(cos(phase)) * 16. * glide, area.y) - area.y * .5);
    vec2 seen = fall / reach;
    vec2 keep = vec2(view.x * mix(.43, .6, small), max(view.y * mix(.34, .25, small), mix(290., 190., small)));
    float off = length(seen / keep);
    seen *= sqrt(off * off + 1.3) / max(off, .05);
    vec2 away = seen - mouse; float near = exp(-dot(away, away) / 62000.);
    seen += (normalize(away + .01) * 130. + push * 2.2) * near * wind;
    vec3 loose = vec3(seen * reach, z);
    // The swirl.
    float whirl = (1. - e) * e * 5.4; mat2 turnBy = mat2(cos(whirl), sin(whirl), -sin(whirl), cos(whirl));
    vec3 place = mix(loose, vec3(home, 0.), e);
    place.xy = frame.xy + turnBy * (place.xy - frame.xy);
    place.z += sin(e * 3.14159) * (120. + 420. * s.w);
    float roll = mix(time * (.35 + r.w * .7) + s.w * 6.28, (s.w - .5) * 1.5 + time * .14, glide);
    vec4 rock = spin(vec3(.2, 1., .15), cos(phase) * .9 * glide);
    vec4 tumble = join(rock, join(spin(r.xyz - .5, roll + near * wind * 1.6), spin(vec3(0, 0, 1), (s.x - .5) * 1.3)));
    if (tumble.w < 0.) tumble = -tumble;
    vec4 pose = normalize(mix(tumble, vec4(0, 0, 0, 1), e));
    // Turning over, from paper to app or back again.
    float flipping = smoothstep(.5, 1., e);
    face = flipping < .5 ? 0. : (n < .5 ? 1. : 2.);
    float angle = 3.14159 * (flipping < .5 ? flipping : flipping - 1.);
    float lifted = sin(flipping * 3.14159);
    place.z += lifted * (60. + 130. * s.w);
    pose = join(pose, spin(vec3(1., .55, 0.), angle));
    // Under the pointer, finished pieces rise a little.
    vec2 over = home - mouse; float hill = exp(-dot(over, over) / 15000.) * wind * e;
    place.z += hill * 46.; pose = join(spin(vec3(-over.y, over.x, 0.) + .001, hill * length(over) * .0034), pose);
    // At rest, now and then, a ripple passes through like a breath.
    vec2 spread = home - ripple.xy; float ahead = (length(spread) - ripple.z * 1500.) / 130.;
    float crest = exp(-ahead * ahead) * e * (1. - lifted) * (1. - ripple.z) * smoothstep(0., .12, ripple.z);
    place.z += crest * mix(26., 12., small); pose = join(spin(vec3(-spread.y, spread.x, 0.) + .001, crest * ahead * mix(-.16, -.07, small)), pose);
    vec2 wide = mix(sizes[int(type)] * mix(1., .62, small), size * (1.006 + crest * .03), e);
    vec3 local = vec3((corner - .5) * wide, 0.);
    // The sheet itself flexes: a soft wave runs across it as the air catches it.
    float k = 3.14159 * (.8 + .7 * r.z), wave = corner.x * k + r.x * 2. + time * (1.5 + r.w * 2.);
    float curl = (1. - e) * (.14 + .24 * r.y);
    local.z = sin(wave) * curl * wide.x * .3;
    vec3 bent = normalize(vec3(-cos(wave) * curl * .3 * k, 0., 1.));
    // The shadow pass: the same sheet, a little larger, cast down and away from the light.
    if (shade > .5) local.xy *= 1.07;
    vec3 point = rotate(pose, local) + place;
    if (shade > .5) point.xy += vec2(22., -34.) * (.35 + 1.5 * clamp((point.z + 1500.) / 2100., 0., 1.)) * (1. - .55 * e);
    normal = rotate(pose, bent);
    uv = vec2(corner.x, 1. - corner.y); whole = (cell + uv) / grid; kind = type; depth = clamp((z + 1500.) / 2100., 0., 1.) * (1. - e) + e; if (turn > 0.) depth = mix(depth, 1., .62); settled = e * (1. - lifted);
    float w = max((D - point.z) / D, .04);
    gl_Position = vec4(point.xy * 2. / view, 1.0202 * w - .0808, w);
  }`;
  const FRAGMENT = `#version 300 es
  precision highp float;
  in vec2 uv; in vec2 whole; in vec3 normal; flat in float kind; flat in float face; in float depth; in float settled;
  uniform sampler2D papers, from, to; uniform vec4 frame; uniform vec3 fog; uniform float sheen, shade, crop; out vec4 color;
  void main() {
    if (shade > .5) {
      vec2 inside = min(uv, 1. - uv); float soft = smoothstep(0., .14, min(inside.x, inside.y));
      float landed = smoothstep(.55, .95, settled); if (landed > .99) discard;
      color = vec4(0., 0., 0., soft * mix(.1, .3, depth) * (1. - landed)); return;
    }
    // Which side faces the eye comes from the triangle itself, so the printed side is never seen mirrored.
    vec3 n = normalize(normal); float back = gl_FrontFacing ? 0. : 1.; if (n.z < 0.) n = -n;
    vec4 ink; float edge = 1.;
    if (face < .5) {
      // Fronts fill the top half of the sheet, and each one's own back sits four rows below it.
      vec2 spot = (vec2(mod(kind, 6.), floor(kind / 6.) + back * 4.) + clamp(vec2(back > .5 ? 1. - uv.x : uv.x, uv.y), .012, .988)) / vec2(6., 8.);
      ink = texture(papers, spot, -.5);
    } else {
      float round = 18. * smoothstep(.2, 1., settled);
      vec2 p = abs(whole - .5) * frame.zw - frame.zw * .5 + round;
      float beyond = length(max(p, 0.)) - round; edge = round < .5 ? 1. : 1. - smoothstep(-.6, .6, beyond); if (edge < .01) discard;
      vec2 spot = vec2(whole.x, whole.y * crop); ink = face < 1.5 ? texture(from, spot) : texture(to, spot);
    }
    vec3 sun = normalize(vec3(-.35, .55, .8));
    float light = 1. + .85 * (dot(n, sun) - sun.z);
    float shine = pow(max(dot(n, normalize(sun + vec3(0, 0, 1))), 0.), 70.) * .3 * smoothstep(.0, .15, 1. - n.z);
    // Paper has thickness: its edges catch a little less light.
    vec2 rim = min(uv, 1. - uv); float edgeShade = face < .5 ? 1. - .1 * (1. - smoothstep(0., .05, min(rim.x, rim.y))) : 1.;
    // Far sheets sink into the room's own colour, like air between them.
    vec3 lit = mix(ink.rgb * clamp(light, .35, 1.25) * edgeShade * mix(.55, 1., depth), fog, (1. - depth) * .55) + shine * (1. - settled);
    float band = (whole.x + whole.y * .4 - sheen) * 7.; lit += exp(-band * band) * .075 * settled;
    // App tiles still in flight carry a pale rim, so they read as cards landing, not as stray pixels.
    if (face > .5) { vec2 r2 = min(uv, 1. - uv); float rimLine = 1. - smoothstep(0., .07, min(r2.x, r2.y)); lit = mix(lit, vec3(1.), rimLine * .55 * (1. - smoothstep(.6, .98, settled))); }
    color = vec4(lit, 1.) * edge;
  }`;
  // Behind the papers, the next app's color opens out from the middle.
  const WASH = [`#version 300 es
  void main() { vec2 p = vec2(gl_VertexID == 1 ? 3 : -1, gl_VertexID == 2 ? 3 : -1); gl_Position = vec4(p, 0, 1); }`, `#version 300 es
  precision highp float; uniform vec4 under, over; uniform vec3 disc; out vec4 color;
  void main() { color = mix(over, under, smoothstep(-1., 1., distance(gl_FragCoord.xy, disc.xy) - disc.z)); }`];
  const build = (type, source) => { const shader = gl.createShader(type); gl.shaderSource(shader, source); gl.compileShader(shader); if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader)); return shader; };
  let program, washer, at, on, papers, pages, corners, pieces, anisotropy;
  section.classList.add('is-live');
  frame.hidden = false;

  // ---- The paperwork, drawn once: twenty-four scraps and their backs, six across
  const HAND = '"Bradley Hand","Segoe Print","Marker Felt","Comic Sans MS",cursive', MONO = 'ui-monospace,Menlo,Consolas,monospace', SANS = '-apple-system,"Segoe UI",Roboto,Arial,sans-serif';
  const SCRAPS = [
    [150, 150, '#ffe45c', d => d.hand(['Call Maria', 'BACK!!'], 44)], [150, 150, '#ff9fc4', d => d.hand(['order more', 'brake pads', '(again)'], 37)], [150, 150, '#8fe3ff', d => d.hand(['who has', 'the key?'], 44)], [150, 150, '#c5f277', d => d.hand(['Tues 2pm', 'or 3pm??'], 42)],
    [120, 220, '#fffdf8', d => d.receipt('SUPPLY CO.', [['OIL FILTER', '8.99'], ['SHOP TOWEL', '12.50'], ['GLOVES L', '19.00'], ['TAX', '3.64']], '44.13')], [120, 200, '#fffdf8', d => d.receipt('HARDWARE', [['SCREWS 2IN', '6.49'], ['TAPE', '4.99'], ['??', '11.00']], '22.48')],
    [240, 160, '#ffffff', d => d.sheet()], [240, 160, '#ffffff', d => d.sheet(true)],
    [170, 220, '#ffffff', d => d.form('INVOICE', 'PAST DUE', '#d7263d')], [170, 220, '#fff6d8', d => d.form('WORK ORDER', 'COPY 3', '#3454d1')], [170, 220, '#ffffff', d => d.form('ESTIMATE', 'OLD?', '#d7263d')],
    [210, 110, '#e9e9ee', d => d.bubble('Missed call (6)', 'Unknown number')], [230, 120, '#2f7cff', d => d.bubble('are you open today?', 'sent 9 days ago', true)],
    [190, 130, '#ffffff', d => d.lines(['Johnson  913 555 01?2', 'Lopez (moved)', 'Sam O. → new #?'])], [160, 210, '#fdf7c9', d => d.lines(['☐ payroll', '☐ call roof guy', '☐ website!!', '☐ inventory', '☐ sleep'])], [170, 170, '#ffffff', d => d.calendar()],
    [220, 150, '#fffaf0', d => d.card('Grandma’s pie', ['2 c. flour ??', 'butter (how much)', 'bake til done'])], [140, 210, '#fdf7c9', d => d.lines(['milk', 'eggs', 'eggs', 'onions?', 'that cheese'])],
    [240, 160, '#ffffff', d => d.formula()], [190, 190, '#fffdf8', d => d.napkin()],
    [220, 150, '#fff3e2', d => d.card('CHILI (mom’s)', ['beans, 2 cans', 'chili powder, some', 'ask Aunt Jo'])], [220, 130, '#ffffff', d => d.contact()], [150, 150, '#ffb36b', d => d.hand(['which tab', 'was it??'], 40)], [150, 150, '#8fe3ff', d => d.hand(['VLOOKUP', '= ???'], 40)]
  ];
  /** The papers each app replaces, in page order. The first app gathers up all of them. */
  const JOBS = [[0, 2, 14, 22], [7, 13, 21, 11], [16, 17, 20, 4], [18, 23, 7, 6], [19, 3, 8, 9], [1, 5, 10, 15]];
  // Big enough to stay crisp when a paper passes close by, small enough to sit lightly in a phone's memory.
  const CELL = innerWidth < 700 ? 320 : 448;
  // A phone with few cores gets about a third fewer pieces of paper, so every frame stays smooth.
  const LEAN = innerWidth < 700 && (navigator.hardwareConcurrency || 8) < 6;
  function drawPapers() {
    const sheet = document.createElement('canvas'); sheet.width = CELL * 6; sheet.height = CELL * 8;
    const c = sheet.getContext('2d');
    [...SCRAPS, ...SCRAPS].forEach(([w, h, color, draw], index) => {
      const kind = index % 24, behind = index > 23;
      const x = index % 6 * CELL, y = Math.floor(index / 6) * CELL, k = 320 / Math.max(w, h) * 1.0, W = w * k, H = h * k;
      c.save(); c.beginPath(); c.rect(x, y, CELL, CELL); c.clip(); c.translate(x, y); c.scale(CELL / W, CELL / H);
      c.fillStyle = color; c.fillRect(0, 0, W, H); c.textBaseline = 'alphabetic';
      const text = (words, left, top, size, font = SANS, fill = '#1d2430', align = 'left', weight = 500) => { c.font = `${weight} ${size}px ${font}`; c.fillStyle = fill; c.textAlign = align; c.fillText(words, left, top, W - 16); };
      const rule = (left, top, wide, tall = 2, fill = '#cfd4dc') => { c.fillStyle = fill; c.fillRect(left, top, wide, tall); };
      if (behind) {
        if (kind < 4 || kind > 21) { rule(0, 0, W, 54, 'rgb(0 0 0 / .07)'); rule(0, 54, W, 1.5, 'rgb(0 0 0 / .1)'); }
        else if (kind < 6) for (let i = 0; i < 9; i++) text('THANK YOU', W / 2, 34 + i * 36, 17, MONO, i % 2 ? '#c9cfd9' : '#e3b9b9', 'center', 700);
        else if (kind < 8 || kind === 18) { for (let i = 1; i < 9; i++) rule(0, i * 24, W, 1.5, '#dfe5e1'); for (let i = 1; i < 4; i++) rule(i * 80, 0, 1.5, H, '#dfe5e1'); }
        else if (kind < 11) { text('TERMS', 16, 38, 17, SANS, '#8b93a1', 'left', 800); for (let i = 0; i < 15; i++) rule(16, 54 + i * 16, (W - 32) * (i % 5 === 4 ? .55 : 1), 4, '#dde1e7'); }
        else if (kind === 13 || kind === 14 || kind === 17) { for (let i = 0; i < 8; i++) rule(0, 46 + i * 42, W, 1.5, '#a9c7ea'); rule(W - 26, 0, 1.5, H, '#f0a0ac'); }
        else if (kind === 15) { text('NOTES', 18, 38, 20, SANS, '#d7263d', 'left', 800); for (let i = 0; i < 6; i++) rule(18, 78 + i * 40, W - 36, 2, '#d9dde4'); }
      } else draw({
        hand(words, size) { c.fillStyle = 'rgb(0 0 0 / .05)'; c.fillRect(0, 0, W, 46); words.forEach((word, i) => text(word, W / 2, H / 2 + (i - (words.length - 1) / 2) * size * 1.25 + 16, size, HAND, '#22252e', 'center', 700)); },
        receipt(shop, rows, total) { text(shop, W / 2, 34, 19, MONO, '#222', 'center', 700); rows.forEach(([a, b], i) => { text(a, 12, 78 + i * 27, 15, MONO); text(b, W - 12, 78 + i * 27, 15, MONO, '#1d2430', 'right'); }); const y2 = 88 + rows.length * 27; rule(12, y2, W - 24, 2, '#333'); text('TOTAL', 12, y2 + 30, 19, MONO, '#111', 'left', 700); text(total, W - 12, y2 + 30, 19, MONO, '#111', 'right', 700); for (let i = 0; i < 26; i++) rule(14 + i * 5.6, H - 38, i % 3 ? 2 : 4, 24, '#222'); },
        sheet(broken) { rule(0, 0, W, 26, '#1e7a46'); text(broken ? 'customers_FINAL_v7.xlsx' : 'stock (use this one).xlsx', 10, 19, 15, SANS, '#fff', 'left', 600); for (let i = 0; i < 7; i++) { rule(0, 50 + i * 24, W, 1.5); } for (let i = 1; i < 4; i++) rule(i * 80, 26, 1.5, H); const t = broken ? [['MARIA', '9135550', '#REF!'], ['maria l', '#REF!', 'KS'], ['Sam', '816 555', '#REF!'], ['SAM O', '', '#N/A']] : [['pads', '14?', '$ 40'], ['filters', '#VALUE!', '$ 9'], ['rotors', '5', '#REF!'], ['bulbs', '??', '$ 6']]; t.forEach((line, i) => line.forEach((word, j) => { const bad = word[0] === '#'; if (bad) rule(j * 80 + 1.5, 51.5 + i * 24, 78, 22, '#ffd9dc'); text(word, j * 80 + 7, 68 + i * 24, 15, SANS, bad ? '#c01f33' : '#1d2430', 'left', bad ? 700 : 500); })); },
        form(title, stamp, ink) { text(title, 16, 40, 25, SANS, '#1d2430', 'left', 800); for (let i = 0; i < 7; i++) { rule(16, 70 + i * 28, W * (.42 + .1 * (i % 3)), 7, '#d9dde4'); rule(W - 60, 70 + i * 28, 44, 7, '#d9dde4'); } c.save(); c.translate(W / 2, H * .62); c.rotate(-.32); c.strokeStyle = ink; c.lineWidth = 5; c.strokeRect(-88, -30, 176, 56); text(stamp, 0, 12, 34, SANS, ink, 'center', 900); c.restore(); },
        bubble(top, under, dark) { text(top, 20, H / 2 - 2, 27, SANS, dark ? '#fff' : '#d7263d', 'left', 700); text(under, 20, H / 2 + 32, 20, SANS, dark ? '#dbe8ff' : '#5c6472'); },
        lines(words) { for (let i = 0; i < 8; i++) rule(0, 46 + i * 42, W, 1.5, '#a9c7ea'); rule(26, 0, 1.5, H, '#f0a0ac'); words.forEach((word, i) => text(word, 36, 39 + i * 42, 27, HAND, '#24314f', 'left', 700)); },
        card(title, words) { text(title, 14, 34, 25, HAND, '#b3261e', 'left', 700); rule(0, 46, W, 2, '#e58b84'); for (let i = 0; i < 4; i++) rule(0, 76 + i * 30, W, 1.2, '#c3d4e6'); words.forEach((word, i) => text(word, 14, 70 + i * 30, 21, HAND, '#24314f', 'left', 700)); c.fillStyle = 'rgb(196 140 60 / .28)'; c.beginPath(); c.arc(W - 34, H - 30, 17, 0, 7); c.fill(); },
        contact() { c.fillStyle = '#0f766e'; c.beginPath(); c.arc(38, 42, 20, 0, 7); c.fill(); text('Jon SMITH', 70, 40, 24, SANS, '#1d2430', 'left', 700); text('913.555.0I42', 70, 66, 18, SANS, '#5c6472'); text('or is it Smyth?', 22, 108, 23, HAND, '#b3261e', 'left', 700); },
        formula() { rule(0, 0, W, 26, '#1e7a46'); text('budget copy copy.xlsx', 10, 19, 15, SANS, '#fff', 'left', 600); text('=SUM(B2:B9', 12, 68, 25, MONO, '#1d2430', 'left', 700); rule(8, 84, W - 16, 30, '#ffd9dc'); text('#NAME?', 14, 106, 21, SANS, '#c01f33', 'left', 800); text('ask Priya how', 14, 144, 20, HAND, '#24314f', 'left', 700); },
        napkin() { c.strokeStyle = '#2b3a67'; c.lineWidth = 3.5; c.strokeRect(34, 30, W - 68, 84); c.beginPath(); c.moveTo(34, 50); c.lineTo(W - 34, 50); c.moveTo(50, 72); c.lineTo(W / 2, 72); c.moveTo(50, 90); c.lineTo(W / 2 - 14, 90); c.stroke(); c.strokeRect(W / 2 + 14, 62, 40, 36); text('an app that', W / 2, 146, 23, HAND, '#2b3a67', 'center', 700); text('does THIS??', W / 2, 172, 23, HAND, '#2b3a67', 'center', 700); },
        calendar() { rule(0, 0, W, 52, '#d7263d'); text('DECEMBER', W / 2, 36, 27, SANS, '#fff', 'center', 800); for (let i = 0; i < 28; i++) text(String(i + 1), 26 + i % 7 * 44, 92 + Math.floor(i / 7) * 56, 20, SANS, '#39414f', 'center', 600); c.strokeStyle = '#d7263d'; c.lineWidth = 4; for (const [a, b] of [[114, 141], [202, 197], [246, 85]]) { c.beginPath(); c.arc(a, b, 21, 0, 7); c.stroke(); } }
      });
      c.restore();
    });
    return sheet;
  }

  const upload = (texture, source) => {
    gl.bindTexture(gl.TEXTURE_2D, texture); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (anisotropy) gl.texParameterf(gl.TEXTURE_2D, anisotropy.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  };
  const blank = color => { const texture = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, texture); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(color)); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); return texture; };

  // ---- The last page carries the visitor's own name
  let shape = '', drawn = '';
  const c = document.createElement('canvas').getContext('2d');
  // The visitor's own colour: the room picked in the hero, read live, so the last page, the contact section and the footer agree.
  const roomHex = () => (getComputedStyle(document.body).getPropertyValue('--room').trim().match(/^#[0-9a-f]{6}$/i) || ['#dcd9ff'])[0];
  const toWash = hex => { const n = parseInt(hex.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255].map(part => part / 255).concat(1); };
  function drawYours() {
    if (!ready) return;
    const tall = shape === 'tall', name = document.querySelector('#contact-business')?.value.trim() || '', room = roomHex();
    if (drawn === shape + name + room) return;
    drawn = shape + name + room; [c.canvas.width, c.canvas.height] = tall ? [780, 1080] : [2400, 1500];
    const [W, H] = [c.canvas.width, c.canvas.height], u = Math.min(W, H) / 100;
    // The papers settle into one flat sheet of the room's own colour, with room left for what is still on paper.
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = room; c.fillRect(0, 0, W, H);
    c.strokeStyle = 'rgb(21 23 29 / .26)'; c.lineWidth = 1.4 * u; c.setLineDash([4 * u, 3 * u]);
    c.beginPath(); c.roundRect(6 * u, 6 * u, W - 12 * u, H - 12 * u, 5 * u); c.stroke(); c.setLineDash([]);
    c.fillStyle = 'rgb(21 23 29 / .82)'; c.textAlign = 'center';
    c.beginPath(); c.arc(W / 2, H / 2 - 12 * u, 9 * u, 0, 7); c.fillStyle = 'rgb(21 23 29 / .1)'; c.fill();
    c.fillStyle = 'rgb(21 23 29 / .82)'; c.fillRect(W / 2 - 4.5 * u, H / 2 - 12.6 * u, 9 * u, 1.2 * u); c.fillRect(W / 2 - .6 * u, H / 2 - 16.5 * u, 1.2 * u, 9 * u);
    c.font = `800 ${7 * u}px ${SANS}`; c.letterSpacing = `${-.3 * u}px`; c.fillText('Your app', W / 2, H / 2 + 7 * u, W - 20 * u);
    c.font = `600 ${3.6 * u}px ${SANS}`; c.letterSpacing = '0px'; c.fillStyle = 'rgb(21 23 29 / .62)'; c.fillText(name ? `for ${name}` : 'whatever is still on paper', W / 2, H / 2 + 14 * u, W - 20 * u);
    upload(pages[PAGES - 1], c.canvas);
  }
  /** Pictures are fetched and decoded off the main thread where the browser can, so only the upload itself is left for it. */
  const picture = async src => {
    if (window.createImageBitmap) try { return await createImageBitmap(await (await fetch(src)).blob()); } catch { /* Fall back to an image element. */ }
    const image = new Image(); image.src = src; await image.decode(); return image;
  };
  async function load() {
    const wanted = shape;
    later(() => { drawYours(); dirty = true; }, true);
    await Promise.all(steps.slice(1, -1).map(async (step, index) => {
      try {
        const image = await picture(`assets/flip/${step.dataset.page}-${wanted}.webp?v=20261218s3`);
        later(() => { if (wanted === shape && !lost) { upload(pages[index], image); dirty = true; } image.close?.(); }, true);
      } catch { /* The dark tile stays, and the words and link still work. */ }
    }));
  }

  // ---- The pieces
  let count = 0, across = 0, down = 0, dirty = true;
  const FOLDS = 6;
  /** Everything the graphics chip holds. Phones can drop it in the background, and then it is made again. */
  // In three parts, so getting ready ahead of time never holds up a frame for long: the programs, the papers drawn, the papers uploaded.
  let built = 0, sheet = null;
  const SETUP = [() => {
    anisotropy = gl.getExtension('EXT_texture_filter_anisotropic');
    program = gl.createProgram();
    gl.attachShader(program, build(gl.VERTEX_SHADER, VERTEX)); gl.attachShader(program, build(gl.FRAGMENT_SHADER, FRAGMENT)); gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    at = Object.fromEntries(['view', 'grid', 'mouse', 'push', 'frame', 'time', 'gather', 'turn', 'wind', 'small', 'ripple', 'sheen', 'papers', 'from', 'to', 'shade', 'fog', 'crop'].map(name => [name, gl.getUniformLocation(program, name)]));
    gl.uniform2fv(gl.getUniformLocation(program, 'sizes'), SCRAPS.flatMap(([w, h]) => [w, h])); at.job = gl.getUniformLocation(program, 'job');
    washer = gl.createProgram(); gl.attachShader(washer, build(gl.VERTEX_SHADER, WASH[0])); gl.attachShader(washer, build(gl.FRAGMENT_SHADER, WASH[1])); gl.linkProgram(washer);
    on = Object.fromEntries(['under', 'over', 'disc'].map(name => [name, gl.getUniformLocation(washer, name)]));
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    pages = steps.slice(1).map(() => blank([30, 34, 42, 255]));
    corners = gl.createBuffer(); pieces = gl.createBuffer();
    const mesh = []; for (let i = 0; i < FOLDS; i++) { const a = i / FOLDS, b = (i + 1) / FOLDS; mesh.push(a, 0, b, 0, a, 1, a, 1, b, 0, b, 1); } gl.bindBuffer(gl.ARRAY_BUFFER, corners); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  }, () => { sheet = drawPapers(); }, () => { papers = gl.createTexture(); upload(papers, sheet); sheet = null; }];
  /** Everything at once, when it is needed right now or the graphics chip gave it back. */
  function setup() { built = 0; finish(); }
  function finish() { while (built < SETUP.length) SETUP[built++](); }
  function scatter() {
    [across, down] = shape === 'tall' ? (LEAN ? [11, 15] : [13, 18]) : (LEAN ? [22, 13] : [26, 16]); count = across * down;
    let seed = 11; const any = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const data = [];
    for (let i = 0; i < count; i++) { data.push(i % across, Math.floor(i / across), any(), any(), any(), any(), any(), any(), any(), any(), Math.floor(any() * 24)); }
    gl.bindBuffer(gl.ARRAY_BUFFER, pieces); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    [[1, 2, 0], [2, 4, 2], [3, 4, 6], [4, 1, 10]].forEach(([slot, size, start]) => { gl.enableVertexAttribArray(slot); gl.vertexAttribPointer(slot, size, gl.FLOAT, false, 44, start * 4); gl.vertexAttribDivisor(slot, 1); });
  }

  // ---- Scroll, pointer, frames
  // At most one app every three seconds or so, however fast the page moves, so a first-time visitor can see each paper become its app.
  const FASTEST = .34, TAIL = .2;
  // Each app holds still for most of its page (a plateau, everything at full strength), then folds into the next in the rest.
  // The opening is short and alive from the first pixel: the papers start to gather as soon as the story is on screen.
  const INTRO = .25, LENGTH = INTRO + PAGES - 1 + TAIL, HOLD = .55, FOLD = 1 - HOLD;
  const story = part => { const x = part * LENGTH; return x < INTRO ? x / INTRO : x - INTRO + 1; };
  const share = at => (at < 1 ? at * INTRO : at - 1 + INTRO) / LENGTH;
  // What each app replaced, said in a caption while the paper turns into it.
  const titles = steps.map(step => step.querySelector('h3, h2')?.textContent.trim() || '');
  const was = steps.map(step => step.querySelector('.flip-was s')?.textContent.trim() || '');
  const captionNode = section.querySelector('.flip-caption');
  let captioned = -1, passing = false;
  const caption = index => {
    if (index === captioned || !captionNode) return;
    captioned = index;
    const from = was[index], name = document.createElement('b'); name.textContent = titles[index];
    const lead = document.createElement('span'); lead.textContent = from ? `${/[_.]/.test(from) ? from : from[0].toUpperCase() + from.slice(1)} →` : '';
    captionNode.replaceChildren(...(from ? [lead, document.createElement('br')] : []), name);
  };
  // Back from an app, or reloaded part way down, the story is already where the visitor left it instead of starting over.
  let back = /back_forward|reload/.test(performance.getEntriesByType?.('navigation')[0]?.type || '') ? performance.now() : -1e4;
  addEventListener('pageshow', event => { if (event.persisted) { back = performance.now(); now = -1; } });
  // Each page's color is written once, in the stylesheet.
  const washes = steps.map(step => { section.dataset.step = step.dataset.page; return toWash((getComputedStyle(section).getPropertyValue('--bg').trim().match(/^#[0-9a-f]{6}$/i) || ['#15171d'])[0]); });
  const wash = index => index === PAGES ? toWash(roomHex()) : washes[index];
  section.dataset.step = 'mess';
  let leap = null, ready = false, hurry = 0, view = [0, 0], box = [0, 0, 0, 0], near = false, loaded = false, running = 0, now = -1, pace = 0, arriving = -1, fromAbove = true, below = null, shown = -1, clock = 0, before = 0, last = -1, idle = 0, calm = 0, life = 0, source = [0, 0], lost = false, progress = 0, sharp;
  const pointer = { x: 9999, y: 9999, px: 9999, py: 9999, vx: 0, vy: 0, on: 0, want: 0 };
  // On a phone the words sit at the top and the controls at the bottom; the frame takes what is left between them, and
  // below 240px wide (a small phone with large text) it steps aside for a still picture in the words.
  const TALL = 390 / 540;
  let crop = 1;
  function fitFrame() {
    crop = 1;
    if (gone) return;
    if (!phone()) { section.classList.remove('is-cramped'); ['--fx', '--fy', '--fw'].forEach(name => section.style.removeProperty(name)); return; }
    const H = section.querySelector('.flip-stage').clientHeight, W = innerWidth;
    let text = 0;
    steps.slice(1).forEach(step => { for (const part of step.querySelectorAll('.flip-line, .flip-open')) if (getComputedStyle(part).position === 'static') text = Math.max(text, step.offsetTop + part.offsetTop + part.offsetHeight); });
    // The frame always ends clear of the Next pill: nothing is ever laid over the app's picture.
    const pill = section.querySelector('.next-pill'), floor = pill && !pill.hidden ? pill.offsetTop - 12 + 14 : H - 150;
    // The frame may be a little wider than the tall screenshot; the picture is then cut from its top, never stretched.
    const room = floor - 14 - (text + 14), width = Math.min(W - 40, room * .86);
    section.classList.toggle('is-cramped', width < 240);
    // Text so large the words alone reach the controls (a small phone at 200%): the plain list reads better than any stage.
    if (text + (width < 240 ? 12 + H * .22 : 0) > floor - 14 - 8 && pill && !pill.hidden) { requestAnimationFrame(plain); return; }
    const w = Math.max(240, width), h = Math.min(room, w / TALL);
    crop = Math.min(1, TALL / (w / h));
    section.style.setProperty('--fw', `${w.toFixed(1)}px`); section.style.setProperty('--fh', `${h.toFixed(1)}px`);
    section.style.setProperty('--fy', `${(width < 240 ? H + 40 : text + 14 + Math.max(0, (room - h) / 2)).toFixed(1)}px`);
  }
  function measure() {
    fitFrame();
    const outer = canvas.getBoundingClientRect(), inner = frame.getBoundingClientRect(), ratio = Math.min(devicePixelRatio || 1, 2);
    if (view[0] && view[0] !== outer.width && progress > 0 && progress < 1) { const rect = section.getBoundingClientRect(); scrollTo({ top: scrollY + rect.top + progress * (rect.height - innerHeight), behavior: 'instant' }); }
    sharp?.removeEventListener('change', measure); sharp = matchMedia(`(resolution: ${devicePixelRatio || 1}dppx)`); sharp.addEventListener('change', measure);
    view = [outer.width, outer.height]; canvas.width = Math.round(outer.width * ratio); canvas.height = Math.round(outer.height * ratio);
    box = [inner.left - outer.left + inner.width / 2 - outer.width / 2, outer.height / 2 - (inner.top - outer.top + inner.height / 2), inner.width, inner.height];
    if (peek) Object.assign(peek.style, { left: `${inner.left - outer.left}px`, width: `${inner.width}px`, height: `${inner.height}px` });
    const fits = inner.width < inner.height ? 'tall' : 'wide';
    if (fits !== shape) { shape = fits; if (ready) { scatter(); if (loaded) load(); } }
    dirty = true;
  }
  const track = () => { const rect = section.getBoundingClientRect(); return story(clamp(-rect.top / (rect.height - innerHeight))); };
  // Stop scrolling part way through a turn and it finishes by itself, whichever way is nearer.
  const rest = where => { const page = Math.floor(where), part = where - page; if (page >= PAGES) return where; if (page < 1) return where > .6 ? 1 : where; return part <= HOLD ? where : part > HOLD + FOLD / 2 ? page + 1 : page + HOLD; };
  function announce(step) {
    if (step === shown) return;
    shown = step;
    if (step === arriving) { arriving = -1; steps[step].querySelector('a')?.focus({ preventScroll: true }); }
    steps.forEach((node, index) => { node.classList.toggle('is-on', index === step); node.classList.toggle('is-past', index < step); });
    section.dataset.step = steps[step].dataset.page;
    // The top bar over the story takes the room's own colour, so it never sits as a dark bar on a light app.
    const bar = document.querySelector('.topbar'), look = getComputedStyle(section);
    bar?.style.setProperty('--bar-bg', look.getPropertyValue('--bg').trim()); bar?.style.setProperty('--bar-fg', look.getPropertyValue('--fg').trim());
    frame.style.visibility = step ? '' : 'hidden';
    frame.href = steps[step].querySelector('a')?.href || '#contact'; frame.target = steps[step].querySelector('a')?.target || ''; frame.rel = 'noopener';
  }
  function draw(stamp) {
    running = near ? requestAnimationFrame(draw) : 0;
    const passed = Math.min(100, stamp - before || 16); before = stamp;
    const scrolled = track(); idle = Math.abs(scrolled - last) > .0004 ? 0 : idle + passed; last = scrolled; progress = share(scrolled); raw = scrolled;
    const goal = idle > 140 ? rest(scrolled) : scrolled;
    // However fast the page moves, the story plays at a pace that can be watched: it follows the scroll closely,
    // but at an easy pace a first-time visitor can follow, speeding up and slowing down smoothly. The stage stays pinned
    // while it catches up. Arriving from above, it always starts at the beginning; coming back to it, it is already there.
    if (now < 0) {
      const returning = performance.now() - back < 2500;
      now = fromAbove && !returning ? Math.min(goal, .1) : goal; pace = 0;
      if (returning) { section.classList.add('is-back'); requestAnimationFrame(() => requestAnimationFrame(() => section.classList.remove('is-back'))); }
    }
    // A jump from the Apps menu, a link or the keyboard starts just before the chosen app, so only its own arrival plays.
    if (leap !== null) { now = Math.min(leap, goal); pace = 0; leap = null; hurry = stamp + 2600; }
    // Someone moving through with the keyboard gets there quickly, so the focused link is never hidden for long.
    // As the end of the pinned stretch comes near, the story speeds up enough to always reach the last app before the section leaves.
    const room = clamp((section.getBoundingClientRect().bottom - innerHeight) / innerHeight, 0, 1.5);
    const fastest = (stamp < hurry ? FASTEST * 2 : FASTEST) * (1 + (1.5 - room) * 4);
    // Going back up a long way, the story does not replay every app in reverse: it is simply there.
    if (goal < now - 1) { now = goal; pace = 0; }
    const want = Math.max(-fastest * (goal < now ? 3 : 1), Math.min(fastest, (goal - now) / (idle > 140 ? .4 : .22)));
    pace += (want - pace) * (1 - Math.exp(-passed / 160));
    const step = pace * passed / 1000;
    if (Math.abs(goal - now) < .0004 || Math.sign(goal - now) !== Math.sign(goal - now - step)) { now = goal; pace = 0; } else now += step;
    pointer.on += (pointer.want - pointer.on) * (1 - Math.exp(-passed / 200)); const mx = pointer.px, my = pointer.py;
    const follow = 1 - Math.exp(-passed / 90); pointer.px += (pointer.x - pointer.px) * follow; pointer.py += (pointer.y - pointer.py) * follow; pointer.vx = clamp(pointer.px - mx, -60, 60); pointer.vy = clamp(pointer.py - my, -60, 60);
    const gather = clamp(now / .9), page = clamp(Math.floor(now), 1, PAGES), turn = page < PAGES ? clamp((now - page - HOLD) / FOLD) : 0;
    caption(now < 1 ? 1 : turn > 0 ? page + 1 : page);
    intro(now, scrolled);
    // An app only passing by on the way to another cannot be clicked by mistake.
    if (passing !== Math.abs(goal - now) > .5) { passing = !passing; frame.style.pointerEvents = passing ? 'none' : ''; }
    section.classList.toggle('is-gathering', now > .05);
    section.classList.toggle('is-landed', now > .86);
    announce(now < .88 ? 0 : clamp(Math.round(now - FOLD / 2 - .05 + .0001), 1, PAGES));
    // While the papers gather into the first app, and while one app turns into the next, the caption says what is happening.
    section.classList.toggle('is-turning', (turn > .04 && turn < .92) || (now > .5 && now < .86));
    section.classList.toggle('is-leaving', progress > .998);
    const chapter = shown - 1;
    controls?.update({ index: chapter, progress: chapter < 0 ? clamp(scrolled) : clamp(scrolled - shown), resting: chapter >= 0 && gather === 1 && turn === 0 && Math.abs(goal - now) < .001 && now - Math.floor(now) <= HOLD, shown: true, skippable: shown >= 2 && shown < PAGES });
    const moving = gather < 1 || turn > 0 || goal !== now || pace !== 0 || Math.abs(pointer.want - pointer.on) > .01 || (pointer.on > .01 && Math.abs(pointer.x - pointer.px) + Math.abs(pointer.y - pointer.py) > .2);
    if (gather < 1 || turn > 0) clock += passed / 1000;
    // Eight seconds of quiet life: a ripple, a pause, a passing light, a pause.
    const resting = gather === 1 && turn === 0 && goal === now; calm += ((resting ? 1 : 0) - calm) * (1 - Math.exp(-passed / 180));
    // The quiet life plays twice after the story comes to rest, then the scene holds still until something moves.
    if (resting) life += passed / 8000; else if (calm < .02) life = .8;
    if (life > 2.8) life = 2.8;
    const beat = life % 1; if (beat < .02 && resting) source = [box[0] + (Math.sin(Math.floor(life) * 2.4) * .42) * box[2], box[1] + (Math.cos(Math.floor(life) * 3.1) * .4) * box[3]];
    const alive = calm > .02 && (beat < .36 || (beat > .5 && beat < .8));
    if (!moving && !alive && !dirty) return;
    dirty = false;
    gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); 
    const swept = page > 1 || turn > 0 ? clamp((turn - .2) / .56) : clamp((gather - .42) / .5), from = page > 1 || turn > 0 ? page : 0, ratio = canvas.width / view[0];
    gl.useProgram(washer); gl.disable(gl.DEPTH_TEST);
    gl.uniform4fv(on.under, wash(from)); gl.uniform4fv(on.over, wash(Math.min(from + 1, PAGES)));
    const middle = [view[0] / 2 + box[0], view[1] / 2 + box[1]], far = Math.hypot(Math.max(middle[0], view[0] - middle[0]), Math.max(middle[1], view[1] - middle[1])) + 4;
    gl.uniform3f(on.disc, middle[0] * ratio, middle[1] * ratio, (swept * swept * (3 - 2 * swept) * far - 2) * ratio); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.useProgram(program); gl.enable(gl.DEPTH_TEST); gl.uniform1fv(at.job, JOBS[Math.min(page, PAGES - 1) - 1]);
    [papers, pages[page - 1], pages[Math.min(page, PAGES - 1)]].forEach((texture, slot) => { gl.activeTexture(gl.TEXTURE0 + slot); gl.bindTexture(gl.TEXTURE_2D, texture); });
    gl.uniform1i(at.papers, 0); gl.uniform1i(at.from, 1); gl.uniform1i(at.to, 2);
    gl.uniform2fv(at.view, view); gl.uniform2f(at.grid, across, down); gl.uniform4fv(at.frame, box);
    gl.uniform2f(at.mouse, pointer.px - view[0] / 2, view[1] / 2 - pointer.py); gl.uniform2f(at.push, pointer.vx, -pointer.vy);
    gl.uniform3f(at.ripple, source[0], source[1], beat < .35 ? 1 - calm * (1 - beat / .35) : 1); gl.uniform1f(at.sheen, beat > .5 && beat < .8 ? -.6 + (beat - .5) / .3 * 2.6 : -9);
    gl.uniform1f(at.time, clock + 40 + clamp(scrolled, 0, 1.2) * 7); gl.uniform1f(at.gather, gather); gl.uniform1f(at.turn, turn); gl.uniform1f(at.wind, pointer.on); gl.uniform1f(at.small, view[0] < 700 ? 1 : 0);
    gl.uniform3fv(at.fog, wash(from).slice(0, 3)); gl.uniform1f(at.crop, crop);
    // Shadows first, soft and under everything, then the sheets themselves.
    gl.disable(gl.DEPTH_TEST); gl.uniform1f(at.shade, 1); gl.drawArraysInstanced(gl.TRIANGLES, 0, FOLDS * 6, count);
    gl.enable(gl.DEPTH_TEST); gl.uniform1f(at.shade, 0); gl.drawArraysInstanced(gl.TRIANGLES, 0, FOLDS * 6, count);
    gl.activeTexture(gl.TEXTURE0);
  }
  section.addEventListener('pointermove', event => { if (event.pointerType === 'touch') return; const rect = canvas.getBoundingClientRect(); pointer.x = event.clientX - rect.left; pointer.y = event.clientY - rect.top; if (pointer.px > 9000) { pointer.px = pointer.x; pointer.py = pointer.y; } pointer.want = 1; });
  section.addEventListener('pointerleave', () => { pointer.want = 0; });
  document.querySelector('#contact-business')?.addEventListener('change', () => { drawYours(); dirty = true; });
  // A new room picked in the hero recolours the last page, its sheet and its wash.
  new MutationObserver(() => { drawYours(); dirty = true; }).observe(document.body, { attributeFilter: ['data-look'] });
  /** The graphics are built only as the section comes near, so the page above never waits for them. */
  function init() {
    if (ready) return true;
    try { finish(); } catch (error) { console.warn('Paperwork:', error.message); plain(); return false; }
    ready = true; scatter(); dirty = true;
    return true;
  }
  // The heavy work waits for a quiet moment: never in the middle of a flick, and one piece at a time.
  // Close to the section it goes ahead anyway, still one piece a frame, so it is ready on arrival.
  let scrolledAt = -1e4, approaching = false, preparing = false, gone = false;
  addEventListener('scroll', () => { scrolledAt = performance.now(); }, { passive: true });
  // Until the scene pins, its top edge fades in, so it never meets the section above at a hard line.
  const seamStage = section.querySelector('.flip-stage');
  let seamQueued = 0;
  const seam = () => { seamQueued = 0; seamStage.style.setProperty('--seam', `${Math.max(0, Math.round(seamStage.getBoundingClientRect().top))}px`); };
  const queueSeam = () => { seamQueued ||= requestAnimationFrame(seam); };
  addEventListener('scroll', queueSeam, { passive: true }); addEventListener('resize', queueSeam); seam();
  const calmNow = () => performance.now() - scrolledAt > 300;
  const whenIdle = callback => (window.requestIdleCallback ? requestIdleCallback(callback, { timeout: 1200 }) : setTimeout(callback, 80));
  // One job at a time, in order, each in a frame or a quiet moment of its own. Uploads the visitor is waiting to see go first chance.
  const jobs = []; let pumping = false;
  function later(job, soonest = false) { if (gone) return; jobs.push([job, soonest]); if (!pumping) { pumping = true; next(); } }
  function next() {
    if (gone || !jobs.length) { pumping = false; return; }
    const urgent = () => approaching || (jobs[0][1] && near);
    const run = () => { if (gone) return; jobs.shift()[0](); next(); };
    if (urgent()) requestAnimationFrame(run);
    else if (!calmNow()) setTimeout(next, 320 - (performance.now() - scrolledAt));
    else whenIdle(() => (urgent() || calmNow() ? run() : next()));
  }
  function prepare() {
    if (ready || gone) { preparing = false; return; }
    if (built < SETUP.length) {
      try { SETUP[built++](); } catch (error) { console.warn('Paperwork:', error.message); preparing = false; plain(); return; }
      later(prepare); return;
    }
    preparing = false;
    if (init() && !loaded) { loaded = true; load(); }
  }
  const begin = () => { if (!preparing && !ready && !gone) { preparing = true; later(prepare); } };
  // A fast jump can report the way out and the way in together: the last report is the one that counts.
  const latest = entries => entries[entries.length - 1];
  const ahead = new IntersectionObserver(entries => { approaching = latest(entries).isIntersecting; if (approaching) begin(); }, { rootMargin: '120% 0px' });
  if (document.readyState === 'complete') begin(); else addEventListener('load', begin, { once: true });
  // The client sites' last beat (paper falling on ink) is the cue to get the paper ready, a quiet piece at a time.
  addEventListener('tds:outro', begin);
  const watch = new IntersectionObserver(entries => {
    const entry = latest(entries);
    // Where the section was the last time it was out of sight says which way the visitor came in, however far one flick went.
    if (!entry.isIntersecting) below = entry.boundingClientRect.top > 0;
    else if (!running) fromAbove = below ?? entry.boundingClientRect.top > -innerHeight * .5;
    near = entry.isIntersecting && !lost;
    if (!near) return;
    if (!init()) { near = false; return; }
    if (!loaded) { loaded = true; load(); }
    drawYours(); dirty = true;
    if (!running) { now = -1; running = requestAnimationFrame(draw); }
  }, { rootMargin: '-12px 0px' });
  const sizer = new ResizeObserver(measure);
  // Where app number index (0 = the first) is at rest, as a scroll position.
  const plateauTop = index => { const rect = section.getBoundingClientRect(); return scrollY + rect.top + share(index + 1.04) * (rect.height - innerHeight); };
  const goTo = (index, behavior) => scrollTo({ top: plateauTop(index), behavior });
  // The Apps menu in the top bar: the story plays from the papers to the app that was picked.
  const pick = name => { const index = steps.findIndex(step => step.dataset.page === name); return name === 'all' ? -1 : index - 1; };
  const travel = name => { const index = pick(name); if (index < -1) return false; fromAbove = true; arriving = index + 1; if (index < 0) { const rect = section.getBoundingClientRect(); scrollTo({ top: scrollY + rect.top, behavior: 'instant' }); } else { leap = index ? index + HOLD + .12 : .45; goTo(index, 'instant'); } return true; };
  document.querySelectorAll('a[data-app]').forEach(link => link.addEventListener('click', event => { if (live() && travel(link.dataset.app)) event.preventDefault(); }));
  // Moving through the links with a keyboard brings each app to the front.
  steps.forEach((step, index) => index && step.addEventListener('focusin', () => { if (index !== shown) { leap = index - .02; goTo(index - 1, 'instant'); } }));
  const live = () => section.classList.contains('is-live');
  const stop = () => { near = false; cancelAnimationFrame(running); running = 0; };
  /** Back to the plain list, on the same app. */
  const plain = () => {
    if (gone) return;
    stop(); gone = true; controls?.destroy(); controls = null; peek?.remove(); peek = null; section.removeAttribute('style'); section.classList.remove('is-cramped'); [ahead, watch, sizer].forEach(observer => observer.disconnect()); sharp?.removeEventListener('change', measure);
    const beside = progress > 0 && progress < 1; section.classList.remove('is-live'); frame.hidden = true;
    if (beside) steps[Math.max(shown, 0)].scrollIntoView({ block: 'start', behavior: 'instant' });
  };
  // iOS takes the canvas away when the page is in the background or memory runs short, and hands it back later.
  // Wait for it while the page is hidden; only if it stays gone on screen does the plain list take over.
  let giveUp = 0;
  const wait = () => { clearTimeout(giveUp); if (lost && !document.hidden) giveUp = setTimeout(() => { if (lost && !document.hidden) plain(); }, 6000); };
  canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); lost = true; stop(); wait(); });
  document.addEventListener('visibilitychange', wait);
  canvas.addEventListener('webglcontextrestored', () => {
    if (!section.classList.contains('is-live')) return;
    clearTimeout(giveUp); lost = false; drawn = '';
    try { setup(); } catch { plain(); return; }
    scatter(); if (loaded) load();
    watch.disconnect(); watch.observe(section);
  });
  still.addEventListener('change', event => { if (event.matches) plain(); });
  // ---- The opening: the headline shrinks into the caption's place as the scroll begins, the line waits above the rail,
  // and the first app's frame peeks up from the bottom edge until the papers gather into it.
  let raw = 0, introKey = '', peek = null, peeking = null;
  peek = document.createElement('div'); peek.className = 'flip-peek'; peek.setAttribute('aria-hidden', 'true'); peek.innerHTML = '<img alt="" decoding="async">';
  section.querySelector('.flip-stage').insertBefore(peek, section.querySelector('.flip-steps'));
  const peekImage = index => { const step = steps[index + 1]; if (!step || step.dataset.page === 'yours') return ''; return `assets/flip/${step.dataset.page}-${shape || 'wide'}.webp?v=20261218s3`; };
  function intro(now) {
    const shrink = clamp(now / .45), out = clamp((.5 - now) / .1), show = clamp((.5 - now) / .25);
    const key = shrink.toFixed(3) + out.toFixed(3) + show.toFixed(3);
    if (key === introKey) return; introKey = key;
    const eased = shrink * shrink * (3 - 2 * shrink);
    section.style.setProperty('--intro', eased.toFixed(4)); section.style.setProperty('--intro-out', out.toFixed(3));
    if (peek && !peeking) { const src = peekImage(0); if (show > 0 && src && !peek.firstChild.src.includes(src.split('?')[0])) peek.firstChild.src = src; peek.style.transform = `translate3d(0,${(-(show * .18) * parseFloat(peek.style.height || 0)).toFixed(1)}px,0)`; peek.style.opacity = show ? 1 : 0; section.classList.toggle('is-peeking', show > .45); }
  }
  // Stopped on an app for a moment: the next app's frame rises a little from the bottom edge and settles back. Never the page.
  function lean(index) {
    if (phone()) { const link = section.querySelectorAll('.flip-rail a')[index + 1]; if (!link || still.matches) return; link.classList.remove('is-hinting'); void link.offsetWidth; link.classList.add('is-hinting'); setTimeout(() => link.classList.remove('is-hinting'), 2200); return; }
    const src = peekImage(index + 1);
    if (!peek || !src || still.matches) return;
    peek.firstChild.src = src; peek.style.opacity = 1; section.classList.add('is-peeking');
    const h = parseFloat(peek.style.height || 0);
    peeking?.cancel();
    peeking = peek.animate([{ transform: 'translate3d(0,0,0)' }, { transform: `translate3d(0,${(-.14 * h).toFixed(1)}px,0)`, offset: .45 }, { transform: `translate3d(0,${(-.1 * h).toFixed(1)}px,0)`, offset: .7 }, { transform: 'translate3d(0,0,0)' }], { duration: 1900, easing: 'cubic-bezier(.3,0,.2,1)' });
    peeking.onfinish = peeking.oncancel = () => { peeking = null; peek.style.opacity = 0; section.classList.remove('is-peeking'); };
  }
  // ---- Where you are and what comes next, shared with the client sites.
  const names = titles.slice(1, PAGES);
  let controls = window.TDSStage?.stage({
    section, rail: section.querySelector('.chapter-rail'), pill: section.querySelector('.next-pill'), skip: section.querySelector('.stage-skip'),
    label: i => i < 0 ? { long: `Next: ${names[0]}`, aria: `Next app: ${names[0]}` } : i < PAGES - 2 ? { long: `Next: ${names[i + 1]}`, aria: `Next app: ${names[i + 1]}` } : i === PAGES - 2 ? { long: 'Next: your app', aria: 'Next: your app' } : { long: 'Write to Dale', aria: 'Write to Dale', last: true },
    says: i => i < 0 ? `0 of ${PAGES - 1} apps` : i < PAGES - 1 ? `App ${i + 1} of ${PAGES - 1} · ${names[i]}` : '',
    go: (i, smooth) => { if (smooth) { hurry = performance.now() + 2600; window.TDSStage.glide(plateauTop(i)); } else { leap = i ? i + HOLD + .12 : .45; goTo(i, 'instant'); } },
    finish: () => { const select = document.querySelector('#contact-interest'); if (select && !select.value) { select.value = 'software'; ['input', 'change'].forEach(type => select.dispatchEvent(new Event(type, { bubbles: true }))); } window.TDSStage.toLetter(); },
    hint: lean
  }) || null;
  // Back to the letter from the last app's own link: the interest is set (script.js) and the name field waits.
  steps.at(-1).querySelector('.flip-open')?.addEventListener('click', event => { if (!live() || !window.TDSStage) return; event.preventDefault(); const select = document.querySelector('#contact-interest'); ['input', 'change'].forEach(type => select?.dispatchEvent(new Event(type, { bubbles: true }))); window.TDSStage.toLetter(); });
  new ResizeObserver(() => measure()).observe(steps[1]);
  measure(); announce(0);
  const asked = location.hash.match(/^#app-([\w-]+)$/)?.[1];
  // The sections above finish their layout at load; aiming before that lands a page or two short.
  if (asked) { history.replaceState(null, '', location.pathname + location.search); const go = () => requestAnimationFrame(() => travel(asked)); if (document.readyState === 'complete') go(); else addEventListener('load', go, { once: true }); }
  addEventListener('hashchange', () => { const name = location.hash.match(/^#app-([\w-]+)$/)?.[1]; if (name && !gone && travel(name)) history.replaceState(null, '', location.pathname + location.search); });
  sizer.observe(canvas); ahead.observe(section); watch.observe(section);
})();
