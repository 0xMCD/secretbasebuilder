# Adventure mode — design

The second way to play. **Creative** is the game as it was: every room, free,
no goals. **Adventure** is a separate base you grow from a hole in the ground.
Status and build order: `docs/PLAN.md` → Phase P6.

**In one line:** dig up gems, get them home, build what newcomers dream of, and
dig deeper.

## The loop
1. Two **newcomers** wait at the hatch. Each shows three picture wishes (a bed,
   a fish, something bouncy). Pick one.
2. **Mine** gems from sparkly seams in the dirt.
3. Your crew **carries** them home to the vault. Now they're yours to spend.
4. Buy the wished-for rooms, one at a time.
5. The newcomer **moves in for good**, joins the carrying crew, and brings new
   rooms to the catalog.
6. Save up for the **drill**: break through to the next depth, where gems are
   worth more. Repeat until the rocket launches.

## Gems: only from digging
- **Seams** are visible patches in the dirt, dealt from `digSeed`. A **mine**
  built on one digs forever; it never runs dry.
- Mined gems pile up AT the mine. A full pile just pauses that mine.
- Gems count only once delivered. That is the heart of the mode: a good route
  is worth real money.
- Loose **lumps** near the surface pop straight into the purse when tapped, so
  a new base can always get going, and nobody can be stuck with nothing.
- Drone gifts, report cards, dogs and treasures stay in Adventure as surprises.
  They never pay gems.

## Delivery
Residents carry gems between their other errands, over the real doors, halls
and elevators. Ways to do better, roughly in the order you meet them:

| Improvement | What it does |
|---|---|
| Shorter route | Free! Move the mine's hallway, add a shaft or a fire pole |
| More crew | Every newcomer who moves in can carry |
| Second vault | Gems go to the nearest vault, so dig one in deeper |
| Wheelbarrow → minecart → gem tube | Each doubles what one trip carries |

## Power: a limit, not a fuel
- A generator has **sockets**; a room, a mine or a mine upgrade fills one.
  Connectors and vaults need none.
- Nothing drains. Too few sockets → the newest rooms **nap** (dim, flashlights,
  no activity) until there's a free socket. Nothing is lost.
- Generators grow with depth: hamster wheel (4), water wheel (8), steam engine
  (12), glowing core (20).

## Depths
The existing three soil layers become four, separated by a band of hard rock
that only the next drill opens. Each has its own gem colour, worth 1, 2, 4
and 8.

## Newcomers
- 24 of them, 6 per depth; always a choice of two; swap freely, no deadline.
- Each has a name, a look, three picture wishes and 1–2 rooms they bring. The
  40 rooms that aren't vaults, mines or connectors are: about 6 to start with,
  the rest brought by newcomers.
- Wishes reuse the challenge conditions (has a kind, next to, how deep), so any
  layout that fits is right.
- They never leave, get sad, or get worse.

## The long game
- Launching the rocket is the ending: a proper show, then keep playing.
- Then start a new base in **another environment** (there are 8), each with one
  twist, while the people you've met stay in the book. Finished bases are kept.

## Kind rules (don't break these)
- Nothing is destroyed, taken away, or lost by stopping. Nothing happens while
  the game is closed: no "while you were gone", no streaks, no timers.
- Removing or undoing a building gives back its **full** price, so prices are
  fixed per building and never creep up. Moving is free. Auto-dig is free.
- One purse. No second currency, no selling, no random paid boxes.
- Barely any reading: wishes are pictures, and a card **fills up like a jar**
  as you save, then glows when you can afford it. The number is there for kids
  who like numbers.
- Two switchable settings: *Easy-going* (cheaper, sockets never run out) and
  *Clever planner* (as below).
- Creative never locks anything.

## Starting numbers
From `scripts/economy-sim.mjs` (`node scripts/economy-sim.mjs`), a pacing model
using the game's walking and elevator speeds. Goal: most purchases need under a
minute of saving, the longest about two, and income keeps climbing.

| Depth | Room | Mine | Generator | Drill | Income by the end |
|---|---|---|---|---|---|
| 1 | 3–6 | 19 | 25 | – | 45 a minute |
| 2 | 150–300 | 40 | 50 | 100 | 200 |
| 3 | 700–1,400 | 65 | 75 | 190 | 750 |
| 4 | 2,050–4,050 | 140 | 170 | 420 | 1,600 |

| Player | One base takes | Longest wait |
|---|---|---|
| Typical | about 2 hours | 2 min |
| Slow (half the attention, no tapping) | about 5 hours | 6 min |
| Sprawling base (mines twice as far) | about 2.3 hours | 2.5 min |
| Never improves delivery | about 4 hours | 7 min |

What the model leaves out, so check it in the real game:
- **Queues for the elevator.** Every carrier shares the main shaft. A second
  vault or shaft should fix it, which is a nice puzzle, but not if it bites early.
- **The jump from depth 1 to 2** (rooms go from 6 to 150) is too steep to feel
  good; smooth it in P6.6.
- Crew is counted up to 16 carriers. The game shows 8 residents today.
