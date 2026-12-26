import { type Entity } from "@sincpro/client-framework";
import type { Meta } from "@sincpro/criteria";
import { type ViewSpec } from "@sincpro/web-composer";
import {
  type Addition,
  joinedAdditions,
  withoutNeighbour,
} from "@sincpro/web-framework/core/extension";

/**
 * What one bounded context brings to the workspace, in one value.
 *
 *     // domains/billing/entrypoints/admin/index.ts
 *     export const billing: BoundedContextScreens = {
 *       name: "billing",
 *       entities: [invoices, payments],
 *       metas: metasOf(contract),
 *       views: [entityView(invoices, …), entityView(payments, …)],
 *       additions: [recordPoint(members).add({ id: "billing.dues", Block: Dues })],
 *     };
 *
 *     <SincproApp operations={operations} boundedContexts={[members, billing]} />
 *
 * Context: an application was put together from parallel lists — every context's entities in one
 * file, their models in another, their views in a third —, so adding a context touched four files
 * and forgetting one showed late: a list with rows and no columns. Here a context is there whole
 * or is not there.
 */
export type BoundedContextScreens = {
  /** Its name, once per application; its pieces' ids start with it (`billing.dues`). */
  name: string;
  /** Its views — `entityView(…)`, `screenView(…)`. None of its own: `[]`. */
  views: readonly ViewSpec[];
  /** Its entities: a relation to one of them is drawn with it, in anybody's screen. */
  entities?: readonly Entity[] | undefined;
  /** Its models by entity key (`metasOf(contract)`), when its entities do not carry them. */
  metas?: Readonly<Record<string, Meta>> | undefined;
  /** Its domain events' definitions (`eventMetasOf(contract)`). */
  events?: Readonly<Record<string, Meta>> | undefined;
  /** What it adds to other contexts' screens (`ExtensionPoint.add`). */
  additions?: readonly Addition[] | undefined;
};

/** Every context's part, each kind in one list. The same context given twice is one; two that
 *  bear one name are a mistake. */
export function joinedScreens(contexts: readonly BoundedContextScreens[]) {
  const all = [...new Set(contexts)];
  const names = all.map((one) => one.name);
  const twice = names.find((name, at) => names.indexOf(name) !== at);
  if (twice !== undefined)
    throw new Error(`Two bounded contexts are named "${twice}": each has its own name.`);
  const additions = joinedAdditions(...all.map((one) => one.additions ?? []));
  for (const { point, id, neighbour } of withoutNeighbour(additions, names))
    console.warn(
      `[web-framework] "${id}" goes beside "${neighbour}", which nobody adds to "${point}": it is drawn in the order it was given.`,
    );
  return {
    views: all.flatMap((one) => one.views),
    entities: [...new Set(all.flatMap((one) => one.entities ?? []))],
    metas: Object.assign({}, ...all.map((one) => one.metas)) as Readonly<
      Record<string, Meta>
    >,
    events: Object.assign({}, ...all.map((one) => one.events)) as Readonly<
      Record<string, Meta>
    >,
    additions,
  };
}
