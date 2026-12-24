import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { isAvailable } from '../core/adventure';
import { buyTool } from '../core/actions';
import { canAfford, gems, priceOf, TOOLS } from '../core/economy';
import { isMine, sizeAllowed } from '../core/mines';
import { broughtBy, NEWCOMERS } from '../core/newcomers';
import { KINDS, THEMES, getDef } from '../core/catalog';
import type { DefId, Mode, KindDef } from '../core/types';
import { arm, type Armed } from '../input/armed';
import { beginCatalogDrag, wasDrag } from '../input/catalogDrag';
import { barrowURL } from '../render/gems';
import { getThumbnailURL } from '../render/sprites';
import { sfx } from '../audio/sound';
import { AutoDigToggle } from './CanvasToggles';
import { sizeLabel } from './format';
import { useArmed, useGameState, useNotice } from './hooks';

interface Tab {
  id: string;
  icon: string;
  name: string;
  /** Catalog categories it holds. */
  holds: string[];
}

const HALLS: Tab = { id: 'halls', icon: '🪜', name: 'Halls', holds: ['infrastructure'] };
const DECOR: Tab = { id: 'decor', icon: '🪴', name: 'Decor', holds: ['decor'] };

/** Adventure starts with a handful of rooms: one shelf. Creative has them all. */
const TABS: Record<Mode, Tab[]> = {
  adventure: [{ id: 'rooms', icon: '🏠', name: 'Rooms', holds: ['living', 'fun', 'sports', 'utility', 'ops'] }, HALLS, DECOR],
  creative: [
    { id: 'home', icon: '🛏️', name: 'Home', holds: ['living'] },
    { id: 'fun', icon: '🎮', name: 'Fun', holds: ['fun'] },
    { id: 'sports', icon: '⚽', name: 'Sports', holds: ['sports'] },
    { id: 'secret', icon: '🕵️', name: 'Secret', holds: ['ops', 'utility'] },
    HALLS,
    DECOR,
  ],
};

const sizesOf = (kind: KindDef, mode: Mode): DefId[] =>
  kind.sizes.map((s) => `${kind.id}_${s.w}x${s.h}`).filter((id) => sizeAllowed(id, mode));

/** Every kind starts in its own style, so the mix shows off. */
const FIRST_STYLE = Object.fromEntries(KINDS.map((k, i) => [k.id, THEMES[i % THEMES.length].id]));

/**
 * The build bar: one row of pictures along the bottom. Tap a picture, tap the
 * dirt (or drag it in). Size and style only turn up once something is picked.
 */
export function BuildBar({ canvasRef }: { canvasRef: RefObject<HTMLCanvasElement> }) {
  const state = useGameState();
  const { mode, gifts, friends, placements } = state;
  const armed = useArmed();
  const tabs = TABS[mode];
  const [tabId, setTabId] = useState(tabs[0].id);
  const tab = tabs.find((t) => t.id === tabId) ?? tabs[0];
  const [style, setStyle] = useState<Record<string, string>>(FIRST_STYLE);
  const have = mode === 'adventure' ? gems(state) : Infinity;

  // rooms a newcomer brought that you haven't built yet: up front, with a tag
  const fresh = useMemo(() => {
    const built = new Set(placements.map((p) => getDef(p.defId)?.kind));
    return new Set(mode === 'adventure' ? broughtBy(friends).filter((k) => !built.has(k)) : []);
  }, [mode, friends, placements]);

  const items = useMemo(() => {
    const cost = (k: KindDef) => (mode === 'adventure' ? priceOf(sizesOf(k, mode)[0]) : 0);
    return KINDS.filter((k) => tab.holds.includes(k.category) && isAvailable(k.id, { mode, gifts, friends })).sort(
      (a, b) => Number(fresh.has(b.id)) - Number(fresh.has(a.id)) || cost(a) - cost(b) || a.name.localeCompare(b.name),
    );
  }, [tab, mode, gifts, friends, fresh]);
  // the wheelbarrow sits among the rooms, at its price
  const barrow = mode === 'adventure' && tab.id === 'rooms' && !state.tools.includes('wheelbarrow');
  const barrowAt = barrow ? items.filter((k) => fresh.has(k.id) || priceOf(sizesOf(k, mode)[0]) <= TOOLS.wheelbarrow.price).length : -1;

  // tapped something too expensive: say how much more to save
  const [short, setShort] = useState<{ id: string } | null>(null);
  useEffect(() => {
    if (!short) return;
    const timer = setTimeout(() => setShort(null), 2200);
    return () => clearTimeout(timer);
  }, [short]);
  const tooDear = (id: string) => {
    sfx.invalid();
    setShort({ id });
  };

  const row = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ left: false, right: false });
  const look = () => {
    const el = row.current;
    if (!el) return;
    const next = { left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 };
    setMore((m) => (m.left === next.left && m.right === next.right ? m : next));
  };
  useLayoutEffect(() => {
    row.current?.scrollTo({ left: 0 });
  }, [tabId]);
  useEffect(() => {
    look();
    window.addEventListener('resize', look);
    return () => window.removeEventListener('resize', look);
  }, [items]);

  // someone moved in: go to what they brought
  const friendCount = useRef(friends.length);
  useEffect(() => {
    if (friends.length > friendCount.current) {
      setTabId(tabs[0].id);
      row.current?.scrollTo({ left: 0 });
    }
    friendCount.current = friends.length;
  }, [friends.length, tabs]);

  const tiles = items.map((kind) => {
    const defId = sizesOf(kind, mode)[0];
    const theme = style[kind.id];
    return (
      <Tile
        key={kind.id}
        id={kind.id}
        picture={<LazyThumb defId={defId} themeId={theme} />}
        name={kind.name}
        title={kind.blurb}
        price={mode === 'adventure' ? priceOf(defId) : null}
        have={have}
        fresh={fresh.has(kind.id)}
        nudged={short?.id === defId}
        onPointerDown={(e) => {
          if (canAfford(state, defId) && canvasRef.current) beginCatalogDrag(defId, theme, e.nativeEvent, canvasRef.current);
        }}
        onClick={() => {
          if (!canAfford(state, defId)) return tooDear(defId);
          if (wasDrag()) return;
          arm({ defId, theme });
          sfx.tap();
        }}
      />
    );
  });
  if (barrow) {
    const { price } = TOOLS.wheelbarrow;
    tiles.splice(
      barrowAt,
      0,
      <Tile
        key="wheelbarrow"
        id="wheelbarrow"
        picture={<img src={barrowURL()} alt="" draggable={false} />}
        name="Wheelbarrow"
        title="Everyone carries twice as much"
        price={price}
        have={have}
        nudged={short?.id === 'wheelbarrow'}
        onClick={() => (buyTool('wheelbarrow') ? sfx.gems(9) : tooDear('wheelbarrow'))}
      />,
    );
  }

  return (
    <div className={armed ? 'build-bar picking' : 'build-bar'}>
      <div className="build-tabs">
        {!armed && (
          <div className="tab-row" role="tablist" aria-label="Things to build">
            {tabs.map((t) => (
              <button
                key={t.id}
                className={t.id === tab.id ? 'build-tab active' : 'build-tab'}
                role="tab"
                aria-selected={t.id === tab.id}
                aria-label={t.name}
                onClick={() => {
                  setTabId(t.id);
                  sfx.tap();
                }}
              >
                <span className="tab-icon">{t.icon}</span>
                <span className="tab-name">{t.name}</span>
              </button>
            ))}
          </div>
        )}
        <AutoDigToggle />
      </div>
      {/* stays put while something is picked, so it's where you left it after */}
      <div
        className="tile-row"
        ref={row}
        onScroll={look}
        onWheel={(e) => {
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY;
        }}
        aria-hidden={!!armed}
      >
        {tiles}
        {mode === 'adventure' && tab.id === 'rooms' && (
          <div className="tile-more">{friends.length < NEWCOMERS.length ? '👋 Friends bring more rooms!' : '🚧 More on the way!'}</div>
        )}
      </div>
      {!armed && more.left && <Arrow way={-1} row={row} />}
      {!armed && more.right && <Arrow way={1} row={row} />}
      {armed && (
        <Picked
          armed={armed}
          mode={mode}
          have={have}
          canvasRef={canvasRef}
          onStyle={(kind, theme) => setStyle((s) => ({ ...s, [kind]: theme }))}
        />
      )}
    </div>
  );
}

function Arrow({ way, row }: { way: 1 | -1; row: RefObject<HTMLDivElement> }) {
  return (
    <button
      className={way < 0 ? 'row-arrow left' : 'row-arrow right'}
      aria-label={way < 0 ? 'Back' : 'More'}
      onClick={() => row.current?.scrollBy({ left: way * row.current.clientWidth * 0.8, behavior: 'smooth' })}
    >
      {way < 0 ? '‹' : '›'}
    </button>
  );
}

function Tile({
  id,
  picture,
  name,
  title,
  price,
  have,
  fresh,
  nudged,
  onPointerDown,
  onClick,
}: {
  id: string;
  picture: React.ReactNode;
  name: string;
  title: string;
  /** Null in Creative, where nothing has one. */
  price: number | null;
  have: number;
  /** A newcomer brought it, and there isn't one yet. */
  fresh?: boolean;
  /** Just tapped without enough gems. */
  nudged?: boolean;
  onPointerDown?: (e: React.PointerEvent) => void;
  onClick: () => void;
}) {
  const missing = Math.max(0, (price ?? 0) - have);
  const nudge = nudged && missing > 0;
  return (
    <button
      className={`tile${!price ? '' : missing > 0 ? ' saving' : ' ready'}${nudge ? ' nudge' : ''}`}
      style={{ ['--full' as string]: price ? `${Math.round(Math.min(1, have / price) * 100)}%` : undefined }}
      data-item={id}
      title={title}
      onPointerDown={onPointerDown}
      onClick={onClick}
    >
      <span className="tile-pic">{picture}</span>
      <span className="tile-name">{nudge ? `Save up ${missing} more!` : name}</span>
      {price !== null && <span className={price ? 'tile-price' : 'tile-price free'}>{price ? `💎${price}` : 'Free'}</span>}
      {fresh && <span className="tile-new">New!</span>}
    </button>
  );
}

/** Something is picked: say what to do next, and offer its sizes and styles. */
function Picked({
  armed,
  mode,
  have,
  canvasRef,
  onStyle,
}: {
  armed: Armed;
  mode: Mode;
  have: number;
  canvasRef: RefObject<HTMLCanvasElement>;
  onStyle: (kind: string, theme: string) => void;
}) {
  const notice = useNotice();
  const [dear, setDear] = useState<number | null>(null);
  useEffect(() => {
    if (dear === null) return;
    const timer = setTimeout(() => setDear(null), 2200);
    return () => clearTimeout(timer);
  }, [dear]);
  const def = getDef(armed.defId);
  const kind = KINDS.find((k) => k.id === def?.kind);
  if (!def || !kind) return null;
  const sizes = sizesOf(kind, mode);
  const todo =
    kind.layer === 'decor' ? 'Now tap inside a room!' : mode === 'adventure' && isMine(kind.id) ? 'Now tap a sparkly seam!' : 'Now tap a spot in the dirt!';
  return (
    <div className="picked">
      <button
        className="picked-pic"
        title="Tap to put it back"
        onPointerDown={(e) => canvasRef.current && beginCatalogDrag(def.id, armed.theme, e.nativeEvent, canvasRef.current)}
        onClick={() => !wasDrag() && arm(null)}
      >
        <img src={getThumbnailURL(def, armed.theme)} alt="" draggable={false} />
      </button>
      <div className="picked-say" role="status">
        <b>{kind.name}</b>
        <span>{dear !== null ? `Save up ${dear} more 💎 for that size!` : (notice ?? todo)}</span>
      </div>
      <div className="picked-choices">
        {sizes.length > 1 && (
          <div className="pick-sizes" role="group" aria-label="Size">
            {sizes.map((id, i) => {
              const size = getDef(id)!;
              const missing = mode === 'adventure' ? priceOf(id) - have : 0;
              return (
                <button
                  key={id}
                  className={`pick-size${id === def.id ? ' active' : ''}${missing > 0 ? ' dear' : ''}`}
                  aria-label={`Size ${sizeLabel(i)}`}
                  aria-pressed={id === def.id}
                  onClick={() => {
                    if (missing > 0) {
                      setDear(missing);
                      sfx.invalid();
                    } else {
                      setDear(null);
                      arm({ defId: id, theme: armed.theme });
                      sfx.tap();
                    }
                  }}
                >
                  <span className="size-shape" style={{ gridTemplateColumns: `repeat(${size.w}, 1fr)` }}>
                    {Array.from({ length: size.w * size.h }, (_, n) => (
                      <i key={n} />
                    ))}
                  </span>
                  <span>{mode === 'adventure' && priceOf(id) > 0 ? `💎${priceOf(id)}` : sizeLabel(i)}</span>
                </button>
              );
            })}
          </div>
        )}
        <div className="pick-styles" role="group" aria-label="Style">
          {THEMES.map((t) => (
            <button
              key={t.id}
              className={t.id === armed.theme ? 'theme-dot active' : 'theme-dot'}
              style={{ ['--swatch' as string]: t.palette.accent }}
              title={t.name}
              aria-label={`Style: ${t.name}`}
              aria-pressed={t.id === armed.theme}
              onClick={() => {
                onStyle(kind.id, t.id);
                arm({ defId: def.id, theme: t.id });
                sfx.tap();
              }}
            />
          ))}
        </div>
      </div>
      <button className="picked-cancel" onClick={() => arm(null)} aria-label="Stop placing">
        ✕
      </button>
    </div>
  );
}

/**
 * A picture that only renders once its tile is nearly in view: every one means
 * generating a full procedural sprite.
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
  return <img ref={ref} src={near ? getThumbnailURL(getDef(defId)!, themeId) : EMPTY_GIF} alt="" draggable={false} />;
}

const EMPTY_GIF = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
