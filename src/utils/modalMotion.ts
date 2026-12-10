/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export const MODAL_BACKDROP_MOTION = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
  transition: { duration: 0.18, ease: [0.16, 1, 0.3, 1] as const },
};

export const MODAL_SPRING_MOTION = {
  initial: { opacity: 0, scale: 0.94, y: 12 },
  animate: { opacity: 1, scale: 1, y: 0 },
  exit: { opacity: 0, scale: 0.96, y: 8 },
  transition: { type: 'spring' as const, stiffness: 420, damping: 32, mass: 0.85 },
};

export const SHEET_SPRING_MOTION = {
  initial: { opacity: 0, scale: 0.95, y: 20 },
  animate: { opacity: 1, scale: 1, y: 0 },
  exit: { opacity: 0, scale: 0.96, y: 14 },
  transition: { type: 'spring' as const, stiffness: 400, damping: 30, mass: 0.85 },
};
