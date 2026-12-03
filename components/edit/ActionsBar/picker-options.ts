import type { Action } from '@/lib/types/action';
import type { SceneType } from '@/lib/types/stage';
import { hasDiscussion } from './actions-edit';
import { ELEMENT_BOUND } from './cue-meta';

/** Addable cue types offered in the picker's "action" group (before discussion). */
const CUE_ORDER = ['speech', 'spotlight', 'laser'] as const;

export type PickerType = (typeof CUE_ORDER)[number] | 'discussion';
export interface PickerOption {
  type: PickerType;
  disabled: boolean;
}

/**
 * Element-bound cues (spotlight/laser) need a slide canvas to bind to, so they
 * are only offered on slide scenes — mirrors the old header-palette filter.
 * Discussion is terminal + at-most-one, so it is disabled when one exists.
 */
export function pickerOptions(sceneType: SceneType, actions: Action[]): PickerOption[] {
  void sceneType;
  void actions;
  void ELEMENT_BOUND;
  void hasDiscussion;
  // Pure single-teacher lesson-prep mode: only offer adding teacher speech script cards (no spotlight / discussion).
  return [{ type: 'speech', disabled: false }];
}
