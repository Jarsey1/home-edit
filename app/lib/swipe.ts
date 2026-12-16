/** Width (px) of the revealed swipe action behind a card. */
export const SWIPE_ACTION_WIDTH = 88;

/** Movement (px) before a drag locks to an axis. */
export const SWIPE_LOCK_THRESHOLD = 8;

/**
 * Decide whether a released swipe card should snap open (action revealed)
 * or closed. `offset` is the card's x translation (0 closed, negative
 * swiped left); `velocityX` is in px/ms (negative = moving left).
 * A fast flick wins over position; otherwise the halfway point decides.
 * A full swipe never deletes — it only reveals the action.
 */
export function shouldSnapOpen(offset: number, velocityX: number): boolean {
  if (velocityX <= -0.45) return offset < -SWIPE_LOCK_THRESHOLD;
  if (velocityX >= 0.45) return false;
  return offset <= -SWIPE_ACTION_WIDTH / 2;
}

/** Clamp a drag offset: never right of closed, slight overshoot past open. */
export function clampSwipeOffset(offset: number): number {
  return Math.min(0, Math.max(-SWIPE_ACTION_WIDTH - 24, offset));
}
