/**
 * Orders two pieces as they are written on the page: what registers itself does it when it can —
 * once it is read, once it is saved —, and that is never the order a person reads. One that is
 * not in the document yet goes last.
 */
export function inDocumentOrder(one: Element | null, other: Element | null): number {
  if (one === other) return 0;
  if (one === null) return 1;
  if (other === null) return -1;
  return one.compareDocumentPosition(other) & 4 /* FOLLOWING */ ? -1 : 1;
}
