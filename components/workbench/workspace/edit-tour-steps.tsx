import type { TourStep } from './tour-steps';

const PANE = '[data-testid="workspace-classroom-pane"]';

export const EDIT_TOUR_STEPS: readonly TourStep[] = [
  { id: 'edit.canvas', target: [[`${PANE} [data-maic-stage-card]`]] },
  {
    id: 'edit.pages',
    target: [
      [`${PANE} [data-testid="edit-rail-toggle"]`, `${PANE} [data-testid="edit-page-indicator"]`],
    ],
  },
  {
    id: 'edit.bar',
    target: [[`${PANE} [data-testid="edit-bar-pill"]`]],
  },
  { id: 'edit.timeline', target: [[`${PANE} [data-testid="edit-dock-timeline"]`]] },
  { id: 'edit.learn', target: [[`${PANE} [data-testid="workbench-mode-learning"]`]] },
  { id: 'edit.chat', target: [['[data-testid="workspace-chat-pane"]']] },
];

const FULLSCREEN_EDIT_TOUR_STEPS = EDIT_TOUR_STEPS.filter((step) => step.id !== 'edit.chat');

export function editTourSteps(fullscreen: boolean): readonly TourStep[] {
  return fullscreen ? FULLSCREEN_EDIT_TOUR_STEPS : EDIT_TOUR_STEPS;
}
