"use client";

import { type Entity } from "@sincpro/client-framework";
import { type AnyRecord } from "@sincpro/criteria";
import { type RecordReading } from "@sincpro/web-framework/react/useRecord";
import type { actionsOf } from "@sincpro/web-framework/web/list/dock";
import type { StagesProps } from "@sincpro/web-framework/web/list/stages";
import { part } from "@sincpro/web-framework/web/parts";
import type { useConversationActivity } from "@sincpro/web-framework/web/record/conversation";
import { type ConversationActivity } from "@sincpro/web-framework/web/record/conversation";
import type { useRecordScreen } from "@sincpro/web-framework/web/workspace/record";
import { type DockAction, type ReloadControlProps, type SmartLink } from "@sincpro/web-ui";
import { createContext, type ReactNode, useContext } from "react";

/** A record that is on screen: read, never loading or failed. */
export type ReadyRecord<T> = RecordReading<T> & { status: "ready"; record: T; error: null };

export type Screen = ReturnType<typeof useRecordScreen<AnyRecord>>;

export type RecordScreenState = {
  screen: Screen;
  reading: ReadyRecord<AnyRecord>;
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
  /** For which record of a pile (`screen.stored`) the cursor was already put in its first field
   *  to fill: the first `Fields` drawn takes it. */
  cursorFor: { current: number };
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
  /** The root record's own `<Action>`s, written in its `Aggregate`: they join the screen's. */
  hostActions: (children: ReactNode) => ReactNode;
  /** What another record of the screen offers in the dock — nothing, once it is gone. */
  offerInDock: (block: string, actions: readonly DockAction[]) => void;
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

export const RecordScreenContext = createContext<RecordScreenState | null>(null);

export function useScreenState(part: string): RecordScreenState {
  const state = useContext(RecordScreenContext);
  if (state === null) throw new Error(`RecordScreen.${part} is drawn inside a RecordScreen.`);
  return state;
}

/**
 * The record on the screen around it, for a block the application writes inside a
 * `RecordScreen`. It is always read: the screen draws its children only then.
 *
 *     function InvoiceTotals() {
 *       const invoice = useScreenRecord(invoices);
 *       return <Money value={invoice.record.total} />;
 *     }
 *
 * The entity is only its type: the record is the screen's.
 */
export function useScreenRecord<T extends AnyRecord>(_entity?: Entity<T>): ReadyRecord<T> {
  return useScreenState("useScreenRecord").reading as unknown as ReadyRecord<T>;
}

/**
 * How many columns the record's form takes where the screen is mounted — two on a page or in a
 * modal, one in a panel, a peek or a phone —, for a block of the application that lays itself out
 * the same way («three figures side by side when wide»). The screen decided it; a block never
 * asks the workspace where it opened.
 */
export function useScreenColumns(): 1 | 2 {
  return useScreenState("useScreenColumns").columns;
}

/** A part of the record screen, resolved against its state. */
export function screenPart<P>(
  name: string,
  resolve: (props: P, state: RecordScreenState) => ReactNode,
) {
  return part<P, RecordScreenState>(`RecordScreen.${name}`, resolve);
}
