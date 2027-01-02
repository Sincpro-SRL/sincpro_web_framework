import type * as client from "@sincpro/client-framework/composition";
import type { ViewSpec } from "@sincpro/web-composer";
import type { RecordView } from "@sincpro/web-framework/domains/views/entrypoints";

/** What a module of the web shows: a view of the workspace — an entity's (`entityView`), a named
 *  list's (`listView`), a screen of its own (`screenView`) —, or one more way of looking at a record,
 *  its own or another module's (`defineView`). */
export type ModuleView = ViewSpec | RecordView;

/**
 * What one area of the business brings to an application of the web, in one value: the client's
 * `ApplicationModule`, whose views are a workspace's.
 *
 *     export const billing: ApplicationModule = {
 *       name: "billing",
 *       boundedContexts: [billingBoundedContext],
 *       entities: [invoices, payments],
 *       views: [entityView(invoices, …), entityView(payments, …)],
 *       additions: [recordPoint(members).add({ id: "billing.dues", Block: Dues })],
 *     };
 *
 *     <UserWorkspace modules={[members, billing]} />
 */
export type ApplicationModule = client.ApplicationModule<ModuleView>;

/** The views a workspace opens by themselves. A way of looking at a record is found on that record:
 *  its module's additions already carry it. */
export const workspaceViewsOf = (views: readonly ModuleView[]): readonly ViewSpec[] =>
  views.filter((one): one is ViewSpec => !("addition" in one));
