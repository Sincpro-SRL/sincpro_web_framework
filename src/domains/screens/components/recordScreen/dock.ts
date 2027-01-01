"use client";

import { inDocumentOrder } from "@sincpro/web-framework/domains/common/entrypoints/internal";
import type { DockAction } from "@sincpro/web-ui";
import { type RefObject, useCallback, useState } from "react";

/** What a block offers in the dock: its record's steps, and where on the page it is drawn. */
export type BlockOffer = {
  actions: readonly DockAction[];
  place: RefObject<Element | null>;
};

/** Tells the dock what a block offers; `null` once it offers nothing. */
export type OfferInDock = (block: string, offer: BlockOffer | null) => void;

/**
 * What the records of a screen offer in its dock, by the block that draws each one: the workflow has
 * ONE place, whoever's step it is. They come in the order of the page, never in the one they were
 * offered: a record that is typed into and saved offers its steps again, after all the others.
 */
export function useOffers(): [offered: readonly DockAction[], offerInDock: OfferInDock] {
  const [byBlock, setByBlock] = useState<ReadonlyMap<string, BlockOffer>>(() => new Map());
  const offerInDock = useCallback<OfferInDock>((block, offer) => {
    setByBlock((now) => {
      if (offer === null && !now.has(block)) return now;
      const next = new Map(now);
      if (offer === null) next.delete(block);
      else next.set(block, offer);
      return next;
    });
  }, []);
  const written = [...byBlock.values()]
    .sort((one, other) => inDocumentOrder(one.place.current, other.place.current))
    .flatMap((offer) => offer.actions);
  // The same record in two blocks offers its steps once.
  const offered = [...new Map(written.map((one) => [one.id, one])).values()];
  return [offered, offerInDock];
}

/**
 * What the dock draws after the screen's own actions, with ONE call to action: the screen's own;
 * when it has none, the first a block gives. The rest of the blocks' wait in «More», in sight when
 * the screen has no step of its own.
 */
export function besideTheScreens(
  own: readonly DockAction[],
  offered: readonly DockAction[],
): DockAction[] {
  const calling = own.some((one) => one.primary === true)
    ? undefined
    : offered.find((one) => one.primary === true);
  return [
    ...(calling === undefined ? [] : [calling]),
    ...offered
      .filter((one) => one !== calling)
      .map((one) => ({ ...one, primary: undefined, tucked: own.length > 0 || one.tucked })),
  ];
}
