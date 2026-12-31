import type { BoundedContext, Entity } from "@sincpro/client-framework";
import type { Meta } from "@sincpro/criteria";
import type { ViewSpec } from "@sincpro/web-composer";
import {
  type Addition,
  joinedAdditions,
  withoutNeighbour,
} from "@sincpro/web-framework/core/extension";
import type { RecordView } from "@sincpro/web-framework/web/workspace/recordView";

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
  /** Its views: an entity's (`entityView`), a named list's (`listView`), a screen of its own
   *  (`screenView`), and the ways of looking at one record, of its entities or of another
   *  module's (`defineView`). */
  views?: readonly (ViewSpec | RecordView)[] | undefined;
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
  const views = all.flatMap((one) => one.views ?? []);
  const isOfRecord = (one: ViewSpec | RecordView): one is RecordView => "addition" in one;
  const additions = joinedAdditions(
    ...all.map((one) => one.additions ?? []),
    views.filter(isOfRecord).map((one) => one.addition),
  );
  for (const { point, id, neighbour } of withoutNeighbour(additions, names))
    console.warn(
      `[web-framework] "${id}" goes beside "${neighbour}", which nobody adds to "${point}": it is drawn in the order it was given.`,
    );
  return {
    boundedContexts: [...new Set(all.flatMap((one) => one.boundedContexts ?? []))],
    views: views.filter((one): one is ViewSpec => !isOfRecord(one)),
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
