"use client";

import type { RecordDefinition } from "@sincpro/client-framework";
import { isDefinedBy } from "@sincpro/client-framework/contracts";
import type { RecordReading } from "@sincpro/client-framework/react";
import { formOf, summaryFieldsOf } from "@sincpro/client-framework/records";
import {
  aggregateIn,
  type AggregateReading,
  AggregatesContext,
  type ReadyRecord,
  useLatest,
  useSummaryOf,
} from "@sincpro/client-framework/screens";
import type { AnyRecord } from "@sincpro/criteria";
import type { OfferedAction } from "@sincpro/web-framework/domains/actions/entrypoints";
import { useActionScope } from "@sincpro/web-framework/domains/actions/entrypoints/internal";
import { part } from "@sincpro/web-framework/domains/common/entrypoints";
import { topOf } from "@sincpro/web-framework/domains/common/entrypoints/internal";
import { lookOf } from "@sincpro/web-framework/domains/fields/entrypoints";
import { stateToneOf } from "@sincpro/web-framework/domains/fields/entrypoints/internal";
import { Actions } from "@sincpro/web-framework/domains/screens/components/recordScreen/rail";
import {
  type ScreenState,
  useBlocksState,
} from "@sincpro/web-framework/domains/screens/components/recordScreen/state";
import { Button, type Tone } from "@sincpro/web-ui";
import { Fragment, type ReactNode, useCallback, useContext } from "react";

/**
 * What is done to a record beside its workflow — «reset the password», «copy from the last one» —
 * drawn as quiet buttons in its `Aggregate`'s heading, never in the dock:
 *
 *     <RecordScreen.Aggregate entity={accounts}>
 *       <RecordScreen.Actions><Deactivate /></RecordScreen.Actions>               ← workflow: the dock
 *       <RecordScreen.BlockActions><ResetPassword /></RecordScreen.BlockActions>  ← here
 *       <AccountData />
 *     </RecordScreen.Aggregate>
 *
 * In a `Summary` or a `Related` — cards, with no dock of their own — `Actions` and `BlockActions` are
 * the same: the card's buttons.
 */
export const BlockActions = part<{ children?: ReactNode }, ScreenState>(
  "RecordScreen.BlockActions",
  () => {
    throw new Error(
      "RecordScreen.BlockActions goes directly inside a RecordScreen.Aggregate, Summary or Related.",
    );
  },
);

/** Reads the record again after a gesture — never over what is being typed: that one reads
 *  again when it is saved or discarded. */
export function useReloadUntyped<T extends object>(reading: RecordReading<T>): () => void {
  const latest = useLatest(reading);
  return useCallback(() => {
    if (!latest.current.edit.dirty) latest.current.reload();
  }, [latest]);
}

/** What is written in an aggregate: its workflow, what is done beside it, and its blocks. */
export function aggregateParts(children: ReactNode): {
  actions: ReactNode;
  beside: ReactNode;
  blocks: ReactNode[];
} {
  const top = topOf(children);
  const inside = (kind: unknown) => {
    const found = top.filter((one) => one.type === kind);
    return found.length === 0
      ? null
      : found.map((one, index) => (
          <Fragment key={index}>{(one.props as { children?: ReactNode }).children}</Fragment>
        ));
  };
  return {
    actions: inside(Actions),
    beside: inside(BlockActions),
    blocks: top
      .filter((one) => one.type !== Actions && one.type !== BlockActions)
      .map((one, index) => <Fragment key={one.key ?? index}>{one}</Fragment>),
  };
}

/** An entity as a block needs it: who answers for one of its records. */
export type BlockEntity<T extends object> = {
  readonly key: string;
  readonly record: RecordDefinition<T>;
};

/** Which record a block is about, as `Aggregate` and `Summary` are told. */
export type BlockRecord<T extends object> = {
  /** Whose record it is. */
  entity: BlockEntity<T>;
  /** Which one: its key, or the key read off the record around. `null`: there is none. Among the
   *  aggregates of a screen (`useAggregates`) it is theirs, and needs none. */
  id?: string | null | ((record: never) => string | null | undefined) | undefined;
  /** Which of the aggregates around, when two are of this entity: the name it was declared with. */
  name?: string | undefined;
};

/**
 * Finds a block's record: `held`, one of the aggregates around — read already, never asked for
 * twice —, or the key of one the block reads by itself.
 *
 * The same block is written once and drawn on both kinds of screen: on one about the invoice,
 * `id={(invoice) => invoice.sale_id}` reads its sale; on one that holds the sale already, it is
 * that one.
 */
export function useBlockRecord<T extends object>(
  part: string,
  { entity, id, name }: BlockRecord<T>,
): { held: AggregateReading<T> } | { held?: undefined; id: string | null | undefined } {
  const { reading } = useBlocksState(part);
  const aggregates = useContext(AggregatesContext);
  if (aggregates !== null && id !== null) {
    const held =
      typeof id === "string"
        ? Object.values(aggregates.records).find(
            (one) => one.id === id && isDefinedBy(one.definition, entity),
          )
        : aggregateIn(aggregates.records, entity.record, name);
    if (held !== undefined) return { held: held as AggregateReading<T> };
    if (typeof id !== "string" && (id === undefined || reading === null))
      throw new Error(
        `RecordScreen.${part}: no "${name ?? entity.key}" among the aggregates of the screen. ` +
          "Declare it in useAggregates, or say which one it is with `id`.",
      );
  }
  // A record that is not stored yet has no other hanging off it.
  if (reading?.isNew === true) return { id: null };
  if (typeof id !== "function") return { id };
  return { id: reading === null ? null : id(reading.record as never) };
}

/** The scope of a record's `BlockActions`, and their buttons. */
export function useBlockActions<T extends object>(reading: RecordReading<T>) {
  const { definition } = reading;
  const subject = reading.status === "ready" && !reading.isNew ? reading.record : undefined;
  const scope = useActionScope<T>({
    name: `RecordScreen.BlockActions(${definition.key})`,
    keyOf: () => "record",
    subjects: subject === undefined ? [] : [subject],
    meta: reading.meta,
    definition: definition,
    record: true,
    afterRun: useReloadUntyped(reading),
  });
  return {
    scope,
    buttons: buttonsOf(subject === undefined ? [] : scope.offered(subject), reading, "quiet"),
  };
}

/** A record's actions as buttons of its block: `quiet`, or its workflow where there is no dock to
 *  give it to. Typed into, its save comes first. */
export function buttonsOf(
  offered: readonly OfferedAction[],
  { edit }: Pick<RecordReading<object>, "edit">,
  look: "quiet" | "workflow",
): ReactNode[] {
  return offered.map((one) => (
    <Button
      key={one.id}
      size="sm"
      role={one.danger ? "danger" : one.primary && look === "workflow" ? "primary" : "ghost"}
      icon={one.icon}
      disabled={one.disabled || edit.dirty || edit.isSaving}
      onClick={one.start}
    >
      {one.label}
    </Button>
  ));
}

/** How a record stands, as its header says it: its state in the model's words, and its tone.
 *  Nothing while it is not read, or when its model has no state. */
export function useStatus<T extends object>(
  reading: RecordReading<T>,
): { label: string; tone?: Tone | undefined } | undefined {
  const { definition, record, meta } = reading;
  const summarize = useSummaryOf(definition);
  if (reading.status !== "ready" || record === null) return undefined;
  const { state } = summarize(record, meta);
  return state === null
    ? undefined
    : {
        label: state,
        tone: stateToneOf(
          { look: lookOf<T>(definition), summary: definition.summary },
          meta,
          record,
        ),
      };
}

/** The screen's state as a block about ANOTHER record gives it to what is written in it: a
 *  component there reads its own record by `useScreenRecord`, the same as on that record's screen. */
export function stateWithin<T extends object>(
  state: ScreenState,
  reading: ReadyRecord<T>,
): ScreenState {
  const { definition, meta, record } = reading;
  const layout = formOf(meta, definition.summary);
  // Its state is said beside its name.
  const { state: said } = summaryFieldsOf(meta, record, definition.summary);
  return {
    ...state,
    around: state,
    reading: reading as ReadyRecord<AnyRecord>,
    fields: layout.fields.filter((name) => name !== said),
    sections: layout.sections,
    pages: [],
  };
}
