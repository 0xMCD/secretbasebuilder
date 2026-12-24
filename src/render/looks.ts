/**
 * What newcomers wear (Adventure): one little thing each that makes them
 * recognisable at a glance, drawn over the figure in render/agents.ts.
 * Coordinates are the figure's own: feet at 0,0; the head is 16 wide, top `hy`.
 */
type C = CanvasRenderingContext2D;
type Box = [x: number, y: number, w: number, h: number, colour: string];

const INK = 'rgba(16,20,26,0.92)';

/** `hair` colours buns and pigtails; `look` is how far the eyes are turned. */
const KITS: Record<string, (hy: number, hair: string, dir: 1 | -1, look: number) => { back?: Box[]; front?: Box[] }> = {
  bun: (hy, hair) => ({
    back: [[-5, hy - 7, 10, 8, hair]],
    front: [
      [-7, -36, 14, 16, '#fff6e6'], // apron
      [-7, -36, 14, 3, '#ff9fb0'],
      [-3, hy - 2, 6, 2, '#ff9fb0'], // hair band
    ],
  }),
  headphones: (hy) => ({
    back: [[-10, hy - 2.5, 20, 3, '#ff4f8b'], [-10, hy, 2.5, 6, '#ff4f8b'], [7.5, hy, 2.5, 6, '#ff4f8b']],
    front: [
      [-12, hy + 5, 5, 8, '#ff4f8b'],
      [7, hy + 5, 5, 8, '#ff4f8b'],
      [-12, hy + 5, 2, 8, '#ff9cc0'],
      [-5, -40, 10, 8, '#ffd166'], // a picture on the shirt
      [-2, -38, 4, 4, '#2e3f52'],
    ],
  }),
  snorkel: (hy, _hair, dir) => ({
    back: [[dir === 1 ? -13 : 10, hy - 9, 3, 20, '#ffd166'], [dir === 1 ? -13 : 10, hy - 9, 3, 5, '#ff4f4f']],
    front: [
      [-9, hy, 18, 7, '#22364a'],
      [-7, hy + 1, 6, 5, '#7fe6ff'],
      [1, hy + 1, 6, 5, '#7fe6ff'],
    ],
  }),
  glasses: (hy, _hair, _dir, look) => ({
    front: [
      [-7 + look, hy + 6, 6, 1, '#1b2430'], [-7 + look, hy + 11, 6, 1, '#1b2430'],
      [-7 + look, hy + 6, 1, 6, '#1b2430'], [-2 + look, hy + 6, 1, 6, '#1b2430'],
      [look, hy + 6, 6, 1, '#1b2430'], [look, hy + 11, 6, 1, '#1b2430'],
      [look, hy + 6, 1, 6, '#1b2430'], [5 + look, hy + 6, 1, 6, '#1b2430'],
      [-5, -45, 4, 5, '#e2374f'], [1, -45, 4, 5, '#e2374f'], [-1, -44, 2, 3, '#a8233a'], // bow tie
    ],
  }),
  helmet: (hy) => ({
    back: [[-9, hy - 6, 18, 8, '#ffb52e']],
    front: [
      [-9, hy - 6, 18, 8, '#ffb52e'],
      [-9, hy - 6, 18, 2, '#ffd97a'],
      [-11, hy + 2, 22, 3, '#e0912a'],
      [-3, hy - 4, 6, 6, '#5a6775'],
      [-2, hy - 3, 4, 4, '#fffbe0'], // lamp
      [-7, -46, 3, 20, '#3b5b86'], [4, -46, 3, 20, '#3b5b86'], // braces
    ],
  }),
  pigtails: (hy, hair) => ({
    back: [[-15, hy + 3, 7, 12, hair], [8, hy + 3, 7, 12, hair]],
    front: [
      [-12, hy + 2, 5, 4, '#ffd166'], [7, hy + 2, 5, 4, '#ffd166'],
      [-3, -38, 6, 5, '#ffffff'], [-5, -42, 3, 3, '#ffffff'], [-1.5, -43, 3, 3, '#ffffff'], [2, -42, 3, 3, '#ffffff'], // paw print
    ],
  }),
};
export const KIT_IDS = Object.keys(KITS);

const paint = (c: C, boxes: Box[]) => {
  for (const [x, y, w, h, colour] of boxes) {
    c.fillStyle = colour;
    c.fillRect(x, y, w, h);
  }
};

/** Behind the head: buns, pigtails, a snorkel's tube. Outlined like the rest. */
export function drawKitBack(c: C, kit: string, hy: number, hair: string, dir: 1 | -1): void {
  const back = KITS[kit]?.(hy, hair, dir, 0).back ?? [];
  c.fillStyle = INK;
  for (const [x, y, w, h] of back) c.fillRect(x - 1.6, y - 1.6, w + 3.2, h + 3.2);
  paint(c, back);
}

export function drawKitFront(c: C, kit: string, hy: number, hair: string, dir: 1 | -1, look: number): void {
  paint(c, KITS[kit]?.(hy, hair, dir, look).front ?? []);
}
