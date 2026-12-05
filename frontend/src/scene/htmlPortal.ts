import type { RefObject } from 'react';

/** Shared portal target for all drei <Html> labels (set by Scene). */
const ref: RefObject<HTMLElement> = { current: null as any };

export function setHtmlPortalTarget(el: HTMLElement | null) {
  ref.current = el as HTMLElement;
}

export function getHtmlPortalTarget(): RefObject<HTMLElement> {
  return ref;
}
