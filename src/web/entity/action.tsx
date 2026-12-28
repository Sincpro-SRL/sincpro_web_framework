"use client";

import { type Entity, type RetryKeys, retryKeys, targeted } from "@sincpro/client-framework";
import { type AnyRecord, type Expression, matches, type Meta } from "@sincpro/criteria";
import { withTargetsOf } from "@sincpro/web-framework/core/edit";
import { recordKeyOf } from "@sincpro/web-framework/core/identity";
import { knownModelOf } from "@sincpro/web-framework/core/models";
import { entityFor } from "@sincpro/web-framework/core/relation";
import { useFrameworkIfAny } from "@sincpro/web-framework/react/context";
import type { Rehearsal } from "@sincpro/web-framework/react/useCommand";
import { useLatest } from "@sincpro/web-framework/react/useLatest";
import { inDocumentOrder } from "@sincpro/web-framework/web/documentOrder";
import {
  type ActionDialog,
  AskDialog,
  type Asked,
  type ButtonAction,
  ConsequenceDialog,
  wordsOf,
} from "@sincpro/web-framework/web/entity/ActionButton";
import {
  type AnswersOf,
  type AskField,
  askFormOf,
} from "@sincpro/web-framework/web/entity/ask";
import { Dialog, type DockAction, type RowAction } from "@sincpro/web-ui";
import type { LucideIcon } from "lucide-react";
import {
  createContext,
  type ReactNode,
  type RefObject,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

/**
 * An action as a COMPONENT: what it runs, how it is drawn and when it is offered — written where
 * it is offered, and acting on what is there.
 *
 *     <EntityList listing={pedidos}>
 *       <EntityList.RowActions>
 *         <Action id="recibo" label="Recibo PDF" icon={FileDown}
 *           when={(pedido) => pedido.recibo !== null}
 *           run={(pedido) => tienda.execute(new CommandReciboPedido(pedido.id))}
 *           onDone={guardarDescarga} />
 *         <AccionPagar />                              ← the application's own, with its hooks
 *       </EntityList.RowActions>
 *     </EntityList>
 *
 * Its SUBJECT is the scope it is written in: nothing in `EntityList.Actions` (the bar), the row
 * in `EntityList.RowActions`, the selection in `EntityList.SelectionActions`, the record in
 * `RecordScreen.Actions`. The same component everywhere; the scope says what `run`, `when` and
 * `disabled` receive.
 *
 * Context: web-ui lays actions out as DATA — two in sight and the rest in «⋯», the dock, the
 * modern style's pill, the shortcuts —, so the screens used to write them as arrays of objects
 * and functions returning arrays. An action with state (busy, its window open) could not live in
 * an array: it became a hook hoisted to the top of the screen (`useServiceAction`) that handed
 * back `{ action, dialog }`, and the screen had to remember to draw `dialog`. Here the action is
 * a component that REGISTERS what it offers with its scope, and the scope's root hands web-ui
 * the data. So it can be wrapped in the application's own component, use hooks there, and be
 * written under a condition (`{can(PAGOS) && <AccionCobrar />}`) — React, not array spreads.
 * The root runs every action with ONE runner, busy and refused per action AND per subject (a
 * receipt asked on one row does not turn off the others), and draws the one window open.
 *
 * The gesture is `ActionButton`'s: run on the press; with `rehearse` (or `command` +
 * `destructive`) ask the server's dry run first and show what it would do; with `ask`, its fields
 * first; with children, a window of the application's own (`useActionSubject`,
 * `useActionWindow` inside it); a refusal where it happened.
 *
 * Typed by its functions: `run={(pago: Pago) => pagos.execute(…)}` infers the subject AND what
 * `onDone` receives. `<Action<Pago>>` names the subject only — TypeScript infers every type
 * argument or none —, and `onDone` then receives `unknown`.
 *
 * Order is the order written: each action leaves a hidden mark where it is drawn and the scope
 * reads them in document order — as Radix orders a collection —, so a wrapped or conditional
 * action still takes its written place. It registers once mounted: a server render draws the
 * scope's actions after hydration. A bar action a server page must render goes as data
 * (`EntityList actions`); a row's appear on the pointer or the focus anyway.
 */
export type ActionProps<
  S = AnyRecord,
  R = unknown,
  F extends readonly AskField[] = readonly AskField[],
> = {
  /** Unique in its scope — two with the same id is an error, never a silent overwrite. */
  id: string;
  /** Its words — or words of the subject: «Confirmar (3)» over the selection. */
  label: string | ((subject: S) => string);
  /** Required on a row (web-ui draws a row's actions as icons); optional in a dock. */
  icon?: LucideIcon | undefined;
  /** THE action of the screen: gold in a dock, the action tone on a row. */
  primary?: boolean | undefined;
  /** It destroys or undoes: last, apart, in «Más»; the danger tone on a row. */
  danger?: boolean | undefined;
  /** In «Más» even with room. */
  tucked?: boolean | undefined;
  /** «Ctrl+P», as people read it — a hint in the menu. */
  shortcut?: string | undefined;
  /** The line under it in the menu. */
  hint?: string | undefined;
  /**
   * Offered only on the subjects that hold it — a hint, never protection: the server decides.
   * A function of the subject, or a criteria `Expression` over a record (read with the model,
   * as the server's hints are): `{ field: "estado", operator: "=", value: "PENDIENTE_PAGO" }`.
   */
  when?: ((subject: S) => boolean) | Expression<S & AnyRecord> | undefined;
  /** Offered but not pressable right now. The server still decides. */
  disabled?: boolean | ((subject: S) => boolean) | undefined;
  /** The use case, on its bounded context — with what was asked, when it asks —, or what the
   *  screen does at once (open a page, tick some lines): a plain function is run the same. */
  run?: ((subject: S, asked: AnswersOf<F, S>) => Promise<R> | R) | undefined;
  /** The same use case run dry — what it would do —, asked before `run`. */
  rehearse?:
    ((subject: S, asked: AnswersOf<F, S>) => Promise<Rehearsal | undefined>) | undefined;
  /** In place of `run`: a Command of the scope's entity, sent on the record with its
   *  idempotency key (row and record scopes). */
  command?: string | undefined;
  /** What the Command is sent with beside what was asked. */
  body?: ((subject: S) => AnyRecord) | undefined;
  /** The Command destroys: its dry run is asked first and shown. */
  destructive?: boolean | undefined;
  /** The fields it asks for before it runs, read as the scope's entity's fields of that name.
   *  What `run` receives is typed by them (`AnswersOf`). */
  ask?: F | undefined;
  /** What its window says over the default (the label without «…»). */
  dialog?: ActionDialog | undefined;
  /** What only this screen does next — a download, a toast. What it changed, every reading
   *  hears by itself. */
  onDone?: ((answer: R, subject: S) => void) | undefined;
  /** A window of the application's own, opened on the press — instead of running. Inside it,
   *  `useActionSubject()` is what it acts on and `useActionWindow()` closes it. */
  children?: ReactNode;
};

/** One action as its scope keeps it: its latest props, and its mark in the document. */
type Registered = {
  id: string;
  props: RefObject<ActionProps<unknown>>;
  marker: RefObject<Element | null>;
};

/** What the scope root says about the moment, for an action to know whether it changed. */
type ScopeView = { subjects: readonly unknown[]; meta: Meta | null };

type Registry = {
  register: (entry: Registered) => () => void;
  changed: () => void;
  subscribe: (listener: () => void) => () => void;
  snapshot: () => number;
  ordered: () => Registered[];
  get: (id: string) => Registered | undefined;
  view: ScopeView;
  /** The scope's name, for an error. */
  name: string;
};

function createRegistry(name: string): Registry {
  let version = 0;
  const entries = new Map<string, Registered>();
  const listeners = new Set<() => void>();
  const bump = () => {
    version += 1;
    listeners.forEach((listener) => listener());
  };
  return {
    name,
    view: { subjects: [], meta: null },
    register(entry) {
      const there = entries.get(entry.id);
      if (there !== undefined && there !== entry)
        throw new Error(
          `Two actions named "${entry.id}" in ${name}: an id is unique in its scope.`,
        );
      entries.set(entry.id, entry);
      bump();
      return () => {
        if (entries.get(entry.id) !== entry) return;
        entries.delete(entry.id);
        bump();
      };
    },
    changed: bump,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    snapshot: () => version,
    get: (id) => entries.get(id),
    ordered() {
      return [...entries.values()].sort((one, other) =>
        inDocumentOrder(one.marker.current, other.marker.current),
      );
    },
  };
}

const ScopeContext = createContext<Registry | null>(null);

/** A layout effect where there is a layout; on a server, nothing runs anyway. */
const useMountEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Whether an action is offered on a subject: its `when`, a function or an expression. */
function offeredOn(
  props: ActionProps<unknown>,
  subject: unknown,
  meta: Meta | null,
): boolean {
  const when = props.when;
  if (when === undefined) return true;
  if (typeof when === "function") return when(subject);
  return meta === null || matches(subject as AnyRecord, when, meta);
}

function disabledOn(props: ActionProps<unknown>, subject: unknown): boolean {
  const disabled = props.disabled;
  return typeof disabled === "function" ? disabled(subject) : disabled === true;
}

/** What of an action decides what its scope draws now: compared to know when to draw again. */
function signatureOf(props: ActionProps<unknown>, view: ScopeView): readonly unknown[] {
  return [
    typeof props.label === "function" ? null : props.label,
    props.icon,
    props.primary,
    props.danger,
    props.tucked,
    props.shortcut,
    props.hint,
    props.ask === undefined,
    props.children === undefined,
    ...view.subjects.flatMap((subject) => [
      labelOn(props, subject),
      offeredOn(props, subject, view.meta),
      disabledOn(props, subject),
    ]),
  ];
}

function labelOn(props: ActionProps<unknown>, subject: unknown): string {
  return typeof props.label === "function" ? props.label(subject) : props.label;
}

function sameAs(one: readonly unknown[], other: readonly unknown[]): boolean {
  return one.length === other.length && one.every((value, i) => Object.is(value, other[i]));
}

/**
 * An action offered where it is written — see `ActionProps`. It draws nothing of its own: its
 * scope's root draws it with the rest, as web-ui lays them out.
 */
export function Action<
  S = AnyRecord,
  R = unknown,
  const F extends readonly AskField[] = readonly AskField[],
>(props: ActionProps<S, R, F>) {
  const scope = useContext(ScopeContext);
  if (scope === null)
    throw new Error(
      `<Action id="${props.id}"> is written inside an action scope: EntityList.Actions, ` +
        "EntityList.RowActions, EntityList.SelectionActions, RecordScreen.Actions, or a " +
        "component of the application's that holds `useActions`.",
    );
  const latest = useLatest(props as ActionProps<unknown>);
  const marker = useRef<HTMLSpanElement>(null);
  const seen = useRef<readonly unknown[]>([]);
  useMountEffect(() => {
    seen.current = signatureOf(latest.current, scope.view);
    return scope.register({ id: props.id, props: latest, marker });
  }, [scope, props.id]);
  // A label, a look or what it is offered on changed: the root draws again. Its functions are
  // read when they run, so an inline `run` never redraws anything.
  useMountEffect(() => {
    const now = signatureOf(latest.current, scope.view);
    if (sameAs(now, seen.current)) return;
    seen.current = now;
    scope.changed();
  });
  return <span ref={marker} hidden data-action={props.id} />;
}

/** What an action's own window (its children) acts on and how it ends. */
type ActionWindow = {
  subject: unknown;
  /** Closes it — nothing done. */
  close: () => void;
  /** Closes it as done: the scope reads again what it shows, and `onDone` hears `answer`. */
  done: (answer?: unknown) => void;
};

const WindowContext = createContext<ActionWindow | null>(null);

/** Inside an action's own window: what it acts on — the row, the record, the selection. */
export function useActionSubject<S = AnyRecord>(): S {
  const window = useContext(WindowContext);
  if (window === null)
    throw new Error("useActionSubject is called inside an <Action>'s window.");
  return window.subject as S;
}

/** Inside an action's own window: close it, or close it as done. */
export function useActionWindow(): Pick<ActionWindow, "close" | "done"> {
  const window = useContext(WindowContext);
  if (window === null)
    throw new Error("useActionWindow is called inside an <Action>'s window.");
  return { close: window.close, done: window.done };
}

/** An action as its scope offers it on one subject: its look, its state, how it starts. */
export type OfferedAction = {
  id: string;
  label: string;
  icon: LucideIcon | undefined;
  primary: boolean;
  danger: boolean;
  tucked: boolean;
  shortcut: string | undefined;
  hint: string | undefined;
  /** Off: it said so, or it is running on this subject. */
  disabled: boolean;
  busy: boolean;
  start: () => void;
};

/** The actions written in one place of a screen, as whoever draws them reads them. */
export type ActionScope<S> = {
  /** Something is written in it. */
  any: boolean;
  /** Its actions on one subject, in the written order. */
  offered: (subject: S) => readonly OfferedAction[];
  /** Where its actions are written: hidden, under the scope's context. */
  host: (children: ReactNode) => ReactNode;
  /** The one window open — what it asks, what it would do, a refusal, its own. */
  window: ReactNode;
};

type RunState = { busy: boolean; error: unknown; rehearsal: Rehearsal | null };
const IDLE: RunState = { busy: false, error: null, rehearsal: null };

type Open = { id: string; subject: unknown; mode: "ask" | "consequence" | "content" };

type Outcome = { ok: true; answer: unknown } | { ok: false };

/**
 * The root of an action scope: the actions written in it, offered on a subject, run, and the one
 * window open. Internal: `EntityList` and `RecordScreen` hold one per scope.
 */
export function useActionScope<S>({
  name,
  keyOf,
  subjects,
  meta,
  entity,
  record,
  afterRun,
}: {
  /** The scope's name, for an error («EntityList.RowActions»). */
  name: string;
  /** What tells one subject from another: busy and refused are per action AND subject. */
  keyOf: (subject: S) => string;
  /** The subjects on screen — the page's rows, the record —: an action that changes what it
   *  offers on them draws the scope again. */
  subjects: readonly S[];
  meta: Meta | null;
  /** Whose Commands `command` names and whose fields `ask` reads. */
  entity?: Entity | undefined;
  /** Whether the subject is a record of `entity`: what `ask` fills from and `command` targets. */
  record: boolean;
  /** After an action ran — the list reads again. */
  afterRun?: (() => void) | undefined;
}): ActionScope<S> {
  const framework = useFrameworkIfAny();
  const [registry] = useState(() => createRegistry(name));
  useSyncExternalStore(registry.subscribe, registry.snapshot, registry.snapshot);
  registry.view = { subjects, meta };
  const [states, setStates] = useState<ReadonlyMap<string, RunState>>(() => new Map());
  const [open, setOpen] = useState<Open | null>(null);
  const keys = useRef(new Map<string, RetryKeys>());
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => void (mounted.current = false);
  }, []);

  const gestureOf = (id: string, subject: unknown) => `${id}\u0000${keyOf(subject as S)}`;
  const patch = (gesture: string, change: Partial<RunState>) => {
    if (!mounted.current) return;
    setStates((now) => {
      const next = new Map(now);
      next.set(gesture, { ...(now.get(gesture) ?? IDLE), ...change });
      return next;
    });
  };

  /** A Command of the scope's entity, on the subject record. */
  const command = async (
    props: ActionProps<unknown>,
    subject: unknown,
    asked: Asked,
    dry: boolean,
    gesture: string,
  ): Promise<unknown> => {
    const operation =
      props.command === undefined ? undefined : entity?.operations.commands?.[props.command];
    if (operation === undefined || entity === undefined || !record)
      throw new Error(
        `Action "${props.id}" in ${name} names the command "${props.command ?? ""}": ` +
          (record
            ? `${entity?.key ?? "this entity"} declares no such command.`
            : "only a row or a record has one."),
      );
    if (framework === null)
      throw new Error(`Action "${props.id}" runs a command outside a FrameworkProvider.`);
    const row = subject as AnyRecord;
    const id = recordKeyOf(meta, row);
    const input = withTargetsOf(
      operation,
      row,
      targeted(entity, operation, id, {
        ...(props.body?.(subject) ?? {}),
        ...asked,
        ...(dry ? { dry_run: true } : {}),
      }),
    );
    // A dry run touches nothing: a key of its own. A real one keeps its key until answered.
    const retry = dry ? retryKeys() : (keys.current.get(gesture) ?? retryKeys());
    if (!dry) keys.current.set(gesture, retry);
    try {
      const answer = await framework.operations.call(operation, input, {
        idempotencyKey: retry.keyFor(input),
      });
      retry.settle(null);
      return answer;
    } catch (failure) {
      retry.settle(failure);
      throw failure;
    }
  };

  const rehearses = (props: ActionProps<unknown>) =>
    props.rehearse !== undefined ||
    (props.command !== undefined && props.destructive === true);

  const perform = async (
    entry: Registered,
    subject: unknown,
    asked: Asked,
    dry: boolean,
  ): Promise<Outcome> => {
    const props = entry.props.current;
    const gesture = gestureOf(entry.id, subject);
    patch(gesture, { busy: true, error: null });
    try {
      const answer = dry
        ? props.rehearse !== undefined
          ? await props.rehearse(subject, asked)
          : await command(props, subject, asked, true, gesture)
        : props.run !== undefined
          ? await props.run(subject, asked)
          : await command(props, subject, asked, false, gesture);
      patch(
        gesture,
        dry
          ? { busy: false, rehearsal: (answer as Rehearsal | undefined) ?? null }
          : { busy: false },
      );
      if (!dry) afterRun?.();
      return { ok: true, answer };
    } catch (failure) {
      patch(gesture, { busy: false, error: failure });
      return { ok: false };
    }
  };

  const close = () => {
    if (open !== null)
      patch(gestureOf(open.id, open.subject), { error: null, rehearsal: null });
    setOpen(null);
  };

  const start = (entry: Registered, subject: unknown) => {
    const props = entry.props.current;
    if (props.children !== undefined)
      return setOpen({ id: entry.id, subject, mode: "content" });
    if (props.ask !== undefined) return setOpen({ id: entry.id, subject, mode: "ask" });
    if (rehearses(props)) {
      setOpen({ id: entry.id, subject, mode: "consequence" });
      void perform(entry, subject, {}, true);
      return;
    }
    void perform(entry, subject, {}, false).then((outcome) => {
      if (outcome.ok) props.onDone?.(outcome.answer, subject);
      // Refused: its window says why, where it happened.
      else if (mounted.current) setOpen({ id: entry.id, subject, mode: "consequence" });
    });
  };

  const entries = registry.ordered();

  const offered = (subject: S): readonly OfferedAction[] =>
    entries
      .filter((entry) => offeredOn(entry.props.current, subject, meta))
      .map((entry) => {
        const props = entry.props.current;
        const busy = (states.get(gestureOf(entry.id, subject)) ?? IDLE).busy;
        return {
          id: entry.id,
          label: labelOn(props, subject),
          icon: props.icon,
          primary: props.primary === true,
          danger: props.danger === true,
          tucked: props.tucked === true,
          shortcut: props.shortcut,
          hint: props.hint,
          busy,
          disabled: busy || disabledOn(props, subject),
          start: () => start(entry, subject),
        };
      });

  return {
    any: entries.length > 0,
    offered,
    host: (children) =>
      children === null || children === undefined ? null : (
        <ScopeContext.Provider value={registry}>
          <div hidden>{children}</div>
        </ScopeContext.Provider>
      ),
    window: windowOf(),
  };

  function windowOf(): ReactNode {
    if (open === null) return null;
    const entry = registry.get(open.id);
    if (entry === undefined) return null;
    const props = entry.props.current;
    const { subject } = open;
    const gesture = gestureOf(entry.id, subject);
    const state = states.get(gesture) ?? IDLE;
    const words = wordsOf(labelOn(props, subject), props.dialog);
    // Done in its own window: what it changed is read again, as after a run.
    const done = (answer: unknown) => {
      close();
      afterRun?.();
      props.onDone?.(answer, subject);
    };
    const action: ButtonAction<unknown> = {
      run: async (asked) => {
        const outcome = await perform(entry, subject, asked ?? {}, false);
        return outcome.ok ? (outcome.answer ?? null) : undefined;
      },
      ...(rehearses(props)
        ? {
            rehearse: async (asked?: Asked) => {
              const outcome = await perform(entry, subject, asked ?? {}, true);
              return outcome.ok ? (outcome.answer as Rehearsal | undefined) : undefined;
            },
          }
        : {}),
      busy: state.busy,
      error: state.error,
      rehearsal: state.rehearsal,
      reset: () => patch(gesture, { error: null, rehearsal: null }),
    };
    if (open.mode === "content")
      return (
        <Dialog open {...words} onClose={close}>
          <WindowContext.Provider value={{ subject, close, done }}>
            {props.children}
          </WindowContext.Provider>
        </Dialog>
      );
    if (open.mode === "ask" && props.ask !== undefined)
      return (
        <AskDialog
          action={action}
          form={askFormOf(props.ask, {
            meta,
            locale: framework?.locale,
            record: record ? (subject as AnyRecord) : undefined,
            ...(framework === null
              ? {}
              : {
                  entityFor: (target: string) =>
                    entityFor(framework.entities, target, framework.metas.get),
                }),
          })}
          words={words}
          onClose={close}
          onDone={done}
        />
      );
    return (
      <ConsequenceDialog
        action={action}
        words={words}
        destructive={rehearses(props)}
        onClose={close}
        onConfirm={() =>
          void perform(entry, subject, {}, false).then((outcome) => {
            if (outcome.ok) done(outcome.answer ?? null);
          })
        }
      />
    );
  }
}

/** An offered action as a row's (`RowAction`): an icon is required there. */
export function rowActionOf(one: OfferedAction, scope: string): RowAction {
  if (one.icon === undefined)
    throw new Error(
      `Action "${one.id}" in ${scope} has no icon: a row draws its actions as icons.`,
    );
  return {
    id: one.id,
    label: one.label,
    icon: one.icon,
    ...(one.danger
      ? { tone: "danger" as const }
      : one.primary
        ? { tone: "action" as const }
        : {}),
    disabled: one.disabled,
    onSelect: one.start,
  };
}

/** An offered action as a dock's (`DockAction`). */
export function dockActionOf(one: OfferedAction): DockAction {
  return {
    id: one.id,
    label: one.label,
    ...(one.icon === undefined ? {} : { icon: one.icon }),
    ...(one.primary ? { primary: true } : {}),
    ...(one.danger ? { danger: true } : {}),
    ...(one.tucked ? { tucked: true } : {}),
    ...(one.shortcut === undefined ? {} : { shortcut: one.shortcut }),
    ...(one.hint === undefined ? {} : { hint: one.hint }),
    disabled: one.disabled,
    onSelect: one.start,
  };
}

/**
 * A scope of the application's own for `<Action>`s — a list, cards, a panel it draws itself, not
 * an `EntityList` nor a `RecordScreen`. Its `<Action>`s are written as its children, wrapped and
 * under conditions as anywhere; the hook offers them on each subject as web-ui's data, runs them
 * (busy and refused per subject, a Command's idempotency key, the dry run) and draws their window.
 *
 *     function PaymentsInState({ children }: { children?: ReactNode }) {
 *       const listing = useListing(payments);
 *       const actions = useActions<Payment>({
 *         name: "PaymentsInState", children, subjects: listing.rows, keyOf: (p) => p.id,
 *         afterRun: listing.reload,
 *       });
 *       return (
 *         <>
 *           {listing.rows.map((p) => <Line key={p.id} payment={p} actions={actions.rowActionsOf(p)} />)}
 *           {actions.drawn}
 *         </>
 *       );
 *     }
 *     <PaymentsInState><ReceiptAction /></PaymentsInState>
 *
 * Context: the scopes the framework draws (`EntityList.RowActions`, `RecordScreen.Actions`) are
 * this same root; a piece of the application had to fall back to arrays of `RowAction`s and a hook
 * per action that returned its window, so the same «Recibo PDF» was written twice.
 */
export function useActions<S>({
  name,
  children,
  subjects,
  keyOf,
  entity,
  meta = null,
  afterRun,
}: {
  /** The scope's name, for an error: «PaymentsInState». */
  name: string;
  /** Where its `<Action>`s are written. */
  children: ReactNode;
  /** The subjects on screen. */
  subjects: readonly S[];
  /** What tells one subject from another. */
  keyOf: (subject: S) => string;
  /** When the subjects are records of an entity: whose Commands `command` names and whose fields
   *  `ask` reads. */
  entity?: Entity | undefined;
  /** The subjects' model. Without it, the entity's as the framework knows it. */
  meta?: Meta | null | undefined;
  /** After an action ran — read the subjects again. */
  afterRun?: (() => void) | undefined;
}): {
  /** Whether any `<Action>` is written in it. */
  any: boolean;
  /** Its actions on one subject, as a row's (an icon each). */
  rowActionsOf: (subject: S) => RowAction[];
  /** Its actions on one subject, as a dock's. */
  dockActionsOf: (subject: S) => DockAction[];
  /** Its actions on one subject, for a look of the application's own. */
  offered: (subject: S) => readonly OfferedAction[];
  /** Where its actions are written (hidden) and the window open: drawn once, anywhere. */
  drawn: ReactNode;
} {
  const framework = useFrameworkIfAny();
  // The entity's model, when none is given: what `when` is read with and the record's id is.
  const model =
    meta ??
    (entity === undefined
      ? null
      : framework === null
        ? (entity.meta ?? null)
        : (knownModelOf(framework.metas, entity) ?? null));
  const scope = useActionScope<S>({
    name,
    keyOf,
    subjects,
    meta: model,
    entity,
    record: entity !== undefined,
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
