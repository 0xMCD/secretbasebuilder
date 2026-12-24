# Secret Base Builder

2D side-cutaway secret-base sandbox for kids. Web app: Vite + TypeScript +
React (UI) + hand-rolled Canvas2D renderer (base view). No backend.

## Read these first, in order
1. `docs/design/gdd.json` — machine-readable design source of truth.
2. `docs/ARCHITECTURE.md` — layer contracts and directory map.
3. `docs/PLAN.md` — **live status board**; find the first unchecked chunk to
   know what to do next, and update it in the same commit as your work.

## Commands
- `npm run dev` — dev server
- `npm test` — vitest (core logic)
- `npm run validate:content` — validate `src/content/*.json` (run after any content edit)
- `npm run scan:art` — regenerate `art-manifest.json` from `public/art/modules/*.png`
- `npm run build` — typecheck + production build
- Perf/dev: open the app with `?perf` — `window.__drawMs` (per-frame draw
  cost ring buffer), `window.__spriteStats()` (sprite-cache canvas memory),
  `window.__setClock(60)` (jump the day/night clock; 60 = midnight),
  `window.__agents()` (residents + their room graph), `window.__crew(16)`
  (force the number of residents; null = normal),
  `window.__event('drone')` (or inspector / meteors / dog: make it happen now)

## Hard rules
- `src/core/` must stay DOM-free (pure logic; it's the tested layer).
- Old saves do NOT need to keep working (owner's call): content ids may be
  renamed or removed and the save format changed without migrations. Just
  bump the version, and make sure an unreadable save lands on the start
  screen instead of crashing.
- All sprite art is addressed by key `${kindId}_${w}x${h}_${themeId}`. Real
  PNGs in `public/art/modules/` (listed in `public/art/art-manifest.json`)
  override procedural placeholders. Never hardcode sprite pixel sizes —
  everything derives from `ART_CELL` (256px per grid cell; the environment
  layer is authored at 64px logical and upscaled — see render/environment.ts).
- Adding a module kind = edit `src/content/modules.json` + add a painter in
  `src/render/procedural/rooms{Home,Fun,Ops,Decor}.ts` (shared theme-aware
  props in `kit.ts`) + register it in `src/render/procedural/furniture.ts`.
  No engine changes. For Adventure, price it in `adventure.json` and have someone
  in `newcomers.json` bring it. Give the kind an activity in `src/core/activities.ts`
  (a test enforces it), an inspector comment in `src/content/visitors.json`
  (validate:content enforces it) and mark furniture residents use with `spot()`
  (`render/spots.ts`). Painters draw flat props only — shells, bevel/outline,
  shadows and lighting are added by the sprite pipeline (`moduleSprite.ts`,
  see ARCHITECTURE). Themes are CONSTRUCTION, not tint — shells, flavor props,
  and key furniture all switch on the theme id. Kinds with `layer: "decor"`
  are 1×1 transparent props placed INSIDE rooms (see gdd.json → decorLayer).
- Static environment painters (`render/environment.ts`) may only use
  `fillStyle`, `globalAlpha` and `fillRect` — they're recorded and replayed.
- Input is Pointer Events only (touch parity). No HTML5 drag-and-drop, no
  mouse-only events.

## Git
- Work on branch `claude/secret-base-builder-2veuqh`, commit per chunk
  (`Chunk X: <summary>`), push with `git push -u origin <branch>`.
