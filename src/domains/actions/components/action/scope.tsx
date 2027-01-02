"use client";

import type { RecordDefinition } from "@sincpro/client-framework";
import { knownModelOf } from "@sincpro/client-framework/fields";
import { useGlobalContextIfAny, useLatest } from "@sincpro/client-framework/screens";
import type { Meta } from "@sincpro/criteria";
import {
  disabledOn,
  dockActionOf,
  labelOn,
  type OfferedAction,
  offeredOn,
  rowActionOf,
} from "@sincpro/web-framework/domains/actions/components/action/offer";
import {
  ActionScopeContext,
  createActionRegistry,
  type RegisteredAction,
  type ScopeView,
} from "@sincpro/web-framework/domains/actions/components/action/registry";
import {
  type ActionRunnerOptions,
  useActionRunner,
} from "@sincpro/web-framework/domains/actions/components/action/runner";
import {
  type ActionWindowKind,
  OpenActionWindow,
  windowBefore,
} from "@sincpro/web-framework/domains/actions/components/action/window";
import type { DockAction, RowAction } from "@sincpro/web-ui";
import { type ReactNode, useState, useSyncExternalStore } from "react";

/** The actions written in one place of a screen, as whoever draws them reads them. */
export type ActionScope<Subject> = {
  /** Something is written in it. */
  any: boolean;
  /** Its actions on one subject, in the written order. */
  offered: (subject: Subject) => readonly OfferedAction[];
  /** Where its actions are written: hidden, under the scope's context. */
  host: (children: ReactNode) => ReactNode;
  /** The one window open — what it asks, what it would do, a refusal, its own. */
  window: ReactNode;
};

/**
 * The root of an action scope: the actions written in it, offered on a subject, run, and the one
 * window open. Internal: `CollectionList` and `RecordScreen` hold one per scope.
 */
export function useActionScope<Subject>({
  subjects,
  ...scope
}: ActionRunnerOptions<Subject> & {
  /** The subjects on screen — the page's rows, the record —: an action that changes what it
   *  offers on them draws the scope again. */
  subjects: readonly Subject[];
}): ActionScope<Subject> {
  const { name, meta, record, afterRun } = scope;
  const view = useLatest<ScopeView>({ subjects, meta });
  const [registry] = useState(() => createActionRegistry(name, view));
  useSyncExternalStore(registry.subscribe, registry.version, registry.version);
  const runner = useActionRunner(scope);
  const [open, setOpen] = useState<{
    id: string;
    subject: Subject;
    kind: ActionWindowKind;
  } | null>(null);

  const start = (action: RegisteredAction, subject: Subject) => {
    const { id, props } = action;
    const kind = windowBefore(props.current);
    if (kind !== undefined) setOpen({ id, subject, kind });
    if (kind === "consequence") void runner.rehearse(action, subject);
    if (kind === undefined)
      void runner.run(action, subject).then((outcome) => {
        if (outcome.ok) props.current.onDone?.(outcome.answer, subject);
        // Refused: its window says why, where it happened.
        else setOpen({ id, subject, kind: "consequence" });
      });
  };

  const actions = registry.ordered();
  const opened = open === null ? undefined : registry.get(open.id);
  return {
    any: actions.length > 0,
    offered: (subject) =>
      actions
        .filter((action) => offeredOn(action.props.current, subject, meta))
        .map((action) => {
          const props = action.props.current;
          const { isRunning } = runner.runOf(action.id, subject);
          return {
            id: action.id,
            label: labelOn(props, subject),
            icon: props.icon,
            primary: props.primary === true,
            danger: props.danger === true,
            tucked: props.tucked === true,
            shortcut: props.shortcut,
            hint: props.hint,
            isRunning,
            disabled: isRunning || disabledOn(props, subject),
            start: () => start(action, subject),
          };
        }),
    host: (children) =>
      children === null || children === undefined ? null : (
        <ActionScopeContext.Provider value={registry}>
          <div hidden>{children}</div>
        </ActionScopeContext.Provider>
      ),
    window:
      open === null || opened === undefined ? null : (
        <OpenActionWindow
          action={opened}
          subject={open.subject}
          kind={open.kind}
          runner={runner}
          meta={meta}
          record={record}
          onClose={() => {
            runner.settle(open.id, open.subject);
            setOpen(null);
          }}
          onDoneInside={() => afterRun?.()}
        />
      ),
  };
}

/**
 * A scope of the application's own for `<Action>`s — a list, cards, a panel it draws itself, not
 * a `CollectionList` nor a `RecordScreen`. Its `<Action>`s are written as its children, wrapped and
 * under conditions as anywhere; the hook offers them on each subject as web-ui's data, runs them
 * (busy and refused per subject, a command's idempotency key, the dry run) and draws their window.
 *
 *     function PaymentsInState({ children }: { children?: ReactNode }) {
 *       const payments = useCollection(paymentsInState);
 *       const actions = useActions<Payment>({
 *         name: "PaymentsInState", children, subjects: payments.rows, keyOf: (p) => p.id,
 *         afterRun: payments.reload,
 *       });
 *       return (
 *         <>
 *           {payments.rows.map((p) => <Line key={p.id} payment={p} actions={actions.rowActionsOf(p)} />)}
 *           {actions.drawn}
 *         </>
 *       );
 *     }
 *     <PaymentsInState><ReceiptAction /></PaymentsInState>
 *
 * Context: the scopes the framework draws (`CollectionList.RowActions`, `RecordScreen.Actions`) are
 * this same root; a piece of the application had to fall back to arrays of `RowAction`s and a hook
 * per action that returned its window, so the same «Recibo PDF» was written twice.
 */
export function useActions<Subject>({
  name,
  children,
  subjects,
  keyOf,
  definition,
  meta = null,
  afterRun,
}: {
  /** The scope's name, for an error: «PaymentsInState». */
  name: string;
  /** Where its `<Action>`s are written. */
  children: ReactNode;
  /** The subjects on screen. */
  subjects: readonly Subject[];
  /** What tells one subject from another. */
  keyOf: (subject: Subject) => string;
  /** When the subjects are records: who answers for one of them, whose fields `ask` reads. */
  definition?: RecordDefinition | undefined;
  /** The subjects' structure. Without it, the one known of their definition. */
  meta?: Meta | null | undefined;
  /** After an action ran — read the subjects again. */
  afterRun?: (() => void) | undefined;
}): {
  /** Whether any `<Action>` is written in it. */
  any: boolean;
  /** Its actions on one subject, as a row's (an icon each). */
  rowActionsOf: (subject: Subject) => RowAction[];
  /** Its actions on one subject, as a dock's. */
  dockActionsOf: (subject: Subject) => DockAction[];
  /** Its actions on one subject, for a look of the application's own. */
  offered: (subject: Subject) => readonly OfferedAction[];
  /** Where its actions are written (hidden) and the window open: drawn once, anywhere. */
  drawn: ReactNode;
} {
  const framework = useGlobalContextIfAny();
  // The structure known of them, when none is given: what `when` is read with and the key is.
  const model =
    meta ??
    (definition === undefined
      ? null
      : framework === null
        ? (definition.meta ?? null)
        : (knownModelOf(framework.metas, definition) ?? null));
  const scope = useActionScope<Subject>({
    name,
    keyOf,
    subjects,
    meta: model,
    definition,
    record: definition !== undefined,
    afterRun,
  });
  return {
    any: scope.any,
    rowActionsOf: (subject) => scope.offered(subject).map((one) => rowActionOf(one, name)),
    dockActionsOf: (subject) => scope.offered(subject).map(dockActionOf),
    offered: scope.offered,
    drawn: (
      <>
        {scope.host(children)}
        {scope.window}
      </>
    ),
  };
}
