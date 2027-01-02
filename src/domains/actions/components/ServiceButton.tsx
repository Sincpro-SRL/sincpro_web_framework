"use client";

import type { Rehearsal } from "@sincpro/client-framework/contracts";
import { asGesture, type Gesture } from "@sincpro/client-framework/queries";
import { useRunning } from "@sincpro/client-framework/screens";
import { retryKeys } from "@sincpro/client-framework/server";
import type { AnyRecord } from "@sincpro/criteria";
import {
  ActionButton,
  type ActionDialog,
  type Asked,
  type OfferedGesture,
  useDockedAction,
} from "@sincpro/web-framework/domains/actions/components/ActionButton";
import {
  type AnswersOf,
  answersOf,
  type AskField,
  type Described,
  useAskFormOf,
} from "@sincpro/web-framework/domains/actions/components/ask";
import type {
  ActionLook,
  DockedAction,
} from "@sincpro/web-framework/domains/actions/components/dock";
import { useState } from "react";

/** What the button runs when there is no dry run: nothing. */
const NO_REHEARSAL = async (_asked: Asked): Promise<Rehearsal | undefined> => undefined;

/** What a use case that asks nothing receives. */
const NOTHING_ASKED: Asked = {};

/** What a use case's button and dock action are given. */
export type ServiceActionProps<
  Answer,
  Fields extends readonly AskField[] = readonly AskField[],
> = {
  /** What the button says. */
  label: string;
  /** The use case, executed on its bounded context — with what was asked, when it asks —, and
   *  the gesture to execute it with: pressed again after a failure, it is the same one. */
  run: (asked: AnswersOf<Fields>, gesture: Gesture) => Promise<Answer>;
  /** The same use case run dry — what it would do, nothing touched —, asked before `run`. */
  rehearse?: (asked: AnswersOf<Fields>) => Promise<Rehearsal>;
  /** Not offered right now. The use case still decides. */
  disabled?: boolean;
  /** The fields it asks for before it runs: `["areas"]`. They type what `run` receives. */
  ask?: Fields;
  /** Whose fields `ask` names — a collection, a record, an entity —: their labels, choices and
   *  controls. */
  of?: Described;
  /** The record it acts on: what the asked fields start with. */
  record?: AnyRecord;
  /** What its window says — its title (the label without «…» by default), a sentence under it. */
  dialog?: ActionDialog;
  /** It was done: what the use case answered. */
  onDone?: (answer: Answer) => void;
};

/** What a `<ServiceButton>` takes: the use case it runs, its words, and its role. */
export type ServiceButtonProps<
  Answer,
  Fields extends readonly AskField[] = readonly AskField[],
> = ServiceActionProps<Answer, Fields> & {
  /** How much it stands out among the others, as web-ui's `Button`. */
  role?: "primary" | "secondary" | "ghost";
};

/**
 * One of the application's use cases as a button — its Feature or ApplicationService, run on its
 * bounded context.
 *
 *     <ServiceButton
 *       label="Cancelar"
 *       run={() => projectBoundedContext.execute(new CommandCancelIssue(issue.id))}
 *       rehearse={() => projectBoundedContext.execute(new CommandCancelIssue(issue.id, true))}
 *     />
 *
 * Context: an action of an application is a use case — its logic, its composition, its span
 * `<context>/<Service>`, its request carrying the run's trace to the server —, never a request a
 * screen sends; what the screen adds is the state of running it. The gesture is
 * `CommandButton`'s, drawn once by `ActionButton`: run on the click, off while it runs, a refusal
 * where it happened; and an action that destroys asks first (`rehearse`, the use case run dry)
 * and shows what it would do. What it changed, every screen hears by itself: the use case's
 * client announces its write (`processChanges`), so `onDone` is for what only this screen does
 * next — a toast, closing a window —, never to read again.
 *
 * A use case that needs input names the fields it asks for (`ask`), read as the fields of the same
 * name of what it is asked about (`of`) and filled from `record`; `run` and `rehearse` receive what was filled.
 *
 *     <ServiceButton label="Rechazar…" ask={[{ name: "motivo", label: "Motivo", required: true }]}
 *       run={({ motivo }) => pagos.execute(new CommandRechazarPago(pago.id, motivo))} />
 *
 * What `run` receives is typed by `ask` (`AnswersOf`): `motivo` above is a `string`, given.
 *
 * One that writes takes the gesture too: pressed again after a failure, what it did is not done
 * twice (`asGesture`).
 *
 *     <ServiceButton label="Pagar"
 *       run={(_asked, gesture) => pagos.execute(new CommandPagarCuotas(cuotas), gesture)} />
 */
export function ServiceButton<
  Answer,
  const Fields extends readonly AskField[] = readonly AskField[],
>({ role, ...props }: ServiceButtonProps<Answer, Fields>) {
  return <ActionButton {...useServiceGesture(props)} role={role} />;
}

/**
 * One of the application's use cases as an action of a dock — what `ServiceButton` is as a
 * button, for web-ui's `Record.Dock`: the view style draws it (a rail's button, or the modern
 * style's floating pill), and its window — what it asks, what it would do, a refusal — is put
 * on the screen by whoever uses it.
 *
 *     const aprobar = useServiceAction({
 *       label: "Aprobar", icon: Check, primary: true,
 *       run: () => pagosBoundedContext.execute(new CommandAprobarPago(pago.id)),
 *     });
 *     <Record.Dock actions={[aprobar.action]} />
 *     {aprobar.dialog}
 */
export function useServiceAction<
  Answer,
  const Fields extends readonly AskField[] = readonly AskField[],
>({
  icon,
  primary,
  danger,
  tucked,
  shortcut,
  hint,
  id,
  ...props
}: ServiceActionProps<Answer, Fields> & ActionLook): DockedAction {
  const look = { icon, primary, danger, tucked, shortcut, hint, id };
  return useDockedAction(useServiceGesture(props), look);
}

/** A use case as an action to offer: the run, its dry run, what it asks. */
function useServiceGesture<Answer, Fields extends readonly AskField[]>({
  run,
  rehearse,
  ask,
  of,
  record,
  label,
  dialog,
  disabled,
  onDone,
}: ServiceActionProps<Answer, Fields>): OfferedGesture<Answer> {
  const [keys] = useState(() => retryKeys());
  const running = useRunning((asked?: Asked) => {
    const answers = answersOf<Fields>(asked ?? NOTHING_ASKED);
    return asGesture(keys, answers, (gesture) => run(answers, gesture));
  });
  const rehearsing = useRunning((asked?: Asked) =>
    rehearse === undefined
      ? NO_REHEARSAL(NOTHING_ASKED)
      : rehearse(answersOf<Fields>(asked ?? NOTHING_ASKED)),
  );
  // Outside a provider it still runs: the asked fields are then drawn by what `ask` says.
  const askForm = useAskFormOf();
  return {
    action: {
      run: running.run,
      rehearse: rehearse && rehearsing.run,
      isRunning: running.isRunning || rehearsing.isRunning,
      error: running.error ?? rehearsing.error,
      rehearsal: rehearsing.answer ?? null,
      reset: () => {
        running.reset();
        rehearsing.reset();
      },
    },
    ask: ask && askForm(ask, { of, record }),
    label,
    dialog,
    disabled,
    onDone,
  };
}
