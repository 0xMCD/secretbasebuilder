/**
 * Painters for buried treasures (src/content/treasures.json): one 96×96
 * transparent sprite each, standing on y = 92, polished with the same bevel +
 * outline as room props. Used in the dirt, museum cases and the Base-o-pedia.
 */
import { disc, r, ring, type Ctx } from './kit';
import { finishProps } from './finish';

export const TREASURE_PX = 96;
const F = 92; // the ground line they stand on

/** Rows of [halfWidth] stacked from y: quick symmetric blobs. */
function rows(c: Ctx, color: string, cx: number, y: number, step: number, halves: number[]): void {
  halves.forEach((h, i) => r(c, color, cx - h, y + i * step, h * 2, step));
}

const P: Record<string, (c: Ctx) => void> = {
  'old-coin': (c) => {
    disc(c, '#a8741f', 48, 58, 33);
    disc(c, '#e9b73c', 48, 57, 30);
    disc(c, '#c48f2a', 48, 57, 23);
    disc(c, '#f2c955', 48, 57, 21);
    r(c, '#a8741f', 38, 44, 20, 8); // a crowned head
    r(c, '#a8741f', 38, 38, 4, 8);
    r(c, '#a8741f', 46, 38, 4, 8);
    r(c, '#a8741f', 54, 38, 4, 8);
    r(c, '#a8741f', 40, 54, 16, 14);
    r(c, '#a8741f', 36, 68, 24, 5);
    r(c, '#fff3c2', 28, 38, 8, 5);
    r(c, '#fff3c2', 24, 44, 4, 10);
  },
  'lost-marble': (c) => {
    disc(c, '#2f6fb0', 48, 62, 29);
    disc(c, '#5fb4ea', 47, 60, 25);
    for (let i = 0; i < 11; i++) {
      r(c, '#ffd166', 30 + i * 3, 74 - i * 3 + Math.round(Math.sin(i) * 3), 7, 7);
      r(c, '#e2574c', 36 + i * 3, 80 - i * 3 + Math.round(Math.sin(i) * 3), 5, 5);
    }
    disc(c, '#ffffff', 37, 48, 5);
    r(c, '#d8f0ff', 60, 76, 7, 4);
  },
  'rusty-key': (c) => {
    disc(c, '#8f4a22', 48, 30, 21);
    disc(c, '#c06a34', 48, 29, 18);
    c.clearRect(40, 22, 16, 16);
    r(c, '#c06a34', 43, 46, 11, 44);
    r(c, '#8f4a22', 51, 46, 3, 44);
    r(c, '#c06a34', 54, 66, 14, 7);
    r(c, '#c06a34', 54, 79, 18, 8);
    r(c, '#e39a5a', 36, 16, 8, 4);
    r(c, '#e39a5a', 44, 52, 3, 12);
    r(c, '#7a3b1a', 46, 70, 4, 5);
  },
  'windup-robot': (c) => {
    r(c, '#ffd166', 74, 56, 9, 5); // key
    r(c, '#ffd166', 82, 49, 6, 19);
    r(c, '#4fa3b8', 26, 46, 48, 32); // body
    r(c, '#3a7f92', 26, 72, 48, 6);
    r(c, '#d8dfe6', 32, 18, 36, 26); // head
    r(c, '#14181d', 38, 26, 9, 9);
    r(c, '#14181d', 54, 26, 9, 9);
    r(c, '#ffe28a', 40, 28, 4, 4);
    r(c, '#ffe28a', 56, 28, 4, 4);
    r(c, '#8794a0', 40, 38, 20, 3);
    r(c, '#8794a0', 48, 9, 4, 9);
    disc(c, '#e2574c', 50, 8, 4);
    r(c, '#e2574c', 34, 52, 13, 13); // chest dials
    r(c, '#ffd166', 53, 52, 13, 5);
    r(c, '#ffd166', 53, 60, 13, 5);
    r(c, '#8794a0', 16, 50, 9, 22);
    r(c, '#8794a0', 30, 78, 14, F - 78);
    r(c, '#8794a0', 56, 78, 14, F - 78);
  },
  'bottle-message': (c) => {
    r(c, '#b98652', 41, 6, 14, 12); // cork
    r(c, '#7fc7ae', 39, 17, 18, 16);
    rows(c, '#7fc7ae', 48, 32, 4, [12, 16, 19, 21]);
    r(c, '#7fc7ae', 26, 48, 44, F - 48);
    r(c, '#f4ead0', 35, 44, 26, 40); // the rolled note
    r(c, '#d9c79c', 35, 44, 5, 40);
    r(c, '#d9c79c', 56, 44, 5, 40);
    r(c, '#e2574c', 35, 61, 26, 6);
    r(c, '#d8fff0', 30, 50, 4, 28);
    r(c, '#d8fff0', 42, 19, 3, 12);
    r(c, '#5aa38c', 26, 87, 44, 5);
  },
  'ancient-pot': (c) => {
    r(c, '#a2572f', 34, 14, 28, 7);
    r(c, '#c9753f', 38, 21, 20, 9);
    rows(c, '#c9753f', 48, 30, 5, [16, 24, 29, 32, 33, 33, 32, 29, 25, 20, 16, 14]);
    r(c, '#a2572f', 34, 86, 28, 6);
    r(c, '#a2572f', 14, 36, 6, 18); // handles
    r(c, '#a2572f', 14, 34, 16, 5);
    r(c, '#a2572f', 76, 36, 6, 18);
    r(c, '#a2572f', 66, 34, 16, 5);
    for (let i = 0; i < 8; i++) r(c, i % 2 ? '#3b2418' : '#f2dcb0', 17 + i * 8, 49 + (i % 2) * 4, 7, 5); // zigzag
    r(c, '#3b2418', 17, 44, 62, 3);
    r(c, '#3b2418', 17, 61, 62, 3);
    r(c, '#e39a66', 27, 38, 6, 5);
    r(c, '#6e3a20', 60, 66, 3, 12); // a crack
    r(c, '#6e3a20', 63, 74, 5, 3);
  },
  ammonite: (c) => {
    disc(c, '#9c7a52', 46, 58, 34);
    disc(c, '#d9bb86', 46, 58, 31);
    disc(c, '#9c7a52', 50, 56, 22);
    disc(c, '#cda973', 50, 56, 19);
    disc(c, '#8a6843', 52, 57, 12);
    disc(c, '#e6cd9c', 52, 57, 9);
    disc(c, '#8a6843', 53, 57, 4);
    for (let i = 0; i < 16; i++) { // ribs
      const a = (i / 16) * Math.PI * 2;
      for (let k = 23; k < 31; k += 3) r(c, '#ab8757', 46 + Math.cos(a) * k, 58 + Math.sin(a) * k, 4, 4);
    }
    r(c, '#d9bb86', 66, 68, 22, 22); // the opening
    r(c, '#6b4d31', 80, 71, 7, 17);
  },
  trilobite: (c) => {
    rows(c, '#6f6a78', 48, 12, 5, [14, 22, 27, 29, 29]);
    r(c, '#a7a2b4', 41, 14, 14, 21);
    disc(c, '#e9e4f2', 30, 26, 4);
    disc(c, '#e9e4f2', 66, 26, 4);
    for (let i = 0; i < 8; i++) { // segments
      const h = 27 - Math.max(0, i - 2) * 3;
      r(c, i % 2 ? '#7d7788' : '#918b9d', 48 - h, 38 + i * 6, h * 2, 5);
      r(c, '#b9b4c6', 42, 38 + i * 6, 12, 5);
    }
    rows(c, '#6f6a78', 48, 86, 3, [9, 5]);
  },
  geode: (c) => {
    rows(c, '#6d6258', 48, 22, 6, [18, 28, 34, 38, 40, 40, 39, 36, 32, 26, 18]);
    rows(c, '#d9cfe8', 48, 31, 6, [15, 23, 28, 30, 30, 28, 24, 18]);
    rows(c, '#8a4fd0', 48, 36, 6, [13, 20, 24, 25, 23, 18, 11]);
    const spikes: [number, number, number][] = [[34, 44, 12], [44, 40, 16], [56, 43, 14], [40, 58, 13], [52, 58, 16], [64, 56, 10], [30, 56, 9]];
    for (const [x, y, h] of spikes) {
      r(c, '#b983f5', x - 4, y + 4, 8, h);
      r(c, '#e6ccff', x - 2, y, 4, h);
    }
    r(c, '#ffffff', 45, 42, 3, 5);
    r(c, '#ffffff', 58, 60, 3, 5);
    r(c, '#8c8074', 22, 40, 6, 5);
  },
  'golden-crown': (c) => {
    r(c, '#d99f2b', 14, 66, 68, 24);
    r(c, '#f5c542', 14, 62, 68, 16);
    for (const [x, h] of [[14, 30], [40, 40], [66, 30]] as const) {
      r(c, '#f5c542', x, 62 - h, 16, h);
      r(c, '#d99f2b', x + 11, 62 - h, 5, h);
      disc(c, '#fff3c2', x + 8, 58 - h, 6);
    }
    r(c, '#f5c542', 30, 48, 10, 16);
    r(c, '#f5c542', 56, 48, 10, 16);
    disc(c, '#e2374f', 48, 76, 7);
    disc(c, '#3f8fe0', 26, 76, 5);
    disc(c, '#3f8fe0', 70, 76, 5);
    r(c, '#fff3c2', 18, 65, 28, 3);
    r(c, '#ffffff', 45, 72, 3, 3);
  },
  'pocket-watch': (c) => {
    ring(c, '#d9a640', 48, 14, 9, 5);
    r(c, '#b5832a', 42, 21, 12, 9);
    disc(c, '#b5832a', 48, 60, 32);
    disc(c, '#e9b73c', 48, 59, 29);
    disc(c, '#fbf6e6', 48, 60, 23);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      r(c, '#5b4a3a', 46 + Math.cos(a) * 18, 58 + Math.sin(a) * 18, 4, 4);
    }
    r(c, '#1e2430', 46, 44, 4, 18); // both hands at midnight
    r(c, '#e2374f', 50, 49, 3, 13);
    disc(c, '#1e2430', 48, 61, 4);
    r(c, '#fff3c2', 24, 42, 6, 8);
  },
  'amber-bug': (c) => {
    rows(c, '#b8620f', 48, 20, 6, [16, 26, 32, 35, 36, 36, 35, 34, 31, 27, 20, 12]);
    rows(c, '#f0982a', 48, 24, 6, [13, 22, 28, 31, 32, 32, 31, 29, 26, 21, 13]);
    rows(c, '#ffc058', 44, 30, 6, [12, 19, 22, 23, 22, 18, 11]);
    r(c, '#3a1f12', 44, 44, 9, 24); // bug
    r(c, '#3a1f12', 43, 37, 11, 8);
    for (let i = 0; i < 3; i++) {
      r(c, '#3a1f12', 34, 47 + i * 7, 10, 3);
      r(c, '#3a1f12', 53, 47 + i * 7, 10, 3);
      r(c, '#3a1f12', 32, 48 + i * 8, 3, 6);
      r(c, '#3a1f12', 62, 48 + i * 8, 3, 6);
    }
    r(c, '#3a1f12', 41, 30, 3, 8);
    r(c, '#3a1f12', 53, 30, 3, 8);
    r(c, '#fff0c4', 27, 38, 6, 12);
    r(c, '#fff0c4', 34, 31, 8, 4);
  },
  'dino-egg': (c) => {
    r(c, '#8a6a3c', 14, 80, 68, 12); // nest
    for (let i = 0; i < 9; i++) r(c, i % 2 ? '#a98450' : '#6f5430', 12 + i * 8, 76 + (i % 3) * 3, 12, 5);
    rows(c, '#cfe0b4', 48, 12, 6, [10, 17, 22, 25, 27, 28, 28, 27, 26, 24, 20, 16]);
    for (const [x, y, s] of [[38, 30, 6], [58, 38, 7], [42, 50, 8], [62, 58, 5], [32, 58, 5], [50, 22, 4], [52, 68, 6]]) disc(c, '#7fa35e', x, y, s);
    r(c, '#f4fbe6', 33, 26, 5, 14);
    r(c, '#40503a', 48, 36, 3, 6); // a hairline crack…
    r(c, '#40503a', 51, 41, 6, 3);
    r(c, '#40503a', 56, 43, 3, 7);
  },
  'trex-tooth': (c) => {
    rows(c, '#8b6a4a', 48, 8, 5, [15, 17, 17, 16]); // root
    for (let i = 0; i < 13; i++) {
      const h = 17 - i * 1.25;
      r(c, '#f0e6cc', 46 + i * 1.2 - h, 28 + i * 5, h * 2, 5);
      r(c, '#d2c29c', 46 + i * 1.2 + h - 5, 28 + i * 5, 5, 5);
      if (i % 2) r(c, '#f0e6cc', 46 + i * 1.2 - h - 3, 28 + i * 5, 3, 3); // serrations
    }
    r(c, '#fffaf0', 36, 34, 5, 26);
    r(c, '#6e5238', 36, 14, 4, 10);
    r(c, '#6e5238', 50, 12, 4, 12);
  },
  meteorite: (c) => {
    rows(c, '#3a3440', 48, 24, 6, [16, 28, 35, 39, 41, 41, 40, 38, 34, 28, 18]);
    rows(c, '#565060', 44, 28, 6, [12, 22, 28, 31, 32, 31, 29, 25, 18]);
    for (const [x, y, s] of [[32, 44, 7], [54, 38, 5], [48, 60, 9], [68, 56, 6], [30, 66, 5]]) {
      disc(c, '#2a2530', x, y, s);
      disc(c, '#474150', x + 1, y + 2, s - 3);
    }
    r(c, '#ff7b2e', 58, 48, 4, 9); // still glowing in the cracks
    r(c, '#ffb347', 62, 55, 8, 3);
    r(c, '#ff7b2e', 38, 74, 9, 3);
    r(c, '#ffb347', 44, 70, 3, 5);
    r(c, '#8b8496', 26, 36, 10, 3);
  },
  'giant-diamond': (c) => {
    rows(c, '#8fe3ff', 48, 24, 5, [24, 29, 34, 38]);
    for (let i = 0; i < 16; i++) r(c, '#5cc4ee', 48 - (38 - i * 2.4), 44 + i * 3, (38 - i * 2.4) * 2, 3);
    for (let i = 0; i < 16; i++) r(c, '#b9f1ff', 48 - (18 - i * 1.1), 44 + i * 3, (18 - i * 1.1) * 2, 3);
    r(c, '#e8fbff', 32, 26, 30, 14);
    r(c, '#3fa3d4', 10, 42, 76, 3);
    r(c, '#ffffff', 26, 30, 7, 7);
    r(c, '#ffffff', 40, 50, 4, 16);
    for (const [x, y] of [[80, 18], [14, 66]]) {
      r(c, '#ffffff', x - 1, y - 7, 3, 15);
      r(c, '#ffffff', x - 7, y - 1, 15, 3);
    }
  },
  'mammoth-tusk': (c) => {
    for (let i = 0; i < 26; i++) {
      const a = 0.35 + (i / 25) * 2.75;
      const w = 17 - i * 0.5;
      const x = 50 + Math.cos(a) * 32;
      const y = 48 + Math.sin(a) * 32;
      r(c, '#efe2c2', x - w / 2, y - w / 2, w, w);
    }
    for (let i = 2; i < 24; i += 2) {
      const a = 0.35 + (i / 25) * 2.75;
      r(c, '#fffaf0', 50 + Math.cos(a) * 28, 48 + Math.sin(a) * 28, 4, 4);
      if (i % 6 === 2) r(c, '#b39b6c', 50 + Math.cos(a) * 34, 48 + Math.sin(a) * 34, 4, 5);
    }
    r(c, '#a08656', 70, 48, 20, 8); // broken end
    r(c, '#7d6640', 74, 50, 12, 4);
  },
  'mystery-cube': (c) => {
    r(c, '#241c3a', 18, 26, 60, 60);
    r(c, '#33284f', 18, 26, 60, 10);
    r(c, '#49e6c4', 26, 40, 44, 4);
    r(c, '#49e6c4', 26, 74, 44, 4);
    r(c, '#49e6c4', 26, 40, 4, 38);
    r(c, '#49e6c4', 66, 40, 4, 38);
    disc(c, '#1a6f66', 48, 59, 12);
    disc(c, '#8dffe6', 48, 59, 9);
    disc(c, '#ffffff', 48, 59, 4);
    r(c, '#49e6c4', 46, 44, 4, 5);
    r(c, '#49e6c4', 46, 70, 4, 4);
    r(c, '#49e6c4', 30, 57, 6, 4);
    r(c, '#49e6c4', 60, 57, 6, 4);
    for (const x of [22, 70]) r(c, '#8dffe6', x, 29, 4, 4);
  },
  'garden-gnome': (c) => {
    rows(c, '#d8382f', 48, 2, 5, [3, 6, 9, 12, 15, 18, 20]); // hat
    r(c, '#f3c39c', 34, 36, 28, 14);
    r(c, '#1e2430', 40, 40, 4, 5);
    r(c, '#1e2430', 53, 40, 4, 5);
    disc(c, '#e8917a', 48, 47, 5);
    rows(c, '#f6f3ea', 48, 50, 5, [17, 17, 14, 10, 6]); // beard
    r(c, '#3f78c0', 27, 58, 42, 26);
    rows(c, '#f6f3ea', 48, 56, 5, [15, 12, 9, 5]);
    r(c, '#5b3a20', 27, 74, 42, 5);
    r(c, '#f5c542', 44, 73, 8, 7);
    r(c, '#5b3a20', 29, 84, 16, F - 84);
    r(c, '#5b3a20', 51, 84, 16, F - 84);
  },
  'oil-lantern': (c) => {
    ring(c, '#8794a0', 48, 18, 14, 4);
    r(c, '#4c5a49', 36, 24, 24, 8);
    r(c, '#4c5a49', 30, 30, 36, 6);
    r(c, '#ffe9b0', 32, 36, 32, 34); // glass
    rows(c, '#ff9d2e', 48, 44, 5, [3, 6, 8, 8, 5]);
    rows(c, '#fff3c2', 48, 52, 4, [2, 4, 3]);
    r(c, '#8794a0', 28, 34, 4, 38);
    r(c, '#8794a0', 64, 34, 4, 38);
    r(c, '#ffffff', 36, 40, 3, 20);
    r(c, '#4c5a49', 28, 70, 40, 8);
    r(c, '#657a60', 24, 78, 48, F - 78);
  },
  'pirate-chest': (c) => {
    rows(c, '#8a5228', 48, 26, 5, [30, 36, 39, 40]);
    r(c, '#f5c542', 14, 44, 68, 9); // spilling gold
    for (const [x, y] of [[20, 42], [32, 39], [45, 41], [58, 38], [70, 42]]) disc(c, '#ffd96b', x, y + 2, 6);
    r(c, '#8a5228', 8, 53, 80, 39);
    r(c, '#6b3d1b', 8, 66, 80, 3);
    r(c, '#6b3d1b', 8, 80, 80, 3);
    for (const x of [14, 74]) {
      r(c, '#c79a3c', x, 53, 8, 39);
      r(c, '#c79a3c', x, 28, 8, 15);
    }
    r(c, '#c79a3c', 8, 53, 80, 5);
    r(c, '#c79a3c', 40, 56, 16, 17);
    r(c, '#1e1208', 46, 61, 4, 8);
    r(c, '#e2374f', 38, 41, 7, 6);
  },
  'frozen-compass': (c) => {
    disc(c, '#7a5a2a', 48, 56, 33);
    disc(c, '#cf9f45', 48, 55, 30);
    disc(c, '#e9f7ff', 48, 56, 24);
    for (const [x, y] of [[46, 34], [46, 74], [26, 54], [66, 54]]) r(c, '#1e2430', x, y, 4, 4);
    for (let i = 0; i < 8; i++) { // needle
      r(c, '#e2374f', 48 + i * 2, 54 - i * 2, 5, 5);
      r(c, '#7f8a96', 44 - i * 2, 58 + i * 2, 5, 5);
    }
    disc(c, '#1e2430', 48, 57, 4);
    r(c, '#bfeaff', 14, 76, 24, 16); // ice
    r(c, '#bfeaff', 22, 68, 10, 10);
    r(c, '#bfeaff', 58, 80, 26, 12);
    r(c, '#ffffff', 17, 78, 6, 5);
    r(c, '#ffffff', 62, 82, 7, 4);
    for (const x of [22, 34, 62, 72]) r(c, '#d9f4ff', x, 24 + (x % 5), 5, 14); // icicles
  },
  'golden-scarab': (c) => {
    r(c, '#c48f2a', 10, 40, 16, 5); // legs
    r(c, '#c48f2a', 70, 40, 16, 5);
    r(c, '#c48f2a', 8, 58, 16, 5);
    r(c, '#c48f2a', 72, 58, 16, 5);
    r(c, '#c48f2a', 12, 76, 16, 5);
    r(c, '#c48f2a', 68, 76, 16, 5);
    rows(c, '#e9b73c', 48, 12, 5, [10, 15, 17]);
    r(c, '#1f8a8a', 28, 28, 40, 12);
    rows(c, '#f0be48', 48, 41, 6, [24, 27, 28, 28, 26, 23, 18, 11]);
    r(c, '#a8741f', 46, 41, 4, 47);
    rows(c, '#27a7a0', 36, 48, 6, [5, 7, 7, 6, 4]);
    rows(c, '#27a7a0', 60, 48, 6, [5, 7, 7, 6, 4]);
    disc(c, '#e2374f', 48, 20, 5);
    r(c, '#fff3c2', 27, 46, 4, 14);
  },
  'squirrel-stash': (c) => {
    const nut = (x: number, y: number) => {
      rows(c, '#b87333', x, y + 9, 4, [11, 11, 10, 8, 5, 2]);
      rows(c, '#6e4524', x, y, 5, [8, 13]);
      r(c, '#6e4524', x - 2, y - 5, 4, 6);
      r(c, '#e0a565', x - 7, y + 12, 3, 9);
    };
    nut(30, 34);
    nut(64, 36);
    nut(47, 18);
    nut(20, 60);
    nut(74, 60);
    nut(47, 56);
    r(c, '#5d9a5a', 34, 84, 16, 6);
    r(c, '#74b56c', 54, 82, 18, 6);
  },
  'game-cartridge': (c) => {
    r(c, '#5f6672', 18, 16, 60, 70);
    r(c, '#474d58', 18, 16, 60, 5);
    for (const x of [24, 68]) for (let i = 0; i < 5; i++) r(c, '#474d58', x - 3, 22 + i * 5, 10, 2);
    r(c, '#7b3fd0', 27, 32, 42, 40); // label
    r(c, '#38e1ff', 27, 32, 42, 5);
    const art = ['..#...#..', '...###...', '..#####..', '.##.#.##.', '#########', '#.#####.#', '...#.#...'];
    art.forEach((row, y) => [...row].forEach((ch, x) => ch === '#' && r(c, '#8dff9e', 34 + x * 3, 43 + y * 3, 3, 3)));
    r(c, '#ffd166', 32, 67, 32, 3);
    for (let i = 0; i < 6; i++) r(c, '#e9b73c', 28 + i * 7, 86, 4, 6);
  },
  'obsidian-shard': (c) => {
    for (let i = 0; i < 17; i++) {
      const h = 4 + Math.min(i, 11) * 2 - Math.max(0, i - 13) * 2;
      r(c, '#17131f', 50 - i * 0.6 - h, 8 + i * 5, h * 2, 5);
      r(c, '#3b3154', 50 - i * 0.6 - h, 8 + i * 5, h * 0.8, 5);
      if (i > 2) r(c, '#6d5c96', 50 - i * 0.6 - 2, 8 + i * 5, 4, 5);
    }
    r(c, '#d9ccff', 41, 34, 3, 18);
    r(c, '#ffffff', 36, 56, 3, 10);
    r(c, '#ff7b2e', 22, 88, 52, 4); // ember glow at the base
    r(c, '#ffb347', 34, 86, 26, 3);
  },
};

/** Test/dev helper: ids that have art. */
export const paintedTreasures = (): string[] => Object.keys(P);

const cache = new Map<string, HTMLCanvasElement>();

export function treasureSprite(id: string): HTMLCanvasElement {
  let canvas = cache.get(id);
  if (canvas) return canvas;
  canvas = document.createElement('canvas');
  canvas.width = canvas.height = TREASURE_PX;
  const c = canvas.getContext('2d', { willReadFrequently: true })!;
  (P[id] ?? P['mystery-cube'])(c);
  finishProps(canvas, '#14101a', 0.9);
  cache.set(id, canvas);
  return canvas;
}

const urls = new Map<string, string>();
/** For the Base-o-pedia and find cards (show with image-rendering: pixelated). */
export function treasureURL(id: string): string {
  let url = urls.get(id);
  if (!url) urls.set(id, (url = treasureSprite(id).toDataURL()));
  return url;
}
