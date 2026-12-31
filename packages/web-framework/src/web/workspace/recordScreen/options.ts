import type { AnyRecord } from "@sincpro/criteria";
import type { RecordRead } from "@sincpro/web-framework/core/server";
import type { DockMoment } from "@sincpro/web-ui";

/** Who made a record, or changed it last, and when: `Record.Audit`'s. */
export type Stamp = { at: string; by?: string };

/** A record's tag in its heading: its word, and the tone that says how it is going. */
export type RecordTag = {
  label: string;
  tone?: "neutral" | "good" | "warn" | "bad" | "info" | "accent";
};

/** How a screen of its own names, tags and reads its record — `useRecordScreen`'s options. */
export type RecordScreenOptions<T extends AnyRecord> = {
  /** Its name, the screen's way — for a record whose model has no display field, or to say more.
   *  `standard` is the framework's (the model's display field), to extend rather than replace. */
  title?: ((record: T, standard: string | undefined) => string | null) | undefined;
  /** The line under its name, the screen's way (an enrollment's course, an order's detail).
   *  Without it, or when it answers `null`, the record's type when the model has one —
   *  `standard`, to extend: `(c, type) => [type, `usuario ${c.id}`].join(" · ")`. */
  subtitle?: ((record: T, standard: string | undefined) => string | null) | undefined;
  /** Its tag, the screen's way («Publicada», good). Without it, or `null`, the record's state
   *  in the tone the entity declared — `standard`. */
  tag?:
    | ((record: T, standard: RecordTag | undefined) => RecordTag | null | undefined)
    | undefined;
  /** How a new one is named in its heading and its tab: «Nueva noticia». Without it, the
   *  model's name and «nuevo». */
  creating?: string | undefined;
  /** The dock's word on the record's moment, the screen's way — one that depends on who looks
   *  («Comprobante por revisar» for whoever reviews it). Without it, the entity's
   *  (`presented(entity, { moment })`). */
  moment?: ((record: T) => DockMoment | undefined) | undefined;
  /** `false`: the screen draws its own history — it is not read here. */
  history?: boolean | undefined;
  /** Something else on the screen holds unsaved work: leaving, or stepping to a neighbour, would
   *  lose it as it would the record's own. */
  unsaved?: boolean | undefined;
  /** The record and its model already read on the server that renders the screen
   *  (`readRecordOnServer`): it starts from it, filled in the HTML, and does not ask for it again
   *  in the browser. */
  initial?: RecordRead<T> | undefined;
  /** «Save and new» beside Save while the record is new — an entity loaded by the pile:
   *  expenses, products, entries —: it stores this one, says which it was with the way to open
   *  it, and leaves the next in its place, the cursor in the first field to fill. A function
   *  answers what the next one starts with from the one stored:
   *  `(expense) => ({ supplier_id: expense.supplier_id })`. Never on a record opened to answer a
   *  chooser: it is that one that was asked for. */
  saveAndNew?: boolean | ((stored: T) => Partial<T>) | undefined;
};
