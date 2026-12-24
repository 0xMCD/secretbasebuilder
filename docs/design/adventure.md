# Adventure mode — design

The second way to play. **Creative** is the game as it was: every room, free,
no goals. **Adventure** is a separate base you grow from a hole in the ground.
Status and build order: `docs/PLAN.md` → Phase P6.

**In one line:** build rooms people love, collect the gems they leave behind,
build what newcomers dream of, and dig deeper.

## The loop
1. Two **newcomers** wait at the hatch. Each shows three picture wishes (a bed,
   a fish, something bouncy). Pick one.
2. Residents enjoy your rooms and **leave gems** there. Mines and missions add
   more.
3. Your crew **carries** the gems home to the vault, or you tap a pile to grab
   it yourself. Now they're yours to spend.
4. Buy the wished-for rooms, one at a time.
5. The newcomer **moves in for good**: one more person enjoying rooms and
   carrying gems, and new rooms in the catalog.
6. Save up for the **drill**: break through to the next depth, where rooms and
   gems are worth more. Repeat until the rocket launches.

The snowball: more rooms → more residents → more visits → more gems → better
rooms.

## Where gems come from

| Source | How it pays | Share of income* |
|---|---|---|
| **Rooms** (main) | A resident finishes enjoying a room and leaves gems there | 50–70% |
| **Mines** | Built on a sparkly seam, they dig all the time and never run dry | 25–35% |
| **Missions** | Send residents out in the car or rocket; they return with a haul | about 10% |
| **Visitors** | Drone crate, the inspector's thank-you, a rescued dog | small surprises |

*In the pacing model, for a typical player. The missions share is an assumption.

**Rooms**
- Every resident visit pays, and both price and pay go by size: a 3-cell room
  costs and earns three times a 1-cell one. Deeper-depth rooms pay more (1, 4, 12, 30 gems),
  and each room can be upgraded twice (2 stars pays double, 3 stars triple).
- Residents like better rooms more, and like variety: a second copy of the same
  room pays half. Building *different* things is always the smart move.
- **Good neighbors** pay a little extra when side by side (kitchen + dining
  room, aquarium + bedroom). Pairs are found by trying, and kept in the book.
- A bed pays in the morning, so nights aren't empty.
- Decorations and styles never pay: decorating stays just for fun.
- A room nobody can reach earns nothing.

**Mines** stop when their pile is full, and start again once it's collected.
Loose **lumps** near the surface pop straight into the purse when tapped, so a
new base always gets going and nobody can be stuck with nothing.

**Missions** need a vehicle room (garage, race garage, rocket silo). You choose
when to send someone; they always come back, always with something. A resident
who is out isn't enjoying rooms or carrying, which is the cost.

**Visitors** pay a small flat amount. The inspector's never depends on the
grade, so nobody has to build for a score.

## Delivery: one system for every source
Gems pile up where they're earned. Residents carry them to the nearest vault
between their other errands, over the real doors, halls and elevators. Ways to
do better, roughly in the order you meet them:

| Improvement | What it does |
|---|---|
| Shorter route | Free! Move a hallway or a room |
| More crew | Every newcomer who moves in carries too |
| Second shaft or fire pole | Less waiting for the elevator, so more visits as well |
| Second vault | Gems go to the nearest vault, so dig one in deeper |
| Wheelbarrow → minecart → gem tube | Each doubles what one trip carries |

## Power: a limit, not a fuel
- A generator has **sockets**; a room, a mine or a mine upgrade fills one.
  Connectors and vaults need none.
- Nothing drains. Too few sockets → some rooms **nap** (dim, flashlights,
  no visits, no gems; you choose which) until there's a free socket. Nothing is lost.
- Generators grow with depth: hamster wheel (4), water wheel (8), steam engine
  (12), glowing core (20).

## Depths
The existing three soil layers become four, separated by a band of hard rock
that only the next drill opens. Each has its own gem colour, better mines, and
a grander set of rooms.

## Newcomers
- 24 of them, 6 per depth; always a choice of two; swap freely, no deadline.
- Each has a name, a look, three picture wishes and 1–2 rooms they bring. The
  40 rooms that aren't vaults, mines or connectors are: about 6 to start with,
  the rest brought by newcomers.
- Wishes reuse the challenge conditions (has a kind, next to, how deep), so any
  layout that fits is right.
- They never leave, get sad, or get worse.
- Built so far: the first 6, bringing 11 rooms (23 left for the other 18, so many
  will bring one room, or a decoration or tool).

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
- Piles never spoil or vanish, and a forgotten pile is never a problem.
- Barely any reading: wishes are pictures, and a card **fills up like a jar**
  as you save, then glows when you can afford it. The number is there for kids
  who like numbers.
- Two switchable settings: *Easy-going* (cheaper, sockets never run out) and
  *Clever planner* (as below).
- Creative never locks anything.

## Starting numbers
From `scripts/economy-sim.mjs` (`node scripts/economy-sim.mjs`). It uses how
often residents really visit rooms, measured in the running game: about 2 visits
a minute each in a small base, 1.3 in a deep one, where 29% of their time goes
on the elevator.

| Depth | Room | A visit pays | Mine | Generator | Drill | Income by the end |
|---|---|---|---|---|---|---|
| 1 | 3–12 | 1 | 3 | 5 | – | 14 a minute |
| 2 | 20–80 | 4 | 15 | 25 | 30 | 70 |
| 3 | 90–200 | 12 | 70 | 100 | 150 | 190 |
| 4 | 220–400 | 30 | 220 | 300 | 400 | 300 |

| Player | One base takes | Longest wait |
|---|---|---|
| Typical | about 1¾ hours | 2 min |
| Slow (half the attention) | about 4½ hours | 8 min, near the end |
| Sprawling base (rooms twice as far out) | about 2¾ hours | 4 min |
| Never improves delivery or shafts | about 3½ hours | 6 min |
| Never digs a mine | about 2¾ hours | 4 min |

So every source helps, better delivery halves the time, and skipping any one
thing slows you down without stopping you.

What the model leaves out, so check it in the real game:
- **Carriers crowding the elevator.** The measurement had 8 residents and nobody
  carrying gems. The plan has up to 16.
- **Missions** are a flat 12–30% on top of the rest, not a real simulation.
- **Good neighbors, second copies and tapping piles** aren't counted.
- The slow player's last-depth waits are too long; *Easy-going* should fix that.
