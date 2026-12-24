import type { DefId, Mode } from '../core/types';

/** What each mode is called and shown as. */
export const MODES: Record<Mode, { icon: string; name: string; blurb: string; note?: string; picture: DefId }> = {
  creative: {
    icon: '🎨',
    name: 'Creative',
    blurb: 'Every room is yours. Build anything you can dream up.',
    picture: 'arcade_3x1',
  },
  adventure: {
    icon: '🧭',
    name: 'Adventure',
    blurb: 'Start with a hole in the ground and grow it into the greatest secret base ever.',
    note: '🚧 Early version! Earn gems and grow. Newcomers and more rooms are on their way.',
    picture: 'gemmine_3x2',
  },
};
