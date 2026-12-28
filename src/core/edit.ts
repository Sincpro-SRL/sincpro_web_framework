import { isCollection, totalOf } from "@sincpro/client-framework";
import {
  type AnyRecord,
  type Expression,
  type FieldError,
  matches,
  type Meta,
  valueOf,
} from "@sincpro/criteria";
import { isEmptyValue } from "@sincpro/web-framework/core/emptyValue";
import { fieldKindOf } from "@sincpro/web-framework/core/fieldKind";
import {
  fieldAt,
  fieldMetaOf,
  fieldPathOf,
  isWithin,
  recordWith,
  valueAt,
} from "@sincpro/web-framework/core/fieldPlace";
import {
  identityFieldOf,
  keyFieldOf,
  recordKeyOf,
} from "@sincpro/web-framework/core/identity";
import { isReference } from "@sincpro/web-framework/core/lines";
import { isMoneyDefinition } from "@sincpro/web-framework/core/present";
import {
  fieldAliasesOf,
  relationFieldOf,
  writtenFieldsOf,
} from "@sincpro/web-framework/core/relation";

/**
 * What an edit is, as plain functions: the state of each field and what changed.
 *
 * Context: sincpro_framework publishes form HINTS on each field — `readonly`, `required`, and
 * `readonly_when` / `required_when` / `visible_when` as criteria conditions over the record —
 * and says they are evaluated «with the same evaluator a client filters with». So a field's
 * state is `matches(values, condition, meta)` over what is on screen NOW: typing «card» in the
 * payment makes «card reference» required at once, with no round trip. A `Preview` from the
 * server, when the entity has one, refines it — the server's word wins.
 *
 * Hints are defaults for a screen, never protection: the server keeps whatever rule matters.
 */
export type FieldState = { readonly: boolean; required: boolean; visible: boolean };

/**
 * What a server preview said about a field. A list of records — an invoice's lines — carries
 * each one's own in `items`, by the line: its identity, or its position for a line that has
 * none (sincpro_framework's `FieldState.items`).
 */
export type ServerFieldState = Partial<FieldState> & {
  items?: Readonly<Record<string, Readonly<Record<string, ServerFieldState>>>>;
};
/** What a server preview said, by field. */
export type FieldStates = Readonly<Record<string, ServerFieldState>>;

/** What the server's preview warned about, pointing where it belongs (`path`: the field, or a
 *  line's cell — `["lines", "0192…", "price"]`, the line by its identity, by its position when
 *  it has none). It refuses nothing. sincpro_framework's warning. */
export type Advice = {
  message: string;
  field?: string | null;
  path?: readonly (string | number)[];
  /** The rule that said it (`Sale.delivery_when_confirmed`), when one did. */
  rule?: string | null;
  /** A rule the save enforces (`@check`): the save will be refused while it holds. */
  blocks_save?: boolean;
};

/**
 * What a change of `name` moves, computed here when every field it reaches says how
 * (`computes`, the formula the server published): each in the order the server runs them, a
 * computation of a computation reading the one before. `undefined` when one of them does not
 * say — the server's preview answers it — or the change reaches nothing.
 *
 *     computedLocally(saleMeta, { subtotal: "25.30", discount: "1.5" }, "discount")
 *       ->  { total: "22.105" }
 */
export function computedLocally(
  meta: Meta | null | undefined,
  values: AnyRecord,
  name: string,
): AnyRecord | undefined {
  const reached = meta?.fields[name]?.affects ?? [];
  if (meta == null || reached.length === 0) return undefined;
  const working: AnyRecord = { ...values };
  const moved: AnyRecord = {};
  for (const one of reached) {
    const formula = meta.fields[one]?.computes;
    if (formula === undefined || formula === null) return undefined;
    working[one] = valueOf(formula, working);
    moved[one] = working[one];
  }
  return moved;
}

/**
 * Whether a change of `name` needs the server's preview: when the model says what each change
 * reaches (`affects`, `judged_by` — sincpro_framework publishes them in the contract), only a
 * field that reaches something does; a model that says nothing of it is always asked.
 */
export function needsPreview(meta: Meta | null | undefined, name: string): boolean {
  const fields = Object.values(meta?.fields ?? {});
  const says = fields.some((one) => one.affects !== undefined || one.judged_by !== undefined);
  if (!says) return true;
  const field = meta?.fields[name];
  return (field?.affects?.length ?? 0) > 0 || (field?.judged_by?.length ?? 0) > 0;
}

/**
 * What a change of `names` reaches in a form that holds `values`: what is computed `here`, and the
 * names the server has to be asked about (`reaching`). What the server wrote down is computed as it
 * would be, so a change whose every reach has a formula needs it only for a rule that judges it;
 * one that reaches nothing — no computation, no rule — has nothing to ask.
 *
 *     reachOf(saleMeta, { quantity: 3, price: "8" }, ["quantity"])
 *       ->  { here: { subtotal: "24" }, reaching: [] }
 */
export function reachOf(
  meta: Meta | null | undefined,
  values: AnyRecord,
  names: readonly string[],
): { here: AnyRecord; reaching: string[] } {
  const here: AnyRecord = {};
  const reaching = names.filter((name) => {
    const field = name.split(".")[0] ?? name;
    // A list's own fields are computed line by line, on the server.
    const local = Array.isArray(values[field])
      ? undefined
      : computedLocally(meta, { ...values, ...here }, field);
    Object.assign(here, local);
    const isJudged = (meta?.fields[field]?.judged_by?.length ?? 0) > 0;
    return needsPreview(meta, field) && (local === undefined || isJudged);
  });
  return { here, reaching };
}

/**
 * What was computed for the form and a new answer about `names` does not speak of: a preview
 * answers what the fields asked reach, so what another field moved before still holds. A model
 * that does not say what its fields reach answers for the whole form.
 */
export function outOfReach(
  meta: Meta | null | undefined,
  names: readonly string[],
  computed: AnyRecord,
): AnyRecord {
  const says = Object.values(meta?.fields ?? {}).some((one) => one.affects !== undefined);
  if (!says) return {};
  const reached = new Set(
    names.flatMap((name) => meta?.fields[name.split(".")[0] ?? name]?.affects ?? []),
  );
  return Object.fromEntries(Object.entries(computed).filter(([name]) => !reached.has(name)));
}

/** What the server computed for fields a person writes: a price a product proposes. */
export function proposedOf(meta: Meta | null | undefined, computed: AnyRecord): AnyRecord {
  return Object.fromEntries(
    Object.entries(computed).filter(([name]) => {
      const field = meta?.fields[name];
      return field !== undefined && !field.readonly;
    }),
  );
}

/**
 * The fields of `typed` to ask the server about when all of them are asked at once — the record
 * was read again —: one that proposes a value the person typed over is left out, or its proposal
 * would run again and what follows from it be computed over it.
 *
 *     typed: { product: "P", price: "8" }, product affects price  -> ["price"]
 */
export function typedToAsk(meta: Meta | null | undefined, typed: AnyRecord): string[] {
  return Object.keys(typed).filter(
    (name) => !(meta?.fields[name]?.affects ?? []).some((one) => one in typed),
  );
}

function holds(values: AnyRecord, condition: unknown, meta: Meta): boolean {
  if (condition === null || condition === undefined) return false;
  return matches(values, condition as Expression, meta);
}

/**
 * What a form does with a field over the values on screen: the model's hints, refined by the
 * server's word (`fromServer`). A relation to one and its key are one field, so what is said of
 * either holds for both: asked for as `customer`, `customer_id` is asked for too.
 */
export function fieldStateOf(
  meta: Meta | null | undefined,
  name: string,
  values: AnyRecord,
  fromServer?: FieldStates,
): FieldState {
  const [own, other] = fieldAliasesOf(meta, name);
  const state = saidStateOf(meta, own, values, fromServer);
  if (other === undefined) return state;
  const besides = saidStateOf(meta, other, values, fromServer);
  return {
    readonly: state.readonly || besides.readonly,
    required: state.required || besides.required,
    visible: state.visible && besides.visible,
  };
}

/** What is said of a field by this name. */
function saidStateOf(
  meta: Meta | null | undefined,
  name: string,
  values: AnyRecord,
  fromServer: FieldStates | undefined,
): FieldState {
  const place = fieldAt(meta, name);
  if (place.meta !== meta) {
    // A part of an embedded value (`receipt.number`): its own hints, over that value, inside the
    // state of the whole — hidden with it, and read only with it.
    const holder = name.slice(0, name.indexOf("."));
    const whole = fieldStateOf(meta, holder, values, fromServer);
    const held = values[holder];
    const part = fieldStateOf(
      meta?.fields[holder]?.definition,
      name.slice(holder.length + 1),
      typeof held === "object" && held !== null ? (held as AnyRecord) : {},
    );
    return {
      visible: whole.visible && part.visible,
      readonly: whole.readonly || part.readonly,
      required: part.required && !whole.readonly,
    };
  }
  const field = meta?.fields[name];
  const own: FieldState =
    field === undefined || meta == null
      ? { readonly: false, required: false, visible: true }
      : {
          readonly: (field.readonly ?? false) || holds(values, field.readonly_when, meta),
          required: (field.required ?? false) || holds(values, field.required_when, meta),
          visible:
            field.visible_when === null || field.visible_when === undefined
              ? true
              : holds(values, field.visible_when, meta),
        };
  // `items` is the lines' own word, read with `lineStatesOf` — never a state of the field.
  const { items: _lines, ...server } = fromServer?.[name] ?? {};
  return { ...own, ...server };
}

/**
 * The states the server said of one line of a list of records: under the line's identity —
 * the same line wherever it moved — or under its position when it has none.
 */
export function lineStatesOf(
  fromServer: FieldStates | undefined,
  name: string,
  line: AnyRecord | undefined,
  index: number,
  identity: string,
): FieldStates | undefined {
  const items = fromServer?.[name]?.items ?? {};
  const own = line?.[identity];
  const named =
    own === undefined || own === null || own === "" ? undefined : items[String(own)];
  return named ?? items[String(index)];
}

/**
 * Where the server names a line in a path, most specific first: `lines/0192…` by its identity,
 * `lines/2` by its position — an error, a warning and a state are looked for under each.
 */
export function linePlacesOf(
  name: string,
  line: AnyRecord,
  index: number,
  identity: string,
): string[] {
  const own = line[identity];
  return own === undefined || own === null || own === ""
    ? [`${name}/${index}`]
    : [`${name}/${String(own)}`, `${name}/${index}`];
}

/** The fields whose value differs from the record's — what a save or a draft sends. */
export function changesOf(record: AnyRecord, values: AnyRecord): AnyRecord {
  const changed: AnyRecord = {};
  for (const [name, value] of Object.entries(values))
    if (JSON.stringify(value) !== JSON.stringify(record[name])) changed[name] = value;
  return changed;
}

/**
 * Whether a record says nothing in a field — by its name or by its path (`receipt.number`) —, read
 * by what the field is: a relation to one is its key, for the record beside it comes only when the
 * read expands it; one to several, its records; a money, its amount; any other value the record
 * embeds says nothing when none of its parts does.
 *
 *     isEmptyField(saleMeta, "customer", { customer_id: "C-1" })                   -> false
 *     isEmptyField(saleMeta, "total", { total: { amount: null, currency: "BOB" } }) -> true
 */
export function isEmptyField(
  meta: Meta | null | undefined,
  name: string,
  values: AnyRecord,
): boolean {
  const relation = relationFieldOf(meta, name);
  const isKeyed = relation?.many === false && fieldMetaOf(meta, relation.key) !== undefined;
  const held = valueAt(meta, values, isKeyed ? relation.key : name);
  if (isCollection(held)) return totalOf(held).value === 0;
  const definition = fieldMetaOf(meta, name)?.definition;
  if (isKeyed || definition == null || typeof held !== "object" || held === null)
    return isEmptyValue(held);
  if (Array.isArray(held)) return held.length === 0;
  const parts = held as AnyRecord;
  return isMoneyDefinition(definition)
    ? isEmptyValue(parts["amount"])
    : Object.keys(parts).every((part) => isEmptyField(definition, part, parts));
}

/**
 * What is missing before it can be saved: each required, visible, editable field left empty, once —
 * a relation to one by its key, the name it is written by.
 *
 * Of a value the record embeds, its own parts by their path, when it is asked for or something of
 * it is written: half a receipt lacks `receipt.number`, and none at all lacks nothing.
 */
export function missingOf(
  meta: Meta | null | undefined,
  values: AnyRecord,
  fromServer?: FieldStates,
): string[] {
  return writtenFieldsOf(meta).flatMap((name) => missingAt(meta, name, values, fromServer));
}

/** What a record lacks at `name`: nothing while nobody can write it, or nobody asks for it. */
function missingAt(
  meta: Meta | null | undefined,
  name: string,
  values: AnyRecord,
  fromServer: FieldStates | undefined,
): string[] {
  const { readonly, required, visible } = fieldStateOf(meta, name, values, fromServer);
  if (!visible || readonly) return [];
  return required || !isEmptyField(meta, name, values)
    ? unwrittenOf(meta, name, values, fromServer)
    : [];
}

/** What is left to write of a field that has to be there: itself, or the parts it lacks. */
function unwrittenOf(
  meta: Meta | null | undefined,
  name: string,
  values: AnyRecord,
  fromServer?: FieldStates,
): string[] {
  const kind = fieldKindOf(meta, name);
  const parts =
    kind.kind === "embedded" ? writtenFieldsOf(fieldMetaOf(meta, name)?.definition) : [];
  const lacking = parts.flatMap((part) =>
    missingAt(meta, `${name}.${part}`, values, fromServer),
  );
  if (lacking.length > 0) return lacking;
  return isEmptyField(meta, name, values) && !isUnread(meta, name, values) ? [name] : [];
}

/** Whether a stored record was read without its related ones: it may hold some, and nobody could
 *  add what the screen does not have. */
function isUnread(meta: Meta | null | undefined, name: string, values: AnyRecord): boolean {
  const isRelated =
    meta?.fields[name]?.kind === "relation" && meta.fields[name].many === true;
  return isRelated && values[name] === undefined && recordKeyOf(meta, values) !== "";
}

/** Why a change was not even sent for one record: it is that record's failure, in the copy's words. */
export class NotChangeable extends Error {
  constructor(sentence: string) {
    super(sentence);
    this.name = "NotChangeable";
  }
}

/**
 * What keeps `values` — each by its name, `receipt.number` too — from being written on one record
 * among many, by the hints its model publishes: a field read only on it, or one the change makes
 * required and nobody was asked — «card» without its reference. `null` when nothing does.
 */
export function notChangeableOf(
  meta: Meta | null | undefined,
  record: AnyRecord,
  values: AnyRecord,
): { readonly: string[]; missing: string[] } | null {
  const readonly = Object.keys(values).filter((name) => {
    const state = fieldStateOf(meta, name, record);
    return state.readonly || !state.visible;
  });
  // Only what THIS change leaves missing: a record stored without one before is not its fault.
  const before = missingOf(meta, record);
  const missing = missingOf(meta, recordWith(meta, record, values)).filter(
    (name) => !before.includes(name),
  );
  return readonly.length + missing.length === 0 ? null : { readonly, missing };
}

/** A field the record needs once it is where it is going, and whether it already has it. */
export type StageNeed = { name: string; done: boolean };

/**
 * What a record needs to reach its next stage: the fields the model requires THERE and not
 * here, each with whether it is already filled.
 *
 *     needsToReach(saleMeta, sale, { state: "delivered" })
 *       ->  [{ name: "delivery_date", done: true }, { name: "received_by", done: false }]
 *
 * Context: a person learns what is missing from the refusal, after pressing. The server already
 * publishes it (`required_when: state = delivered`), and it is an ordinary hint read over the
 * record as it WOULD be — so no stage has a list of requirements written on a screen, and a rule
 * added in the backend shows up here on its own.
 *
 * A field that is read only there still counts: a delivered sale locks its date, and that is
 * exactly why it has to be there before. One that is not shown there does not, nor one the model
 * hides until then: nobody could fill it from here. It says what the
 * hints say; a rule the server only checks when saving is said by its preview (`Advice`).
 */
export function needsToReach(
  meta: Meta | null | undefined,
  values: AnyRecord,
  change: AnyRecord,
): StageNeed[] {
  const there = { ...values, ...change };
  return writtenFieldsOf(meta).flatMap((name) => {
    if (name in change) return [];
    const now = fieldStateOf(meta, name, values);
    const next = fieldStateOf(meta, name, there);
    const isAsked = next.required && next.visible && now.visible && !now.required;
    return isAsked ? [{ name, done: unwrittenOf(meta, name, values).length === 0 }] : [];
  });
}

/**
 * Where the server's word points inside the record, as one key: `"discount"`, `"lines/1/qty"`.
 * A JSON pointer (RFC 6901), bare (`/discount`) or as a fragment (`#/values/lines/1/qty`) — the
 * command's `values/` envelope dropped, `~1`/`~0` read back — or a path (`["lines", 1, "qty"]`).
 * Errors and warnings are read with the same rule, so both land on the same cell.
 */
export function pathOf(at: string | readonly (string | number)[]): string {
  if (typeof at !== "string") return at.map(String).join("/");
  const segments = at
    .replace(/^#/, "")
    .replace(/^\//, "")
    .split("/")
    .map((one) => one.replace(/~1/g, "/").replace(/~0/g, "~"));
  if (segments[0] === "values" && segments.length > 1) segments.shift();
  return segments.join("/");
}

/**
 * The server's word on what did not validate, by where it points (`pathOf`): a field's own
 * error under its name, a line's cell's under its whole path (`lines/1/qty`). The first word for
 * a place wins. `errorAt` reads a field's, its lines' included.
 */
export function errorsByField(
  errors: readonly FieldError[] | undefined,
): Record<string, string> {
  const found: Record<string, string> = {};
  for (const error of errors ?? []) {
    const at = pathOf(error.pointer);
    if (at !== "" && found[at] === undefined) found[at] = error.detail;
  }
  return found;
}

/**
 * What is refused of a field — by its name, `receipt.number` too — or of anything under it
 * (`lines` finds `lines/1/qty`): what marks it invalid. Of one that goes by several names
 * (`fieldAliasesOf`), hand them all: what is said of the first of them that has something.
 */
export function errorAt(
  errors: Readonly<Record<string, string>>,
  ...names: readonly string[]
): string | undefined {
  const refused = Object.keys(errors);
  for (const place of names.map(fieldPathOf)) {
    const found =
      refused.find((one) => one === place) ?? refused.find((one) => isWithin(one, place));
    if (found !== undefined) return errors[found];
  }
  return undefined;
}

/** The warnings of a field or of anything under it — a line's (`lines/1`) finds its cells'. One
 *  with no path is placed by its field. Of one that goes by several names, hand them all. */
export function adviceAt(advice: readonly Advice[], ...names: readonly string[]): Advice[] {
  const places = names.map(fieldPathOf);
  return advice.filter((one) => places.some((place) => isWithin(pathOfAdvice(one), place)));
}

/** Where a warning points: its path, else its field. */
export const pathOfAdvice = ({ path, field }: Advice): string =>
  path !== undefined && path.length > 0 ? pathOf(path) : (field ?? "");

/**
 * What a refusal still says after `written` was written again: a field corrected — or a part of
 * it, or the list it is in — is the next save's to judge. A flow would otherwise stay blocked by
 * what no longer holds.
 */
export function errorsLeft(
  errors: Readonly<Record<string, string>>,
  written: ReadonlySet<string>,
): Record<string, string> {
  const isWritten = (at: string) =>
    [...written].some((place) => isWithin(at, place) || isWithin(place, at));
  return Object.fromEntries(Object.entries(errors).filter(([at]) => !isWritten(at)));
}

/**
 * A record that does not exist yet: the defaults the model publishes for each field
 * (`FieldMeta.default`, sincpro_framework's `defaults_of`), and nothing else.
 *
 *     defaultsOf(invoiceMeta)  ->  { state: "draft", payment: "cash", discount: "0" }
 */
export function defaultsOf(meta: Meta | null | undefined): AnyRecord {
  const values: AnyRecord = {};
  for (const [name, field] of Object.entries(meta?.fields ?? {}))
    if (field.default !== null && field.default !== undefined) values[name] = field.default;
  return values;
}

/**
 * What a create sends: every value on screen the caller may write. A field the model marks
 * `readonly` is the server's to fill (the number, the totals), and an empty one is left for
 * the server's own default — never sent as `""`.
 *
 * Context: only the model's fixed `readonly` counts, never a `readonly_when`: a currency chosen
 * and then locked by the lines added after it is still the record's currency, and a key written
 * when creating and never after (a tenant's slug) is a `readonly_when` the backend publishes for
 * the stored record. Both travel.
 */
export function creationOf(meta: Meta | null | undefined, values: AnyRecord): AnyRecord {
  const sent: AnyRecord = {};
  for (const [name, value] of Object.entries(values)) {
    if (meta?.fields[name]?.readonly === true) continue;
    if (value === undefined || value === null || value === "") continue;
    sent[name] = value;
  }
  return sent;
}

/**
 * What a new record may start with, taken from another: never what says which one that is, nor
 * what only the server writes — its id, its version, its stamps —, in it or in its lines.
 *
 *     carriedOf(expense, { id: "7", version: 3, supplier_id: "s1", lines: [{ id: "l1", qty: 2 }] })
 *       -> { supplier_id: "s1", lines: [{ qty: 2 }] }
 */
export function carriedOf(meta: Meta | null | undefined, values: AnyRecord): AnyRecord {
  const identity = keyFieldOf(meta);
  const carried = Object.entries(values).filter(
    ([name]) =>
      name !== identity && name !== "version" && meta?.fields[name]?.readonly !== true,
  );
  return Object.fromEntries(
    carried.map(([name, value]) => {
      const field = meta?.fields[name];
      return field?.type === "one2many" && !isReference(field) && Array.isArray(value)
        ? [name, value.map((line: AnyRecord) => carriedOf(field.definition, line))]
        : [name, value];
    }),
  );
}

/**
 * Whether a new record of `entity` can be stored: by its `create`, or by sincpro_framework's
 * `Edit` under a key the client mints (`newEntityId`) — `Edit` names a record by `id`, so only a
 * model keyed by `id`; one keyed by another field (an invoice's number, the server's to give) is
 * created through `create` alone.
 *
 * Context: a list offered «Nuevo» only for `create`, while the record screen it opened could
 * create through `Edit`: an application that speaks `Edit` wrote its own «Nuevo» (quipu).
 */
export function canCreate(
  entity: { operations: { edit?: unknown; commands?: { create?: unknown } } },
  meta: Meta | null | undefined,
): boolean {
  if (entity.operations.commands?.create !== undefined) return true;
  return entity.operations.edit !== undefined && keyFieldOf(meta) === "id";
}

/**
 * `input` with what `operation` names besides it taken from the record on screen — the record
 * it lives under (`tenant_id`), a key a REST path holds —: the form has it, the caller does not.
 *
 *     withTargetsOf(previewMember, { tenant_id: "acme", name: "Ana" }, { values })
 *       ->  { values, tenant_id: "acme" }
 */
export function withTargetsOf(
  operation: { targets: Readonly<Record<string, string>> },
  record: AnyRecord,
  input: AnyRecord,
): AnyRecord {
  const taken = Object.values(operation.targets).filter(
    (field) => input[field] === undefined && record[field] !== undefined,
  );
  return { ...Object.fromEntries(taken.map((field) => [field, record[field]])), ...input };
}

/**
 * What an edit of a STORED record sends (sincpro_framework's `Edit`): the fields the person
 * changed, and inside them nothing the model marks `readonly` — a line keeps only its identity,
 * the way the form names the line it edits.
 *
 *     editedOf(invoiceMeta, record, ["discount", "lines"])
 *       ->  { discount: "5", lines: [{ id: "l1", qty: 2 }, { qty: 1 }] }
 *
 * Context: the form used to send the record whole, as it holds it — `id`, `version`,
 * `created_at` and each line's own among them. sincpro_framework up to 3.36 refused a field the
 * framework writes at every level (`apply_values`); 3.37 leaves that echo out, but still
 * refuses a relation read as a page (`{items, count, cursor}`) written back, since it would
 * remove every record the page did not bring. So a stored record could be created and never
 * edited. The backend keeps what it stored and the caller's draft, and puts this edit on top of
 * both: what changed is all it needs, on either version. The model marks the fields the
 * framework writes `readonly` (and the computed ones), so nothing here names them. A new record
 * goes through `creationOf`.
 */
export function editedOf(
  meta: Meta | null | undefined,
  values: AnyRecord,
  changed: readonly string[],
): AnyRecord {
  const sent: AnyRecord = {};
  for (const name of changed) {
    const field = meta?.fields[name];
    if (field?.readonly === true) continue;
    sent[name] = writableOf(field?.definition, values[name]);
  }
  return sent;
}

/** A value of a list of records (the lines) or of one record held inside (a value object),
 *  without what the model of those records marks `readonly` — the identity kept. Anything else
 *  as it is. */
function writableOf(definition: Meta | null | undefined, value: unknown): unknown {
  if (definition == null || value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((one) => writableOf(definition, one));
  const identity = identityFieldOf(definition);
  const kept: AnyRecord = {};
  for (const [name, one] of Object.entries(value)) {
    const field = definition.fields[name];
    if (name !== identity && field?.readonly === true) continue;
    kept[name] = writableOf(field?.definition, one);
  }
  return kept;
}
