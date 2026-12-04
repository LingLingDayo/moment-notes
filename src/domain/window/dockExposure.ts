export type DockExposure = 'expanded' | 'collapsing' | 'collapsed' | 'expanding';

type DockExposureEvent =
  | { type: 'pointer'; inside: boolean; atEdge: boolean }
  | { type: 'pin' }
  | { type: 'reset' }
  | { type: 'animation-finished' };

export const nextDockExposure = (current: DockExposure, event: DockExposureEvent): DockExposure => {
  switch (event.type) {
    case 'pointer':
      if (current === 'expanded' || current === 'expanding') {
        return event.inside ? current : 'collapsing';
      }
      return event.atEdge ? 'expanding' : current;
    case 'pin':
      return current === 'collapsed' || current === 'collapsing' ? 'expanding' : current;
    case 'reset':
      return 'expanded';
    case 'animation-finished':
      if (current === 'collapsing') return 'collapsed';
      if (current === 'expanding') return 'expanded';
      return current;
  }
};
