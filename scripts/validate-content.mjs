#!/usr/bin/env node
/**
 * Validates src/content/*.json and public/art/art-manifest.json.
 * Run after ANY content edit: npm run validate:content
 * Exits nonzero on failure (CI-friendly). No dependencies.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(readFileSync(join(root, p), 'utf8'));

const errors = [];
const err = (msg) => errors.push(msg);

const HEX = /^#[0-9a-f]{6}$/i;
const ID = /^[a-z][a-z0-9-]*$/;
const RARITIES = ['common', 'uncommon', 'rare'];
const WEATHERS = ['sunny', 'rain', 'snow', 'night'];
const STRUCTURES = ['house', 'cabin', 'shack', 'dome', 'tower', 'treehouse', 'skyline', 'volcano'];
const THEME_PALETTE_KEYS = [
  'wall', 'wallDark', 'floor', 'roomBg', 'accent', 'glow', 'trim',
  'furniture', 'furnitureDark',
];
const ENV_PALETTE_KEYS = [
  'skyTop', 'skyBottom', 'surface', 'dirt', 'dirtDark', 'dirtSpeckle',
  'structureMain', 'structureRoof', 'structureDark',
];
// Grid limits — keep in sync with src/core/grid.ts
const MAX_W = 6;
const MAX_H = 3;

function checkUnique(items, label) {
  const seen = new Set();
  for (const it of items) {
    if (seen.has(it.id)) err(`${label}: duplicate id "${it.id}"`);
    seen.add(it.id);
  }
}

function checkPalette(palette, keys, label) {
  for (const key of keys) {
    const v = palette?.[key];
    if (typeof v !== 'string' || !HEX.test(v)) {
      err(`${label}: palette.${key} must be a #rrggbb hex color, got ${JSON.stringify(v)}`);
    }
  }
}

// ---- modules.json ----
const modules = read('src/content/modules.json');
const categoryIds = new Set((modules.categories ?? []).map((c) => c.id));
if (categoryIds.size === 0) err('modules.json: categories must be non-empty');
checkUnique(modules.kinds ?? [], 'modules.json kinds');
for (const kind of modules.kinds ?? []) {
  const label = `modules.json kind "${kind.id}"`;
  if (!ID.test(kind.id ?? '')) err(`${label}: id must match ${ID}`);
  if (!kind.name) err(`${label}: missing name`);
  if (!kind.blurb) err(`${label}: missing blurb`);
  if (!categoryIds.has(kind.category)) err(`${label}: unknown category "${kind.category}"`);
  if (!RARITIES.includes(kind.rarity)) err(`${label}: rarity must be one of ${RARITIES}`);
  if (!Array.isArray(kind.tags)) err(`${label}: tags must be an array`);
  if (kind.layer !== undefined && kind.layer !== 'decor') {
    err(`${label}: layer must be omitted (room) or "decor"`);
  }
  if (kind.gift && kind.layer !== 'decor') err(`${label}: only decor can be a gift`);
  if (kind.layer === 'decor' && kind.sizes?.some((s) => s.w !== 1 || s.h !== 1)) {
    err(`${label}: decor props must be 1x1`);
  }
  if (!Array.isArray(kind.sizes) || kind.sizes.length === 0) {
    err(`${label}: sizes must be a non-empty array`);
    continue;
  }
  const sizeKeys = new Set();
  for (const { w, h } of kind.sizes) {
    if (!Number.isInteger(w) || w < 1 || w > MAX_W) err(`${label}: width ${w} out of range 1..${MAX_W}`);
    if (!Number.isInteger(h) || h < 1 || h > MAX_H) err(`${label}: height ${h} out of range 1..${MAX_H}`);
    const key = `${w}x${h}`;
    if (sizeKeys.has(key)) err(`${label}: duplicate size ${key}`);
    sizeKeys.add(key);
  }
}

// ---- themes.json ----
const themes = read('src/content/themes.json');
checkUnique(themes.themes ?? [], 'themes.json');
if ((themes.themes ?? []).length === 0) err('themes.json: must define at least one theme');
for (const theme of themes.themes ?? []) {
  const label = `themes.json theme "${theme.id}"`;
  if (!ID.test(theme.id ?? '')) err(`${label}: id must match ${ID}`);
  if (!theme.name) err(`${label}: missing name`);
  checkPalette(theme.palette, THEME_PALETTE_KEYS, label);
}

// ---- environments.json ----
const environments = read('src/content/environments.json');
checkUnique(environments.environments ?? [], 'environments.json');
if ((environments.environments ?? []).length === 0) err('environments.json: must define at least one environment');
for (const env of environments.environments ?? []) {
  const label = `environments.json environment "${env.id}"`;
  if (!ID.test(env.id ?? '')) err(`${label}: id must match ${ID}`);
  if (!env.name) err(`${label}: missing name`);
  if (!WEATHERS.includes(env.weather)) err(`${label}: weather must be one of ${WEATHERS}`);
  if (!STRUCTURES.includes(env.structure)) err(`${label}: structure must be one of ${STRUCTURES}`);
  checkPalette(env.palette, ENV_PALETTE_KEYS, label);
}

// ---- challenges.json ----
const challenges = read('src/content/challenges.json');
const kindIdSet = new Set((modules.kinds ?? []).map((k) => k.id));
const themeIdSet = new Set((themes.themes ?? []).map((t) => t.id));
const CONDITION_TYPES = ['hasKind', 'adjacentKinds', 'allSameTheme', 'floors', 'minRooms', 'maxRooms', 'connected', 'treasures'];
checkUnique(challenges.challenges ?? [], 'challenges.json');
for (const ch of challenges.challenges ?? []) {
  const label = `challenges.json challenge "${ch.id}"`;
  if (!ID.test(ch.id ?? '')) err(`${label}: id must match ${ID}`);
  if (!ch.name) err(`${label}: missing name`);
  if (!ch.blurb) err(`${label}: missing blurb`);
  if (!ch.emoji) err(`${label}: missing emoji`);
  if (!Array.isArray(ch.conditions) || ch.conditions.length === 0) {
    err(`${label}: conditions must be a non-empty array`);
    continue;
  }
  for (const c of ch.conditions) {
    if (!CONDITION_TYPES.includes(c.type)) err(`${label}: unknown condition type "${c.type}"`);
    for (const k of [c.kind, c.a, c.b]) {
      if (k !== undefined && !kindIdSet.has(k)) err(`${label}: unknown kind "${k}"`);
    }
    if (c.theme !== undefined && !themeIdSet.has(c.theme)) err(`${label}: unknown theme "${c.theme}"`);
    if (c.count !== undefined && (!Number.isInteger(c.count) || c.count < 1)) {
      err(`${label}: count must be a positive integer`);
    }
  }
}

// ---- treasures.json ----
const treasures = read('src/content/treasures.json').treasures ?? [];
const envIdSet = new Set((environments.environments ?? []).map((e) => e.id));
checkUnique(treasures, 'treasures.json');
for (const t of treasures) {
  const label = `treasures.json treasure "${t.id}"`;
  if (!ID.test(t.id ?? '')) err(`${label}: id must match ${ID}`);
  if (!t.name) err(`${label}: missing name`);
  if (!t.fact) err(`${label}: missing fact`);
  if (!['shallow', 'middle', 'deep'].includes(t.layer)) err(`${label}: unknown layer "${t.layer}"`);
  if (t.environment !== undefined && !envIdSet.has(t.environment)) err(`${label}: unknown environment "${t.environment}"`);
}

// ---- visitors.json ----
const visitors = read('src/content/visitors.json');
for (const kind of modules.kinds ?? []) {
  if (kind.layer === 'decor' || kind.tags?.includes('connector')) continue;
  if (!visitors.comments?.[kind.id]) err(`visitors.json: no inspector comment for "${kind.id}"`);
}
for (const id of [...Object.keys(visitors.comments ?? {}), ...(visitors.wishes ?? []).map((w) => w.kind)]) {
  if (!kindIdSet.has(id)) err(`visitors.json: unknown kind "${id}"`);
}
for (const s of visitors.scores ?? []) if (s.notes?.length !== 3) err(`visitors.json score "${s.id}": needs 3 notes`);
if (!(visitors.grades ?? []).some((g) => g.min === 0)) err('visitors.json: the lowest grade must have min 0');
checkUnique(visitors.dogs ?? [], 'visitors.json dogs');
for (const d of visitors.dogs ?? []) {
  if (!ID.test(d.id ?? '') || !d.name || !d.note || !HEX.test(d.coat ?? '')) err(`visitors.json dog "${d.id}": needs id, name, note and a #rrggbb coat`);
}

// ---- adventure.json ----
const adventure = read('src/content/adventure.json');
const kindById = new Map((modules.kinds ?? []).map((k) => [k.id, k]));

// ---- newcomers.json ----
const { newcomers = [] } = read('src/content/newcomers.json');
checkUnique(newcomers, 'newcomers.json');
const brought = newcomers.flatMap((n) => n.brings ?? []);
if (new Set(brought).size !== brought.length) err('newcomers.json: two newcomers bring the same room');
for (const n of newcomers) {
  const label = `newcomers.json "${n.id}"`;
  if (!ID.test(n.id ?? '') || !n.name || !n.says || !n.note) err(`${label}: needs id, name, says and note`);
  if (!(themes.themes ?? []).some((t) => t.id === n.style)) err(`${label}: unknown style "${n.style}"`);
  for (const c of ['shirt', 'pants', 'skin', 'hair']) if (!HEX.test(n.look?.[c] ?? '')) err(`${label}: look.${c} must be #rrggbb`);
  if (n.wishes?.length !== 3) err(`${label}: needs exactly 3 wishes`);
  for (const w of n.wishes ?? []) {
    for (const id of [w.kind, w.a, w.b]) {
      if (id === undefined) continue;
      const kind = kindById.get(id);
      if (!kind || kind.gift) err(`${label}: can't wish for "${id}" (unknown, or only from the drone)`);
    }
  }
  if (!n.brings?.length) err(`${label}: must bring a room`);
  for (const id of n.brings ?? []) {
    if (!adventure.rooms?.[id]) err(`${label}: "${id}" has no price in adventure.json`);
    if (adventure.starterRooms?.includes(id)) err(`${label}: "${id}" is already a starter room`);
  }
}

for (const id of adventure.starterRooms ?? []) {
  const kind = kindById.get(id);
  if (!kind) err(`adventure.json: unknown starter room "${id}"`);
  else if (kind.layer === 'decor' || kind.tags?.includes('connector')) err(`adventure.json: "${id}" isn't a room (decorations and connectors are always available)`);
}
for (const [id, r] of Object.entries(adventure.rooms ?? {})) {
  if (!kindById.has(id)) err(`adventure.json rooms: unknown kind "${id}"`);
  if (!(Number.isInteger(r.price) && r.price > 0)) err(`adventure.json rooms "${id}": price must be a whole number above 0`);
  if (r.digs !== undefined && !(r.digs > 0)) err(`adventure.json rooms "${id}": digs must be above 0`);
  for (const size of r.sizes ?? []) {
    if (!kindById.get(id)?.sizes.some((s) => `${s.w}x${s.h}` === size)) err(`adventure.json rooms "${id}": no such size "${size}"`);
  }
  if (!(Number.isInteger(r.pays) && r.pays >= 0)) err(`adventure.json rooms "${id}": pays must be a whole number`);
}
for (const [id, t] of Object.entries(adventure.tools ?? {})) {
  if (!(Number.isInteger(t.price) && t.price > 0 && t.carry > adventure.carry)) err(`adventure.json tools "${id}": needs a price, and must carry more than ${adventure.carry}`);
}
for (const id of adventure.starterRooms ?? []) if (!adventure.rooms?.[id]) err(`adventure.json: starter room "${id}" has no price`);
for (const p of adventure.start ?? []) {
  const [, id, w, h] = /^(.+)_(\d)x(\d)$/.exec(p.defId) ?? [];
  if (!kindById.get(id)?.sizes.some((s) => s.w === +w && s.h === +h)) err(`adventure.json start: unknown "${p.defId}"`);
  if (!adventure.starterRooms?.includes(id)) err(`adventure.json start: "${id}" isn't a starter room`);
  if (!(themes.themes ?? []).some((t) => t.id === p.theme)) err(`adventure.json start: unknown theme "${p.theme}"`);
}

// ---- art-manifest.json ----
const artManifest = read('public/art/art-manifest.json');
const kindIds = new Set((modules.kinds ?? []).map((k) => k.id));
const themeIds = new Set((themes.themes ?? []).map((t) => t.id));
const validSpriteKeys = new Set();
for (const kind of modules.kinds ?? []) {
  for (const { w, h } of kind.sizes ?? []) {
    for (const theme of themes.themes ?? []) {
      validSpriteKeys.add(`${kind.id}_${w}x${h}_${theme.id}`);
    }
  }
}
if (!Array.isArray(artManifest.modules)) {
  err('art-manifest.json: "modules" must be an array of sprite keys');
} else {
  for (const key of artManifest.modules) {
    if (!validSpriteKeys.has(key)) {
      err(`art-manifest.json: "${key}" does not match any kind×size×theme (kinds: ${[...kindIds].length}, themes: ${[...themeIds].length})`);
    }
  }
}

// ---- report ----
if (errors.length > 0) {
  console.error(`Content validation FAILED with ${errors.length} error(s):\n`);
  for (const e of errors) console.error(`  ✗ ${e}`);
  process.exit(1);
}
const defCount = (modules.kinds ?? []).reduce((n, k) => n + k.sizes.length, 0);
console.log(
  `Content OK: ${modules.kinds.length} kinds → ${defCount} defs × ${themes.themes.length} themes = ${defCount * themes.themes.length} sprite variants; ${environments.environments.length} environments; ${challenges.challenges.length} challenges; ${treasures.length} treasures; ${artManifest.modules.length} final-art overrides.`,
);
