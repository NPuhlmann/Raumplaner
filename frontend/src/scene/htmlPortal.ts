import type { RefObject } from 'react';

/** Shared portal target for all drei <Html> labels (set by Scene). */
const ref: RefObject<HTMLElement | null> = { current: null };

export function setHtmlPortalTarget(el: HTMLElement | null) {
  ref.current = el;
}

export function getHtmlPortalTarget(): RefObject<HTMLElement> {
  // drei tippt `portal` als RefObject<HTMLElement>; bis Scene das Ziel per
  // Effekt gesetzt hat, ist current noch null.
  return ref as RefObject<HTMLElement>;
}
