import type { Operation, Rehearsal } from "@sincpro/client-framework/contracts";
import type { Gesture } from "@sincpro/client-framework/queries";
import type { CommandInput, CommandOfRecord } from "@sincpro/client-framework/records";
import type { AnyRecord, Filter } from "@sincpro/criteria";
import type { ActionDialog } from "@sincpro/web-framework/domains/actions/components/ActionButton";
import type {
  AnswersOf,
  AskField,
  AskOf,
} from "@sincpro/web-framework/domains/actions/components/ask";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

/** What an action does with its record, or with the ones chosen: a command of it — a use case of the
 *  application, or an operation of a server —, or the method of a generated client that calls one.
 *  Never its name: one misspelled would compile. */
export type ActionCommand = CommandOfRecord | { readonly operation: Operation };

/** What a command says it takes, whoever calls it. */
type TakenBy<Command> = Command extends { readonly operation: infer Called }
  ? CommandInput<Called>
  : CommandInput<Command>;

/** What a command is asked with where it is offered on a subject — a row, the record, the ones
 *  chosen —: what it takes, as it is or read from that subject. */
export type CommandBody<Input, Subject> = Input | ((subject: Subject) => Input);

/** What the command of an `<Action>` needs is said or asked, as on a `CommandButton`: one that takes
 *  something, with neither `body` nor `ask`, does not compile. */
export type ToldOrAsked<Subject, Command> =
  Partial<TakenBy<Command>> extends TakenBy<Command>
    ? unknown
    : | { body: CommandBody<TakenBy<Command>, Subject> }
      | { ask: readonly AskOf<TakenBy<Command>>[] };

/** What an `<Action>` takes: its words and look, when it is offered, and what it runs. */
export type ActionProps<
  Subject = AnyRecord,
  Answer = unknown,
  Fields extends readonly AskField[] = readonly AskField[],
  Command extends ActionCommand = ActionCommand,
> = {
  /** Unique in its scope — two with the same id is an error, never a silent overwrite. */
  id: string;
  /** Its words — or words of the subject: «Confirmar (3)» over the selection. */
  label: string | ((subject: Subject) => string);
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
   * A function of the subject, or a condition over a record (read with the model, as the server's
   * hints are): `["estado", "=", "PENDIENTE_PAGO"]`.
   */
  when?: ((subject: Subject) => boolean) | Filter<Subject> | undefined;
  /** Offered but not pressable right now. The server still decides. */
  disabled?: boolean | ((subject: Subject) => boolean) | undefined;
  /** The use case, on its bounded context — with what was asked, when it asks, and the gesture to
   *  execute it with: pressed again after a failure, it is the same one —, or what the screen does
   *  at once (open a page, tick some lines): a plain function is run the same. */
  run?:
    | ((
        subject: Subject,
        asked: AnswersOf<Fields, Subject>,
        gesture: Gesture,
      ) => Promise<Answer> | Answer)
    | undefined;
  /** The same use case run dry — what it would do —, asked before `run`. */
  rehearse?:
    | ((
        subject: Subject,
        asked: AnswersOf<Fields, Subject>,
      ) => Promise<Rehearsal | undefined>)
    | undefined;
  /**
   * In place of `run`: a command of the record, run on it with the idempotency key of its gesture
   * (row and record scopes); over what is chosen, a command of the collection, which takes them at
   * once.
   *
   *     command={due.commands.charge}
   *     command={paymentsClient.due.charge}
   *     command={dues.commands.remind}            // in CollectionList.SelectionActions
   */
  command?: Command | undefined;
  /**
   * What the command is asked with, beside what was asked: what it says it takes, as it is or read
   * from its subject.
   *
   *     body={{ amount: 50 }}
   *     body={(due) => ({ amount: due.pending })}
   */
  body?: CommandBody<Partial<TakenBy<Command>>, Subject> | undefined;
  /** The command destroys: its dry run is asked first and shown. */
  destructive?: boolean | undefined;
  /** The fields it asks for before it runs, read as the record's fields of that name.
   *  What `run` receives is typed by them (`AnswersOf`); of a `command`, each is one it takes. */
  ask?: (Fields & readonly AskOf<TakenBy<Command>>[]) | undefined;
  /** What its window says over the default (the label without «…»). */
  dialog?: ActionDialog | undefined;
  /** What only this screen does next — a download, a toast. What it changed, every reading
   *  hears by itself. */
  onDone?: ((answer: Answer, subject: Subject) => void) | undefined;
  /** A window of the application's own, opened on the press — instead of running. Inside it,
   *  `useActionSubject()` is what it acts on and `useActionWindow()` closes it. */
  children?: ReactNode;
};
