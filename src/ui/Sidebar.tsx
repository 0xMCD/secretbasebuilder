import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { isAvailable } from '../core/adventure';
import { buyTool } from '../core/actions';
import { canAfford, gems, priceOf, TOOLS } from '../core/economy';
import { sizeAllowed } from '../core/mines';
import { broughtBy, NEWCOMERS } from '../core/newcomers';
import { CATEGORIES, KINDS, THEMES, getDef } from '../core/catalog';
import type { KindDef } from '../core/types';
import { beginCatalogDrag } from '../input/catalogDrag';
import { barrowURL } from '../render/gems';
import { getThumbnailURL } from '../render/sprites';
import { sfx } from '../audio/sound';
import { sizeLabel } from './format';
import { useArmed, useGameState, useRecent } from './hooks';

type SortKey = 'name' | 'size' | 'category';

/** Category chips: icon + a short kid-friendly label (full name on hover). */
const CATEGORY_CHIP: Record<string, [icon: string, label: string]> = {
  living: ['🛏️', 'Home'],
  fun: ['🎮', 'Fun'],
  sports: ['⚽', 'Sports'],
  utility: ['💎', 'Stash'],
  infrastructure: ['🪜', 'Halls'],
  ops: ['🕵️', 'Spy'],
  decor: ['🪴', 'Decor'],
};

const RARITY_LABEL: Record<string, string> = {
  common: '○ common',
  uncommon: '◆ uncommon',
  rare: '★ rare',
};

/**
 * One card per module KIND with two compact dropdowns: STYLE (the 5 themes,
 * thumbnail restyles live) and SIZE (the kind's size tiers). Native selects
 * keep the card slim and get free full-screen pickers on touch devices.
 * Flow: pick the size and style you want, then TAP the card and tap a spot
 * in the base — or drag the card in. Both always work.
 */
export function Sidebar({ canvasRef }: { canvasRef: RefObject<HTMLCanvasElement> }) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [sort, setSort] = useState<SortKey>('name');
  const [sizeChoice, setSizeChoice] = useState<Record<string, string>>({});
  // Style per kind. Cards start on varied styles so the mix shows off.
  const [styleChoice, setStyleChoice] = useState<Record<string, string>>({});
  const armed = useArmed();
  const state = useGameState();
  const { gifts, mode, friends, placements } = state;
  const have = mode === 'adventure' ? gems(state) : Infinity;
  // tapped something too expensive: say how much more to save
  const [short, setShort] = useState<{ defId: string; n: number } | null>(null);
  useEffect(() => {
    if (!short) return;
    const timer = setTimeout(() => setShort(null), 2200);
    return () => clearTimeout(timer);
  }, [short]);
  const pick = (defId: string, theme: string, e: React.PointerEvent) => {
    if (canAfford(state, defId) && canvasRef.current) beginCatalogDrag(defId, theme, e.nativeEvent, canvasRef.current);
  };
  const tapped = (defId: string) => {
    if (canAfford(state, defId)) return;
    sfx.invalid();
    setShort((s) => ({ defId, n: (s?.n ?? 0) + 1 }));
  };
  const canBuild = useMemo(() => new Set(KINDS.filter((k) => isAvailable(k.id, { mode, gifts, friends })).map((k) => k.id)), [mode, gifts, friends]);
  // rooms a newcomer brought that you haven't built yet: up front, with a tag
  const fresh = useMemo(() => {
    const built = new Set(placements.map((p) => getDef(p.defId)?.kind));
    return new Set(mode === 'adventure' ? broughtBy(friends).filter((k) => !built.has(k)) : []);
  }, [mode, friends, placements]);
  const categories = CATEGORIES.filter((c) => KINDS.some((k) => k.category === c.id && canBuild.has(k.id)));

  const recent = useRecent().filter((r) => canBuild.has(getDef(r.defId)?.kind ?? ''));

  const kinds = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = KINDS.filter((k) => {
      if (!canBuild.has(k.id)) return false;
      if (category !== 'all' && k.category !== category) return false;
      if (!q) return true;
      return k.name.toLowerCase().includes(q) || k.tags.some((t) => t.toLowerCase().includes(q));
    });
    const by: Record<SortKey, (a: KindDef, b: KindDef) => number> = {
      name: (a, b) => a.name.localeCompare(b.name),
      size: (a, b) =>
        a.sizes[0].w * a.sizes[0].h - b.sizes[0].w * b.sizes[0].h || a.name.localeCompare(b.name),
      category: (a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name),
    };
    // Decor props always sort AFTER rooms — they're a different kind of thing.
    const layerRank = (k: KindDef) => (k.layer === 'decor' ? 1 : 0);
    return [...filtered].sort((a, b) => layerRank(a) - layerRank(b) || Number(fresh.has(b.id)) - Number(fresh.has(a.id)) || by[sort](a, b));
  }, [search, category, sort, canBuild, fresh]);

  return (
    <div className="sidebar">
      <div className="sidebar-header">
        <input
          className="search"
          placeholder="Search rooms…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          className="sort-select"
          value={sort}
          onChange={(e) => setSort(e.target.value as SortKey)}
          aria-label="Sort"
        >
          <option value="name">A → Z</option>
          <option value="category">By type</option>
          <option value="size">By size</option>
        </select>
      </div>
      <div className="cat-chips" role="tablist" aria-label="Category">
        <button
          className={category === 'all' ? 'cat-chip active' : 'cat-chip'}
          onClick={() => setCategory('all')}
          role="tab"
          aria-selected={category === 'all'}
          title="Everything"
        >
          <span className="cat-icon">✨</span>
          <span className="cat-name">All</span>
        </button>
        {categories.map((c) => (
          <button
            key={c.id}
            className={category === c.id ? 'cat-chip active' : 'cat-chip'}
            onClick={() => setCategory(category === c.id ? 'all' : c.id)}
            role="tab"
            aria-selected={category === c.id}
            title={c.name}
          >
            <span className="cat-icon">{CATEGORY_CHIP[c.id]?.[0] ?? '📦'}</span>
            <span className="cat-name">{CATEGORY_CHIP[c.id]?.[1] ?? c.name}</span>
          </button>
        ))}
      </div>
      {recent.length > 0 && (
        <div className="recent-row" aria-label="Recently used">
          <span className="recent-label">Recent</span>
          {recent.map((r) => {
            const def = getDef(r.defId);
            if (!def) return null;
            const isArmed = armed?.defId === r.defId && armed.theme === r.theme;
            return (
              <button
                key={`${r.defId}/${r.theme}`}
                className={`recent-tile${isArmed ? ' armed' : ''}${canAfford(state, r.defId) ? '' : ' saving'}`}
                title={`${def.name} — tap, then tap a spot (or drag it in)`}
                onPointerDown={(e) => pick(r.defId, r.theme, e)}
                onClick={() => tapped(r.defId)}
              >
                <img src={getThumbnailURL(def, r.theme)} alt={def.name} draggable={false} />
              </button>
            );
          })}
        </div>
      )}
      <div className="card-list">
        {mode === 'adventure' && !state.tools.includes('wheelbarrow') && !search && (category === 'all' || category === 'utility') && (
          <BarrowCard have={have} />
        )}
        {kinds.map((kind, i) => (
          <div key={kind.id} className="card-slot">
            {kind.layer === 'decor' && kinds[i - 1]?.layer !== 'decor' && (
              <div className="list-divider">🪴 Decorations · go inside rooms</div>
            )}
            <KindCard
              kind={kind}
              fresh={fresh.has(kind.id)}
              sizes={kind.sizes.filter((s) => sizeAllowed(`${kind.id}_${s.w}x${s.h}`, mode))}
              themeId={styleChoice[kind.id] ?? THEMES[i % THEMES.length].id}
              defId={sizeChoice[kind.id] ?? `${kind.id}_${kind.sizes[0].w}x${kind.sizes[0].h}`}
              onChooseStyle={(themeId) => setStyleChoice((s) => ({ ...s, [kind.id]: themeId }))}
              onChooseSize={(defId) => setSizeChoice((s) => ({ ...s, [kind.id]: defId }))}
              have={have}
              shortOf={short?.defId}
              onPick={pick}
              onTap={tapped}
              armedDefId={armed?.defId}
              armedTheme={armed?.theme}
            />
          </div>
        ))}
        {kinds.length === 0 && <div className="empty-list">No rooms match. Try another search!</div>}
        {mode === 'adventure' && kinds.length > 0 && <div className="more-rooms">{friends.length < NEWCOMERS.length ? '👋 Everyone who moves in brings new rooms!' : '🚧 More rooms are on their way!'}</div>}
      </div>
    </div>
  );
}

function KindCard({
  kind,
  fresh,
  sizes,
  themeId,
  defId,
  onChooseStyle,
  onChooseSize,
  have,
  shortOf,
  onPick,
  onTap,
  armedDefId,
  armedTheme,
}: {
  armedDefId?: string;
  armedTheme?: string;
  kind: KindDef;
  /** A newcomer brought it, and there isn't one yet. */
  fresh: boolean;
  sizes: KindDef['sizes'];
  themeId: string;
  defId: string;
  onChooseStyle: (themeId: string) => void;
  onChooseSize: (defId: string) => void;
  /** Gems to spend (Infinity in Creative: nothing has a price). */
  have: number;
  /** The card just tapped without enough gems. */
  shortOf?: string;
  onPick: (defId: string, theme: string, e: React.PointerEvent) => void;
  onTap: (defId: string) => void;
}) {
  const theme = THEMES.find((t) => t.id === themeId) ?? THEMES[0];
  const def = getDef(defId)!;
  const stop = (e: React.PointerEvent) => e.stopPropagation();
  const decorClass = kind.layer === 'decor' ? ' card-decor' : '';
  const armedClass = armedDefId === def.id && armedTheme === theme.id ? ' armed' : '';
  const price = have === Infinity ? 0 : priceOf(def.id);
  const missing = Math.max(0, price - have);
  const priceClass = price === 0 ? '' : missing > 0 ? ' saving' : ' ready';
  const nudge = missing > 0 && shortOf === def.id;
  return (
    <div
      className={`card rarity-${kind.rarity}${decorClass}${armedClass}${priceClass}${nudge ? ' nudge' : ''}`}
      style={{ ['--full' as string]: price > 0 ? `${Math.round(Math.min(1, have / price) * 100)}%` : undefined }}
      title={missing > 0 ? `${kind.blurb} — ${missing} more gems and it's yours!` : `${kind.blurb} — tap me, then tap a spot (or drag me in)!`}
    >
      <div
        className="card-drag-zone"
        onPointerDown={(e) => onPick(def.id, theme.id, e)}
        onClick={() => onTap(def.id)}
      >
        <LazyThumb defId={def.id} themeId={theme.id} />
        <div className="card-info">
          <div className="card-name">
            {kind.name}
            {fresh && <span className="card-new">New!</span>}
          </div>
          <div className="card-meta">
            {have === Infinity ? (
              <span className={`rarity ${kind.rarity}`}>{RARITY_LABEL[kind.rarity]}</span>
            ) : price > 0 ? (
              <span className="price">💎 {price}</span>
            ) : (
              <span className="price free">Free</span>
            )}
          </div>
          {nudge && <div className="card-short">Save up {missing} more!</div>}
          {armedClass && <div className="card-armed-tag">👆 Tap a spot!</div>}
        </div>
      </div>
      <div className="card-controls">
        <select
          className="card-select"
          value={theme.id}
          onChange={(e) => onChooseStyle(e.target.value)}
          onPointerDown={stop}
          style={{ borderBottomColor: theme.palette.accent }}
          aria-label="Style"
        >
          {THEMES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <select
          className="card-select"
          value={defId}
          onChange={(e) => onChooseSize(e.target.value)}
          onPointerDown={stop}
          disabled={sizes.length < 2}
          aria-label="Size"
        >
          {sizes.map((s) => {
            const id = `${kind.id}_${s.w}x${s.h}`;
            return (
              <option key={id} value={id}>
                {sizeLabel(s.w, s.h)} · {s.w}×{s.h}
              </option>
            );
          })}
        </select>
      </div>
    </div>
  );
}

/** A tool, not a room: tap to buy it, once. */
function BarrowCard({ have }: { have: number }) {
  const { price } = TOOLS.wheelbarrow;
  const missing = Math.max(0, price - have);
  const [nudge, setNudge] = useState(false);
  useEffect(() => {
    if (!nudge) return;
    const timer = setTimeout(() => setNudge(false), 2200);
    return () => clearTimeout(timer);
  }, [nudge]);
  return (
    <button
      className={`card card-tool ${missing > 0 ? 'saving' : 'ready'}${nudge && missing > 0 ? ' nudge' : ''}`}
      style={{ ['--full' as string]: `${Math.round(Math.min(1, have / price) * 100)}%` }}
      onClick={() => {
        if (buyTool('wheelbarrow')) sfx.gems(9);
        else {
          sfx.invalid();
          setNudge(true);
        }
      }}
    >
      <img className="card-thumb" src={barrowURL()} alt="" draggable={false} />
      <span className="card-info">
        <span className="card-name">Wheelbarrow</span>
        <span className="price">💎 {price}</span>
        <span className="card-meta">{nudge && missing > 0 ? `Save up ${missing} more!` : 'Everyone carries twice as much'}</span>
      </span>
    </button>
  );
}

/**
 * Card thumbnail that only renders its sprite once the card scrolls near the
 * viewport — every thumbnail means generating a full procedural sprite, and
 * the catalog has 50+ cards.
 */
function LazyThumb({ defId, themeId }: { defId: string; themeId: string }) {
  const ref = useRef<HTMLImageElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || near) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNear(true);
          io.disconnect();
        }
      },
      { rootMargin: '300px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [near]);
  const def = getDef(defId)!;
  return (
    <img
      ref={ref}
      className={near ? 'card-thumb' : 'card-thumb pending'}
      src={near ? getThumbnailURL(def, themeId) : EMPTY_GIF}
      style={near ? undefined : { aspectRatio: `${def.w} / ${def.h}` }}
      alt=""
      draggable={false}
    />
  );
}

const EMPTY_GIF = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
