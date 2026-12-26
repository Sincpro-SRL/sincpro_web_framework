import { type DockAction } from "@sincpro/web-ui";
import { useCallback, useState } from "react";

/**
 * What the records of a screen offer in its dock, by the block that draws each one: the workflow has
 * ONE place, whoever's step it is.
 */
export function useOffers(): [
  offered: readonly DockAction[],
  offerInDock: (block: string, actions: readonly DockAction[]) => void,
] {
  const [byBlock, setByBlock] = useState<ReadonlyMap<string, readonly DockAction[]>>(
    () => new Map(),
  );
  const offerInDock = useCallback((block: string, actions: readonly DockAction[]) => {
    setByBlock((now) => {
      if (actions.length === 0 && !now.has(block)) return now;
      const next = new Map(now);
      if (actions.length === 0) next.delete(block);
      else next.set(block, actions);
      return next;
    });
  }, []);
  // The same record in two blocks offers its steps once.
  const offered = [
    ...new Map([...byBlock.values()].flat().map((one) => [one.id, one])).values(),
  ];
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
