"use client";

import type {
  AggregateReading,
  AggregateRecords,
  Aggregates,
} from "@sincpro/client-framework/react";
import { AggregatesProvider } from "@sincpro/client-framework/react";
import type { ResourceRef } from "@sincpro/client-framework/records";
import type { AnyRecord } from "@sincpro/criteria";
import { useCrumbs, usePhone, type WorkspaceApi } from "@sincpro/web-composer";
import {
  actionsOf,
  type DockedAction,
} from "@sincpro/web-framework/domains/actions/entrypoints";
import {
  filled,
  type Hole,
  partsIn,
  resolveParts,
} from "@sincpro/web-framework/domains/common/entrypoints";
import { topOf } from "@sincpro/web-framework/domains/common/entrypoints/internal";
import { opensIn } from "@sincpro/web-framework/domains/entities/entrypoints/internal";
import {
  dirtyOfAggregates,
  refusalOfAggregates,
} from "@sincpro/web-framework/domains/records/entrypoints";
import { Aggregate } from "@sincpro/web-framework/domains/screens/components/recordScreen/Aggregate";
import { BlockActions } from "@sincpro/web-framework/domains/screens/components/recordScreen/blocks";
import {
  besideTheScreens,
  useOffers,
} from "@sincpro/web-framework/domains/screens/components/recordScreen/dock";
import {
  Fields,
  Sections,
} from "@sincpro/web-framework/domains/screens/components/recordScreen/fields";
import {
  Columns,
  Disclosure,
  WhenVisible,
} from "@sincpro/web-framework/domains/screens/components/recordScreen/layout";
import {
  type RelatedLink,
  useSmartLinks,
} from "@sincpro/web-framework/domains/screens/components/recordScreen/links";
import type { RecordTag } from "@sincpro/web-framework/domains/screens/components/recordScreen/options";
import { Paper } from "@sincpro/web-framework/domains/screens/components/recordScreen/paper";
import { Problems } from "@sincpro/web-framework/domains/screens/components/recordScreen/problems";
import {
  Actions,
  Crumbs,
  Rail,
  Smart,
} from "@sincpro/web-framework/domains/screens/components/recordScreen/rail";
import { Related } from "@sincpro/web-framework/domains/screens/components/recordScreen/Related";
import {
  RecordScreenContext,
  type ScreenState,
} from "@sincpro/web-framework/domains/screens/components/recordScreen/state";
import { Summary } from "@sincpro/web-framework/domains/screens/components/recordScreen/Summary";
import { useOpen } from "@sincpro/web-framework/domains/views/entrypoints";
import {
  OpensOnPage,
  placementIn,
  useOfferedInSearch,
  useViewAround,
  useWindowPhone,
} from "@sincpro/web-framework/domains/views/entrypoints/internal";
import {
  type DockAction,
  type DockMoment,
  Record,
  type SmartLink,
  useFormStyle,
} from "@sincpro/web-ui";
import { type ReactNode, useEffect, useRef } from "react";

/** What an `<AggregatesScreen>` takes: the records, what it is called, and what it offers. */
export type AggregatesScreenProps<Records extends AggregateRecords> = {
  /** What `useAggregates` answered. */
  aggregates: Aggregates<Records>;
  /** What the screen is called: no record is its owner, so nobody else says it. Nothing while it
   *  is not known. */
  title: string | null | undefined;
  /** The line under it. */
  subtitle?: string | null | undefined;
  /** How the whole stands — «Waiting for payment» —, when the application knows it. */
  tag?: RecordTag | undefined;
  /** What the dock says of the moment, while nothing is typed. */
  moment?: DockMoment | undefined;
  /** The screen's own actions, before its aggregates': what is about several of them, one Command
   *  over all. */
  actions?: readonly (DockAction | DockedAction | Hole)[] | undefined;
  /** What hangs off the screen, opened in the workspace: a related list, counted, or a link. */
  links?: readonly (SmartLink | RelatedLink | Hole)[] | undefined;
  /** The workspace it is in. Without it, the view's it is drawn in, if any. */
  api?: WorkspaceApi | undefined;
  children?: ReactNode;
};

/** Where a screen is drawn, and what it takes from there. */
type Place = Pick<ScreenState, "columns" | "phone"> &
  Pick<ScreenState["screen"], "crumbs"> & { placement: "page" | "card" };

function AggregatesScreenRoot<Records extends AggregateRecords>(
  props: AggregatesScreenProps<Records>,
) {
  const view = useViewAround();
  const api = props.api ?? view?.api;
  return api === undefined ? (
    <ScreenInAPage {...props} />
  ) : (
    <OpensOnPage api={api}>
      <ScreenInAView {...props} api={api} />
    </OpensOnPage>
  );
}

function ScreenInAView<Records extends AggregateRecords>({
  api,
  ...props
}: AggregatesScreenProps<Records> & { api: WorkspaceApi }) {
  const crumbs = useCrumbs(api);
  const phone = usePhone(api);
  const title = props.title ?? null;
  const { unsaved } = props.aggregates;
  useEffect(() => api.setTitle(title), [api, title]);
  useEffect(() => {
    api.setDirty(unsaved);
    return () => api.setDirty(false);
  }, [api, unsaved]);
  const isWide = !phone && (api.surface === "page" || api.surface === "modal");
  const columns = isWide ? 2 : 1;
  return (
    <Screen {...props} place={{ crumbs, phone, columns, placement: placementIn(api) }} />
  );
}

function ScreenInAPage<Records extends AggregateRecords>(
  props: AggregatesScreenProps<Records>,
) {
  const phone = useWindowPhone();
  const columns = phone ? 1 : 2;
  return <Screen {...props} place={{ crumbs: [], phone, columns, placement: "page" }} />;
}

const nothing = () => undefined;

function Screen<Records extends AggregateRecords>({
  aggregates,
  title,
  subtitle,
  tag,
  moment,
  actions = [],
  links = [],
  children,
  place,
}: Omit<AggregatesScreenProps<Records>, "api"> & { place: Place }) {
  const [offered, offerInDock] = useOffers();
  const open = useOpen();
  const around = useViewAround()?.api;
  // With nowhere to open it the link stays, and says where it must be when it is pressed.
  const shows = (ref: ResourceRef) => around === undefined || opensIn(around, ref);
  const smart = useSmartLinks(filled(links), open, shows);
  const formStyle = useFormStyle();
  const cursorFor = useRef(0);
  const addedDrawn = useRef(true);
  if (partsIn(children, Actions, [Aggregate, Summary, Related]).some(hasChildren))
    throw new Error(
      "AggregatesScreen.Actions draws the dock: the actions of an aggregate are written in its " +
        "AggregatesScreen.Aggregate, and the screen's own are its `actions`.",
    );
  const own = actionsOf(actions);
  const dirty = dirtyOfAggregates(aggregates);
  const docked = [...own.dock, ...besideTheScreens(own.dock, offered)];
  useOfferedInSearch(around, { docked, isTyped: dirty !== undefined });
  const state: ScreenState = {
    screen: {
      stored: 0,
      crumbs: place.crumbs,
      pager: undefined,
      // While something is typed the bar says what is unsaved.
      moment: dirty === undefined ? moment : undefined,
      audit: undefined,
      history: undefined,
    },
    reading: null,
    paper: Object.entries<AggregateReading<AnyRecord>>(aggregates.records).map(
      ([name, { definition }]) => (
        <Aggregate
          key={name}
          entity={{ key: definition.key, record: definition }}
          name={name}
        />
      ),
    ),
    fields: [],
    sections: [],
    pages: [],
    staged: undefined,
    cursorFor,
    page: undefined,
    setPage: nothing,
    columns: place.columns,
    phone: place.phone,
    settings: formStyle === "settings",
    sectioned: formStyle === "sections",
    hidden: false,
    docked,
    drawn: null,
    autoReload: undefined,
    addedDrawn,
    links: smart,
    metrics: undefined,
    added: [],
    hostActions: () => null,
    offerInDock,
    tellsRefusals: true,
    // The aggregates know what is unsaved in each one.
    holdUnsaved: nothing,
    restoredAway: false,
    putRestoredAway: nothing,
    talk: undefined,
  };
  const isWhole = topOf(children).some(({ type }) =>
    [Rail, Paper, Record.Rail, Record.Paper].includes(type as never),
  );
  const tree = isWhole ? (
    children
  ) : (
    <>
      <Rail />
      <Paper>{children}</Paper>
    </>
  );
  return (
    <AggregatesProvider aggregates={aggregates}>
      <RecordScreenContext.Provider value={state}>
        <Record
          placement={place.placement}
          identity={{ title: title ?? "", subtitle: subtitle ?? undefined, tag }}
          dirty={dirty}
          error={refusalOfAggregates(aggregates)}
        >
          {resolveParts(tree, state)}
        </Record>
        {own.dialogs}
      </RecordScreenContext.Provider>
    </AggregatesProvider>
  );
}

const hasChildren = ({ children }: { children?: ReactNode }) => children !== undefined;

/**
 * A screen about SEVERAL aggregates, and none of them its owner: a sale, its invoice and its
 * deliveries, followed as one.
 *
 *     function SaleFollowUp() {
 *       const aggregates = useAggregates({ sale: {…}, invoice: {…} });
 *       const { sale } = aggregates.records;
 *       return (
 *         <AggregatesScreen aggregates={aggregates} title={sale.record?.number}>
 *           <AggregatesScreen.Columns
 *             side={<AggregatesScreen.Summary entity={sales} facts={["customer", "total"]} />}
 *           >
 *             <AggregatesScreen.Aggregate entity={invoices} absent={<NotInvoicedYet />}>
 *               <AggregatesScreen.Actions><CollectInvoice /></AggregatesScreen.Actions>
 *               <InvoiceForm />
 *             </AggregatesScreen.Aggregate>
 *           </AggregatesScreen.Columns>
 *         </AggregatesScreen>
 *       );
 *     }
 *
 * It is to `useAggregates` what `RecordScreen` is to `useRecord`, and its blocks are the SAME
 * ones: an `Aggregate` written once is drawn on the invoice's own screen and here.
 *
 *   - **One save for all**, in the bar: what it stores, in which order, and what it left undone.
 *   - **One place for the workflow**: every aggregate's actions in the dock, each saying whose it
 *     is, after the screen's own (`actions`) — with one call to action.
 *   - **No aggregate is waited for by another's block**: each one reads, fails and is tried again
 *     in its place.
 *
 * Without children it draws a block per aggregate, in the order they were declared. Children are
 * what the paper holds; with a `Rail` or a `Paper` written, they are the whole tree.
 *
 * In a view of the workspace it names its tab and guards what is unsaved. Outside one — a portal, a
 * page of the application's — it is the same screen, with no crumbs.
 */
export const AggregatesScreen = Object.assign(AggregatesScreenRoot, {
  Rail,
  Crumbs,
  Smart,
  Actions,
  Paper,
  Aggregate,
  BlockActions,
  Summary,
  Related,
  Fields,
  Sections,
  Problems,
  Columns,
  Disclosure,
  WhenVisible,
});
