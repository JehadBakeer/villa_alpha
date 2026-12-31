# The live 3D house (2026-12-30)

One 3D model of villa A28, drawn live in the browser, takes the place of the Gaussian splat house (SPLAT-ORBIT.md), the ground
floor's plan picture and the films between them. Both views come from the owner's page "وريف A28 · تجربة المجسم الحي".

| File | |
|---|---|
| `live-house/model.bin` | the model, gzip, 5.7 MB, fetched after Start |
| `live-house/live-house.js` | loads and draws it: shaders, the camera's fit, the parting of the floors, the floors' glow |
| `live-house/three-r147.min.js` | Three.js r147, loaded by index.html once the page is up |
| `app.js` | when it shows and moves: `leaveStreet`, `partFloors`, `enterFloor`, `exitFloor`, `startHouse` |
| `ui.js` | the button at the street (`toStreet`, `goHouse`), and the plan card's gestures |

**The visit.** The opening film, with the guide's welcome over it (guide.js `LANDING`), stops at the street with one button, Start the tour: the camera goes to the
house, which turns while the guide describes it (`guide/ar/alpha-01-*-v2.mp3`, guide.js HOUSE; the camera draws nearer and rises over the courtyard meanwhile, app.js `houseView`), then he is quiet; Next parts the floors into the
ground floor's plan. The house has the rooms' own bar: play/pause is his description (the turn waits with him), Next the plan,
Back the street (`showStreet`). If the house cannot be drawn, the button goes straight to the plan. The street's still (`ui/street.jpg`, `ui/street-tall.jpg`) is the film's last picture; `STREET` in app.js is
its camera, so the model comes up in the same place. A new opening film needs new stills, `facade` / `tallFacade` (its last
frame) in flights.json and site-data.js, and that camera.

A film or model replaced later gets a NEW FILE NAME: it is fetched in pieces, and a phone that had saved a piece of the old file
mixed the two and froze on the first frame (2026-12-30).

**By hand.** House: drag turns and tilts, wheel or two fingers nearer or further. Plan, the same at every zoom: one
finger moves it, two fingers turn and tilt it (across, up and down, or a twist; zoomed in, about the middle of the card), a pinch
zooms, a tap picks a room. With the mouse a drag turns it and the right button moves it. Two fingers either turn or pinch, settled
as they set off (ui.js `twoKind`); at its normal size, fingers drawn together pull the way out. "Whole plan" sets it straight.

**The hand** (2026-12-31): once the guide has gone quiet, a hand shows what can be done, each once per page load. At the house it
swipes, then presses a floor (twice on a touch screen, where the first tap lights it; once with a mouse); in the first room he goes quiet in it
swipes. ui.js `TEACH`, ui.css `.wx-teach`.

**Room names** are placed with `PLAN_LINES` (app.js), the plan picture's own scale, so plans.json stays the one list of rooms.

**Into the plan** (`partFloors`): one turn from the house's angle to the plan's, the short way round. The ground floor's ceiling
goes as soon as the floors above leave it (`lid`, `UNDER_CEILING`), so the rooms show at once. The plan lies across a wide card
and stands in a tall one (`homeTurn`), chosen as it opens and kept while the guide's bar changes the card's height.

**The upper floors' moves** (2026-12-30, owner: 3D like the ground floor): `passage` in live-house.js gives the state between the
house (-1) and a floor's plan (0, 1, 2), or between two plans, and `view.go` draws it. House to the first floor (`partFloors`): the floors
come apart, the roof lifts high off and the rooms show, then all but that floor goes. Floor to floor (`glideFloor`, 0.75 s): the plans melt into each
other in place, as in the old switch films. The house sinks by the floor's height meanwhile, so every plan lands in the same place.

**From the plan to the street** (`flyToStop`, 2026-12-30): one move through the model. The floors come back down, the street comes in
round the house in daylight (`day` in live-house.js), and the camera lands on the very place, direction and lens of the outside
stop's 360 (`stopCamera`), which melts in over it. A new street 360 needs `STREET_UP` / `STREET_DIP` measured again.

**The plan fills the screen** (2026-12-30, owner): there is no card round it any more, on any device or floor. ui.js `cardBox` is
the whole screen, `areaBox` the part the tabs, buttons and side column leave free; the whole plan is fitted into that and drawn
on past it. On a screen held upright the plan stands (`homeTurn`). The first floor and roof pictures are cut at the plot's
walls (`PLAN_EDGE`, app.js) and stand on the same dark ground.

**The first floor and the roof** (2026-12-30, owner) are drawn from the same model: `view.floor` (0, 1, 2; read only where `sec` is
1) says whose plan it is. That floor is brought down to where the ground floor lies (`DOWN`), so the cut, the camera's height and
the names' height are the same; the floors below show only their stairs; `SPANS` is what the camera fits. Walls are cut at `CUT`
and the inside of a cut wall is painted as the cut (`shell`). Switching floors and the way out of them are fades. `PLAN_LINES`
(app.js, the same numbers as ui.js `PLAN_MAP`) places each floor's rooms. The pictures in `plans/` are only for a browser that
cannot draw the model.

**If it cannot be drawn** (no WebGL 2, no `DecompressionStream`: Safari before 16.4; or the graphics are taken away), Start the tour
goes on to the ground floor, which opens as its old picture (`plans/`).

**No longer used**, kept for now: `splat/`, `flights/` other than street-film, `fog/`, `ui/house*.jpg`, `ui/rest*.jpg`, `models/`.
