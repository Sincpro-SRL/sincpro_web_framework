import type { UploadAbout } from "@sincpro/client-framework/files";

/**
 * What a control of a field receives: its value, how to change it, and its state now. `Value` is what
 * the field holds, for a control written for one; a control of any field says none.
 *
 *     const Note = ({ value, set, label }: FieldControl<string>) => (
 *       <textarea aria-label={label} value={value ?? ""} onChange={(event) => set(event.target.value)} />
 *     );
 *     <RecordField record={due} name="note" as={Note} />     // on `amount`, it does not compile
 */
export type FieldControl<Value = unknown> = {
  /** What it holds now; nothing while nobody wrote it. */
  value: Value | null | undefined;
  // As a method, a control of any field (`FieldControl`) is one of this one too.
  set(value: Value | null | undefined): void;
  readonly: boolean;
  invalid: boolean;
  label: string;
  /** No `Field` names it — a cell of a table: the control carries its label itself. Inside a
   *  `Field` it must not, or React Aria reads both and names it «Precio Precio». */
  standalone?: boolean;
  /** No `Field` names it, yet it keeps its full look — a `RecordField bare`, inside a section
   *  that already says what it is: it carries `label` as its accessible name, a textarea still
   *  a textarea (`standalone` would make it a cell's one-line input). */
  unlabelled?: boolean;
  /** With `unlabelled`, the id of what is said under it — its refusal —, so the control reads it
   *  as its description (what `Field` wires when it wraps one). */
  describedBy?: string;
  /** Whose field it is — the entity, the record's id, the field —, for what is sent apart from
   *  the record: a file, a picture inside a rich text. `RecordField` says it. */
  about?: UploadAbout;
};

/** The words a control says of itself where no `Field` around it does: its name — and, under a
 *  section that already says what it is, that it is wrong and where that is said. */
export type OwnWords = {
  "aria-label"?: string | undefined;
  invalid?: boolean | undefined;
  describedBy?: string | undefined;
};

/**
 * What a control says of itself, from how it is drawn: nothing inside a `Field`, which already
 * does.
 */
export function ownWordsOf({
  standalone,
  unlabelled,
  label,
  invalid,
  describedBy,
}: FieldControl): OwnWords {
  if (unlabelled === true) return { "aria-label": label, invalid, describedBy };
  return standalone === true ? { "aria-label": label } : {};
}
