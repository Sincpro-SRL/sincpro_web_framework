"use client";

import { isDefinedBy } from "@sincpro/client-framework/contracts";
import {
  type RecordReading,
  useJoinedAggregate,
  useRecord,
} from "@sincpro/client-framework/react";
import { AggregatesContext, useLatest } from "@sincpro/client-framework/screens";
import { nameOf } from "@sincpro/criteria";
import { PublishedActions } from "@sincpro/web-framework/domains/actions/entrypoints";
import {
  dockActionOf,
  useActionScope,
} from "@sincpro/web-framework/domains/actions/entrypoints/internal";
import { frameworkCopy, Refused } from "@sincpro/web-framework/domains/common/entrypoints";
import { EditNotices } from "@sincpro/web-framework/domains/records/entrypoints";
import {
  aggregateParts,
  type BlockRecord,
  buttonsOf,
  stateWithin,
  useBlockActions,
  useBlockRecord,
  useReloadUntyped,
  useStatus,
} from "@sincpro/web-framework/domains/screens/components/recordScreen/blocks";
import { Fields } from "@sincpro/web-framework/domains/screens/components/recordScreen/fields";
import {
  RecordScreenContext,
  useBlocksState,
  useScreenState,
} from "@sincpro/web-framework/domains/screens/components/recordScreen/state";
import { Button, type DockAction, FormGroup, FormSection, Skeleton } from "@sincpro/web-ui";
import {
  type ComponentProps,
  type ReactNode,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

/** What a `<RecordScreen.Aggregate>` takes: which record it is, and how its block is headed. */
export type RecordAggregateProps<T extends object> = BlockRecord<T> & {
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
 * On a screen about several (`AggregatesScreen`, or anything under an `AggregatesProvider`) no one is
 * the screen's: each is typed into where it is and stored with the others by the one save of the
 * screen. One the screen did not declare — each of the deliveries of a list — joins that save. With
 * no dock around, a block draws its workflow in its own heading.
 *
 * Each reads again when a write names its entity (`Change.entities`): a Command that changes two
 * aggregates declares both on the server (sincpro_framework's `entity_tags`), and every screen
 * that shows either hears it.
 *
 * Context: two aggregates that a person reads as one — a member and the account they sign in
 * with — were two screens joined by a smart button, each with half of the answer.
 */
export function Aggregate<T extends object>(props: RecordAggregateProps<T>): ReactNode {
  const { reading } = useBlocksState("Aggregate");
  const isAmongSeveral = useContext(AggregatesContext) !== null;
  const which = useBlockRecord("Aggregate", props);
  const [typedIn, setTypedIn] = useState<string | null>(null);
  const { entity, absent = null } = props;
  if (which.held !== undefined)
    return which.held.status === "absent" ? (
      absent
    ) : (
      <AggregateBlock {...props} reading={which.held} isBeingTyped={which.held.edit.dirty} />
    );
  if (!isAmongSeveral && reading !== null && isDefinedBy(reading.definition, entity))
    return <OwnAggregate {...props} />;
  // Another one opened starts its block over — once what is typed in this one is saved or
  // discarded: a refresh that points elsewhere never drops it.
  const shown = typedIn ?? which.id;
  if (shown === null || shown === undefined || shown === "") return absent;
  const Block = isAmongSeveral ? JoinedAggregate : OtherAggregate;
  return <Block key={shown} {...props} id={shown} onTyped={setTypedIn} />;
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

/** The screen's own record as one of its blocks: nothing is read again, and its name and its state
 *  are already in the screen's heading. */
function OwnAggregate<T extends object>({
  title,
  hint,
  grouped,
  children,
}: RecordAggregateProps<T>) {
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
      const [left, right] = [said(before[at]!), said(one)];
      return [...new Set([...Object.keys(left), ...Object.keys(right)])].every((key) =>
        Object.is(left[key], right[key]),
      );
    })
  );
}

type ReadAggregateProps<T extends object> = RecordAggregateProps<T> & {
  id: string;
  /** This record holds what was typed (its key), or no longer does (`null`). */
  onTyped: (id: string | null) => void;
};

/** One a block reads by itself on a screen about several — each delivery of a sale —: typed into
 *  where it is, and stored with the others. */
function JoinedAggregate<T extends object>({ id, onTyped, ...props }: ReadAggregateProps<T>) {
  const reading = useRecord(props.entity.record, id);
  useJoinedAggregate(reading);
  const { dirty } = reading.edit;
  useEffect(() => onTyped(dirty ? id : null), [onTyped, id, dirty]);
  return <AggregateBlock {...props} reading={reading} isBeingTyped={dirty} />;
}

/** Another record on the screen of one: read until its «Edit» is pressed, and it saves itself. */
function OtherAggregate<T extends object>({ id, onTyped, ...props }: ReadAggregateProps<T>) {
  const read = useRecord(props.entity.record, id);
  const [editing, setEditing] = useState(false);
  const { edit } = read;
  useEffect(() => onTyped(edit.dirty ? id : null), [onTyped, id, edit.dirty]);
  const copy = frameworkCopy().record;
  const save = () => void edit.save().then((stored) => stored && setEditing(false));
  const discard = () => {
    edit.discard();
    setEditing(false);
  };
  return (
    <AggregateBlock
      {...props}
      reading={editing ? read : readOnly(read)}
      isBeingTyped={editing}
      editControls={
        editing ? (
          <>
            <Button size="sm" role="secondary" onClick={discard} disabled={edit.isSaving}>
              {copy.discardAggregate}
            </Button>
            <Button
              size="sm"
              role="primary"
              onClick={save}
              busy={edit.isSaving}
              disabled={!edit.dirty || edit.missing.length > 0}
            >
              {copy.saveAggregate}
            </Button>
          </>
        ) : edit.writable ? (
          <Button size="sm" role="ghost" onClick={() => setEditing(true)}>
            {copy.editAggregate}
          </Button>
        ) : null
      }
    />
  );
}

/** A record drawn as a block: its name and its state, its workflow, and its fields. */
function AggregateBlock<T extends object>({
  entity,
  title,
  hint,
  grouped,
  children,
  reading,
  isBeingTyped,
  editControls = null,
}: Omit<RecordAggregateProps<T>, "id" | "name" | "absent"> & {
  reading: RecordReading<T>;
  /** Its save comes first: its actions wait. */
  isBeingTyped: boolean;
  /** The buttons that open and close its edit, when it is edited apart. */
  editControls?: ReactNode;
}) {
  const state = useBlocksState("Aggregate");
  const { edit, id } = reading;
  // Leaving the screen asks for this record's unsaved work as it does for the screen's own.
  const { holdUnsaved, offerInDock } = state;
  const block = useId();
  useEffect(() => {
    holdUnsaved(block, edit.unsaved);
    return () => holdUnsaved(block, false);
  }, [holdUnsaved, block, edit.unsaved]);
  const stored = reading.status === "ready" && !reading.isNew ? reading.record : undefined;
  const scope = useActionScope<T>({
    name: `RecordScreen.Aggregate(${entity.key})`,
    keyOf: () => id,
    subjects: stored === undefined ? [] : [stored],
    meta: reading.meta,
    definition: entity.record,
    record: true,
    afterRun: useReloadUntyped(reading),
  });
  const blockActions = useBlockActions(reading);
  const copy = frameworkCopy().record;
  const named = title ?? (nameOf(reading.meta, reading.locale) || undefined);
  const status = useStatus(reading);
  const workflow = stored === undefined || isBeingTyped ? [] : scope.offered(stored);
  // Its workflow goes to the dock, saying whose it is. The dock is told when what it draws
  // changes; a press runs the latest.
  const offered: DockAction[] = state.hidden
    ? []
    : workflow.map((one) => ({
        ...dockActionOf(one),
        id: `${entity.key}/${id}/${one.id}`,
        group: named === undefined ? undefined : { label: named, status },
      }));
  const latest = useLatest(offered);
  const told = useRef<readonly DockAction[]>([]);
  const place = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (offerInDock === null || drawnAlike(told.current, latest.current)) return;
    told.current = latest.current;
    const actions = latest.current.map((one) => ({
      ...one,
      onSelect: () => latest.current.find((now) => now.id === one.id)?.onSelect?.(),
    }));
    offerInDock(block, actions.length === 0 ? null : { actions, place });
  });
  useEffect(
    () => () => {
      told.current = [];
      offerInDock?.(block, null);
    },
    [offerInDock, block],
  );
  const { actions, beside, blocks } = aggregateParts(children);
  const inside = reading.status === "ready" ? stateWithin(state, reading) : null;
  return (
    // Its fields are its own: the screen's record may have some of the same name (`Problems`).
    <div ref={place} data-record-aggregate={entity.key} className="contents">
      {/* One frame whatever it holds: its heading stays where it is while the record comes. */}
      <AggregateFrame
        grouped={grouped}
        title={named}
        hint={hint}
        status={status}
        actions={
          inside === null ? undefined : (
            <>
              {isBeingTyped && editControls !== null ? null : blockActions.buttons}
              {offerInDock === null ? buttonsOf(workflow, reading, "workflow") : null}
              {editControls}
            </>
          )
        }
      >
        {reading.status === "loading" ? (
          <Skeleton rows={3} label={copy.loading} />
        ) : inside === null ? (
          <Refused error={reading.error} onRetry={reading.reload} />
        ) : (
          <>
            {/* Under its own record: an action's component reads it as its blocks do. */}
            <RecordScreenContext.Provider value={inside}>
              {scope.host(
                <>
                  {actions}
                  <PublishedActions on={entity} />
                </>,
              )}
              {scope.window}
              {blockActions.scope.host(beside)}
              {blockActions.scope.window}
            </RecordScreenContext.Provider>
            <EditNotices reading={reading} />
            {edit.failure == null || state.tellsRefusals ? null : (
              <Refused error={edit.failure} />
            )}
            <RecordScreenContext.Provider value={inside}>
              {blocks.length === 0 ? <Fields /> : blocks}
            </RecordScreenContext.Provider>
          </>
        )}
      </AggregateFrame>
    </div>
  );
}

/** A record shown beside the screen's, until it is edited: read, never typed into. */
function readOnly<T extends object>(reading: RecordReading<T>): RecordReading<T> {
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
