import type { Operation } from "@sincpro/client-framework";
import type { Rehearsal } from "@sincpro/client-framework/react";
import type { Gesture } from "@sincpro/client-framework/records";
import type { AnyRecord, Expression } from "@sincpro/criteria";
import type { ActionDialog } from "@sincpro/web-framework/domains/actions/components/ActionButton";
import type {
  AnswersOf,
  AskField,
} from "@sincpro/web-framework/domains/actions/components/ask";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

/** The operation an action sends: a method of the client, that says which one it calls, or the
 *  operation as its entity declares it. Never its name: one misspelled would compile. */
export type ActionCommand =
  Operation | (((...given: never[]) => unknown) & { readonly operation?: Operation });

/** What an `<Action>` takes: its words and look, when it is offered, and what it runs. */
export type ActionProps<
  Subject = AnyRecord,
  Answer = unknown,
  Fields extends readonly AskField[] = readonly AskField[],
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
   * A function of the subject, or a criteria `Expression` over a record (read with the model,
   * as the server's hints are): `{ field: "estado", operator: "=", value: "PENDIENTE_PAGO" }`.
   */
  when?: ((subject: Subject) => boolean) | Expression<Subject & AnyRecord> | undefined;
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
   * In place of `run`: the operation itself, sent on the record with its idempotency key (row and
   * record scopes) — a method of the client, or a Command of the entity.
   *
   *     command={paymentsClient.due.charge}
   *     command={dues.operations.commands.charge}
   */
  command?: ActionCommand | undefined;
  /** What the Command is sent with beside what was asked. */
  body?: ((subject: Subject) => AnyRecord) | undefined;
  /** The Command destroys: its dry run is asked first and shown. */
  destructive?: boolean | undefined;
  /** The fields it asks for before it runs, read as the scope's entity's fields of that name.
   *  What `run` receives is typed by them (`AnswersOf`). */
  ask?: Fields | undefined;
  /** What its window says over the default (the label without «…»). */
  dialog?: ActionDialog | undefined;
  /** What only this screen does next — a download, a toast. What it changed, every reading
   *  hears by itself. */
  onDone?: ((answer: Answer, subject: Subject) => void) | undefined;
  /** A window of the application's own, opened on the press — instead of running. Inside it,
   *  `useActionSubject()` is what it acts on and `useActionWindow()` closes it. */
  children?: ReactNode;
};
