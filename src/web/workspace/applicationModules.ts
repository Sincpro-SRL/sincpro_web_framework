import type { BoundedContext, Entity } from "@sincpro/client-framework";
import type { Meta } from "@sincpro/criteria";
import type { ViewSpec } from "@sincpro/web-composer";
import {
  type Addition,
  joinedAdditions,
  withoutNeighbour,
} from "@sincpro/web-framework/core/extension";

/**
 * What one area of the business brings to an application, in one value: another application
 * mounts it the same.
 *
 *     // domains/billing/entrypoints/admin/index.ts
 *     export const billing: ApplicationModule = {
 *       name: "billing",
 *       boundedContexts: [billingBoundedContext],
 *       entities: [invoices, payments],
 *       views: [entityView(invoices, …), entityView(payments, …)],
 *       additions: [recordPoint(members).add({ id: "billing.dues", Block: Dues })],
 *     };
 *
 *     <UserWorkspace modules={[members, billing]} />
 *
 * Context: an application was put together from parallel lists — every context's entities in one
 * file, their models in another, their views in a third —, so adding a context touched four files
 * and forgetting one showed late: a list with rows and no columns. Here a module is there whole
 * or is not there. It is not a bounded context: one may have several, or none — a calculator, a
 * printer.
 */
export type ApplicationModule = {
  /** Its name, once per application; its pieces' ids start with it (`billing.dues`). */
  name: string;
  /**
   * The bounded contexts whose use cases answer its screens: each reading and each write goes
   * through them (`boundedContextOperations`). Without them, the workspace's `operations`.
   */
  boundedContexts?: readonly BoundedContext[] | undefined;
  /** Its views — `entityView(…)`, `screenView(…)`. */
  views?: readonly ViewSpec[] | undefined;
  /** Its entities: a relation to one of them is drawn with it, in anybody's screen. */
  entities?: readonly Entity[] | undefined;
  /** Its models by entity key (`metasOf(contract)`), when its entities do not carry them. */
  metas?: Readonly<Record<string, Meta>> | undefined;
  /** Its domain events' definitions (`eventMetasOf(contract)`). */
  events?: Readonly<Record<string, Meta>> | undefined;
  /** What it adds to other modules' screens (`ExtensionPoint.add`). */
  additions?: readonly Addition[] | undefined;
};

/** Every module's part, each kind in one list. The same module given twice is one; two that bear
 *  one name are a mistake. */
export function joinedModules(modules: readonly ApplicationModule[]) {
  const all = [...new Set(modules)];
  const names = all.map((one) => one.name);
  const twice = names.find((name, at) => names.indexOf(name) !== at);
  if (twice !== undefined)
    throw new Error(`Two modules are named "${twice}": each has its own name.`);
  const additions = joinedAdditions(...all.map((one) => one.additions ?? []));
  for (const { point, id, neighbour } of withoutNeighbour(additions, names))
    console.warn(
      `[web-framework] "${id}" goes beside "${neighbour}", which nobody adds to "${point}": it is drawn in the order it was given.`,
    );
  return {
    boundedContexts: [...new Set(all.flatMap((one) => one.boundedContexts ?? []))],
    views: all.flatMap((one) => one.views ?? []),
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
