import type { FaceName } from "@sincpro/client-framework/collections";
import type { SummaryFields } from "@sincpro/client-framework/contracts";
import { type ChoiceOf, valueAt } from "@sincpro/client-framework/fields";
import { summaryFieldsOf } from "@sincpro/client-framework/records";
import type { AnyRecord, Meta } from "@sincpro/criteria";
import type { DockMoment, PickerItem, RecordCard, RowOf, Tone } from "@sincpro/web-ui";
import type { ComponentProps } from "react";

/**
 * How one datum looks at each size — a choice, a row, a card, a tile — said ONCE beside its
 * structure, and used wherever one of them is drawn.
 *
 * Context: what a datum IS — its name, its fields, its state — is its structure's (`defineMeta`);
 * what was missing is how it is DRAWN. Every place built its own: the picker's option was always name
 * + key + face, the rows face name + three facts, the board's card whatever the row said. Now it is
 * said once:
 *
 *     const customerLook: RecordLook<Customer> = {
 *       option: (one) => ({ meta: one.tax_id, aside: <Balance value={one.balance} /> }),
 *       row: (one) => ({ tags: one.blocked ? <Tag tone="bad">Blocked</Tag> : undefined }),
 *       card: (one) => ({ subtitle: one.city, figure: <Balance value={one.balance} /> }),
 *       tile: (one) => ({ media: { src: one.photo_url, person: true } }),
 *     };
 *     <CollectionList collection={useCollection(rows)} look={customerLook} />
 *
 * Each size answers the PROPS of web-ui's piece for it (`PickerItem`, `RowOf`, `RecordCard`), merged
 * OVER the default: give only what changes, and what is not given stays as it was. Props and not
 * components for the reason `factsOf`/`columnsOf` give: web-ui keeps the keyboard, the highlight of
 * what was typed, the press rule and the accessibility of the piece, and finds its slots by type.
 *
 * It asks for no entity: a list is handed it, or the collection, the record or the entity it is of
 * carries it (`presented`).
 */

/** A choice in a many2one, a many2many and ⌘K. ⌘K writes only text: `name` and `meta`. */
export type OptionLook = Partial<Omit<PickerItem, "id">>;
/** A row of the «rows» face — and of the board's card when there is no `card`. */
export type RowLook = Partial<RowOf>;
/** The board's card. Opening it stays the list's: `onOpen` is not the look's. */
export type CardLook = Partial<Omit<ComponentProps<typeof RecordCard>, "onOpen">>;
/** A tile of the «tiles» face — web-ui's `RecordCard layout="tile"`: the picture on top
 *  (`media`), the name, the figure (a price). Its shape stays the tile's. */
export type TileLook = Omit<CardLook, "layout">;

/** The colour of each value of a choice, by field and by value as text (the Meta's own keys):
 *  `{ estado: { APROBADO: "good", RECHAZADO: "bad" } }`. */
export type ChoiceTones<T> = {
  readonly [Name in keyof T & string]?: Readonly<Partial<Record<ChoiceOf<T[Name]>, Tone>>>;
};

/** What the field that says where a record stands holds, by its usual names; of one called
 *  otherwise (`summary: { state: "situation" }`), any text. */
export type RecordStateOf<T> = "state" extends keyof T
  ? T["state"]
  : "status" extends keyof T
    ? T["status"]
    : string;

/** How the data of a structure look, by the place that draws them: what is not said stays as the
 *  structure has it. */
export type RecordLook<T> = {
  option?: (record: T) => OptionLook;
  row?: (record: T) => RowLook;
  card?: (record: T) => CardLook;
  /**
   * A tile of the «tiles» face — a product on a till's or a shop's grid: `media` (its
   * picture), `figure` (its price), `badge`, `disabled` (out of stock). Without it, the tile
   * is web-ui's, made of the row.
   *
   * Context: a tile is not a card. A card is told apart by its facts (`fields`, a figure beside
   * the name); a tile by its picture and its price, and the whole tile is pressed. One look for
   * both put a board's facts on a shop's grid, or a product's photo on a pipeline.
   */
  tile?: (record: T) => TileLook;
  /**
   * The colour of each value of a choice — a state, a priority. Declared once here and used
   * wherever the framework draws the value: a table's cell, a row's and a card's tag, the tag of
   * the record's header. A value with no tone is a neutral tag; the word is always the Meta's.
   *
   * Context: which colour «Rechazado» is, is the client's decision — the backend says what a
   * value is called, never how it looks — and nothing here held it: every application kept a
   * dictionary per state and passed it to its rows, its record and its cells by hand.
   */
  tones?: ChoiceTones<T>;
  /**
   * What a record's action pill says while nothing is being edited — its moment, with its tone:
   * `(colegiado) => colegiado.situacion === "OBSERVADO" ? { text: "Colegiado observado",
   * detail: "Su portal está congelado hasta que levantes la observación.", tone: "warn" } :
   * undefined`. Unsaved changes, saving and «Guardado» are the framework's and say themselves.
   *
   * Context: the header's tag already names the state; this is for what the state MEANS for
   * whoever is looking — what waits, why an action is not there. Nothing by default: a pill
   * repeating the tag would be the same word twice.
   */
  moment?: (record: T) => DockMoment | undefined;
  /**
   * The values of its state that are ways OUT, not stages: `exits: ["cancelled"]`. Every other one
   * is a stage, in the model's order, the ones the backend adds later too. Read by
   * `CollectionList.Stages`, `RecordScreen.Stages`, `RecordScreen.NextStage` and `NextStageTag`; a
   * place that looks at a stretch of the way says it there (`only`).
   */
  exits?: readonly ChoiceOf<RecordStateOf<T>>[];
  /** The colour of each kind of fact in its history, by its `name` — whole, or its last part
   *  (`pago_aprobado`) — over the framework's own (`FACT_TONES`). */
  facts?: Readonly<Record<string, Tone>>;
  /** Whether its pickers offer to create one: «Crear «…»» and «Crear y editar…». A many2one does,
   *  for what can be created at all; `false` is a catalogue people choose from and nobody
   *  adds to while filling a form — the currencies, the states of a country —, and `true` offers it
   *  in a many2many too: the labels of a contact. */
  create?: boolean;
  /** The fields a table of them shows when the screen names none — on its own list and
   *  inside another record (a one2many) alike. Without it, every field but the stamps. */
  columns?: readonly (keyof T & string)[];
  /** The faces a list of them offers, the first one shown, when neither the screen (`faces`) nor its
   *  tree names any: `["board", "table"]`. */
  faces?: readonly FaceName[];
  /**
   * How the parts one holds look — the rows of a relation with no collection of its own (an
   * issue's runs, a tenant's members), by the relation's name, typed by the part:
   *
   *     { tones: { status: ISSUE_TONE }, parts: { runs: { tones: { status: RUN_TONE } } } }
   *
   * Context: a part is listed nowhere else, so there is nothing else to say it with; its
   * look belongs to the record that holds it. Declared here, every place that draws those rows
   * reads it — `RecordLines`, the lines editor, a `RecordField` — and a screen passes its own
   * only to change it.
   */
  parts?: PartLooks<T>;
};

/** How a record's part looks: what `RecordLook` says of a record, for a row it holds. */
export type PartLook<Part> = Pick<RecordLook<Part>, "tones" | "columns">;

/** The record a field holds many of — an `EntityCollection<Run>`, a `Run[]` — or `never`. */
export type PartOf<Value> = unknown extends Value
  ? AnyRecord
  : NonNullable<Value> extends { readonly items: readonly (infer Part)[] }
    ? Part
    : NonNullable<Value> extends readonly (infer Held)[]
      ? Held
      : never;

/** A part's look by the name of the field that holds it — only fields that hold many. */
export type PartLooks<T> = {
  readonly [
    Name in keyof T & string as [PartOf<T[Name]>] extends [never] ? never : Name
  ]?: PartLook<PartOf<T[Name]>>;
};

/** What the data of a collection, of a record or of an entity are. */
type DataOf<Given> = Given extends { readonly _record?: infer T }
  ? Exclude<T, undefined>
  : AnyRecord;

/** A collection, a record or an entity, with how its data look. */
export type Presented<Given> = Given & { readonly look: RecordLook<DataOf<Given>> };

/**
 * The same collection, record or entity, with how its data look on board: every place that takes
 * it takes this one, and draws them so without being told.
 *
 *     export const dues = presented(defineCollection({ meta: dueMeta, … }), dueLook);
 *     export const dueEntity = presented(defineEntity({ … }), dueLook);
 *
 * Context: a function around the definition and not a member of it: the client draws nothing and
 * cannot name a React node. An entity hands it to its collection and its record, so a list handed
 * only `dueEntity.collection` looks the same.
 */
export function presented<Given extends object>(
  given: Given,
  look: RecordLook<DataOf<Given>>,
): Presented<Given> {
  const { collection, record } = given as { collection?: object; record?: object };
  return {
    ...given,
    ...(collection === undefined ? {} : { collection: { ...collection, look } }),
    ...(record === undefined ? {} : { record: { ...record, look } }),
    look,
  };
}

/** How the data of a collection, a record or an entity were presented; `{}` when nobody said. */
export function lookOf<T = AnyRecord>(given: object | undefined): RecordLook<T> {
  return given !== undefined && "look" in given
    ? ((given.look as RecordLook<T> | undefined) ?? {})
    : {};
}

/** The colour of each value of the field `name`, by its text: of a name that comes from elsewhere — a
 *  column, a summary — and may be none of the structure's. */
export function tonesOf<T>(
  tones: ChoiceTones<T> | undefined,
  name: string,
): Readonly<Record<string, Tone>> | undefined {
  return (tones as Readonly<Record<string, Readonly<Record<string, Tone>>>> | undefined)?.[
    name
  ];
}

/** The colour given to a record's state (`tones`), or `undefined`: none was said for that value, or
 *  its structure has no state. */
export function stateToneOf<T>(
  { look, summary }: { look: RecordLook<T>; summary: SummaryFields },
  meta: Meta | null | undefined,
  record: object,
): Tone | undefined {
  const { state } = summaryFieldsOf(meta, record, summary);
  return state === undefined
    ? undefined
    : tonesOf(look.tones, state)?.[String(valueAt(meta, record, state))];
}

/** How the parts held under `name` look; `{}` when the record's look says nothing of them. */
export function partLookOf<T>(look: RecordLook<T>, name: string): PartLook<AnyRecord> {
  const parts = look.parts as Readonly<Record<string, PartLook<AnyRecord>>> | undefined;
  return parts?.[name] ?? {};
}

/**
 * The tones of each layer over the one before, value by value — the structure's, then a part's
 * declaration, then the screen's: a screen that colours `failed` keeps the declared `done`.
 * `undefined` when no layer says anything.
 */
export function tonesOver<T>(
  ...layers: readonly (ChoiceTones<T> | ChoiceTones<AnyRecord> | undefined)[]
): ChoiceTones<T> | undefined {
  const said = layers.filter((one) => one !== undefined);
  if (said.length === 0) return undefined;
  if (said.length === 1) return said[0] as ChoiceTones<T>;
  const out: Record<string, Readonly<Record<string, Tone>>> = {};
  for (const layer of said)
    for (const [field, tones] of Object.entries(layer) as [string, Record<string, Tone>][])
      out[field] = { ...out[field], ...tones };
  return out as ChoiceTones<T>;
}

/** `look` over `base`, leaving out what `look` sets to `undefined`: «no tags» is not a hole. */
export function over<Base extends object, Look extends object>(
  base: Base,
  look: Look | undefined,
): Base {
  if (look === undefined) return base;
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [key, value] of Object.entries(look)) if (value !== undefined) out[key] = value;
  return out as Base;
}
