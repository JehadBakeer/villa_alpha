/* The guided tour (2026-12-11, owner): a Saudi guide's voice (guide\ar\*.mp3, the owner's own recordings) leads the visitor
   through the intro and the ground floor: the opening drop, a choice when the orbit starts (guided tour or explore alone),
   the flight into the ground floor, its plan, then Street, Main entrance, Majlis, Dining, Family living,
   Kitchen and Rear garden, then the first floor (the order the owner gave 2026-12-30). While it plays the
   visitor cannot steer the site; they can only pause, skip back or on, or end it. Exploring alone, each of those stops and
   the ground floor plan has a Play guide button for that part; at its end a Continue button plays the rest.
   Driven through app.js (window.SiteGuideHooks) and walkthrough.js (Walkthrough.look, face, travel). */
(() => {
  const VOICE = 'guide/ar/'; /* the owner's second set of recordings (12-11 owner: "switch to the new voice"); the first set is in guide/ar-older/ */
  /* Settings (owner 12-18: a settings button with the speed the guide talks): kept for the next visit. */
  const pref = (key, fallback) => { try { const v = localStorage.getItem(key); return v == null ? fallback : v; } catch (error) { return fallback; } };
  const keepPref = (key, value) => { try { localStorage.setItem(key, String(value)); } catch (error) { /* private window */ } };
  let speed = Math.min(1.5, Math.max(0.75, Number(pref('wareef-speed', '1')) || 1));
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const frame = window.SiteFrame || (() => new Promise((done) => requestAnimationFrame(done)));
  const H = () => window.SiteGuideHooks;
  const W = () => window.Walkthrough;
  const ar = () => document.documentElement.lang === 'ar' || document.documentElement.dir === 'rtl';

  /* Each part: its recording, the stop it plays at (or the plan), how it gets there from the part before, and its steps.
     A step plays the recording from `from` to `to` (seconds; null = the end); `looks` turn the view at those times into
     the step. No pictures and no words about them (2026-12-30, owner: "Remove images"). The courtyard
     is no stop any more (2026-12-30, owner).
     The "other angles" lines at the end of the recordings, and their pictures, are left out (owner 2026-12-22): a part
     ends where its last `to` is, and the rest of the recording is not played.
     The times are the pauses between the lines in the owner's recordings. */
  /* The new script (2026-12-31, owner: "a new script from the start of the site until the first floor, with new camera movement
     and pauses", then "also add a part for the landing"), in the voice they picked: one recording to a line, guide/ar/alpha-<part>-<line>-v2.mp3
     (-v2, 2026-12-31, owner: "the pauses are too long and she speaks too slow": 1.22 times as fast at the same pitch, its inner gaps cut short).
     A line's step: `turn` [yaw, pitch, seconds] sets off at once, and the voice comes `lead` seconds after it, so the view lands on
     a thing as it is named; `rest` = the quiet after it (from the end of the voice or of the turn, whichever is later); `len` = the
     recording's length, for the progress line until it is loaded. The words, and why each view: project files guide-script-2026-12-31. */
  const line = (id, len, more = {}) => ({ file: `alpha-${id}-v2.mp3`, from: 0, to: null, len, ...more });
  /* The landing: over the film from the air down to the street. */
  const LANDING = [line('00-1', 1.7, { lead: 0.5, rest: 0.25 }), line('00-2', 3.4)];
  /* The turning house: `house` { near, elev, seconds } is where the camera goes meanwhile (app.js houseView). */
  const HOUSE = [
    line('01-1', 2.6, { house: { near: 1, elev: 23, seconds: 2 }, rest: 0.4 }),
    line('01-2', 6.1, { house: { near: 1.12, elev: 26, seconds: 6 }, rest: 0.4, cues: [
      { t: 0.3, fact: 'plot' },
      { t: 3.1, fact: 'built' },
    ] }),
    line('01-3', 3.7, { rest: 0.4, cues: [
      { t: 0.4, fact: 'beds' },
      { t: 2, fact: 'baths' },
    ] }),
    line('01-4', 4.0, { rest: 0.3, house: { near: 1.12, elev: 56, seconds: 4, at: 1.4 }, cues: [
      { t: 0, clearFacts: true, floors: [0] },
      { t: 0.5, floors: [1] },
      { t: 0.95, floors: [2] },
      { t: 2.7, fact: 'courtyard', floors: [] },
    ] }),
  ];
  const ALL_PARTS = [
    { id: 'plan', plan: 0, steps: [
      line('02-1', 2.8, { lead: 0.1, rest: 0.4, facts: [[0.1, 'ground']] }),
      line('02-2', 3.1, { rest: 0.4, lights: [[0.9, ['Majlis']], [1.4, ['Majlis', 'Dining']]] }),
      line('02-3', 4.7, { rest: 0.4, lights: [[0.4, ['Courtyard']], [1.6, ['Family Living']], [2.6, ['Family Living', 'Kitchen']], [3.4, ['Family Living', 'Kitchen', 'Rear Garden']]] }),
      line('02-4', 3.0, { lights: [[0.2, ['Service Room']], [1.4, ['Service Room', 'Guard Room']], [99, []]], facts: [[99, null]] }),
    ] },
    { id: 'street', stop: 'outside', arrive: [176, 5], steps: [
      line('03-1', 2.0, { turn: [176, 10, 1.8], lead: 0.2, rest: 0.4 }),
      line('03-2', 2.3, { turn: [112, 2, 2.1], lead: 0.4, rest: 0.4 }),
      line('03-3', 2.2, { turn: [166.8, -6, 1.9], lead: 0.3 }),
    ] },
    { id: 'frontcourt', stop: 'frontcourt', from: 'outside', steps: [
      line('04-1', 3.2, { turn: [-75, -4, 3.2], lead: 0.9, rest: 0.2 }),
      line('04-2', 1.7, { turn: [173, 0, 3.3], lead: 1.4 }),
    ] },
    { id: 'majlis', stop: 'majlis', from: 'frontcourt', steps: [
      line('05-1', 3.1, { lead: 0.1, rest: 0.4 }),
      line('05-2', 3.0, { turn: [-58, -4, 1.4], lead: 0.2, rest: 0.2 }),
      line('05-3', 3.4, { turn: [152, -6, 4.3], lead: 1.2 }),
    ] },
    { id: 'dining', stop: 'dining', from: 'majlis', steps: [
      line('06-1', 4.0, { lead: 0.1, rest: 0.4 }),
      line('06-2', 3.8, { turn: [-155, -2, 1.9], lead: 0.3 }),
    ] },
    { id: 'living', stop: 'living', from: 'dining', steps: [
      line('07-1', 1.2, { lead: 0.1, rest: 0.2 }),
      /* one unbroken turn past the TV and the bookcase to the courtyard; the voice sets off with it */
      line('07-2', 4.5, { turn: [-20, -2, 4.8], lead: 0.2, rest: 0.3 }),
      line('07-3', 2.1, { turn: [125, -3, 4.2], lead: 1.9 }),
    ] },
    { id: 'kitchen', stop: 'kitchen', from: 'living', steps: [
      line('08-1', 3.3, { lead: 0.1, rest: 0.4 }),
      line('08-2', 2.3, { turn: [118, -6, 1.3], lead: 0.2, rest: 0.4 }),
      line('08-3', 3.2, { turn: [-166, -3, 2.3], lead: 0.5 }),
    ] },
    /* The side path is not in the tour (2026-12-30, owner's order); it is still a stop, from the garden and the plan. */
    { id: 'garden', stop: 'garden', from: 'kitchen', steps: [
      line('09-1', 4.1, { lead: 0.1, rest: 0.2 }),
      line('09-2', 3.0, { turn: [25, 6, 4.4], lead: 1.7 }),
    ] },
    /* ---- First floor and roof (owner 12-11: "continue the walkthrough along the whole home ... dont show me do everything
       now"). Path: rear garden -> first floor plan -> bedrooms 02, 03, 04, family lounge (the upper hall's stop taken out 2026-12-30, owner),
       primary suite -> roof plan -> roof majlis, service, side and front terraces. Times cut from the owner's recordings
       15_ ... 26_ (12-11 evening); a missing file runs silent on ESTIMATED timing (FakeVoice). ---- */
    /* walkLine: "now we go up to the first floor", said as the view leaves the garden */
    { id: 'plan1', file: '15_first_floor_plan.mp3', plan: 1, from: 'garden', walkLine: 'alpha-10-1-v2.mp3', steps: [
      { from: 0, to: 2.78, facts: [[0.2, 'first']] },
      { from: 3.13, to: 4.14, lights: [[0, ['Primary Suite', 'Bedroom 02', 'Bedroom 03', 'Bedroom 04']]] },
      { from: 4.43, to: 6.27, lights: [[0, ['Primary Suite']]] },
      { from: 6.68, to: 8.12, lights: [[0, ['Family Lounge']]] },
      { from: 8.68, to: null, lights: [[0, []]], facts: [[0, null]] },
    ] },
    { id: 'bed02', file: '17_bedroom_02.mp3', stop: 'bed02', arrive: [-45, -7.46], steps: [
      { from: 0, to: 2.62, looks: [[0.9, -61.6, -15, 1.2]] },
      { from: 2.95, to: 4.04 },
    ] },
    { id: 'bed03', file: '18_bedroom_03.mp3', stop: 'bed03', from: 'bed02', via: ['family', 'bed03'], steps: [
      { from: 0, to: 2.39, looks: [[1.2, 79.4, -15, 1.1], [2.1, 180, 0, 1.5]] },
      { from: 2.51, to: 3.68 },
    ] },
    { id: 'bed04', file: '19_bedroom_04.mp3', stop: 'bed04', from: 'bed03', via: ['family', 'bed04'], steps: [
      { from: 0, to: 3.12, looks: [[0.3, 113.2, -18, 1.3]] },
    ] },
    { id: 'family', file: '20_family_lounge.mp3', stop: 'family', from: 'bed04', steps: [
      { from: 0, to: 2.39, looks: [[0.9, 42.5, -22, 1.2], [2.1, 78, -4, 1.2]] },
      { from: 2.6, to: 3.69 },
    ] },
    { id: 'primary', file: '21_primary_suite.mp3', stop: 'primary', from: 'family', steps: [
      { from: 0, to: 2.77, looks: [[0.4, -36.5, -10, 1.3], [2.7, -110.8, -16, 1.3]] },
      { from: 3.25, to: 4.29 },
      { from: 4.56, to: 7.32 },
    ] },
    { id: 'plan2', file: '22_roof_plan.mp3', plan: 2, steps: [
      { from: 0, to: 2.75, facts: [[0.4, 'roof']] },
      { from: 3.18, to: 4.06, lights: [[0, ['Roof Majlis']]] },
      { from: 4.29, to: 5.7, lights: [[0, ['Roof Majlis', 'Front Terrace', 'Side Terrace', 'Service Terrace']]] },
      { from: 6.04, to: 6.9, lights: [[0, ['Laundry']]] },
      { from: 7.52, to: null, lights: [[0, ['Roof Majlis']]], facts: [[0, null]] },
    ] },
    { id: 'roofmajlis', file: '23_roof_majlis.mp3', stop: 'roofmajlis', arrive: [48.01, -6.08], steps: [
      { from: 0, to: 2.12, looks: [[0.6, 77.1, -14, 1.3], [1.9, 19.7, -3, 1.4]] },
      { from: 2.48, to: 4.58 },
    ] },
    { id: 'serviceterrace', file: '24_service_terrace.mp3', stop: 'serviceterrace', from: 'roofmajlis', steps: [
      { from: 0, to: 1.96 },
    ] },
    { id: 'sideterrace', file: '25_side_terrace.mp3', stop: 'sideterrace', from: 'serviceterrace', via: ['roofmajlis', 'sideterrace'], steps: [
      { from: 0, to: 1.26, looks: [[1.0, -172.4, -14, 1.2]] },
      { from: 1.54, to: 2.67 },
    ] },
    { id: 'roofterrace', file: '26_front_terrace.mp3', stop: 'roofterrace', from: 'sideterrace', via: ['roofmajlis', 'roofterrace'], steps: [
      { from: 0, to: 3.12, looks: [[1.0, -79.1, -12, 1.3], [2.8, -28.3, -10, 1.3]] },
      { from: 3.37, to: 4.71 },
      { from: 6.98, to: null, afterLooks: true, looks: [[0, -40.6, -6.5, 1.6]] },
    ] },
  ];
  /* The demo (2026-12-30): the tour stops before the first floor that is not open (SiteDemo, content.js). */
  const demoStop = ALL_PARTS.findIndex((p) => p.plan !== undefined && window.SiteDemo && !SiteDemo.open(p.plan));
  const PARTS = demoStop < 0 ? ALL_PARTS : ALL_PARTS.slice(0, demoStop);
  const partAt = (stop) => PARTS.findIndex((p) => p.stop === (stop === 'sidepath' ? 'garden' : stop));

  /* ---------- The voice ---------- */
  const voices = new Map();
  /* Lines not recorded yet: a silent stand-in that keeps time for the estimated length, so the tour still runs. */
  const ESTIMATED = {"15_first_floor_plan.mp3": 10.35, "16_upper_hall.mp3": 6.19, "17_bedroom_02.mp3": 5.35, "18_bedroom_03.mp3": 5.77, "19_bedroom_04.mp3": 4.11, "20_family_lounge.mp3": 4.93, "21_primary_suite.mp3": 8.69, "22_roof_plan.mp3": 8.25, "23_roof_majlis.mp3": 6.19, "24_service_terrace.mp3": 4.11, "25_side_terrace.mp3": 3.69, "26_front_terrace.mp3": 9.53};
  const missing = new Set();
  class FakeVoice {
    constructor(seconds) { this.length = seconds; this.at = 0; this.started = 0; this.paused = true; }
    get currentTime() { return this.paused ? this.at : Math.min(this.length, this.at + (performance.now() - this.started) / 1000); }
    set currentTime(t) { this.at = t; this.started = performance.now(); }
    get ended() { return this.currentTime >= this.length; }
    play() { if (this.paused) { this.started = performance.now(); this.paused = false; } return Promise.resolve(); }
    pause() { if (!this.paused) { this.at = this.currentTime; this.paused = true; } }
  }
  Object.keys(ESTIMATED).filter((file) => PARTS.some((p) => p.file === file)).forEach((file) => {
    /* GET of the first byte only: the site's server answers HEAD with 404. */
    fetch(VOICE + file, { headers: { Range: 'bytes=0-0' }, cache: 'no-cache' }).then((r) => { if (!r.ok) missing.add(file); r.body && r.body.cancel && r.body.cancel(); }).catch(() => missing.add(file));
  });
  const voiceOf = (file) => {
    if (missing.has(file)) {
      if (!(voices.get(file) instanceof FakeVoice)) voices.set(file, new FakeVoice(ESTIMATED[file]));
      return voices.get(file);
    }
    if (!voices.has(file)) {
      const a = new Audio(); /* its source is the whole downloaded copy, set by fetchWhole/ready below */
      a.preload = 'auto';
      onlyHim(a);
      voices.set(file, a);
    }
    return voices.get(file);
  };
  /* The welcome and the orbit's question load first; the rest only once they are in (2026-12-15, owner on a slow phone:
     the question arrived late, after the choice was already on screen). */
  /* Every recording is downloaded WHOLE, one after another, before it is played (2026-12-18, owner: "a lot of the time
     the voice is broken, make sure it always loads then it moves on"): a line streamed while it played stuttered or
     stalled on a slow connection. say() waits for its file; the guide holds there and goes on once the line is in. */
  const whole = new Map();
  const fetchWhole = (file) => {
    if (!whole.has(file)) {
      whole.set(file, (async () => {
        for (let tryNo = 0; tryNo < 4; tryNo += 1) {
          try {
            const r = await fetch(VOICE + file);
            if (r.ok) {
              const url = URL.createObjectURL(await r.blob());
              const a = voices.get(file);
              if (a && !(a instanceof FakeVoice) && a.paused) a.src = url;
              return url;
            }
          } catch (error) { /* try again */ }
          await new Promise((done) => setTimeout(done, 1500 * (tryNo + 1)));
        }
        return null;
      })());
    }
    return whole.get(file);
  };
  const linesOf = (part) => [part.walkLine, part.file, ...part.steps.map((s) => s.file)].filter(Boolean);
  let preloading = false;
  const preloadVoices = () => {
    if (preloading) return;
    preloading = true;
    const order = [...LANDING.map((s) => s.file), ...HOUSE.map((s) => s.file), ...PARTS.flatMap(linesOf)];
    /* The first two lines at once; the rest once the site is up (owner 12-18: "the voice started but the animation froze"). */
    /* (PERFORMANCE PHASE 01: and only once Start is pressed, so the other lines never compete with what the start
       screen waits for) */
    const until = async (yes) => { while (!yes()) await new Promise((done) => setTimeout(done, 400)); };
    /* From the third line on: after Start. From the fifth on: after the turning house too (2026-12-23), a minute after
       Start at most; a line needed before that is fetched when it is said (ready). */
    const houseIn = () => window.SiteOrbitLive || window.SiteHouseProgress === null || window.SiteHouseProgress >= 0.95;
    (async () => {
      let n = 0;
      let latest = 0;
      for (const file of [...new Set(order)]) {
        n += 1;
        if (n > 2) await until(() => window.SiteReady && window.SiteStarted);
        if (n > LANDING.length + HOUSE.length + 1) { latest = latest || performance.now() + 60000; await until(() => houseIn() || performance.now() > latest); }
        voiceOf(file);
        await fetchWhole(file);
      }
    })();
  };
  /* Waits until a line's file is fully downloaded (a minute at most) and its player points at that copy. */
  const ready = async (file) => {
    if (missing.has(file)) return;
    /* At most a moment's wait: a line whose download is not in yet plays streamed, so the guide never holds a move for it. */
    const url = await Promise.race([fetchWhole(file), new Promise((done) => setTimeout(() => done(null), 800))]);
    const a = voiceOf(file);
    if (!(a instanceof FakeVoice) && a.src !== (url || VOICE + file)) a.src = url || VOICE + file;
  };
  /* Phones (2026-12-14, owner: "the voice repeats itself"): a phone ignores a jump to a time in a recording that has not
     loaded yet, so it started again from its beginning and the guide said his earlier lines again. say() below waits for
     a recording to load before jumping into it, and checks the jump took. (Starting every recording silently on the first
     tap, to unlock them, played them all out loud on the owner's phone and was taken out the same day.) */
  const loaded = (a) => (a instanceof FakeVoice || a.readyState >= 1 ? Promise.resolve() : new Promise((done) => {
    a.addEventListener('loadedmetadata', done, { once: true });
    a.addEventListener('error', done, { once: true });
    if (a.preload !== 'auto') a.preload = 'auto';
    try { a.load(); } catch (error) { done(); }
    setTimeout(done, 6000);
  }));
  /* Phones and tablets (2026-12-15, owner: "at the end of the landing he doesn't say the options; when I go into the
     entrance he says the options"): an iPhone lets a recording start only from a tap, so the orbit's line waited for the
     next tap. There one player says every line: it is started (silent) on the visitor's first tap, which lets it play
     later lines without a tap; it never plays two at once. */
  const TOUCH_VOICE = !!(window.SiteTouch && SiteTouch.touch);
  const player = TOUCH_VOICE ? Object.assign(new Audio(), { preload: 'auto' }) : null;
  /* Nothing of the voice plays before Start, and nothing but what the guide is saying (2026-12-24, owner: "the voice
     randomly started when im in the landing page"). The first tap anywhere on the loading page used to start a recording
     (muted) and leave it in the player, where a headset's or the phone's own play button could set it off. Now the player
     is started by the press on Start, with a moment of silence. */
  const silence = () => {
    const n = 800; /* 0.1 s, 8 bit, 8 kHz */
    const wav = new Uint8Array(44 + n).fill(128);
    const v = new DataView(wav.buffer);
    [...'RIFF    WAVEfmt '].forEach((ch, i) => { wav[i] = ch.charCodeAt(0); });
    [...'data'].forEach((ch, i) => { wav[36 + i] = ch.charCodeAt(0); });
    v.setUint32(4, 36 + n, true);
    v.setUint32(16, 16, true);
    v.setUint16(20, 1, true);
    v.setUint16(22, 1, true);
    v.setUint32(24, 8000, true);
    v.setUint32(28, 8000, true);
    v.setUint16(32, 1, true);
    v.setUint16(34, 8, true);
    v.setUint32(40, n, true);
    return URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }));
  };
  const onlyHim = (a) => a.addEventListener('play', () => { if (speaking !== a && a.dataset.file !== 'silence') a.pause(); });
  if (player) {
    onlyHim(player);
    /* sent by ui.js within the press itself */
    window.addEventListener('site-start', () => {
      if (player.dataset.file) return;
      player.dataset.file = 'silence';
      player.src = silence();
      player.play().catch(() => {});
    }, { once: true });
  }
  /* The page put away (another tab, the phone locked): he waits, as the music does, and say() goes on when it is back. */
  document.addEventListener('visibilitychange', () => { if (document.hidden && speaking) speaking.pause(); });
  const voiceFor = (file) => {
    const a = voiceOf(file);
    if (!player || a instanceof FakeVoice) return a;
    if (player.dataset.file !== file) {
      player.pause();
      player.dataset.file = file;
      player.muted = voiceMuted;
      player.src = a.src;
    }
    return player;
  };
  /* The recording's own clock: on a phone, the one player while it holds this file. */
  const clockOf = (file) => (player && player.dataset.file === file ? player : voiceOf(file));
  let speaking = null;
  /* Describing the turning house (the welcome), and whether he has said it to its end there: the house's bar shows both. */
  let describing = false;
  let described = false;
  const duck = (on) => { if (window.Sound && Sound.duck) Sound.duck(on); };
  const hush = () => { describing = false; described = false; if (speaking) { speaking.pause(); speaking = null; } duck(false); const h = H(); if (h && h.lightRooms) h.lightRooms([]); if (h && h.lightFloors) h.lightFloors([]); if (typeof clearFacts === 'function') clearFacts(); };

  /* ---------- One run of the guide at a time; skipping or ending starts a new run, and the old one stops at its next wait. ---------- */
  let run = 0;
  let paused = false;
  const STOP = Symbol('stop');
  const alive = (token) => { if (token !== run) throw STOP; };
  const sleep = async (token, ms) => {
    let left = ms;
    let last = performance.now();
    while (left > 0) {
      alive(token);
      await frame();
      const now = performance.now();
      if (!paused) left -= now - last;
      last = now;
    }
    alive(token);
  };
  const untilFree = async (token) => {
    for (;;) {
      alive(token);
      const h = H();
      const w = W();
      if (!paused && h && !h.busy && !(w && w.busy)) return;
      await frame();
    }
  };
  /* Plays a recording from one time to another (null = to its end), pausing with the guide. */
  const say = async (token, file, from = 0, to = null, cut = null) => {
    /* On a plan or in a room the guide stands still until his line is in: the loading ring says so (not over a moving
       picture). It goes at once if the guide is stopped meanwhile. */
    const h0 = H();
    const w0 = W();
    const still = () => h0 && !h0.busy && !(w0 && w0.busy) && h0.mode !== 'building';
    const waited = still() ? SiteWait() : () => {};
    const orStopped = async (step) => {
      let here = false;
      step.then(() => { here = true; }, () => { here = true; });
      while (!here) { alive(token); await frame(); }
      alive(token);
    };
    let a = null;
    try {
      await orStopped(ready(file));
      a = voiceFor(file);
      speaking = a;
      await orStopped(loaded(a));
    } finally { waited(); }
    a.muted = voiceMuted;
    a.currentTime = from;
    a.playbackRate = speed;
    a.defaultPlaybackRate = speed;
    duck(true);
    /* Soft entrance (owner 12-12: "starts too sudden, it startles me", then "starts late, make it start at the very
       beginning"): he starts at once, fading up over 0.5 s at the start of a recording (0.3 s for later lines). */
    /* the new recordings begin on the word itself: a long fade would swallow it */
    const fade = file.startsWith('alpha-') ? 0.12 : from === 0 ? 0.5 : 0.3;
    if ('volume' in a) a.volume = 0;
    try {
      let heard = 0;
      let last = performance.now();
      for (;;) {
        alive(token);
        if (cut && cut()) break;
        const now = performance.now();
        if (paused || document.hidden) { if (!a.paused) a.pause(); last = now; await frame(); continue; }
        if (a.paused && !a.ended) {
          await (still() ? SiteWait.on(a.play()) : a.play()).catch(() => {});
          last = performance.now();
          /* The jump did not take (a phone that dropped it): made again now the recording plays. */
          if (heard === 0 && Math.abs(a.currentTime - from) > 0.4) a.currentTime = from;
        }
        /* never less than nothing: after a slow start `last` is later than `now`, and the volume worked out from it stopped
           the whole guide (2026-12-22, a slow connection) */
        heard += Math.max(0, now - last) / 1000;
        last = now;
        if ('volume' in a) { const k = Math.min(1, heard / fade); a.volume = k * k * (3 - 2 * k); }
        if (a.ended || (to != null && a.currentTime >= to)) break;
        await frame();
      }
    } finally {
      if (speaking === a) { a.pause(); speaking = null; duck(false); }
    }
  };
  /* Waits until the recording reaches time t (seconds in the file), or its line has ended. */
  const untilAudio = async (token, file, t, line) => {
    while (!line.done && clockOf(file).currentTime < t) { alive(token); await frame(); }
    alive(token);
  };
  /* A step may play a line from another part's recording. */
  const lineFile = (part, step) => step.file || part.file;
  /* A step plays its line; its turns are timed to the words and run one after another without holding the voice up (a
     turn may start before its own line, so the view arrives as he names what it shows). */
  const playStep = async (token, part, step, ctx) => {
    if (locked && window.dragHint && window.dragHint.hold) window.dragHint.hold(true);
    const line = { done: false };
    const file = lineFile(part, step);
    /* the times below are read off the recording's clock: one heard before would still stand at its end */
    try { clockOf(file).currentTime = step.from; } catch (error) { /* not loaded yet: it is at its start */ }
    const jobs = [(async () => { if (step.lead) await sleep(token, step.lead * 1000); await say(token, file, step.from, step.to); })().finally(() => { line.done = true; })];
    if (step.turn) {
      ctx.looks = ctx.looks.then(async () => {
        if (viewTaken || token !== run) return;
        looking += 1;
        try { await W().look(...step.turn); } finally { looking -= 1; }
      });
      jobs.push(ctx.looks);
    }
    (step.looks || []).forEach(([at, yaw, pitch, seconds]) => {
      ctx.looks = ctx.looks.then(async () => {
        await untilAudio(token, lineFile(part, step), step.from + at, line);
        if (viewTaken) return;
        looking += 1;
        try { await W().look(yaw, pitch, seconds); } finally { looking -= 1; }
      });
    });
    (step.lights || []).forEach(([at, names]) => {
      jobs.push((async () => { await untilAudio(token, lineFile(part, step), step.from + at, line); H().lightRooms(names); })());
    });
    (step.facts || []).forEach(([at, fact]) => {
      jobs.push((async () => { await untilAudio(token, lineFile(part, step), step.from + at, line); if (fact) showFact(fact, part.plan != null); else clearFacts(); })());
    });
    try { await Promise.all(jobs); } catch (error) { await Promise.allSettled(jobs); throw error; }
  };
  const BREATH_MS = 800;
  /* The step the guide is on in its part (the interface keeps it, to carry on from the same sentence later). */
  let stepNow = 0;
  const playPart = async (token, part, fromStep = 0) => {
    const ctx = { looks: Promise.resolve() };
    try {
      for (const [i, step] of part.steps.entries()) {
        if (i < fromStep) continue;
        stepNow = i;
        if (step.afterLooks) await ctx.looks;
        /* A breath between sentences, on the plans and in every room (owner 12-12: "the voice seems too rushed on the
           floor plans", then "do it for the rooms also"): each step jumps straight to its line's start, which cut the
           pauses in the recording. */
        if (i > fromStep) { const before = part.steps[i - 1]; await sleep(token, before.rest != null ? before.rest * 1000 : BREATH_MS); }
        await playStep(token, part, step, ctx);
      }
    } finally {
      await ctx.looks.catch(() => {});
    }
    alive(token);
  };

  /* ---------- Getting to a part ---------- */
  /* Jumped to (a skip, or the first part played): straight to the part's place, its arrival view. */
  const placeAt = async (token, part, keepView = false) => {
    const h = H();
    await untilFree(token);
    if (part.plan !== undefined) {
      if (h.mode === 'floor' && h.planLevel === part.plan) return;
      if (h.mode === 'show') {
        /* From the last room of a floor, out to that floor's plan first, then up to the next floor's (owner 12-18:
           "when the guide finishes the kitchen for example he zooms out to the floor plan"). */
        const w = W();
        const here = w && w.room && h.levelOfStop ? h.levelOfStop(w.room) : null;
        if (here != null && here !== part.plan && h.switchFloor) {
          const ui = window.SiteUIHooks;
          if (ui && ui.guideZoomFrom) ui.guideZoomFrom(w.room);
          await h.planFromStop(here);
          await untilFree(token);
          if (ui && ui.guideZoomOut) await ui.guideZoomOut(); else await sleep(token, 1000);
          alive(token);
          await h.switchFloor(part.plan);
        } else await h.planFromStop(part.plan);
      }
      else if (h.mode === 'floor') { await h.goToOrbit(); await untilFree(token); await h.enterFloor(part.plan); }
      else await h.enterFloor(part.plan);
      await untilFree(token);
      return;
    }
    if (!(h.mode === 'show' && W().room === part.stop)) {
      if (h.mode === 'floor' && UI().beforeEnterFromPlan) await UI().beforeEnterFromPlan(part.stop);
      alive(token);
      /* opened on its arrival view, with no turn to wait for: he speaks as soon as the visitor is in (2026-12-30, owner) */
      const at = keepView ? null : arriveView(part);
      await h.enterTour(part.stop, at ? { yaw: at[0], pitch: at[1] } : null);
      await untilFree(token);
      return;
    }
    await untilFree(token);
    if (keepView) return;
    const view = arriveView(part);
    if (view) await W().look(view[0], view[1], 0.9);
  };
  /* A part's arrival view: the end of the film that brings the guide in (as the walk arrives), the street its own view. */
  const arriveView = (part) => {
    if (part.arrive) return part.arrive;
    const data = guideTour;
    if (!data) return null;
    const lastFrom = part.via ? part.via[part.via.length - 2] : part.from;
    const link = data.links.find((l) => l.from === lastFrom && l.to === part.stop);
    return link ? [link.end.yaw, link.end.pitch] : null;
  };
  let guideTour = null;
  /* the walkthrough's own copy (PERFORMANCE PHASE 01: tour.json was fetched twice) */
  (window.Walkthrough && Walkthrough.ready ? Walkthrough.ready : fetch('tour.json', { cache: 'no-cache' }).then((r) => r.json()))
    .then((t) => { guideTour = t || window.TOUR_DATA || null; }).catch(() => { guideTour = window.TOUR_DATA || null; });

  /* Played on from the part before: the flight or the films that lead there, as a visitor would go. */
  const walkTo = async (token, part, prev) => {
    const h = H();
    await untilFree(token);
    /* Up to the next floor (2026-12-31): the words for it are said over the way there. */
    if (part.plan !== undefined && part.walkLine) {
      const up = say(token, part.walkLine, 0, null, () => hurried);
      up.catch(() => {});
      await placeAt(token, part);
      await up;
      return;
    }
    if (prev && prev.plan !== undefined && part.stop) {
      /* From the plan to the door (owner's PDF, board 4): the interface draws the camera in on the plan first. */
      if (UI().beforeEnterFromPlan) await UI().beforeEnterFromPlan(part.stop);
      alive(token);
      await h.enterTour(part.stop);
      await untilFree(token);
      if (part.arrive) W().face(part.arrive[0], part.arrive[1]);
      return;
    }
    if (h.mode === 'show' && W().room === part.from) {
      const keys = part.via || [part.stop];
      /* His words for the way start with the move, not while it loads (2026-12-24, owner: "pause the voice to start with
         the video"). */
      let line = null;
      const begin = () => { if (part.walkLine && !line) { line = say(token, part.walkLine, 0, null, () => hurried); line.catch(() => {}); } };
      if (part.walkLine) fetchWhole(part.walkLine);
      const went = await W().travel(keys, begin);
      if (line) await line;
      alive(token);
      if (went) return;
    }
    await placeAt(token, part);
  };

  /* ---------- Running the guide ---------- */
  /* The new interface (2026-12-17, owner's UI boards PDF): the guide is the player. ui.js draws its controls and asks
     for what happens through window.SiteGuide; the guide tells it what is going on with 'guide' events. */
  const emit = (type, detail = {}) => window.dispatchEvent(new CustomEvent('guide', { detail: { type, ...detail } }));
  const UI = () => window.SiteUIHooks || {};
  /* On the way to a part (the move film, the plan's zoom, the floor's film), and whether Next asked to be there at once. */
  let onWay = false;
  let hurried = false;
  let again = false;
  let current = -1;
  let looking = 0;
  let resuming = null;
  let pausedView = null;
  /* A part said to its end: the guide stays there until Next (2026-12-30, owner: "when he finishes, don't move on until I
     press Next"). The run is kept, so the bar and its line stay; the view is the visitor's. */
  let holding = false;
  /* The visitor turned the view while he speaks: he talks on, and leaves the view to them for the rest of this part
     (2026-12-30, owner: "if I move while the guide is talking, he doesn't go quiet"; before, a drag paused him). */
  let viewTaken = false;
  /* fromStep: carry on from that sentence of the first part; keepView: the visitor's own view is kept on arrival (a return
     to where they left the tour, owner's PDF boards 7 and 12). */
  const runFrom = async (index, { continuing = false, fromStep = 0, keepView = false } = {}) => {
    run += 1;
    const token = run;
    hush();
    paused = false;
    resuming = null;
    if (W()) W().paused = false;
    holding = false;
    hurry(false);
    lock(true);
    sync();
    try {
      const part = PARTS[index];
      current = index;
      emit('part', { index, part });
      sync();
      onWay = true;
      /* the next part's recordings asked for now: in the long list they could still be waiting behind the house when he
         got there (2026-12-24) */
      if (PARTS[index + 1]) linesOf(PARTS[index + 1]).forEach((file) => { voiceOf(file); fetchWhole(file); });
      try {
        if (continuing) await walkTo(token, part, PARTS[index - 1]);
        else await placeAt(token, part, keepView);
      } finally { if (token === run) { onWay = false; hurry(false); } }
      emit('arrived', { index, part });
      viewTaken = false;
      await playPart(token, part, Math.max(0, Math.min(part.steps.length - 1, fromStep | 0)));
      emit('part-done', { index, part });
      hush();
      holding = true;
      paused = false;
      if (W()) W().paused = false;
      sync();
    } catch (error) {
      if (error !== STOP) { console.warn(error); finish(token); }
    }
  };
  /* Since 2026-12-30 the buttons wait for the view to settle (ui.js, stepLocked); this is left for a move that never arrives.
     Next during a move (2026-12-22, owner: "if it's pressed during an animation skip to the next spot"): whatever is still
     moving on the way to this part ends at once, and the guide begins there. */
  const hurry = (on) => {
    hurried = on;
    if (UI().hurry) UI().hurry(on);
  };
  const finishWay = async () => {
    /* pressed again while it is landing: kept, and the next part starts as soon as it has (owner 12-22: "make the skip
       always move to the next stop") */
    if (hurried) { again = true; return; }
    const token = run;
    again = false;
    hurry(true);
    if (paused) { paused = false; resuming = null; pausedView = null; if (W()) W().paused = false; sync(); }
    /* one after another: a trip out to the plan and up a floor is several films */
    let last = null;
    while (token === run && onWay) {
      const w = W();
      const h = H();
      if (w && w.busy && w.finishMove) w.finishMove();
      else if (h && h.finishMove && performance.now() - (last || 0) > 250 && h.finishMove()) last = performance.now();
      await frame();
    }
    if (again && token === run) { again = false; window.SiteGuide.step(1); }
  };
  const finish = (token) => {
    if (token !== run) return;
    run += 1;
    hush();
    current = -1;
    paused = false;
    holding = false;
    if (W()) W().paused = false;
    lock(false);
    sync();
    const h = H();
    if (h) h.closeStill();
  };

  /* No layer over the site any more: the visitor may drag at any time (that pauses the guide, ui.js). */
  let locked = false;
  const lock = (on) => {
    locked = on;
    document.documentElement.classList.toggle('guide-on', on);
  };
  const sync = () => emit('state', { index: current, paused, running: current >= 0 });

  /* ---------- Figures he names: handed to the interface's caption ---------- */
  /* A fact is the name of a figure in content.js (SiteFigures), so what he names on screen is the same everywhere. */
  const showFact = (name) => {
    const figure = window.SiteFigures && SiteFigures[name];
    if (!figure) return;
    const [value, label] = [figure.value, figure.label].map((pair) => pair[ar() ? 0 : 1]);
    emit('fact', { value, label, text: [label, value].filter(Boolean).join(' ') });
  };
  const clearFacts = () => emit('fact', { value: '', label: '', text: '' });
  const lightFloors = (levels) => { const h = H(); if (h && h.lightFloors) h.lightFloors(levels); };
  /* Runs a recording's cues, each at its time in the file: { fact }, { clearFacts }, { floors: [levels] }. */
  const runCues = async (token, file, cues) => {
    for (const cue of cues) {
      while (clockOf(file).currentTime < cue.t && !clockOf(file).ended) { alive(token); await frame(); }
      alive(token);
      /* A floor lit only once the house is on screen still (2026-12-19, owner: "fix the timing on the highlights in the
         landing"): a glow is not drawn over a moving film, so one lit during the rise was never seen. */
      if (cue.floors && cue.floors.length) {
        const h = H();
        const until = performance.now() + 2500;
        while (h && h.busy && performance.now() < until) { alive(token); await frame(); }
        alive(token);
      }
      if (cue.fact) showFact(cue.fact);
      if (cue.clearFacts) clearFacts();
      if (cue.floors) lightFloors(cue.floors);
    }
  };
  /* Lines said on their own, one after another, pausing with the guide: the landing's over the opening film, and the house's over the
     live 3D house as it turns, from the street's button (2026-12-30, owner), where each figure appears as it is said and the floors
     light one after another. */
  const sayAlone = async (lines, ofHouse = false) => {
    run += 1;
    const token = run;
    hush();
    paused = false;
    if (W()) W().paused = false;
    holding = false;
    describing = ofHouse;
    described = false;
    sync();
    try {
      for (const step of lines) {
        const { file, cues, house } = step;
        try { clockOf(file).currentTime = 0; } catch (error) { /* not loaded yet: it is at its start */ } /* the cues read it */
        if (step.lead) await sleep(token, step.lead * 1000);
        const line = { done: false };
        const jobs = [say(token, file).finally(() => { line.done = true; })];
        if (cues) jobs.push(runCues(token, file, cues));
        if (house && H() && H().houseView) jobs.push((async () => { if (house.at) await untilAudio(token, file, house.at, line); H().houseView(house, house.seconds); })());
        try { await Promise.all(jobs); } catch (error) { await Promise.allSettled(jobs); throw error; }
        if (step.rest) await sleep(token, step.rest * 1000);
      }
    } catch (error) { if (error !== STOP) console.warn(error); }
    finally { if (token === run) { clearFacts(); lightFloors([]); described = describing; describing = false; sync(); } }
  };
  /* The landing's words set off with the film's first picture. */
  window.addEventListener('site-opening', () => { if (current < 0) sayAlone(LANDING); });

  /* ---------- Pause and resume (owner's PDF, board 6): the camera, the voice and the progress stop together; the
     visitor may look round; on resume the view goes back to the guide's way smoothly and carries on from the same
     moment of the room, without starting it again. ---------- */
  /* Pressing pause while a resume is still turning the view back cancels that resume (owner 12-18: "using the play and
     pause buttons multiple times breaks the voice": the pause was ignored and the voice went on under a paused screen). */
  let resumeCancelled = false;
  const pause = () => {
    if (holding || (paused && !resuming)) return;
    if (resuming) resumeCancelled = true;
    paused = true;
    if (speaking) speaking.pause();
    const w = W();
    if (w) { w.paused = true; pausedView = H() && H().mode === 'show' ? w.view : null; }
    sync();
  };
  const resume = async () => {
    if (!paused) return resuming;
    if (resuming) { resumeCancelled = false; const w0 = W(); if (w0) w0.paused = false; return resuming; }
    resuming = (async () => {
      /* Let `resuming` be set before this ends: a resume with no turn to make ended at once, cleared `resuming` before it
         was assigned, and left it set for good, so every later pause/play went wrong (owner 12-18). */
      await Promise.resolve();
      const w = W();
      const h = H();
      if (w) w.paused = false;
      /* No turn of his under way to carry the view back: it is taken back to where it was when paused. */
      if (w && pausedView && h && h.mode === 'show' && !looking) {
        const v = w.view;
        const off = Math.abs(((v.yaw - pausedView.yaw + 540) % 360) - 180) + Math.abs(v.pitch - pausedView.pitch);
        if (off > 1.5) await Promise.race([w.look(pausedView.yaw, pausedView.pitch, Math.min(1.2, 0.6 + off / 120)), new Promise((done) => setTimeout(done, 1600))]);
      }
      if (resumeCancelled) {
        resumeCancelled = false;
        if (w) w.paused = true;
        resuming = null;
        sync();
        return;
      }
      pausedView = null;
      paused = false;
      resuming = null;
      sync();
    })();
    return resuming;
  };

  /* ---------- What the interface drives ---------- */
  const levelOfPart = (part) => (part.plan !== undefined ? part.plan : (H() && H().levelOfStop ? H().levelOfStop(part.stop) : 0));
  const partProgress = () => {
    if (current < 0) return 0;
    const part = PARTS[current];
    /* The lines before this one, and how far into this one the voice is. */
    const spanOf = (step) => {
      const a = clockOf(lineFile(part, step));
      const end = step.to != null ? step.to : (a && Number.isFinite(a.duration) ? a.duration : (a && a.length) || step.len || step.from + 1);
      return Math.max(0.1, end - step.from);
    };
    const spans = part.steps.map(spanOf);
    const now = Math.min(stepNow, spans.length - 1);
    const a = clockOf(lineFile(part, part.steps[now]));
    const into = a ? Math.max(0, Math.min(spans[now], a.currentTime - part.steps[now].from)) : 0;
    const sum = (list) => list.reduce((total, v) => total + v, 0);
    return Math.min(1, (sum(spans.slice(0, now)) + into) / sum(spans));
  };
  window.SiteGuide = {
    PARTS,
    get index() { return current; },
    get part() { return current >= 0 ? PARTS[current] : null; },
    get paused() { return paused; },
    get resuming() { return !!resuming && !resumeCancelled; },
    get running() { return current >= 0; },
    get onWay() { return onWay; },
    get speed() { return speed; },
    set speed(value) { speed = Math.min(1.5, Math.max(0.75, Number(value) || 1)); keepPref('wareef-speed', speed); if (speaking) { speaking.playbackRate = speed; speaking.defaultPlaybackRate = speed; } },
    get stops() { return PARTS.map((p) => p.stop).filter(Boolean); },
    /* he has finished this part and waits for Next */
    get holding() { return holding; },
    takeView() {
      if (current < 0 || holding || (paused && !resuming)) return;
      viewTaken = true;
      if (W()) W().letGo();
    },
    get step() { return current >= 0 ? stepNow : 0; },
    levelOf: levelOfPart,
    /* The parts of one floor, in order (its plan first). */
    floorParts: (level) => PARTS.map((p, i) => i).filter((i) => levelOfPart(PARTS[i]) === level),
    firstOfFloor: (level, { skipPlan = false } = {}) => PARTS.findIndex((p) => levelOfPart(p) === level && (!skipPlan || p.plan === undefined)),
    partOfStop: (stop) => partAt(stop),
    start: (index, opts = {}) => { runFrom(index, opts); },
    pause,
    resume,
    toggle: () => (paused ? resume() : pause()),
    step(by) {
      if (current < 0) return;
      if (by > 0 && onWay) { finishWay(); return; }
      const to = Math.max(0, Math.min(PARTS.length - 1, current + by));
      if (to === current) return;
      runFrom(to, { continuing: by > 0 && Math.abs(by) === 1 && PARTS[current] && PARTS[to].from === PARTS[current].stop });
    },
    stop: () => finish(run),
    progress: partProgress,
    /* The progress line's pieces: how many rooms the floor's tour has, which one it is in
       (-1 on the floor's plan) and how far through it. */
    roomProgress() {
      if (current < 0) return null;
      const list = window.SiteGuide.floorParts(levelOfPart(PARTS[current])).filter((i) => PARTS[i].plan === undefined);
      const at = list.indexOf(current);
      return { count: list.length, at, part: at < 0 ? 0 : partProgress() };
    },
    welcome: () => sayAlone(HOUSE, true),
    get describing() { return describing; },
    get described() { return described; },
    hush: () => { run += 1; holding = false; paused = false; if (W()) W().paused = false; hush(); sync(); },
    preload: preloadVoices,
    /* Mute: every voice player silenced (the music is sound.js's). */
    set muted(on) { voices.forEach((a) => { if ('muted' in a) a.muted = !!on; }); if (player) player.muted = !!on; voiceMuted = !!on; },
    get muted() { return voiceMuted; },
  };
  let voiceMuted = false;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', preloadVoices); else preloadVoices();
})();
