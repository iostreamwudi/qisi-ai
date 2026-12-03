import { AtSign, Paperclip, Sparkles, type LucideIcon } from 'lucide-react';

export type TourView = 'home' | 'courses' | 'classroom';

export type TourTarget = string | { readonly selector: string; readonly max: number };

export interface TourStep {
  readonly id: string;
  readonly view?: TourView;
  readonly target: readonly (readonly TourTarget[])[] | null;
  readonly passThrough?: boolean;
  readonly nextLabel?: string;
  readonly lines?: readonly { readonly icon: LucideIcon; readonly key: string }[];
  readonly action?: 'openGuide' | 'examples';
  readonly needsGuide?: boolean;
}

const HOME_COMPOSER = '[data-testid="pro-workspace-home"] .ws-composer';

/** Qisi AI Pure Teacher Lesson-Prep Tour (5 crisp steps, zero demo-course/multi-agent steps). */
export const TOUR_STEPS: readonly TourStep[] = [
  { id: 'welcome', view: 'home', target: null },
  {
    id: 'start',
    view: 'home',
    target: [
      ['[data-testid="pro-workspace-new-session"]', '[data-testid="pro-nav-search"]'],
      ['[data-testid="pro-workspace-new-session-mini"]', '[data-testid="pro-nav-search-mini"]'],
    ],
  },
  {
    id: 'conversations',
    view: 'home',
    target: [
      ['[data-testid="pro-nav-my-courses"]', '[data-testid="pro-nav-list-heading"]'],
      ['[data-testid="pro-nav-mini-sessions"]'],
    ],
  },
  {
    id: 'account',
    view: 'home',
    target: [['[data-testid="pro-rail-utilities"]'], ['[data-testid="pro-rail-utilities-mini"]']],
  },
  {
    id: 'try',
    view: 'home',
    target: [[HOME_COMPOSER]],
    lines: [
      { icon: Paperclip, key: 'workspace.tour.try.attach' },
      { icon: AtSign, key: 'workspace.tour.try.mention' },
      { icon: Sparkles, key: 'workspace.tour.try.skill' },
    ],
    action: 'examples',
  },
];

export const TOUR_EXAMPLES = ['sky', 'interest', 'teach'] as const;
