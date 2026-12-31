/* Prototype 4 (rendered): the live site (Prototype 4 (live), homes/wareef-a28) with its 3D swapped for pictures and films
   made from it (2026-12-04, owner: "the goal for the rendered site is to be exactly like the live site but have it pre
   rendered"). The page, its buttons, texts and Arabic are the live site's; what the live site draws in 3D comes from:
     House      drawn live from a 3D model (live-house/live-house.js, docs/LIVE-HOUSE.md, 2026-12-30): the visitor turns it by
                hand; pressing the ground floor lifts the floors above away and leaves that floor's plan, the same model.
     Opening    one film (flights\street-film.mp4): from the air down to the street, where the visitor chooses the tour or the house.
     Plans      the ground floor's is the live house; plans\ holds the pictures for a device that cannot draw it.
     Stops      the walkthrough (walkthrough.js): 360° pictures with a film for each move (first floor so far).
   Between a plan and a stop it is a plain fade (owner: "dont do flights in and out of rooms to floor plan keep those a
   fade in/out"). */
(() => {
  const $ = (id) => document.getElementById(id);
  const app = $('app');
  const stage = $('stage');
  const view = $('view');
  const shapes = $('plan-shapes');
  const markersBox = $('markers');
  const veil = $('veil');
  const cursor = $('cursor');
  const SVG = 'http://www.w3.org/2000/svg';
  const fromFile = location.protocol === 'file:';
  const DOUBLE_CLICK = 450; // tour.js
  const ORBIT_HURRY = 0.6; // tour.js: the Orbit button's pace
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const frame = window.SiteFrame || (() => new Promise((done) => requestAnimationFrame(done)));
  const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
  const smoother = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  /* The new interface (2026-12-17, owner's UI boards PDF: "remove and forget all the ui currently built"): ui.js draws
     every control and leads the visit; this file only plays the films, the orbit and the plans for it. The old controls
     (floor tips, room cards, the Play button, wheel steps) stay off while NEW_UI is on. */
  const NEW_UI = true;
  const loadData = (name) => (fromFile && window.SITE_DATA ? Promise.resolve(window.SITE_DATA[name])
    : fetch(`${name}.json`, { cache: 'no-cache' }).then((r) => r.json()).catch(() => window.SITE_DATA && window.SITE_DATA[name]));
  let plans = null;
  let photos = {};
  let tour = null;
  let flights = null;

  /* Modes as the live site's (tour.js setMode): building (the orbit), floor (a plan), show (a stop), moving (a flight). */
  let mode = 'building';
  let busy = false;
  const setMode = (next) => {
    mode = next;
    app.dataset.mode = next;
    $('floor-index').hidden = $('prompt').hidden = $('legal').hidden = true;
    $('start-walk').hidden = true;
    $('unit').hidden = next !== 'floor';
    markersBox.hidden = next !== 'floor';
    if (next !== 'building') setHover(null);
    /* only the scene on screen works (PERFORMANCE PHASE 01): the 3D house rests while a plan or a stop is up */
    syncHouse();
    syncOrbitButton();
  };
  /* The Whole house view button hides at the orbit itself (tour.js goToOrbit). */
  const syncOrbitButton = () => $('to-orbit').setAttribute('aria-disabled', String(mode === 'building' && !busy));

  /* The live veil (tour.js fade), for the plain fades. */
  const fadeVeil = (from, to, ms) => veil.animate([{ opacity: from }, { opacity: to }], { duration: ms, easing: 'ease-in-out', fill: 'forwards' }).finished.catch(() => {});
  const fadeThrough = async (work) => {
    app.classList.add('flying');
    await fadeVeil(0, 1, 260);
    await work();
    await frame();
    await fadeVeil(1, 0, 320);
    veil.getAnimations().forEach((a) => a.cancel());
    app.classList.remove('flying');
  };

  /* ---------- Placing pictures on the stage ---------- */
  const stageBox = () => stage.getBoundingClientRect();
  const containPlace = (w, h) => {
    const box = stageBox();
    /* Fitted inside, or filling the screen where that crops next to nothing (the plans' rooms reach 2% from their sides). */
    const scale = Math.min(Math.max(box.width / w, box.height / h), Math.min(box.width / w, box.height / h) * 1.03);
    return { x: (box.width - w * scale) / 2, y: (box.height - h * scale) / 2, w: w * scale, h: h * scale };
  };
  /* The plan sized as the live plan is: by the screen's height alone, its picture 1.089 times as tall as the screen and
     centred, the sides cropped on a narrower screen (measured side by side, 2026-12-04, at 1530 x 790 and 1146 x 790:
     the live plan's rooms sit where this puts them, within a few pixels). */
  const PLAN_ZOOM = 1.0894;
  const basePlanPlace = () => {
    const box = stageBox();
    /* Never narrower than the screen (2026-12-07, owner: "why is there side bars"): on a wide screen the plan and its
       films are made wide enough to reach both sides, rather than leaving bars of blurred ground beside them. */
    let scale = Math.max((box.height * PLAN_ZOOM) / plans.height, box.width / plans.width);
    /* A screen standing upright (phones and tablets held upright, 2026-12-13): sized by its width instead, so the house's
       rooms (nearly the picture's whole width) reach across it rather than running off both sides. */
    if (box.height > box.width) scale = box.width / (plans.width * 0.92);
    /* A phone held sideways (2026-12-15, owner's iPhone screenshots: the top bar covered the plan's top rooms): the whole
       plan fits between the top bar and the floor buttons. */
    let top = 0;
    let room = box.height;
    if (window.SiteTouch && SiteTouch.small && box.width > box.height) {
      /* Fitted to the house itself, not the whole picture with its lawns (2026-12-15, owner's screenshots: the plan
         looked small): the rooms' outer edges on every floor sit within HOUSE of the picture. */
      const HOUSE = { x0: 0.018, x1: 0.988, y0: 0.21, y1: 0.84 };
      top = 84;
      room = box.height - top - 46;
      const hw = HOUSE.x1 - HOUSE.x0;
      const hh = HOUSE.y1 - HOUSE.y0;
      scale = Math.min((box.width - 16) / (plans.width * hw), room / (plans.height * hh));
      /* No side bars (2026-12-15, owner: "Remove the side bars"): never narrower than the screen. */
      scale = Math.max(scale, box.width / plans.width);
      const w = plans.width * scale;
      const h = plans.height * scale;
      const cx = (box.width - w) / 2;
      const cy = top + room / 2 - (HOUSE.y0 + hh / 2) * h;
      return { x: cx, y: cy, w, h };
    }
    const w = plans.width * scale;
    const h = plans.height * scale;
    return { x: (box.width - w) / 2, y: top + (room - h) / 2, w, h };
  };
  /* rot: the plan picture turned about its own centre (radians; the new interface's card turns the plan upright on a screen
     held upright, 2026-12-17). */
  const mix = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, w: a.w + (b.w - a.w) * t, h: a.h + (b.h - a.h) * t, rot: (a.rot || 0) + ((b.rot || 0) - (a.rot || 0)) * t });
  /* The new interface's plan card (ui.js setPlanView): the plan drawn inside a box of the stage, fitted to the floor's
     rooms (bounds, 0..1 of the picture), zoomed and panned by the visitor, and eased in from the full-screen place the
     flight lands on (mix 0 -> 1). */
  let planView = null;
  const fullPlanPlace = basePlanPlace;
  const cardPlanPlace = () => {
    const v = planView;
    const b = v.bounds || { x0: 0, x1: 1, y0: 0, y1: 1 };
    const bw = (b.x1 - b.x0) * plans.width;
    const bh = (b.y1 - b.y0) * plans.height;
    /* turned a quarter (upright card): the floor's width runs down the card */
    const rot = v.rot || 0;
    const quarter = Math.abs(Math.sin(rot)) > 0.5;
    /* pad: the card's top and bottom strips under the floating tabs and buttons (desktop, 2026-12-17), kept clear of the plan */
    const pt = (v.pad && v.pad.t) || 0;
    const pb = (v.pad && v.pad.b) || 0;
    const fh = Math.max(60, v.box.h - pt - pb);
    /* ... and its sides, under the side column of a phone held sideways */
    const pl = (v.pad && v.pad.l) || 0;
    const fw = Math.max(60, v.box.w - pl - ((v.pad && v.pad.r) || 0));
    const fit = quarter ? Math.min(fw / bh, fh / bw) : Math.min(fw / bw, fh / bh);
    const scale = fit * (v.zoom || 1);
    const w = plans.width * scale;
    const h = plans.height * scale;
    const cx = v.box.x + pl + fw / 2 + (v.panX || 0);
    const cy = v.box.y + pt + fh / 2 + (v.panY || 0);
    /* the floor's middle lands on (cx, cy): the picture's centre sits back from it by the turned offset */
    const dx = ((b.x0 + b.x1) / 2 - 0.5) * w;
    const dy = ((b.y0 + b.y1) / 2 - 0.5) * h;
    const c = Math.cos(rot);
    const sn = Math.sin(rot);
    const mx = cx - (dx * c - dy * sn);
    const my = cy - (dx * sn + dy * c);
    return { x: mx - w / 2, y: my - h / 2, w, h, rot };
  };
  const placedPlan = () => {
    if (!planView || !planView.box) return fullPlanPlace();
    /* The plan stays where the floor film lands (owner 12-18: "it settles then realigns"): the film ends on the card's
       place itself, and only the card's rounded frame eases in around it (mix, drawPlan's clip). */
    return cardPlanPlace();
  };
  const planPlace = placedPlan;

  /* The plan's own blurred ground fills the stage round the plan picture, as the live plan's ground reaches the screen's
     edges whatever its shape. */
  const planFill = Object.assign(document.createElement('div'), { className: 'plan-fill' });
  /* The plan's blurred ground: blurred once into a small picture (about 200 px wide) and shown scaled up, so the
     graphics card does not blur the whole screen again on every frame its fade changes (it was a CSS blur of 28 px). */
  const bakedFills = new Map();
  const bakeFill = (f, img) => {
    if (bakedFills.has(f.level) || !img || !img.naturalWidth) return;
    const w = 200;
    const h = Math.round((w * img.naturalHeight) / img.naturalWidth);
    const scale = w / Math.max(1, stageBox().width || 1530);
    const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const x = c.getContext('2d');
    x.filter = `blur(${(28 * scale).toFixed(2)}px) brightness(0.92)`;
    const pad = Math.ceil(28 * scale * 2);
    x.drawImage(img, -pad, -pad, w + pad * 2, h + pad * 2);
    /* Encoded off the page's thread (2026-12-10, smoothness: toDataURL here held the page ~130 ms as a plan loaded). */
    bakedFills.set(f.level, null);
    c.toBlob((blob) => { if (blob) bakedFills.set(f.level, URL.createObjectURL(blob)); else bakedFills.delete(f.level); }, 'image/jpeg', 0.9);
  };
  const setPlanFill = (f, opacity) => {
    if (f) {
      const baked = bakedFills.get(f.level);
      planFill.classList.toggle('baked', !!baked);
      planFill.style.backgroundImage = `url("${baked || SiteNet.picture(pictureOf(f))}")`;
    }
    const o = String(opacity);
    if (planFill.style.opacity !== o) planFill.style.opacity = o;
  };

  /* ---------- The house (2026-12-30, owner): the live 3D model. Until it is asked for, the street stands on screen: the
     opening film's last picture, and the same one as a still under it. ---------- */
  const houseStill = $('house-still');
  /* A picture put in an img, tried twice: true once the whole of it is in and decoded. */
  const pictureIn = async (img, file) => {
    img.dataset.file = file;
    for (let n = 0; n < 2; n += 1) {
      const ok = await new Promise((done) => { img.onload = () => done(true); img.onerror = () => done(false); img.src = SiteNet.picture(file); });
      if (ok) { await img.decode().catch(() => {}); return true; }
      img.removeAttribute('src');
      await wait(800);
    }
    return false;
  };
  let house = null; // live-house.js, once it can be drawn
  let tools = null; // its module (planAngle, planTilt, parting, closeTo)
  const houseCanvas = Object.assign(document.createElement('canvas'), { className: 'live-house' });
  houseCanvas.setAttribute('aria-hidden', 'true');
  let atStreet = true; // the street on screen, the house not come to yet
  let livePlan = false; // the open plan is the live house's
  const HOUSE_REST = { floor: 0, angle: -37, elev: 23, near: 1 };
  const ELEV = [6, 72];
  const NEAR = [0.66, 2.6];
  /* Drawn only where it is on screen. */
  const syncHouse = () => {
    const on = !!house && ((mode === 'building' && !atStreet) || mode === 'moving' || (mode === 'floor' && livePlan));
    houseCanvas.style.visibility = on ? 'visible' : 'hidden';
    if (!house) return;
    if (on) house.resume(); else house.suspend();
  };
  /* A move of the house's camera, on the page's own frames: f(0 to 1). A slow frame never skips a part of it. */
  let houseMove = null;
  const moveHouse = (ms, f) => new Promise((done) => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) ms = 1;
    houseMove = { at: 0, ms, f, done };
  });
  const stepMove = (dt) => {
    const m = houseMove;
    if (!m) return;
    m.at = Math.min(m.ms, m.at + dt * 1000);
    m.f(m.at / m.ms);
    if (m.at < m.ms) return;
    if (houseMove === m) houseMove = null;
    m.done();
  };
  const easeSine = (t) => 0.5 - 0.5 * Math.cos(Math.PI * t);
  const between = (a, b, t) => a + (b - a) * t;
  const wholeStage = () => { const b = stageBox(); return { x: 0, y: 0, w: b.width, h: b.height, r: 0 }; };
  const boxBetween = (a, b, t) => ({ x: between(a.x, b.x, t), y: between(a.y, b.y, t), w: between(a.w, b.w, t), h: between(a.h, b.h, t), r: between(a.r || 0, b.r || 0, t) });
  const cardClip = (c) => { const box = stageBox(); return `inset(${c.y}px ${box.width - c.x - c.w}px ${box.height - c.y - c.h}px ${c.x}px round ${c.r || 0}px)`; };
  /* The part of the plan's card the floor is fitted into: the card less its strips. */
  const cardFit = (v) => { const p = v.pad || {}; const t = p.t || 0; const l = p.l || 0; return { x: v.box.x + l, y: v.box.y + t, w: Math.max(60, v.box.w - l - (p.r || 0)), h: Math.max(60, v.box.h - t - (p.b || 0)), r: 0 }; };
  /* The turn by hand (owner, 2026-12-05 to 12-11): one stage height of drag is one whole turn; the house follows the hand
     with a little ease and, let go or held still for HAND_STILL_MS, brakes to a stop in about half a second. Up and down
     tilts it (2026-12-30). Degrees. */
  const turnPerPixel = () => 360 / Math.max(200, stageBox().height || 790);
  const tiltPerPixel = () => 97 / Math.max(200, stageBox().height || 790);
  const MAX_STEP_DEG = 5;
  const COAST = 0.12;
  const HAND_STILL_MS = 80;
  const turn = { cur: 0, goal: 0, tilt: 0, tiltGoal: 0, on: false, braking: true, movedAt: 0 };
  const startTurn = () => {
    if (turn.on) return;
    house.play(0);
    turn.cur = turn.goal = house.view.angle;
    turn.tilt = turn.tiltGoal = house.view.elev;
    turn.braking = true;
    turn.on = true;
  };
  /* The slow turn by itself, once round in TURN_SECONDS: 1.5 s after a drag or its coast, picking up over 2 s. */
  const TURN_SECONDS = 54;
  const RESUME_MS = 1500;
  const EASE_SECONDS = 2;
  let speed = 0;
  let resumeAt = 0;

  /* ---------- The floor pointed at: its glow, drawn in the live house (live-house.js) ---------- */
  let hoverLevel = null;
  const detailsOf = (level) => SITE.floors[level] || {};
  const glows = [0, 0, 0];
  const glowTargets = [0, 0, 0];
  function setHover(level) {
    if (hoverLevel === level) return;
    hoverLevel = level;
    glowTargets.fill(0);
    if (level === null) return;
    /* A soft click as the pointer lands on a floor or room (2026-12-10, owner: "slick cliking noises when hovering the floors or rooms"). */
    if (window.Sound) Sound.play('hover');
    glowTargets[level] = 1;
  }
  /* The floor of the live house under a point of the screen. */
  const floorAt = (clientX, clientY) => {
    if (!house || atStreet) return null;
    const box = stageBox();
    return house.floorAt(clientX - box.left, clientY - box.top);
  };
  /* The lit floor, drawn in the house itself; not while the camera moves. */
  const drawGlow = () => { if (house) house.setGlow(mode === 'building' && !atStreet && !busy ? glows.slice() : [0, 0, 0]); };

  let pointer = null;
  let drag = null;
  let last = performance.now();
  /* Each frame the live house puts on screen: the floor under the pointer kept lit as it turns, the plan's rooms kept over it. */
  let houseFrames = 0;
  const onHouseFrame = () => {
    if (mode === 'floor' && livePlan) { placePlan(); return; }
    if (mode !== 'building') return;
    houseFrames += 1;
    if (pointer && !drag && !busy && houseFrames % 4 === 0) setHover(floorAt(pointer.x, pointer.y));
  };
  /* A page out of sight: the slow turn stops, and eases in again on return. */
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden || !house) return;
    if (mode === 'building' && !busy) { house.play(0); speed = 0; resumeAt = performance.now() + RESUME_MS; }
  });
  let glide = null; // the guide's move under way
  const stepHouse = (now, dt) => {
    if (houseMove) { stepMove(dt); return; }
    if (mode !== 'building' || busy || !house || atStreet) return;
    const held = !!(drag && drag.moved);
    if (turn.on) {
      glide = null;
      const maxStep = MAX_STEP_DEG * Math.max(1, dt * 60);
      const braking = !held || now - turn.movedAt > HAND_STILL_MS;
      if (braking && !turn.braking) {
        const cut = (turn.goal - turn.cur) * (1 - 0.03 / COAST);
        turn.goal -= cut;
        if (drag && drag.from !== null) drag.from -= cut;
      }
      turn.braking = braking;
      const follow = 1 - Math.pow(braking ? 1 - COAST : 0.97, dt * 60);
      const step = clamp((turn.goal - turn.cur) * follow, -maxStep, maxStep);
      turn.cur += step;
      turn.tilt += (turn.tiltGoal - turn.tilt) * (1 - Math.pow(1 - COAST, dt * 60));
      if (window.Sound && dt > 0) Sound.drift(Math.abs(step) / dt / 240);
      if (!held && Math.abs(turn.goal - turn.cur) < 0.06 && Math.abs(turn.tiltGoal - turn.tilt) < 0.06) { turn.on = false; resumeAt = now + RESUME_MS; }
      house.set({ angle: turn.cur, elev: turn.tilt });
      speed = 0;
      return;
    }
    /* The guide's own move round the house (houseView, 2026-12-31): nearer, or higher; the turn goes on under it. */
    if (glide && !guideWaits()) {
      if (held || pinch) glide = null;
      else {
        glide.at = Math.min(1, glide.at + dt / glide.seconds);
        const k = glide.at * glide.at * glide.at * (glide.at * (glide.at * 6 - 15) + 10);
        house.set({ near: glide.near[0] + (glide.near[1] - glide.near[0]) * k, elev: glide.elev[0] + (glide.elev[1] - glide.elev[0]) * k });
        if (glide.at >= 1) glide = null;
      }
    }
    /* not while a hand is on it, nor while the window is not the one in front */
    speed = held || pinch || guideWaits() || now < resumeAt || !document.hasFocus() ? 0 : Math.min(1, speed + dt / EASE_SECONDS);
    house.play(speed / TURN_SECONDS);
  };
  const loop = (now) => {
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    stepHouse(now, dt);
    if (house) {
      let moving = false;
      for (let i = 0; i < 3; i += 1) {
        if (glows[i] === glowTargets[i]) continue;
        glows[i] += (glowTargets[i] - glows[i]) * (1 - Math.pow(0.82, dt * 60));
        if (Math.abs(glows[i] - glowTargets[i]) < 0.01) glows[i] = glowTargets[i];
        moving = true;
      }
      if (moving) drawGlow();
    }
    requestAnimationFrame(loop);
  };

  let flightUnlocked = false;
  const unlockFilms = () => {
    /* The flight player too (owner 12-18, phone: "the site doesn't play, it shows a still image and voice"): the opening
       is started after a few waits, outside the Start tap, which a phone in Low Power Mode refuses; started and stopped
       once inside the tap, it may play from then on. */
    /* the opening itself starts in the tap, and is not stopped again before it plays */
    if (!opening.done) { if (window.SiteStarted && flightVideo.paused && flightVideo.getAttribute('src')) { const p = flightVideo.play(); if (p && p.catch) p.catch(() => {}); } return; }
    if (!flightUnlocked && window.SiteTouch && SiteTouch.touch && flightVideo.getAttribute('src') && flightVideo.paused) {
      flightUnlocked = true;
      try { const p = flightVideo.play(); flightVideo.pause(); if (p && p.catch) p.catch(() => {}); } catch (error) { flightUnlocked = false; }
    }
  };
  view.addEventListener('touchend', () => { if (mode === 'building') unlockFilms(); }, { passive: true });
  /* Two fingers on the house bring it nearer or further (2026-12-30), as the wheel does. */
  const fingers = new Map();
  let pinch = null;
  const fingerGap = () => { const [a, b] = [...fingers.values()]; return b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; };
  const nearBy = (factor) => { glide = null; house.set({ near: clamp(house.view.near * factor, NEAR[0], NEAR[1]) }); resumeAt = performance.now() + RESUME_MS; };
  view.addEventListener('pointerdown', (event) => {
    if (mode !== 'building' || busy || atStreet) return;
    view.setPointerCapture(event.pointerId);
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (fingers.size > 1) { drag = null; turn.on = false; app.classList.remove('dragging'); if (house) { house.play(0); pinch = fingerGap(); } return; }
    drag = { x: event.clientX, y: event.clientY, from: null, tiltFrom: 0, moved: false, id: event.pointerId };
  });
  view.addEventListener('pointermove', (event) => {
    if (mode !== 'building' || atStreet) return;
    if (event.pointerType === 'mouse') pointer = { x: event.clientX, y: event.clientY };
    if (fingers.has(event.pointerId)) fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pinch && fingers.size > 1) { const gap = fingerGap(); if (house && !busy && gap > 1 && pinch > 1) nearBy(gap / pinch); pinch = gap; return; }
    if (drag && event.pointerId === drag.id) {
      if (!drag.moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 6) {
        drag.moved = true;
        if (house) { app.classList.add('dragging'); setHover(null); }
        else window.dispatchEvent(new CustomEvent('site-orbit-wanted'));
      }
      if (drag.moved && house && !busy) {
        startTurn();
        /* From where the turn was going when the hand took hold (mid-coast too). */
        if (drag.from === null) { drag.from = turn.goal; drag.tiltFrom = turn.tiltGoal; }
        turn.goal = drag.from - (event.clientX - drag.x) * turnPerPixel();
        turn.tiltGoal = clamp(drag.tiltFrom + (event.clientY - drag.y) * tiltPerPixel(), ELEV[0], ELEV[1]);
        turn.movedAt = performance.now();
      }
      return;
    }
    if (pointer && !busy) setHover(floorAt(pointer.x, pointer.y));
  });
  const fingerUp = (event) => { fingers.delete(event.pointerId); if (fingers.size < 2) pinch = null; };
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((type) => view.addEventListener(type, fingerUp));
  view.addEventListener('wheel', (event) => {
    if (mode !== 'building' || busy || atStreet || !house) return;
    event.preventDefault();
    nearBy(Math.exp(-clamp(event.deltaY * (event.deltaMode === 1 ? 16 : 1), -80, 80) * (event.ctrlKey ? 0.01 : 0.002)));
  }, { passive: false });
  const endDrag = (event) => {
    if (!drag) return;
    const press = drag;
    drag = null;
    app.classList.remove('dragging');
    if (!press.moved && event && event.type === 'pointerup') {
      const level = floorAt(event.clientX, event.clientY);
      /* The new interface (2026-12-17, owner: "in the orbit i cant chose a floor or highlight it"): pointing lights a
         floor as before and a click (a finger: a second tap on the lit floor) takes the interface into its plan (ui.js). */
      if (NEW_UI) {
        const go = (lv) => window.dispatchEvent(new CustomEvent('orbit-floor', { detail: lv }));
        if (event.pointerType !== 'mouse') { if (level !== null && level === hoverLevel) go(level); else setHover(level); }
        else if (level !== null) go(level);
        return;
      }
      /* A finger has no hover (2026-12-14, owner: "the highlight is not usable on phone"): the first tap on a floor
         lights it and shows its box, as pointing at it does with a mouse; a second tap on the lit floor goes in, and a
         tap off the house puts the light out. */
      if (event.pointerType !== 'mouse') {
        if (level !== null && level === hoverLevel) enterFloor(level);
        else setHover(level);
        return;
      }
      if (level !== null) enterFloor(level);
      return;
    }
  };
  view.addEventListener('pointerup', endDrag);
  view.addEventListener('pointercancel', endDrag);
  view.addEventListener('pointerleave', (event) => { pointer = null; if (mode === 'building' && event.pointerType === 'mouse') setHover(null); });

  /* ---------- The opening film's player ---------- */
  const flightBox = $('flight-frame');
  const flightVideo = $('flight-video');
  const filmUrls = new Map();
  /* A flight is ready once the whole of it can play through without waiting (they are 2 to 3 MB). */
  let flightLoading = null;
  SiteWait.film(flightVideo);
  const loadFlight = (src) => {
    const b = flightVideo.buffered;
    if (flightVideo.dataset.src === src && flightVideo.readyState >= 2 && (flightVideo.readyState >= 4 || (b.length && b.end(b.length - 1) >= flightVideo.duration - 0.05))) return Promise.resolve(true);
    if (flightLoading && flightLoading.src === src) return flightLoading.promise;
    /* Another film still on its way into the player gives way. */
    if (flightLoading) flightLoading.drop();
    let drop = null;
    const promise = new Promise((done) => {
      let placed = false;
      let tries = 0;
      let poll = 0;
      const over = (good) => {
        flightVideo.removeEventListener('canplaythrough', ok);
        flightVideo.removeEventListener('error', bad);
        clearInterval(poll);
        if (flightLoading && flightLoading.promise === promise) flightLoading = null;
        done(good);
      };
      /* Only this film's own news counts: the film before it could still report itself ready while this one was being
         fetched, and then was played and cut off, which skipped the move into the floor (2026-12-22, owner's iPhone). */
      const ok = () => { if (placed && flightVideo.readyState >= 3) over(true); };
      const bad = () => { if (!placed) return; if ((tries += 1) > 2) over(false); else put(tries > 1); };
      const put = (direct) => { placed = true; flightVideo.dataset.src = src; flightVideo.src = (!direct && filmUrls.get(src)) || SiteNet.film(src); flightVideo.load(); };
      drop = () => over(false);
      flightVideo.addEventListener('canplaythrough', ok);
      flightVideo.addEventListener('error', bad);
      poll = setInterval(() => { if (placed && flightVideo.readyState >= 4) ok(); }, 100);
      put();
    });
    flightLoading = { src, promise, drop };
    if (!filmUrls.has(src)) SiteNet.now(src, promise);
    return promise;
  };
  /* The live house's model (5.7 MB), asked for on Start, while the opening plays. */
  /* How far it is, for the bar at the rest view (ui.js): 0 to 1, or null once it is not coming. */
  const tellHouse = (k) => { window.SiteHouseProgress = k; window.dispatchEvent(new CustomEvent('site-house-load')); };
  let houseJob = null;
  const HOUSE = { src: 'live-house/model.bin', bytes: 5743477 };
  /* How many pixels the house is drawn with. Only a quality chosen by hand makes it fewer: a slow line says nothing about
     the device, and a slow device is seen to while the house turns (live-house.js adapt). */
  const housePixels = () => (SiteNet.choice !== 'auto' && SiteNet.slow
    ? { 480: 854 * 480, 720: 1280 * 720 }[SiteNet.level]
    : window.SiteTouch && SiteTouch.small ? 3.0e6 : 1920 * 1080);
  window.addEventListener('site-quality', () => { if (house) house.setMaxPixels(housePixels()); });
  const houseFiles = () => {
    if (houseJob) return houseJob;
    const twice = async (get) => {
      for (let n = 0; ; n += 1) {
        try { return await get(n); } catch (error) { if (n) throw error; await wait(1500); }
      }
    };
    /* the model, told as it comes in */
    const model = async () => {
      const pieces = [];
      let got = 0;
      /* Unless the line is fast, asked for in pieces of HOUSE_PIECE: a download only left unread keeps coming in for a while
         and takes the line from the room being opened (2026-12-24, a phone at 480). A server that knows no pieces sends
         the whole. */
      const HOUSE_PIECE = 384 * 1024;
      const inPieces = SiteNet.mbps !== null && SiteNet.mbps < 20;
      for (let total = Infinity; got < total;) {
        await SiteNet.clear(); /* a room or a film the visitor waits for goes first */
        const res = await fetch(HOUSE.src, { priority: 'low', headers: inPieces ? { Range: `bytes=${got}-${got + HOUSE_PIECE - 1}` } : {} });
        if (!res.ok) throw new Error(`${HOUSE.src} ${res.status}`);
        if (res.status === 206) total = Number((res.headers.get('Content-Range') || '').split('/')[1]);
        if (res.status === 206 ? !(total > 0) : got) throw new Error(`${HOUSE.src}: pieces refused`);
        const reader = res.body.getReader();
        for (;;) {
          if (res.status !== 206) await SiteNet.clear();
          const { done, value } = await reader.read();
          if (done) break;
          pieces.push(value);
          got += value.length;
          tellHouse(0.95 * Math.min(1, got / HOUSE.bytes));
        }
        if (res.status !== 206) break;
      }
      return new Blob(pieces).arrayBuffer();
    };
    houseJob = Promise.all([import('./live-house/live-house.js?v=20261231zr'), twice(model), window.Live3DReady]);
    houseJob.catch(() => tellHouse(null)); /* why: startHouse */
    return houseJob;
  };
  /* What the rest waits for: the house in, or not coming, or a line so slow that it should not wait longer. */
  const afterHouse = () => Promise.race([started.then(houseFiles).catch(() => {}), wait(60000)]).then(openingOver);
  /* The opening over and its buttons on screen: nothing heavy is readied before that (on an iPhone it held the film up). */
  const openingOver = async () => { while (!opening.done || performance.now() - opening.doneAt < 900) await wait(100); };
  const started = new Promise((done) => { if (window.SiteStarted) done(); else window.addEventListener('site-start', done, { once: true }); });
  /* A floor's stops: its rooms', and on the ground floor the street too, which has no room on the plan (2026-12-28: the
     front court on the plan is now the entrance's own stop). */
  const stopsOn = (f) => [...(f.level === 0 ? ['outside'] : []), ...f.rooms.map((r) => r.stop).filter(Boolean)];
  const firstLooksOf = (level) => { const f = plans && plans.floors.find((item) => item.level === level); return f && window.Walkthrough && Walkthrough.firstLooks ? Walkthrough.firstLooks(stopsOn(f)) : null; };
  /* the ground floor rooms' first looks (0.5 MB), so a room opens at once */
  started.then(afterHouse).then(() => firstLooksOf(0)).then(() => (window.Walkthrough && Walkthrough.firstLooks ? Walkthrough.firstLooks() : null));
  /* Placed by a transform on the graphics card (no layout each frame). */
  /* A film laid on a place { x, y, w, h, rot }: scaled to it, turned about its centre (the upright plan card). */
  const filmTransform = (at, w, h) => (at.rot
    ? `translate(${at.x + at.w / 2}px, ${at.y + at.h / 2}px) rotate(${at.rot}rad) translate(${-at.w / 2}px, ${-at.h / 2}px) scale(${at.w / w}, ${at.h / h})`
    : `translate(${at.x}px, ${at.y}px) scale(${at.w / w}, ${at.h / h})`);
  const openingSize = () => (flights.opening.upright ? [1350, 2400] : [flights.width || 1600, flights.height || 900]);
  const placeFlight = (at) => {
    const [w, h] = openingSize();
    Object.assign(flightVideo.style, { left: '0px', top: '0px', width: `${w}px`, height: `${h}px`, transformOrigin: '0 0', transform: filmTransform(at, w, h) });
  };
  /* No quiet loading (stop pictures readied for a plan) while a flight or floor switch plays (2026-12-10, smoothness). */
  const holdQuiet = (on) => { if (window.Walkthrough) Walkthrough.hold = on; };
  const hideFlight = () => { holdQuiet(false); flightBox.hidden = true; flightBox.style.opacity = ''; flightVideo.pause(); flightVideo.onended = null; };

  /* ---------- The house: from the street to it, and into its ground floor and out again (2026-12-30) ---------- */
  /* Waits for the live house, ms at most; false if it is not coming. */
  const houseIn = async (ms) => {
    const until = performance.now() + ms;
    while (!house && window.SiteHouseProgress !== null && performance.now() < until) await wait(60);
    return !!house;
  };
  /* The street's camera, for a picture that covers the stage: where the opening film stops. */
  const STREET = { p: [3.98, -8.89, 3.28], wide: { size: [16, 9], yaw: 0, pitch: 3, fov: 64 }, tall: { size: [9, 16], yaw: 3.94, pitch: 1.16, fov: 102.1 } };
  /* The street's picture as it covers the stage, and the camera it was taken with. */
  const streetView = () => {
    const box = stageBox();
    const k = Math.min(window.devicePixelRatio || 1, 2);
    const front = Object.assign(document.createElement('canvas'), { width: Math.round(box.width * k), height: Math.round(box.height * k) });
    const from = houseStill;
    if (from.naturalWidth) {
      const size = Math.max(front.width / from.naturalWidth, front.height / from.naturalHeight);
      const w = from.naturalWidth * size;
      const h = from.naturalHeight * size;
      front.getContext('2d').drawImage(from, (front.width - w) / 2, (front.height - h) / 2, w, h);
    }
    const cam = flights.opening.upright ? STREET.tall : STREET.wide;
    const w = Math.max(box.width, (box.height * cam.size[0]) / cam.size[1]);
    const h = (w * cam.size[1]) / cam.size[0];
    const [yaw, pitch] = [cam.yaw, cam.pitch].map((a) => (a * Math.PI) / 180);
    const still = { p: STREET.p, d: [Math.sin(yaw) * Math.cos(pitch), Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch)], reach: 13, fov: cam.fov, box: { x: (box.width - w) / 2, y: (box.height - h) / 2, w, h } };
    return { front, still };
  };
  /* From the street the camera goes up and round to the house's rest view, the street's picture giving way to the model
     (the villa page's own move). */
  const leaveStreet = async (ms) => {
    const { front, still } = streetView();
    house.set({ ...HOUSE_REST, sec: 0, box: null, zoom: 1, panX: 0, panY: 0, still, k: 1 });
    house.setFront(front, 0);
    setMode('moving');
    houseCanvas.style.clipPath = '';
    await moveHouse(ms, (t) => {
      if (!house) return;
      house.setFront(front, clamp(t / 0.24, 0, 1));
      house.set({ k: 1 - easeSine(clamp((t - 0.196) / 0.804, 0, 1)) });
      if (t > 0.05 && !flightBox.hidden) hideFlight();
    });
    if (!house) return; /* lost on the way (startHouse) */
    house.setFront(null, 1);
    house.set({ still: null, k: 0 });
    atStreet = false;
  };
  /* The street's button: the house. onGo: called as the camera sets off (the guide's first words, ui.js goHouse). */
  async function showHouse(onGo) {
    const free = () => !busy && mode === 'building' && atStreet;
    /* not held up meanwhile: the tour may be chosen instead */
    if (!free() || !(house || (await houseIn(60000))) || !free()) return false;
    busy = true;
    window.Sound && Sound.play('out', { seconds: 1.4 });
    if (onGo) onGo();
    await leaveStreet(3420);
    backAtHouse();
    resumeAt = performance.now(); /* turning at once: he is describing it */
    busy = false;
    syncOrbitButton();
    return !atStreet;
  }
  /* Back in the house's bar (2026-12-30): the same move the other way, down to the street. The house first turns to the side
     it is come to from, however it stands, so the camera never goes through it. */
  async function showStreet() {
    if (busy || mode !== 'building' || atStreet || !house || !houseStill.naturalWidth) return false;
    busy = true;
    syncOrbitButton();
    setHover(null);
    drag = null;
    turn.on = false;
    house.play(0);
    drawGlow();
    window.Sound && Sound.play('in', { seconds: 1.4 });
    const { front, still } = streetView();
    const base = viewNow();
    const to = tools.closeTo(HOUSE_REST.angle, base.angle); // the short way round
    const turnMs = (Math.abs(to - base.angle) / 180) * 1400;
    const downMs = 2600;
    const ms = turnMs + downMs;
    house.set({ still, k: 0 });
    setMode('moving');
    await moveHouse(ms, (t) => {
      if (!house) return;
      const u = easeSine(clamp((t * ms) / (turnMs + 700), 0, 1));
      const down = clamp((t * ms - turnMs) / downMs, 0, 1);
      house.setFront(front, clamp((1 - down) / 0.24, 0, 1));
      house.set({
        angle: between(base.angle, to, u), elev: between(base.elev, HOUSE_REST.elev, u), near: between(base.near, HOUSE_REST.near, u),
        zoom: between(base.zoom, 1, u), panX: between(base.panX, 0, u), panY: between(base.panY, 0, u), k: easeSine(clamp(down / 0.804, 0, 1)),
      });
    });
    atStreet = true;
    setMode('building');
    if (house) { house.setFront(null, 1); house.set({ ...HOUSE_REST, still: null, k: 0 }); }
    busy = false;
    syncOrbitButton();
    return true;
  }
  /* The guide paused while he describes the house: its slow turn waits with him, as the view does in the rooms. */
  const guideWaits = () => { const g = window.SiteGuide; return !!g && g.describing && g.paused; };
  /* Into a floor: what is above it lifts off and goes, the walls come down to the plan's height, and the picture draws in to the
     plan's card. open false: the same way back. from: how far along it is already (the pull to leave). The upper floors go the
     same way since 2026-12-30 (owner), by live-house.js passage. */
  const PART_IN_MS = 3700;
  const PART_OUT_MS = 3200;
  const planTurn = { angle: 0, elev: 62, wide: null };
  /* The plan lies across a wide card and stands in a tall one. Once open it keeps the way it has while the card grows or
     shrinks a little (the guide's bar coming in turned it over on a phone); a screen turned over changes it. */
  const homeTurn = (box) => {
    const shape = box.w / box.h;
    /* a screen held upright: standing, unless the buttons leave it hardly any height (2026-12-30: it lay across the middle
       of a phone with the screen empty above and below it) */
    const s = stageBox();
    const upright = s.height > s.width * 1.2;
    const wide = shape >= (upright ? (planTurn.wide === false ? 2.2 : 1.45) : planTurn.wide == null ? 0.85 : planTurn.wide ? 0.7 : 1.3);
    return { angle: tools.planAngle(wide), elev: tools.planTilt(wide), wide };
  };
  /* The card a floor opens into, where it is not laid out yet (a floor chosen on the house): on an upright phone the screen
     less the tabs above it and the buttons below. */
  const cardAhead = () => { const b = wholeStage(); return b.w < b.h ? { ...b, h: Math.max(120, b.h - 282) } : b; };
  const partFloors = (open, base, level = 0) => {
    const card = () => (planView && planView.box ? { fit: cardFit(planView), clip: planView.box } : { fit: wholeStage(), clip: wholeStage() });
    if (open) { planTurn.wide = null; Object.assign(planTurn, homeTurn(planView && planView.box ? card().fit : cardAhead())); }
    const goal = open ? { ...planTurn } : HOUSE_REST;
    const to = tools.closeTo(goal.angle, base.angle); // the short way round
    const steady = (a, b, t) => tools.smooth(a, b, t);
    return (t) => {
      const u = easeSine(t);
      const c = card();
      const all = wholeStage();
      house.set({
        floor: 0, sec: level ? 0 : tools.parting(open ? t : 1 - t), go: level ? tools.passage(-1, level, open ? t : 1 - t) : null, angle: between(base.angle, to, u), elev: between(base.elev, goal.elev, open ? steady(0.39, 1, t) : u), near: between(base.near, 1, steady(0, 0.74, t)),
        zoom: between(base.zoom, 1, u), panX: between(base.panX, 0, u), panY: between(base.panY, 0, u), box: open ? boxBetween(all, c.fit, u) : boxBetween(c.fit, all, u), still: null, k: 0,
      });
      houseCanvas.style.clipPath = cardClip(open ? boxBetween(all, c.clip, u) : boxBetween(c.clip, all, u));
      window.SiteFlight = { toPlan: open, t };
    };
  };
  const viewNow = () => { const v = house.view; return { angle: v.angle, elev: v.elev, near: v.near, zoom: v.zoom, panX: v.panX, panY: v.panY }; };
  async function enterFloor(level) {
    if (busy || mode !== 'building') return;
    const f = plans.floors.find((item) => item.level === level);
    if (!f) return;
    busy = true;
    syncOrbitButton();
    setHover(null);
    drag = null;
    turn.on = false;
    const alive = (house || (await SiteWait.on(houseIn(20000))));
    if (alive) {
      house.play(0);
      drawGlow();
      window.dispatchEvent(new CustomEvent('site-floor-film')); /* the guide's line starts on this (ui.js goGround) */
      window.Sound && Sound.play('in');
      if (atStreet) await leaveStreet(2400); else setMode('moving');
      if (house) await moveHouse(PART_IN_MS, partFloors(true, viewNow(), level));
      landed = planView && planView.box ? null : { fit: wholeStage(), clip: wholeStage() };
      window.SiteFlight = null;
      openPlan(f, true);
    } else {
      await SiteWait.on(planImage(f));
      await fadeThrough(async () => { hideFlight(); openPlan(f); });
    }
    atStreet = false;
    busy = false;
    syncOrbitButton();
  }
  /* Back at the house; at the street where the house cannot be drawn. */
  const backAtHouse = () => {
    planFloor = null;
    livePlan = false;
    atStreet = !house;
    houseCanvas.style.clipPath = '';
    if (house) house.set({ go: null, floor: 0, sec: 0, box: null, zoom: 1, panX: 0, panY: 0, still: null, k: 0 });
    speed = 0;
    resumeAt = performance.now() + RESUME_MS;
    setMode('building');
    drawGlow();
  };
  /* Out of a plan to the house. hurried: the Orbit button's pace. */
  let peeked = null; // the pull to leave: the view it began from and how far it is, or null
  async function exitFloor(hurried = false) {
    if (busy || mode !== 'floor') return;
    busy = true;
    closeRoomCard();
    if (livePlan) {
      const base = peeked ? peeked.base : viewNow();
      const from = peeked ? peeked.t : 0;
      peeked = null;
      const move = partFloors(false, base, planFloor.level);
      setMode('moving');
      clearPlan();
      window.dispatchEvent(new CustomEvent('site-floor-leave'));
      const ms = PART_OUT_MS * (hurried ? ORBIT_HURRY : 1) * (1 - from);
      window.Sound && Sound.play('out', { seconds: ms / 1600 });
      await moveHouse(ms, (t) => move(from + (1 - from) * t));
      window.SiteFlight = null;
      backAtHouse();
    } else await fadeThrough(async () => { clearPlan(); setPlanFill(null, 0); backAtHouse(); });
    busy = false;
    drawGlow();
    syncOrbitButton();
  }

  /* ---------- The opening: the film from the air down to the street, where it stops and the visitor chooses (2026-12-30,
     owner: "after the landing stops for now give the option to start the tour or go to the house 360 model") ---------- */
  const facadeTime = () => ((flights && flights.opening && flights.opening.facade) || 525) / 60;
  const opening = { done: false, doneAt: 0 };
  const placeOpening = () => { const [w, h] = openingSize(); const box = stageBox(); const k = Math.max(box.width / w, box.height / h); placeFlight({ x: (box.width - w * k) / 2, y: (box.height - h * k) / 2, w: w * k, h: h * k }); };
  const seekFlight = (t) => new Promise((done) => {
    if (Math.abs(flightVideo.currentTime - t) < 0.01) { done(); return; }
    flightVideo.addEventListener('seeked', () => done(), { once: true });
    flightVideo.currentTime = t;
    setTimeout(done, 1500);
  });
  /* At the street: the film's last picture melts into the still of it, and the visitor may go on. */
  const reachStreet = async () => {
    if (opening.done) return;
    opening.done = true;
    opening.doneAt = performance.now();
    flightVideo.pause();
    /* The choice is given at once, not after the melt (2026-12-30, owner's iPhone: "Landing film froze"). */
    busy = false;
    syncOrbitButton();
    if (!houseStill.naturalWidth) { holdQuiet(false); return; }
    if (flightBox.hidden || flightBox.style.opacity === '0') { hideFlight(); return; }
    const melt = flightBox.animate([{ opacity: getComputedStyle(flightBox).opacity }, { opacity: 0 }], { duration: 300, easing: 'ease-out', fill: 'forwards' });
    setTimeout(() => { hideFlight(); melt.cancel(); }, 320);
  };
  async function openingToFacade({ instant = false } = {}) {
    const o = flights && flights.opening;
    if (!o) return false;
    busy = true;
    const waited = SiteWait(); // until the opening moves
    /* a player that never says it is ready does not hold the visit up */
    const ok = await Promise.race([loadFlight(o.file), wait(6000).then(() => false)]);
    if (opening.done) { waited(); return true; }
    if (!ok) { waited(); busy = false; return false; }
    holdQuiet(true);
    flightVideo.playbackRate = 1;
    placeOpening();
    if (instant) {
      await seekFlight(facadeTime());
      placeOpening();
      flightBox.hidden = false;
      flightBox.style.opacity = '1';
      waited();
      await reachStreet();
      return true;
    }
    await seekFlight(0);
    /* Skipped (the intro's Skip, 2026-12-19) before the film began. */
    if (opening.done) { waited(); return true; }
    flightBox.style.opacity = '0';
    flightBox.hidden = false;
    return new Promise((finish) => {
      let first = true;
      let over = false;
      let watch = 0;
      const done = (v) => { if (over) return; over = true; waited(); clearInterval(watch); reachStreet().then(() => finish(v)); };
      const shown = () => { if (!first) return; first = false; waited(); flightBox.style.opacity = '1'; window.dispatchEvent(new CustomEvent('site-opening')); };
      /* Not allowed to play by itself (an iPhone in Low Power Mode), or stuck: it melts into the street's still, no seek. */
      const refused = () => done(true);
      const onVideoFrame = (now, meta) => {
        if (over) return;
        if (opening.done) { done(true); return; }
        placeOpening();
        shown();
        if (meta.mediaTime >= facadeTime() - 0.5 / 60) { flightVideo.pause(); done(true); return; }
        flightVideo.requestVideoFrameCallback(onVideoFrame);
      };
      flightVideo.requestVideoFrameCallback(onVideoFrame);
      /* A safety net (owner 12-18, iPhone Safari: "freezes after I press Start"): the film's own clock is checked as well,
         in case its frame calls never come; a film that has not moved after 2.5 s counts as refused. */
      const began = performance.now();
      let at = 0;
      let movedAt = began;
      let checkedAt = began;
      let again = false;
      watch = setInterval(() => {
        if (over) return;
        if (opening.done) { done(true); return; }
        const t = flightVideo.currentTime;
        const now = performance.now();
        /* the page itself held up, or out of sight, is not the film's doing */
        if (now - checkedAt > 600 || document.hidden) movedAt = now;
        checkedAt = now;
        if (t !== at) { at = t; movedAt = now; }
        /* Stopped on the way: set going again, and after 1.8 s given up. */
        else if (t > 0.06 && now - movedAt > 600) {
          if (now - movedAt > 1800) { refused(); return; }
          if (flightVideo.paused) flightVideo.play().catch(() => {});
        }
        if (t > 0.05) { placeOpening(); shown(); }
        if (t >= facadeTime() - 0.5 / 60) { flightVideo.pause(); done(true); return; }
        /* It does not begin: the film once more, straight from the site and not from what was put together here. */
        if (t < 0.06 && !again && now - began > 900) {
          again = true;
          flightVideo.src = `${SiteNet.film(o.file)}?again`;
          movedAt = now;
          play();
          return;
        }
        if (t < 0.06 && now - began > 4500) refused();
        else if (performance.now() - began > (facadeTime() + 4) * 1000) refused();
      }, 120);
      /* refused for good only when the phone does not let it play; a film that broke has its second try above */
      const play = () => { const p = flightVideo.play(); if (p && p.catch) p.catch((error) => { if (error && error.name === 'NotAllowedError') refused(); }); };
      play();
    });
  }
  /* Straight to the street (Skip, or a visitor who asked for less motion). */
  const openingSkip = () => reachStreet();

  /* ---------- The plans ---------- */
  const pen = view.getContext('2d');
  const planImages = new Map();
  let planFloor = null;
  let planRooms = [];
  let namedOnly = []; // the guard's room: no name on the plan and no picking, lit only as the guide names it
  /* The ground floor's plan is a picture of its own on a phone, framed for its card. */
  const smallPlan = (f) => !!(f.imageSmall && window.SiteTouch && SiteTouch.small);
  const pictureOf = (f) => (smallPlan(f) ? f.imageSmall : f.image);
  const frameOf = (f) => (smallPlan(f) ? f.frameSmall : f.frame);
  /* The plan's full picture in place of its lighter copy (SiteNet), or the copy of a quality just chosen. */
  const planFrom = new Map();
  const putPlan = (f, img, from) => {
    planImages.set(f.level, Promise.resolve(img));
    planFrom.set(f.level, from);
    if (mode === 'floor' && planFloor === f && !busy) drawPlan();
  };
  const sharpenPlan = (f) => SiteNet.follow(pictureOf(f), () => planFrom.has(f.level), (img, from) => putPlan(f, img, from));
  window.addEventListener('site-quality', (event) => {
    if (event.detail.by !== 'hand' || !plans) return;
    plans.floors.filter((f) => planFrom.has(f.level)).forEach(async (f) => {
      const from = SiteNet.picture(pictureOf(f));
      if (planFrom.get(f.level) !== from) {
        const img = new Image();
        img.src = from;
        await img.decode().catch(() => null);
        if (!img.naturalWidth || SiteNet.picture(pictureOf(f)) !== from) return;
        putPlan(f, img, from);
      }
      sharpenPlan(f);
    });
  });
  const planImage = (f) => {
    if (!planImages.has(f.level)) {
      const img = new Image();
      img.src = SiteNet.picture(pictureOf(f));
      planFrom.set(f.level, img.getAttribute('src'));
      /* Decoded off the page's thread before anything draws it (2026-12-10, smoothness). */
      planImages.set(f.level, new Promise((done) => { img.onload = () => { img.decode().catch(() => {}).then(() => { bakeFill(f, img); done(img); sharpenPlan(f); }); }; img.onerror = () => done(img); }));
    }
    return planImages.get(f.level);
  };
  const sizeView = () => {
    const box = stageBox();
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    view.width = Math.round(box.width * ratio);
    view.height = Math.round(box.height * ratio);
  };
  const clearPlan = () => {
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, view.width, view.height);
    shapes.replaceChildren();
    markersBox.replaceChildren();
    planRooms = [];
    namedOnly = [];
  };
  /* The live plan: the house's own picture in the card, turned as the visitor left it, zoomed and moved by the card. */
  let landed = null; // the place the floor opened on, before there was a card (the card then closes in on it)
  const drawLivePlan = () => {
    const all = { fit: wholeStage(), clip: wholeStage() };
    let at = planView && planView.box ? { fit: cardFit(planView), clip: planView.box } : all;
    if (landed && planView && planView.box) {
      const t = smoother(clamp(planView.mix == null ? 1 : planView.mix, 0, 1));
      at = { fit: boxBetween(landed.fit, at.fit, t), clip: boxBetween(landed.clip, at.clip, t) };
      if (t >= 1) landed = null;
    }
    /* before the card is laid out the plan stays as it landed */
    const home = planView && planView.box ? homeTurn(cardFit(planView)) : planTurn.wide == null ? homeTurn(cardAhead()) : planTurn;
    if (planTurn.wide !== home.wide) Object.assign(planTurn, home);
    house.set({ go: null, floor: planFloor.level, sec: 1, near: 1, still: null, k: 0, angle: planTurn.angle, elev: planTurn.elev, box: at.fit, zoom: (planView && planView.zoom) || 1, panX: (planView && planView.panX) || 0, panY: (planView && planView.panY) || 0 });
    houseCanvas.style.clipPath = cardClip(at.clip);
    shapes.style.clipPath = houseCanvas.style.clipPath;
    placePlan();
    window.dispatchEvent(new CustomEvent('site-plan-drawn'));
  };
  /* A place of the plan picture (0..1, plans.json) in the live model: the picture is laid out along the plot (ui.js PLAN_MAP). */
  const PLAN_LINES = [[0.03225, 0.5019, -0.0573, 0.5568], [0.03692, 0.573, -0.0656, 0.5642], [0.0398, 0.5384, -0.0708, 0.5694]];
  const PLAN_UP = 0.9; // the rooms' names and outlines, metres over the floor
  const GROUND_UP = 0.1; // the outlines of the places out of doors, which lie on the ground
  /* An upper floor open as the plan lies where the ground floor does (live-house.js DOWN), so the height is the same for all. */
  const inModel = ([u, v], up = PLAN_UP, level = planFloor ? planFloor.level : 0) => { const m = PLAN_LINES[level]; return [(v - m[3]) / m[2] + 4.98, 15.01 - (u - m[1]) / m[0], up]; };
  /* The live view a card would give (ui.js aims its zoom with it): turned as now, or at its own angle. */
  const liveViewOf = (v, home = false) => { const fit = cardFit(v); return { ...house.view, go: null, floor: v.level || 0, sec: 1, near: 1, still: null, k: 0, ...(home ? homeTurn(fit) : { angle: planTurn.angle, elev: planTurn.elev }), box: fit, zoom: v.zoom || 1, panX: v.panX || 0, panY: v.panY || 0 }; };
  /* The floor's own part of its picture (0..1), the lawns beside it left out: the plan stands on the dark ground as the live
     one does (2026-12-30, the plan fills the screen, and a picture's edges would show on it). */
  const PLAN_EDGE = { 1: { x0: 0.0195, x1: 1, y0: 0.236, y1: 0.893 }, 2: { x0: 0, x1: 1, y0: 0.2135, y1: 0.927 } };
  const drawPlan = async () => {
    if (mode !== 'floor' || !planFloor) return;
    if (livePlan) { drawLivePlan(); return; }
    const img = await planImage(planFloor);
    if (mode !== 'floor' || !planFloor || livePlan) return;
    const at = planPlace();
    const ratio = view.width / stageBox().width;
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, view.width, view.height);
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (planView && planView.box) {
      /* Inside the card: clipped to its rounded box, eased from the film's frame (or the whole stage) as the plan settles. */
      const t = smoother(clamp(planView.mix == null ? 1 : planView.mix, 0, 1));
      const b = boxBetween({ x: 0, y: 0, w: stageBox().width, h: stageBox().height }, planView.box, t);
      const r = (planView.box.r || 0) * t;
      pen.save();
      pen.beginPath();
      if (pen.roundRect) pen.roundRect(b.x, b.y, b.w, b.h, r); else pen.rect(b.x, b.y, b.w, b.h);
      pen.clip();
      pen.translate(at.x + at.w / 2, at.y + at.h / 2);
      pen.rotate(at.rot || 0);
      const e = PLAN_EDGE[planFloor.level];
      if (e) {
        pen.beginPath();
        pen.rect((e.x0 - 0.5) * at.w, (e.y0 - 0.5) * at.h, (e.x1 - e.x0) * at.w, (e.y1 - e.y0) * at.h);
        pen.clip();
      }
      pen.drawImage(img, -at.w / 2, -at.h / 2, at.w, at.h);
      pen.restore();
      shapes.style.clipPath = `inset(${b.y}px ${stageBox().width - b.x - b.w}px ${stageBox().height - b.y - b.h}px ${b.x}px round ${r}px)`;
    } else {
      pen.drawImage(img, at.x, at.y, at.w, at.h);
      shapes.style.clipPath = '';
    }
    placePlan();
    window.dispatchEvent(new CustomEvent('site-plan-drawn'));
  };
  const toStage = ([u, v], at = null) => {
    if (!at && livePlan) return house.project([inModel([u, v])])[0];
    at = at || planPlace();
    const x = at.x + u * at.w;
    const y = at.y + v * at.h;
    if (!at.rot) return [x, y];
    const cx = at.x + at.w / 2;
    const cy = at.y + at.h / 2;
    const c = Math.cos(at.rot);
    const sn = Math.sin(at.rot);
    return [cx + (x - cx) * c - (y - cy) * sn, cy + (x - cx) * sn + (y - cy) * c];
  };
  /* A room's outline on the stage. seen: only where the live plan shows ground (it is cut along the side wall, live-house.js). */
  const GROUND_FROM = 1.35;
  const outlineOf = (room, seen = false) => {
    if (!livePlan) return room.outline.map((p) => toStage(p));
    const ground = !planFloor || !planFloor.level;
    const up = ground && (room.open || room.name === 'Guard Room') ? GROUND_UP : PLAN_UP;
    return house.project(room.outline.map((p) => { const at = inModel(p, up); if (seen && ground) at[0] = Math.max(GROUND_FROM, at[0]); return at; }));
  };
  const placePlan = () => {
    const place = ({ room, shape }) => shape.setAttribute('points', outlineOf(room, true).map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' '));
    namedOnly.forEach(place);
    planRooms.forEach((entry) => {
      const { room, marker } = entry;
      place(entry);
      const [x, y] = toStage(room.button);
      marker.style.transform = `translate(${x - 6}px, ${y - 8}px)`;
    });
    placeRoomCard();
  };
  const tourStopOn = (level) => {
    if (!tour) return null;
    const f = plans.floors.find((item) => item.level === level);
    const onFloor = Object.keys(tour.rooms).filter((key) => stopsOn(f).includes(key));
    if (!onFloor.length) return null;
    return onFloor.includes(tour.start) ? tour.start : onFloor[0];
  };
  /* The room pointed at: its shape lights and its dot shows its name (tour.js setHoverRoom, paintRooms). */
  let hoverRoom = null;
  let pickedRoom = null;
  /* The rooms the guide names while he talks over the plan (guide.js), lit like a pointed-at room. */
  let guideLit = [];
  const paintRooms = () => {
    planRooms.forEach((entry) => {
      const lit = entry === hoverRoom || guideLit.includes(entry.room.name);
      entry.shape.classList.toggle('hot', lit);
      entry.shape.classList.toggle('picked', entry === pickedRoom);
      entry.marker.classList.toggle('active', lit);
    });
    namedOnly.forEach(({ room, shape }) => shape.classList.toggle('hot', guideLit.includes(room.name)));
  };
  /* The room under a point of the screen (the card's pointer, ui.js), lit as the old plan lit it; its stop, or null. */
  const roomAtPoint = (cx, cy) => {
    const box = stageBox();
    const x = cx - box.left;
    const y = cy - box.top;
    return planRooms.find((entry) => {
      const pts = outlineOf(entry.room);
      let inside = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) {
        const [xi, yi] = pts[i];
        const [xj, yj] = pts[j];
        if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
      }
      return inside;
    }) || null;
  };
  const setHoverRoom = (entry) => { if (entry && entry !== hoverRoom && window.Sound) Sound.play('hover'); hoverRoom = entry; paintRooms(); if (entry && entry.walkable && planFloor && mode === 'floor') planAhead(planFloor, entry.room.stop); };
  /* On a floor's plan, what it can lead to, loaded quietly once the plan is up: the films to the other floors (kept in
     memory) and the floor's stop pictures (the files; the guide's first stop on it, and a room pointed at,
     also made ready to show). */
  const planAhead = (f, pointed = null) => {
    if (!tour || !window.Walkthrough || !Walkthrough.preload) return;
    const stops = stopsOn(f).filter((key) => tour.rooms[key]);
    /* The guide's own order (2026-12-24, owner: "after going over the ground floor the outside takes too long to load"):
       the stop he goes to from this plan is fetched at once, the others behind it as he reaches them. They came in the
       plan's order, which has the outside, his first stop, last. */
    const order = (window.SiteGuide && SiteGuide.stops) || [];
    const place = (key) => (order.includes(key) ? order.indexOf(key) : order.length);
    stops.sort((a, b) => place(a) - place(b));
    const first = order.includes(stops[0]) ? stops[0] : tourStopOn(f.level);
    Walkthrough.preload([...new Set(stops)], [...new Set([pointed, first].filter(Boolean))], pointed ? null : first);
  };
  /* The card opens on the click itself, with no wait for a possible second click (2026-12-09); a second click on the same
     room within DOUBLE_CLICK (on the room or on its card) still goes straight in. With a card open, a click on another
     room closes it and opens that room's card in the same click; on the same room it only closes it. */
  let lastPick = null;
  const pickedAgain = (entry) => !!lastPick && lastPick.entry === entry && performance.now() - lastPick.at < DOUBLE_CLICK;
  const pick = (entry) => {
    const closed = cardClosedByPress ? cardClosedTarget : null;
    cardClosedByPress = false;
    if (pickedAgain(entry)) { lastPick = null; closeRoomCard(); goInto(entry); return; }
    if (closed === entry) { lastPick = null; return; }
    lastPick = { entry, at: performance.now() };
    closeRoomCard();
    openRoomCard(entry);
  };
  const spacesOf = (level) => [...(SITE.floors[level].rooms || []), ...(SITE.floors[level].spaces || [])];
  const buildPlan = (f) => {
    shapes.replaceChildren();
    markersBox.replaceChildren();
    hoverRoom = null;
    pickedRoom = null;
    const spaces = spacesOf(f.level);
    /* The live plan has no dot or shape for the guard's rooms or the parking court (checked side by side, 2026-12-04). */
    const NOT_ON_LIVE_PLAN = NEW_UI ? ['Guard Room', 'Guard Bath'] : ['Guard Room', 'Guard Bath', 'Parking Court'];
    planRooms = f.rooms.filter((room) => !NOT_ON_LIVE_PLAN.includes(room.name)).map((room) => {
      const shape = document.createElementNS(SVG, 'polygon');
      const space = spaces.find((s) => s.name === room.name) || {};
      const walkable = !!(room.stop && tour && tour.rooms[room.stop]);
      /* As the live plan: a stop's dot, or a picture dot for a room with no stop. */
      const marker = Object.assign(document.createElement('button'), { type: 'button', className: `marker${room.stop ? '' : ' photo'}` });
      marker.dataset.room = room.index;
      marker.append(document.createElement('i'), Object.assign(document.createElement('span'), { textContent: room.name }));
      marker.setAttribute('aria-label', `${room.name}: click for details, double click ${room.stop ? 'to go in' : 'for pictures'}`);
      const entry = { room, space, shape, marker, walkable };
      [shape, marker].forEach((el) => {
        el.addEventListener('pointerenter', () => setHoverRoom(entry));
        el.addEventListener('pointerleave', () => { if (hoverRoom === entry) setHoverRoom(null); });
        el.addEventListener('click', (event) => { event.stopPropagation(); pick(entry); });
      });
      shapes.append(shape);
      markersBox.append(marker);
      return entry;
    });
    namedOnly = f.rooms.filter((room) => room.name === 'Guard Room').map((room) => {
      const shape = document.createElementNS(SVG, 'polygon');
      shapes.append(shape);
      return { room, shape };
    });
    placePlan();
  };
  /* The panel on the right (tour.js fillUnit). */
  const fillUnit = (f) => {
    $('plan-start').hidden = !tourStopOn(f.level);
    $('walk-floor').hidden = true;
    $('unit-floors').replaceChildren(...plans.floors.map((item) => {
      const button = Object.assign(document.createElement('button'), { type: 'button', textContent: detailsOf(item.level).name.replace(' Floor', '') });
      button.setAttribute('aria-pressed', String(item.level === f.level));
      button.addEventListener('click', () => switchFloor(item.level));
      return button;
    }));
    const d = detailsOf(f.level);
    $('unit-tag').textContent = `Floor ${d.number} · ${d.status}`;
    $('unit-name').textContent = d.name;
    $('unit-stats').replaceChildren(...[[d.beds, 'Beds'], [d.baths, 'Baths'], [d.area, 'm²']].map(([value, label]) => {
      const row = document.createElement('div');
      row.append(Object.assign(document.createElement('dt'), { textContent: label }), Object.assign(document.createElement('dd'), { textContent: value }));
      return row;
    }));
    $('unit-price').replaceChildren('Price', Object.assign(document.createElement('b'), { textContent: d.price }));
    $('unit-text').textContent = d.text || '';
    $('unit-rooms').replaceChildren(...(d.rooms || []).map((space) => {
      const item = document.createElement('li');
      const button = Object.assign(document.createElement('button'), { type: 'button' });
      button.append(Object.assign(document.createElement('span'), { textContent: space.name }), Object.assign(document.createElement('span'), { textContent: '→' }));
      const entry = () => planRooms.find((r) => r.room.name === space.name);
      button.addEventListener('click', () => { const e = entry(); if (e) pick(e); });
      button.addEventListener('pointerenter', () => setHoverRoom(entry() || null));
      button.addEventListener('pointerleave', () => setHoverRoom(null));
      item.append(button);
      return item;
    }));
  };
  function openPlan(f, landing = false) {
    leaveTour();
    closeStill();
    closeRoomCard();
    planFloor = f;
    livePlan = !!house; /* every floor, from the model (2026-12-30, owner: "not a picture, from the model like the ground floor") */
    if (livePlan && !landing) planTurn.wide = null; /* its own angle, each time it opens; out of the house it has just turned to it */
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, view.width, view.height);
    setMode('floor');
    setPlanFill(f, livePlan ? 0 : 1);
    buildPlan(f);
    fillUnit(f);
    drawPlan();
    planAhead(f);
    window.dispatchEvent(new CustomEvent('site-plan', { detail: f.level }));
  }
  /* Another floor's plan from the floor buttons, or the guide's way up: the plans melt into each other in place, as in the films
     before the live model (2026-12-31, owner: "make the transition between the two floors the one from before the 3D"). */
  const SWITCH_MS = 750;
  const glideFloor = async (f) => {
    const from = planFloor.level;
    const base = { ...planTurn };
    const home = homeTurn(planView && planView.box ? cardFit(planView) : cardAhead());
    const to = tools.closeTo(home.angle, base.angle); // the short way round
    peeked = null;
    setMode('moving');
    clearPlan();
    window.dispatchEvent(new CustomEvent('site-floor-glide', { detail: true }));
    await moveHouse(SWITCH_MS, (t) => {
      if (!house) return;
      const u = easeSine(t);
      const v = planView || {};
      Object.assign(planTurn, { angle: between(base.angle, to, u), elev: between(base.elev, home.elev, u) });
      house.set({ go: tools.passage(from, f.level, t), sec: 1, near: 1, still: null, k: 0, angle: planTurn.angle, elev: planTurn.elev, box: v.box ? cardFit(v) : wholeStage(), zoom: v.zoom || 1, panX: v.panX || 0, panY: v.panY || 0 });
    });
    Object.assign(planTurn, home);
    landed = null;
    openPlan(f, true);
    window.dispatchEvent(new CustomEvent('site-floor-glide', { detail: false }));
  };
  async function switchFloor(level) {
    if (busy || mode !== 'floor' || planFloor.level === level) return;
    const f = plans.floors.find((item) => item.level === level);
    busy = true;
    closeRoomCard();
    window.Sound && Sound.play('glide');
    if (livePlan && house) await glideFloor(f);
    else {
      if (!house) await SiteWait.on(planImage(f));
      await fadeThrough(async () => openPlan(f));
    }
    busy = false;
  }
  /* Down from a stop to its floor's plan: a plain fade. */
  async function planFromStop(level) {
    const f = plans.floors.find((item) => item.level === level);
    if (!f) return;
    busy = true;
    window.Sound && Sound.play('leave');
    if (!house) await SiteWait.on(planImage(f));
    atStreet = false;
    await fadeThrough(async () => openPlan(f));
    busy = false;
  }
  /* Walk through this floor (walk.js startGuide): the stop picked on the plan, else the family lounge on the first floor and
     the living room on the others. */
  $('plan-start').addEventListener('click', () => {
    if (!planFloor) return;
    const picked = pickedRoom && pickedRoom.walkable ? pickedRoom.room.stop : null;
    enterTour(picked || (planFloor.level === 1 ? 'family' : 'living'));
  });

  /* ---------- The room card, floating over its room (tour.js openRoomCard, placeRoomCard) ---------- */
  const card = { el: $('room-card'), target: null };
  const ROOM_CARD_WIDE = { grow: 1.4, minWidth: 420, maxWidth: 0.6, maxHeight: 0.7, edge: 16, top: 76, bottom: 76 };
  /* On a phone (2026-12-13, touch.js) the card is narrower and may use nearly the whole screen's height (app.css lets its
     words scroll); held upright it takes the screen's width. */
  const ROOM_CARD_PHONE = { grow: 1.4, minWidth: 300, maxWidth: 0.62, maxHeight: 0.9, edge: 10, top: 54, bottom: 10 };
  let ROOM_CARD = ROOM_CARD_WIDE;
  const roomCardSize = () => {
    const phone = window.SiteTouch && SiteTouch.small;
    ROOM_CARD = !phone ? ROOM_CARD_WIDE : window.innerHeight > window.innerWidth ? { ...ROOM_CARD_PHONE, minWidth: 9999, maxWidth: 1, top: 64 } : ROOM_CARD_PHONE;
  };
  function openRoomCard(entry) {
    if (mode !== 'floor' || busy) return;
    const { room, space, walkable } = entry;
    card.target = entry;
    $('room-card-tag').textContent = detailsOf(planFloor.level).name;
    $('room-card-name').textContent = room.name;
    let size = '';
    if (space.rect && !space.noSize) {
      const w = space.rect[2] - space.rect[0];
      const d = space.rect[3] - space.rect[1];
      size = `About ${w.toFixed(1)} × ${d.toFixed(1)} m · ${Math.round(w * d)} m²`;
    }
    $('room-card-size').textContent = size;
    $('room-card-note').textContent = space.note || '';
    $('room-card-finish').replaceChildren(...[['Floor', space.floor], ['Walls', space.walls]].filter(([, v]) => typeof v === 'string').flatMap(([label, value]) => [
      Object.assign(document.createElement('dt'), { textContent: label }),
      Object.assign(document.createElement('dd'), { textContent: value }),
    ]));
    $('room-card-go').textContent = walkable ? 'Go inside' : 'See pictures';
    card.el.hidden = false;
    pickedRoom = entry;
    placeRoomCard();
    popRoomCard(card.el);
    window.Sound && Sound.play('card');
    paintRooms();
  }
  /* The card pops up (2026-12-10, owner: "the cards on the floor plan should pop up with an animation"): from the click's
     own frame, 200 ms, from 0.92 with a slight overshoot as it fades in; again on each new room picked (as live). */
  function popRoomCard(el) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (el.popping) el.popping.cancel();
    el.popping = el.animate([
      { opacity: 0, transform: 'scale(0.92)' },
      { opacity: 1, transform: 'scale(1.015)', offset: 0.7 },
      { opacity: 1, transform: 'scale(1)' },
    ], { duration: 200, easing: 'cubic-bezier(0.25, 0.8, 0.35, 1)' });
  }
  function placeRoomCard() {
    if (card.el.hidden || !card.target) return;
    roomCardSize();
    const points = card.target.room.outline.map(toStage);
    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    const left = Math.min(...xs);
    const right = Math.max(...xs);
    const top = Math.min(...ys);
    const bottom = Math.max(...ys);
    const W = window.innerWidth;
    const H = window.innerHeight;
    const width = Math.round(Math.min(Math.max((right - left) * ROOM_CARD.grow, ROOM_CARD.minWidth), W * ROOM_CARD.maxWidth, W - 2 * ROOM_CARD.edge));
    const minHeight = Math.round(Math.min((bottom - top) * ROOM_CARD.grow, H * ROOM_CARD.maxHeight));
    const el = card.el;
    el.style.width = `${width}px`;
    el.style.minHeight = `${minHeight}px`;
    const height = el.offsetHeight;
    const cx = (left + right) / 2;
    const cy = (top + bottom) / 2;
    el.style.left = `${Math.round(Math.min(Math.max(cx - width / 2, ROOM_CARD.edge), W - width - ROOM_CARD.edge))}px`;
    el.style.top = `${Math.round(Math.min(Math.max(cy - height / 2, ROOM_CARD.top), Math.max(ROOM_CARD.top, H - height - ROOM_CARD.bottom)))}px`;
  }
  function closeRoomCard() {
    if (card.el.hidden) return;
    window.Sound && Sound.play('card-close');
    fadeRoomCard(card.el);
    card.el.hidden = true;
    card.target = null;
    pickedRoom = null;
    paintRooms();
  }
  /* The card goes at once (2026-12-10, owner: "make the clicking to remove the card faster and more responsive"): a copy
     of it, which takes no clicks, fades and shrinks away over 100 ms from the same frame (as live). */
  function fadeRoomCard(el) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ghost = el.cloneNode(true);
    ghost.removeAttribute('id');
    ghost.setAttribute('aria-hidden', 'true');
    ghost.style.pointerEvents = 'none';
    el.after(ghost);
    ghost.animate([{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(0.96)' }], { duration: 100, easing: 'ease-in', fill: 'forwards' }).finished.then(() => ghost.remove(), () => ghost.remove());
  }
  /* A press on the card closes it at once (2026-12-10; it used to wait 450 ms for a possible second click); a second press
     within DOUBLE_CLICK still goes inside, like "Go inside", and is taken by nothing under it (as live). */
  let cardTap = null;
  let swallowClick = false;
  window.addEventListener('pointerdown', (event) => {
    swallowClick = false;
    if (cardTap && performance.now() - cardTap.at < DOUBLE_CLICK && card.el.hidden && mode === 'floor') {
      const t = cardTap.target;
      cardTap = null;
      swallowClick = true;
      event.stopImmediatePropagation();
      goInto(t);
      return;
    }
    cardTap = null;
    if (card.el.hidden || !card.el.contains(event.target) || event.target.closest('button')) return;
    const t = card.target;
    /* The second click of a double click on a room lands on its card, now open at once: still straight in. */
    if (t && pickedAgain(t)) {
      lastPick = null;
      closeRoomCard();
      swallowClick = true;
      goInto(t);
      return;
    }
    closeRoomCard();
    if (t) cardTap = { target: t, at: performance.now() };
  }, true);
  window.addEventListener('click', (event) => {
    if (!swallowClick) return;
    swallowClick = false;
    event.stopPropagation();
    event.preventDefault();
  }, true);
  $('room-card-go').addEventListener('click', () => { const t = card.target; closeRoomCard(); if (t) goInto(t); });
  /* A click anywhere closes the card, not only on the card (2026-12-06, owner, as the live site); the ×, Esc and a click on the card do too. A click on the plan that closes the card does only that. */
  let cardClosedByPress = false;
  let cardClosedTarget = null;
  window.addEventListener('pointerdown', (event) => {
    cardClosedByPress = false;
    if (card.el.hidden || card.el.contains(event.target)) return;
    cardClosedTarget = card.target;
    closeRoomCard();
    cardClosedByPress = true;
  }, true);
  window.addEventListener('click', () => { setTimeout(() => { cardClosedByPress = false; }, 0); }, true);
  $('room-card-close').addEventListener('click', closeRoomCard);
  /* In: the room's stop. No room pictures any more (2026-12-30, owner). */
  function goInto(entry) {
    if (entry.walkable) enterTour(entry.room.stop);
  }

  /* ---------- Pictures: a stop's strip (bottom right) and the picture opened full screen ---------- */
  const strip = $('tour-views');
  const stillBox = $('tour-still');
  let stripList = [];
  let showing = -1;
  let inspecting = false;
  const fillStrip = (list) => {
    stripList = list;
    strip.replaceChildren(...list.map((item, i) => {
      const button = Object.assign(document.createElement('button'), { type: 'button', title: 'See this view' });
      button.append(Object.assign(document.createElement('img'), { loading: 'lazy', src: item.file, alt: '' })); /* lazy: the new interface hides this strip, and its pictures were all fetched on every arrival, beside the rooms (2026-12-23) */
      button.addEventListener('click', () => (showing === i ? closeStill() : openStill(i)));
      button.addEventListener('pointerdown', (event) => event.stopPropagation());
      return button;
    }));
    strip.hidden = list.length < 1;
  };
  /* Gold sand (owner 12-11: "a golden sand animation when going into images from right to left, into and between images,
     with a sound effect"): the picture comes in from the right behind a wave of gold mist, over the room when
     a picture opens and over the last picture when moving between them, with the card whoosh. */
  const stillImage = $('tour-still-image');
  const stillUnder = Object.assign(document.createElement('img'), { className: 'tour-still-under', alt: '' });
  const sand = Object.assign(document.createElement('canvas'), { className: 'tour-still-sand' });
  stillImage.before(stillUnder);
  stillImage.after(sand);
  stillUnder.style.visibility = 'hidden';
  const SAND_MS = 850;
  let sandId = 0;
  /* Owner 12-11: "make it similar to the fog in the floor plan". The wave is the plan's gold mist (live3d.js roomSwirl: the
     same warped drifting noise, its deep-to-bright gold), drawn over the whole screen at half size. */
  let fog = null;
  const fogGl = () => {
    if (fog !== null) return fog;
    fog = false;
    const gl = sand.getContext('webgl', { premultipliedAlpha: true, alpha: true });
    if (!gl) return fog;
    const shader = (type, text) => { const sh = gl.createShader(type); gl.shaderSource(sh, text); gl.compileShader(sh); return sh; };
    const prog = gl.createProgram();
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, 'attribute vec2 at; varying vec2 uv; void main() { uv = at * 0.5 + 0.5; gl_Position = vec4(at, 0.0, 1.0); }'));
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, `precision highp float;
      uniform float time; uniform float lead; uniform float tail; uniform float aspect; uniform float flip; varying vec2 uv;
      float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float noise(vec3 x) {
        vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(hash(i), hash(i + vec3(1.0, 0.0, 0.0)), f.x), mix(hash(i + vec3(0.0, 1.0, 0.0)), hash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
                   mix(mix(hash(i + vec3(0.0, 0.0, 1.0)), hash(i + vec3(1.0, 0.0, 1.0)), f.x), mix(hash(i + vec3(0.0, 1.0, 1.0)), hash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
      }
      float fbm(vec3 p) { float v = 0.0; float a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; } return v; }
      void main() {
        float t = time;
        vec2 q = vec2(flip > 0.5 ? 1.0 - uv.x : uv.x, uv.y); /* back a picture: the same wave from the left */
        vec3 p = vec3(q.x * aspect * 2.6 + t * 1.1, q.y * 2.6, t * 0.35);
        vec3 warp = vec3(fbm(p + vec3(0.0, 0.0, t * 0.4)), fbm(p + vec3(5.2, 1.3, 2.1) - t * 0.3), 0.0);
        float d = fbm(p + 1.8 * warp);
        float billow = smoothstep(0.3, 0.75, d);
        float wisp = (fbm(vec3(q * vec2(aspect, 1.0) * 5.0, t * 0.9)) - 0.5) * 0.18;
        float x = q.x + wisp;
        float cover = smoothstep(lead - 0.12, lead + 0.06, x) * (1.0 - smoothstep(tail - 0.06, tail + 0.12, x));
        float density = clamp(0.84 + 0.3 * billow, 0.0, 0.97);
        vec3 deep = vec3(0.30, 0.19, 0.07);
        vec3 bright = vec3(0.93, 0.72, 0.42);
        vec3 colour = mix(deep, bright, clamp(0.25 + billow * 0.75, 0.0, 1.0));
        float a = cover * density;
        gl_FragColor = vec4(colour * a, a);
      }`));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return fog;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const at = gl.getAttribLocation(prog, 'at');
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    fog = { gl, time: gl.getUniformLocation(prog, 'time'), lead: gl.getUniformLocation(prog, 'lead'), tail: gl.getUniformLocation(prog, 'tail'), aspect: gl.getUniformLocation(prog, 'aspect'), flip: gl.getUniformLocation(prog, 'flip') };
    return fog;
  };
  const sandDone = () => {
    if (fog) { fog.gl.clearColor(0, 0, 0, 0); fog.gl.clear(fog.gl.COLOR_BUFFER_BIT); }
    stillImage.style.clipPath = '';
    stillBox.style.background = '';
    stillUnder.style.visibility = 'hidden';
  };
  /* The gold mist rolls in from the right until it fills nearly the whole screen, then drifts off to the left, the new
     picture standing where it has passed. */
  const sandSweep = (opening, back = false) => {
    const id = ++sandId;
    const w = stillBox.clientWidth;
    const h = stillBox.clientHeight;
    sand.width = Math.max(2, Math.round(w / 2));
    sand.height = Math.max(2, Math.round(h / 2));
    const f = fogGl();
    if (!f) { sandDone(); return; }
    f.gl.viewport(0, 0, sand.width, sand.height);
    stillBox.style.background = opening ? 'transparent' : '';
    stillUnder.style.visibility = opening ? 'hidden' : 'visible';
    stillImage.style.clipPath = back ? `inset(0 ${w}px 0 0)` : `inset(0 0 0 ${w}px)`;
    const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
    const seed = Math.random() * 50;
    const start = performance.now();
    const step = (now) => {
      if (id !== sandId) return;
      const t = Math.min(1, (now - start) / SAND_MS);
      /* Owner 12-11: "dont cover the whole screen, do less a little": a band about 70% of the screen wide crossing it. */
      const mid = 1.48 - 2.96 * (0.5 - 0.5 * Math.cos(Math.PI * t));
      const lead = mid - 0.35;
      const tail = mid + 0.35;
      const cut = Math.max(0, Math.min(w, (tail - 0.08) * w));
      stillImage.style.clipPath = back ? `inset(0 ${cut}px 0 0)` : `inset(0 0 0 ${cut}px)`;
      f.gl.uniform1f(f.time, seed + (now - start) / 1000);
      f.gl.uniform1f(f.lead, lead);
      f.gl.uniform1f(f.tail, tail);
      f.gl.uniform1f(f.aspect, w / h);
      f.gl.uniform1f(f.flip, back ? 1 : 0);
      f.gl.drawArrays(f.gl.TRIANGLE_STRIP, 0, 4);
      if (t < 1) requestAnimationFrame(step);
      else sandDone();
    };
    requestAnimationFrame(step);
  };
  let stillWait = null;
  /* by: -1 when stepping back a picture (owner 12-11: "reverse the animation when moving to the left image"). */
  function openStill(i, by) {
    const item = stripList[i];
    if (!item) return;
    const opening = stillBox.hidden;
    const back = !opening && (by !== undefined ? by < 0 : i < showing);
    if (!opening) stillUnder.src = stillImage.src;
    SiteNet.show(stillImage, item.file);
    if (stillWait) stillWait();
    stillWait = null;
    if (!stillImage.complete) { stillWait = SiteWait(); stillImage.addEventListener('load', stillWait, { once: true }); stillImage.addEventListener('error', stillWait, { once: true }); }
    $('tour-still-title').textContent = item.title || '';
    $('tour-still-title').hidden = !item.title;
    stillBox.hidden = false;
    sandSweep(opening, back);
    if (window.Sound) Sound.play('card');
    showing = i;
    strip.querySelectorAll('button').forEach((b, k) => b.classList.toggle('is-on', k === i));
  }
  function closeStill() {
    if (stillWait) stillWait();
    stillWait = null;
    sandId += 1;
    sandDone();
    stillBox.hidden = true;
    showing = -1;
    strip.querySelectorAll('button').forEach((b) => b.classList.remove('is-on'));
    if (inspecting) {
      inspecting = false;
      strip.hidden = true;
      app.classList.remove('inspecting');
    }
  }
  /* Escape closes the still first (money-tour.js). The left and right arrow keys step through the pictures, going round at
     either end; with none open, right opens the first and left the last (money-tour.js, 2026-12-04, owner: "the arrows
     should move me through the images not the panorama"). */
  window.addEventListener('keydown', (event) => {
    if (NEW_UI) return;
    if (event.key === 'Escape' && !stillBox.hidden) { event.stopImmediatePropagation(); closeStill(); return; }
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    if (event.altKey || event.ctrlKey || event.metaKey || (event.target.closest && event.target.closest('input, textarea, select, dialog'))) return;
    if (!stripList.length || (stillBox.hidden && strip.hidden)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const by = event.key === 'ArrowRight' ? 1 : -1;
    const from = stillBox.hidden || showing < 0 ? (by > 0 ? -1 : 0) : showing;
    openStill((from + by + stripList.length) % stripList.length, by);
  }, true);
  $('tour-still-back').addEventListener('click', closeStill);
  $('tour-still-image').addEventListener('click', closeStill);
  /* ---------- The walkthrough ---------- */
  const W = window.Walkthrough;
  const levelOfStop = (key) => { const f = plans.floors.find((item) => stopsOn(item).includes(key)); return f ? f.level : null; };
  async function enterTour(key) { return enterTourAt(key, null); }
  /* From the ground floor's plan to the stop in the street, one real move through the model (2026-12-30, owner: "make the
     transition from the plan to the front of the house real ... from the model to the place of the stop's 360"): the floors come
     back down, the street comes in round the house in daylight, and the camera goes round to the front and, over the houses
     across the street, down to the very place, direction and lens of the stop's 360 picture, which the model then melts into. */
  const FLY_STOP = 'outside';
  const FLY_MS = 5600;
  const fliesTo = (key) => key === FLY_STOP && mode === 'floor' && livePlan && !planFloor.level && !!house;
  /* A stop's 360 view as a camera of the model (docs/LIVE-HOUSE.md: x = X - 4.98, z = 15.01 - Y): its picture is 16:9, covering
     the stage. Matched to the model by eye and by its edges (2026-12-30): the picture was taken 0.38 m higher than tour.json says
     and looks 0.45 degrees lower; a new street picture needs this measured again. */
  const STREET_UP = 0.38;
  const STREET_DIP = -0.45;
  const stopCamera = (key, end) => {
    const v = W.viewAt(key, end);
    const box = stageBox();
    const w = Math.max(box.width, (box.height * 16) / 9);
    const h = (w * 9) / 16;
    const [yaw, pitch] = [180 - v.yaw, v.pitch + STREET_DIP].map((a) => (a * Math.PI) / 180);
    return { p: [v.eye[0] + 4.98, 15.01 - v.eye[2], v.eye[1] + STREET_UP], d: [Math.sin(yaw) * Math.cos(pitch), Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch)], reach: 13, fov: v.fov, box: { x: (box.width - w) / 2, y: (box.height - h) / 2, w, h } };
  };
  async function flyToStop(key, end) {
    busy = true;
    syncOrbitButton();
    closeRoomCard();
    closeStill();
    setHover(null);
    W.preload([], [key], key).catch(() => {});
    const base = viewNow();
    const from = planView && planView.box ? { fit: cardFit(planView), clip: planView.box } : { fit: wholeStage(), clip: wholeStage() };
    const to = tools.closeTo(0, base.angle); // the front of the house
    peeked = null;
    house.play(0);
    setMode('moving');
    clearPlan();
    window.dispatchEvent(new CustomEvent('site-floor-leave'));
    window.Sound && Sound.play('out', { seconds: FLY_MS / 1600 });
    await moveHouse(FLY_MS, (t) => {
      if (!house) return;
      const s = tools.smooth;
      const open = s(0, 0.42, t);
      const all = wholeStage();
      house.set({
        sec: tools.parting(1 - clamp(t / 0.52, 0, 1)), angle: between(base.angle, to, s(0, 0.8, t)), elev: between(base.elev, 42, s(0.12, 0.92, t)), near: between(base.near, 1, open),
        zoom: between(base.zoom, 1, open), panX: between(base.panX, 0, open), panY: between(base.panY, 0, open), box: boxBetween(from.fit, all, open),
        still: stopCamera(key, end), k: s(0.3, 1, t), day: s(0.18, 0.68, t),
      });
      houseCanvas.style.clipPath = cardClip(boxBetween(from.clip, all, open));
    });
    /* landed: the 360 picture melts in over the model, which stands behind it in the same place */
    const tourBox = $('tour');
    tourBox.style.opacity = '0';
    setPlanFill(null, 0);
    planFloor = null;
    livePlan = false;
    atStreet = false;
    hideFlight();
    try {
      await W.enter(key, end);
      await frame();
      await tourBox.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700, easing: 'ease-in-out' }).finished.catch(() => {});
    } finally {
      tourBox.style.opacity = '';
      setMode('show');
      houseCanvas.style.clipPath = '';
      if (house) house.set({ ...HOUSE_REST, sec: 0, box: null, zoom: 1, panX: 0, panY: 0, still: null, k: 0, day: 0 });
      busy = false;
      syncOrbitButton();
    }
  }
  async function enterTourAt(key, end) {
    if (busy) return;
    if (fliesTo(key)) { await flyToStop(key, end); return; }
    busy = true;
    syncOrbitButton();
    window.Sound && Sound.play('enter');
    await fadeThrough(async () => {
      setHover(null);
      closeRoomCard();
      closeStill();
      clearPlan();
      setPlanFill(null, 0);
      planFloor = null;
      livePlan = false;
      hideFlight();
      setMode('show');
      await W.enter(key, end);
    });
    busy = false;
    syncOrbitButton();
  }
  function leaveTour() {
    if (mode !== 'show') return;
    W.leave();
    points.hide();
    strip.hidden = true;
    closeStill();
  }
  window.addEventListener('walk-stop', (event) => {
    const stop = tour && tour.rooms[event.detail];
    points.show((stop && stop.points) || []);
  });
  W.onDraw = (moving) => points.place(moving);
  /* Leave the tour (in the street): back to the house view, with the live veil. */
  W.onLeave = async () => {
    if (busy || mode !== 'show') return;
    busy = true;
    window.Sound && Sound.play('leave');
    await fadeThrough(async () => {
      leaveTour();
      backAtHouse();
    });
    busy = false;
    syncOrbitButton();
  };

  /* The stop's detail dots (tour-points.js). */
  const points = (() => {
    const layer = $('hud-points');
    const svg = $('hud-line');
    const line = $('hud-polyline');
    const box = $('hud-box');
    let dots = [];
    let open = null;
    let closing = 0;
    let reveal = 0;
    const LINE_MS = 180;
    const shut = () => {
      open = null;
      clearTimeout(reveal);
      box.hidden = true;
      box.classList.remove('is-in');
      svg.classList.remove('on');
      line.style.transition = 'none';
      line.style.strokeDasharray = '';
      line.style.strokeDashoffset = '';
      dots.forEach((dot) => dot.el.classList.remove('is-open'));
    };
    const place = (moving = false) => {
      if (layer.hidden) return;
      /* No dot near or over a button (tour-points.js, 2026-11-19, owner: "don't add a dot near or over a button"): the
         ways' labels, the bottom row, the picture strip and the walkthrough button, 28 px round each, and the doorways. */
      const stageRect = stageBox();
      const CLEAR = 28;
      const near = [...document.querySelectorAll('.tour-door:not([hidden]), .tour-doors-bottom > *, .tour-views:not([hidden]), .start-walk:not([hidden])')]
        .map((el) => el.getBoundingClientRect())
        .filter((r) => r.width > 0)
        .map((r) => ({ left: r.left - stageRect.left - CLEAR, right: r.right - stageRect.left + CLEAR, top: r.top - stageRect.top - CLEAR, bottom: r.bottom - stageRect.top + CLEAR }));
      const onButton = (x, y) => near.some((r) => x > r.left && x < r.right && y > r.top && y < r.bottom) || !!W.wayAt(x, y);
      dots.forEach((dot) => {
        const at = !moving && W.toScreen({ yaw: dot.point.yaw, pitch: dot.point.pitch });
        const shown = !!at && Math.abs(at.x) < 0.94 && Math.abs(at.y) < 0.9 && !onButton(at.left, at.top);
        dot.el.hidden = !shown;
        if (shown) { dot.x = at.left; dot.y = at.top; dot.el.style.transform = `translate(${dot.x}px, ${dot.y}px)`; }
        if (!shown && open === dot) shut();
      });
      if (!open) return;
      const rect = stageBox();
      const width = box.offsetWidth;
      const height = box.offsetHeight;
      const reach = 64;
      const right = open.x + reach + width < rect.width - 16;
      const up = open.y - reach - height > 64;
      const cornerX = right ? open.x + reach : open.x - reach;
      const cornerY = up ? open.y - reach : open.y + reach;
      box.style.transform = `translate(${right ? cornerX : cornerX - width}px, ${up ? cornerY - height : cornerY}px)`;
      box.classList.toggle('at-bottom-right', up && !right);
      box.classList.toggle('at-top-left', !up && right);
      box.classList.toggle('at-top-right', !up && !right);
      const elbowX = open.x + (cornerX - open.x) * 0.55;
      line.setAttribute('points', `${open.x},${open.y} ${elbowX},${cornerY} ${cornerX},${cornerY}`);
      svg.classList.add('on');
    };
    const openDot = (dot) => {
      clearTimeout(closing);
      if (open === dot) return;
      shut();
      open = dot;
      dot.el.classList.add('is-open');
      svg.classList.toggle('is-room', dot.point.room);
      box.classList.toggle('is-room', dot.point.room);
      $('hud-title').textContent = dot.point.title;
      $('hud-text').textContent = dot.point.text;
      box.hidden = false;
      place();
      const length = line.getTotalLength();
      line.style.transition = 'none';
      line.style.strokeDasharray = `${length}`;
      line.style.strokeDashoffset = `${length}`;
      line.getBoundingClientRect();
      line.style.transition = `stroke-dashoffset ${LINE_MS}ms cubic-bezier(0.3, 0.7, 0.3, 1)`;
      line.style.strokeDashoffset = '0';
      reveal = setTimeout(() => {
        if (open !== dot) return;
        line.style.transition = 'none';
        line.style.strokeDasharray = '';
        line.style.strokeDashoffset = '';
        box.classList.add('is-in');
      }, LINE_MS - 30);
    };
    const leave = () => { clearTimeout(closing); closing = setTimeout(shut, 450); };
    box.addEventListener('pointerenter', () => clearTimeout(closing));
    box.addEventListener('pointerleave', leave);
    return {
      show(list) {
        shut();
        dots.forEach((dot) => dot.el.remove());
        dots = list.map((point) => {
          const el = Object.assign(document.createElement('button'), { type: 'button', className: `hud-dot${point.room ? ' is-room' : ''}` });
          el.setAttribute('aria-label', point.title);
          const dot = { el, point, x: 0, y: 0 };
          el.addEventListener('pointerenter', () => openDot(dot));
          el.addEventListener('pointerleave', leave);
          el.addEventListener('focus', () => openDot(dot));
          el.addEventListener('blur', leave);
          el.addEventListener('click', () => (open === dot ? shut() : openDot(dot)));
          el.addEventListener('pointerdown', (event) => event.stopPropagation());
          layer.append(el);
          return dot;
        });
        layer.hidden = !dots.length;
        place();
      },
      hide() { shut(); layer.hidden = true; },
      place,
    };
  })();

  /* ---------- The Orbit button and Whole house view (tour.js goToOrbit): from a stop, its plan first (a fade), a brief
     hold, then the flight out; from a plan, the flight out at the button's quicker pace ---------- */
  /* The floor film, floor switch or quick turn under way brought to its end at once (Next pressed during it, 2026-12-22);
     false if none is under way. */
  const finishMove = () => {
    if (houseMove) { houseMove.at = houseMove.ms; return true; }
    const film = !flightVideo.paused && !flightVideo.ended && flightVideo.duration ? flightVideo : null;
    if (!film || !busy) return false;
    film.currentTime = film.duration;
    return true;
  };
  async function goToOrbit() {
    if (busy || mode === 'building') return;
    if (mode === 'show') {
      const level = levelOfStop(W.room);
      if (level === null || W.busy) return;
      await planFromStop(level);
      await wait(250);
    }
    if (mode === 'floor') await exitFloor(true);
  }
  $('to-orbit').addEventListener('click', goToOrbit);
  $('nav-orbit').addEventListener('click', goToOrbit);
  $('start-walk').addEventListener('click', () => { if (tour) enterTour(tour.start); });

  /* Every room's pictures, once the house is in. */
  let restKept = false;
  const keepRest = () => {
    if (restKept || fromFile) return;
    restKept = true;
    afterHouse()
      .then(() => (window.Walkthrough && Walkthrough.keepAll ? Walkthrough.keepAll() : null))
      .catch(() => {});
  };
  /* What the guided tour (guide.js, 2026-12-11) and the new interface (ui.js, 2026-12-17) drive. */
  window.SiteGuideHooks = {
    enterFloor,
    exitFloor: () => exitFloor(),
    switchFloor,
    showHouse,
    showStreet,
    get atStreet() { return atStreet; },
    get houseReady() { return !!house; },
    get hoverLevel() { return hoverLevel; },
    /* The turning house's floor under a point of the screen (0, 1, 2), or null. */
    houseFloorAt: (x, y) => (mode === 'building' && !busy ? floorAt(x, y) : null),
    /* Turning the live plan by hand: across turns it, up and down tilts it, a twist of two fingers (degrees, clockwise) turns it with them. */
    get livePlan() { return mode === 'floor' && livePlan; },
    turnPlan(dx, dy, twist = 0) {
      if (mode !== 'floor' || !livePlan || busy) return;
      const box = stageBox();
      planTurn.angle -= (dx * 185) / Math.max(395, Math.min(box.width, box.height * 1.16)) - twist;
      planTurn.elev = clamp(planTurn.elev + (dy * 97) / box.height, 32, 88);
      drawPlan();
    },
    /* The plan back at its own angle, eased (Whole plan). */
    async straightenPlan(ms = 320) {
      if (mode !== 'floor' || !livePlan || busy || !planView || houseMove) return;
      const from = { ...planTurn };
      const home = homeTurn(cardFit(planView));
      const to = tools.closeTo(home.angle, from.angle); // the short way round
      if (Math.abs(to - from.angle) + Math.abs(home.elev - from.elev) < 0.1) return;
      await moveHouse(ms, (t) => { if (mode !== 'floor' || !livePlan || busy) return; const u = easeSine(t); planTurn.angle = between(from.angle, to, u); planTurn.elev = between(from.elev, home.elev, u); drawPlan(); });
    },
    get planTurned() { return livePlan ? [planTurn.angle, planTurn.elev] : null; },
    /* Where a place of the plan would be on the stage in a card's view, and how much of the stage the whole floor takes. */
    livePlanPoint: (v, p) => house.project([inModel(p, PLAN_UP, v.level || 0)], liveViewOf(v))[0],
    livePlanSize: (v, turned = false) => house.planSize(liveViewOf(v, !turned)), // at its own angle, or as turned now
    /* Pinch to leave (2026-12-17, owner: "give an indication that if i keep pinching it will leave the house"): k 0..1 shows
       the way out's first moments, following the fingers; let go there, exitFloor carries on from them. */
    peekOut(k) {
      if (mode !== 'floor' || busy || !planFloor || !livePlan) return;
      if (!(k > 0.001)) { if (peeked) { peeked = null; window.SiteFlight = null; drawPlan(); shapes.style.opacity = ''; } return; }
      if (!peeked) peeked = { base: viewNow(), t: 0 };
      peeked.t = clamp(k, 0, 1) * 0.24;
      partFloors(false, peeked.base, planFloor.level)(peeked.t);
      window.SiteFlight = null;
    },
    enterTour: (key, end) => enterTourAt(key, end),
    fliesTo,
    planFromStop,
    finishMove,
    goToOrbit,
    openStill,
    closeStill,
    unlockFilms,
    keepRest,
    opening: {
      /* the film to the street, ms */
      get length() { return facadeTime() * 1000; },
      toFacade: openingToFacade,
      skip: openingSkip,
      get done() { return opening.done; },
    },
    /* The plan inside the interface's card: { box: {x, y, w, h, r}, bounds, zoom, panX, panY, mix } or null. */
    setPlanView(v) {
      planView = v;
      if (!v) shapes.style.clipPath = '';
      if (mode === 'floor' && planFloor) drawPlan();
    },
    /* The card's pointer (ui.js): lights the room under it with its mist; returns its stop (null off a room). */
    hoverPlanAt(cx, cy) {
      if (mode !== 'floor' || !planFloor) return null;
      const entry = cx == null ? null : roomAtPoint(cx, cy);
      if (entry !== hoverRoom) setHoverRoom(entry);
      return entry && entry.walkable ? entry.room.stop : null;
    },
    /* A room lit by name (ui.js: a pressed room's dot on touch screens), or none. */
    hoverPlanRoom(name) {
      if (mode !== 'floor' || !planFloor) return;
      const entry = name ? planRooms.find((item) => item.room.name === name) || null : null;
      if (entry !== hoverRoom) setHoverRoom(entry);
    },
    get planView() { return planView; },
    /* Plan picture (0..1) to the stage, through the plan as it is placed now. */
    planToStage: (p) => toStage(p),
    /* The plan's place now: { x, y, w, h, rot } on the stage (rot about the picture's centre). */
    planPlaceNow: () => planPlace(),
    planImageSize: () => (plans ? { w: plans.width, h: plans.height } : { w: 1600, h: 900 }),
    get plans() { return plans; },
    get tour() { return tour; },
    levelOfStop: (key) => levelOfStop(key),
    get mode() { return mode; },
    get busy() { return busy; },
    get planLevel() { return planFloor ? planFloor.level : null; },
    get pictureCount() { return stripList.length; },
    lightRooms(names) { guideLit = names || []; paintRooms(); },
    /* The floors the guide names over the orbit ("two floors and a roof annex"), lit as a pointed-at floor, no tip or click. */
    /* Where the camera goes to round the turning house as the guide describes it; a drag, a pinch or a move of the site ends it. */
    houseView({ near, elev }, seconds = 3) {
      if (!house || busy || mode !== 'building' || atStreet) return;
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      glide = { at: 0, seconds, near: [house.view.near, clamp(near, NEAR[0], NEAR[1])], elev: [house.view.elev, clamp(elev, ELEV[0], ELEV[1])] };
    },
    lightFloors(levels) { if (hoverLevel !== null) return; glowTargets.fill(0); (levels || []).forEach((level) => { glowTargets[level] = 1; }); },
    /* Where a floor's front corner is on screen (the hover tip's dot), for the guide's floor names; null off the orbit. */
    floorSpot(level) {
      if (!house || atStreet || mode !== 'building' || busy) return null;
      const box = stageBox();
      const [x, y] = house.cornerOf(level);
      return { x: box.left + x, y: box.top + y };
    },
  };

  /* ---------- Wheel and keys (tour.js step; owner: wheel up steps in, down steps out, everywhere) ---------- */
  const step = (direction) => {
    if (busy) return;
    if (mode === 'building') {
      if (direction > 0) enterFloor(hoverLevel ?? 0);
    } else if (mode === 'floor') {
      if (direction < 0) { exitFloor(); return; }
      const entry = hoverRoom || pickedRoom || planRooms.find((r) => r.walkable) || planRooms[0];
      if (!entry) return;
      lastPick = null;
      closeRoomCard();
      goInto(entry);
    } else if (mode === 'show' && direction < 0 && !W.busy) {
      const level = levelOfStop(W.room);
      if (level !== null) planFromStop(level);
    }
  };
  let wheelTotal = 0;
  let wheelUntil = 0;
  window.addEventListener('wheel', (event) => {
    if (NEW_UI) return;
    if (event.target.closest && event.target.closest('.room-panel')) return;
    const scroller = event.target.closest && event.target.closest('.unit, dialog');
    if (scroller && scroller.scrollHeight > scroller.clientHeight + 1) return;
    if (!stillBox.hidden) return;
    const now = performance.now();
    if (busy || now < wheelUntil) { wheelTotal = 0; return; }
    wheelTotal += event.deltaY;
    if (Math.abs(wheelTotal) < 36) return;
    const direction = wheelTotal < 0 ? 1 : -1;
    wheelTotal = 0;
    wheelUntil = now + 950;
    step(direction);
  }, { passive: true });
  window.addEventListener('keydown', (event) => {
    if (NEW_UI) return;
    if (event.target.closest && event.target.closest('input, textarea, select, dialog')) return;
    if (event.key === 'Escape') {
      if (!stillBox.hidden) closeStill();
      else if (!card.el.hidden) closeRoomCard();
      else if (!$('answers-panel').hidden) closeAnswers();
      else step(-1);
      return;
    }
    if (mode === 'show') return;
    if (event.key === 'ArrowDown' || event.key === 'PageDown') step(1);
    if (event.key === 'ArrowUp' || event.key === 'PageUp') step(-1);
  });
  const onResize = () => {
    sizeView();
    if (house) { const box = stageBox(); house.resize(box.width, box.height); }
    if (mode === 'floor') drawPlan();
    if (!opening.done && flights) placeOpening();
  };
  window.addEventListener('resize', onResize);
  /* Phones (2026-12-15, owner's iPhone screenshots: the orbit film filled only the bottom-left of the screen while the
     floor names sat in the right place): a phone browser can change the page's size (its bars sliding, a turn) with no
     resize event, so the stage's size is checked every frame and everything placed again when it changes. */
  /* PERFORMANCE PHASE 01: watched by a ResizeObserver (and the phone's visual viewport) instead of reading the stage's
     box every frame, which forced a layout each frame whenever something had changed on the page. */
  let placedFor = '';
  const keepPlaced = () => {
    const box = stageBox();
    const size = `${Math.round(box.width)}x${Math.round(box.height)}`;
    if (size !== placedFor) {
      const first = !placedFor;
      placedFor = size;
      if (!first) onResize();
    }
  };
  let placeQueued = false;
  const queuePlaced = () => { if (placeQueued) return; placeQueued = true; requestAnimationFrame(() => { placeQueued = false; keepPlaced(); }); };
  if (window.ResizeObserver) new ResizeObserver(queuePlaced).observe(stage);
  else window.addEventListener('resize', queuePlaced);
  if (window.visualViewport) visualViewport.addEventListener('resize', queuePlaced);
  window.addEventListener('orientationchange', queuePlaced);
  queuePlaced();

  /* The live site's ring cursor: it grows over a floor, a room or a button. */
  if (!NEW_UI && matchMedia('(hover: hover) and (pointer: fine)').matches) {
    window.addEventListener('pointermove', (event) => {
      cursor.hidden = false;
      cursor.style.transform = `translate(${event.clientX}px, ${event.clientY}px)`;
      cursor.classList.toggle('hot', hoverLevel !== null || hoverRoom !== null || !!(event.target.closest && event.target.closest('button')) || !!document.querySelector('#tour:not([hidden]) .tour-way.is-hot'));
    });
  }

  /* ---------- Questions (answers.js) ---------- */
  const answersPanel = $('answers-panel');
  function closeAnswers() {
    answersPanel.hidden = true;
    $('nav-answers').setAttribute('aria-expanded', 'false');
    app.classList.remove('guide-open');
  }
  function openAnswers() {
    answersPanel.hidden = false;
    answersPanel.scrollTop = 0;
    $('nav-answers').setAttribute('aria-expanded', 'true');
    app.classList.add('guide-open');
  }
  $('answers-list').replaceChildren(...ANSWERS.map(({ topic, items }, index) => {
    const answered = items.filter((item) => item.a).length;
    const block = Object.assign(document.createElement('details'), { className: 'answer-topic', open: index === 0 });
    const summary = document.createElement('summary');
    summary.append(Object.assign(document.createElement('b'), { textContent: topic }), Object.assign(document.createElement('small'), { textContent: `${answered} of ${items.length} answered` }));
    const list = document.createElement('dl');
    items.forEach(({ q, a }) => {
      const answer = Object.assign(document.createElement('dd'), { textContent: a || 'Not confirmed yet. Ask the office.' });
      answer.classList.toggle('unanswered', !a);
      list.append(Object.assign(document.createElement('dt'), { textContent: q }), answer);
    });
    block.append(summary, list);
    return block;
  }));
  $('nav-answers').addEventListener('click', () => (answersPanel.hidden ? openAnswers() : closeAnswers()));
  $('answers-close').addEventListener('click', closeAnswers);

  /* ---------- Book a visit (visit.js): reported as received only once this site's server has saved it ---------- */
  const visitForm = $('visit-form');
  const visitResult = $('visit-result');
  const visitCopy = $('visit-copy');
  const VISITS_SAVED = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  const bookVisit = () => $('visit').showModal();
  if (!VISITS_SAVED) ['open-tour', 'answers-ask'].forEach((id) => { $(id).hidden = true; });
  $('open-tour').addEventListener('click', bookVisit);
  $('answers-ask').addEventListener('click', bookVisit);
  $('visit-close').addEventListener('click', () => $('visit').close());
  $('visit').addEventListener('close', () => { visitForm.hidden = false; visitResult.hidden = true; });
  visitForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const visit = { name: visitForm.elements.name.value.trim(), phone: visitForm.elements.phone.value.trim(), homes: [SITE.name], at: new Date().toISOString() };
    const send = $('visit-send');
    send.disabled = true;
    send.textContent = 'Sending…';
    let saved = false;
    try {
      const response = await fetch('/api/visits', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(visit) });
      saved = response.ok;
    } catch { saved = false; }
    send.disabled = false;
    send.textContent = 'Request my visit';
    $('visit-message').textContent = saved ? 'We have your request. The office will call you to confirm your visit.' : 'Your request was not sent. Copy your details and send them to the office.';
    $('visit-summary').textContent = `Name: ${visit.name}\nPhone: ${visit.phone}`;
    visitCopy.hidden = saved;
    visitCopy.textContent = 'Copy my details';
    visitForm.hidden = true;
    visitResult.hidden = false;
    visitResult.focus();
    if (saved) visitForm.reset();
  });
  visitCopy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('visit-summary').textContent); visitCopy.textContent = 'Copied'; }
    catch { getSelection().selectAllChildren($('visit-summary')); }
  });

  /* ---------- Start: the opening film, then the live site's model for the lit floors, with the loading bar showing how much
     of it is in ---------- */
  /* A film too big for the web host (GitHub Pages takes files up to 100 MB) goes up in pieces: <film>.parts holds how
     many, <film>.part1, .part2 ... are its bytes in order. When the whole film is not there, the pieces are fetched
     together and joined back into the same film. */
  /* The opening film, the first big file, is what the line is judged by before anything else is known: if after its first
     moments the rest of it would take longer than OPENING_WAIT, it is left for its light copy (SiteNet). */
  const OPENING_WAIT = 8000;
  const OPENING_LOOK = 1200;
  /* the 720 copy is taken only if it is in within this long, else the 480 one */
  const OPENING_WAIT_720 = 5000;
  /* The full film's first moments come in small pieces, each asked for once the last is in (2026-12-24): a whole film
     stopped halfway went on filling a slow, far line for seconds with what the host had already sent, and the light copy
     waited behind it. Each piece is about LOOK_PIECE_MS of the line; the rest follows in one go once the line is judged. */
  const LOOK_PIECE_MS = 500;
  const LOOK_PIECE = [128 * 1024, 4 * 1024 * 1024];
  const fetchOpening = async (url, onBytes) => {
    const [light, middle] = SiteNet.copies(url);
    for (;;) {
      const from = SiteNet.film(url);
      const cut = new AbortController();
      const judged = from === light || (from !== url && from === middle) || SiteNet.choice !== 'auto';
      /* another quality chosen on the loading page meanwhile */
      const again = () => { if (SiteNet.choice !== 'auto' && SiteNet.film(url) !== from) cut.abort(); };
      window.addEventListener('site-quality', again);
      try {
        const got = judged ? await fetchWhole(from, onBytes, cut.signal) : await fetchLooking(from, onBytes, cut.signal, (left, total, perMs) => {
          if (left / perMs <= OPENING_WAIT) return true;
          /* under the rate the full film needs, so never judged as a fast line */
          const small = middle !== light && (total * 0.42) / perMs < OPENING_WAIT_720;
          SiteNet.judge(Math.min((perMs * 8) / 1000, small ? 6.9 : 2.4));
          return false;
        });
        if (!got) continue;
        return got;
      } catch (error) {
        if (!cut.signal.aborted) throw error;
      } finally { window.removeEventListener('site-quality', again); }
    }
  };
  /* The film in pieces until OPENING_LOOK has passed, then the rest; null if goOn(bytes left, bytes in all, bytes per ms)
     says no. A host that keeps the film in parts (fetchWhole) gives it whole. */
  const fetchLooking = async (url, onBytes, signal, goOn) => {
    const pieces = [];
    let have = 0;
    let total = 0;
    let began = 0;
    let looked = false;
    let size = LOOK_PIECE[0];
    let file = null; /* which file the pieces are of */
    do {
      const response = await fetch(url, { signal, headers: { Range: `bytes=${have}-${looked ? '' : have + size - 1}` } });
      if (!response.ok) return fetchWhole(url, onBytes, signal);
      const whole = response.status !== 206;
      /* A piece the browser had saved of an older film, with the rest of the new one, froze on its first picture
         (2026-12-30, owner's iPhone): pieces of two files are never put together. */
      const mark = `${response.headers.get('ETag')} ${(response.headers.get('Content-Range') || '').split('/')[1]}`;
      if (!whole && file !== null && mark !== file) { response.body.cancel().catch(() => {}); return fetchWhole(url, onBytes, signal, 'reload'); }
      file = mark;
      total = Number(whole ? response.headers.get('Content-Length') : (response.headers.get('Content-Range') || '').split('/')[1]) || 0;
      if (whole) { pieces.length = 0; have = 0; }
      const from = performance.now();
      const before = have;
      began = began || from;
      const reader = response.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        pieces.push(value);
        have += value.length;
        onBytes(have, total);
        /* no pieces to be had: judged while it comes, as it was before */
        const ms = performance.now() - from;
        if (whole && !looked && total && ms > OPENING_LOOK) {
          looked = true;
          if (!goOn(total - have, total, have / ms)) { reader.cancel().catch(() => {}); return null; }
        }
      }
      if (whole) break;
      if (have === before) throw new Error(`${url}: an empty piece`);
      const now = performance.now();
      const perMs = (have - before) / Math.max(1, now - from);
      size = Math.round(Math.min(LOOK_PIECE[1], Math.max(LOOK_PIECE[0], perMs * LOOK_PIECE_MS)));
      if (!looked && have < total && now - began > OPENING_LOOK) {
        looked = true;
        if (!goOn(total - have, total, perMs)) return null;
      }
    } while (have < total);
    return URL.createObjectURL(new Blob(pieces, { type: 'video/mp4' }));
  };
  const fetchWhole = async (url, onBytes, signal, cache = 'default') => {
    let responses = [await fetch(url, { signal, cache })];
    if (!responses[0].ok) {
      const count = await fetch(`${url}.parts`).then((r) => (r.ok ? r.text() : '0')).then((t) => parseInt(t, 10) || 0);
      if (!count) throw new Error(`${url}: ${responses[0].status}`);
      responses = await Promise.all(Array.from({ length: count }, (_, i) => fetch(`${url}.part${i + 1}`)));
      if (responses.some((r) => !r.ok)) throw new Error(`${url}: a piece is missing`);
    }
    const total = responses.reduce((s, r) => s + (Number(r.headers.get('Content-Length')) || 0), 0);
    const pieces = responses.map(() => []);
    let got = 0;
    await Promise.all(responses.map(async (response, i) => {
      const reader = response.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        pieces[i].push(value);
        got += value.length;
        onBytes(got, total);
      }
    }));
    return URL.createObjectURL(new Blob(pieces.flat(), { type: 'video/mp4' }));
  };
  (async () => {
    try {
      [plans, photos, tour, flights] = await Promise.all([loadData('plans'), loadData('photos'), W.ready, loadData('flights')]);
      photos = photos || {};
      $('orbit-frame').after(planFill);
      planFill.after(houseCanvas);
      houseCanvas.style.visibility = 'hidden';
      setPlanFill(null, 0);
      sizeView();
      /* PERFORMANCE PHASE 01 (owner 12-19, "Follow the new brief": Start waits only for what the first view needs): the
         start screen's bar is the opening film, then the house's pictures (2026-12-23: no longer the 3D model). */
      /* What is coming in now, in words on the loading page (ui.js TEXT) */
      const tellStage = (stage) => { window.SiteLoadStage = stage; window.dispatchEvent(new CustomEvent('site-load', { detail: window.SiteLoadProgress })); };
      const tellOpening = (got, total) => {
        if (!total) return;
        window.SiteLoadProgress = Math.max(window.SiteLoadProgress || 0, Math.min(1, got / total) * 0.95); /* never back, if the light copy takes over */
        window.dispatchEvent(new CustomEvent('site-load', { detail: window.SiteLoadProgress }));
      };
      /* Phones on a slow connection (2026-12-15, owner: "reduce the loading time so that i can test it on a phone with a
         bad connection"): a phone gets light copies made for its screen: every flight at 854 x 480 in flights/phone/ (6 MB
         instead of 31 MB); the films' frames and timing are the same. */
      if (window.SiteTouch && SiteTouch.small) {
        if (flights) flights = JSON.parse(JSON.stringify(flights).replace(/"flights\/(?!phone\/)/g, '"flights/phone/'));
      }
      /* The opening film first, alone on the connection (owner 12-17: "there should be no change to how fast the site
         loads"): the 3D model only starts once it is in. */
      const upright = !!(window.SiteTouch && SiteTouch.small) && (() => { const b = stageBox(); return b.height > b.width; })();
      if (upright && flights && flights.opening && flights.opening.tall) Object.assign(flights.opening, { file: flights.opening.tall, facade: flights.opening.tallFacade, upright: true });
      const openingFile = flights && flights.opening && flights.opening.file;
      if (openingFile) {
        tellStage('loadFilm');
        const url = await fetchOpening(openingFile, tellOpening).catch(() => null);
        if (url) filmUrls.set(openingFile, url);
        await loadFlight(openingFile);
      }
      /* The street's still, the film's last picture, is part of the first view: Start waits for the whole of it. */
      const stills = pictureIn(houseStill, upright ? 'ui/street-tall.jpg' : 'ui/street.jpg');
      tellStage('loadStill');
      window.SiteFirstView = stills;
      /* The room card shown once, all but invisible, under the loading screen (2026-12-10, smoothness): the first card
         opened on a plan stopped the page for 350-550 ms (its glass, words and glow put together the first time); after
         that it opens in a frame. */
      {
        const el = card.el;
        Object.assign(el.style, { opacity: '0.01', pointerEvents: 'none', left: '0px', top: '0px', width: '420px' });
        $('room-card-tag').textContent = detailsOf(1).name || 'First floor';
        $('room-card-name').textContent = 'Family Living';
        $('room-card-size').textContent = 'About 5.0 × 4.0 m · 20 m²';
        $('room-card-note').textContent = 'A bright room with a view over the courtyard.';
        $('room-card-finish').replaceChildren(...['Floor', 'Porcelain', 'Walls', 'Paint'].map((text, i) => Object.assign(document.createElement(i % 2 ? 'dd' : 'dt'), { textContent: text })));
        el.hidden = false;
        void el.offsetHeight;
        await frame();
        await frame();
        el.hidden = true;
        Object.assign(el.style, { opacity: '', pointerEvents: '' });
      }
      setMode('building');
      requestAnimationFrame(loop);
      /* The new interface leads from here (ui.js): it plays the descent, the 360° tour and the rest through
         window.SiteGuideHooks. The old loading screen and its Play button are gone. */
      $('loading').hidden = true;
      window.SiteReady = true;
      window.dispatchEvent(new CustomEvent('site-ready'));
      const startHouse = async () => {
        let made = null;
        const lost = (why) => {
          console.warn('[house] the live house stopped:', why);
          tellHouse(null);
          window.SiteOrbitLive = false;
          if (!made || house !== made) return;
          const move = houseMove;
          houseMove = null;
          house = null;
          turn.on = false;
          peeked = null;
          houseCanvas.style.visibility = 'hidden';
          if (mode === 'building') { atStreet = true; window.dispatchEvent(new CustomEvent('site-house-lost')); }
          else if (mode === 'floor' && livePlan) { livePlan = false; setPlanFill(planFloor, 1); drawPlan(); }
          if (move) move.done();
        };
        try {
          const [mod, model] = await houseFiles();
          if (!window.THREE) throw new Error('three.js did not load');
          if (!window.DecompressionStream) throw new Error('the browser cannot unpack the model');
          /* Built once the opening is over: given to the graphics card during the descent, it froze the film (2026-12-24). */
          await openingOver();
          const small = !!(window.SiteTouch && SiteTouch.small);
          made = mod.createLiveHouse({ THREE: window.THREE, canvas: houseCanvas, small, maxPixels: housePixels(), motionScale: small ? 0.8 : 1, minScale: small ? 0.4 : 0.5, slowMs: small ? 38 : 24, onPresent: onHouseFrame, onError: lost });
          const box = stageBox();
          made.resize(box.width, box.height);
          if (!(await made.load(model))) throw new Error('the model could not be built');
          tools = mod;
          house = made;
          house.set({ ...HOUSE_REST });
          window.SiteOrbitLive = true;
          tellHouse(1);
          window.dispatchEvent(new CustomEvent('site-orbit-live'));
          syncHouse();
        } catch (error) {
          console.warn('[house] the live house could not be shown:', error);
          tellHouse(null);
          if (made) { if (house === made) house = null; made.dispose(); }
        }
      };
      /* Asked for again from the message that it did not come (ui.js). */
      window.addEventListener('site-house-again', () => {
        if (house || window.SiteHouseProgress !== null) return;
        houseJob = null;
        tellHouse(0);
        startHouse();
      });
      started.then(startHouse);
    } catch (error) {
      $('loading').querySelector('p').textContent = `Could not start: ${error.message}`;
    }
  })();
})();
