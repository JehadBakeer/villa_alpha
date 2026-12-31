/* The new interface (2026-12-17), built from the owner's "Wareef UI Boards" PDF: one guided player instead of the old
   menus, cards and buttons (owner: "remove and forget all the ui currently built and make the things that you see in the
   pdf"). The tour starts with one choice, the guide moves the visitor from scene to scene, and the visitor can take
   control at any moment:
     board 2   the descent with no controls, the front of the house held, one button: a tour round the villa,
     board 3   (its 360 tour is gone) the house at rest, turned by hand,
     board 4   the floor's plan in a card (floor tabs, zoom, whole plan, the tour starts by itself), plan -> front door,
     board 5   the guided rooms (floor picker, details, room name, caption, progress, next | pause | previous | plan),
     board 6   pause or a drag hands the camera to the visitor; play takes it back to the guide's way, same moment,
     board 7   the plan from a room: a dot and a view cone, "back to <room>" at the same angle; the floor list,
     board 8   another floor: its plan first, its start, the camera goes down to it,
     board 9   the end, a visit request, a welcome back on the next visit,
     board 10  a computer: the same, with the details beside the scene and full screen,
     board 12  the motion rules: saved places per floor, pause holds, failures keep the last picture, reduced motion.
   The films, the stops and the voice are the site's own (app.js, walkthrough.js, guide.js); this file only draws the
   controls and asks them for what happens (window.SiteGuideHooks, window.SiteGuide, window.Walkthrough). */
(() => {
  'use strict';
  const root = document.getElementById('wx');
  if (!root) return;
  const html = document.documentElement;
  const H = () => window.SiteGuideHooks || null;
  const G = () => window.SiteGuide || null;
  const W = () => window.Walkthrough || null;
  const ar = () => html.lang !== 'en';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const touch = !!(window.SiteTouch && window.SiteTouch.touch);
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const frame = window.SiteFrame || (() => new Promise((done) => requestAnimationFrame(done)));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const smooth = (t) => t * t * (3 - 2 * t);
  const easeOut = (t) => 1 - (1 - t) * (1 - t) * (1 - t);
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const DIGITS = '٠١٢٣٤٥٦٧٨٩';
  /* Numbers in Arabic-Indic digits in Arabic (board 10: "٤ × ٤٫٢ م", "نحو ١٧ م²"). */
  const num = (value) => (ar() ? String(value).replace(/\d/g, (d) => DIGITS[d]).replace(/\./g, '٫') : String(value));
  const store = {
    get(key) { try { return JSON.parse(localStorage.getItem(key)); } catch (error) { return null; } },
    set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (error) { /* private window */ } },
    drop(key) { try { localStorage.removeItem(key); } catch (error) { /* private window */ } },
  };

  /* The guide's hints show once per visitor, ever (owner 12-18: "make the hint for playing the guide show once on the site"). */
  const hintsSeen = store.get('wareef-hints-seen') || {};
  const seenHint = (key) => { hintsSeen[key] = true; store.set('wareef-hints-seen', hintsSeen); };
  let planAutoNow = !hintsSeen.planAuto; /* shown through the first guided plan only */
  /* "Press play to continue the tour" by the play button: the first pause only, ever (owner 12-18). */
  /* No hint tooltips (owner 12-19: "remove the one tooltip, there's no need"); the guide's facts stay. */
  const pausedTip = () => {};

  /* ---------- Words (the boards' own, in Arabic; English beside them) ---------- */
  const TEXT = {
    brand: ['الفا', 'Alpha'],
    landWord: ['الفا', 'Alpha'], /* the big name behind the house on the loading page (owner 12-30) */
    loading: ['جاري تجهيز الجولة', 'Getting the tour ready'],
    /* What is coming in on the loading page, by app.js's window.SiteLoadStage (owner 12-22: "make the loading say what its loading") */
    loadFilm: ['جارٍ تحميل الفيلم الافتتاحي', 'Loading the opening film'],
    loadStill: ['جارٍ تحميل صورة المنزل', 'Loading the view of the house'],
    startTour: ['ابدأ الجولة', 'Start the tour'],
    streetTour: ['ابدأ الجولة', 'Start the tour'],
    restHint: ['مرّر على أي دور لتراه، واضغط لتدخله', 'Point at a floor to see it, click to go in'],
    restHintTouch: ['اضغط على دور لتراه، واضغط مرة أخرى لتدخله', 'Tap a floor to see it, tap again to go in'],
    restHintOrbit: ['اسحب لتدوير المنزل، ومرّر على أي دور لتراه، واضغط لتدخله', 'Drag to turn the house, point at a floor to see it, click to go in'],
    orbitLoading: ['جارٍ تحميل المنزل ثلاثي الأبعاد', 'Loading the 3D house'],
    orbitFailed: ['تعذّر تحميل المنزل ثلاثي الأبعاد', 'The 3D house could not load'],
    orbitAgain: ['إعادة المحاولة', 'Try again'],
    restHintOrbitTouch: ['اسحب لتدوير المنزل، واضغط على دور لتراه، ثم اضغط مرة أخرى لتدخله', 'Drag to turn the house, tap a floor to see it, tap again to go in'],
    teachTurn: ['اسحب لتدوير المنزل', touch ? 'Swipe to turn the house' : 'Drag to turn the house'],
    teachEnter: [touch ? 'اضغط مرتين على أي دور لتدخله' : 'اضغط على أي دور لتدخله', touch ? 'Double-tap any floor to go in' : 'Click any floor to go in'],
    teachLook: ['اسحب لتشوف المكان بنفسك', touch ? 'Swipe to look around' : 'Drag to look around'],
    freeNote: ['اختر غرفة لتدخلها، أو ابدأ جولة الدور', 'Pick a room to go in, or start the floor tour'],
    /* Each loading page picture's name and what it shows, in the order of SHOWS (2026-12-26, owner: "a description for each") */
    landShows: [
      ['فيلا الفا', 'فيلا في الرياض من دورين وملحق على السطح، ٤ غرف نوم وبناء نحو ٣٦٤ م².', 'Alpha villa', 'A villa in Riyadh: two floors and a roof annex, 4 bedrooms and about 364 m² built.'],
      ['المدخل الرئيسي', 'باب من الخشب بين إضاءتين هادئتين، وبجواره نافذة المجلس.', 'Main entrance', 'A wooden door between two soft wall lights, with the majlis window beside it.'],
      ['المجلس', 'جلسة للضيوف بجوار نافذة عالية تطل على المدخل.', 'Majlis', 'Seating for guests beside a tall window that looks onto the entrance.'],
      ['صالة العائلة', 'جلسة واسعة بجوار الدرج، بزجاج يطل على الفناء.', 'Family living', 'A wide sofa beside the stair, with glass onto the courtyard.'],
      ['غرفة الطعام', 'طاولة لثمانية أشخاص بجوار زجاج عالٍ يطل على الفناء.', 'Dining room', 'A table for eight beside tall glass onto the courtyard.'],
      ['المطبخ', 'جزيرة واسعة وخزائن فاتحة بلمسات من الخشب، بجوار الحديقة الخلفية.', 'Kitchen', 'A wide island and light cabinets with touches of wood, beside the rear garden.'],
      ['الحديقة الخلفية', 'حديقة مسوّرة خلف المنزل، بجلسة تحت برجولة.', 'Rear garden', 'A walled garden behind the house, with seating under a pergola.'],
    ],
    landCity: ['الرياض', 'Riyadh'],
    landGround: ['الدور الأرضي', 'Ground floor'],
    landNext: ['الصورة التالية', 'Next picture'],
    landPrev: ['الصورة السابقة', 'Previous picture'],
    mute: ['بدون صوت', 'Mute'],
    unmute: ['تشغيل الصوت', 'Turn sound on'],
    lang: ['English', 'العربية'],
    full: ['ملء الشاشة', 'Full screen'],
    fullOff: ['إنهاء ملء الشاشة', 'Exit full screen'],
    hintPause: [touch ? 'اضغط هنا لإيقاف الحركة' : 'اضغط هنا لإيقاف الحركة', touch ? 'Tap here to stop the movement' : 'Click here to stop the movement'],
    barTurn: ['دوران', 'Turning'],
    barStill: ['متوقف', 'Stopped'],
    rising: ['ترتفع الكاميرا وينكشف الدور', 'The camera rises and the floor opens up'],
    planAuto: ['الجولة تبدأ تلقائيا', 'The tour starts by itself'],
    planTouched: ['توقف التشغيل أثناء التكبير', 'Paused while you look at the plan'],
    planStart: ['بدء الجولة', 'Start the tour'],
    startFloor: (level) => [`بدء جولة ${FLOORS[level][0]}`, `Start the ${FLOORS[level][2].toLowerCase()} tour`],
    zoomIn: ['تكبير', 'Zoom in'],
    zoomOut: ['تصغير', 'Zoom out'],
    whole: ['كامل المخطط', 'Whole plan'],
    floorMat: ['الأرضية', 'Floor'],
    wallMat: ['الجدران', 'Walls'],
    aboutRoom: ['عن الغرفة', 'About the room'],
    houseView: ['خارج المنزل', 'House view'],
    planOf: (level) => [`مخطط ${FLOORS[level][1]}`, `${FLOORS[level][2]} plan`],
    startDoor: ['نبدأ من باب الفيلا', 'We start at the front door'],
    drag: ['اسحب لتشوف المكان بنفسك', 'Drag to look around'],
    nextHint: ['انتقل للغرفة التالية', 'Go to the next room'],
    pausedCaption: ['اضغط تشغيل لمتابعة الجولة', 'Press play to continue the tour'],
    pausedPill: ['توقف مؤقت', 'Paused'],
    plan: ['المخطط', 'Plan'],
    next: ['الغرفة التالية', 'Next room'],
    prev: ['الغرفة السابقة', 'Previous room'],
    pause: ['إيقاف مؤقت', 'Pause'],
    play: ['تشغيل', 'Play'],
    floorPick: ['اختيار الدور', 'Choose a floor'],
    details: ['تفاصيل المكان', 'Details'],
    youAreIn: (room) => [`أنت في ${room}`, `You are in: ${room}`],
    backTo: (room) => [`العودة إلى ${room}`, `Back to ${room}`],
    startMark: ['البداية', 'Start'],
    startFrom: (level) => [['البداية من أمام الفيلا', 'البداية من أعلى الدرج', 'البداية من مجلس السطح'][level], ['Starts in front of the villa', 'Starts at the top of the stairs', 'Starts in the roof majlis'][level]],
    lastHere: (room) => [`آخر مكان زرته: ${room}`, `Where you left off: ${room}`],
    continueFrom: (room) => [`تابع من ${room}`, `Continue from ${room}`],
    restartFloor: ['ابدأ هذا الدور من البداية', 'Start this floor from the beginning'],
    dims: ['الأبعاد', 'Size'],
    area: ['المساحة', 'Area'],
    about: (n) => [`نحو ${n} م²`, `About ${n} m²`],
    metres: (a, b) => [`${a} × ${b} م`, `${a} × ${b} m`],
    finishes: ['التشطيبات', 'Finishes'],
    locate: (room) => [`موقع ${room} في المخطط`, `Show ${room} on the plan`],
    close: ['إغلاق', 'Close'],
    endTitle: ['انتهت جولة الفا', 'That was the Alpha tour'],
    endFacts: ['٤ غرف نوم، بناء نحو ٣٦٤ م²', '4 bedrooms · about 364 m² built'],
    demoTitle: ['هنا تنتهي النسخة التجريبية', 'The demo ends here'],
    demoText: ['الدور الأرضي والدور الأول متاحان الآن بالكامل. الملحق العلوي قيد التجهيز.', 'The ground and first floors are open now. The roof annex is still being prepared.'],
    demoGround: ['ادخل الدور الأرضي', 'See the ground floor'],
    demoBack: ['متابعة الجولة', 'Carry on looking'],
    visitBtn: ['احجز زيارة', 'Book a visit'],
    backToPlan: ['العودة للمخطط', 'Back to the plan'],
    visitTitle: ['احجز زيارة', 'Book a visit'],
    visitSub: ['نتواصل معك لتنسيق الموعد', 'We will contact you to arrange a time'],
    makeTitle: ['أنشئ جولة', 'Create a tour'],
    makeSub: ['نصنع جولة مثل هذه لمنزل آخر', 'We make a tour like this one for another home'],
    makeType: ['ما نوع المنزل؟', 'What kind of home is it?'],
    typeVilla: ['فيلا', 'Villa'],
    typeFlat: ['شقة', 'Apartment'],
    typeDuplex: ['دوبلكس', 'Duplex'],
    typeOther: ['نوع آخر', 'Something else'],
    needType: ['اختر نوع المنزل', 'Please choose the kind of home'],
    makeSent: ['وصل طلبك. سنتواصل معك بخصوص الجولة.', 'Your request arrived. We will contact you about the tour.'],
    city: ['المدينة', 'City'],
    name: ['الاسم', 'Name'],
    phone: ['رقم الجوال', 'Mobile number'],
    whatsappNumber: ['رقم الواتساب', 'WhatsApp number'],
    optional: ['(اختياري)', '(optional)'],
    visitWhen: ['متى ترغب بالزيارة؟', 'When would you like to visit?'],
    whenDay: ['خلال يوم', 'Within a day'],
    whenWeek: ['خلال أسبوع', 'Within a week'],
    whenTwoWeeks: ['خلال أسبوعين', 'Within two weeks'],
    whenMonth: ['خلال شهر', 'Within a month'],
    needWhen: ['اختر موعد الزيارة', 'Please choose when to visit'],
    sendIn: (s) => [`يمكنك الإرسال بعد ${s} ث`, `You can send again in ${s} s`],
    send: ['إرسال الطلب', 'Send request'],
    cancel: ['إلغاء', 'Cancel'],
    sending: ['جاري الإرسال…', 'Sending…'],
    sentShort: ['تم الإرسال ✓', 'Sent ✓'],
    sent: ['وصل طلبك. سنتواصل معك لتنسيق الموعد.', 'Your request arrived. We will contact you to arrange a time.'],
    failed: ['تعذر إرسال الطلب حاليا. بياناتك محفوظة هنا، حاول مرة أخرى بعد قليل.', 'We could not send your request just now. Your details are kept here; please try again shortly.'],
    failedContact: ['تعذر إرسال الطلب حاليا. تواصل معنا مباشرة:', 'We could not send your request just now. Reach us directly:'],
    retry: ['إعادة المحاولة', 'Try again'],
    needName: ['اكتب اسمك', 'Please enter your name'],
    needPhone: ['اكتب رقم جوال صحيح', 'Please enter a valid mobile number'],
    needWhatsapp: ['اكتب رقم واتساب صحيح أو اتركه فارغا', 'Please enter a valid WhatsApp number, or leave it empty'],
    done: ['تم', 'Done'],
    welcome: ['أهلا بعودتك', 'Welcome back'],
    fromStart: ['شاهد الجولة من البداية', 'Watch the tour from the start'],
    trouble: ['تعذر تحميل هذا المشهد', 'This scene could not load'],
    nextShort: ['التالي', 'Next'],
    prevShort: ['السابق', 'Back'],
    skip: ['تخطي', 'Skip'],
    skipIntro: ['تخطي المقدمة', 'Skip the intro'],
    goRoom: (room) => [`الذهاب إلى ${room}`, `Go to ${room}`],
    call: ['اتصال', 'Call'],
    whatsappUs: ['راسلنا على واتساب', 'Message us on WhatsApp'],
    whatsappSoon: ['واتساب متاح قريبا', 'WhatsApp is coming soon'],
    visitChat: ['السلام عليكم، أرغب في زيارة فيلا الفا.', 'Hello, I would like to visit Alpha villa.'],
    makeChat: ['السلام عليكم، أرغب في إنشاء جولة ثلاثية الأبعاد لمنزلي.', 'Hello, I would like a 3D tour made for my home.'],
  };
  /* [short Arabic, Arabic title, English] for each floor */
  /* Direct contact for visit requests (owner to fill in): shown when a request cannot be sent, and on the end sheet. */
  const CONTACT = { whatsapp: '966540639213', phone: '' };
  const FLOORS = [['الأرضي', 'الدور الأرضي', 'Ground floor'], ['الأول', 'الدور الأول', 'First floor'], ['الملحق', 'الملحق العلوي', 'Roof annex']];
  const t = (key, ...args) => { const v = TEXT[key]; const pair = typeof v === 'function' ? v(...args) : v; return ar() ? pair[0] : pair[1]; };
  const floorShort = (level) => (ar() ? FLOORS[level][0] : FLOORS[level][2].split(' ')[0]);
  const floorTitle = (level) => (ar() ? FLOORS[level][1] : FLOORS[level][2]);
  const ROOMS = {
    outside: ['أمام الفيلا', 'In front of the villa'],
    frontcourt: ['المدخل الرئيسي', 'Main entrance'],
    majlis: ['المجلس', 'Majlis'],
    dining: ['غرفة الطعام', 'Dining room'],
    courtyard: ['الفناء الداخلي', 'Inner courtyard'],
    living: ['صالة العائلة', 'Family living'],
    kitchen: ['المطبخ', 'Kitchen'],
    garden: ['الحديقة الخلفية', 'Rear garden'],
    sidepath: ['الممر الجانبي', 'Side path'],
    upperhall: ['البهو العلوي', 'Upper hall'],
    family: ['صالة العائلة العلوية', 'Family lounge'],
    primary: ['الجناح الرئيسي', 'Primary suite'],
    bed02: ['غرفة النوم ٢', 'Bedroom 2'],
    bed03: ['غرفة النوم ٣', 'Bedroom 3'],
    bed04: ['غرفة النوم ٤', 'Bedroom 4'],
    roofmajlis: ['مجلس السطح', 'Roof majlis'],
    roofterrace: ['التراس الأمامي', 'Front terrace'],
    sideterrace: ['التراس الجانبي', 'Side terrace'],
    serviceterrace: ['تراس الخدمة', 'Service terrace'],
  };
  const roomName = (key) => (ROOMS[key] ? ROOMS[key][ar() ? 0 : 1] : (key || ''));

  /* ---------- Icons ---------- */
  const ICON = {
    turn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19.8 9.5A8.4 8.4 0 0 0 4 10.2M4.2 14.5A8.4 8.4 0 0 0 20 13.8"/><path d="M20.4 5.2v4.4H16M3.6 18.8v-4.4H8"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.4" y="5" width="3.7" height="14" rx="1.3" fill="currentColor"/><rect x="13.9" y="5" width="3.7" height="14" rx="1.3" fill="currentColor"/></svg>',
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.2 5.3v13.4c0 .8.9 1.3 1.6.9l10.4-6.7c.6-.4.6-1.3 0-1.7L9.8 4.4c-.7-.4-1.6.1-1.6.9z" fill="currentColor"/></svg>',
    next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.6 5.6v12.8c0 .8.9 1.2 1.5.8l8.6-6.4c.5-.4.5-1.2 0-1.6L7.1 4.8c-.6-.4-1.5 0-1.5.8z" fill="currentColor"/><rect x="16.9" y="5" width="2.5" height="14" rx="1.2" fill="currentColor"/></svg>',
    prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18.4 5.6v12.8c0 .8-.9 1.2-1.5.8l-8.6-6.4c-.5-.4-.5-1.2 0-1.6l8.6-6.4c.6-.4 1.5 0 1.5.8z" fill="currentColor"/><rect x="4.6" y="5" width="2.5" height="14" rx="1.2" fill="currentColor"/></svg>',
    plan: '<svg viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 23h-2A1.5 1.5 0 0 1 3 21.5v-17A1.5 1.5 0 0 1 4.5 3h9v6h8a1.5 1.5 0 0 1 1.5 1.5v11a1.5 1.5 0 0 1-1.5 1.5h-7"/><path d="M13.5 9v3.5M23 15.5h-5"/><path d="M6.5 23v-8a8 8 0 0 1 8 8" stroke-width="1.6"/></svg>',
    map: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.1 5.55a2 2 0 0 0 1.8 0l3.65-1.83A1 1 0 0 1 21 4.62v12.76a1 1 0 0 1-.55.9l-4.55 2.27a2 2 0 0 1-1.8 0l-4.2-2.1a2 2 0 0 0-1.8 0l-3.65 1.83A1 1 0 0 1 3 19.38V6.62a1 1 0 0 1 .55-.9l4.55-2.27a2 2 0 0 1 1.8 0z"/><path d="M15 5.76v15M9 3.24v15"/></svg>',
    out: '<svg class="wx-out" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 14 14 6M7 6h7v7"/></svg>',
    chevron: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 8 5 5 5-5"/></svg>',
    close: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" aria-hidden="true"><path d="m5.5 5.5 9 9m0-9-9 9"/></svg>',
    plus: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M10 4v12M4 10h12"/></svg>',
    minus: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 10h12"/></svg>',
    soundOn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5h3.2L11.5 6v12l-4.3-3.5H4z" fill="currentColor"/><path d="M15 9.2a4 4 0 0 1 0 5.6M17.6 6.8a7.5 7.5 0 0 1 0 10.4"/></svg>',
    soundOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5h3.2L11.5 6v12l-4.3-3.5H4z" fill="currentColor"/><path d="m15.5 9.5 5 5m0-5-5 5"/></svg>',
    whatsapp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 20.5l1.3-4.2a8.6 8.6 0 1 1 3.2 3z"/><path d="M9 8.3c-.6 3.400 3.200 7.200 6.700 6.700l.5-1.900-2.100-1-.9.9c-1-.5-1.700-1.200-2.200-2.200l.9-.9-1-2.100z" fill="currentColor" stroke="none"/></svg>',
    visit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4m-7 8 2.2 2.2L15.2 13"/></svg>',
    full: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
  };

  /* ---------- The pieces ---------- */
  root.innerHTML = `
    <div class="wx-load" data-el="load">
      <div class="wx-land-scene"><div class="wx-load-shows" data-el="loadShows" aria-hidden="true"></div><h1 class="wx-land-word is-on" data-el="loadWord" data-t="landWord"></h1><i class="wx-land-front" data-el="loadFront" aria-hidden="true"></i></div>
      <div class="wx-land-top">
        <div class="wx-land-pills" data-el="qualityRow" role="group"></div>
        <div class="wx-land-pills wx-land-device" data-el="deviceRow" role="group"></div>
        <button class="wx-land-link" type="button" data-el="bookLoad"><span data-t="visitBtn"></span>${ICON.out}</button>
        <button class="wx-land-link" type="button" data-el="lang0"></button>
      </div>
      <div class="wx-land-foot">
        <div class="wx-land-about" data-el="loadAbout"><b data-el="loadCount"></b><p data-el="loadNote"></p></div>
        <div class="wx-land-steps">
          <button type="button" data-el="loadPrev">${ICON.chevron}</button>
          <span class="wx-land-line" aria-hidden="true"><i data-el="loadLine"></i></span>
          <button type="button" data-el="loadNext">${ICON.chevron}</button>
        </div>
        <div class="wx-land-side">
          <div class="wx-land-thumbs" data-el="loadThumbs"></div>
          <div class="wx-land-card">
            <div><h2 data-el="loadName"></h2><p data-el="loadPlace"></p></div>
            <div class="wx-land-go">
              <p data-el="loadText" role="status" aria-live="polite"></p>
              <div class="wx-load-track"><span class="wx-load-fill" data-el="loadFill"></span></div>
              <button class="wx-land-start" type="button" data-el="playBtn" hidden><span data-t="startTour"></span>${ICON.out}</button>
            </div>
          </div>
        </div>
      </div>
    </div>
    <div class="wx-fader" data-el="fader"></div>
    <button class="wx-pill wx-intro-skip" type="button" data-el="introSkip"></button>
    <header class="wx-top" data-el="top">
      <div class="wx-brand"><b data-t="brand"></b><span>A28</span></div>
      <div class="wx-tools">
        <button class="wx-iconbtn wx-langbtn" type="button" data-el="lang"></button>
        <button class="wx-iconbtn" type="button" data-el="full" hidden></button>
        <button class="wx-iconbtn" type="button" data-el="mute"></button>
        <button class="wx-iconbtn wx-gear" type="button" data-el="setBtn" aria-haspopup="true" aria-expanded="false"></button>
      </div>
    </header>
    <div class="wx-settings" data-el="settings" role="dialog" hidden></div>
    <div class="wx-rise-title" data-el="riseTitle" aria-live="polite"></div>
    <div class="wx-roomtop" data-el="roomTop">
      <div class="wx-roomtop-row">
        <button class="wx-pill wx-floorbtn" type="button" data-el="floorBtn" aria-haspopup="true" aria-expanded="false"><span data-el="floorBtnText"></span>${ICON.chevron}</button>
        <div style="display:flex;gap:8px;align-items:center;pointer-events:auto">
          <button class="wx-iconbtn" type="button" data-el="infoBtn">i</button>
          <button class="wx-iconbtn" type="button" data-el="full2" hidden></button>
          <button class="wx-iconbtn" type="button" data-el="muteRoom"></button>
          <button class="wx-iconbtn wx-gear" type="button" data-el="setBtn2" aria-haspopup="true" aria-expanded="false"></button>
        </div>
      </div>
      <div class="wx-roomline">
        <h1 class="wx-roomname" data-el="roomName" aria-live="polite"></h1>
        <button class="wx-book" type="button" data-el="bookRoom">${ICON.visit}<span data-t="visitBtn"></span></button>
      </div>
      <button class="wx-sizechip" type="button" data-el="sizeChip" hidden></button>
      <div class="wx-pausedpill" data-el="pausedPill" hidden></div>
      <div class="wx-menu" data-el="menu" role="menu" hidden></div>
    </div>
    <div class="wx-teach" data-el="teach" role="status" aria-live="polite" hidden>
      <div class="wx-teach-stage" aria-hidden="true"><i class="wx-teach-trail"></i><i class="wx-teach-ring"></i><i class="wx-teach-ring is-second"></i><svg class="wx-teach-hand" viewBox="0 0 24 24" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round"><path d="M18 11a2 2 0 1 1 4 0v3a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15V4a2 2 0 0 1 4 0v5.5V9a2 2 0 0 1 4 0v1a2 2 0 0 1 3 1z"/><path d="M11 9.5V13M14 10v3M18 11v2" fill="none"/></svg></div>
      <p class="wx-teach-text" data-el="teachText"></p>
    </div>
    <div class="wx-bottom" data-el="bottom">
      <div class="wx-caption" data-el="caption" role="status" aria-live="polite" hidden></div>
      <div class="wx-progress" data-el="progress" aria-hidden="true"></div>
      <div class="wx-bar wx-bar-room" data-el="barRoom">
        <button class="wx-planbtn" type="button" data-el="planBtn">${ICON.plan}<span data-t="plan"></span></button>
        <span class="wx-sep" aria-hidden="true"></span>
        <div class="wx-room-ctrls">
          <button class="wx-step wx-flip" type="button" data-el="prevBtn">${ICON.prev}<span data-t="prevShort"></span></button>
          <button class="wx-mid" type="button" data-el="midRoom"></button>
          <button class="wx-step wx-flip" type="button" data-el="nextBtn">${ICON.next}<span data-t="nextShort"></span></button>
        </div>
      </div>
      <div class="wx-rest wx-street" data-el="street">
        <div class="wx-house-load" data-el="houseLoad" role="progressbar" aria-valuemin="0" aria-valuemax="100"><span data-el="houseText"></span><span class="wx-load-track"><i class="wx-load-fill" data-el="houseFill"></i></span><button class="wx-house-again" type="button" data-el="houseAgain"></button></div>
        <div class="wx-rest-acts">
          <button class="wx-main wx-rest-go" type="button" data-el="streetTour" data-t="streetTour"></button>
        </div>
      </div>
      <div class="wx-rest" data-el="rest">
        <p class="wx-rest-hint" data-el="restHint"></p>
        <div class="wx-rest-floors" data-el="restFloors"></div>
        <div class="wx-rest-acts">
          <button class="wx-book" type="button" data-el="bookRest">${ICON.visit}<span data-t="visitBtn"></span></button>
        </div>
      </div>
    </div>
    <div class="wx-hintline" data-el="hintLine"></div>
    <section class="wx-plan" data-el="plan" aria-labelledby="wx-plan-label">
      <h2 class="wx-sr" id="wx-plan-label" data-el="planLabel"></h2>
      <button class="wx-pill wx-housebtn" type="button" data-el="houseBtn" data-t="houseView"></button>
      <div class="wx-plan-head" data-el="planHead"><div class="wx-tabs" role="tablist" data-el="tabs"></div></div>
      <div class="wx-card" data-el="card"></div>
      <div class="wx-hit" data-el="hit" aria-hidden="true"></div>
      <svg class="wx-marks" data-el="marks" aria-hidden="true">
        <path data-el="cone" fill="#8fb3c4" fill-opacity="0.78" stroke="#4a7a91" stroke-width="1.2"></path>
        <circle data-el="ring" r="15" fill="rgba(36,52,60,0.18)" stroke="#24343c" stroke-width="2.5"></circle>
        <circle data-el="dot" r="8" fill="#24343c" stroke="#fff" stroke-width="3"></circle>
      </svg>
      <div class="wx-labels" data-el="labels"></div>
      <div class="wx-pill" data-el="markLabel" style="position:absolute;pointer-events:none;background:rgba(36,52,60,.9);min-height:32px;font-size:13px;padding:0 12px" hidden></div>
      <div class="wx-card-ui" data-el="cardUi">
        <div class="wx-here" data-el="here" hidden></div>
        <button class="wx-whole" type="button" data-el="whole" data-t="whole"></button>
        <div class="wx-zoom"><button type="button" data-el="zoomIn">${ICON.plus}</button><button type="button" data-el="zoomOut">${ICON.minus}</button></div>
      </div>
      <div class="wx-plan-foot" data-el="foot">
        <h2 class="wx-sheet-title" data-el="footTitle"></h2>
        <p class="wx-plan-note" data-el="footNote" role="status" aria-live="polite"></p>
        <div class="wx-foot-acts">
          <button class="wx-main" type="button" data-el="footMain"></button>
          <button class="wx-book" type="button" data-el="bookPlan">${ICON.visit}<span data-t="visitBtn"></span></button>
        </div>
        <button class="wx-text" type="button" data-el="footAlt" hidden></button>
      </div>
    </section>
    <div class="wx-layer" data-el="layer"></div>
    <div class="wx-wait" aria-hidden="true"><i></i></div>
    <div class="wx-trouble" data-el="trouble" hidden>
      <p data-t="trouble"></p>
      <div><button class="wx-retry" type="button" data-el="retry" data-t="retry"></button><button class="wx-retry" type="button" data-el="troublePlan" data-t="plan"></button></div>
    </div>
  `;
  const $ = {};
  root.querySelectorAll('[data-el]').forEach((node) => { $[node.dataset.el] = node; });

  /* ---------- Language, sound, full screen ---------- */
  /* A button's spoken name starts with the word it shows, so voice control finds it by that word. */
  const spoken = (shown, does) => `${shown}${ar() ? '، ' : ', '}${does}`;
  const nameFloorBtn = () => $.floorBtn.setAttribute('aria-label', spoken($.floorBtnText.textContent, t('floorPick')));
  const paint = () => {
    root.querySelectorAll('[data-t]').forEach((node) => { node.textContent = t(node.dataset.t); });
    if (window.__paintDevice) window.__paintDevice();
    /* a circle like the other top buttons (owner 12-18: "same size of the circle and the icon inside") */
    $.lang.textContent = ar() ? 'EN' : 'ع';
    $.lang.title = t('lang');
    $.lang.setAttribute('aria-label', t('lang'));
    $.lang.lang = ar() ? 'en' : 'ar';
    $.lang0.textContent = t('lang');
    $.lang0.lang = ar() ? 'en' : 'ar';
    $.introSkip.textContent = t('skip');
    $.introSkip.setAttribute('aria-label', t('skipIntro'));
    labelsLevel = -1;
    $.infoBtn.setAttribute('aria-label', t('details'));
    nameFloorBtn();
    $.planBtn.setAttribute('aria-label', t('plan'));
    $.zoomIn.setAttribute('aria-label', t('zoomIn'));
    $.zoomOut.setAttribute('aria-label', t('zoomOut'));
    $.tabs.setAttribute('aria-label', t('floorPick'));
    paintSound();
    paintFull();
    paintTabs();
    paintMid();
    paintRoom();
    if (screen === 'plan') renderFoot();
    if (sheet && sheet.paint) sheet.paint();
    if (detailsOpen) fillDetails();
    paintLoad();
    paintShow();
  };
  $.lang.addEventListener('click', () => switchLanguage());
  $.lang0.addEventListener('click', () => switchLanguage());
  const switchLanguage = () => {
    if (window.siteLanguage) window.siteLanguage.set(ar() ? 'en' : 'ar');
    paint();
    paintMoves();
    paintQuality();
  };

  const soundKey = 'site-sound';
  const muted = () => { try { return localStorage.getItem(soundKey) === 'off'; } catch (error) { return false; } };
  const paintSound = () => {
    const off = muted();
    /* Icons only, the same in every top row (owner 12-18: "remove the words, keep only the icons"; "the order of the top
       buttons changes from the outside and in"). */
    $.mute.innerHTML = off ? ICON.soundOff : ICON.soundOn;
    $.mute.setAttribute('aria-label', off ? t('unmute') : t('mute'));
    $.mute.title = off ? t('unmute') : t('mute');
    $.muteRoom.title = off ? t('unmute') : t('mute');
    $.mute.setAttribute('aria-pressed', String(off));
    $.muteRoom.innerHTML = off ? ICON.soundOff : ICON.soundOn;
    $.muteRoom.setAttribute('aria-label', off ? t('unmute') : t('mute'));
    $.muteRoom.setAttribute('aria-pressed', String(off));
  };
  const applyMute = () => { if (G()) G().muted = muted(); };
  const toggleSound = () => {
    const toggle = document.getElementById('sound-toggle');
    if (toggle) toggle.click();
    else store.set(soundKey, muted() ? 'on' : 'off');
    applyMute();
    paintSound();
  };
  $.mute.addEventListener('click', toggleSound);
  $.muteRoom.addEventListener('click', toggleSound);
  /* Settings (owner 12-18: "a settings button, put in it the skip transitions and skip images and the speed the guide
     talks"): one gear in the top corner and in the room's top row. Kept for the next visit. The moves switch is back with
     the films between rooms (2026-12-29). */
  const GEAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg>';
  const SPEEDS = [0.75, 1, 1.25, 1.5];
  const switchRow = (key, label, on) => `<button type="button" class="wx-set-row" role="switch" aria-checked="${on}" data-set="${key}"><span>${label}</span><i class="wx-switch${on ? ' is-on' : ''}"><b></b></i></button>`;
  /* The panel grows out of its gear and shrinks back into it (2026-12-27, ui.css), so it is hidden only once it has shrunk. */
  let setOpen = false;
  let setHide = 0;
  const paintMoves = () => {
    [$.setBtn, $.setBtn2].forEach((b) => { if (!b.firstChild) b.innerHTML = GEAR + ICON.close; /* the gear turns into the × while the settings are open (ui.css) */ b.title = ar() ? 'الإعدادات' : 'Settings'; b.setAttribute('aria-label', b.title); });
    if (!setOpen) return;
    const g = G();
    const sp = g ? g.speed : 1;
    $.settings.innerHTML = `<h3>${ar() ? 'الإعدادات' : 'Settings'}</h3>`
      + switchRow('moves', ar() ? 'الانتقال بين الغرف' : 'Moves between rooms', !(W() && W().skipMoves))
      + `<div class="wx-set-speed"><span>${ar() ? 'سرعة المرشد' : 'Guide speed'}</span><div>${SPEEDS.map((v) => `<button type="button" data-speed="${v}" class="${Math.abs(v - sp) < 0.01 ? 'is-on' : ''}" aria-pressed="${Math.abs(v - sp) < 0.01}">${ar() ? num(v) : v}×</button>`).join('')}</div></div>`
      + `<div class="wx-set-speed wx-set-quality"><span>${ar() ? 'الجودة' : 'Quality'}</span><div>${qualityButtons()}</div></div>`;
  };
  /* The quality (2026-12-24, owner: "add the adaptive quality", "also in the settings"): the same choice on the loading page
     and in the settings. Auto follows the line (touch.js SiteNet) and says which quality it is on now (2026-12-27, owner:
     "so that i can know what the automatic is"). */
  const autoLabel = () => (ar() ? 'تلقائي' : 'Auto') + (SiteNet.choice === 'auto' ? ` (${num(SiteNet.level)})` : '');
  const qualityButtons = () => SiteNet.levels.map((v) => `<button type="button" data-quality="${v}" class="${v === SiteNet.choice ? 'is-on' : ''}" aria-pressed="${v === SiteNet.choice}">${v === 'auto' ? autoLabel() : v === 'max' ? (ar() ? 'الأقصى' : 'Max') : ar() ? num(v) : v}</button>`).join('');
  const paintQuality = () => {
    $.qualityRow.setAttribute('aria-label', ar() ? 'الجودة' : 'Quality');
    $.qualityRow.innerHTML = qualityButtons();
  };
  $.qualityRow.addEventListener('click', (e) => {
    const b = e.target.closest('[data-quality]');
    if (!b) return;
    SiteNet.choose(b.dataset.quality);
    paintQuality();
    $.qualityRow.querySelector('.is-on').focus({ preventScroll: true });
  });
  paintQuality();
  /* only the words change, so a finger or the keyboard on the button is not disturbed */
  window.addEventListener('site-quality', () => root.querySelectorAll('[data-quality="auto"]').forEach((b) => { b.textContent = autoLabel(); }));
  let setFrom = null;
  const closeSettings = () => {
    if (!setOpen) return;
    setOpen = false;
    $.settings.classList.remove('is-open');
    $.settings.inert = true;
    setHide = setTimeout(() => { $.settings.hidden = true; }, reduce ? 0 : 230);
    [$.setBtn, $.setBtn2].forEach((b) => b.setAttribute('aria-expanded', 'false'));
  };
  const openSettings = (from) => {
    if (setOpen && setFrom === from) { closeSettings(); return; }
    clearTimeout(setHide);
    setFrom = from;
    setOpen = true;
    $.settings.hidden = false;
    $.settings.inert = false;
    from.setAttribute('aria-expanded', 'true');
    const r = from.getBoundingClientRect();
    const rtl = document.documentElement.dir === 'rtl';
    $.settings.style.top = `${Math.round(r.bottom + 8)}px`;
    const edge = Math.round(Math.max(8, rtl ? r.left : innerWidth - r.right));
    $.settings.style.left = rtl ? `${edge}px` : '';
    $.settings.style.right = rtl ? '' : `${edge}px`;
    const middle = Math.round((rtl ? r.left : innerWidth - r.right) + r.width / 2 - edge);
    $.settings.style.transformOrigin = `${rtl ? `${middle}px` : `calc(100% - ${middle}px)`} ${Math.round(-8 - r.height / 2)}px`;
    paintMoves();
    void $.settings.offsetWidth; /* it starts small, at the gear */
    $.settings.classList.add('is-open');
  };
  $.setBtn.addEventListener('click', (e) => { e.stopPropagation(); openSettings($.setBtn); });
  $.setBtn2.addEventListener('click', (e) => { e.stopPropagation(); openSettings($.setBtn2); });
  /* turned over in place, not painted anew, so the knob is seen sliding, squashed a little on the way */
  const flipSwitch = (row, on) => {
    row.setAttribute('aria-checked', String(on));
    row.querySelector('.wx-switch').classList.toggle('is-on', on);
    if (!reduce) row.querySelector('.wx-switch b').animate([{}, { transform: 'scale(1.3, 0.72)', offset: 0.45 }, {}], { duration: 380, easing: 'ease-out' });
  };
  $.settings.addEventListener('click', (e) => {
    e.stopPropagation();
    const row = e.target.closest('[data-set]');
    const sp = e.target.closest('[data-speed]');
    const g = G();
    if (row && row.dataset.set === 'moves' && W()) {
      W().skipMoves = !W().skipMoves;
      flipSwitch(row, !W().skipMoves);
      return;
    }
    if (sp && g) g.speed = Number(sp.dataset.speed);
    const quality = e.target.closest('[data-quality]');
    if (quality) { SiteNet.choose(quality.dataset.quality); paintQuality(); }
    paintMoves();
  });
  $.settings.addEventListener('pointerdown', (e) => e.stopPropagation());
  $.settings.addEventListener('wheel', (e) => e.stopPropagation());
  document.addEventListener('pointerdown', (e) => { if (setOpen && !e.target.closest('.wx-gear, .wx-settings')) closeSettings(); }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && setOpen) { closeSettings(); e.stopPropagation(); } }, true);
  paintMoves();

  const canFull = !!(document.fullscreenEnabled || document.webkitFullscreenEnabled) && !touch;
  const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  const paintFull = () => {
    [$.full, $.full2].forEach((b) => {
      b.hidden = !canFull;
      b.innerHTML = ICON.full;
      b.title = isFull() ? t('fullOff') : t('full');
      b.setAttribute('aria-label', b.title);
    });
  };
  const toggleFull = () => {
    if (isFull()) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    else { const el = document.documentElement; (el.requestFullscreen || el.webkitRequestFullscreen).call(el); }
  };
  $.full.addEventListener('click', toggleFull);
  $.full2.addEventListener('click', toggleFull);
  document.addEventListener('fullscreenchange', () => { paintFull(); relayout(); });

  /* ---------- Screens ---------- */
  let screen = 'loading';
  /* The plan screens' dark ground, the live plan's own (2026-12-30, owner: no white frame), the phone browser's own bars with it (they take the page's colour). */
  const themeColor = document.querySelector('meta[name="theme-color"]');
  const planGround = (on) => {
    html.classList.toggle('wx-plan-on', on);
    if (themeColor) themeColor.content = on ? '#14181b' : '#1d1915';
  };
  const setScreen = (name) => {
    if (screen === name) return;
    if (screen === 'plan' && hintsSeen.planAuto) planAutoNow = false;
    screen = name;
    teachHide();
    teachHeld = false;
    teachSoon(1500);
    root.dataset.screen = name;
    root.classList.remove('wx-going', 'wx-leaving');
    if (name !== 'rest' && name !== 'rise') root.classList.remove('wx-plan-early');
    try { paintPlanBar(); } catch (error) { /* set up below */ }
    planGround(name === 'plan' || name === 'rise-plan');
    if (name !== 'room') { root.classList.remove('wx-looking'); closeMenu(); }
    if (W()) W().waysOff = name !== 'room';
    /* the guide's figure stays as the camera comes to the house: he is already describing it (2026-12-30) */
    if (name !== 'room' && !(name === 'rest' && capKind === 'fact')) clearCaption();
    if (name === 'plan') { relayout(); renderFoot(); }
    paintMid();
    paintRoom();
    if (usingKeys) setTimeout(keepFocus, 420);
  };
  /* Keyboard users (visitor tests): when a screen changes, focus would be left on a hidden button; move it to the
     new screen's main control. Mouse and touch users are left alone (no rings appearing on their screen). */
  let usingKeys = false;
  addEventListener('keydown', (e) => { if (e.key === 'Tab') usingKeys = true; }, true);
  addEventListener('pointerdown', () => { usingKeys = false; }, true);
  const visible = (el) => !!el && el.isConnected && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  const keepFocus = () => {
    const now = document.activeElement;
    if (now && now !== document.body && root.contains(now) && visible(now)) return;
    if (now && now !== document.body && !root.contains(now)) return;
    const pick = {
      room: [$.midRoom],
      rest: [$.midRoom],
      plan: [$.foot && $.foot.querySelector('.wx-main'), $.tabs && $.tabs.querySelector('[aria-selected="true"]')],
    }[screen] || [];
    const el = pick.find(visible);
    if (el) el.focus({ preventScroll: true });
  };
  root.dataset.screen = 'loading';
  const setBar = (on) => { root.dataset.bar = on ? 'on' : 'off'; };
  setBar(true);

  /* ---------- Caption and the hint's yellow line ---------- */
  let capTimer = 0;
  let capKind = '';
  let capTarget = null;
  const clearCaption = (kind = null) => {
    if (kind && capKind !== kind) return;
    clearTimeout(capTimer);
    capKind = '';
    $.caption.hidden = true;
    $.hintLine.classList.remove('is-on');
    if (capTarget) capTarget.classList.remove('is-call');
    capTarget = null;
    paintMid();
  };
  /* kind: hint | fact | paused | rise | intro; a fact is never covered by a hint. */
  const caption = (htmlText, { ms = 0, kind = 'hint', target = null } = {}) => {
    if (kind === 'hint' && capKind === 'fact') return;
    clearTimeout(capTimer);
    if (capTarget && capTarget !== target) capTarget.classList.remove('is-call');
    capKind = kind;
    capTarget = target;
    $.caption.setAttribute('aria-live', kind === 'fact' ? 'off' : 'polite');
    $.caption.innerHTML = htmlText;
    $.caption.hidden = false;
    if (target) { target.classList.add('is-call'); requestAnimationFrame(placeLine); } else $.hintLine.classList.remove('is-on');
    if (ms) capTimer = setTimeout(() => clearCaption(kind), ms);
    paintMid();
  };
  const placeLine = () => {
    if (!capTarget || $.caption.hidden) { $.hintLine.classList.remove('is-on'); return; }
    const a = $.caption.getBoundingClientRect();
    const b = capTarget.getBoundingClientRect();
    if (!a.width || !b.width) { $.hintLine.classList.remove('is-on'); return; }
    const x1 = a.left + a.width / 2 + (b.left + b.width / 2 - (a.left + a.width / 2)) * 0.35;
    const y1 = a.bottom;
    const x2 = b.left + b.width / 2;
    const y2 = b.top + 4;
    const len = Math.hypot(x2 - x1, y2 - y1);
    const angle = Math.atan2(x1 - x2, y2 - y1);
    Object.assign($.hintLine.style, { left: `${x1 - 1}px`, top: `${y1}px`, height: `${len}px`, transform: `rotate(${angle}rad)` });
    $.hintLine.classList.add('is-on');
  };

  /* ---------- Landing page (owner 12-17: "the site starts at a landing page like before, this time with the new
     style"): the photoreal views drift and cross-fade with one fact each while the opening film loads; the Start button
     comes up once it is in. ---------- */
  $.load.style.backgroundImage = 'none';
  /* Try the phone or tablet layout on a computer (owner 12-18): opens device.html, which frames the site at that size. */
  (() => {
    const inFrame = window.SiteTouch && SiteTouch.forced;
    const now = inFrame || 'pc';
    const NAMES = { pc: ['حاسوب', 'Computer'], tablet: ['جهاز لوحي', 'Tablet'], phone: ['جوال', 'Phone'] };
    const paint = () => {
      $.deviceRow.innerHTML = ['pc', 'tablet', 'phone'].map((d) => `<button type="button" data-device="${d}" class="${d === now ? 'is-on' : ''}" aria-pressed="${d === now}">${NAMES[d][ar() ? 0 : 1]}</button>`).join('');
    };
    paint();
    window.__paintDevice = paint;
    $.deviceRow.addEventListener('click', (e) => {
      const b = e.target.closest('[data-device]');
      if (!b || b.dataset.device === now) return;
      const target = b.dataset.device === 'pc' ? 'index.html' : `device.html?d=${b.dataset.device}`;
      (window.top || window).location.href = new URL(target, location.href).href;
    });
  })();
  /* The look of the reel the owner picked (12-26): the villa's name stands behind the house, small pictures and a white card
     at the side, arrows and a line at the foot. Every picture is a flat view
     cut from the ground floor's photoreal 360s (12-28, owner: "Use any new rendered images"), a wide and an upright copy of
     each; the house comes from the street 360. (2026-12-30: darker
     slides lifted so all share one light; the courtyard's picture out, owner: "there is no need for it".) landing/mask/ is the outline of all that stands against its sky, so a second
     copy of it can stand in front of the name: a new house picture needs a new mask of the same size.
     One at a time, the next fetched only once the last is showing, so they never crowd the
     downloads Start waits for. */
  const SHOWS = ['house-v4', 'entrance-v2', 'majlis-v2', 'living-v3', 'dining-v2', 'kitchen-v2', 'garden-v3'];
  const SHOW_MS = 6500; /* long enough to read the description */
  const upright = () => (innerHeight > innerWidth ? '-tall' : '');
  const showEls = SHOWS.map(() => { const el = document.createElement('i'); $.loadShows.append(el); return el; });
  const showThumbs = SHOWS.map((name, i) => {
    const b = Object.assign(document.createElement('button'), { type: 'button' });
    b.addEventListener('click', () => stepShow(i - showWanted));
    $.loadThumbs.append(b);
    return b;
  });
  const showsIn = [];
  let showAt = 0;
  let showWanted = 0;
  let showTimer = 0;
  let showsOver = false;
  let showsByHand = false; /* the visitor has moved them: they stop turning by themselves */
  const paintShow = () => {
    const two = (n) => num(String(n).padStart(2, '0'));
    const [nameAr, noteAr, nameEn, noteEn] = TEXT.landShows[showAt];
    $.loadName.textContent = ar() ? nameAr : nameEn;
    $.loadNote.textContent = ar() ? noteAr : noteEn;
    $.loadPlace.textContent = t(showAt ? 'landGround' : 'landCity');
    $.loadCount.textContent = `${two(showAt + 1)} / ${two(SHOWS.length)}`;
    $.loadLine.style.width = `${((showAt + 1) / SHOWS.length) * 100}%`;
    /* the picture on screen sits on the card, the next two above it; the rest wait out of sight */
    showThumbs.forEach((b, k) => {
      const ahead = (k - showAt + SHOWS.length) % SHOWS.length;
      b.style.setProperty('--at', ahead === SHOWS.length - 1 ? -1 : Math.min(ahead, 3));
      b.classList.toggle('is-on', ahead === 0);
      b.inert = ahead > 2;
      b.setAttribute('aria-label', TEXT.landShows[k][ar() ? 0 : 2]);
      b.setAttribute('aria-current', String(ahead === 0));
    });
    $.loadPrev.setAttribute('aria-label', t('landPrev'));
    $.loadNext.setAttribute('aria-label', t('landNext'));
  };
  const fetchShow = (i) => {
    if (!showsIn[i]) {
      const file = `landing/${SHOWS[i]}${upright()}.webp`;
      const src = i ? SiteNet.picture(file) : file; /* the first is already asked for (index.html) */
      const img = new Image();
      img.src = src;
      showsIn[i] = img.decode().then(async () => {
        showEls[i].style.backgroundImage = `url("${src}")`;
        if (i) return;
        /* the house again, cut to its outline, in front of the name; without the outline the name simply stands in front */
        const mask = Object.assign(new Image(), { src: `landing/mask/${SHOWS[0]}${upright()}.webp` });
        if (!await mask.decode().then(() => true, () => false)) return;
        Object.assign($.loadFront.style, { backgroundImage: `url("${src}")`, maskImage: `url("${mask.src}")`, webkitMaskImage: `url("${mask.src}")` });
        showThumbs.forEach((b, k) => { b.style.backgroundImage = `url("landing/thumb/${SHOWS[k]}.webp")`; });
      });
      showsIn[i].catch(() => { showsIn[i] = null; }); /* asked for again the next time round */
    }
    return showsIn[i];
  };
  /* The picture and its words change together, once it is in; of several quick presses only the last one shows. */
  const goShow = async (i) => {
    showWanted = (i + SHOWS.length) % SHOWS.length;
    const mine = showWanted;
    clearTimeout(showTimer);
    const here = await fetchShow(mine).then(() => true, () => false);
    if (showsOver || mine !== showWanted) return;
    if (here) {
      showAt = mine;
      showEls.forEach((el, k) => el.classList.toggle('is-on', k === mine));
      [$.loadWord, $.loadFront].forEach((el) => el.classList.toggle('is-on', mine === 0));
      paintShow();
    } else if (showsByHand) showWanted = showAt;
    clearTimeout(showTimer);
    if (!reduce && !showsByHand) showTimer = setTimeout(() => goShow(mine + 1), here ? SHOW_MS : 1000);
    if (here && (showsByHand || !reduce)) fetchShow((mine + 1) % SHOWS.length).catch(() => {});
  };
  /* Back and forward by hand (2026-12-26, owner: "an ability to go back and forth"): the buttons, a swipe, the arrow keys. */
  const stepShow = (by) => {
    if (showsOver) return;
    showsByHand = true;
    $.loadAbout.setAttribute('aria-live', 'polite');
    goShow(showWanted + by);
  };
  $.loadPrev.addEventListener('click', () => stepShow(-1));
  $.loadNext.addEventListener('click', () => stepShow(1));
  let swipeFrom = null;
  $.load.addEventListener('pointerdown', (e) => { swipeFrom = e.isPrimary && e.button === 0 && !e.target.closest('button') ? { x: e.clientX, y: e.clientY } : null; });
  $.load.addEventListener('pointercancel', () => { swipeFrom = null; });
  $.load.addEventListener('pointerup', (e) => {
    if (!swipeFrom || !e.isPrimary) return;
    const dx = e.clientX - swipeFrom.x;
    const dy = e.clientY - swipeFrom.y;
    swipeFrom = null;
    if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    stepShow((dx > 0) === ar() ? 1 : -1); /* Arabic reads the other way */
  });
  paintShow();
  goShow(0);
  const stopShows = () => { showsOver = true; clearTimeout(showTimer); };
  /* ---------- Loading ---------- */
  const paintLoad = () => {
    const p = clamp(window.SiteLoadProgress || 0, 0, 1);
    $.loadFill.style.width = `${Math.round(p * 100)}%`;
    const what = t(window.SiteLoadStage || 'loading');
    $.loadText.textContent = ar() ? `${what} ${num(Math.round(p * 100))}٪` : `${what} ${Math.round(p * 100)}%`;
  };
  window.addEventListener('site-load', paintLoad);

  /* ---------- Where the visitor is, kept for later (board 7: room, view, the guide's moment; board 12: per floor) ---------- */
  const savedPos = {};
  const snapshot = () => {
    const w = W();
    const g = G();
    const h = H();
    if (!w || !w.room || !h) return null;
    const part = g && g.running ? g.index : (g ? g.partOfStop(w.room) : -1);
    return { stop: w.room, view: w.view, part, step: g && g.running ? g.step : 0, level: h.levelOfStop(w.room), wasRunning: !!(g && g.running && !g.holding), wasPaused: !!(g && g.running && g.paused), at: Date.now() };
  };
  const remember = () => {
    const s = snapshot();
    if (!s || s.level == null) return;
    savedPos[s.level] = s;
    store.set('wareef-last', { ...s, ended: false });
  };
  let tourEnded = false;
  window.addEventListener('pagehide', () => { if (screen === 'room' && !tourEnded) remember(); });

  /* ---------- The control bar's middle button ---------- */
  const houseTalking = () => { const g = G(); return !!g && g.describing && (!g.paused || g.resuming); };
  const roomPaused = () => { const g = G(); return !g || !g.running || g.holding || (g.paused && !g.resuming); };
  const paintMid = () => {
    const atHouse = screen === 'rest';
    const pausedR = atHouse ? !houseTalking() : roomPaused();
    $.prevBtn.setAttribute('aria-label', atHouse ? t('prevShort') : spoken(t('prevShort'), t('prev')));
    $.nextBtn.setAttribute('aria-label', atHouse ? t('nextShort') : spoken(t('nextShort'), t('next')));
    $.midRoom.innerHTML = pausedR ? ICON.play : ICON.pause;
    $.midRoom.setAttribute('aria-label', pausedR ? t('play') : t('pause'));
    $.midRoom.classList.toggle('is-call', capTarget === $.midRoom || (pausedR && capKind === 'paused'));
    $.pausedPill.hidden = !(screen === 'room' && pausedR && capKind !== 'paused' && G() && G().running && !G().holding);
    $.pausedPill.textContent = t('pausedPill');
    /* the guide has finished here and waits for Next: the button lights up (2026-12-30, owner) */
    $.nextBtn.classList.toggle('is-lit', !!(G() && (atHouse ? G().described : G().running && G().holding)));
  };
  /* On a floor's plan, once its tour is running, the start button gives way to the tour's own bar (back | play/pause |
     next), as in the rooms; back on the plan with no tour running, the start button is there again (owner 12-18). */
  const paintPlanBar = () => {
    const g = G();
    const on = screen === 'plan' && !!(g && g.running) && !sheet;
    if (root.classList.contains('wx-plan-tour') !== on) { root.classList.toggle('wx-plan-tour', on); if (screen === 'plan') { try { renderFoot(); relayout(); } catch (error) { /* not set up yet */ } } }
  };
  window.addEventListener('guide', (event) => {
    const d = event.detail || {};
    if (d.type === 'state') { paintMid(); paintPlanBar(); }
    if (d.type === 'fact') {
      if (d.text) caption(d.value ? `<b>${d.value}</b> ${d.label}` : d.label, { kind: 'fact' });
      else clearCaption('fact');
    }
    if (d.type === 'part') onPart(d.index, d.part);
    if (d.type === 'arrived') onArrived(d.index, d.part);
    if (d.type === 'part-done') onPartDone(d.index, d.part);
  });

  /* ---------- Start: loading, the descent, the front of the house ---------- */
  let started = false;
  /* Owner 12-17: landing page first; Start plays the landing film while the guide talks, it settles, then the lift
     stops at the rest view, where the floors light under the pointer and the choices show. No orbit. */
  const begin = () => {
    if (started) return;
    started = true;
    applyMute();
    window.SiteLoadProgress = 1;
    paintLoad();
    $.load.classList.add('is-ready');
    $.playBtn.hidden = false;
    window.SiteViewUp = true;
    window.dispatchEvent(new CustomEvent('site-view'));
  };
  let siteGo = false;
  const startSite = async () => {
    if (siteGo) return;
    siteGo = true;
    window.SiteStarted = true;
    window.dispatchEvent(new CustomEvent('site-start'));
    stopShows();
    unlockAll();
    applyMute();
    const h = H();
    const g = G();
    /* No "continue where you left off" (2026-12-17, owner: "remove the memory feature ... keep it on the side"): switched
       off, not deleted: every visit starts fresh. To bring it back, restore the two lines below (git 2017fb4) and the two
       "const saved = null" lines (savedPos[level]). */
    store.drop('wareef-last');
    const last = null;
    const fresh = false;
    if (fresh || reduce) {
      await h.opening.skip();
      toStreet();
      if (fresh) welcomeBack(last);
      return;
    }
    setScreen('descent');
    /* No voice over the film (2026-12-30, owner: "the talking starts when the start-the-tour button is pressed, not when
       the site starts"): the guide's first words are at the street's button (goHouse). */
    const ok = await h.opening.toFacade();
    if (introSkipped) return;
    if (!ok) await h.opening.skip();
    toStreet();
  };
  /* The film stops at the street, with one button (2026-12-30, owner: "after the landing only a start-the-tour button; the
     guide comes for the 360 and describes the house while it turns, then he is quiet", "after Next, the plan"): the camera
     goes to the live 3D house, the guide describes it, and Next there opens the plan. The house has the rooms' own bar
     (2026-12-30, owner: "next, previous and play here the same as below"): Back returns to the street. */
  const toStreet = () => { setScreen('facade'); setBar(true); afterFacade(); };
  $.streetTour.addEventListener('click', () => { unlockAll(); goHouse(); });
  let toHouse = false; // the button pressed, the house not reached yet
  const goHouse = async () => {
    const h = H();
    const g = G();
    if (!h || h.busy || toHouse || screen !== 'facade') return;
    toHouse = true;
    /* still coming in: its bar shows; it did not come before: asked for once more */
    if (window.SiteHouseProgress === null) window.dispatchEvent(new CustomEvent('site-house-again'));
    root.classList.toggle('wx-house-wait', !h.houseReady);
    paintHouse();
    if (h.houseReady) root.classList.add('wx-going');
    /* he starts as the camera sets off */
    const ok = await h.showHouse(() => { if (g) g.welcome(); });
    toHouse = false;
    root.classList.remove('wx-house-wait');
    if (ok) { toRest(); return; }
    root.classList.remove('wx-going');
    if (g) g.hush();
    /* the 3D house cannot be drawn here: the tour goes on without it */
    if (screen === 'facade' && !rising) goGround();
  };
  window.addEventListener('site-orbit-live', () => { if (root.classList.contains('wx-house-wait')) { root.classList.remove('wx-house-wait'); root.classList.add('wx-going'); } });
  /* The 3D house stopped (its graphics were taken away): back at the street. */
  window.addEventListener('site-house-lost', () => { if (screen !== 'rest') return; const g = G(); if (g && !g.running) g.hush(); toStreet(); });
  $.playBtn.addEventListener('click', () => startSite());
  /* Skip the intro (owner 12-19): straight to the street and its button. */
  let introSkipped = false;
  $.introSkip.addEventListener('click', async () => {
    if (introSkipped || screen !== 'descent') return;
    introSkipped = true;
    const h = H();
    await h.opening.skip();
    toStreet();
  });
  /* A drag before the 3D house is in: the hint says it is on its way. */
  window.addEventListener('site-orbit-wanted', () => { if (screen === 'rest') { $.restHint.textContent = t('orbitLoading'); flashHint(); } });
  window.addEventListener('site-orbit-live', () => { if (screen === 'rest') $.restHint.textContent = t(touch ? 'restHintOrbitTouch' : 'restHintOrbit'); });
  /* The 3D house still on its way (2026-12-22, owner: "show a progress bar for it so the user nows there should be
     something"): a bar at the rest view until the house can be turned. If it cannot be shown, that is said there, with a
     button to try again (it used to leave the still picture without a word). */
  const paintHouse = () => {
    const k = window.SiteHouseProgress;
    $.houseLoad.classList.toggle('is-gone', !!window.SiteOrbitLive);
    $.houseLoad.classList.toggle('is-failed', k === null);
    if (k === null) {
      $.houseText.textContent = t('orbitFailed');
      $.houseAgain.textContent = t('orbitAgain');
      $.houseLoad.setAttribute('aria-label', t('orbitFailed'));
      $.houseLoad.removeAttribute('aria-valuenow');
      return;
    }
    const p = Math.round(clamp(k || 0, 0, 1) * 100);
    $.houseFill.style.width = `${p}%`;
    $.houseLoad.setAttribute('aria-valuenow', p);
    $.houseLoad.setAttribute('aria-label', t('orbitLoading'));
    $.houseText.textContent = ar() ? `${t('orbitLoading')} ${num(p)}٪` : `${t('orbitLoading')} ${p}%`;
  };
  window.addEventListener('site-house-load', paintHouse);
  $.houseAgain.addEventListener('click', () => goHouse());
  /* Fewer things on the rest view (owner 12-18: "too many UI elements"): the hint shows for a few seconds, then fades;
     the floors are picked on the house itself (the floor buttons stay in the page for keyboards and screen readers). */
  let hintTimer = 0;
  const flashHint = () => {
    $.restHint.classList.remove('is-gone');
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => $.restHint.classList.add('is-gone'), 5000);
  };
  const paintRest = () => {
    paintHouse();
    flashHint();
    $.restHint.textContent = t(window.SiteOrbitLive ? (touch ? 'restHintOrbitTouch' : 'restHintOrbit') : (touch ? 'restHintTouch' : 'restHint'));
    $.restFloors.innerHTML = '';
    [0, 1, 2].forEach((level) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'wx-pill wx-rest-floor';
      b.textContent = floorTitle(level);
      b.addEventListener('click', () => goFloor(level));
      $.restFloors.append(b);
    });
  };
  /* What a visitor can do, shown by a hand once the guide has gone quiet (2026-12-31, owner: "an animation that has the visitor
     swipe the screen, once the guide stops talking, and that they can press the floors twice to go in"): at the house it swipes,
     then presses a floor, which lights; in the first room he goes quiet in it swipes, at a height where it covers no doorway
     button. Each once per page load, also when the visitor already turned the view while he spoke (left out then at first, and
     the owner missed it at the house). A press puts the hand away; one put away almost at once comes again. */
  const TEACH = {
    turn: { on: 'rest', ms: 5200, text: 'teachTurn' },
    enter: { on: 'rest', ms: 5800, text: 'teachEnter' },
    look: { on: 'room', ms: 5200, text: 'teachLook' },
  };
  const TEACH_FLOOR = 1; // the first floor: the middle of the house, clear of the buttons
  let teachLeft = ['turn', 'enter', 'look'];
  let teachFrom = 0; // when the one on screen came
  let teachOn = null;
  let teachTimer = 0;
  let teachHeld = false;
  /* The middle of a floor as it is on screen now: the longest piece of it down a few lines of the screen. */
  const floorMiddle = (level) => {
    const h = H();
    let best = null;
    [0.5, 0.42, 0.58, 0.34, 0.66].forEach((across) => {
      const x = innerWidth * across;
      let from = null;
      for (let y = 0; y <= innerHeight; y += 6) {
        const on = h.houseFloorAt(x, y) === level;
        if (on && from === null) from = y;
        if (from !== null && (!on || y + 6 > innerHeight)) { if (!best || y - from > best.tall + 12) best = { x, y: (from + y) / 2, tall: y - from }; from = null; }
      }
    });
    return best;
  };
  const teachNext = () => teachLeft.find((kind) => TEACH[kind].on === screen);
  /* The height in a room where the hand and its words cover the least of the doorway buttons. */
  const roomHeight = () => {
    const doors = [...document.querySelectorAll('.tour-door')].map((el) => el.getBoundingClientRect()).filter((b) => b.width > 0);
    const half = Math.min(innerWidth * 0.27, 130) + 50;
    const covered = (y) => doors.reduce((sum, b) => sum + Math.max(0, Math.min(b.right, innerWidth / 2 + half) - Math.max(b.left, innerWidth / 2 - half)) * Math.max(0, Math.min(b.bottom, y + 145) - Math.max(b.top, y - 15)), 0);
    return [0.46, 0.4, 0.34, 0.52, 0.28].map((k) => innerHeight * k).reduce((best, y) => (covered(y) < covered(best) ? y : best));
  };
  const roomQuiet = () => {
    const g = G();
    const w = W();
    return !!g && !!w && !!w.room && !w.busy && !g.onWay && (!g.running || g.holding);
  };
  const teachClear = () => {
    if (teachHeld || sheet || menuOpen || detailsOpen || !$.settings.hidden || document.hidden) return false;
    if (screen === 'room') return roomQuiet() && $.trouble.hidden;
    const h = H();
    const g = G();
    return !!h && screen === 'rest' && h.houseReady && h.mode === 'building' && !h.busy && !h.atStreet && !toHouse
      && !(g && g.describing) && !root.classList.contains('wx-going');
  };
  const teachSoon = (ms) => {
    clearTimeout(teachTimer);
    if (teachOn || !teachNext()) return;
    teachTimer = setTimeout(() => { if (teachClear()) teachShow(); else teachSoon(800); }, ms);
  };
  const teachShow = () => {
    const kind = teachNext();
    const at = kind === 'enter' ? floorMiddle(TEACH_FLOOR) : { x: innerWidth / 2, y: kind === 'look' ? roomHeight() : innerHeight * 0.46 };
    if (!at) { teachSoon(1500); return; }
    teachLeft = teachLeft.filter((one) => one !== kind);
    teachOn = kind;
    teachFrom = performance.now();
    $.teach.style.left = `${Math.round(at.x)}px`;
    $.teach.style.top = `${Math.round(at.y)}px`;
    $.teachText.dataset.t = TEACH[kind].text; // written again with the rest when the language changes
    $.teachText.textContent = t(TEACH[kind].text);
    $.teach.dataset.kind = kind;
    $.teach.classList.toggle('is-click', !touch);
    $.teach.hidden = false;
    void $.teach.offsetWidth;
    $.teach.classList.add('is-on');
    if (kind === 'enter') H().lightFloors([TEACH_FLOOR]);
    teachTimer = setTimeout(() => { teachHide(); teachSoon(500); }, TEACH[kind].ms);
  };
  const teachHide = () => {
    if (!teachOn) return;
    if (teachOn === 'enter' && H()) H().lightFloors([]);
    teachOn = null;
    clearTimeout(teachTimer);
    $.teach.classList.remove('is-on');
    setTimeout(() => { if (!teachOn) $.teach.hidden = true; }, 400);
  };
  const teachRelease = () => { if (!teachHeld) return; teachHeld = false; teachSoon(1500); };
  window.addEventListener('pointerdown', () => { if (screen !== 'rest' && screen !== 'room') return; teachHeld = true; if (teachOn && performance.now() - teachFrom < 2000) teachLeft.unshift(teachOn); teachHide(); clearTimeout(teachTimer); }, true);
  window.addEventListener('pointerup', teachRelease, true);
  window.addEventListener('pointercancel', teachRelease, true);
  window.addEventListener('resize', () => { if (teachOn === 'enter') teachHide(); });
  window.addEventListener('orbit-floor', () => { teachLeft = teachLeft.filter((kind) => kind !== 'enter'); });
  window.addEventListener('guide', (event) => { if ((event.detail || {}).type !== 'state') return; const g = G(); if (screen === 'room' ? !roomQuiet() : g && g.describing) teachHide(); if (!teachOn) teachSoon(700); });
  const toRest = () => {
    if (screen === 'rest') return;
    paintRest();
    setScreen('rest');
    window.dispatchEvent(new CustomEvent('site-rest'));
    setBar(true);
    afterFacade();
  };
  /* A floor picked at the rest view: into its plan, free (the guided tour is offered there, not started). */
  const goFloor = async (level) => {
    const h = H();
    if (!h || h.busy || h.mode !== 'building') return;
    if (!floorOpen(level)) { showDemoEnd(); return; }
    const g = G();
    if (g && !g.running) g.hush(); /* he may still be describing the house */
    freeFrom = true;
    root.classList.add('wx-going');
    /* The card laid out before the film, so the film lands exactly where the plan will sit (owner 12-18). */
    planCtx = { reason: 'free', level, touched: true, back: null };
    renderFoot();
    pv = makeView(level, relayout(true));
    pv.mix = 0;
    applyPlan();
    await h.enterFloor(level);
    if (screen === 'rest' && h.mode === 'building') root.classList.remove('wx-going');
  };
  let freeFrom = false;
  /* The bar at the house: play/pause is his description of it, Next the ground floor's plan, Back the street. */
  const toggleHouse = () => {
    const g = G();
    const h = H();
    if (!g || !h || h.busy) return;
    unlockAll();
    if (!g.describing) g.welcome();
    else if (g.paused && !g.resuming) g.resume();
    else g.pause();
    paintMid();
  };
  const stepHouse = async (by) => {
    const h = H();
    const g = G();
    if (!h || h.busy || rising) return;
    unlockAll();
    if (by > 0) { goGround(); return; }
    if (g) g.hush();
    root.classList.add('wx-going');
    if (await h.showStreet()) toStreet(); else root.classList.remove('wx-going');
  };
  const afterFacade = () => {
    const h = H();
    setTimeout(() => { try { if (h.keepRest) h.keepRest(); } catch (error) { /* loading later is fine */ } }, 600);
  };
  /* PERFORMANCE PHASE 01 (owner 12-19 chose "Follow the new brief"): Start waits only for what the first view needs: the
     opening film and the house's pictures (window.SiteFirstView). The model for the floor lights comes right after
     (2026-12-23), the rest from the press on. */
  const beginWhenAll = () => {
    Promise.resolve(window.SiteFirstView).then(begin, begin);
  };
  if (window.SiteReady) beginWhenAll(); else window.addEventListener('site-ready', beginWhenAll, { once: true });

  const unlockAll = () => {
    const h = H();
    try { if (window.Sound && Sound.unlock) Sound.unlock(); } catch (error) { /* no sound card */ }
    try { if (h && h.unlockFilms) h.unlockFilms(); } catch (error) { /* films play anyway */ }
  };
  /* The camera rises over the ground floor and the plan settles into its card (boards 3 and 4). */
  let rising = false;
  /* A floor picked on the house (app.js 'orbit-floor'): into that floor's plan. */
  window.addEventListener('orbit-floor', (event) => { if (screen === 'rest') { unlockAll(); goFloor(event.detail || 0); return; } if (screen === 'facade') { unlockAll(); goGround(event.detail || 0); } });
  const goGround = async (level = 0) => {
    if (rising || screen === 'rise' || screen === 'plan') return;
    if (!floorOpen(level)) { showDemoEnd(); return; }
    rising = true;
    const h = H();
    const g = G();
    if (g && !g.running) g.hush(); /* Next while he still describes the house */
    setScreen('rise');
    $.riseTitle.textContent = floorTitle(level);
    setBar(false);
    /* no caption here (owner 12-18: remove the line that says what the camera does) */
    planCtx = { reason: 'guide', level, touched: false, back: null };
    userPlan = true;
    renderFoot();
    const box = relayout(true);
    pv = makeView(level, box);
    pv.mix = 0;
    applyPlan();
    /* "Come with me" starts with the film's first picture (2026-12-24, owner: "the guide starts talking before the
       transition load pause the voice to start with the video"); with no film, once the plan is up. */
    let line = null;
    const speak = () => { if (g && !line) line = g.comeWithMe(); };
    if (g) g.readyComeWithMe();
    for (let i = 0; i < 40 && (h.busy || h.mode !== 'building'); i += 1) await wait(100);
    window.addEventListener('site-floor-film', speak, { once: true });
    await h.enterFloor(level);
    window.removeEventListener('site-floor-film', speak);
    userPlan = false;
    if (h.mode !== 'floor') { rising = false; setBar(true); clearCaption('rise'); if (h.atStreet) toStreet(); else toRest(); return; }
    speak();
    clearCaption('rise');
    setScreen('plan');
    setBar(true);
    await tweenView({ mix: 1 }, reduce ? 0 : 950, easeInOut);
    rising = false;
    if (line) await Promise.race([line, wait(3500)]);
    if (screen === 'plan' && h.mode === 'floor' && !h.busy && planCtx.reason === 'guide' && !planCtx.touched && g && !g.running && !sheet) g.start(level ? Math.max(0, g.firstOfFloor(level)) : 0);
  };

  /* ---------- The plan card (boards 4, 7, 8) ---------- */
  let pv = null;
  let planCtx = { reason: 'guide', level: 0, touched: false, back: null };
  let userPlan = false;
  let switching = false;
  let focusStop = null;
  const planSize = () => (H() && H().planImageSize ? H().planImageSize() : { w: 1600, h: 900 });
  const boundsCache = {};
  const boundsOf = (level) => {
    if (boundsCache[level]) return boundsCache[level];
    const plans = H() && H().plans;
    const f = plans && plans.floors.find((x) => x.level === level);
    /* the home's own edges in the picture, wall tops included */
    if (f && f.bounds) { boundsCache[level] = { ...f.bounds }; return boundsCache[level]; }
    let x0 = 1; let y0 = 1; let x1 = 0; let y1 = 0;
    ((f && f.rooms) || []).forEach((room) => (room.outline || []).forEach(([u, v]) => { x0 = Math.min(x0, u); y0 = Math.min(y0, v); x1 = Math.max(x1, u); y1 = Math.max(y1, v); }));
    if (x1 <= x0 || y1 <= y0) { x0 = 0; y0 = 0; x1 = 1; y1 = 1; }
    const px = 0.012;
    const py = 0.02;
    boundsCache[level] = { x0: Math.max(0, x0 - px), y0: Math.max(0, y0 - py), x1: Math.min(1, x1 + px), y1: Math.min(1, y1 + py) };
    return boundsCache[level];
  };
  const stageRect = () => { const s = document.getElementById('stage'); return s ? s.getBoundingClientRect() : { left: 0, top: 0, width: innerWidth, height: innerHeight }; };
  /* The card's box on the screen, the tabs above it and the buttons below (beside it on a short wide screen). */
  /* 2026-12-30, owner: "remove the white frame, let the model take the whole screen": the card IS the whole screen on every
     device; areaBox is the part of it the tabs, buttons and side column leave free, where the whole plan is fitted. */
  let cardBox = null;
  let areaBox = null;
  let lastPad = null;
  /* the middle of the part of the card the plan is fitted into (the card less the floating tabs and buttons) */
  const fitBox = (v) => { const p = v.pad || {}; const l = p.l || 0; const t = p.t || 0; return { x: v.box.x + l, y: v.box.y + t, w: Math.max(60, v.box.w - l - (p.r || 0)), h: Math.max(60, v.box.h - t - (p.b || 0)) }; };
  const fitMid = (v) => { const f = fitBox(v); return [f.x + f.w / 2, f.y + f.h / 2, f.h]; };
  /* strips measured from the free part (areaBox), made strips of the whole screen */
  const padOut = (area, p, sides = false) => ({ t: area.y + p.t, b: innerHeight - area.y - area.h + p.b, l: sides ? area.x : 0, r: sides ? innerWidth - area.x - area.w : 0 });
  let sideLayout = false;
  let planRot = 0;
  const relayout = (force = false) => {
    if (screen !== 'plan' && screen !== 'rise' && !force) return cardBox;
    const vw = innerWidth;
    const vh = innerHeight;
    const cs = getComputedStyle(root);
    const safeT = parseFloat(cs.getPropertyValue('--safe-t')) || 0;
    const safeB = parseFloat(cs.getPropertyValue('--safe-b')) || 0;
    const safeL = parseFloat(cs.getPropertyValue('--safe-l')) || 0;
    const safeR = parseFloat(cs.getPropertyValue('--safe-r')) || 0;
    /* A computer (2026-12-17, owner: "make them fill the screen more, i dont want all that side bar on the desktop"):
       the card fills the screen and the tabs and buttons float over its top and bottom. */
    const fill = !touch && matchMedia('(hover: hover) and (pointer: fine)').matches && vw >= 820;
    sideLayout = !fill && vw >= vh * 1.3 && vh < 620;
    $.plan.classList.toggle('is-side', sideLayout);
    $.plan.classList.toggle('is-fill', fill);
    let pad = null;
    const gap = sideLayout ? 12 : 14;
    let box;
    let refH = 0;
    const head = $.planHead;
    const foot = $.foot;
    if (sideLayout) {
      const colW = Math.min(320, Math.max(250, vw * 0.3));
      const start = ar() ? vw - safeR - 12 - colW : safeL + 12;
      Object.assign(head.style, { left: `${start}px`, right: 'auto', width: `${colW}px`, insetInline: 'auto' });
      Object.assign(foot.style, { left: `${start}px`, right: 'auto', width: `${colW}px`, insetInline: 'auto', bottom: '0px' });
      const x = ar() ? safeL + 12 : start + colW + 12;
      box = { x, y: safeT + 12, w: vw - colW - safeL - safeR - 36, h: vh - safeT - safeB - 24 };
    } else if (fill) {
      ['left', 'right', 'width', 'insetInline', 'bottom'].forEach((k) => { head.style[k] = ''; foot.style[k] = ''; });
      box = { x: safeL + 10, y: safeT + 10, w: vw - safeL - safeR - 20, h: vh - safeT - safeB - 20 };
      const footTop = foot.getBoundingClientRect().top || (vh - 120);
      pad = { t: Math.max(0, head.getBoundingClientRect().bottom - box.y + 6), b: Math.max(0, box.y + box.h - footTop + 4) };
      refH = Math.max(120, box.h - pad.t - pad.b);
    } else {
      ['left', 'right', 'width', 'insetInline', 'bottom'].forEach((k) => { head.style[k] = ''; foot.style[k] = ''; });
      const top = head.getBoundingClientRect().bottom + gap;
      let footH = foot.getBoundingClientRect().height || 120;
      /* the guide's bar and its captions sit under the card while the floor's tour runs (owner 12-19 "ui overlap") */
      if (root.classList.contains('wx-plan-tour')) footH = Math.max(footH, 178);
      const bottom = vh - footH - gap;
      const maxW = Math.min(vw - safeL - safeR - 24, 1400);
      const w = maxW;
      box = { x: (vw - w) / 2, y: top, w, h: Math.max(120, bottom - top) };
      /* The turn is chosen with a fixed foot height, so it does not flip when the foot grows into a sheet
         (tablet test: the first floor lay sideways on an upright tablet because its foot was taller). */
      refH = Math.max(120, vh - 150 - gap - top);
    }
    /* Phones and tablets (owner 12-19: "the ui overlaps and i cant see the whole floor"): the card keeps a top strip for
       Outside the house and where you are, and a bottom strip for Whole plan and the zoom, so nothing sits on the plan. */
    const hb = $.houseBtn;
    if (!fill) {
      pad = { t: 54, b: 54 };
      Object.assign(hb.style, { top: `${box.y + 8}px`, bottom: 'auto', left: ar() ? 'auto' : `${box.x + 10}px`, right: ar() ? `${vw - box.x - box.w + 10}px` : 'auto' });
    } else ['top', 'bottom', 'left', 'right'].forEach((k) => { hb.style[k] = ''; });
    root.classList.toggle('wx-cardpad', !fill);
    root.classList.toggle('wx-side', sideLayout);
    if (sideLayout) {
      const colW = Math.min(320, Math.max(250, vw * 0.3));
      root.style.setProperty('--col-l', `${ar() ? vw - safeR - 12 - colW : safeL + 12}px`);
      root.style.setProperty('--col-w', `${colW}px`);
    }
    const area = box;
    areaBox = area;
    box = { x: 0, y: 0, w: vw, h: vh, r: 0 };
    cardBox = box;
    pad = padOut(area, pad, sideLayout);
    lastPad = pad;
    const lay = (node, b) => Object.assign(node.style, { left: `${b.x}px`, top: `${b.y}px`, width: `${b.w}px`, height: `${b.h}px` });
    [$.card, $.hit].forEach((node) => lay(node, box));
    lay($.cardUi, area);
    /* The plan turned upright when that shows it larger (a screen held upright). */
    const b = boundsOf(0);
    const S = planSize();
    const bw = (b.x1 - b.x0) * S.w;
    const bh = (b.y1 - b.y0) * S.h;
    const boxH = refH || area.h;
    const flat = Math.min(area.w / bw, boxH / bh);
    const turned = Math.min(area.w / bh, boxH / bw);
    planRot = turned > flat * 1.08 ? Math.PI / 2 : 0;
    /* Upright phones (owner 12-20: "sometimes the ui make the floor plan too small"): the strips above and below the plan
       are only kept where the plan would run under the card's buttons. */
    if (!fill && !sideLayout) {
      pad = cardPadFor(pv ? pv.level : planCtx.level, planRot);
      lastPad = pad;
    }
    if (pv) {
      const st = stageRect();
      pv.box = { x: box.x - st.left, y: box.y - st.top, w: box.w, h: box.h, r: box.r };
      pv.rot = planRot;
      pv.pad = pad;
      clampPan(pv);
      applyPlan();
    }
    $.marks.style.clipPath = `inset(${box.y}px ${vw - box.x - box.w}px ${vh - box.y - box.h}px ${box.x}px round ${box.r}px)`;
    return box;
  };
  const cardPad = () => (lastPad ? { ...lastPad } : null);
  /* Every floor's plan is the live 3D house's (app.js), which fits itself into the card. */
  const isLive = (level) => { const h = H(); return !!h && h.houseReady && level != null && (h.mode !== 'floor' || h.livePlan); };
  /* The card's top and bottom strips for a floor (phones and tablets): 54 px each, for Outside the house at the top and
     Whole plan and the zoom at the bottom, unless the plan, drawn taller into them, still leaves room beside it in the
     card's corners for those buttons (a tall, narrow floor on an upright phone: it was drawn about a fifth smaller). */
  const PAD_FULL = 54;
  const cardPadFor = (level, rot) => {
    if (!areaBox) return { t: PAD_FULL, b: PAD_FULL };
    /* as wide as the screen, as tall as the free part */
    const box = { x: 0, y: areaBox.y, w: innerWidth, h: areaBox.h };
    const full = padOut(areaBox, { t: PAD_FULL, b: PAD_FULL });
    if (level == null || (H() && !H().plans)) return full;
    const b = boundsOf(level);
    const S = planSize();
    const bw = (b.x1 - b.x0) * S.w;
    const bh = (b.y1 - b.y0) * S.h;
    const q = Math.abs(Math.sin(rot || 0)) > 0.5;
    let ew = q ? bh : bw;
    let eh = q ? bw : bh;
    if (isLive(level)) { const st = stageRect(); ({ ew, eh } = H().livePlanSize({ box: { x: box.x - st.left, y: box.y - st.top, w: box.w, h: box.h }, pad: { t: PAD_FULL, b: PAD_FULL }, zoom: 1, panX: 0, panY: 0 })); }
    const zoomEl = root.querySelector('.wx-zoom');
    const need = Math.max($.whole.offsetWidth || 110, (zoomEl && zoomEl.offsetWidth) || 90, $.houseBtn.offsetWidth ? 62 : 0) + 16;
    /* "you are in ..." sits in the top strip: kept there */
    const top = $.here.hidden ? 8 : PAD_FULL;
    const tight = Math.min((box.w - 2 * need) / ew, (box.h - top - 8) / eh);
    const wide = Math.min(box.w / ew, (box.h - 2 * PAD_FULL) / eh);
    if (!(tight > wide * 1.02)) return full;
    const spare = Math.max(0, box.h - top - 8 - eh * tight);
    return padOut(areaBox, { t: top + spare / 2, b: 8 + spare / 2 });
  };
  const makeView = (level, box = cardBox || relayout(true)) => {
    const st = stageRect();
    const v = { level, box: { x: box.x - st.left, y: box.y - st.top, w: box.w, h: box.h, r: box.r || 0 }, bounds: { ...boundsOf(level) }, zoom: 1, panX: 0, panY: 0, mix: 1, rot: planRot, pad: cardPad() };
    if (cardBox && root.classList.contains('wx-cardpad') && !sideLayout) v.pad = cardPadFor(level, planRot);
    v.zoom = baseZoom(v);
    return v;
  };
  /* A phone held upright (owner 12-18: "look again at the reference PDF, notice the use of the side bars"): the boards'
     plan fills the card's width with no bars beside it, so the plan opens zoomed to the card's width (the tall floor
     can be dragged up and down); "Whole plan" still shows all of it. */
  const baseZoom = (v) => {
    /* Owner 12-18 after trying it: "I want to see the whole plan on one screen": the plan opens whole again. */
    if (true) return 1;
    try { const at = placeOf({ ...v, zoom: 1, panX: 0, panY: 0 }); const k = (v.box.w * 0.98) / Math.max(1, at.ew); return Number.isFinite(k) ? clamp(k, 1, 1.5) : 1; } catch (error) { return 1; }
  };
  const homeZoom = () => (pv ? baseZoom(pv) : 1);
  const applyPlan = () => { const h = H(); if (h && pv) h.setPlanView({ ...pv, box: { ...pv.box }, bounds: { ...pv.bounds } }); };
  /* The engine's own placing (app.js cardPlanPlace), repeated here to aim the zoom. */
  const placeOf = (v) => {
    if (isLive(v.level)) return H().livePlanSize(v);
    const S = planSize();
    const b = v.bounds;
    const bw = (b.x1 - b.x0) * S.w;
    const bh = (b.y1 - b.y0) * S.h;
    const rot = v.rot || 0;
    const quarter = Math.abs(Math.sin(rot)) > 0.5;
    const [mx0, my0, fh] = fitMid(v);
    const fw = fitBox(v).w;
    const fit = quarter ? Math.min(fw / bh, fh / bw) : Math.min(fw / bw, fh / bh);
    const scale = fit * (v.zoom || 1);
    const w = S.w * scale;
    const h = S.h * scale;
    const cx = mx0 + (v.panX || 0);
    const cy = my0 + (v.panY || 0);
    const dx = ((b.x0 + b.x1) / 2 - 0.5) * w;
    const dy = ((b.y0 + b.y1) / 2 - 0.5) * h;
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    const mx = cx - (dx * c - dy * s);
    const my = cy - (dx * s + dy * c);
    return { x: mx - w / 2, y: my - h / 2, w, h, rot, scale, fit, ew: (quarter ? bh : bw) * scale, eh: (quarter ? bw : bh) * scale };
  };
  const uvToStage = (v, [u, p]) => {
    if (isLive(v.level)) return H().livePlanPoint(v, [u, p]);
    const at = placeOf(v);
    const x = at.x + u * at.w;
    const y = at.y + p * at.h;
    if (!at.rot) return [x, y];
    const cx = at.x + at.w / 2;
    const cy = at.y + at.h / 2;
    const c = Math.cos(at.rot);
    const s = Math.sin(at.rot);
    return [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c];
  };
  const ZOOM_MAX = 3.2;
  /* The live plan can be moved a little even when all of it shows (one finger moves it); slack: that much of the card. */
  const clampPan = (v, slack = 0.25) => {
    v.zoom = clamp(v.zoom, 1, ZOOM_MAX);
    const live = isLive(v.level);
    const at = live ? H().livePlanSize(v, true) : placeOf(v);
    const mx = Math.max(live ? v.box.w * slack : 0, at.ew > v.box.w ? (at.ew - v.box.w) / 2 + 18 : 0);
    const my = Math.max(live ? v.box.h * slack : 0, at.eh > v.box.h ? (at.eh - v.box.h) / 2 + 18 : 0);
    v.panX = clamp(v.panX, -mx, mx);
    v.panY = clamp(v.panY, -my, my);
  };
  /* Zoom about a point of the stage (a pinch's middle, the mouse, or the card's centre). */
  const zoomAt = (v, factor, fx, fy) => {
    const z0 = v.zoom;
    const z1 = clamp(z0 * factor, 1, ZOOM_MAX);
    const [cx, cy] = fitMid(v);
    const qx = fx - cx - v.panX;
    const qy = fy - cy - v.panY;
    v.panX = fx - cx - qx * (z1 / z0);
    v.panY = fy - cy - qy * (z1 / z0);
    v.zoom = z1;
    clampPan(v);
  };
  /* A view that puts a plan point in the middle of the card at a zoom. */
  const centredOn = (v, uv, zoom) => {
    const probe = { ...v, zoom, panX: 0, panY: 0 };
    const [x, y] = uvToStage(probe, uv);
    const [mx, my] = fitMid(v);
    probe.panX = mx - x;
    probe.panY = my - y;
    clampPan(probe, 0);
    return probe;
  };
  let tweenId = 0;
  /* Next pressed while the plan zooms: the zoom ends at once (guide.js, finishMove). */
  let hurryPlan = false;
  const planWait = async (ms) => { const until = performance.now() + ms; while (!hurryPlan && performance.now() < until) await wait(30); };
  const tweenView = (target, ms, ease = easeInOut) => new Promise((done) => {
    if (!pv) { done(); return; }
    const id = (tweenId += 1);
    const from = { zoom: pv.zoom, panX: pv.panX, panY: pv.panY, mix: pv.mix == null ? 1 : pv.mix, bounds: { ...pv.bounds } };
    const padFrom = pv.pad ? { ...pv.pad } : null;
    const padTo = target.pad && padFrom ? { ...target.pad } : null;
    const to = { zoom: target.zoom ?? from.zoom, panX: target.panX ?? from.panX, panY: target.panY ?? from.panY, mix: target.mix ?? from.mix, bounds: target.bounds || from.bounds };
    if (!ms) { Object.assign(pv, to, { bounds: { ...to.bounds } }); if (padTo) pv.pad = padTo; applyPlan(); done(); return; }
    const t0 = performance.now();
    const step = () => {
      if (id !== tweenId || !pv) { done(); return; }
      const k = hurryPlan ? 1 : clamp((performance.now() - t0) / ms, 0, 1);
      const e = ease(k);
      pv.zoom = from.zoom + (to.zoom - from.zoom) * e;
      pv.panX = from.panX + (to.panX - from.panX) * e;
      pv.panY = from.panY + (to.panY - from.panY) * e;
      pv.mix = from.mix + (to.mix - from.mix) * e;
      ['x0', 'y0', 'x1', 'y1'].forEach((key) => { pv.bounds[key] = from.bounds[key] + (to.bounds[key] - from.bounds[key]) * e; });
      if (padTo) pv.pad = Object.fromEntries(['t', 'b', 'l', 'r'].map((key) => [key, (padFrom[key] || 0) + ((padTo[key] || 0) - (padFrom[key] || 0)) * e]));
      applyPlan();
      if (k < 1) requestAnimationFrame(step); else done();
    };
    requestAnimationFrame(step);
  });

  /* World place of a stop on its floor's plan picture (fitted from content.js rooms against plans.json outlines). */
  const PLAN_MAP = { 0: [0.03225, 0.5019, -0.0573, 0.5568], 1: [0.03692, 0.573, -0.0656, 0.5642], 2: [0.0398, 0.5384, -0.0708, 0.5694] };
  const stopUV = (key) => {
    const h = H();
    const stop = h && h.tour && h.tour.rooms[key];
    const level = h ? h.levelOfStop(key) : null;
    if (!stop || level == null) return null;
    const m = PLAN_MAP[level];
    const [x, , z] = stop.eye || [0, 0, 0];
    let uv = [m[0] * z + m[1], m[2] * x + m[3]];
    if (!(uv[0] > 0.02 && uv[0] < 0.98 && uv[1] > 0.02 && uv[1] < 0.98)) {
      const f = h.plans.floors.find((item) => item.level === level);
      const room = f && f.rooms.find((r) => r.stop === key || (key === 'outside' && r.name === 'Parking Court'));
      if (room && room.button) uv = room.button.slice();
      else uv = [clamp(uv[0], 0.04, 0.96), clamp(uv[1], 0.04, 0.96)];
    }
    return { uv, level, m };
  };
  let markBelow = false;
  /* The dot and its view cone (board 7), or the start ring (board 8). */
  const paintMarks = () => {
    const h = H();
    /* The room buttons come in WITH the plan (owner 12-18: "fix the timing on the icons in the plans"): the plan no
       longer moves while the card settles, so they fade in as it settles instead of popping in after it. */
    const show = screen === 'plan' && pv && h && h.mode === 'floor';
    /* style written only when it changes (PERFORMANCE PHASE 01: rewritten every frame, each forcing the layout read below) */
    const put = (el, prop, v) => { if (el.style[prop] !== v) el.style[prop] = v; };
    if (!show) { put($.marks, 'display', 'none'); if (!$.markLabel.hidden) $.markLabel.hidden = true; put($.labels, 'display', 'none'); return; }
    const fadeIn = pv.mix == null ? 1 : clamp(pv.mix / 0.6, 0, 1);
    put($.marks, 'display', '');
    put($.labels, 'display', '');
    put($.marks, 'opacity', fadeIn >= 1 ? '' : String(fadeIn));
    put($.labels, 'opacity', fadeIn >= 1 ? '' : String(fadeIn));
    const level = h.planLevel;
    const st = stageRect();
    paintLabels(level, st);
    let dotKey = null;
    let ringKey = null;
    let label = '';
    if (focusStop && h.levelOfStop(focusStop) === level) ringKey = focusStop;
    else if (planCtx.back && planCtx.back.level === level && planCtx.reason === 'where') dotKey = planCtx.back.stop;
    else {
      const saved = null; /* no remembered place (owner 12-17) */
      const g = G();
      const first = g ? g.PARTS[g.firstOfFloor(level, { skipPlan: true })] : null;
      /* the ground floor starts in front of the villa, off the plan: its own button stands there, and a start mark on the front
         court pointed at the main entrance instead (2026-12-30, owner: "after the ground floor plan, the front, not the entrance") */
      ringKey = saved ? saved.stop : first && first.stop !== 'outside' ? first.stop : null;
      label = saved ? roomName(saved.stop) : t('startMark');
    }
    const at = (key) => { const s = stopUV(key); if (!s) return null; const [x, y] = h.planToStage(s.uv); return { x: x + st.left, y: y + st.top, s }; };
    if (dotKey) {
      const p = at(dotKey);
      if (!p) { $.marks.style.display = 'none'; return; }
      const view = planCtx.back.view || { yaw: 0, fov: 62 };
      const yaw = (view.yaw * Math.PI) / 180;
      const { m } = p.s;
      const ahead = [p.s.uv[0] + m[0] * Math.cos(yaw) * 2, p.s.uv[1] + m[2] * Math.sin(yaw) * 2];
      const [ax, ay] = h.planToStage(ahead);
      const dir = Math.atan2(ay + st.top - p.y, ax + st.left - p.x);
      const aspect = planCtx.back.aspect || innerWidth / innerHeight;
      const half = Math.min(1.1, Math.atan(Math.tan(((view.fov || 62) * Math.PI) / 360) * aspect));
      const len = clamp(46 * Math.sqrt(pv.zoom || 1) + 26, 60, 120);
      const a1 = dir - half;
      const a2 = dir + half;
      $.cone.setAttribute('d', `M${p.x},${p.y} L${p.x + Math.cos(a1) * len},${p.y + Math.sin(a1) * len} A${len},${len} 0 0 1 ${p.x + Math.cos(a2) * len},${p.y + Math.sin(a2) * len} Z`);
      $.cone.style.display = '';
      $.dot.setAttribute('cx', p.x); $.dot.setAttribute('cy', p.y); $.dot.style.display = '';
      $.ring.style.display = 'none';
      $.markLabel.hidden = true;
    } else if (ringKey) {
      const p = at(ringKey);
      if (!p) { $.marks.style.display = 'none'; return; }
      $.cone.style.display = 'none';
      $.dot.setAttribute('cx', p.x); $.dot.setAttribute('cy', p.y); $.dot.style.display = '';
      $.ring.setAttribute('cx', p.x); $.ring.setAttribute('cy', p.y); $.ring.style.display = '';
      const showLabel = !!label && !focusStop;
      $.markLabel.hidden = !showLabel;
      if (showLabel) {
        $.markLabel.textContent = label;
        const r = $.markLabel.getBoundingClientRect();
        const lx = clamp(p.x - r.width / 2, cardBox.x + 8, cardBox.x + cardBox.w - r.width - 8);
        if (performance.now() >= movingUntil) markBelow = p.y - 22 - r.height < cardBox.y + 8;
        const ly = markBelow ? p.y + 22 : p.y - 22 - r.height;
        Object.assign($.markLabel.style, { left: `${lx}px`, top: `${ly}px` });
      }
    } else {
      $.marks.style.display = 'none';
      $.markLabel.hidden = true;
    }
  };

  /* Room names on the plan (visitor tests, 2026-12-17: "no room names, I can't find the kitchen"): every room with a
     stop is a button that takes the tour there; the other rooms are named when the plan is large or zoomed in. */
  let labelsLevel = -1;
  let labelItems = [];
  let labelsWidth = 0;
  /* the front court is the 'frontcourt' stop: named and reachable from the ground floor plan (owner 12-17) */
  const NOT_LABELLED = ['Guard Room', 'Guard Bath'];
  const buildLabels = (level) => {
    labelsLevel = level;
    labelItems.forEach((i) => { i.w = 0; });
    $.labels.innerHTML = '';
    const h = H();
    const f = h && h.plans && h.plans.floors.find((x) => x.level === level);
    const tr = (text) => (ar() && window.siteLanguage ? window.siteLanguage.tr(text) : text);
    /* The stop outside the house has no room on the plan: its button stands past the front court (2026-12-30, owner: "add a
       button on the plan for the stop outside the house"). */
    const spots = [...((f && f.rooms) || []), ...(level === 0 ? [{ name: 'Outside', stop: 'outside', button: [1.03, 0.52] }] : [])];
    labelItems = spots.filter((r) => r.button && r.stop && ROOMS[r.stop] && !NOT_LABELLED.includes(r.name)).map((room) => {
      const go = !!(room.stop && ROOMS[room.stop]);
      const el = document.createElement(go ? 'button' : 'span');
      el.className = `wx-label${go ? ' is-go' : ''}`;
      el.textContent = go ? roomName(room.stop) : num(tr(room.name));
      const item = { el, uv: room.button, go, stop: room.stop, name: room.name };
      if (go) {
        el.type = 'button';
        el.setAttribute('aria-label', t('goRoom', roomName(room.stop)));
        /* the first tap opens its little window, the second (or the window) goes in */
        el.addEventListener('click', () => { if (popItem !== item) { openPop(item); litRoom(item.name); } else goToRoom(room.stop); });
      } else el.setAttribute('aria-hidden', 'true');
      $.labels.append(el);
      return item;
    });
    closePop();
  };
  /* Phones (owner 12-23: "look like the desktop while not making them too big"): the plan's room buttons are the computer's
     names, smaller; a name with no free place is a dot. A tap opens a small window with "Go in" over it. */
  const dotLabels = () => document.documentElement.classList.contains('small');
  let popItem = null;
  const pop = document.createElement('div');
  pop.className = 'wx-dotpop';
  pop.hidden = true;
  pop.addEventListener('click', (e) => { e.stopPropagation(); if (popItem) { const stop = popItem.stop; closePop(); goToRoom(stop); } });
  const openPop = (item) => {
    popItem = item;
    labelItems.forEach((i) => i.el.classList.toggle('is-picked', i === item));
    const size = sizeOf(item.stop);
    const sizeLine = size ? `${t('metres', fmt(size.small), fmt(size.big))}${ar() ? '، ' : ' · '}${t('about', num(size.area))}` : '';
    pop.innerHTML = `<b>${roomName(item.stop)}</b>${sizeLine ? `<small>${sizeLine}</small>` : ''}<span class="wx-dotpop-go">${item.stop === 'outside' ? (ar() ? 'اذهب إلى هناك' : 'Go there') : ar() ? 'ادخل الغرفة' : 'Go in'}</span>`;
    if (popAnim) { popAnim.cancel(); popAnim = null; }
    pop.style.visibility = 'hidden';
    pop.style.pointerEvents = '';
    pop.hidden = false;
    if (!pop.parentNode) $.labels.append(pop);
    const h = H();
    if (h) paintLabels(h.planLevel, stageRect());
    pop.style.visibility = '';
    if (popItem === item) popMotion(item, true);
  };
  /* The window grows out of the pressed room's button to its place, and shrinks back into it (owner 12-22: "expand from
     the button, not come from the sides"). It starts at the button's own spot and size; its words come in on the way. */
  let popAnim = null;
  const popMotion = (item, opening) => {
    if (!pop.animate || item.x == null || matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
    const k = (a, b) => Math.min(1, (a || 20) / (b || 1)).toFixed(3);
    const atButton = `translate(${item.x}px, ${item.y}px) translate(-50%, -50%) scale(${k(item.el.offsetWidth, pop.offsetWidth)}, ${k(item.el.offsetHeight, pop.offsetHeight)})`;
    const timing = opening ? { duration: 300, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' } : { duration: 190, easing: 'cubic-bezier(0.4, 0, 0.7, 0.2)' };
    const place = pop.style.transform;
    const steps = [{ transform: atButton }, { transform: place }];
    const words = [{ opacity: 0 }, { opacity: 0, offset: 0.25 }, { opacity: 1 }];
    if (!opening) { steps.reverse(); words.reverse(); words[1] = { opacity: 0, offset: 0.6 }; }
    [...pop.children].forEach((el) => el.animate(words, { duration: timing.duration, fill: opening ? 'none' : 'forwards' }));
    popAnim = pop.animate(steps, { ...timing, fill: opening ? 'none' : 'forwards' });
    return popAnim;
  };
  /* back: shrink into the button (a window put away); without it, gone at once (going into the room, leaving the floor) */
  const closePop = (back = false) => {
    const item = popItem;
    popItem = null;
    labelItems.forEach((i) => i.el.classList.remove('is-picked'));
    if (back && !item) return; /* already on its way back */
    if (popAnim) { popAnim.cancel(); popAnim = null; }
    const anim = back ? popMotion(item, false) : null;
    if (!anim) { pop.hidden = true; return; }
    pop.style.pointerEvents = 'none';
    anim.onfinish = () => { if (popAnim !== anim) return; pop.hidden = true; anim.cancel(); popAnim = null; };
  };
  /* A pressed room stays lit on touch screens (owner 12-20: a pressed room should show; its steel-blue highlight, ui.css)
     until another room or a spot off the rooms is pressed, or anything else on the screen. */
  const litRoom = (name) => { const h = H(); if (screen === 'plan' && h && h.hoverPlanRoom) h.hoverPlanRoom(name); };
  document.addEventListener('pointerdown', (e) => {
    const off = !e.target.closest('.wx-dotpop, .wx-label') && e.target !== $.hit;
    if (popItem && off) closePop(true);
    if (off && e.pointerType !== 'mouse') litRoom(null);
  }, true);
  /* Outside the house sits in the card's empty space (owner 12-19): sideways, at the top of the side column; upright,
     in the wider margin beside the plan; in the card's top strip only when neither has room. */
  const placeHouse = (st) => {
    const hb = $.houseBtn;
    if (!cardBox || !pv || !root.classList.contains('wx-cardpad')) { hb.classList.remove('is-gutter'); return; }
    let spot = null;
    if (sideLayout) {
      const hr = $.planHead.getBoundingClientRect();
      spot = { x: hr.left + hr.width / 2, y: hr.bottom + 14, w: hr.width - 16, top: true };
    } else {
      /* Always from the whole plan, never from its zoom, drag or pull: the button stays the same size, shape and place
         (owner 12-26: "make it static"; pulling out made it wider and could swap its side). */
      const at = placeOf({ ...pv, zoom: 1, panX: 0, panY: 0 });
      const mid = fitMid(pv)[0] + st.left;
      const gR = cardBox.x + cardBox.w - (mid + at.ew / 2);
      const gL = (mid - at.ew / 2) - cardBox.x;
      const g = Math.max(gR, gL);
      const pt = (pv.pad && pv.pad.t) || 0;
      /* the plan sits in the middle: a rounding hair between the two margins must not choose the side */
      const right = gR >= gL - 1;
      if (g >= 62) spot = { x: right ? cardBox.x + cardBox.w - gR / 2 : cardBox.x + gL / 2, y: cardBox.y + pt + 4, w: g - 10 };
    }
    hb.classList.toggle('is-gutter', !!spot && !sideLayout);
    hb.classList.toggle('is-col', !!spot && sideLayout);
    if (!spot) {
      Object.assign(hb.style, { top: `${areaBox.y + 8}px`, bottom: 'auto', left: ar() ? 'auto' : `${areaBox.x + 10}px`, right: ar() ? `${innerWidth - areaBox.x - areaBox.w + 10}px` : 'auto', maxWidth: '' });
      return;
    }
    Object.assign(hb.style, { left: `${spot.x}px`, right: 'auto', top: `${spot.y}px`, bottom: 'auto', maxWidth: `${Math.max(56, spot.w)}px` });
  };
  /* While the plan is being zoomed or dragged (and for a moment after), a button that shows keeps its place over its
     room and none is taken away or moved aside for another: they are laid out again once the plan is still (owner 12-22:
     "icons flicker when I pinch the floor map"). */
  let lastView = '';
  let movingUntil = 0;
  const planMoving = () => {
    if (!pv || (pv.mix != null && pv.mix < 1)) { lastView = ''; movingUntil = 0; return false; }
    const now = performance.now();
    const view = [pv.zoom, pv.panX, pv.panY, ...((H() && H().planTurned) || [])].map((n) => (n || 0).toFixed(3)).join();
    if (lastView && view !== lastView) movingUntil = now + 220;
    lastView = view;
    return now < movingUntil;
  };
  const paintLabels = (level, st) => {
    const h = H();
    const moving = planMoving() && labelsLevel === level;
    placeHouse(st);
    if (labelsLevel !== level) buildLabels(level);
    if (labelsWidth !== innerWidth) { labelsWidth = innerWidth; labelItems.forEach((i) => { i.w = 0; }); }
    /* Names never sit on each other: rooms the tour stops in are placed first, and a name that would cover one
       already placed moves a little up or down, or is left out if there is no room for it. */
    /* The dot, the start ring with its label and the "you are here" pill keep their place too. */
    const placed = [$.markLabel, $.here, $.ring, $.dot, $.foot.classList.contains('is-sheet') ? $.foot : $.footMain, $.tabs, $.whole, $.zoomIn.parentNode, $.houseBtn, $.barRoom].filter((el) => el && !el.hidden && el.getClientRects().length).map((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
    }).filter((r) => r.w > 0);
    const dot = planCtx.back && planCtx.back.level === level ? planCtx.back.stop : null;
    labelItems.slice().sort((a, b) => b.go - a.go).forEach((item) => {
      const [x, y] = h.planToStage(item.uv);
      let px = x + st.left;
      let py = y + st.top;
      /* the outside stop is at the card's very edge: brought in whole, unless the plan is moved well past it */
      if (item.stop === 'outside' && cardBox) {
        if (!item.w) { item.el.style.display = ''; item.w = item.el.offsetWidth; item.h = item.el.offsetHeight; }
        const into = (v, a, b) => { const to = clamp(v, a, b); return Math.abs(to - v) <= 60 ? to : v; };
        px = into(px, cardBox.x + item.w / 2 + 11, cardBox.x + cardBox.w - item.w / 2 - 11);
        py = into(py, cardBox.y + item.h / 2 + 11, cardBox.y + cardBox.h - item.h / 2 - 11);
      }
      const inside = cardBox && px > cardBox.x + 10 && px < cardBox.x + cardBox.w - 10 && py > cardBox.y + 10 && py < cardBox.y + cardBox.h - 10;
      let on = inside && !focusStop && dot !== item.stop;
      if (on && moving && item.off != null) { py += item.off; placed.push({ x: px, y: py, w: item.w, h: item.h }); }
      else if (on) {
        const gap = 4;
        const findFree = (asDot) => {
          if (asDot !== !!item.dot) { item.dot = asDot; item.w = 0; item.el.classList.toggle('is-dot', asDot); }
          if (!item.w) { item.el.style.display = ''; item.w = item.el.offsetWidth; item.h = item.el.offsetHeight; }
          const hits = (cy) => placed.some((r) => Math.abs(r.x - px) * 2 < r.w + item.w + gap && Math.abs(r.y - cy) * 2 < r.h + item.h + gap);
          const tries = [0, 0.6, -0.6, 1.1, -1.1, ...(asDot ? [1.7, -1.7, 2.3, -2.3] : dotLabels() ? [1.35, -1.35] : [])].map((k) => k * item.h).map((d) => py + d);
          return tries.find((cy) => !hits(cy) && cy > cardBox.y + item.h / 2 && cy < cardBox.y + cardBox.h - item.h / 2);
        };
        let free = findFree(false);
        if (free === undefined && item.go && dotLabels()) free = findFree(true);
        if (free === undefined) on = false;
        else { item.off = free - py; py = free; placed.push({ x: px, y: py, w: item.w, h: item.h }); }
      }
      if (!on) item.off = null;
      item.el.style.display = on ? '' : 'none';
      if (on) { item.x = px; item.y = py; item.el.style.transform = `translate(${px}px, ${py}px) translate(-50%, -50%)`; }
      if (item === popItem) {
        if (!on) closePop();
        else {
          /* In the card's empty space beside the plan when there is room for it, the right side first (owner 12-19:
             "make the window appear in the dead area on the right"); otherwise just above the room. */
          let side = null;
          if (sideLayout) {
            /* sideways phone: the empty side column between the floor tabs and the start button */
            const hr = $.planHead.getBoundingClientRect();
            const fr = ([$.footNote, $.footMain].map((el) => el && el.getBoundingClientRect()).find((r) => r && r.height > 0)) || { top: innerHeight, height: 1 };
            const hbr = $.houseBtn.classList.contains('is-col') ? $.houseBtn.getBoundingClientRect() : null;
            const top = (hbr && hbr.height ? hbr.bottom : hr.bottom) + 8;
            const bottom = (fr.height ? fr.top : innerHeight) - 8;
            if (bottom - top > 80) side = { x: hr.left + hr.width / 2, w: hr.width - 16, top, bottom };
          }
          if (!side && cardBox && pv) {
            const at = placeOf(pv);
            const mid = fitMid(pv)[0] + (pv.panX || 0) + st.left;
            const left = mid - at.ew / 2;
            const right = mid + at.ew / 2;
            const gR = cardBox.x + cardBox.w - right;
            const gL = left - cardBox.x;
            if (gR >= 132) side = { x: right + gR / 2, w: gR - 16 };
            else if (gL >= 132) side = { x: cardBox.x + gL / 2, w: gL - 16 };
          }
          pop.style.maxWidth = side ? `${Math.min(220, side.w)}px` : '';
          pop.style.minWidth = side ? `${Math.min(170, side.w)}px` : '';
          pop.classList.toggle('is-side', !!side);
          const pw = pop.offsetWidth || 160;
          const ph = pop.offsetHeight || 90;
          if (side) {
            const pad = (pv && pv.pad) || { t: 0, b: 0 };
            const y = side.top != null ? (side.top + side.bottom) / 2 : clamp(py, cardBox.y + (pad.t || 0) + ph / 2 + 6, cardBox.y + cardBox.h - (pad.b || 0) - ph / 2 - 6);
            pop.style.transform = `translate(${side.x}px, ${y}px) translate(-50%, -50%)`;
          } else {
            const x = clamp(px, (cardBox ? cardBox.x : 0) + pw / 2 + 6, (cardBox ? cardBox.x + cardBox.w : innerWidth) - pw / 2 - 6);
            pop.style.transform = `translate(${x}px, ${py - 22}px) translate(-50%, -100%)`;
          }
        }
      }
    });
  };
  /* The guide starts by himself in every room the visitor goes into (2026-12-30, owner: "make it start as soon as I enter
     the room"; before, only during the guided tour). The side path has no words of its own. */
  const startHere = () => {
    const g = G();
    const w = W();
    if (!g || g.running || !w || !w.room) return;
    const index = g.partOfStop(w.room);
    if (index >= 0 && g.PARTS[index].stop === w.room) g.start(index, { keepView: true });
  };
  /* A room picked on the plan: straight in, and the guide starts there; during a guided run on its own plan, the guide takes the tour there as before. */
  const goToRoom = (stop) => act(async () => {
    const g = G();
    const h = H();
    if (!g || !h) return;
    closeAll();
    const guided = planCtx.reason === 'guide' && g.running;
    planCtx.back = null;
    if (guided) {
      const index = g.partOfStop(stop);
      if (index < 0) return;
      g.start(index);
      await wait(50);
      return;
    }
    if (g.running) g.stop();
    await untilFree();
    await drawIn(stop);
    await h.enterTour(stop);
    focusStop = null;
    startHere();
    paintMid();
  });

  /* Tabs. The floor just tapped, while its film plays: the white pill goes to it at once. */
  let switchTo = null;
  const paintTabs = () => {
    const h = H();
    const level = switchTo != null ? switchTo : h && h.planLevel != null ? h.planLevel : (planCtx && planCtx.level != null ? planCtx.level : (pv ? pv.level : 0));
    if (!$.tabs.children.length) {
      [0, 1, 2].forEach((lv) => {
        const b = Object.assign(document.createElement('button'), { type: 'button' });
        b.setAttribute('role', 'tab');
        b.dataset.level = lv;
        b.addEventListener('click', () => pickTab(lv));
        $.tabs.append(b);
      });
    }
    [...$.tabs.children].forEach((b) => {
      const lv = Number(b.dataset.level);
      b.textContent = floorShort(lv);
      b.setAttribute('aria-selected', String(lv === level));
      b.tabIndex = lv === level ? 0 : -1;
    });
    $.tabs.style.setProperty('--at', level);
    $.planLabel.textContent = t('planOf', level);
  };
  $.tabs.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const h = H();
    const by = (event.key === 'ArrowLeft') === ar() ? 1 : -1;
    const level = clamp((h.planLevel || 0) + by, 0, 2);
    pickTab(level).then(() => { const b = $.tabs.querySelector(`[data-level="${level}"]`); if (b) b.focus(); });
    event.preventDefault();
  });
  const touchedPlan = () => {
    if (planCtx.touched) return;
    planCtx.touched = true;
    const g = G();
    if (planCtx.reason === 'guide' && g && g.running && !g.paused) g.pause();
    renderFoot();
  };
  const pickTab = async (level) => {
    const h = H();
    if (!h || h.busy || switching || h.mode !== 'floor' || h.planLevel === level) return;
    touchedPlan();
    if (!floorOpen(level)) { showDemoEnd(); return; }
    switching = true;
    focusStop = null;
    /* the pill slides only for a tap; a floor opened any other way has it in place already */
    switchTo = level;
    $.tabs.classList.add('is-sliding');
    paintTabs();
    await tweenView({ zoom: homeZoom(), panX: 0, panY: 0 }, 250);
    await h.switchFloor(level);
    switching = false;
    switchTo = null;
    $.tabs.classList.remove('is-sliding');
    if (pv && pv.level !== h.planLevel) {
      pv.level = h.planLevel;
      const pad = root.classList.contains('wx-cardpad') && !sideLayout ? cardPadFor(h.planLevel, pv.rot) : null;
      await tweenView({ bounds: boundsOf(h.planLevel), zoom: homeZoom(), panX: 0, panY: 0, pad }, reduce ? 0 : 420);
      if (pad) lastPad = pad;
    }
    paintTabs();
    renderFoot();
  };
  let zoomFromStop = null;
  window.addEventListener('site-plan', (event) => {
    const level = event.detail;
    if (!['plan', 'rise', 'room'].includes(screen)) return;
    root.classList.remove('wx-leaving'); /* a floor opened again before the house was reached (the guide going to another floor) */
    if (!pv) { pv = makeView(level); applyPlan(); }
    else if (pv.level !== level) {
      if (switching) { pv.level = level; }
      else { const keep = pv.mix; pv = makeView(level); pv.mix = keep == null ? 1 : keep; applyPlan(); }
    }
    if (zoomFromStop && pv) {
      const s = stopUV(zoomFromStop);
      if (s && s.level === level) { const target = centredOn(pv, s.uv, 2.5); Object.assign(pv, { zoom: target.zoom, panX: target.panX, panY: target.panY }); applyPlan(); }
      zoomFromStop = null;
    }
    if (!userPlan && !switching) planCtx = { reason: 'guide', level, touched: false, back: null };
    paintTabs();
    renderFoot();
  });

  /* Gestures on the card, the same at every zoom (2026-12-30, owner: "one finger to move, two fingers to turn", the other way
     round from before). One finger moves the plan. Two fingers turn it: across turns, up and down tilts, a twist turns it
     with them; drawn together or apart they zoom instead. The mouse keeps its own: a drag turns, the right button moves. A
     tap picks a room. The old plan pictures cannot turn: there any drag moves. The first gesture stops the tour. A gesture
     may begin on a room's name as well: the names cover much of the plan on a phone. */
  const pointers = new Map();
  let gesture = null;
  let dragged = false; // the press now on, or just ended, was a drag: a room's name under it is not pressed
  const stagePoint = (event) => { const st = stageRect(); return [event.clientX - st.left, event.clientY - st.top]; };
  const gapOf = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const midOf = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const slantOf = (a, b) => (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
  const twoFrom = (ids, a, b) => ({ ids, a, b, d: Math.max(10, gapOf(a, b)), mid: midOf(a, b), slant: slantOf(a, b), zoom: pv.zoom, pan: [pv.panX, pv.panY], kind: null });
  const twoBegin = () => {
    const ids = [...pointers.keys()].slice(0, 2);
    return twoFrom(ids, ...ids.map((id) => pointers.get(id)));
  };
  /* Which of the two it is, a turn or a pinch, is settled by the fingers' first few pixels and then kept, so that the plan
     never turns and zooms at once: going the same way or round each other they turn it, anything else is a pinch. */
  const twoKind = (p, a, b) => {
    const la = gapOf(a, p.a);
    const lb = gapOf(b, p.b);
    if (Math.max(la, lb) < 6) return null;
    if (Math.min(la, lb) < 4 && Math.max(la, lb) < 24) return null; // one finger is still: is the other only first?
    return Math.max(gapOf(midOf(a, b), p.mid), twistArc(p, a, b)) >= Math.abs(gapOf(a, b) - p.d) ? 'turn' : 'pinch';
  };
  const twistOf = (from, to) => ((to - from + 540) % 360) - 180;
  const twistArc = (p, a, b) => (Math.abs(twistOf(p.slant, slantOf(a, b))) * Math.PI * p.d) / 180;
  const dragOn = () => {
    gesture.moved = true;
    dragged = true;
    $.hit.classList.add('is-dragging');
    pointers.forEach((at, id) => { try { $.hit.setPointerCapture(id); } catch (error) { /* already up */ } });
  };
  /* Once a frame, when both fingers' places are known: they are told one at a time. */
  const twoMove = () => {
    if (!gesture || !gesture.pinch || !pv) return;
    cancelAnimationFrame(gesture.frame);
    gesture.frame = 0;
    let p = gesture.pinch;
    const [a, b] = p.ids.map((id) => pointers.get(id));
    if (!a || !b) return;
    if (!p.kind) p.kind = twoKind(p, a, b);
    if (!p.kind) return;
    if (!gesture.moved) dragOn();
    const d = gapOf(a, b);
    const mid = midOf(a, b);
    if (p.kind === 'turn') {
      const change = Math.abs(d - p.d);
      if (change > 60 && change > 2 * Math.max(gapOf(mid, p.mid), twistArc(p, a, b))) {
        /* it became a pinch after all: from here */
        p = gesture.pinch = Object.assign(twoFrom(p.ids, a, b), { kind: 'pinch' });
      } else {
        const was = p.at || { mid: p.mid, slant: p.slant };
        p.at = { mid, slant: slantOf(a, b) };
        touchedPlan();
        if (H() && H().livePlan) { turnBy(mid[0] - was.mid[0], mid[1] - was.mid[1], twistOf(was.slant, p.at.slant)); return; }
        pv.panX = p.pan[0] + (mid[0] - p.mid[0]);
        pv.panY = p.pan[1] + (mid[1] - p.mid[1]);
        clampPan(pv);
        applyPlan();
        return;
      }
    }
    if (p.kind === 'pinch' && p.zoom > 1.01) p.kind = 'both'; // zoomed in, a pinch never pulls the way out
    if (p.kind === 'pinch') {
      if (d < p.d * 1.02) {
        if (d < p.d || pull > 0) { gesture.pulling = true; pullSet((p.d - d) * 0.9); }
        return;
      }
      if (gesture.pulling) { gesture.pulling = false; pullSet(0); }
      p.kind = 'both';
    }
    pv.zoom = p.zoom;
    pv.panX = p.pan[0] + (mid[0] - p.mid[0]);
    pv.panY = p.pan[1] + (mid[1] - p.mid[1]);
    zoomAt(pv, d / p.d, mid[0], mid[1]);
    touchedPlan();
    applyPlan();
  };
  /* The place of the plan in the middle of the card: zoomed in, the plan turns about it, so what is looked at stays. */
  const middleUV = () => {
    const h = H();
    const [mx, my] = fitMid(pv);
    let uv = [0.5, 0.5];
    for (let i = 0; i < 5; i += 1) {
      const o = h.livePlanPoint(pv, uv);
      const u = h.livePlanPoint(pv, [uv[0] + 0.01, uv[1]]);
      const v = h.livePlanPoint(pv, [uv[0], uv[1] + 0.01]);
      const m = [(u[0] - o[0]) * 100, (v[0] - o[0]) * 100, (u[1] - o[1]) * 100, (v[1] - o[1]) * 100];
      const det = m[0] * m[3] - m[1] * m[2];
      if (!(Math.abs(det) > 1e-6)) break;
      const x = mx - o[0];
      const y = my - o[1];
      uv = [clamp(uv[0] + (m[3] * x - m[1] * y) / det, 0, 1), clamp(uv[1] + (m[0] * y - m[2] * x) / det, 0, 1)];
    }
    return uv;
  };
  const turnBy = (dx, dy, twist = 0) => {
    const h = H();
    if (pv.zoom <= 1.01) { h.turnPlan(dx, dy, twist); return; }
    if (!gesture.about) gesture.about = middleUV();
    const was = h.livePlanPoint(pv, gesture.about);
    h.turnPlan(dx, dy, twist);
    const now = h.livePlanPoint(pv, gesture.about);
    pv.panX += was[0] - now[0];
    pv.panY += was[1] - now[1];
    clampPan(pv);
    applyPlan();
  };
  /* Zoomed back out to its normal size, the plan comes back to the middle. */
  const settlePlan = () => { if (pv && pv.zoom <= 1.01 && Math.hypot(pv.panX, pv.panY) > 0.5) tweenView({ zoom: 1, panX: 0, panY: 0 }, 220, easeOut); };
  const pointerDown = (event) => {
    if (!pv || screen !== 'plan') return;
    if (gesture && gesture.pulling) pullRelease(false);
    if (gesture) cancelAnimationFrame(gesture.frame);
    /* from a room's name the pointer is taken over only once it drags, or the name would never be pressed */
    if (event.currentTarget === $.hit) $.hit.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, stagePoint(event));
    tweenId += 1;
    dragged = false;
    gesture = { moved: false, start: stagePoint(event), pan: [pv.panX, pv.panY], pinch: null, moves: event.pointerType !== 'mouse' || event.button === 2, right: event.pointerType === 'mouse' && event.button === 2 };
    if (pointers.size >= 2) gesture.pinch = twoBegin();
  };
  const pointerMove = (event) => {
    if (!gesture || !pointers.has(event.pointerId) || !pv) return;
    if (event.pointerType === 'mouse' && !event.buttons) { endPointer(event); return; } // let go where it was not heard
    pointers.set(event.pointerId, stagePoint(event));
    if (gesture.pinch) {
      if (!gesture.frame) gesture.frame = requestAnimationFrame(twoMove);
      return;
    }
    const p = stagePoint(event);
    const dx = p[0] - gesture.start[0];
    const dy = p[1] - gesture.start[1];
    /* the finger left on the glass after two must set off anew: fingers never lift together */
    if (!gesture.going && Math.hypot(dx, dy) < (gesture.left ? 14 : 6)) return;
    if (!gesture.going) {
      gesture.going = true;
      if (gesture.left) { tweenId += 1; gesture.start = p; gesture.pan = [pv.panX, pv.panY]; }
      dragOn();
    }
    const h = H();
    if (h && h.livePlan && !gesture.moves) {
      const from = gesture.at || gesture.start;
      gesture.at = p;
      touchedPlan();
      turnBy(p[0] - from[0], p[1] - from[1]);
      return;
    }
    pv.panX = gesture.pan[0] + (p[0] - gesture.start[0]);
    pv.panY = gesture.pan[1] + (p[1] - gesture.start[1]);
    clampPan(pv);
    if (gesture.moves || pv.zoom > 1.01 || Math.hypot(dx, dy) > 12) touchedPlan();
    applyPlan();
  };
  const endPointer = (event) => {
    if (!pointers.has(event.pointerId)) return;
    if (gesture && gesture.frame) twoMove();
    pointers.delete(event.pointerId);
    if (!gesture) return;
    if (gesture.pulling) { gesture.pulling = false; pullRelease(); }
    const zoomedOut = gesture.pinch && gesture.pinch.zoom > 1.01;
    if (pointers.size && pv) {
      gesture = { moved: true, start: [...pointers.values()][0], pan: [pv.panX, pv.panY], pinch: null, left: true, moves: true };
      if (pointers.size >= 2) gesture.pinch = twoBegin();
    } else { gesture = null; $.hit.classList.remove('is-dragging'); }
    if (zoomedOut && pointers.size < 2) settlePlan();
  };
  [$.hit, $.labels].forEach((el) => {
    el.addEventListener('pointerdown', pointerDown);
    el.addEventListener('pointermove', pointerMove);
    el.addEventListener('contextmenu', (event) => event.preventDefault());
  });
  $.labels.addEventListener('pointerup', endPointer);
  $.labels.addEventListener('pointercancel', endPointer);
  $.labels.addEventListener('click', (event) => { if (dragged && event.detail) { event.preventDefault(); event.stopPropagation(); } }, true);
  /* Pointing at a room lights it with the old plan's gold mist, and a click on a room with a stop goes in
     (2026-12-17, owner: "keep the floor plan fog over rooms when i hover"; the old plan's free moving). */
  let hoverStop = null;
  $.hit.addEventListener('pointermove', (event) => {
    if (screen !== 'plan' || gesture || event.pointerType !== 'mouse' || !H() || !H().hoverPlanAt) return;
    hoverStop = H().hoverPlanAt(event.clientX, event.clientY);
    $.hit.style.cursor = hoverStop ? 'pointer' : '';
    labelItems.forEach((i) => i.el.classList.toggle('is-hot', !!hoverStop && i.stop === hoverStop));
  });
  $.hit.addEventListener('pointerleave', () => { labelItems.forEach((i) => i.el.classList.remove('is-hot')); hoverStop = null; $.hit.style.cursor = ''; if (H() && H().hoverPlanAt) H().hoverPlanAt(null); });
  $.hit.addEventListener('pointerup', (event) => {
    if (screen !== 'plan' || !gesture || gesture.moved || gesture.right || pointers.size > 1 || !H() || !H().hoverPlanAt) return;
    const stop = H().hoverPlanAt(event.clientX, event.clientY); /* lights the pressed room; on touch it stays lit (litRoom) */
    /* A room pressed anywhere opens its window (owner 12-18: "when I press the room, anywhere in the room, open a window
       similar to the one before the UI revamp"); a second press on it, a double click, or the window's button goes in. */
    if (!stop) { closePop(true); return; }
    unlockAll();
    const item = labelItems.find((i) => i.stop === stop);
    if (!item || (popItem && popItem.stop === stop)) { closePop(); goToRoom(stop); return; }
    openPop(item);
  });
  $.hit.addEventListener('dblclick', (event) => {
    if (screen !== 'plan' || !H() || !H().hoverPlanAt) return;
    const stop = H().hoverPlanAt(event.clientX, event.clientY);
    if (stop && !(acting)) { closePop(); goToRoom(stop); }
  });
  $.hit.addEventListener('pointerup', endPointer);
  $.hit.addEventListener('pointercancel', endPointer);
  /* The card's own wheel zoom is off: wheel and pinch step in and out like everywhere else (owner 12-17); the + and -
     buttons and two fingers on a touch screen still zoom. */
  $.hit.addEventListener('wheel', (event) => {
    /* a trackpad pinch (ctrl + wheel) zooms the plan, strongly: its steps are small (owner 12-17: "pinch doesnt work ... the floor plan") */
    if (!pv || screen !== 'plan' || !event.ctrlKey) return;
    event.preventDefault();
    tweenId += 1;
    const [x, y] = stagePoint(event);
    zoomAt(pv, Math.exp(-event.deltaY * (event.deltaMode === 1 ? 0.3 : 0.025)), x, y);
    if (pv.zoom <= 1.01) { pv.panX = 0; pv.panY = 0; }
    touchedPlan();
    applyPlan();
  }, { passive: false });
  const zoomBy = (factor) => {
    if (!pv) return;
    touchedPlan();
    const probe = { ...pv, box: { ...pv.box }, bounds: { ...pv.bounds } };
    zoomAt(probe, factor, ...fitMid(pv).slice(0, 2));
    if (probe.zoom <= 1.01) { probe.panX = 0; probe.panY = 0; }
    tweenView({ zoom: probe.zoom, panX: probe.panX, panY: probe.panY }, 260, easeOut);
  };
  $.zoomIn.addEventListener('click', () => zoomBy(1.6));
  $.zoomOut.addEventListener('click', () => zoomBy(1 / 1.6));
  /* Back outside, to the house (2026-12-17, owner: "cant go back outside from the floor plan"). */
  $.houseBtn.addEventListener('click', () => {
    const h = H();
    if (!h || h.busy || h.mode !== 'floor' || acting) return;
    unlockAll();
    const g = G();
    if (g && g.running) g.stop();
    planCtx.back = null;
    h.exitFloor();
  });
  /* Out to the house (owner 12-20): the plan screen fades away as the film starts and the film opens out of the card. */
  /* From one floor's plan to another's in the model (app.js glideFloor): the rooms' names wait for the floor to lie still. */
  window.addEventListener('site-floor-glide', (event) => { root.classList.toggle('wx-gliding', event.detail); if (event.detail) closePop(); });
  window.addEventListener('site-floor-leave', () => {
    if (screen !== 'plan') return;
    /* the light ground stays round the film until it fills the screen (setScreen takes it away at the house) */
    root.classList.add('wx-leaving');
    closePop();
  });
  $.whole.addEventListener('click', () => { touchedPlan(); const h = H(); if (h && h.livePlan) h.straightenPlan(320); tweenView({ zoom: 1, panX: 0, panY: 0 }, 320, easeOut); });

  /* What the plan offers below the card. */
  let footAction = null;
  let footAltAction = null;
  const renderFoot = () => {
    const h = H();
    const g = G();
    if (!h) return;
    /* Before the floor is open (its film still flying) the floor being gone to, so the buttons written for the card's
       size are the ones it will have (they were the other floor's tall sheet, and the plan grew once it landed). */
    const level = h.planLevel != null ? h.planLevel : (planCtx && planCtx.level != null ? planCtx.level : (pv ? pv.level : 0));
    const back = planCtx.back;
    let sheetStyle = false;
    let title = '';
    let note = '';
    let main = '';
    let alt = '';
    footAction = null;
    footAltAction = null;
    $.here.hidden = true;
    if (planCtx.reason === 'free' && level === planCtx.level) {
      note = t('freeNote');
      main = t('startFloor', level);
      footAction = () => startFloor(level);
    } else if (planCtx.reason === 'guide' && level === planCtx.level) {
      note = planCtx.touched ? t('planTouched') : (planAutoNow ? t('planAuto') : '');
      if (planAutoNow) seenHint('planAuto');
      main = planCtx.touched ? t('planStart') : t('startFloor', level);
      footAction = () => startFloor(level);
    } else if (back && level === back.level) {
      $.here.hidden = false;
      $.here.textContent = t('youAreIn', roomName(back.stop));
      main = t('backTo', roomName(back.stop));
      footAction = () => returnBack();
    } else {
      /* not while the tour's own bar is there: its buttons are hidden then, and the sheet was an empty white card over
         the plan (visitor test, 2026-12-23) */
      sheetStyle = !(g && g.running);
      title = floorTitle(level);
      const saved = null; /* no "continue from" (owner 12-17: "remove the memory feature") */
      note = saved ? t('lastHere', roomName(saved.stop)) : t('startFrom', level);
      main = saved ? t('continueFrom', roomName(saved.stop)) : t('startFloor', level);
      footAction = saved ? () => continueFloor(level) : () => startFloor(level);
      if (saved) { alt = t('restartFloor'); footAltAction = () => startFloor(level); }
      else if (back) { alt = t('backTo', roomName(back.stop)); footAltAction = () => returnBack(); }
    }
    $.foot.classList.toggle('is-sheet', sheetStyle);
    root.classList.toggle('wx-live-plan', isLive(level));
    $.footTitle.textContent = title;
    $.footNote.textContent = note;
    $.footNote.hidden = !note;
    $.footMain.textContent = main;
    $.footAlt.textContent = alt;
    $.footAlt.hidden = !alt;
    paintTabs();
    if (screen === 'plan') requestAnimationFrame(() => relayout());
  };
  $.footMain.addEventListener('click', () => { unlockAll(); if (footAction) footAction(); });
  $.footAlt.addEventListener('click', () => { unlockAll(); if (footAltAction) footAltAction(); });

  /* From the plan to the door: the camera is drawn in over the plan before the scene opens (board 4, board 8). */
  const drawIn = async (stop) => {
    const h = H();
    if (!pv || screen !== 'plan' || !h || h.mode !== 'floor') return;
    if (h.fliesTo && h.fliesTo(stop)) return; /* the camera flies there from the plan as it is (app.js flyToStop) */
    const s = stopUV(stop);
    if (!s || s.level !== h.planLevel) return;
    focusStop = stop;
    const target = centredOn(pv, s.uv, 2.7);
    await tweenView({ zoom: target.zoom, panX: target.panX, panY: target.panY }, reduce ? 0 : 900, (k) => k * k * (3 - 2 * k));
    await planWait(reduce ? 0 : 120);
  };
  const untilFree = async (ms = 15000) => {
    const t0 = performance.now();
    for (;;) {
      const h = H();
      const w = W();
      if (h && !h.busy && !(w && w.busy) && h.mode !== 'moving') return true;
      if (performance.now() - t0 > ms) return false;
      await wait(60);
    }
  };
  let acting = false;
  const act = async (job) => {
    if (acting) return;
    acting = true;
    try { await job(); } finally { acting = false; }
  };
  const startFloor = (level) => act(async () => {
    const g = G();
    if (!g) return;
    closeAll();
    /* The floor's tour starts with its plan talk, on the plan (owner 12-18: "the bottom middle button should start with
       the floor plan guide, not into the first room"). */
    const index = g.firstOfFloor(level);
    if (index < 0) return;
    const onPlan = g.PARTS[index].plan !== undefined;
    planCtx = onPlan ? { reason: 'guide', level, touched: false, back: null } : { ...planCtx, back: null };
    if (onPlan) renderFoot();
    g.start(index);
    await wait(50);
  });
  const continueFloor = (level) => act(async () => {
    const saved = savedPos[level];
    const h = H();
    const g = G();
    if (!saved || !h || !g) return;
    closeAll();
    await untilFree();
    await drawIn(saved.stop);
    await h.enterTour(saved.stop, saved.view);
    focusStop = null;
    planCtx.back = null;
    g.start(saved.part >= 0 ? saved.part : g.partOfStop(saved.stop), { fromStep: saved.step, keepView: true });
    if (saved.wasPaused) setTimeout(() => G() && G().pause(), 30);
  });
  const returnBack = () => act(async () => {
    const back = planCtx.back;
    const h = H();
    const g = G();
    if (!back || !h || !g) return;
    closeAll();
    await untilFree();
    await drawIn(back.stop);
    await h.enterTour(back.stop, back.view);
    focusStop = null;
    planCtx = { reason: 'guide', level: back.level, touched: false, back: null };
    if (g.running && g.index === back.part) { if (!back.wasPaused) g.resume(); }
    else if (back.part >= 0 && back.wasRunning) {
      g.start(back.part, { fromStep: back.step, keepView: true });
      if (back.wasPaused) setTimeout(() => G() && G().pause(), 30);
    }
    paintMid();
  });

  /* The plan from a room (board 7), or another floor's plan from the floor list (boards 7 and 8). */
  const openPlanFromRoom = (level = null) => act(async () => {
    const h = H();
    const g = G();
    if (!h || screen !== 'room') return;
    closeAll();
    if (!(await untilFree(8000))) return;
    const back = snapshot();
    if (!back) return;
    back.aspect = innerWidth / innerHeight;
    if (g && g.running && !g.paused) g.pause();
    savedPos[back.level] = back;
    store.set('wareef-last', { ...back, ended: false });
    const lv = level == null ? back.level : level;
    planCtx = { reason: 'where', level: lv, touched: false, back };
    userPlan = true;
    focusStop = null;
    renderFoot();
    setScreen('plan');
    pv = makeView(lv, relayout(true));
    const s = lv === back.level ? stopUV(back.stop) : null;
    if (s && !reduce) { const target = centredOn(pv, s.uv, 2.5); Object.assign(pv, { zoom: target.zoom, panX: target.panX, panY: target.panY }); }
    applyPlan();
    renderFoot();
    await h.planFromStop(lv);
    userPlan = false;
    renderFoot();
    if (s && !reduce) await tweenView({ zoom: homeZoom(), panX: 0, panY: 0 }, 1000, easeInOut);
  });
  /* The plan button opens the whole floor plan on every screen; any room is picked there (2026-12-22, owner: "im
     removing the minimap"). */
  $.planBtn.addEventListener('click', () => { openPlanFromRoom(); });
  $.troublePlan.addEventListener('click', () => { $.trouble.hidden = true; openPlanFromRoom(); });
  $.retry.addEventListener('click', () => { remember(); location.reload(); });

  /* ---------- Rooms (boards 5 and 6) ---------- */
  let firstRoomShown = false;
  let dragHinted = false;
  let nextHinted = !!hintsSeen.next;
  const currentLevel = () => { const h = H(); const w = W(); return h && w && w.room ? h.levelOfStop(w.room) : (pv ? pv.level : 0); };
  const shownRoom = () => {
    const w = W();
    const g = G();
    /* On the way to a stop the room still on screen, so its name changes with the picture (visitor test, 2026-12-23). */
    if (g && g.running && !g.onWay && g.part && g.part.stop) return g.part.stop;
    return w && w.room;
  };
  const sizeOf = (key) => {
    if (!key || !H()) return null;
    const { space } = roomFacts(key);
    if (!space || !space.rect || space.noSize) return null;
    const a = Math.abs(space.rect[2] - space.rect[0]);
    const b = Math.abs(space.rect[3] - space.rect[1]);
    return { small: Math.min(a, b), big: Math.max(a, b), area: Math.round(a * b * 2) / 2 };
  };
  const paintRoom = () => {
    const room = shownRoom();
    $.roomName.textContent = room ? roomName(room) : '';
    const level = room && H() ? H().levelOfStop(room) : currentLevel();
    $.floorBtnText.textContent = floorShort(level || 0);
    nameFloorBtn();
    const size = screen === 'room' ? sizeOf(room) : null;
    $.sizeChip.hidden = true; /* one info button only, the "i" (owner 12-18: "there are two infographic buttons, make only one, the icon") */
    if (size) $.sizeChip.textContent = `${t('metres', fmt(size.small), fmt(size.big))}${ar() ? '، ' : ' · '}${t('about', num(size.area))}`;
    $.sizeChip.setAttribute('aria-label', `${t('details')}: ${$.sizeChip.textContent}`);
  };
  /* Outside the guided walkthrough the guide waits: the play button glows for a few moments to offer him, and keeps
     its own colour until the visitor first presses it (owner 12-18). */
  let invitedAt = 0;
  /* A stop he has no words for (the side path). */
  const noVoiceHere = () => { const g = G(); const w = W(); return !!(g && w && w.room) && !g.PARTS.some((p) => p.stop === w.room); };
  const shakePlay = () => {
    $.midRoom.classList.remove('is-no');
    void $.midRoom.offsetWidth;
    $.midRoom.classList.add('is-no');
    buzz();
  };
  $.midRoom.addEventListener('animationend', (event) => { if (event.animationName === 'wx-no') $.midRoom.classList.remove('is-no'); });
  const invitePlay = () => {
    const g = G();
    $.midRoom.classList.toggle('is-first', !store.get('wareef-played'));
    if ((g && g.running) || noVoiceHere()) return;
    $.midRoom.classList.remove('is-invite');
    void $.midRoom.offsetWidth;
    $.midRoom.classList.add('is-invite');
    invitedAt = performance.now();
    setTimeout(() => { if (performance.now() - invitedAt >= 4400) $.midRoom.classList.remove('is-invite'); }, 4500);
  };
  $.midRoom.addEventListener('click', () => { store.set('wareef-played', true); $.midRoom.classList.remove('is-first', 'is-invite'); });
  const enterRoomScreen = () => {
    setScreen('room');
    /* The plan's zoom to this room's door is over: left set by the guided tour, it hid every room name on the next plan
       (visitor test, 2026-12-23). */
    focusStop = null;
    paintRoom();
    setTimeout(invitePlay, 600);
    const w = W();
    /* No "we start at the front door" tooltip outside (owner 12-19: "in the outside remove the tooltip"). */
    if (false && !firstRoomShown && w && w.room === 'outside') {
      firstRoomShown = true;
      setBar(false);
      caption(t('startDoor'), { kind: 'intro', ms: 3200 });
      setTimeout(() => {
        setBar(true);
        if (!dragHinted && screen === 'room') { dragHinted = true; void 0 /* drag hint removed (owner 12-19: it covered a doorway button) */; }
      }, 3300);
    } else {
      firstRoomShown = true;
      setBar(true);
      if (!dragHinted) { dragHinted = true; setTimeout(() => { if (screen === 'room') void 0 /* drag hint removed (owner 12-19: it covered a doorway button) */; }, 900); }
    }
  };
  const onPart = () => { paintMid(); paintRoom(); };
  const onArrived = (index, part) => {
    tourEnded = false;
    paintRoom();
    if (part && part.stop) remember();
  };
  const onPartDone = (index, part) => {
    const g = G();
    if (!part || !part.stop || nextHinted || screen !== 'room') return;
    if (g && index === g.firstOfFloor(0, { skipPlan: true })) {
      nextHinted = true;
      seenHint('next');
      void 0; /* next hint removed (owner 12-19) */
    }
  };
  const toggleRoom = () => {
    if (screen === 'rest') { toggleHouse(); return; }
    const g = G();
    const w = W();
    if (!g) return;
    /* nothing to say here: the button shakes, and nobody is taken away (2026-12-30, owner: "play in the side path takes me to
       the garden; make the button shake that it is not possible") */
    if (noVoiceHere() && (!g.running || g.holding)) { shakePlay(); return; }
    if (!g.running) {
      const index = g.partOfStop(w && w.room);
      if (index >= 0) g.start(index, { keepView: true });
      clearCaption('paused');
      return;
    }
    /* he has finished here: play says it again */
    if (g.holding) { g.start(g.index, { keepView: true }); return; }
    if (g.paused && !g.resuming) { g.resume(); clearCaption('paused'); }
    else { g.pause(); remember(); pausedTip( { kind: 'paused', ms: 4000, target: $.midRoom }); }
    paintMid();
  };
  $.midRoom.addEventListener('click', toggleRoom);
  /* Next and Previous wait for the view to settle (2026-12-30, owner: "Next doesn't work until it settles, so I can't press
     it ten times fast and finish the tour"): while a move, a fade, a floor change or the house's flight is under way a
     press does nothing and is not kept. Replaces "Next during a move ends it" (12-22). Should something never arrive, the
     buttons work again after STEP_STUCK, and Next then ends that move as it used to. */
  const STEP_SETTLE = 400; // ms still before they work again
  const STEP_STUCK = 15000;
  let movingSince = 0;
  let movedAt = -STEP_SETTLE;
  /* paused on the way to a stop: Next carries on, it does not skip */
  const heldOnWay = () => { const g = G(); return !!(g && g.running && g.onWay && g.paused && !g.resuming); };
  const stepLocked = () => {
    const g = G();
    const h = H();
    const w = W();
    const now = performance.now();
    if (heldOnWay()) { movingSince = 0; return false; }
    if (rising || toHouse || switching || (h && h.busy) || (screen === 'room' && w && w.busy) || (g && g.running && g.onWay)) {
      if (!movingSince) movingSince = now;
      movedAt = now;
      return now - movingSince < STEP_STUCK;
    }
    movingSince = 0;
    return now - movedAt < STEP_SETTLE;
  };
  const paintSteps = () => {
    const locked = stepLocked();
    if ($.nextBtn.classList.contains('is-locked') === locked) return;
    [$.nextBtn, $.prevBtn].forEach((b) => { b.classList.toggle('is-locked', locked); b.setAttribute('aria-disabled', String(locked)); });
  };
  setInterval(paintSteps, 100);
  const stepRoom = (by) => {
    if (stepLocked()) return;
    if (heldOnWay()) { G().resume(); clearCaption('paused'); paintMid(); return; }
    movingSince = 0; // a press let through a stuck move: the wait starts again
    stepNow(by);
    movedAt = performance.now();
    paintSteps();
  };
  const stepNow = (by) => {
    if (screen === 'rest') { stepHouse(by); return; }
    const g = G();
    const w = W();
    if (!g) return;
    if (capTarget === $.nextBtn) clearCaption('hint');
    if (g.running) {
      if (by > 0 && g.index >= g.PARTS.length - 1 && !g.onWay) { showEnd(); return; }
      /* the plan opened from in front of the villa: Next flies back there, it does not go on to the main entrance (2026-12-30,
         owner: "after the ground floor plan, the front of the house, not the entrance") */
      if (by > 0 && screen === 'plan' && g.part && g.part.stop === 'outside' && !g.onWay) { g.start(g.index); return; }
      g.step(by);
      return;
    }
    /* on a walk of the visitor's own that never arrives (STEP_STUCK): Next ends it at the stop it leads to */
    if (by > 0 && w && w.busy && w.finishMove && w.finishMove()) return;
    /* the side path is not in the tour: it counts with the garden, and Back from it goes to the garden */
    const at = g.partOfStop(w && w.room);
    if (by < 0 && w && w.room === 'sidepath') { g.start(at); return; }
    const to = clamp((at < 0 ? 0 : at) + by, 0, g.PARTS.length - 1);
    if (by > 0 && at >= g.PARTS.length - 1) { showEnd(); return; }
    g.start(to, { continuing: by === 1 && g.PARTS[to].from === (w && w.room) });
  };
  $.nextBtn.addEventListener('click', () => { stepRoom(1); });
  $.prevBtn.addEventListener('click', () => { stepRoom(-1); });
  window.addEventListener('walk-drag', () => {
    if (screen !== 'room') return;
    const g = G();
    /* he talks on while the visitor looks around (2026-12-30, owner); only the pause button stops him */
    if (g && g.running) g.takeView();
    if (capKind === 'hint' && !capTarget) clearCaption('hint');
    paintMid();
  });

  /* The bottom bar draws small while the visitor looks around a room, and comes back once they are still (2026-12-23, owner:
     "when the user is looking around make the hotbar smaller return it when they are idle"). A finger or button still held
     down is still looking; a mouse that goes to the bar brings it back at once; a press on it never moves it. */
  const LOOK_IDLE = 400; /* 1100 until 2026-12-24, owner: "make the hot bar go back faster" */
  let lookTimer = 0;
  const lookEnd = () => { clearTimeout(lookTimer); root.classList.remove('wx-looking'); };
  const lookWait = () => {
    clearTimeout(lookTimer);
    lookTimer = setTimeout(() => { if (screen === 'room' && (pinch || document.querySelector('.dragging'))) lookWait(); else lookEnd(); }, LOOK_IDLE);
  };
  const isLooking = () => root.classList.contains('wx-looking');
  window.addEventListener('walk-drag', () => {
    if (screen !== 'room') return;
    root.classList.add('wx-looking');
    lookWait();
  });
  ['pointerup', 'pointercancel'].forEach((type) => window.addEventListener(type, () => { if (isLooking()) lookWait(); }, true));
  $.barRoom.addEventListener('pointerdown', () => clearTimeout(lookTimer));
  $.barRoom.addEventListener('pointerenter', (event) => { if (event.pointerType === 'mouse' && !event.buttons) lookEnd(); });
  $.barRoom.addEventListener('focusin', () => { if (usingKeys) lookEnd(); });

  /* The floor list from the floor's name (board 7). */
  let menuOpen = false;
  const openMenu = () => {
    menuOpen = true;
    const level = currentLevel();
    $.menu.innerHTML = '';
    [0, 1, 2].forEach((lv) => {
      const b = Object.assign(document.createElement('button'), { type: 'button', textContent: floorShort(lv) });
      b.setAttribute('role', 'menuitem');
      b.setAttribute('aria-current', String(lv === level));
      b.addEventListener('click', () => { closeMenu(); if (floorOpen(lv)) openPlanFromRoom(lv); else window.dispatchEvent(new CustomEvent('demo-end')); });
      $.menu.append(b);
    });
    $.menu.hidden = false;
    $.floorBtn.setAttribute('aria-expanded', 'true');
    const current = $.menu.querySelector('[aria-current="true"]') || $.menu.firstChild;
    if (current) current.focus({ preventScroll: true });
  };
  const closeMenu = (focusBack = false) => {
    if (!menuOpen) return;
    menuOpen = false;
    $.menu.hidden = true;
    $.floorBtn.setAttribute('aria-expanded', 'false');
    if (focusBack) $.floorBtn.focus({ preventScroll: true });
  };
  $.floorBtn.addEventListener('click', (event) => { event.stopPropagation(); if (menuOpen) closeMenu(); else openMenu(); });
  $.menu.addEventListener('keydown', (event) => {
    const items = [...$.menu.querySelectorAll('button')];
    const i = items.indexOf(document.activeElement);
    if (event.key === 'ArrowDown') { items[(i + 1) % items.length].focus(); event.preventDefault(); }
    if (event.key === 'ArrowUp') { items[(i - 1 + items.length) % items.length].focus(); event.preventDefault(); }
  });
  document.addEventListener('pointerdown', (event) => { if (menuOpen && !$.menu.contains(event.target) && !$.floorBtn.contains(event.target)) closeMenu(); }, true);

  /* ---------- Details of the place (board 10: a side card on a computer, a closable card from the bottom on a phone) ---------- */
  let detailsOpen = false;
  let detailsResume = false;
  let detailsEl = null;
  /* The grey handle on top of a sheet works (owner 12-23: "is this slidable, if not make it so"): the sheet follows the
     finger down, from the handle or from anywhere on it while it is not scrolled; let go far enough or fast enough and it
     closes, else it goes back up. A mouse can pull the handle. Sheets without a handle (large screens) stay put. */
  const slideToClose = (el, close, scrim = null) => {
    let from = null;
    let pulling = false;
    let closing = false;
    let last = null;
    const hasHandle = () => getComputedStyle(el, '::before').display !== 'none';
    const place = (y, ms) => {
      el.style.transition = ms ? `transform ${ms}ms cubic-bezier(0.2, 0.8, 0.2, 1)` : 'none';
      el.style.transform = y ? `translateY(${y}px)` : '';
      if (scrim) { scrim.style.transition = ms ? `opacity ${ms}ms ease` : 'none'; scrim.style.opacity = String(1 - Math.min(1, y / el.offsetHeight)); }
    };
    const begin = (x, y, at) => { from = closing || el.scrollTop > 0 || !hasHandle() ? null : { x, y }; pulling = false; last = { y, at, speed: 0 }; };
    const move = (x, y, at) => {
      if (!from) return false;
      const dy = y - from.y;
      if (!pulling) {
        if (Math.hypot(dy, x - from.x) < 4) return false;
        if (dy < Math.abs(x - from.x)) { from = null; return false; }
        pulling = true;
        el.style.animation = 'none';
        if (scrim) scrim.style.animation = 'none';
      }
      if (at > last.at) last = { y, at, speed: (y - last.y) / (at - last.at) };
      place(Math.max(0, dy), 0);
      return true;
    };
    const end = (y, cancelled, at = 0) => {
      if (!from || !pulling) { from = null; return; }
      const dy = y - from.y;
      from = null;
      pulling = false;
      const fast = at - last.at < 80 && last.speed > 0.5 && dy > 24;
      if (cancelled || !(fast || dy > Math.min(130, el.offsetHeight * 0.3))) { place(0, 240); return; }
      closing = true;
      place(el.offsetHeight + 40, 220);
      setTimeout(() => { if (el.isConnected) close(); }, 200);
    };
    el.addEventListener('touchstart', (e) => { if (e.touches.length === 1) begin(e.touches[0].clientX, e.touches[0].clientY, e.timeStamp); else end(0, true); }, { passive: true });
    el.addEventListener('touchmove', (e) => { if ((move(e.touches[0].clientX, e.touches[0].clientY, e.timeStamp) || (!from && el.scrollHeight <= el.clientHeight)) && e.cancelable) e.preventDefault(); }, { passive: false });
    el.addEventListener('touchend', (e) => end(e.changedTouches[0].clientY, false, e.timeStamp));
    el.addEventListener('touchcancel', () => end(0, true));
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0 || e.clientY - el.getBoundingClientRect().top > 32) return;
      begin(e.clientX, e.clientY, e.timeStamp);
      if (!from) return;
      e.preventDefault();
      const drag = (m) => move(m.clientX, m.clientY, m.timeStamp);
      const up = (m) => { removeEventListener('pointermove', drag); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); end(m.clientY, m.type === 'pointercancel', m.timeStamp); };
      addEventListener('pointermove', drag);
      addEventListener('pointerup', up);
      addEventListener('pointercancel', up);
    });
  };
  const roomFacts = (key) => {
    const h = H();
    const level = h.levelOfStop(key);
    const f = h.plans.floors.find((item) => item.level === level);
    const planRoom = f && f.rooms.find((r) => r.stop === key);
    const site = window.SITE || (typeof SITE !== 'undefined' ? SITE : null);
    const floor = site && site.floors && site.floors[level];
    const spaces = floor ? [...(floor.rooms || []), ...(floor.spaces || [])] : [];
    const space = planRoom ? spaces.find((s) => s.name === planRoom.name) : null;
    return { level, space };
  };
  const fmt = (v) => num((Math.round(v * 10) / 10).toString());
  const desk = () => !touch && matchMedia('(hover: hover) and (pointer: fine)').matches && innerWidth >= 1000 && innerHeight >= 520;
  const fillDetails = () => {
    if (!detailsEl) return;
    const w = W();
    const key = w && w.room;
    const { level, space } = roomFacts(key);
    const tr = (text) => (ar() && window.siteLanguage ? window.siteLanguage.tr(text) : text);
    let dims = '';
    if (space && space.rect && !space.noSize) {
      const a = Math.abs(space.rect[2] - space.rect[0]);
      const b = Math.abs(space.rect[3] - space.rect[1]);
      const big = Math.max(a, b);
      const small = Math.min(a, b);
      dims = `<div class="wx-dims"><div><span>${t('dims')}</span><b>${t('metres', fmt(small), fmt(big))}</b></div><div><span>${t('area')}</span><b>${t('about', num(Math.round(a * b * 2) / 2))}</b></div></div><div class="wx-rule"></div>`;
    }
    /* A computer (2026-12-17, owner: "the infographic on the desktop ... suits a phone"): a panel docked at the side, the
       room's facts as tiles (size, area, floor, walls), its note, and the actions side by side. */
    if (desk()) {
      let tiles = '';
      if (space && space.rect && !space.noSize) {
        const a = Math.abs(space.rect[2] - space.rect[0]);
        const b = Math.abs(space.rect[3] - space.rect[1]);
        tiles += `<div class="wx-tile"><span>${t('dims')}</span><b>${t('metres', fmt(Math.min(a, b)), fmt(Math.max(a, b)))}</b></div><div class="wx-tile"><span>${t('area')}</span><b>${t('about', num(Math.round(a * b * 2) / 2))}</b></div>`;
      }
      if (space && typeof space.floor === 'string') tiles += `<div class="wx-tile"><span>${t('floorMat')}</span><b>${tr(space.floor)}</b></div>`;
      if (space && typeof space.walls === 'string') tiles += `<div class="wx-tile"><span>${t('wallMat')}</span><b>${tr(space.walls)}</b></div>`;
      const about = space && space.note ? num(tr(space.note)) : '';
      detailsEl.classList.add('is-desk');
      detailsEl.innerHTML = `
        <div class="wx-details-head"><span class="wx-details-floor">${floorTitle(level || 0)}</span><button class="wx-close" type="button" data-x="close" aria-label="${t('close')}">${ICON.close}</button></div>
        <h2 id="wx-details-title">${roomName(key)}</h2>
        ${tiles ? `<div class="wx-tiles">${tiles}</div>` : ''}
        ${about ? `<h3>${t('aboutRoom')}</h3><p class="wx-details-text">${about}</p>` : ''}
        <div class="wx-details-acts"><button class="wx-main" type="button" data-x="locate">${t('locate', roomName(key))}</button><button class="wx-second" type="button" data-x="visit">${t('visitBtn')}</button></div>
        <div class="wx-details-lang"><span class="wx-details-brand">${t('brand')} A28</span><button class="wx-text" type="button" data-x="lang" lang="${ar() ? 'en' : 'ar'}">${t('lang')}</button></div>`;
      detailsEl.querySelector('[data-x="visit"]').addEventListener('click', () => { closeDetails(false); showVisit(); });
      detailsEl.querySelector('[data-x="close"]').addEventListener('click', () => closeDetails(true));
      detailsEl.querySelector('[data-x="locate"]').addEventListener('click', () => { closeDetails(false); openPlanFromRoom(); });
      detailsEl.querySelector('[data-x="lang"]').addEventListener('click', () => { switchLanguage(); const btn = detailsEl && detailsEl.querySelector('[data-x="lang"]'); if (btn) btn.focus(); });
      return;
    }
    detailsEl.classList.remove('is-desk');
    const finishes = space ? [space.floor, space.walls].filter((v) => typeof v === 'string').map(tr) : [];
    const note = space && space.note ? tr(space.note) : '';
    const text = num([finishes.join(ar() ? '، ' : ', '), note].filter(Boolean).join('. '));
    detailsEl.innerHTML = `
      <div class="wx-details-head"><span class="wx-details-brand">${t('brand')} A28</span><button class="wx-close" type="button" data-x="close" aria-label="${t('close')}">${ICON.close}</button></div>
      <h2 id="wx-details-title">${roomName(key)}</h2>
      <p class="wx-details-floor">${floorTitle(level || 0)}</p>
      <div class="wx-rule"></div>
      ${dims}
      ${text ? `<h3>${t('finishes')}</h3><p class="wx-details-text">${text}</p>` : ''}
      <button class="wx-main" type="button" data-x="locate">${t('locate', roomName(key))}</button>
      <div class="wx-details-lang"><button class="wx-text" type="button" data-x="visit">${t('visitBtn')}</button><button class="wx-text" type="button" data-x="lang" lang="${ar() ? 'en' : 'ar'}">${t('lang')}</button></div>`;
    detailsEl.querySelector('[data-x="visit"]').addEventListener('click', () => { closeDetails(false); showVisit(); });
    detailsEl.querySelector('[data-x="close"]').addEventListener('click', () => closeDetails(true));
    detailsEl.querySelector('[data-x="locate"]').addEventListener('click', () => { closeDetails(false); openPlanFromRoom(); });
    detailsEl.querySelector('[data-x="lang"]').addEventListener('click', () => { switchLanguage(); const b = detailsEl && detailsEl.querySelector('[data-x="lang"]'); if (b) b.focus(); });
  };
  const openDetails = () => {
    if (screen !== 'room' || detailsOpen) return;
    closeMenu();
    const g = G();
    detailsResume = !!(g && g.running && !g.paused);
    if (detailsResume) g.pause();
    detailsOpen = true;
    root.classList.add('wx-details-open');
    detailsEl = Object.assign(document.createElement('section'), { className: 'wx-details' });
    detailsEl.setAttribute('role', 'dialog');
    detailsEl.setAttribute('aria-labelledby', 'wx-details-title');
    $.layer.append(detailsEl);
    slideToClose(detailsEl, () => closeDetails(true));
    fillDetails();
    detailsEl.querySelector('[data-x="close"]').focus({ preventScroll: true });
    paintMid();
  };
  const closeDetails = (focusBack = true) => {
    if (!detailsOpen) return;
    detailsOpen = false;
    root.classList.remove('wx-details-open');
    if (detailsEl) detailsEl.remove();
    detailsEl = null;
    const g = G();
    if (detailsResume && g && g.running && g.paused && screen === 'room') g.resume();
    detailsResume = false;
    if (focusBack) $.infoBtn.focus({ preventScroll: true });
    paintMid();
  };
  $.infoBtn.addEventListener('click', () => (detailsOpen ? closeDetails(true) : openDetails()));
  $.sizeChip.addEventListener('click', () => (detailsOpen ? closeDetails(true) : openDetails()));

  /* ---------- Sheets: the end, the visit request, the welcome back (board 9) ---------- */
  let sheet = null;
  /* While a sheet is open everything behind it is out of the keyboard's and screen readers' reach, except the "could not
     load" box, which shows over the sheet. */
  const holdBehind = (on) => {
    [...document.body.children, ...root.children].forEach((node) => {
      if (![root, $.layer, $.trouble].includes(node)) node.inert = on;
    });
  };
  const openSheet = (build, { scrim = true } = {}) => {
    const opener = sheet ? sheet.opener : document.activeElement;
    closeSheet();
    const wrap = document.createElement('div');
    if (scrim) { const s = Object.assign(document.createElement('div'), { className: 'wx-scrim' }); wrap.append(s); }
    const el = Object.assign(document.createElement('section'), { className: 'wx-sheet' });
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    wrap.append(el);
    $.layer.append(wrap);
    const mine = { wrap, el, opener, paint: () => build(el) };
    sheet = mine;
    holdBehind(true);
    build(el);
    slideToClose(el, () => { if (sheet === mine) (mine.leave || closeSheet)(); }, wrap.querySelector('.wx-scrim'));
    /* Keyboard users land on the first control; others on the sheet itself (no ring, no phone keyboard popping up). */
    const first = usingKeys ? el.querySelector('input, .wx-main') : null;
    if (!first) { el.tabIndex = -1; el.style.outline = 'none'; }
    setTimeout(() => (first || el).focus({ preventScroll: true }), 60);
    return sheet;
  };
  const closeSheet = () => { if (!sheet) return; sheet.wrap.remove(); sheet = null; holdBehind(false); };
  /* The demo (2026-12-30, owner: a press on the first floor or the roof says the demo has ended, better worded): which
     floors open is SiteDemo in content.js. */
  const floorOpen = (level) => !window.SiteDemo || SiteDemo.open(level);
  const allOpen = () => [0, 1, 2].every(floorOpen);
  const showDemoEnd = () => {
    const atHouse = screen === 'rest' || screen === 'facade';
    openSheet((el) => {
      el.setAttribute('aria-labelledby', 'wx-demo-title');
      el.innerHTML = `<h2 id="wx-demo-title">${t('demoTitle')}</h2><p>${t('demoText')}</p>
        <button class="wx-main" type="button" data-x="visit">${t('visitBtn')}</button>
        <button class="wx-text" type="button" data-x="on">${t(atHouse ? 'demoGround' : 'demoBack')}</button>`;
      el.querySelector('[data-x="visit"]').addEventListener('click', () => showVisit());
      el.querySelector('[data-x="on"]').addEventListener('click', () => { closeSheet(); if (screen === 'rest') goFloor(0); else if (screen === 'facade') goGround(0); });
    });
  };
  window.addEventListener('demo-end', showDemoEnd);
  const showEnd = () => {
    const g = G();
    if (g && g.running) g.pause();
    tourEnded = true;
    store.set('wareef-last', { ...(snapshot() || {}), ended: true, at: Date.now() });
    openSheet((el) => {
      el.setAttribute('aria-labelledby', 'wx-end-title');
      el.innerHTML = `<h2 id="wx-end-title">${t(allOpen() ? 'endTitle' : 'demoTitle')}</h2><p>${t(allOpen() ? 'endFacts' : 'demoText')}</p>
        <button class="wx-main" type="button" data-x="visit">${t('visitBtn')}</button>
        <button class="wx-text" type="button" data-x="plan">${t('backToPlan')}</button>`;
      el.querySelector('[data-x="visit"]').addEventListener('click', () => showVisit({ fromEnd: true }));
      el.querySelector('[data-x="plan"]').addEventListener('click', () => { closeSheet(); openPlanFromRoom(); });
    });
  };
  /* Visit requests (owner 12-22: "make the book visit functional"): name, mobile number and when to visit, all needed, one
     request every ten seconds, sent on to the owner's inbox by Web3Forms (the site has no server of its own; FormSubmit was
     tried first and did not answer). VISIT_KEY is made to be public; the owner's address is not in the page. */
  const VISIT_KEY = '9ef09ade-b918-4102-b6b1-bb92e147551d';
  const VISIT_EVERY_MS = 10000;
  const VISIT_WHEN = [['day', 'whenDay', 'Within a day'], ['week', 'whenWeek', 'Within a week'], ['two-weeks', 'whenTwoWeeks', 'Within two weeks'], ['month', 'whenMonth', 'Within a month']];
  const MAKE_TYPE = [['villa', 'typeVilla', 'Villa'], ['flat', 'typeFlat', 'Apartment'], ['duplex', 'typeDuplex', 'Duplex'], ['other', 'typeOther', 'Something else']];
  let visitAt = 0;
  let visitDraft = null; /* what was typed, kept while the page is open, so a form slid away by accident loses nothing */
  const visitWait = () => clamp(VISIT_EVERY_MS - (Date.now() - (visitAt || Number(store.get('wareef-visit-at')) || 0)), 0, VISIT_EVERY_MS);
  const plainDigits = (text) => text.replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x6f0);
  const sendVisit = async (state, kind) => {
    if (state.honey) return true; // a robot filled the hidden box: nothing is sent
    const site = window.SITE || (typeof SITE !== 'undefined' ? SITE : null);
    const pick = (list, key) => list.find((item) => item[0] === key)[2];
    const about = kind === 'make'
      ? { subject: `Tour request: ${state.name}, ${pick(MAKE_TYPE, state.type).toLowerCase()}`, 'Wants a tour made for': pick(MAKE_TYPE, state.type), City: state.city || 'Not given', 'Asked from': site && site.name ? site.name : 'Alpha A28' }
      : { subject: `Visit request: ${state.name}, ${pick(VISIT_WHEN, state.when).toLowerCase()}`, 'Wants to visit': pick(VISIT_WHEN, state.when), Home: site && site.name ? site.name : 'Alpha A28' };
    const response = await fetch('https://api.web3forms.com/submit', {
      method: 'POST',
      signal: window.AbortSignal && AbortSignal.timeout ? AbortSignal.timeout(30000) : undefined,
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ access_key: VISIT_KEY, from_name: 'Alpha website', Name: state.name, Phone: state.phone, WhatsApp: state.whatsapp || 'Not given', ...about, Language: ar() ? 'Arabic' : 'English' }),
    });
    const answer = await response.json().catch(() => null);
    return response.ok && !!answer && String(answer.success) === 'true';
  };
  const hasContact = () => !!(CONTACT.whatsapp || CONTACT.phone);
  const callLink = () => (CONTACT.phone ? `<a class="wx-main" style="text-decoration:none;background:#dce6e9;color:#1c2a31 !important" href="tel:${CONTACT.phone}">${t('call')}</a>` : '');
  /* Opens the owner's chat with the message already written (owner 12-31); WhatsApp leaves pressing send to the visitor.
     The number is digits with the country code, no +; with none in CONTACT.whatsapp the button only says it is coming. */
  const whatsappButton = (chat) => (CONTACT.whatsapp
    ? `<a class="wx-second wx-wa" data-x="wa" href="https://wa.me/${CONTACT.whatsapp}?text=${encodeURIComponent(t(chat))}" target="_blank" rel="noopener">${ICON.whatsapp}<span>${t('whatsappUs')}</span></a>`
    : `<button class="wx-second wx-wa" type="button" data-x="wa">${ICON.whatsapp}<span aria-live="polite">${t('whatsappUs')}</span></button>`);
  const whatsappSoon = (button) => {
    if (CONTACT.whatsapp) return;
    let timer = 0;
    button.addEventListener('click', () => {
      const label = button.querySelector('span');
      label.textContent = t('whatsappSoon');
      clearTimeout(timer);
      timer = setTimeout(() => { label.textContent = t('whatsappUs'); }, 2500);
    });
  };
  /* Opened from any screen (owner 12-23: "make a contact us or book a visit button clear on the ui and add a whatsapp
     field"): the guide waits, and closing the form goes back to where the visitor was, the guide going on if it was.
     Two pages side by side (owner 12-30: "another page to the side ... swipe or press the button to create a tour for
     another home"): the visit, and a request to have a tour made. The two names on top are the buttons; a sideways swipe
     does the same. Name and numbers typed on one page are on the other too. */
  const showVisit = ({ fromEnd = false } = {}) => {
    const g = G();
    const goOn = !fromEnd && !!(g && g.running && (!g.paused || g.resuming));
    if (goOn) g.pause();
    const leave = () => {
      const opener = sheet && sheet.opener;
      closeSheet();
      if (fromEnd) { showEnd(); return; }
      if (usingKeys) { if (visible(opener)) opener.focus({ preventScroll: true }); else keepFocus(); }
      if (goOn && g.running && g.paused) g.resume();
      paintMid();
      paintPlanBar();
    };
    const state = { name: '', phone: '', whatsapp: '', when: '', city: '', type: '', ...visitDraft, honey: '' };
    const PAGES = [
      { key: 'visit', title: 'visitTitle', chat: 'visitChat', sub: 'visitSub', sent: 'sent', field: 'when', ask: 'visitWhen', need: 'needWhen', list: VISIT_WHEN, status: '' },
      { key: 'make', title: 'makeTitle', chat: 'makeChat', sub: 'makeSub', sent: 'makeSent', field: 'type', ask: 'makeType', need: 'needType', list: MAKE_TYPE, status: '' },
    ];
    let at = 0;
    let mine = null;
    const tabOf = (i) => mine.el.querySelector(`#wx-tab-${PAGES[i].key}`);
    const pageOf = (i) => mine.el.querySelector(`#wx-page-${PAGES[i].key}`);
    const place = (x, ms) => {
      const track = mine.el.querySelector('.wx-pages-track');
      track.style.transition = ms && !reduce ? `transform ${ms}ms cubic-bezier(0.2, 0.8, 0.2, 1)` : 'none';
      track.style.transform = `translateX(calc(${(ar() ? 1 : -1) * at * 100}% + ${x}px))`;
    };
    const goPage = (i, ms = 320) => {
      at = i;
      PAGES.forEach((page, n) => {
        tabOf(n).setAttribute('aria-selected', String(n === at));
        tabOf(n).tabIndex = n === at ? 0 : -1;
        pageOf(n).inert = n !== at;
      });
      mine.el.querySelector('.wx-pages-tabs').dataset.at = String(at);
      mine.el.setAttribute('aria-labelledby', `wx-tab-${PAGES[at].key}`);
      place(0, ms);
    };
    const countDowns = {};
    const paintPage = (page) => {
      const box = mine.el.querySelector(`#wx-page-${page.key}`);
      delete countDowns[page.key];
      if (page.status === 'sent') {
        box.classList.add('is-sent');
        box.innerHTML = `<p class="wx-msg is-good" role="status">${t(page.sent)}</p>
          <button class="wx-main" type="button" data-x="done">${t('done')}</button>`;
        box.querySelector('[data-x="done"]').addEventListener('click', leave);
        return;
      }
      const failed = page.status === 'failed';
      const nameBox = `<label class="wx-field">${t('name')}<input name="name" autocomplete="name" required maxlength="80" value=""></label>`;
      box.innerHTML = `<p>${t(page.sub)}</p>
        <form data-x="form" novalidate>
          ${page.key === 'make' ? `<div class="wx-pair">${nameBox}<label class="wx-field"><span>${t('city')} <small>${t('optional')}</small></span><input name="city" autocomplete="address-level2" maxlength="60" value=""></label></div>` : nameBox}
          <div class="wx-numbers">
          <label class="wx-field">${t('phone')}<input name="phone" type="tel" inputmode="tel" autocomplete="tel" required maxlength="20" dir="ltr" value=""></label>
          <label class="wx-field"><span>${t('whatsappNumber')} <small>${t('optional')}</small></span><input name="whatsapp" type="tel" inputmode="tel" autocomplete="off" maxlength="20" dir="ltr" value=""></label>
          </div>
          <fieldset class="wx-field wx-when" aria-describedby="wx-msg-${page.key}"><legend>${t(page.ask)}</legend>
            <div class="wx-when-row">${page.list.map(([key, label]) => `<label><input type="radio" name="${page.field}" value="${key}" required><span>${t(label)}</span></label>`).join('')}</div>
          </fieldset>
          <input name="website" type="text" tabindex="-1" autocomplete="off" aria-hidden="true" class="wx-trap">
          <p id="wx-msg-${page.key}" class="wx-msg${failed ? ' is-bad' : ''}" data-x="msg" role="status" aria-live="polite" tabindex="-1">${failed ? t(hasContact() ? 'failedContact' : 'failed') : ''}</p>
          ${failed ? callLink() : ''}
          <button class="wx-main wx-send" type="submit" data-x="send">${t(failed ? 'retry' : 'send')}</button>
          ${whatsappButton(page.chat)}
          <button class="wx-text" type="button" data-x="cancel">${t('cancel')}</button>
        </form>`;
      whatsappSoon(box.querySelector('[data-x="wa"]'));
      const form = box.querySelector('[data-x="form"]');
      const typed = ['name', 'phone', 'whatsapp', page.field, ...(page.key === 'make' ? ['city'] : [])];
      typed.forEach((key) => { form.elements[key].value = state[key]; });
      const sendBtn = box.querySelector('[data-x="send"]');
      const sendText = sendBtn.textContent;
      let sending = false;
      let timer = 0;
      const countDown = () => {
        clearTimeout(timer);
        if (!sendBtn.isConnected || sending) return;
        const left = Math.ceil(visitWait() / 1000);
        sendBtn.disabled = left > 0;
        sendBtn.textContent = left > 0 ? t('sendIn', num(left)) : sendText;
        if (left > 0) timer = setTimeout(countDown, 250);
      };
      countDowns[page.key] = countDown;
      countDown();
      form.addEventListener('input', (event) => {
        /* English digits as they are typed or filled in, on an Arabic keyboard too (owner 12-23: "force english numbers") */
        const input = event.target;
        if (input.type === 'tel' && plainDigits(input.value) !== input.value) {
          const caret = input.selectionStart;
          input.value = plainDigits(input.value);
          if (caret != null) input.setSelectionRange(caret, caret);
        }
        typed.forEach((key) => { state[key] = form.elements[key].value; });
        visitDraft = { name: state.name, phone: state.phone, whatsapp: state.whatsapp, when: state.when, city: state.city, type: state.type };
        /* the same person on both pages: what they type here is on the other page too */
        const other = [...mine.el.querySelectorAll('form')].find((f) => f !== form);
        if (other && ['name', 'phone', 'whatsapp'].includes(input.name)) other.elements[input.name].value = input.value;
      });
      form.addEventListener('change', () => { form.querySelector('.wx-when').removeAttribute('data-bad'); });
      box.querySelector('[data-x="cancel"]').addEventListener('click', leave);
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (sending || visitWait() > 0) return;
        const request = { honey: form.elements.website.value };
        typed.forEach((key) => { request[key] = form.elements[key].value.trim(); });
        request.phone = plainDigits(request.phone);
        request.whatsapp = plainDigits(request.whatsapp);
        const isNumber = (text) => { const digits = text.replace(/\D/g, ''); return digits.length >= 8 && digits.length <= 15 && /^[+\d\s().-]+$/.test(text); };
        const phoneOk = isNumber(request.phone);
        const whatsappOk = !request.whatsapp || isNumber(request.whatsapp);
        form.elements.name.setAttribute('aria-invalid', String(!request.name));
        form.elements.phone.setAttribute('aria-invalid', String(!phoneOk));
        form.elements.whatsapp.setAttribute('aria-invalid', String(!whatsappOk));
        form.querySelector('.wx-when').toggleAttribute('data-bad', !request[page.field]);
        const msg = box.querySelector('[data-x="msg"]');
        const wrong = (text, field) => { msg.textContent = text; msg.className = 'wx-msg is-bad'; field.focus(); };
        if (!request.name) { wrong(t('needName'), form.elements.name); return; }
        if (!phoneOk) { wrong(t('needPhone'), form.elements.phone); return; }
        if (!whatsappOk) { wrong(t('needWhatsapp'), form.elements.whatsapp); return; }
        if (!request[page.field]) { wrong(t(page.need), form.elements[page.field][0]); return; }
        sending = true;
        visitAt = Date.now();
        store.set('wareef-visit-at', visitAt);
        Object.values(countDowns).forEach((tick) => tick());
        sendBtn.disabled = true;
        /* the button fills while the request is on its way; only a request that arrived fills it whole (2026-12-27) */
        const sendLabel = Object.assign(document.createElement('span'), { textContent: t('sending') });
        sendBtn.replaceChildren(document.createElement('i'), sendLabel);
        void sendBtn.offsetWidth;
        sendBtn.classList.add('is-sending');
        msg.textContent = '';
        let ok = false;
        try { ok = await sendVisit(request, page.key); } catch (error) { ok = false; }
        page.status = ok ? 'sent' : 'failed';
        if (ok) visitDraft = null;
        if (sheet === mine && sendBtn.isConnected) {
          sendBtn.classList.replace('is-sending', ok ? 'is-sent' : 'is-back');
          if (ok) sendLabel.textContent = t('sentShort');
          await new Promise((done) => setTimeout(done, reduce ? 0 : ok ? 700 : 250));
        }
        if (sheet !== mine) return;
        paintPage(page);
        if (PAGES[at] !== page) return; /* the visitor is typing on the other page: leave them there */
        if (ok) { mine.el.tabIndex = -1; mine.el.style.outline = 'none'; mine.el.focus({ preventScroll: true }); } else box.querySelector('[data-x="msg"]').focus({ preventScroll: true });
      });
    };
    openSheet((el) => {
      mine = sheet;
      el.classList.add('is-pages');
      el.innerHTML = `<div class="wx-pages-tabs" role="tablist">${PAGES.map((page) => `<button type="button" role="tab" id="wx-tab-${page.key}" aria-controls="wx-page-${page.key}">${t(page.title)}</button>`).join('')}</div>
        <div class="wx-pages"><div class="wx-pages-track">${PAGES.map((page) => `<div class="wx-page" role="tabpanel" id="wx-page-${page.key}" aria-labelledby="wx-tab-${page.key}"></div>`).join('')}</div></div>`;
      PAGES.forEach((page, i) => { paintPage(page); tabOf(i).addEventListener('click', () => goPage(i)); });
      el.querySelector('.wx-pages-tabs').addEventListener('keydown', (event) => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        event.stopPropagation();
        goPage(1 - at);
        tabOf(at).focus({ preventScroll: true });
      });
      goPage(at, 0);
    });
    /* The sideways swipe: the pages follow the finger, and past the last page they give only a little. Up and down stays
       with slideToClose, which lets go of a sideways finger at the same 4 px. */
    let from = null;
    const swipeEnd = (cancelled, when = 0) => {
      const f = from;
      from = null;
      if (!f || !f.on) return;
      const toNext = ar() ? f.dx : -f.dx;
      const fast = when - f.when < 80 && Math.abs(f.speed) > 0.4 && f.speed * f.dx > 0 && Math.abs(f.dx) > 24;
      const turn = !cancelled && (fast || Math.abs(f.dx) > mine.el.offsetWidth * 0.28);
      goPage(turn ? clamp(at + Math.sign(toNext), 0, PAGES.length - 1) : at, 260);
    };
    mine.el.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) { swipeEnd(true); return; }
      from = { x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, speed: 0, when: e.timeStamp, on: false };
    }, { passive: true });
    mine.el.addEventListener('touchmove', (e) => {
      if (!from) return;
      const dx = e.touches[0].clientX - from.x;
      const dy = e.touches[0].clientY - from.y;
      if (!from.on) {
        if (Math.hypot(dx, dy) < 4) return;
        if (Math.abs(dx) <= Math.abs(dy)) { from = null; return; }
        from.on = true;
      }
      if (e.cancelable) e.preventDefault();
      if (e.timeStamp > from.when) from.speed = (dx - from.dx) / (e.timeStamp - from.when);
      from.dx = dx;
      from.when = e.timeStamp;
      const toNext = ar() ? dx : -dx;
      place((toNext > 0 ? at < PAGES.length - 1 : at > 0) ? dx : dx * 0.15, 0);
    }, { passive: false });
    mine.el.addEventListener('touchend', (e) => swipeEnd(false, e.timeStamp));
    mine.el.addEventListener('touchcancel', () => swipeEnd(true));
    mine.leave = leave;
  };
  [$.bookLoad, $.bookRest, $.bookPlan, $.bookRoom].forEach((b) => b.addEventListener('click', () => { closeMenu(); closeDetails(false); showVisit(); }));
  const welcomeBack = (last) => {
    openSheet((el) => {
      el.setAttribute('aria-labelledby', 'wx-welcome-title');
      el.innerHTML = `<h2 id="wx-welcome-title">${t('welcome')}</h2>
        <button class="wx-main" type="button" data-x="go">${t('continueFrom', roomName(last.stop))}</button>
        <button class="wx-text" type="button" data-x="start">${t('fromStart')}</button>`;
      el.querySelector('[data-x="go"]').addEventListener('click', () => { closeSheet(); resumeVisit(last); });
      el.querySelector('[data-x="start"]').addEventListener('click', () => { closeSheet(); store.drop('wareef-last'); });
    }, { scrim: false });
  };
  const resumeVisit = async (last) => {
    const h = H();
    const g = G();
    unlockAll();
    applyMute();
    setScreen('rise');
    $.riseTitle.textContent = floorTitle(last.level || 0);
    firstRoomShown = true;
    dragHinted = true;
    await h.opening.skip();
    await h.enterTour(last.stop, last.view);
    enterRoomScreen();
    if (g) {
      const index = last.part >= 0 ? last.part : g.partOfStop(last.stop);
      if (index >= 0) g.start(index, { fromStep: last.step || 0, keepView: true });
    }
  };
  const closeAll = () => { closeMenu(); closeDetails(false); closeSheet(); };

  /* ---------- Following the films: the screen matches where the camera is ---------- */
  let lastMode = '';
  let busySince = 0;
  let lastMotion = null;
  const tick = () => {
    requestAnimationFrame(tick);
    const h = H();
    if (!h) return;
    const mode = h.mode;
    const inside = ['rise', 'plan', 'room'].includes(screen);
    /* Into a floor (owner 12-20): the rest view's buttons go as the film starts, and the plan screen (grey ground, tabs,
       card, buttons) comes in under the film's second half, so the film lands in a card that is already there instead
       of everything appearing at once after it. */
    const fl = window.SiteFlight;
    if (screen === 'rest' && (mode === 'moving' || (h.busy && fl && fl.toPlan))) root.classList.add('wx-going');
    /* The plan screen's light ground is put behind the film as it starts, while the film still covers the whole screen, so
       the sides are never dark round a shrinking film (2026-12-22, owner: "the sides are brown/black then the ui is white"). */
    if ((screen === 'rest' || screen === 'rise') && fl && fl.toPlan && !html.classList.contains('wx-plan-on')) planGround(true);
    /* The tabs, card and buttons come in as the film settles, not in its fastest part, where building them made an iPhone
       miss frames (2026-12-22; it was 0.6). */
    const early = (screen === 'rest' || screen === 'rise') && !!fl && fl.toPlan && fl.t > 0.88;
    if (early && !root.classList.contains('wx-plan-early')) { root.classList.add('wx-plan-early'); planGround(true); }
    /* From the rest view into a floor (a floor clicked on the house, or a floor button): its plan, free. */
    if (screen === 'rest' && mode === 'floor' && !rising) {
      const lv = h.planLevel != null ? h.planLevel : 0;
      planCtx = { reason: 'free', level: lv, touched: true, back: null };
      freeFrom = false;
      /* the buttons below are written first, so the card's size is final before the plan eases into it (owner 12-17:
         "starts somewhere then clips to normal place") */
      renderFoot();
      const box = relayout(true);
      pv = makeView(lv, box);
      pv.mix = 0;
      applyPlan();
      setScreen('plan');
      tweenView({ mix: 1 }, reduce ? 0 : 950, easeInOut);
      paintTabs();
      renderFoot();
    }
    /* Back out to the house (wheel down, Esc, the floor menu): the rest view. */
    if (inside && !rising && mode === 'building' && !h.busy) { closeAll(); if (h.atStreet) toStreet(); else toRest(); }
    if (inside && !rising) {
      if (mode === 'show' && screen !== 'room') enterRoomScreen();
      else if (mode === 'floor' && screen !== 'plan') { setScreen('plan'); }
    }
    if (mode !== lastMode) { lastMode = mode; if (mode === 'floor') { paintTabs(); renderFoot(); } }
    /* progress */
    if (screen === 'room') paintProgress();
    if (screen === 'plan') paintMarksIfChanged();
    else { if ($.marks.style.display !== 'none') $.marks.style.display = 'none'; if (!$.markLabel.hidden) $.markLabel.hidden = true; }
    if (capTarget && !$.caption.hidden) placeLine();
    if (screen === 'room') {
      const w = W();
      const key = shownRoom();
      const name = key ? roomName(key) : '';
      if ($.roomName.textContent !== name) paintRoom();
    }
    /* A scene that does not come (board 12): the last picture stays, with a way to try again or go to the plan. */
    const stuck = (h.busy || (W() && W().busy)) && ['room', 'plan', 'rise'].includes(screen);
    /* a move's film that starts after a wait begins the count again */
    const motionNow = (W() && W().motion) || null;
    if (motionNow !== lastMotion) { lastMotion = motionNow; busySince = 0; }
    if (stuck) { if (!busySince) busySince = performance.now(); } else busySince = 0;
    const troubleOff = !(busySince && performance.now() - busySince > 25000);
    if ($.trouble.hidden !== troubleOff) { $.trouble.hidden = troubleOff; root.classList.toggle('wx-in-trouble', !troubleOff); }
  };
  /* The guided tour's line, one piece for each room of the floor: the rooms done are full, the one being shown is wider and
     fills with the guide's words. Written only when changed (PERFORMANCE PHASE 01). */
  let lastProg = '';
  let progAt = null;
  const paintProgress = () => {
    const g = G();
    const p = g && g.running ? g.roomProgress() : null;
    const count = p ? p.count : 0;
    if ($.progress.children.length !== count) {
      $.progress.replaceChildren(...Array.from({ length: count }, () => { const piece = document.createElement('b'); piece.append(document.createElement('i')); return piece; }));
      progAt = null;
      lastProg = '';
    }
    if (!p) return;
    const pieces = $.progress.children;
    if (progAt !== p.at) {
      progAt = p.at;
      lastProg = '';
      [...pieces].forEach((piece, i) => { piece.classList.toggle('is-on', i === p.at); piece.firstChild.style.width = i < p.at ? '100%' : '0%'; });
    }
    const width = `${(clamp(p.part, 0, 1) * 100).toFixed(1)}%`;
    if (width !== lastProg && pieces[p.at]) { lastProg = width; pieces[p.at].firstChild.style.width = width; }
  };
  /* The plan's marks and room names laid out only when something they depend on changes (PERFORMANCE PHASE 01: the
     names' overlap check measured ~10 boxes every frame on a still plan, ~74 layouts a second), and at least every
     half second in case of a change not listed here. */
  let marksSig = '';
  let marksAt = 0;
  const paintMarksIfChanged = () => {
    const h = H();
    const r = (v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v);
    const b = pv && pv.box;
    const sig = [h && h.mode, h && h.planLevel, pv && [r(pv.mix), r(pv.zoom), r(pv.panX), r(pv.panY), r(pv.rot)], h && (h.planTurned || []).map(r), b && [r(b.x), r(b.y), r(b.w), r(b.h)],
      cardBox && [r(cardBox.w), r(cardBox.h), r(areaBox.x), r(areaBox.y), r(areaBox.w), r(areaBox.h)], focusStop, planCtx && planCtx.reason, planCtx && planCtx.back && planCtx.back.stop,
      popItem && popItem.stop, innerWidth, innerHeight, document.documentElement.lang, $.foot.className, $.tabs && $.tabs.className].map((v) => JSON.stringify(v ?? null)).join('|');
    const now = performance.now();
    if (sig === marksSig && now - marksAt < 500) return;
    marksSig = sig;
    marksAt = now;
    paintMarks();
  };
  requestAnimationFrame(tick);
  window.addEventListener('resize', () => relayout());
  /* Safari's toolbar shows and hides as you scroll or tap (owner 12-19 "ui overlap"): lay the plan out again when the
     visible area changes, and once more after the toolbar's slide has settled. */
  let vvTimer = 0;
  const onViewport = () => { relayout(); clearTimeout(vvTimer); vvTimer = setTimeout(() => relayout(), 380); };
  if (window.visualViewport) visualViewport.addEventListener('resize', onViewport);
  addEventListener('orientationchange', onViewport);
  window.addEventListener('orientationchange', () => setTimeout(() => relayout(), 300));

  /* ---------- Keys (board 10): Space pauses, Esc closes or goes back, the arrows step through the rooms ---------- */
  const back = () => {
    if (menuOpen) { closeMenu(true); return true; }
    if (detailsOpen) { closeDetails(true); return true; }
    if (sheet) { (sheet.leave || closeSheet)(); return true; }
    if (screen === 'plan' && planCtx.back) { returnBack(); return true; }
    /* Out of a floor's plan to the house at the rest view. */
    if (screen === 'plan' && !rising) { const h = H(); if (h && !h.busy && h.mode === 'floor') { const g = G(); if (g && g.running) g.stop(); h.exitFloor(); return true; } }
    return false;
  };
  window.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const typing = event.target && event.target.closest && event.target.closest('input, textarea, select');
    if (event.key === 'Escape') { if (back()) event.preventDefault(); return; }
    if (typing || sheet) return;
    if (screen === 'loading' && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) { stepShow((event.key === 'ArrowLeft') === ar() ? 1 : -1); event.preventDefault(); return; }
    if (event.key === ' ' || event.code === 'Space') {
      const onButton = event.target && event.target.closest && event.target.closest('button');
      if (onButton && onButton !== $.midRoom) return;
      if ((screen === 'room' && !detailsOpen) || screen === 'rest') { toggleRoom(); event.preventDefault(); }
      return;
    }
    if (((screen === 'room' && !detailsOpen && !menuOpen) || screen === 'rest') && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      const forward = (event.key === 'ArrowLeft') === ar();
      if (!event.repeat) stepRoom(forward ? 1 : -1); // a key held down is one press
      event.preventDefault();
    }
  });

  /* The mouse wheel steps in and out, everywhere (owner, 2026-12-17: "bring back the scroll in and out functions"; wheel
     up = in, down = out): on the plan, up goes into the room pointed at (or starts the floor), down goes back to the room
     the visitor came from; in a room, down opens this floor's plan.  A trackpad's pinch does the same (no plan zoom by wheel or pinch since 12-17). */
  let wheelSum = 0;
  let wheelUntil = 0;
  let pinchSum = 0;
  /* Pinch to leave the plan (2026-12-17, owner: "make sure the second pinch is at maximum zoom out and that it is a big
     one; give an indication that if I keep pinching it will leave the house, just like Instagram when I refresh chats;
     use the first bit of the animation out of the house"): with the plan at its smallest, pinching closed draws the way-out
     film's first moments along with the fingers; a big pinch (PULL) leaves, letting go before that springs back. */
  /* 12-18 owner ("the pull out by scroll or pinching isn't good: first, it should work only when the zoom is completely
     out; then it should make you feel that a big pinch/scroll will take you out; if it's small it doesn't complete"): a
     longer pull (PULL), the film follows with growing resistance, a gesture that began zoomed in never pulls, and the
     wheel pulls the same way as the pinch. */
  /* 12-19 owner ("it looks like a glitch, not something intentional; add a vibration and/or a sound", with a video of
     Instagram's pull-to-turn-on): the plan gives a little under the pull, a ring fills with "keep going to leave the
     house"; once full it turns yellow, the phone ticks (vibration + tap sound) and reads "let go to leave"; letting go
     then leaves the floor the normal way, letting go early springs back. The wheel and the trackpad "let go" when they
     stop for a moment. */
  /* 12-23 owner ("make a threshold for zooming out of the rooms just like the one in the floor plan; add to both vibration
     and sound"): a room is left for its plan by the same pull, ring and "let go", and both give a tap that can be heard and,
     where the phone allows it, felt. pullOn is the screen the pull began on. */
  const PULL = 120;
  let pullOn = null;
  /* iPhones have no navigator.vibrate; flipping a hidden switch taps there on iOS 17.4 to 26.4 (Apple closed it to scripts in
     26.5, where this does nothing). */
  const buzz = () => {
    try {
      if (navigator.vibrate) { navigator.vibrate(30); return; }
      if (!(window.SiteTouch && SiteTouch.touch) || !('switch' in HTMLInputElement.prototype)) return;
      const label = document.createElement('label');
      label.style.display = 'none';
      label.innerHTML = '<input type="checkbox" switch>';
      label.addEventListener('click', (event) => event.stopPropagation());
      document.head.append(label);
      label.click();
      label.remove();
    } catch (error) { /* not on this device */ }
  };
  let pull = 0;
  let pullTimer = 0;
  let pullAnim = 0;
  let pullArmed = false;
  const pullEl = document.createElement('div');
  pullEl.className = 'wx-pullout';
  pullEl.hidden = true;
  pullEl.innerHTML = '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="16" class="wx-pull-track"/><circle cx="20" cy="20" r="16" class="wx-pull-fill" pathLength="100"/><path d="M14 20h12M20 14l-6 6 6 6" class="wx-pull-arrow"/></svg><span></span>';
  $.plan.append(pullEl);
  const paintPull = () => {
    const k = Math.min(1, pull / PULL);
    const inRoom = pullOn === 'room';
    if (pull <= 0.5) {
      pullEl.hidden = true;
      pullArmed = false;
      pullEl.classList.remove('is-armed');
      if (inRoom) { if (W()) W().pullBack(0); } else if (H() && H().livePlan) { if (!pullLeaving) H().peekOut(0); } else if (pv && pv.zoom < 1) { pv.zoom = 1; applyPlan(); }
      return;
    }
    if (pullEl.hidden) {
      pullEl.hidden = false;
      const home = inRoom ? root : $.plan;
      if (pullEl.parentNode !== home) home.append(pullEl);
      if (inRoom) {
        /* over the room's bottom bar, and over the guide's words when they show */
        const st = stageRect();
        pullEl.style.left = `${st.width / 2}px`;
        pullEl.style.top = `${$.bottom.getBoundingClientRect().top - st.top - 12}px`;
      }
    }
    if (!inRoom && cardBox) {
      const pb = (pv && pv.pad && pv.pad.b) || 0;
      pullEl.style.left = `${pv ? fitMid(pv)[0] : cardBox.w / 2}px`;
      pullEl.style.top = `${cardBox.y + cardBox.h - pb - 16}px`;
    }
    pullEl.style.setProperty('--k', k.toFixed(3));
    const armed = k >= 1;
    if (armed !== pullArmed) {
      pullArmed = armed;
      pullEl.classList.toggle('is-armed', armed);
      if (armed) {
        buzz();
        if (window.Sound) Sound.play('pull');
      }
    }
    if (inRoom) {
      pullEl.querySelector('span').textContent = armed ? (ar() ? 'اترك لفتح المخطط' : 'Let go to open the floor plan') : (ar() ? 'واصل لفتح المخطط' : 'Keep going to open the floor plan');
      if (W()) W().pullBack(k);
      return;
    }
    pullEl.querySelector('span').textContent = armed ? (ar() ? 'اترك للخروج من المنزل' : 'Let go to leave the house') : (ar() ? 'واصل للخروج من المنزل' : 'Keep going to leave the house');
    /* the plan gives a little, more slowly the further it goes */
    if (H() && H().livePlan) { if (!pullLeaving) H().peekOut(k * (2 - k)); } else if (pv) { pv.zoom = 1 - 0.06 * k * (2 - k); applyPlan(); }
  };
  const canPull = () => (screen === 'room' ? !acting && !detailsOpen && !menuOpen && !sheet : !!H() && !H().busy && H().mode === 'floor');
  let pullLeaving = false;
  const pullRelease = (leave = true) => {
    clearTimeout(pullTimer);
    cancelAnimationFrame(pullAnim);
    const h = H();
    /* the guide moved on to another screen during the pull */
    if (pullOn !== screen) { pull = 0; paintPull(); return; }
    if (leave && pullArmed && pullOn === 'room' && canPull()) {
      /* the room stays drawn back while it fades to the plan */
      pull = 0;
      pullArmed = false;
      pullEl.classList.remove('is-armed');
      pullEl.hidden = true;
      wheelUntil = performance.now() + 100000;
      unlockAll();
      openPlanFromRoom().finally(() => { if (W()) W().pullBack(0); });
      return;
    }
    if (leave && pullArmed && pullOn === 'plan' && h && !h.busy && h.mode === 'floor') {
      pull = 0;
      pullArmed = false;
      pullEl.classList.remove('is-armed');
      pullLeaving = true; /* the way out carries on from where the pull has brought it */
      paintPull();
      pullLeaving = false;
      const g = G();
      if (g && g.running) g.stop();
      planCtx.back = null;
      wheelUntil = performance.now() + 100000;
      unlockAll();
      if (window.Sound) Sound.play('leave');
      h.exitFloor();
      return;
    }
    const from = pull;
    const t0 = performance.now();
    const back = () => {
      const k = Math.min(1, (performance.now() - t0) / 240);
      pull = from * (1 - easeOut(k));
      paintPull();
      if (k < 1) pullAnim = requestAnimationFrame(back); else { pull = 0; paintPull(); }
    };
    pullAnim = requestAnimationFrame(back);
  };
  const pullSet = (v) => {
    if (!canPull()) return;
    cancelAnimationFrame(pullAnim);
    if (pullOn !== screen) { pull = 0; paintPull(); pullOn = screen; }
    pull = clamp(v, 0, PULL * 1.1);
    paintPull();
  };
  const pullBy = (dy) => {
    pullSet(pull + dy);
    clearTimeout(pullTimer);
    pullTimer = setTimeout(pullRelease, 280);
  };
  let gestureZoom = 1;
  const wheelStep = (into) => {
    const h = H();
    if (!h) return;
    /* Going in by pinch or scroll is off (owner 12-19: "remove pinch or scroll to go in"): only out remains. */
    if (into) return;
    unlockAll();
    if (screen === 'rest') {
      if (into && !h.busy) goFloor(h.hoverLevel != null ? h.hoverLevel : 0);
    } else if (screen === 'plan') {
      if (h.busy || h.mode !== 'floor') return;
      if (into) { if (hoverStop) goToRoom(hoverStop); else if (footAction) footAction(); }
      /* out of a plan is always out to the house (owner 12-17: "pinching moves the user from the room to the plan, another
         pinch should take me outside"); the way back to the room is the plan's own button */
      else { const g = G(); if (g && g.running) g.stop(); planCtx.back = null; h.exitFloor(); }
    } else if (screen === 'room') {
      if (into) { if (W() && W().takeHot) W().takeHot(); }
      else openPlanFromRoom();
    }
  };
  /* Two-finger scroll on a trackpad sends many small steps and then a long glide: each step in or out needs a clear push
     (36 px), and nothing more counts until the glide has stopped for 250 ms (owner 12-17: "the scroll/pinch (mouse pad)
     doesn't work"). A trackpad pinch comes as ctrl + wheel: pinch open = in, pinch closed = out, everywhere (the plan's own zoom is its + and - buttons). Was: on the plan it zoomed until the plan was at its
     smallest, then a further pinch closed steps out; anywhere else, pinch open = in, pinch closed = out. The browser's own
     page zoom is kept off. */
  /* In a room: up (or pinched open) zooms into the picture at the pointer, down zooms back out, past the stop's own view to a
     wider lens (2026-12-31); once it is at its widest, a new scroll down pulls the way out to the plan (2026-12-23). A scroll that began zoomed in never pulls. */
  const roomWheel = (event, dy, rate, pullDy) => {
    if (pull > 0) { pullBy(pullDy); return; }
    if (!W() || !canPull()) return;
    if (dy < 0 || gestureZoom > 1.01 || W().outBy > 1.01) {
      if (dy < 0) gestureZoom = 2;
      W().zoomBy(Math.exp(-dy * rate), event.clientX, event.clientY);
      return;
    }
    if (dy > 0) pullBy(pullDy);
  };
  let lastWheel = 0;
  window.addEventListener('wheel', (event) => {
    if (event.ctrlKey) event.preventDefault();
    if (sheet || detailsOpen || menuOpen) return;
    if (event.target.closest && event.target.closest('.wx-sheet, .wx-details, .wx-menu')) return;
    const now = performance.now();
    const gap = now - lastWheel;
    lastWheel = now;
    const dy = event.deltaY * (event.deltaMode === 1 ? 33 : 1);
    if (gap > 250) gestureZoom = pv && screen === 'plan' ? pv.zoom : (screen === 'room' && W() && W().outBy) || 1;
    if (acting || now < wheelUntil) { if (gap > 250) wheelUntil = 0; else { wheelSum = 0; pinchSum = 0; return; } }
    if (event.ctrlKey) {
      /* a trackpad pinch is small in wheel terms (a gentle pinch is under 10), so a little is enough (owner 12-17: "pinch
         doesnt work" in a room and on the plan) */
      /* on the plan the pinch zooms it (the card's wheel handler); pinched closed at the smallest, it pulls the way out */
      if (screen === 'plan' && pv) {
        if (gestureZoom > 1.01 || pv.zoom > 1.01 || (dy < 0 && pull <= 0)) { pinchSum = 0; return; }
        pullBy(dy);
        return;
      }
      /* in a room the pinch zooms the picture; pinched closed at its widest, it pulls the way out to the plan */
      if (screen === 'room') { roomWheel(event, clamp(dy, -40, 40), 0.015, dy); return; }
      pinchSum += dy;
      if (Math.abs(pinchSum) < 4) return;
      const into = pinchSum < 0;
      pinchSum = 0;
      wheelUntil = now + 100000;
      wheelStep(into);
      return;
    }
    /* the wheel down on the plan pulls the way out like the pinch (only with the plan fully zoomed out) */
    if (screen === 'plan' && pv && (dy > 0 || pull > 0)) {
      if (gestureZoom > 1.01 || pv.zoom > 1.01) { wheelSum = 0; return; }
      pullBy(dy * 0.8);
      return;
    }
    if (screen === 'room') { roomWheel(event, clamp(dy, -120, 120), 0.0022, dy * 0.8); return; }
    wheelSum += dy;
    if (Math.abs(wheelSum) < 36) return;
    const into = wheelSum < 0;
    wheelSum = 0;
    wheelUntil = now + 100000;
    wheelStep(into);
  }, { passive: false });
  /* Two fingers in a room: spread, they zoom into the picture, and together they zoom back out (2026-12-23, owner: "restore the
     zoom on all platforms in the panoramas"). With the picture at its widest, fingers drawn together pull the way out to
     the floor's plan, as on the plan itself: let go once the ring is full to leave, before that it springs back; a pinch
     that has zoomed never pulls. Fingers that began close together need less travel. */
  let pinch = null;
  const pinchBegin = (gap, x, y) => {
    pinch = null;
    if (screen !== 'room' || !canPull() || !W()) return;
    const start = W().zoomStart(x, y);
    if (!start) return;
    pinch = { gap: Math.max(10, gap), start, out: W().outBy, zoomed: W().outBy > 1.01 };
    W().pullBack(0);
  };
  const pinchMove = (gap, x, y) => {
    if (!pinch || screen !== 'room' || !canPull()) return;
    const scale = gap / pinch.gap;
    if (pinch.zoomed || scale >= 1) {
      if (pull > 0) pullSet(0);
      if (pinch.out * scale > 1.08) pinch.zoomed = true;
      W().zoomMove(pinch.start, scale, x, y);
      return;
    }
    if (W().outBy > 1.001) W().zoomMove(pinch.start, 1, x, y);
    pullSet((pinch.gap - gap) * Math.max(0.9, PULL / (0.6 * pinch.gap)));
  };
  const pinchDone = (leave) => {
    if (!pinch) return;
    pinch = null;
    if (pull > 0) pullRelease(leave);
  };
  const fingers = (list) => [
    Math.hypot(list[0].clientX - list[1].clientX, list[0].clientY - list[1].clientY),
    (list[0].clientX + list[1].clientX) / 2,
    (list[0].clientY + list[1].clientY) / 2,
  ];
  document.addEventListener('touchstart', (event) => {
    pinchDone(false);
    if (event.touches.length === 2) pinchBegin(...fingers(event.touches));
  }, { capture: true, passive: true });
  document.addEventListener('touchmove', (event) => {
    if (event.touches.length === 2) pinchMove(...fingers(event.touches));
  }, { capture: true, passive: true });
  const pinchEnd = (event) => { if (event.touches.length < 2) pinchDone(event.type === 'touchend'); };
  document.addEventListener('touchend', pinchEnd, { capture: true, passive: true });
  document.addEventListener('touchcancel', pinchEnd, { capture: true, passive: true });
  /* Safari on a Mac sends a trackpad pinch as gesture events, not as ctrl + wheel (an iPhone sends them beside its touches,
     where they are not needed). */
  if (!(window.SiteTouch && SiteTouch.touch)) {
    const GAP = 300;
    document.addEventListener('gesturestart', (event) => { if (screen !== 'room') return; event.preventDefault(); pinchDone(false); pinchBegin(GAP, event.clientX, event.clientY); }, { passive: false });
    document.addEventListener('gesturechange', (event) => { if (!pinch) return; event.preventDefault(); pinchMove(GAP * event.scale, event.clientX, event.clientY); }, { passive: false });
    document.addEventListener('gestureend', (event) => { if (!pinch) return; event.preventDefault(); pinchDone(true); }, { passive: false });
  }

  /* The doorways between stops are back (2026-12-17, owner: "keep the way i could move in the site"): in a room the
     visitor can go through any doorway; doing so ends the guide's run, and he starts again in the room reached. */
  let byDoor = false;
  window.addEventListener('demo-end', () => { byDoor = false; });
  window.addEventListener('walk-stop', () => {
    const start = byDoor && screen === 'room';
    byDoor = false;
    if (start) startHere();
  });
  window.addEventListener('walk-door', () => {
    byDoor = true;
    const g = G();
    if (g && g.running) g.stop();
    /* a paused guide holds the move films (walkthrough paused): the visitor's own move always plays */
    if (W()) W().paused = false;
    clearCaption();
    paintMid();
  });

  /* The guide's way to the next floor (owner 12-18: "from the kitchen to the other floor it didn't zoom out fully first"):
     the plan comes in close on the room he leaves, then zooms out to the whole floor before the switch. */
  const guideZoomFrom = (stop) => { zoomFromStop = stop; };
  const guideZoomOut = async () => {
    if (!pv || screen !== 'plan') return;
    await tweenView({ zoom: homeZoom(), panX: 0, panY: 0 }, reduce ? 0 : 1700, (k) => k * k * (3 - 2 * k));
    await planWait(reduce ? 0 : 500);
  };
  window.SiteUIHooks = { viewFree: () => screen === 'room' && canPull() && !pinch, hurry: (on) => { hurryPlan = on; }, beforeEnterFromPlan: (stop) => drawIn(stop), back, guideZoomFrom, guideZoomOut };
  paint();
})();
