/**
 * All mutations to game state go through these functions. Undoable actions
 * call recordUndo() first; persistence auto-saves by subscribing to the store.
 */
import type { DefId, EnvironmentId, Mode, Placement, SaveFile, ThemeId } from './types';
import { getDef, getEnvironment, getTheme } from './catalog';
import { canBuildAt, digsPerMinute, openSeams, sizeAllowed } from './mines';
import { getState, initialState, resetState, setState } from './store';
import { recordUndo, resetUndo } from './undo';
import { planConnection } from './routes';
import { getTreasure, newDigSeed } from './treasures';
import { getDog, isGift } from './visitors';
import { isAvailable, startingRooms } from './adventure';
import { chosen, granted, waiting } from './newcomers';
import { canAfford, gems, isLastVault, LUMP_GEMS, looseLumps, pileAfterVisit, pileCap, settle, spent, TOOLS, worth } from './economy';

let uidCounter = 0;
function uid(): string {
  return `p${Date.now().toString(36)}_${(uidCounter++).toString(36)}`;
}

/** Places a module. Returns the new placement, or null if invalid (or, in
 * Adventure, too expensive). */
export function placeModule(
  defId: DefId,
  theme: ThemeId,
  x: number,
  y: number,
): Placement | null {
  const def = getDef(defId);
  if (!def || !getTheme(theme) || !isAvailable(def.kind, getState()) || !sizeAllowed(defId, getState().mode)) return null;
  const { placements } = getState();
  if (!canBuildAt(getState(), def, x, y) || !canAfford(getState(), defId)) return null;
  recordUndo();
  const placement: Placement = { id: uid(), defId, theme, x, y };
  setState({
    placements: [...placements, placement],
    // Adventure: watch somebody try it out, instead of a panel on top
    selectedId: getState().mode === 'adventure' ? null : placement.id,
  });
  return placement;
}

/**
 * Builds connector pieces (hallways / ladders / elevators, in the room's
 * theme) so residents can reach room `id` — ONE undo step of its own, so
 * "Undo" removes just the tunnel. Returns the new pieces, or null if the room
 * is already reachable or no route fits (within `maxCells`).
 */
export function connectRoom(id: string, maxCells = Infinity): Placement[] | null {
  const { placements } = getState();
  const room = placements.find((p) => p.id === id);
  if (!room) return null;
  // tunnels go around sparkly seams if they can
  const plan = planConnection(placements, id, maxCells, openSeams(getState())) ?? planConnection(placements, id, maxCells);
  if (!plan || plan.length === 0) return null;
  recordUndo();
  const pieces: Placement[] = plan.map((pc) => ({ id: uid(), defId: pc.defId, theme: room.theme, x: pc.x, y: pc.y }));
  setState({ placements: [...placements, ...pieces] });
  return pieces;
}

/** Moves an existing placement. Returns false if the target spot is invalid. */
export function moveModule(id: string, x: number, y: number): boolean {
  const { placements } = getState();
  const placement = placements.find((p) => p.id === id);
  if (!placement) return false;
  if (placement.x === x && placement.y === y) return true;
  const def = getDef(placement.defId);
  if (!def || !canBuildAt(getState(), def, x, y, id)) return false;
  recordUndo();
  setState({
    placements: placements.map((p) => (p.id === id ? { ...p, x, y } : p)),
  });
  return true;
}

export function removeModule(id: string): void {
  const { placements, selectedId } = getState();
  if (!placements.some((p) => p.id === id) || isLastVault(getState(), id)) return;
  recordUndo();
  const left = placements.filter((p) => p.id !== id);
  setState({
    placements: left,
    ...settle(getState(), left),
    selectedId: selectedId === id ? null : selectedId,
  });
}

/** Restyles one placed module (from the selection inspector). */
export function setPlacementTheme(id: string, themeId: ThemeId): void {
  if (!getTheme(themeId)) return;
  const { placements } = getState();
  const placement = placements.find((p) => p.id === id);
  if (!placement || placement.theme === themeId) return;
  recordUndo();
  setState({
    placements: placements.map((p) => (p.id === id ? { ...p, theme: themeId } : p)),
  });
}

/**
 * Swaps a placement to another size of the SAME kind, keeping its top-left
 * anchor. Returns false if the new footprint doesn't fit there (or, in
 * Adventure, the extra cells cost too much).
 */
export function resizePlacement(id: string, newDefId: DefId): boolean {
  const { placements } = getState();
  const placement = placements.find((p) => p.id === id);
  if (!placement) return false;
  if (placement.defId === newDefId) return true;
  const oldDef = getDef(placement.defId);
  const newDef = getDef(newDefId);
  if (!oldDef || !newDef || oldDef.kind !== newDef.kind) return false;
  if (!canBuildAt(getState(), newDef, placement.x, placement.y, id) || !sizeAllowed(newDefId, getState().mode)) return false;
  if (!canAfford(getState(), newDefId, placement.defId)) return false;
  recordUndo();
  setState({
    placements: placements.map((p) => (p.id === id ? { ...p, defId: newDefId } : p)),
  });
  return true;
}

export function clearBase(): void {
  if (getState().placements.length === 0) return;
  recordUndo();
  setState({ placements: [], ...settle(getState(), []), selectedId: null });
}

/**
 * Wipes everything and returns to the start screen (NOT undoable — the UI
 * must confirm first). persistence/slots deleteBase also clears its save.
 */
export function startOver(): void {
  resetUndo();
  resetState();
}

/** Start screen, straight to picking a place for a new base in this mode. */
export function startNew(mode: Mode): void {
  resetUndo();
  const fresh = initialState();
  const baseName = mode === 'adventure' ? 'My Adventure' : fresh.baseName;
  resetState({ ...fresh, mode, baseName, needsModePick: false });
}

/** Start screen: back to choosing a mode. */
export function backToModes(): void {
  setState({ needsModePick: true });
}

export function setEnvironment(environmentId: EnvironmentId): void {
  if (!getEnvironment(environmentId)) return;
  if (getState().environmentId === environmentId) return;
  recordUndo();
  setState({ environmentId });
}

/** Confirms the start-screen environment pick: the base begins (not undoable). */
export function confirmEnvironmentPick(environmentId: EnvironmentId): void {
  if (!getEnvironment(environmentId)) return;
  const { mode, digSeed } = getState();
  const placements = mode === 'adventure' ? startingRooms() : getState().placements;
  setState({
    environmentId,
    needsEnvironmentPick: false,
    needsModePick: false,
    digSeed: digSeed || newDigSeed(),
    placements,
    earned: mode === 'adventure' ? worth(placements) : 0, // the first rooms are a gift
  });
}

export function setBaseName(baseName: string): void {
  setState({ baseName });
}

// --- UI-only state (not undoable) ---

export function setOverlay(overlayOn: boolean): void {
  setState({ overlayOn });
}

export function setActiveTheme(themeId: ThemeId): void {
  if (!getTheme(themeId)) return;
  setState({ activeTheme: themeId });
}

export function select(id: string | null): void {
  setState({ selectedId: id });
}

/** What belongs to the player rather than the base: kept through undo and
 * when opening a friend's base. */
type Progress = Pick<SaveFile, 'completedChallenges' | 'treasures' | 'digSeed' | 'dogs' | 'gifts' | 'earned' | 'piles' | 'lumps' | 'tools' | 'friends' | 'wishing'>;

/** Replaces base content wholesale (import / load). Clears undo history. */
export function loadBase(
  base: Pick<SaveFile, 'baseName' | 'environmentId' | 'placements'> & Partial<Progress & { mode: Mode }>,
): void {
  resetUndo();
  setState({
    mode: base.mode ?? 'creative',
    baseName: base.baseName,
    environmentId: base.environmentId,
    placements: base.placements,
    selectedId: null,
    needsEnvironmentPick: false,
    needsModePick: false,
    completedChallenges: base.completedChallenges ?? [],
    treasures: base.treasures ?? [],
    digSeed: base.digSeed || newDigSeed(),
    dogs: base.dogs ?? [],
    gifts: base.gifts ?? [],
    // prices may have changed since it was saved: never open a base in debt
    earned: base.mode === 'adventure' ? Math.max(base.earned ?? 0, spent({ placements: base.placements, tools: base.tools ?? [] })) : 0,
    piles: base.piles ?? {},
    lumps: base.lumps ?? [],
    tools: base.tools ?? [],
    friends: base.friends ?? [],
    wishing: base.wishing ?? null,
    carrying: 0,
  });
}

/** Opens a friend's shared base in Creative, keeping the player's own progress. */
export function openSharedBase({ baseName, environmentId, placements }: SaveFile): void {
  const { completedChallenges, treasures, digSeed, dogs, gifts } = getState();
  loadBase({ baseName, environmentId, placements, completedChallenges, treasures, digSeed, dogs, gifts });
}

/** A lost dog made it home (idempotent, not undoable). */
export function adoptDog(id: string): void {
  const { dogs } = getState();
  if (getDog(id) && !dogs.includes(id)) setState({ dogs: [...dogs, id] });
}

/** Adds a drone gift to the catalog. False if they already had it. */
export function unlockGift(kind: string): boolean {
  const { gifts } = getState();
  if (!isGift(kind) || gifts.includes(kind)) return false;
  setState({ gifts: [...gifts, kind] });
  return true;
}

/** Adds dug-up treasures to the collection (idempotent, not undoable).
 * Returns the ids that were new. */
export function collectTreasures(ids: string[]): string[] {
  const have = getState().treasures;
  const fresh = ids.filter((id, i) => getTreasure(id) && !have.includes(id) && ids.indexOf(id) === i);
  if (fresh.length > 0) setState({ treasures: [...have, ...fresh] });
  return fresh;
}

/** Awards challenge badges (idempotent; badges are earned, never revoked). */
export function stampChallenges(ids: string[]): void {
  const have = getState().completedChallenges;
  const add = ids.filter((id) => !have.includes(id));
  if (add.length === 0) return;
  setState({ completedChallenges: [...have, ...add] });
}

// --- newcomers (Adventure; not undoable: people aren't bricks) ---

/** Picks whose wishes to work on. Swap whenever you like. */
export function wishFor(id: string): boolean {
  const s = getState();
  if (!waiting(s).some((n) => n.id === id)) return false;
  if (s.wishing !== id) setState({ wishing: id });
  return true;
}

/** The chosen newcomer moves in, if all their wishes are true right now. */
export function moveIn(): string | null {
  const s = getState();
  const who = chosen(s);
  if (!who || !granted(who, s).every(Boolean)) return null;
  setState({ friends: [...s.friends, who.id], wishing: null });
  return who.id;
}

// --- gems (Adventure; not undoable: what's earned is earned) ---

const visits = new Map<string, number>(); // evens out copies' half gems

/** A resident enjoyed this room: its pile grows. Returns the gems left. */
export function leaveGems(id: string): number {
  const { mode, placements, piles } = getState();
  const room = mode === 'adventure' && placements.find((p) => p.id === id);
  if (!room) return 0;
  const turn = visits.get(id) ?? 0;
  visits.set(id, turn + 1);
  const pile = piles[id] ?? 0;
  const next = pileAfterVisit(placements, room, pile, turn);
  if (next > pile) setState({ piles: { ...piles, [id]: next } });
  return next - pile;
}

/** Picks up a room's pile. Returns how many gems that was. */
export function collectPile(id: string): number {
  const { piles, earned } = getState();
  const n = piles[id] ?? 0;
  if (n === 0) return 0;
  const { [id]: _, ...rest } = piles;
  setState({ piles: rest, earned: earned + n });
  return n;
}

/** Picks up loose lumps (idempotent). Returns the gems found. */
export function collectLumps(ids: number[]): number {
  const s = getState();
  const fresh = looseLumps(s).filter((l) => ids.includes(l.id)).map((l) => l.id);
  if (fresh.length === 0) return 0;
  const n = fresh.length * LUMP_GEMS;
  setState({ lumps: [...s.lumps, ...fresh], earned: s.earned + n });
  return n;
}

/** A resident takes up to `max` gems off a pile. Returns how many. */
export function takeGems(id: string, max: number): number {
  const { piles, carrying } = getState();
  const n = Math.min(max, piles[id] ?? 0);
  if (n === 0) return 0;
  const { [id]: pile, ...rest } = piles;
  setState({ piles: pile > n ? { ...rest, [id]: pile - n } : rest, carrying: carrying + n });
  return n;
}

/** …and puts them in the vault. Returns how many were banked. */
export function deliverGems(n: number): number {
  const { earned, carrying } = getState();
  const got = Math.min(n, carrying);
  if (got > 0) setState({ earned: earned + got, carrying: carrying - got });
  return got;
}

const dug = new Map<string, number>(); // part of a gem each mine is on

/** Mines dig for `dt` seconds. Returns the ones that just found a gem. */
export function runMines(dt: number): string[] {
  const { mode, placements, piles } = getState();
  if (mode !== 'adventure') return [];
  const found: string[] = [];
  const next = { ...piles };
  for (const p of placements) {
    const rate = digsPerMinute(p);
    if (rate === 0 || (piles[p.id] ?? 0) >= pileCap(placements, p)) continue;
    const progress = (dug.get(p.id) ?? 0) + (rate * dt) / 60;
    dug.set(p.id, progress % 1);
    if (progress < 1) continue;
    next[p.id] = Math.min((next[p.id] ?? 0) + Math.floor(progress), pileCap(placements, p));
    found.push(p.id);
  }
  if (found.length > 0) setState({ piles: next });
  return found;
}

/** Buys a carrying tool (undo gives the gems back, like any building). */
export function buyTool(id: string): boolean {
  const s = getState();
  if (s.mode !== 'adventure' || !TOOLS[id] || s.tools.includes(id) || gems(s) < TOOLS[id].price) return false;
  recordUndo();
  setState({ tools: [...s.tools, id] });
  return true;
}
