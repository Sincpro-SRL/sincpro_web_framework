"use client";

import { type Entity } from "@sincpro/client-framework";
import { type AnyRecord, nameOf } from "@sincpro/criteria";
import { frameworkCopy } from "@sincpro/web-framework/core/copy";
import { type RecordReading, useRecord } from "@sincpro/web-framework/react/useRecord";
import { dockActionOf, useActionScope } from "@sincpro/web-framework/web/record/action";
import { Refused } from "@sincpro/web-framework/web/Refused";
import {
  aggregateParts,
  stateWithin,
  useBlockActions,
  useReloadUntyped,
  useStatus,
} from "@sincpro/web-framework/web/workspace/recordScreen/blocks";
import { Fields } from "@sincpro/web-framework/web/workspace/recordScreen/fields";
import {
  type ReadyRecord,
  RecordScreenContext,
  useScreenState,
} from "@sincpro/web-framework/web/workspace/recordScreen/state";
import {
  Button,
  Callout,
  type DockAction,
  FormGroup,
  FormSection,
  Skeleton,
} from "@sincpro/web-ui";
import {
  type ComponentProps,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

/** The words, the state and the ways in of a record that is not the screen's: what the screen's
 *  own says in its heading. */
type AggregateProps<T extends AnyRecord> = {
  /** Whose record it is. The screen's own entity: the screen's record, nothing read again. */
  entity: Entity<T>;
  /** Which one: its key, or the key read off the screen's record. `null`: there is none. */
  id?: string | null | ((record: never) => string | null | undefined) | undefined;
  /** What heads its block. Without it, its model's name. */
  title?: string | undefined;
  hint?: string | undefined;
  /** Its blocks are sections with names of their own («Personal data», «Contact»): they go under
   *  its name — one more level in the index —, not together in one card. */
  grouped?: boolean | undefined;
  /** What is drawn when there is none; without it, nothing. */
  absent?: ReactNode;
  /** Its blocks — each reads it with `useScreenRecord(entity)`, `RecordScreen.Fields` included —
   *  and its `RecordScreen.Actions`. Without blocks, the fields its model shows. */
  children?: ReactNode;
};

/**
 * One of the records a screen shows together: an invoice's customer, a member's account.
 *
 *     function PersonRecord({ entity }) {                    // one template, two ways in
 *       return (
 *         <RecordScreen entity={entity}>
 *           <RecordScreen.Rail />
 *           <RecordScreen.Paper>
 *             <RecordScreen.Aggregate entity={members} id={(one) => one.id}>
 *               <RecordScreen.Actions><MemberActions /></RecordScreen.Actions>
 *               <MemberData />
 *             </RecordScreen.Aggregate>
 *             <RecordScreen.Aggregate entity={accounts} id={(one) => one.id}>
 *               <RecordScreen.Actions><AccountActions /></RecordScreen.Actions>
 *               <AccountData />
 *             </RecordScreen.Aggregate>
 *           </RecordScreen.Paper>
 *         </RecordScreen>
 *       );
 *     }
 *
 * The same tree whichever record was opened. What changes is which one is the screen's:
 *
 *   - **the screen's** — its name, its state and its save are the screen's; its actions come
 *     first in the dock.
 *   - **another** — read by itself, as whoever looks: its state is in its block's heading, with
 *     «Edit» when it can be stored. Edited, it saves by itself there: a record is one version and
 *     one transaction, so one press never pretends to save two. Refused, or still being read,
 *     only its block says so.
 *
 * The workflow has ONE place, whoever's step it is: every record's `Actions` go to the dock, with
 * one call to action. The screen's record gives it; when it has none to give, another's takes it
 * (a due opened while its payment waits for review: «Approve»). The rest of another's are in
 * «More», each saying whose it is — in sight when the opened record has no step of its own. A button in the form is for what is beside the workflow
 * (`BlockActions`).
 *
 * Each reads again when a write names its entity (`Change.entities`): a Command that changes two
 * aggregates declares both on the server (sincpro_framework's `entity_tags`), and every screen
 * that shows either hears it.
 *
 * Context: two aggregates that a person reads as one — a member and the account they sign in
 * with — were two screens joined by a smart button, each with half of the answer.
 */
export function Aggregate<T extends AnyRecord>(props: AggregateProps<T>) {
  const state = useScreenState("Aggregate");
  const { entity } = props;
  const [typedIn, setTypedIn] = useState<string | null>(null);
  if (entity.key === state.reading.entity.key) return <OwnAggregate {...props} />;
  const id =
    typeof props.id === "function" ? props.id(state.reading.record as never) : props.id;
  // A new record has no other yet; and another one opened starts its block over — once what is
  // typed in this one is saved or discarded: a refresh that points elsewhere never drops it.
  const asked = state.reading.isNew ? null : id;
  const shown = typedIn ?? asked;
  if (shown === null || shown === undefined || shown === "") return props.absent ?? null;
  return <OtherAggregate key={shown} {...props} id={shown} onTyped={setTypedIn} />;
}

/** What heads an aggregate's blocks: a group of sections, or one section. */
function AggregateFrame({
  grouped,
  title,
  ...frame
}: Pick<ComponentProps<typeof FormSection>, "status" | "actions" | "hint" | "children"> & {
  grouped: boolean | undefined;
  title: string | undefined;
}) {
  return grouped === true && title !== undefined ? (
    <FormGroup title={title} {...frame} />
  ) : (
    <FormSection title={title} columns={1} {...frame} />
  );
}

function OwnAggregate<T extends AnyRecord>({
  title,
  hint,
  grouped,
  children,
}: AggregateProps<T>) {
  const state = useScreenState("Aggregate");
  const { actions, beside, blocks } = aggregateParts(children);
  const { scope, buttons } = useBlockActions(state.reading);
  const drawn = blocks.length === 0 ? <Fields /> : blocks;
  // Nothing to head them with: its blocks are the screen's own, not one more section.
  const headed = title !== undefined || hint !== undefined || buttons.length > 0;
  return (
    <>
      {state.hostActions(actions)}
      {scope.host(beside)}
      {scope.window}
      {headed ? (
        <AggregateFrame
          grouped={grouped}
          title={title}
          hint={hint}
          actions={buttons.length === 0 ? undefined : <>{buttons}</>}
        >
          {drawn}
        </AggregateFrame>
      ) : (
        drawn
      )}
    </>
  );
}

/** Whether the dock would draw both alike: everything an action says but what it runs. */
function drawnAlike(before: readonly DockAction[], now: readonly DockAction[]): boolean {
  // Whose it is, by what it says: the group is a new object each time it is offered.
  const said = ({ onSelect: _run, group, ...rest }: DockAction): Record<string, unknown> => ({
    ...rest,
    group: JSON.stringify(group),
  });
  return (
    before.length === now.length &&
    now.every((one, at) => {
      const [a, b] = [said(before[at]!), said(one)];
      return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((key) =>
        Object.is(a[key], b[key]),
      );
    })
  );
}

function OtherAggregate<T extends AnyRecord>({
  entity,
  id,
  title,
  hint,
  grouped,
  children,
  onTyped,
}: AggregateProps<T> & {
  id: string;
  /** This record holds what was typed (its key), or no longer does (`null`). */
  onTyped: (id: string | null) => void;
}) {
  const state = useScreenState("Aggregate");
  const read = useRecord(entity, id);
  const [editing, setEditing] = useState(false);
  const reading = editing ? read : readOnly(read);
  const { edit } = read;
  // Leaving the screen asks for this record's unsaved work as it does for the screen's own.
  const { holdUnsaved } = state;
  const block = useId();
  useEffect(() => {
    holdUnsaved(block, edit.unsaved);
    onTyped(edit.dirty ? id : null);
    return () => holdUnsaved(block, false);
  }, [holdUnsaved, onTyped, block, id, edit.dirty, edit.unsaved]);
  const ready = reading.status === "ready";
  const scope = useActionScope<T>({
    name: `RecordScreen.Aggregate(${entity.key})`,
    keyOf: () => id,
    subjects: ready ? [reading.record] : [],
    meta: reading.meta,
    entity,
    record: true,
    afterRun: useReloadUntyped(reading),
  });
  const blockActions = useBlockActions(reading);
  const copy = frameworkCopy().record;
  const named = title ?? (nameOf(reading.meta, reading.locale) || undefined);
  const status = useStatus(reading);
  // Its workflow goes to the dock, saying whose it is — not while it is being typed into: its
  // save comes first. The dock is told when what it draws changes; a press runs the latest.
  const offered: DockAction[] =
    !ready || editing || state.hidden
      ? []
      : scope.offered(reading.record).map((one) => {
          const action = dockActionOf(one);
          return {
            ...action,
            id: `${entity.key}/${id}/${one.id}`,
            group: named === undefined ? undefined : { label: named, status },
          };
        });
  const latest = useRef(offered);
  latest.current = offered;
  const told = useRef<readonly DockAction[]>([]);
  const { offerInDock } = state;
  useEffect(() => {
    if (drawnAlike(told.current, latest.current)) return;
    told.current = latest.current;
    offerInDock(
      block,
      latest.current.map((one) => ({
        ...one,
        onSelect: () => latest.current.find((now) => now.id === one.id)?.onSelect?.(),
      })),
    );
  });
  useEffect(
    () => () => {
      told.current = [];
      offerInDock(block, []);
    },
    [offerInDock, block],
  );
  if (reading.status === "loading")
    return (
      <FormSection title={named} hint={hint} columns={1}>
        <Skeleton rows={3} label={copy.loading} />
      </FormSection>
    );
  if (reading.status === "failed")
    return (
      <FormSection title={named} hint={hint} columns={1}>
        <Refused error={reading.error} onRetry={reading.reload} />
      </FormSection>
    );
  const { actions, beside, blocks } = aggregateParts(children);
  const inside = stateWithin(state, reading as ReadyRecord<T>);
  const save = () => void edit.save().then((stored) => stored && setEditing(false));
  const discard = () => {
    edit.discard();
    setEditing(false);
  };
  return (
    // Its fields are its own: the screen's record may have some of the same name (`Problems`).
    <div data-record-aggregate={entity.key} className="contents">
      <AggregateFrame
        grouped={grouped}
        title={named}
        hint={hint}
        status={status}
        actions={
          editing ? (
            <>
              <Button size="sm" role="secondary" onClick={discard} disabled={edit.saving}>
                {copy.discardAggregate}
              </Button>
              <Button
                size="sm"
                role="primary"
                onClick={save}
                busy={edit.saving}
                disabled={!edit.dirty || edit.missing.length > 0}
              >
                {copy.saveAggregate}
              </Button>
            </>
          ) : (
            <>
              {blockActions.buttons}
              {edit.writable ? (
                <Button size="sm" role="ghost" onClick={() => setEditing(true)}>
                  {copy.editAggregate}
                </Button>
              ) : null}
            </>
          )
        }
      >
        {/* Under its own record: an action's component reads it as its blocks do. */}
        <RecordScreenContext.Provider value={inside}>
          {scope.host(actions)}
          {scope.window}
          {blockActions.scope.host(beside)}
          {blockActions.scope.window}
        </RecordScreenContext.Provider>
        {edit.conflict ? (
          <Callout tone="bad" title={copy.conflict}>
            <Button size="sm" role="secondary" onClick={read.reload}>
              {copy.reload}
            </Button>
          </Callout>
        ) : null}
        {edit.failure == null ? null : <Refused error={edit.failure} />}
        <RecordScreenContext.Provider value={inside}>
          {blocks.length === 0 ? <Fields /> : blocks}
        </RecordScreenContext.Provider>
      </AggregateFrame>
    </div>
  );
}

/** A record shown beside the screen's, until it is edited: read, never typed into. */
function readOnly<T extends AnyRecord>(reading: RecordReading<T>): RecordReading<T> {
  const { edit } = reading;
  return {
    ...reading,
    edit: {
      ...edit,
      writable: false,
      state: (name) => ({ ...edit.state(name), readonly: true }),
      cell: (name, index, field) => ({ ...edit.cell(name, index, field), readonly: true }),
    },
  };
}
