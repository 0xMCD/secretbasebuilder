/**
 * Activity spots: where residents can DO something in a room — lie in a bed,
 * sit on a couch, swim in the pool, bounce on a trampoline. Painters know
 * exactly where they put that furniture, so they mark it while painting
 * (like FxHints, see fx.ts): spot(ctx, {...}) maps through the ctx's current
 * transform. Spots are cached with the sprite; render/agents.ts reads them
 * when a resident heads to that room (render/activities.ts picks what to do).
 *
 * PNG-override sprites have no spots — residents fall back to standing
 * around / using the room (activities.ts handles that).
 */

export type SpotKind =
  | 'sleep' | 'sit' | 'watch' | 'swim' | 'bounce'
  // not for residents: anchors for things drawn live in the room
  | 'display' // a museum case's cushion (render/treasures.ts)
  | 'scope' | 'lens'; // periscope tube + round screen (render/periscope.ts)

export interface Spot {
  kind: SpotKind;
  /** Sprite-local art px: left end of the usable span. */
  x: number;
  /** The surface a resident rests on: mattress / seat top / water line / mat. */
  y: number;
  /** Width of the usable span (slots are carved out of it). */
  w: number;
  /** Facing while there (sleep: the side the head goes). */
  face: 1 | -1;
  /** Blanket colour for beds (theme accent). */
  color?: string;
}

let sink: Spot[] | null = null;

export function beginSpots(): void {
  sink = [];
}

export function endSpots(): Spot[] {
  const out = sink ?? [];
  sink = null;
  return out;
}

/** Mark a spot in the painter's current coordinate space. */
export function spot(ctx: CanvasRenderingContext2D, s: Spot): void {
  if (!sink) return;
  const m = ctx.getTransform();
  sink.push({ ...s, x: m.a * s.x + m.e, y: m.d * s.y + m.f, w: m.a * s.w });
}

/** How many residents fit on a spot at once. */
export function spotSlots(s: Spot): number {
  switch (s.kind) {
    case 'sleep':
    case 'watch':
    case 'bounce':
      return 1;
    case 'swim':
      return Math.max(1, Math.floor(s.w / 80));
    default:
      return Math.max(1, Math.floor(s.w / 44));
  }
}
