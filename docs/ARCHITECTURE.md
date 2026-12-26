# Architecture

How the code is organized and the contracts between layers. Read
[`docs/design/gdd.json`](design/gdd.json) first for design intent.

## Stack

- **Vite + TypeScript + React 18** for the app shell and all UI chrome.
- **Hand-rolled Canvas2D renderer** for the base view (no game engine).
  Pixel-crisp via `imageSmoothingEnabled = false` and integer art coordinates.
- **No state library**: a tiny custom store (`src/core/store.ts`) with
  `getState / setState / subscribe`, bridged to React with
  `useSyncExternalStore`. The renderer subscribes directly — it never goes
  through React.
- **Pointer Events everywhere** (mouse + touch unified). No HTML5 drag-and-drop
  (it doesn't work on touch).

## Directory map

```
docs/                      Design + planning (this folder)
scripts/validate-content.mjs   Content manifest validation (npm run validate:content)
public/art/                Final-art drop zone (see Art pipeline)
src/
  content/                 DATA: modules.json, themes.json, environments.json
  core/                    Pure logic, no DOM: types, grid, catalog, state, undo
  persistence/             save format, two autosave slots (one per mode), share links
  render/                  Canvas renderer, camera, sprite cache
  render/procedural/       Placeholder pixel-art generators (palette + furniture)
  input/                   Pointer handling: pan/zoom/drag-drop/move
  ui/                      React components (hud, menu, messages, build bar, book)
```

### Layering rule

`core` imports nothing from `render`/`ui`/`input`. `render` imports `core` but
not `ui`. `ui` talks to everything through the store and controller functions.
Content JSON is only parsed in `core/catalog.ts` — everyone else consumes typed
objects.

## Key contracts

### Grid & coordinates (`core/grid.ts`)

Fixed world: `COLS=48`, `ROWS=26`, `GROUND_ROW=6`. Cells are square,
`ART_CELL=64` art pixels. `y` grows downward. Buildable region is
`y >= GROUND_ROW`. All placement math (bounds, overlap, edge adjacency) lives
here as pure functions and is unit-tested.

### Catalog (`core/catalog.ts`)

Loads `modules.json` kinds and expands `kinds × sizes` into `ModuleDef`s with
id `` `${kindId}_${w}x${h}` ``. Def ids and theme ids are **stable public
identifiers** — they appear in save files. Never rename a published id;
deprecate instead.

### Store & actions (`core/store.ts`, `core/actions.ts`)

Single `GameState`: `{ baseName, environmentId, placements, overlayOn,
activeTheme, selection }`. Mutations go through action functions (place, move,
remove, `setPlacementTheme`, `resizePlacement`, clear, environment/name) which
snapshot into the undo stack (`core/undo.ts`) and trigger a debounced autosave.
React components and the renderer both subscribe. The selection inspector
(`ui/Inspector.tsx`) is the UI for the per-placement actions.

### Two modes, two slots (`core/adventure.ts`, `persistence/slots.ts`)

`GameState.mode` is `creative` or `adventure`. Each mode has one autosave slot;
only the open base is in the store. `switchMode` writes it, then loads the other
slot or goes to the start screen. `isAvailable(kind, state)` is the one rule for
what the player can build now: the catalog, `placeModule` and the inspector's
wishes all use it. Anything that keeps live, unsaved state about a base must
reset when the mode changes (events do; React panels are keyed by mode).

### Gems (`core/economy.ts`)

Adventure's purse is derived: `gems(s) = earned - spent(s)` (placements + tools). Never
store or adjust it. Collecting adds to `earned`; building only changes
`placements`, so every refund is automatic. `piles` (by placement id) are gems
not collected yet; anything that removes rooms must run `settle()` so their
piles reach the purse. `leaveGems` / `collectPile` / `collectLumps` are the only
ways in, and aren't undoable. Residents move gems pile → `carrying` →
`earned` (`takeGems`, `deliverGems`); saving counts `carrying` as earned.
Anything the player buys must be in the undo snapshot, or undo could overdraw. `canAfford` guards placing and resizing; `canBuildAt` (`core/mines.ts`) is
`canPlace` plus "mines go on seams" and is what the UI and ghost must ask.

**Newcomers** (`core/newcomers.ts`): `waiting()` derives who's at the hatch from
`friends` (moved in, never undone), so a wish must never need a room nobody has
brought yet; `newcomers.test.ts` walks every possible order to prove there are
always two to choose from. `render/newcomers.ts` runs the show and calls
`moveIn()`; `render/looks.ts` draws what they wear; `ui/Newcomers.tsx` is the wish
bar, chooser, celebration card and Friends page.

### Save format (`persistence/save.ts`)

```json
{ "version": 8, "mode": "creative", "baseName": "...", "environmentId": "suburban",
  "placements": [{ "id": "p1", "defId": "bedroom_3x1", "theme": "tech", "x": 10, "y": 8 }],
  "completedChallenges": ["spy-starter"], "treasures": ["old-coin"], "digSeed": 12345,
  "dogs": ["biscuit"], "gifts": ["goldduck"],
  "earned": 40, "piles": { "p1": 3 }, "lumps": [0, 2], "tools": ["wheelbarrow"], "friends": ["nana"], "wishing": "pip" }
```
`completedChallenges`, `treasures` (oldest first), `digSeed` (deals where
everything is buried), `dogs` and `gifts` are the player's progress: kept
through undo and when opening a shared base, stripped from share codes.
Missing fields get defaults.
Versioned. Old saves need not keep working: migrating is optional, but loaders
must reject what they cannot read gracefully (start screen, never a crash). Import skips unknown
`defId`/`theme` values and reports the skipped count.

### Sprite pipeline (`render/sprites.ts` + `render/procedural/`)

Sprite key = `` `${kindId}_${w}x${h}_${themeId}` ``. Resolution order:

1. If the key is listed in `public/art/art-manifest.json`, load
   `public/art/modules/<key>.png` (must be exactly `w*256 × h*256` px).
2. Otherwise generate a deterministic procedural placeholder into an offscreen
   canvas and cache it.

**Procedural art is the final art** (playtest decision). The PNG-override
pipeline stays supported for one-off hero assets: drop PNGs in
`public/art/modules/`, run `npm run scan:art`, reload.

**Room sprite composition (`procedural/moduleSprite.ts`):**
1. `drawShell` (`shells.ts`) — theme-built walls/ceiling/floor, + room shading.
2. Props layer (transparent): `themeFlavor` → kind painter → `dressWalls`
   (`dressing.ts`). While painting, `halo()` draws into a separate glow layer
   and registers a `Light` (`kit.ts` `beginLights`/`endLights`).
3. `finishProps` (`finish.ts`) bevels + outlines every opaque prop shape,
   `castWallShadow` drops a soft shadow, `floorReflection` mirrors props in
   glossy floors; props composite onto the shell.
4. `applyLighting` — vignette + 'screen' radial lights and floor pools; then
   the glow layer is screened on top. Decor sprites get `finishProps` only.
Painters only draw flat shapes — depth/outline/light come from this pass.
Generation is costly (~10ms/sprite), so the renderer builds uncached sprites
under a per-frame budget (`getSpriteBudgeted`, stand-in shell until ready).

**Elevator cabs (`render/elevators.ts`):** one live cab per shaft (stacked
elevator segments, `core/grid elevatorShafts`), drawn around the residents
(`drawCarsBack` → agents → `drawCarsFront`) so riders stand inside it. The
agent graph merges each shaft into one node keyed by its bottom segment
(the core shaft's is always `__core`, so its car survives the shaft growing).

**Core shaft (`core/coreShaft.ts`):** the base's permanent main elevator,
DERIVED from the placements (never saved): elevator segments with reserved
`__core…` ids down `HATCH_COL` from `GROUND_ROW` to the deepest room's floor
(stopping on any old-save room in that column). Anything that reasons about
routes uses `withCore(placements)` — routes.ts does it itself; the renderer
(`roomsWithCore`), photo export and agent graph get it from the renderer.
Player-facing code (store, selection, saves) never sees it. `canPlace`
keeps rooms out of `HATCH_COL`.

**Routes & auto-connect (`core/routes.ts`, `input/autoConnect.ts`):**
`reachableIds`/`strandedIds` (from the anchor — the core shaft — using `seamPassable`)
and `planConnection` (cheapest hallway/shaft pieces to join a stranded room,
verified before returning). `actions.connectRoom` applies a plan as its own
undo step; the input layer calls it after placements (auto-dig preference in
localStorage) and the inspector's Connect button calls it on demand.

**Activity spots (`render/spots.ts`) + resident life (`core/activities.ts`,
`render/agents.ts`):** painters mark furniture residents can use with
`spot(ctx, { kind, x, y, w, face })` (beds in `kit.bed`, couches in
`kit.couch`, beanbags, theater seats, pool water, trampoline beds) — mapped
through the current transform like FxHints and cached with the sprite
(`SpriteEntry.spots`; PNG overrides have none). `core/activities.ts` (pure,
tested) maps room kinds → activities, picks destinations (`chooseDestination`,
beds only at bedtime) and routes (`nextHop`, cheapest path over the agent graph's
links). agents.ts claims spot slots (`${node}:${spot}:${slot}`), reads spots
lazily (`peekSprite` while choosing, `getSprite` on arrival), draws the
poses, and runs pets. The renderer passes the day/night clock
(`nightAmount`) to `updateAgents`.

**Ambient animation (`render/fx.ts`):** painters emit `FxHint`s while they
paint (a `halo()` is also a breathing glow, a `wallScreen()` also flickers;
water/lava/fish/sparkle hints are hand-placed). Hints are cached with the
sprite and replayed by the renderer every frame, offset per placement id so
copies never animate in sync. PNG-override sprites drop their hints.

### Renderer (`render/renderer.ts`)

One `requestAnimationFrame` loop rendering **every frame** (weather and
placement pops are always animating).

**Environment (`render/environment.ts`):** the sky + sun/moon are drawn live
each frame (~16 rects), then two seamless repeating PARALLAX scenery strips
(far/near, cached per environment, sliding slower than the world), then the
recorded world layers. The static world layers (layered dirt +
roots/stones/bones, surface, props, structure, hatch lid) are
painted as plain rect fills in a 64px-per-cell logical space and RECORDED
once per environment into a display list. That list is replayed (a) into a
coarse whole-world canvas (~20MB) — the base layer and zoomed-out view;
(b) into 512px tiles at full ART_CELL sharpness for the visible region when
`zoom ≥ HI_RES_ZOOM` (LRU-capped at 64 tiles, ≤6 new per frame, refining
over the coarse layer); (c) through any transform for the photo export and
start-screen previews. Fine detail is authored at 0.25–0.75 logical px, so
it only resolves in (b)/(c). Rule: static env painters may only use
`fillStyle`, `globalAlpha` and `fillRect` — that's all the recorder captures.

**Grounding (`render/grounding.ts`):** before the rooms, every room gets a
soft occlusion shadow and a jagged packed-soil rim (it looks dug in, not
pasted on); after dark, a warm additive glow leaks from rooms into the soil.
Soft shapes are blurred once per room size into tiny cached masks.

**Treasure (`core/treasures.ts`, `input/digging.ts`, `render/treasures.ts`):**
`burials(seed)` places every catalog treasure deterministically (file order
matters: only append to `treasures.json`), so saves hold just the seed and the
finds. `startDigWatch` collects anything a room lands on; `digAt` handles
taps. Rendering is all live: lumps, holes, sonar and the find animation, plus
`drawDisplays`, which puts finds on the `display` spots museum painters mark.
Sprites: `procedural/treasures.ts` (96px, one painter per id).

**Visitors & events (`core/visitors.ts`, `render/events.ts`, `ui/Events.tsx`):**
the core picks the next event, the inspector's stops and the report; the render
side owns timing, props and taps (`tapEvent`, tried before anything else a tap
could mean). The inspector and lost dog are GUESTS in `render/agents.ts`: same
graph, elevators and doors as residents, but following `stops`. The inspector
routes over `publicLinks`, which leaves out bookcase doors. Live events are
never saved; only their rewards are. Try one with `?perf` and
`__event('inspector' | 'drone' | 'meteors' | 'dog')`.

**Periscope (`render/periscope.ts`):** the tube is drawn before rooms (rooms in
the way hide it); the screen crops the coarse environment canvas at the
painter's `lens` spot.

**Entrance (`render/entrance.ts`):** with the core shaft present the hatch
opens straight into it (the shaft is a regular elevator sprite + cab). Only
in old saves with a room within 2 rows of the surface in `HATCH_COL` does the
legacy ladder shaft from the hatch down to `entranceTarget()` draw, live; residents use it to reach a SURFACE node, stroll,
and pop into the structure's front door (doors are recorded with the env).

Draw order: sky → parallax scenery → environment (coarse + sharp tiles) →
animated weather → day/night pass (sky darkens, soil goes dark, structure
windows light up) → excavation rims → entrance shaft → night glow → module
sprites (new placements scale-pop for 200ms) → **connection seams** →
entrance opening → decor props → ambient fx overlays (`render/fx.ts`) →
inhabitants → reactions → ghost preview → selection outline → label overlay.

**Direction (`core/passages.ts`)** sits on top of passability: the directed
graph of who can go where, used by routes and residents alike. Modules are
one node each, except a fireman pole (`firepole`), which is one node per row
(`poleNode(id, row)`) linked downward only. "Connected" means a ROUND TRIP to
the anchor; `accessIssues` says whether a room has no way `in` or no way
`out`. Residents skip slides they couldn't return from.

**Bookcase doors (`render/secrets.ts`):** the `secretdoor` sprite is the shut
bookcase and `drawConnectors` leaves its seams solid, so static output keeps
the secret; `drawSecretDoors` swings it open live while `secretDoorInUse`.

**Passability (`core/grid.ts: seamPassable`)** is ONE rule shared by the seam
renderer, the resident graph and the challenge checker: side-by-side rooms
get a framed, lit doorway only where every regular room's floor meets the
seam's bottom row (vertical connectors can be entered from any floor they
span); stacked rooms have SOLID floors unless a vertical connector
(elevator/stairs/ladder, `VERTICAL_KINDS`) touches; stacked connectors merge
into one shaft.

### Sound & juice (`audio/sound.ts`, `render/juice.ts`)

All sound is synthesized (WebAudio oscillators + filtered noise), one lazily
created context unlocked on the first pointer gesture, persisted mute. The
renderer diffs placements each frame (`diffPlacements`): ≤3 adds/moves get
dust + thud (+ shake for adds), ≤3 removals get a poof — bulk changes and
the first second after load stay quiet. Residents emit footsteps/dings only
inside the visible rect. `core/` never touches audio.

### Input (`input/`)

A single pointer controller on the canvas plus custom drag initiation from
the build bar's tiles (`ui/BuildBar.tsx`). Gestures: drag empty space / one-finger swipe = pan; mouse
wheel / trackpad two-finger swipe = pan (shift = sideways); touch pinch and
trackpad pinch (ctrl+wheel) = zoom to pointer; drag a placed module = move
it; tap = select (+ tap reaction). ZOOM MODE (`input/zoomMode.ts`, a switch in
the ☰ menu, per-device, default off) makes the wheel zoom and enables
double-tap-a-room = glide in. All via Pointer Events + `setPointerCapture`.

Placement has TWO styles and both always work:
- **Drag** a tile up into the base — ghost preview follows the pointer once it
  travels past an 8px slop. Swiping along the row scrolls it instead.
- **Tap-tap**: a tap ARMS the tile (`input/armed.ts`; Esc/✕ to disarm) and the
  row becomes the picked panel (what to do, sizes, styles). The next canvas tap
  places it, footprint centered on the tapped cell like a drop. A bad spot
  wobbles red and stays armed; a good one disarms. Mouse/pen hovering
  shows the ghost while armed.

Arm on `click`, never on `pointerup`: arming swaps what's under the finger, and
on touch the click that follows would press whatever is there now. For the same
reason a drag from the picked panel only disarms once it ends, and the canvas
cancels its own touch clicks (`noClick` in `pointerController.ts`).

The base fills the whole window above the build bar; everything else floats
over it. `ui/Hud.tsx` has the top corners (gems and wishes left; undo, book and
menu right) and `ui/Menu.tsx` everything that isn't needed mid-build. `frameRect`
keeps the top corners and the bar's tabs (`TABS_H`) clear, and anything anchored
to the bottom of `.canvas-wrap` sits above the tabs.

### Messages (`ui/messages.tsx`)

One at a time, always in the same spot above the build bar. Post with
`say({ id, rank, ms, body })`; the highest `RANK` shows first and the rest wait
(or give up, if `stale`). Never render a toast of your own. What the slot shows,
in order: the answer to a tap (`notify`), the queue, what's going on outside
(news takes turns), the beginner's hint. While something is being placed the
build bar does the talking, so everything waits unless it's `whilePlacing`.

Camera moves from ⤢ (fit whole base), the + / − keys and double-tap are
animated tweens in the renderer (`animateCamera`, log-space zoom, ease-out);
any direct gesture cancels a tween. With an empty base the renderer draws a
pulsing "Drop a room here!" target under the hatch (`FIRST_TARGET`).

## Testing & validation

- `npm test` — vitest over `core/` (grid math, placement rules, undo,
  serialization round-trips).
- `npm run validate:content` — schema + referential checks over
  `src/content/*.json` (unique ids, sizes within limits, palette completeness).
  Run it after any content edit; CI-friendly (exits nonzero).

## Future hooks (do not remove)

- **Animation**: `SpriteEntry` is `{ image, frames?: HTMLCanvasElement[] }`.
- **Characters**: shared-edge adjacency already computed for connection seams
  doubles as the room-to-room walkability graph.
- **New themes/environments**: purely additive JSON + one painter function.
