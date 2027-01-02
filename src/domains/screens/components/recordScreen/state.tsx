"use client";

import type { RecordDefinition } from "@sincpro/client-framework";
import type { Piece } from "@sincpro/client-framework/composition";
import type { OpenedEntity } from "@sincpro/client-framework/entities";
import type { RecordCommands } from "@sincpro/client-framework/records";
import { AggregatesContext, type ReadyRecord } from "@sincpro/client-framework/screens";
import type { AnyRecord } from "@sincpro/criteria";
import type { actionsOf } from "@sincpro/web-framework/domains/actions/entrypoints";
import type { StagesProps } from "@sincpro/web-framework/domains/collections/entrypoints";
import { part } from "@sincpro/web-framework/domains/common/entrypoints";
import type {
  ConversationActivity,
  useConversationActivity,
} from "@sincpro/web-framework/domains/records/entrypoints";
import type {
  RecordAddition,
  RecordMetricsProps,
} from "@sincpro/web-framework/domains/screens/components/recordScreen/addition";
import type { OfferInDock } from "@sincpro/web-framework/domains/screens/components/recordScreen/dock";
import type { useRecordScreen } from "@sincpro/web-framework/domains/screens/components/recordScreen/useRecordScreen";
import type { ReloadControlProps, SmartLink } from "@sincpro/web-ui";
import { createContext, type ReactNode, useContext } from "react";

/** What a screen's parts draw around the paper. One about several records has the same places,
 *  with nothing in the ones that are of a single record: its pager, its audit, its history. */
export type Screen = Pick<
  ReturnType<typeof useRecordScreen<AnyRecord>>,
  "stored" | "crumbs" | "pager" | "moment" | "audit" | "history"
>;

/** A screen, or a block of it, as what is written inside reads it. */
export type ScreenState = {
  screen: Screen;
  /** The record it is about: the screen's, or the block's around. `null` on a screen about
   *  several (`AggregatesScreen`), outside their blocks. */
  reading: ReadyRecord<AnyRecord> | null;
  /** The screen or the block around this block. */
  around?: ScreenState | undefined;
  /** What the paper draws when nothing is written in it. */
  paper: ReactNode;
  /** The fields the screen shows by default: the root's `fields`, or the model's form. */
  fields: readonly string[];
  /** The embedded values drawn as sections of their own (a payment's receipt). */
  sections: readonly string[];
  /** The one2many drawn as pages. */
  pages: readonly string[];
  /** The way it goes, written at the top of the screen (`Stages`): the regions that draw their
   *  default content have the bar in the rail, and what its next stage asks at the top of the
   *  paper. */
  staged: StagesProps | undefined;
  /** For which new record (`screen.stored`: how many of a pile were stored before it) the cursor was
   *  already put in its first field to fill: the first `Fields` drawn takes it. `null`, for none. */
  cursorFor: { current: number | null };
  page: string | undefined;
  setPage: (page: string) => void;
  /** How many columns the form takes where it is mounted. */
  columns: 1 | 2;
  phone: boolean;
  /** web-ui's «settings» form style: each section a card, so the main one needs its name. */
  settings: boolean;
  /** web-ui's «sections» form style: the pages are cards, one under the other. */
  sectioned: boolean;
  /** It is drawn in a page that is not the open one: kept, out of sight. */
  hidden: boolean;
  /** The actions the view style floats in the dock (the screen's and the lifecycle's). */
  docked: ReturnType<typeof actionsOf>["dock"];
  /** The actions the screen draws by hand, with the lifecycle's buttons beside them. */
  drawn: ReactNode | null;
  /** The control that reads the screen again (`autoReload`), when it has one. */
  autoReload: ReloadControlProps | undefined;
  /** Whether `Added` is on screen: what others add to the record has where to be drawn. */
  addedDrawn: { current: boolean };
  /** What hangs off the record, opened in the workspace (`links`). */
  links: readonly SmartLink[];
  /** The figures written at the top of the screen (`Metrics`): a rail that draws its default
   *  content has them. */
  metrics: RecordMetricsProps | undefined;
  /** What other bounded contexts add to the record (`recordPoint`). */
  added: readonly Piece<RecordAddition<never>>[];
  /** The root record's own `<Action>`s, written in its `Aggregate`: they join the screen's. */
  hostActions: (children: ReactNode) => ReactNode;
  /** What another record of the screen offers in the dock — nothing, once it is gone. `null`
   *  where there is no dock: each block draws its own. */
  offerInDock: OfferInDock | null;
  /** The screen says which record was refused and why, in one place: its block marks the fields
   *  and does not say it again. */
  tellsRefusals: boolean;
  /** Another record of the screen holds unsaved work, or no longer does — by the block that
   *  edits it: the same record in two blocks is two edits. */
  holdUnsaved: (block: string, unsaved: boolean) => void;
  /** The restored draft's notice was put away: the draft stays, its notice is read. */
  restoredAway: boolean;
  putRestoredAway: () => void;
  /** Its conversation, when the screen declares one (`conversation`). */
  talk: ConversationActivity | undefined;
};

/** The conversation as the activity's props — its state stays out of them. */
export function activityOf(
  talk: ReturnType<typeof useConversationActivity>,
): ConversationActivity | undefined {
  if (talk === undefined) return undefined;
  const { conversation: _state, ...props } = talk;
  return props;
}

/** A screen or a block about ONE record. */
export type RecordScreenState = ScreenState & { reading: ReadyRecord<AnyRecord> };

/** What a record's screen holds, for its parts. */
export const RecordScreenContext = createContext<ScreenState | null>(null);

/** Where a block is drawn with no screen around, only the aggregates (`AggregatesProvider` in a
 *  page of the application's): one column, no dock, and nothing to say to a screen. */
const NO_SCREEN: ScreenState = {
  screen: {
    stored: 0,
    crumbs: [],
    pager: undefined,
    moment: undefined,
    audit: undefined,
    history: undefined,
  },
  reading: null,
  paper: null,
  fields: [],
  sections: [],
  pages: [],
  staged: undefined,
  cursorFor: { current: 0 },
  page: undefined,
  setPage: () => undefined,
  columns: 1,
  phone: false,
  settings: false,
  sectioned: false,
  hidden: false,
  docked: [],
  drawn: null,
  autoReload: undefined,
  addedDrawn: { current: true },
  links: [],
  metrics: undefined,
  added: [],
  hostActions: () => null,
  offerInDock: null,
  tellsRefusals: false,
  holdUnsaved: () => undefined,
  restoredAway: false,
  putRestoredAway: () => undefined,
  talk: undefined,
};

/** The screen around a block, whether it is about one record or about several. */
export function useBlocksState(part: string): ScreenState {
  const state = useContext(RecordScreenContext);
  const aggregates = useContext(AggregatesContext);
  if (state !== null) return state;
  if (aggregates !== null) return NO_SCREEN;
  throw new Error(`RecordScreen.${part} is drawn inside a RecordScreen.`);
}

/** The state of a screen or a block about one record, for what only makes sense about one. */
export function aboutOne(part: string, state: ScreenState): RecordScreenState {
  if (state.reading === null)
    throw new Error(
      `RecordScreen.${part} is about one record, and this screen is about several: write it ` +
        "inside the RecordScreen.Aggregate of the one it is about.",
    );
  return state as RecordScreenState;
}

/**
 * What the screen around holds about its ONE record, for a part of it; an error outside one,
 * naming the part.
 */
export function useScreenState(part: string): RecordScreenState {
  return aboutOne(part, useBlocksState(part));
}

/**
 * The record a block is written in: the screen's, or its `RecordScreen.Aggregate`'s. It is always
 * read: both draw their children only then.
 *
 *     function InvoiceTotals() {
 *       const invoice = useScreenRecord(invoices);
 *       return <Money value={invoice.record.total} />;
 *     }
 *
 * With its entity it is the nearest one OF THAT entity: a block of the account, written in the
 * member's screen, reads either. Without it, the nearest one, whatever it is.
 *
 * Another aggregate of the screen — the sale, from the invoice's block — is `useAggregate(sales)`:
 * it may still be on its way, and says so.
 */
export function useScreenRecord<T extends object, Commands = RecordCommands>(
  of: OpenedEntity<T, Commands> | RecordDefinition<T, Commands>,
): ReadyRecord<T, Commands>;
export function useScreenRecord<T extends object>(of?: RecordAbout<T>): ReadyRecord<T>;
export function useScreenRecord<T extends object>(of?: RecordAbout<T>): ReadyRecord<T> {
  const isAmongSeveral = useContext(AggregatesContext) !== null;
  const state = useBlocksState("useScreenRecord");
  let holder: ScreenState | undefined = state;
  while (of !== undefined && holder !== undefined && !isAbout(holder, of))
    holder = holder.around;
  const found = holder?.reading ?? null;
  if (found !== null) return found as ReadyRecord<T>;
  throw new Error(
    `useScreenRecord${of === undefined ? "" : `("${of.key}")`} is read inside the ` +
      (isAmongSeveral || state.reading === null
        ? "RecordScreen.Aggregate of that record; another aggregate of the screen is read with " +
          "useAggregate."
        : `block of that record: what is around it is about "${state.reading.definition.key}".`),
  );
}

/** Whose record is asked for: an entity, or who answers for one of its records. */
type RecordAbout<T> = { readonly key: string; readonly _record?: T };

function isAbout(state: ScreenState, { key }: RecordAbout<unknown>): boolean {
  return state.reading?.definition.key === key;
}

/**
 * How many columns the record's form takes where the screen is mounted — two on a page or in a
 * modal, one in a panel, a peek or a phone —, for a block of the application that lays itself out
 * the same way («three figures side by side when wide»). The screen decided it; a block never
 * asks the workspace where it opened.
 */
export function useScreenColumns(): 1 | 2 {
  return useBlocksState("useScreenColumns").columns;
}

/** A part of the screen — its rail, its paper —, whether it is about one record or several. */
export function screenPart<Props>(
  name: string,
  resolve: (props: Props, state: ScreenState) => ReactNode,
) {
  return part<Props, ScreenState>(`RecordScreen.${name}`, resolve);
}

/** A part about the record of the screen: on one about several, it says where it goes. */
export function recordPart<Props>(
  name: string,
  resolve: (props: Props, state: RecordScreenState) => ReactNode,
) {
  return screenPart<Props>(name, (props, state) => resolve(props, aboutOne(name, state)));
}
