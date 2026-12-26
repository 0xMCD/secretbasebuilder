# Build Plan — chunked & resumable

This is the **live status board**. Every chunk is one commit (or a small series)
and leaves the repo in a working state, so any session can stop and the next
one can resume. **Update the checkboxes in the same commit as the work.**

How to resume a session:
1. `git log --oneline -5` to see the last completed chunk.
2. Find the first unchecked box below; read its "Definition of done".
3. `npm install && npm test && npm run validate:content` to confirm a clean base.

---

## Phase P0 — Foundation

- [x] **A. Design docs** — `docs/design/gdd.json` (machine-readable source of
  truth), `docs/GDD.md`, `docs/ARCHITECTURE.md`, this plan, root `CLAUDE.md`.
  *Done when: a fresh model can describe the game and its contracts from docs alone.*

- [x] **B. Scaffold + content system** — Vite/React/TS app boots; `src/content/`
  manifests (13 module kinds × sizes, 5 themes, 5 environments);
  `scripts/validate-content.mjs` passes; `core/types.ts` + `core/catalog.ts`.
  *Done when: `npm run dev` shows a page, `npm run validate:content` exits 0.*

- [x] **C. Core engine** — `core/grid.ts` (bounds/overlap/adjacency),
  `core/store.ts`, `core/actions.ts` (place/move/remove/clear/setEnvironment),
  `core/undo.ts`, `persistence/save.ts` (autosave + export/import). Vitest
  coverage for all placement math and save round-trips.
  *Done when: `npm test` passes with meaningful core tests.*

- [x] **D. Rendering** — `render/renderer.ts` (rAF + dirty flag, draw order per
  ARCHITECTURE.md), `render/camera.ts`, `render/sprites.ts` (manifest-first,
  procedural fallback, cache), `render/procedural/` (theme palettes + furniture
  painters for all 13 kinds), `render/environment.ts` (5 environments: sky,
  weather, surface structure, dirt), connection seams, label overlay.
  *Done when: a hardcoded demo base renders correctly with pan/zoom.*

- [x] **E. UI + interaction** — sidebar catalog (thumbnails from sprite
  pipeline, search/filter/sort, theme selector), pointer-event drag-to-place
  with ghost validity tint, move/select/delete, environment picker (start
  screen + switcher), top bar (name, overlay toggle, undo/redo, export/import,
  clear). Works with touch.
  *Done when: the full core loop from GDD.md is playable on desktop and tablet.*

- [x] **F. Polish pass** — empty-state hints ("drag a room into the dirt!"),
  keyboard shortcuts (Delete, Ctrl+Z/Y), favicon/title, README with screenshots,
  `npm run build` clean. *(Verified end-to-end in Chromium via Playwright:
  environment pick → drag-place → overlap/sky rejection → theme switch →
  labels → delete/undo → zoom/pan → autosave survives reload.)*

- [x] **F2. Feedback round 1** — default zoom 1.5 (cell ≈ 96px ≈ 1"), quiet
  arched door/ladder seams, sidebar collapsed to one card per kind with size
  chips, selection inspector (restyle / resize-in-place / remove), vibes pass:
  animated weather + cached static environment, placement pop, dirt easter
  eggs (gems/bones/worms), UI glow-up + wordmark. Verified in Chromium.

- [x] **F3. Feedback round 2** — standardized size tiers (S 1×1 / M 2×1 /
  L 3×1 / XL 4×1, always visible as chips), per-card ◀ ▶ style flipper
  (replaces the global theme row; cards start on varied styles), 3 new tall
  kinds (greenhouse 2×2/3×2, library 2×2/3×2, rocket silo 2×3/3×3 rare) with
  painters, touch pass (all controls ≥42px, style dots 32px) + phone
  bottom-sheet catalog layout ≤760px. Verified on 1280×800 and 390×844.

- [x] **F4. Feedback round 3** — size picker became a ◀ ▶ flipper matching the
  style flipper; default sort A→Z; card meta shows rarity only; **detail pass:
  ART_CELL 64 → 128** (real resolution, not zoom) with all 16 painters
  rewritten richer (shading, tiles/planks, glow halos, more props per room);
  environment stays 64px-logical upscaled 2× to cap memory; seams retuned.
  Verified in Chromium incl. closeup inspection.

- [x] **F5. Feedback round 4** — sidebar decluttered: both card pickers are now
  compact native dropdowns (style keeps its accent underline); Clear fixed with
  an in-app confirm dialog (`window.confirm` is silently blocked in sandboxed
  iframes like the hosted artifact!) that starts over fresh (wipes base +
  autosave, returns to environment picker; autosave is suspended while the
  start screen is up); vertical seams draw exactly ONE doorway at the seam's
  bottom-row floor line (upper-row portholes removed).

## Phase P1 — Catalog explosion

- [x] **G. 14 new rooms + Sports category** — football/soccer/basketball/
  baseball fields (with crowd bleachers), movie theater, indoor pool, lava
  room, trampoline park, nerf arena, food buffet, jungle gym, chill-out room,
  dining room, race car garage. 30 kinds → 67 defs → 335 sprite variants.
- [x] **H. Fidelity pass 2** — ART_CELL 128 → 256 (real resolution); painters
  reorganized into `procedural/kit.ts` (shared theme-aware props) +
  `rooms{Home,Fun,Ops}.ts` + `furniture.ts` registry; THEMES ARE CONSTRUCTION:
  per-theme shells (metal/stone/concrete/wallpaper/velvet), themeFlavor
  signature props, and theme-variant beds/couches/lamps. Default zoom
  ~120px/cell. Save verified end-to-end in-browser (autosave reload, export
  file contents, import restore).
- [x] **I. Public deployment** — GitHub Pages workflow
  (`.github/workflows/deploy-pages.yml`, deploys on push to main; assets are
  BASE_URL-relative so subpath hosting works). One-time: enable Pages
  (Settings → Pages → Source: GitHub Actions) and merge to main.
- [x] **P1.1 Playtest feedback round** — tablet fix: cards use touch-action
  pan-y (pan-x on phone) so list scrolling stays native and pointercancel
  aborts drags (also fixed a bug where pointercancel *placed* the module);
  📸 Photo export (PNG cropped to built area + title banner,
  `render/snapshot.ts`); stairs + ladder connector kinds; stacked vertical
  connectors (tagged "vertical") merge into one continuous shaft; 12 new
  rooms: vrroom, closet, gamingden, dinoexhibit, arcade, aquarium, gemmine,
  petstore, classroom, dojo, observatory, skatepark. 44 kinds → 95 defs →
  475 sprite variants.

- [x] **P1.2 Inhabitants + share codes + decorations** — ambient residents
  (`render/agents.ts`) walk floors, use doorways, climb shafts (spy suits on
  every third one); 🔗 Share compresses the save into the URL hash
  (`persistence/share.ts`, replace-confirm on open); decor layer: kinds with
  `layer:'decor'` are 1×1 transparent props placed INSIDE rooms (8 props:
  plant, trophy, banner, disco ball, sleeping dog, lava lamp, painting, robo
  buddy). 52 kinds → 103 defs → 515 sprite variants.
- [x] **P1.3 Playtest polish** — decor size variety (DECOR_META scale+anchor
  per prop); decor separated in the sidebar (always sorts last, divider +
  dashed green cards); stacked vertical connectors now truly merge (themed
  cover erases the shared floor band; ladder rungs/elevator cables continue
  through the joint — no more giant dark boxes); day/night cycle (120s, stars
  + moon at night, rooms stay warm and lit).
- [x] **K. More environments + art scan** — 3 new environments: Treehouse
  Hideaway (canopy cabin, rope ladder, tire swing), City Rooftop (night
  skyline with lit windows, water tower, stair shed), Island Volcano (lava
  drips, smoke, palm) — new `StructureKind`s `treehouse|skyline|volcano`,
  structures tuned to fit the default camera. `npm run scan:art`
  (`scripts/scan-art.mjs`) regenerates `art-manifest.json` from the PNGs in
  `public/art/modules/`, rejecting filenames that match no kind×size×theme.

## Phase P2 — Procedural art is final (playtest decision)

The playtest verdict: keep the procedural art. Phase P2 is now about pushing
it to final quality. The PNG-override pipeline (`scan:art`) stays supported
for one-off hero assets but is no longer the plan of record.

- [x] **P2.A Ambient animation** — `render/fx.ts`: painters emit FxHints
  while painting (through the ctx transform, so scaled decor props work);
  hints are cached with the sprite and replayed every frame, phase-offset per
  placement id. Auto coverage: every `halo()` breathes, every `wallScreen()`
  flickers + blinks its live dot, scoreboards blink. Hand-tuned: pool +
  aquarium water shimmer, swimming fish, rising bubbles (lava, lava lamp),
  lava heat-haze, claw-machine glass sparkle, disco-ball mirror + room-dot
  sparkles, robo-buddy antenna blink + face flicker. Verified 61fps.
- [x] **P2.B Big-room composition pass** — contact-sheet audit (Photo export
  of every big kind at max size) found tall rooms with dead upper halves and
  capped hero props. Fixed the heavy hitters: grandstand rebuild shared by
  all 4 sports fields (raised deck on columns, packed crowd, sponsor boards,
  bunting, scaled scoreboards); theater (movie composed to fill the screen,
  full-height curtains, seat rows that pack + scale); pool (high-dive tower,
  curved water slide, swim-meet bunting); garage (hydraulic lift w/ second
  car, pegboard wall, chain-hoist engine); race garage (bigger car, pit
  gantry w/ lights + air hoses, blinking timing board, tire wall); silo
  (warm-white hero rocket, second service arm + fuel line, blinking beacon,
  steam); lab (ceiling pipe run, hanging monitors, canister rack, live tank
  bubbles).
- [x] **P2.B2 Remaining-room densify** — gameroom (air-hockey table,
  high-score wall); trampoline park (chunky framed beds w/ springs, angled
  wall-trampoline, hanging rings, neon bounce sign, dive-worthy foam pit);
  junglegym (monkey bars across 72% w/ swing rings, cargo net, wider ball
  pit); skatepark (quarter-pipes scaled to room w/ deck rails, graffiti
  mural, fun box); dino exhibit (skeleton scaled to fill the hall + wired
  pterosaur overhead); vault (safe-deposit wall w/ one ajar glowing box,
  third laser + breathing-laser fx, blinking camera); observatory (telescope
  reaches the roof slit, dome ribs, comet, twinkling stars); gemmine
  (twinkling gem veins). Color policy codified in kit.ts: theme palette for
  construction/furniture, deliberate fixed hero colors stay.
- [x] **P2.C Per-placement variation** — sprite cache key gains a variant
  index (3 variants per def×theme); the variant seeds every rng roll during
  painting (shell stains, plank joints, shelf books, prop chances) so no
  painter changes were needed. A placement picks its variant by hashing its
  id — survives save/load for free; moved modules keep their variant; PNG
  overrides apply to all variants. Verified: adjacent identical libraries/
  bedrooms render visibly different (pixel-hash check).
- [x] **P2.E Performance pass** — measured first (Playwright probe + `?perf`
  query flag that records real draw() CPU cost on `window.__drawMs`, and
  `window.__spriteStats()` for canvas memory, which the JS heap hides).
  Findings on a 154-module stress base: draw cost was fine (2ms @ 60fps
  budget) but the sprite cache held 116MB of canvases, unbounded. Fixes:
  viewport culling (draw@default 2.0→0.9ms, and sprite generation became
  lazy — boot memory 116→59MB since offscreen rooms don't paint until
  scrolled into view); LRU byte budget (192MB) on the sprite cache so long
  restyling sessions can't grow without bound; environment world canvases
  (~20MB each) evict on switch instead of accumulating.
- [x] **P2.D Catalog & picker polish** — thumbnails render at 2× CSS size
  with progressive-halving downscale (area-average quality instead of
  nearest-neighbor mush); environment picker cards show a real rendered
  scene (structure + weather sample + dirt strip, cropped from the painters
  directly — the full world canvas is never materialized) instead of four
  color swatches.

## Phase P5 — Fidelity & feel pass (runs BEFORE P4.3–P4.5)

Fresh-eyes review: rooms are strong, but the world around them is flat and
the controls ask too much of small hands. Core game (grid, rooms, themes,
saves, challenges) stays untouched.

- [x] **V1 Grounding & lighting** — full-sharpness environment drawn in
  visible tiles (record the env's draw commands once, replay per 512px
  tile, LRU-capped; coarse cached image remains the zoomed-out fallback;
  photo export replays at poster resolution); layered dirt (wavy soil
  strata darkening with depth, topsoil, roots — a big root system under
  the treehouse — stones/boulders, bedrock cracks, conduits under the
  rooftop, fossils + coin stashes join the buried treasure); finer
  structure detail on all 8 (siding/shutters/flower boxes, log ends +
  fieldstone chimney + woodpile, surfboard + life ring, dome panels +
  dish, adobe + vigas + ladder…); surface styles (grass blades + flowers,
  sand ripples, snow drifts, rooftop gravel); soft dug-out shadow + jagged
  packed-soil rim around every room; lighting (room-corner occlusion, lamp
  light cones + floor pools, soil darkens at night while rooms leak warm
  light, structure windows light up); doorways redrawn as framed, lit
  openings with the floor running through. New shared rule
  `seamPassable` (doors only where floors meet; shafts enterable from any
  floor — residents climb/ride to reach upper doors). `?perf` gains
  `__setClock(s)` to inspect night.
- [x] **V2 Surface** — sky now drawn live (cheap) so two seamless,
  repeating parallax scenery strips can sit between sky and world (far +
  near, sliding at 0.3/0.55 of camera motion; atmospheric haze toward the
  sky color): rolling hills + neighbors' rooftops, misty pine ridges, leafy
  forest, snowy peaks, mesas + saguaros, ocean horizon + island + sailboat,
  far city skyline with beacons. World-locked props flank every structure
  (the cabin's promised pines, apple tree + picket fences + mailbox, beach
  umbrella + palm, snowy pines + snowman, saguaros + tumbleweed, bushes,
  rooftop vents, a second palm). The hatch is a real entrance: a propped-
  open lid + a timber-lined ladder shaft (render/entrance.ts) that drops
  to the first room built under it (core/grid: HATCH_COL, entranceTarget —
  tested), ending in rubble until you build there; its ladder continues
  down the target room's wall. Residents climb up to a surface node, stroll,
  pop inside the building's front door for a few seconds, and come back
  down (errand weights retuned so this is visible within a minute; verified
  via `?perf` `window.__agents()` sampling).
- [x] **V3 Feel** — `src/audio/sound.ts`: every sound synthesized with
  WebAudio oscillators + filtered noise (no files): landing thud, move,
  removal puff, gentle "nope", tap, elevator ding (on arrival, in view
  only), soft footsteps (only when zoomed in on visible walkers), rocket
  countdown + roar + steam hiss, a disco loop (kick/hat/bass/stabs) for
  the party, aquarium bubbles, trampoline boings, challenge fanfare.
  Context unlocks on the first gesture; 🔊/🔇 toggle persisted. Juice
  (`render/juice.ts`), driven by a per-frame placement diff in the
  renderer (bulk loads/undo of >3 changes and the first second stay
  quiet): landing dust + pop + tiny camera shake, move dust, removal poof
  with sparkles, a red wobbling ghost + "nope" where a drop didn't fit.
  Residents 25% bigger with a dark outline, two-frame walk/climb (planted
  + swung legs, swinging arms), shoes, hands, rosy cheeks. Verified by
  counting synthesized voices in-page (mute → zero) + mid-effect shots.
- [x] **V4 Controls & UI** — placement by tap-tap OR drag (both always
  work): tap a card/recent tile to arm it (gold highlight + "Tap a spot to
  place X ✕" banner, Esc disarms, mouse hover shows the ghost), tap the
  base to drop it; misses wobble red and stay armed. Top bar: Share/Photo/
  Save/Load/Start over folded into one "📁 Base ▾" menu — one row at
  1280px, a tidy two rows on phones. Camera: floating + / − / ⤢ (fit whole
  base) buttons and double-tap-a-room zoom, all smooth eased tweens
  (log-space zoom; any gesture cancels). First run: pulsing marching-ants
  "Drop a room here!" target under the hatch. Catalog: 60px thumbnails,
  8 icon category chips (All/Home/Fun/Sports/Stash/Halls/Spy/Decor)
  replacing the dropdown, persisted recently-used row. Verified in
  Chromium at 1280×800 and iPhone 13 (touch tap-tap, drag, invalid tap,
  Esc, double-tap, fit, menu, chips).
- [x] **V5 Room fidelity pass** — every room re-rendered through a layered
  sprite pipeline: theme-built wall/floor shells (`shells.ts`: tech panels +
  light channel, fantasy stone blocks + timber, realistic board-formed
  concrete + I-beam, glam tufted diamonds + marble, cozy wainscot + planks);
  props painted on their own layer, then auto-bevelled + outlined
  (`finish.ts`), cast onto the wall with a soft shadow and mirrored in glossy
  floors (glam/tech); halos go to a separate glow layer and register as real
  lights (smooth vignette + radial/pool lighting). Theme wall dressing fills
  empty wall space (`dressing.ts`, no repeats). Rewrites of the weakest
  rooms: lava, VR, arcade, gaming den, greenhouse, chill, bathroom,
  classroom, dining, nerf, trampoline, pet store, game room (foosball at
  2-wide), command, garage (off-road truck); field sports get GO TEAM!
  murals + players. New kit helpers `pixelText` (3×5 sign font) and
  `figure` (kid NPCs). Perf: sprite generation ~10× costlier, so new
  sprites are built under a 12 ms/frame budget (stand-in shell until
  ready) and catalog thumbs load lazily; zoomed-out sprites draw smoothed
  (`?nosmooth` to compare). Steady-state draw ~2.5 ms/frame.

## Phase P4 — Play value (toys, prompts, audiences — no economy; that's P6)

- [x] **P4.0 Structural realism (prerequisite)** — stacked rooms do NOT
  connect vertically: no floor hatches between two regular rooms, and
  residents may only change floors through a vertical connector
  (elevator / stairs / ladder) touching both. Side-by-side doorways stay.
  (`VERTICAL_KINDS` moved to core/catalog; renderer + agent graph share it.)
- [x] **P4.1 Interactive props** — tap a room and it pokes back
  (`render/reactions.ts`, triggered from the tap-select path; one-shot
  world-space overlays, no state, no save impact): silo → test-fire
  (countdown strobes + 3-2-1 lamps, engine flame, billowing steam, TEST-OK
  confetti); disco ball → 8s dance party (orbiting color spots, flashing
  ball, and every resident bounces + waves via agents.startParty); aquarium
  → feeding time (flakes rain, fish dart up); trampoline → bounce show
  (flying balls, star pops at apex). `?perf` also exposes `__reactions`.
- [x] **P4.2 Blueprint challenges** — 10 optional prompt cards
  (`content/challenges.json`, validated; ids are public/stable) checked by
  a pure evaluator (`core/challenges.ts`, tested): hasKind / adjacentKinds /
  allSameTheme / floors / min-maxRooms / connected (connectivity follows the
  P4.0 solid-floors rule). 🎯 top-bar panel shows live ✓/○ per condition;
  completing a card auto-stamps a permanent badge (toast + gold card).
  Save format v2 (v1 migrates; badges stripped from share codes).
- [x] **G Getting Around** (runs before P4.3) — residents must be able to
  reach every room, and the routes must look like one real structure.
  - [x] **G1 One shaft, one car** — stacked elevator segments form one shaft
    (`core/grid elevatorShafts`, tested) with one live cab
    (`render/elevators.ts`): eases between stops, glass doors slide open,
    picks up stops in its direction of travel. Residents call it, wait at the
    landing, board, ride and step out (agents.ts merges a shaft into one
    graph node; climbing into a shaft head catches the car down). Shaft
    sprite paints rails + hazard landing marks only; joints are patched by
    cloning the shaft's mid-row wall (also fixes ladder stacks); shafts skip
    the room vignette so segments match. Photo export parks each car at its
    bottom stop.
  - [x] **G2 Auto-connect** — `core/routes.ts` (tested): reachability from
    the base's anchor (room under the hatch, else the first room) using the
    shared seam rule, and `planConnection` — Dijkstra over empty cells
    (hallway vs shaft cells, turn + floor-hatch penalties so shafts stand
    BESIDE the rooms they serve) → hallway 3/2/1 runs, ladders for 1–2
    rows, stacked elevator segments for 3+ (one shaft, one car). Plans are
    verified (fit + reachable) before use. `connectRoom` places them in the
    room's theme as ONE undo step of their own. `input/autoConnect.ts`:
    after a room (not a connector) is placed and found stranded, digs a
    beat later (≤30 cells) with a "🚇 Dug a tunnel to your X · Undo" toast.
    "🚇 Auto-dig tunnels: On/Off" in the Base menu (per device, default
    on). Stranded rooms get a bobbing "No way in" tag (after a grace
    period) and a "🚇 Connect" button in the inspector (any length).
    Challenge room counts (min/max rooms, floors) now skip connectors.
  - [x] **G3 Hallway art + junctions** — hallways are built in BAYS (one
    per grid cell, aligned to cells so pieces tile): tech bulkhead corridor
    (ribs, ceiling light panels, conduit, holo chevrons, floor LED), fantasy
    mine tunnel (timber frames, torches, cobwebs, red runner), realistic
    service tunnel (cable tray, pipe run, caged bulbs, hazard edge, EXIT sign,
    extinguisher), cozy hall (coat hooks, side table + lamp, plants), glam
    gallery (marble pilasters, gold-framed portraits with picture lights,
    velvet ropes, red carpet). Hallway↔hallway joints render OPEN (end walls
    covered by each piece's inner strip) — one continuous corridor. Rooms
    beside an elevator landing get a call-button plate by the door. Sign
    font gains X.
- [x] **G4 Controls polish** (playtest feedback) — wheel / trackpad swipe now
  PANS (getting around is always pan); zoom is explicit: pinch, + / − / ⤢,
  or the 🔍 zoom-mode toggle (default off; wheel zooms + double-tap glide).
  Auto-dig moved out of the Base menu to an always-visible on/off switch at
  the canvas's top-left.
- [x] **G5 Central shaft** — the entrance under the surface hatch is now
  the base's permanent MAIN ELEVATOR (`core/coreShaft.ts`, tested): derived
  from the placements (never saved, never placed or deleted), it runs down
  `HATCH_COL` from the surface to the floor of the deepest room, growing and
  shrinking automatically (3/2-row elevator segments with reserved `__core…`
  ids, first room's theme). `withCore()` adds it wherever routes are
  reasoned about — reachability/auto-dig (it's the anchor; the planner never
  digs through its column), the "connected" challenge, residents (ride the
  car down from the house; the car keeps one name as the shaft grows), the
  renderer and photo export — so every room beside it gets a landing door +
  call panel and auto-dig only needs a short hallway to it. `canPlace`
  rejects rooms over `HATCH_COL` (ghost shows red). Old saves with a room in
  that column: the shaft stops on top of it (or, within 2 rows of the
  surface, the old entrance ladder stays). The "drop a room here" target sits
  beside the shaft. No save change.
- [x] **P4.3 Secret-base secrets** — split in two:
  - [x] **P4.3a Secret connectors** — two new kinds. `secretdoor` (1×1): the
    sprite is a wall-to-wall bookcase in every theme's own style with no
    doorways beside it; it swings open on a hinge when a resident (or pet)
    comes through, showing the passage and doors, then shuts
    (`render/secrets.ts`). Shut in thumbnails and the photo export.
    `firepole` (1×2, 1×3, stackable): one-way DOWN. `core/passages.ts`
    (tested) is the directed passage graph used by routes AND residents. A
    pole is a shortcut, never a room's only connection: "No way out" tag +
    Connect button dig the way back, and nobody slides where they couldn't
    return from. Routing is weighted (poles quick, elevators slower) and
    residents sometimes slide just for fun.
  - [x] **P4.3b Digging & collecting** — 26 treasures
    (`content/treasures.json`: 18 found anywhere + 1 special per
    environment), each buried at a spot dealt from the save's `digSeed`
    (`core/treasures.ts`, tested), rarer ones deeper. Dig by tapping a lump
    three times or by building on top (`input/digging.ts`). `museum` kind:
    glass cases fill with finds, live. Base-o-pedia (📖, `ui/Book.tsx`):
    silhouettes + where-to-look hints until found, then a true fact.
    `periscope` kind: tube up to the lawn, round screen showing the real
    surface, tap = sonar ping that lights up buried treasure. Save format v3
    (`treasures`, `digSeed`; v1/v2 migrate). Finds and badges are the
    player's: kept through undo and when opening a friend's share link. Two
    new challenge cards. Lookalike loot removed from the painted dirt.
- [x] **P4.4 Resident life** (pulled ahead of P4.3) — residents go places
  for a reason. `core/activities.ts` (tested): every room kind → an
  activity (sleep / sit / watch / swim / bounce / use / play) with appeal +
  duration (a test makes new kinds declare one); weighted destination pick
  (closer rooms favoured; at bedtime only free beds), BFS `nextHop` routing.
  Painters mark ACTIVITY SPOTS while painting (`render/spots.ts`: beds,
  couches, beanbags, theater seats, pool water, trampoline beds), cached with
  the sprite. Residents route hop by hop (doors, hatches, elevator rides),
  claim a free slot (residents en route count as taken) and act it out:
  tucked under the blanket with rising Zzz (until dawn), seated side-on
  (couch-mates face each other), swimming laps head-and-shoulders above the
  water, bouncing, tinkering, running drills. No free bed → night owl. Disco
  wakes everyone. Pets: each pet store (max 2) adopts a dog, then a cat, that
  trails its owner (carried up ladders, rides the lift, sleeps at the foot of
  the bed, waits on the pool deck). The core-shaft car got quicker (640 px/s,
  shorter holds) now that errands lean on it.
- [x] **P4.5 Visitors & events** — something happens every couple of minutes
  (`core/visitors.ts` decides, tested; `render/events.ts` runs it; chips and
  cards in `ui/Events.tsx`; words in `content/visitors.json`):
  - *Inspector*: walks in, tours up to 4 rooms over the residents' own graph,
    never finds anything behind a bookcase door (spies put on false noses),
    leaves a report card: four star scores, notes, and a wish with a
    "Build it" button.
  - *Delivery drone*: parachutes in a crate; tap to open. Brings one of four
    gift-only decor kinds (`"gift": true`), which then stay in the catalog;
    after those, any decor.
  - *Meteor shower*: early in the night; half the residents come up to watch;
    tap the sky to make a wish.
  - *Lost dog*: needs a reachable pet store; tap it and it runs home and lives
    there for good (4 dogs).
  Save format v4 adds `dogs` and `gifts` (progress, like badges). Old-version
  migrations dropped: missing fields just get defaults.

## Phase P6 — Adventure mode (gems, delivery, power, newcomers)

Design, rules and starting numbers: `docs/design/adventure.md`. Creative mode
stays exactly as it is. Economy logic lives in `core/economy.ts` (DOM-free,
tested); residents only report "picked up" and "delivered" to it.

- [x] **P6.1 Two modes** — start screen asks Creative or Adventure
  (`ui/StartScreen.tsx`); each has its own save slot (`persistence/slots.ts`,
  tested; an older base is the Creative one); switch any time from the Base
  menu. Share links open in Creative; files open in their own mode; either asks
  before replacing the other base. Adventure (`core/adventure.ts`,
  `content/adventure.json`) starts with the shaft, a vault, 7 rooms, all
  connectors and decorations; `isAvailable` decides what can be built (catalog,
  placing, inspector wishes). No challenge cards or place switcher there. Save
  format v5 adds `mode`. Labelled a sneak peek until gems arrive (drop the
  `note` in `ui/modes.ts`).
- [x] **P6.2 Rooms that earn** — the purse is never stored: it's everything
  ever earned minus what's built (`core/economy.ts`), so remove, shrink and undo
  always refund in full (tested over 3,000 random steps). Prices and pay are per
  cell in `content/adventure.json`; copies pay half; decorations and connectors
  are free. Finishing a visit leaves gems on the room's floor (`render/gems.ts`);
  a tap collects them (`input/gems.ts`). 10 loose lumps start you off, 5 of them
  by the elevator. Cards fill up as you save, then glow. The last vault stays.
  A new room is tried out right away: first gem in about 15 s (24 at worst;
  was up to 2 min). Building no longer interrupts visits elsewhere.
  Measured in the running code: 3 gems a minute with one room, 12 with four, 17
  with six, 25 with eleven big ones (if every pile is collected).
- [x] **P6.3 Delivery & mines** — residents carry piles to the nearest vault
  over the real route (`core/hauling.ts` decides, `render/agents.ts` walks):
  gems held overhead, or in the wheelbarrow (💎15, carries 10 instead of 5, a
  card in the catalog). Gems in hand are saved as collected. Three sparkly seams
  per base (`core/mines.ts`); the new 2×1 Gem Mine only goes on one and digs 2 a
  minute until its pile is full (gold number). Tunnels go around seams.
  Measured, nobody tapping: same crew of 4, vault close by 12.5 gems a minute,
  down a 10-cell hallway 6.5 (8.4 with the wheelbarrow). A crowd of 16 in a deep
  base makes twice what 8 do, so no jam. Tall shafts got an express car: 12.5 →
  17 with 8 residents, 25 → 32 with 16.
  Free hallways no longer bring extra residents in Adventure.
  *For P6.6:* a second, deeper vault made no difference in a 14-row base (31 vs
  32): waiting for the car costs more than the ride. A second shaft may matter
  more; re-measure when depths open.
- [x] **P6.4 Newcomers** — six people (`content/newcomers.json`), two at the hatch
  at a time. Pick one; a bar shows their three picture wishes, which fill up as
  you save and tick when true. Tapping a wish hands you the room. All three true:
  they move in (confetti, everyone dances), bring 1–2 rooms (11 in all, tagged
  New! and listed first), and get a Friends page in the book.
  Adventure's crew is now one resident + everyone who moved in, not one per two
  rooms; Creative's cap went 8 → 16 (at most 1–2 ms a frame more).
  Tapping beside something now slides a wide room over to fit.
  Bots in the real game code, clock run fast: first friend after 1 min (2½ for a
  slow player), second after 2–6, all six in 12–19. Real kids will be slower.
  Longest wait without ever tapping a pile: usually 2–3 min, once 4½, when Pip is
  picked first. *Watch this in the playtest.* "No instructions" is only tested by
  bots so far; the playtest is the real check.
- [ ] **Playtest stop** — a kid or two plays P6.1–P6.4. Watch whether they
  start on the next newcomer without being asked. Adjust before going on.
  *First feedback (owner): feels great, but "had to figure out a lot", and the UI
  is too busy with a sidebar that's too big. Hence U1–U3, before P6.5.*
- [x] **U1 Build bar** — the sidebar became one row of picture tiles along the
  bottom (`ui/BuildBar.tsx`). Tap a picture, tap the dirt, or drag it up. Size
  and style turn up once something is picked. No search, sort, rarity or
  recents. Tabs: Rooms / Halls / Decor in Adventure; Home / Fun / Sports /
  Secret / Halls / Decor in Creative. Wishes moved to the top left, auto-dig to
  the bar. *The base now gets 76% of the screen on a computer (was 69%) and 66%
  on a phone (was 38%); the rest of the way to 80% is the top bar, U2. Any room
  takes at most three taps. Checked on six screen sizes, touch and mouse.*
- [x] **U2 Quiet screen** — the top bar is gone; the base fills the window.
  Top left: gems and wishes. Top right: undo, book, menu (`ui/Hud.tsx`). Redo
  turns up only right after an undo. Name, place, sound, room names, zoom mode,
  share, photo, files, the other mode and start over are in one menu
  (`ui/Menu.tsx`). Challenges are a page in the book. The + and − buttons are
  gone (pinch, or the + and − keys); ⤢ stays. All pop-ups share one queue and
  one spot (`ui/messages.tsx`). Building no longer opens the new room's panel in
  Creative either (tap the room for it); on a phone the leftover click used to
  land on its size buttons. *The base gets 84% of a computer screen (was
  69% before U1) and 82% of a phone (was 38%).*
- [ ] **U3 Guide** — a spy guide with big words, a spotlight and a
  pointing hand. Teaches by doing: gems → kitchen → place it → grab the pile →
  pick a newcomer → grant a wish. Later lessons turn up the first time they
  matter (mines, treasure, wheelbarrow, dragging rooms, visitors). Short version
  for Creative. Skippable, replayable from the menu.
  *Done when: someone who has never seen it gets a friend moved in without help.*
- [ ] **P6.5 Power** — generators with sockets (hamster wheel first), napping
  rooms, socket counter; Easy-going / Clever planner setting.
- [ ] **P6.6 Going deeper** — hard rock and the drill, four depths, richer
  mines, room stars, good-neighbor bonuses, minecart, gem tube, the other 18
  newcomers; retune with `scripts/economy-sim.mjs`.
- [ ] **P6.7 Missions & visitors** — send residents out from the garage, race
  garage and silo, see them leave and come back with a haul; small thank-you
  gems from the drone, inspector and dogs.
- [ ] **P6.8 The long game** — rocket-launch ending; then a new base in another
  environment, each with one twist; people you've met stay in the book.

## Phase P3 — Life

- [x] L. Characters walking between rooms — shipped as P1.2 inhabitants
  (walk floors, use doorways, climb shafts).
- [x] M. Ambient animation + day/night — day/night shipped in P1.3; ambient
  animation shipped as P2.A.

---

**Conventions for whoever picks this up:**
- Branch: `claude/secret-base-builder-2veuqh`. Commit per chunk, message
  `Chunk X: <summary>`.
- Respect the layering rule in ARCHITECTURE.md (`core` is DOM-free).
- Content ids are public/stable once committed — never rename, only add.
- After content edits run `npm run validate:content`; after core edits run
  `npm test`.
