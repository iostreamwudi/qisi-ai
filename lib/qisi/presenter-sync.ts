import type { QuizQuestion, Slide } from '@openmaic/dsl';

export const PRESENTER_CHANNEL_PREFIX = 'qisi-presenter-v1:';

export type PresentationItem =
  | {
      kind: 'slide';
      id: string;
      title: string;
      slide: Slide;
    }
  | {
      kind: 'quiz';
      id: string;
      title: string;
      questions: QuizQuestion[];
    };

export type PresenterSyncMessage =
  | { type: 'AUDIENCE_READY' }
  | {
      type: 'SYNC_DECK';
      courseTitle: string;
      items: PresentationItem[];
      /** Legacy fallback for older open audience tabs */
      slides?: Slide[];
      index: number;
      revealedCount: number;
    }
  | {
      type: 'SYNC_STATE';
      index: number;
      revealedCount: number;
    }
  | {
      type: 'LASER';
      x: number | null;
      y: number | null;
    }
  | {
      type: 'INK_POINT';
      action: 'start' | 'move' | 'end';
      x: number;
      y: number;
      color: string;
    }
  | { type: 'INK_CLEAR' }
  | { type: 'AUDIENCE_NAV'; delta: 1 | -1 }
  | { type: 'PRESENTER_CLOSED' };

export function createPresenterChannel(channelKey: string): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return null;
  return new BroadcastChannel(`${PRESENTER_CHANNEL_PREFIX}${channelKey}`);
}
