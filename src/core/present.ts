import { isCollection, Money, timeZoneNow } from "@sincpro/client-framework";
import {
  type AnyRecord,
  choiceLabelOf,
  type FieldMeta,
  labelOf,
  type Meta,
} from "@sincpro/criteria";
import { frameworkCopy } from "@sincpro/web-framework/core/copy";
import {
  fieldAt,
  fieldMetaOf,
  fieldPathOf,
  valueAt,
} from "@sincpro/web-framework/core/fieldPlace";
import { holdsFile, storedFileOf, storedFilesOf } from "@sincpro/web-framework/core/files";
import { identityFieldOf, recordKeyOf } from "@sincpro/web-framework/core/identity";
import { relatedOf } from "@sincpro/web-framework/core/related";
import { fieldAliasesOf } from "@sincpro/web-framework/core/relation";
import { holdsRichText, richTextPlainOf } from "@sincpro/web-framework/core/richText";

/** A field as every piece shows it: its word, its help, and what kind of value it holds. */
export type FieldView = {
  name: string;
  label: string;
  help: string | undefined;
  type: FieldMeta["type"];
  kind: FieldMeta["kind"];
  /** Right-aligned, tabular: a number, or a money. */
  numeric: boolean;
  /** The server can order by it — never a nullable column. */
  sortable: boolean;
  required: boolean;
  readonly: boolean;
};

/** Present when a field is named that the model does not declare: drawn plain, never thrown. */
const UNKNOWN: FieldMeta = {
  type: "unknown",
  kind: "scalar",
  nullable: true,
  sortable: false,
  ops: [],
};

function fieldOf(meta: Meta | null | undefined, name: string): FieldMeta {
  return fieldMetaOf(meta, name) ?? UNKNOWN;
}

function helpOf(field: FieldMeta, locale: string | undefined): string | undefined {
  const help = field.help;
  if (help === undefined) return undefined;
  return (locale ? help[locale] : undefined) ?? help["default"];
}

/**
 * The word a screen shows for a field, by its name or by its path (`receipt.number`): the one its
 * model gives it. A key the model gives none reads as the relation it is — `customer_id` is
 * «Customer» —, and what the model says nothing of, as its name.
 */
export function fieldLabelOf(
  meta: Meta | null | undefined,
  name: string,
  locale?: string,
): string {
  const place = fieldAt(meta, name);
  const label = labelOf(place.meta, place.name, locale);
  if (label !== place.name) return label;
  const [, other] = fieldAliasesOf(place.meta, place.name);
  if (other === undefined) return label;
  const besides = labelOf(place.meta, other, locale);
  return besides === other ? label : besides;
}

/**
 * How a field is SHOWN, decided once from the model and nowhere else.
 *
 * Context: this is the part of "render from the metadata" that is the same in every
 * piece. A table column, a fact of a record and a search chip all need the word for the field, whether it is a
 * number, whether it orders, and the text a value reads as («Pagada», «12/03/2026», «sí»,
 * «3 elementos»). What they draw it WITH is theirs; what it SAYS is decided here, so they
 * cannot disagree.
 */
export function viewOf(
  meta: Meta | null | undefined,
  name: string,
  locale?: string,
): FieldView {
  const field = fieldOf(meta, name);
  return {
    name,
    label: fieldLabelOf(meta, name, locale),
    help: helpOf(field, locale),
    type: field.type,
    kind: field.kind,
    numeric:
      field.type === "integer" ||
      field.type === "number" ||
      field.widget === "money" ||
      isMoneyDefinition(field.definition),
    sortable: field.sortable,
    required: field.required ?? false,
    readonly: field.readonly ?? false,
  };
}

/** Whether a field is ONE value, however it travels: a scalar, a file, a money — an amount and its
 *  currency are never read apart. */
function isOneValue(field: FieldMeta): boolean {
  return (
    field.kind === "scalar" ||
    holdsFile(field) ||
    (field.many !== true && isMoneyDefinition(field.definition))
  );
}

/**
 * The fields a screen shows when it names none: every one that is one value, in the order the
 * model declares them. Relations and other value objects are left out — they are not a column,
 * they are a page of their own (`RecordLines`) or a section.
 */
export function defaultFields(meta: Meta | null | undefined): string[] {
  if (!meta) return [];
  return Object.entries(meta.fields)
    .filter(([, field]) => isOneValue(field))
    .map(([name]) => name);
}

/** The bookkeeping every framework entity carries; shown on demand, never by default. */
export const BOOKKEEPING: ReadonlySet<string> = new Set(["version", "updated_at"]);

/**
 * What the framework writes on every record of its own: when and by whom it was made and last
 * changed, its version, when it went to the trash. A record's audit and its activity say these;
 * a form, a list inside a record and a record's facts never repeat them.
 */
export const STAMPS: ReadonlySet<string> = new Set([
  "version",
  "created_at",
  "created_by",
  "updated_at",
  "updated_by",
  "archived_at",
]);

/** `"2026-03-12"` as a LOCAL date: `new Date("2026-03-12")` is UTC midnight, the day before
 *  anywhere west of Greenwich. */
function localDate(text: string): Date {
  const [year, month, day] = text.split("-").map(Number);
  return new Date(year ?? 0, (month ?? 1) - 1, day ?? 1);
}

function decimals(text: string): number {
  const dot = text.indexOf(".");
  return dot < 0 ? 0 : text.length - dot - 1;
}

/**
 * One formatter per locale and shape, kept. Building an `Intl` formatter costs far more than
 * using one: built per cell, 2 000 rows × 8 fields took ~150 ms — a list that stutters on
 * every page. The set of shapes is tiny (three date/number styles × decimals × locales).
 */
const formatters = new Map<string, Intl.DateTimeFormat | Intl.NumberFormat>();

/**
 * How a date is written: `numeric` — «16/11/2026», «16/11/2026 15:36» — or `literal`, its month
 * in words — «16 nov 2026, 15:36» —, where space asks for a word (a phone).
 *
 * Context: Sincpro's standard is numeric, day first, whatever the language: a back office reads
 * columns of dates, and «16 nov» and «6 nov» do not line up. The month in words was the only
 * style, chosen by `Intl` for the locale. An application installs its style once
 * (`FrameworkProvider dateStyle`), as it installs its zone, and every cell, field, fact and
 * `useTextOf` writes it.
 */
export type DateStyle = "numeric" | "literal";

let dateStyle: DateStyle = "numeric";

/** Install how dates are written; `undefined` puts the default back (numeric). */
export function installDateStyle(style: DateStyle | undefined): void {
  dateStyle = style ?? "numeric";
}

/** The style dates are written in now. */
export const dateStyleNow = (): DateStyle => dateStyle;

function dateFormat(locale: string | undefined, withTime: boolean): Intl.DateTimeFormat {
  // An instant reads on the wall clock of the installed zone; a calendar day has no zone.
  const zone = withTime ? timeZoneNow() : "";
  const numeric = dateStyle === "numeric";
  // Numeric is the same everywhere — day, month, year — so its locale does not matter: only
  // its digits are read (`numericDate`), in Latin ones.
  const key = `d|${numeric ? "" : (locale ?? "")}|${withTime}|${zone}|${dateStyle}`;
  let format = formatters.get(key) as Intl.DateTimeFormat | undefined;
  if (format === undefined) {
    format = numeric
      ? new Intl.DateTimeFormat("en-GB", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
          numberingSystem: "latn",
          ...(withTime
            ? { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: zone }
            : {}),
        })
      : new Intl.DateTimeFormat(
          locale,
          withTime
            ? { dateStyle: "medium", timeStyle: "short", timeZone: zone }
            : { dateStyle: "medium" },
        );
    formatters.set(key, format);
  }
  return format;
}

/** «DD/MM/YYYY», and « HH:mm» after it for an instant: the digits in the order `en-GB` writes them,
 *  whatever it puts between. Read from its text and not from its parts, which cost three times as
 *  much: a list writes a date per cell each time it is drawn. */
function numericDate(date: Date, withTime: boolean): string {
  const [day, month, year, hour, minute] =
    dateFormat(undefined, withTime).format(date).match(/\d+/g) ?? [];
  const written = `${day}/${month}/${year}`;
  return withTime ? `${written} ${hour}:${minute}` : written;
}

function dateText(date: Date, locale: string | undefined, withTime: boolean): string {
  return dateStyle === "numeric"
    ? numericDate(date, withTime)
    : dateFormat(locale, withTime).format(date);
}

/**
 * Where numbers and money are written as the business writes them — `es-BO`: «Bs 1.150,50» —,
 * apart from the language of the words (`es`). Installed once with the zone and the currency
 * (`FrameworkProvider region`); without one, numbers follow the language.
 *
 * Context: with `locale="es"`, `Intl` wrote money as «1150,50 BOB» — Spanish has no region —,
 * and an application could not pass `es-BO` as its locale: labels are read by their exact
 * language key, and every `es` label fell back to the default (#42).
 */
let region: string | undefined;

/** Install the region numbers and money are written in (`"es-BO"`); `undefined` forgets it. */
export function installRegion(code: string | undefined): void {
  region = code;
}

/** The region numbers are written in now, if one was installed. */
export const regionNow = (): string | undefined => region;

function numberFormat(
  given: string | undefined,
  kept: number | undefined,
): Intl.NumberFormat {
  const locale = region ?? given;
  const key = `n|${locale ?? ""}|${kept ?? ""}`;
  let format = formatters.get(key) as Intl.NumberFormat | undefined;
  if (format === undefined) {
    format = new Intl.NumberFormat(
      locale,
      kept === undefined ? {} : { minimumFractionDigits: kept, maximumFractionDigits: kept },
    );
    formatters.set(key, format);
  }
  return format;
}

/** The currency codes `Intl` refused, by locale: asked once, not on every cell. */
const unknownCurrencies = new Set<string>();

function currencyFormat(
  given: string | undefined,
  currency: string,
): Intl.NumberFormat | null {
  const locale = region ?? given;
  const key = `c|${locale ?? ""}|${currency}`;
  if (unknownCurrencies.has(key)) return null;
  let format = formatters.get(key) as Intl.NumberFormat | undefined;
  if (format === undefined) {
    try {
      format = new Intl.NumberFormat(locale, {
        style: "currency",
        currency,
        minimumFractionDigits: Money.decimalsOf(currency),
        maximumFractionDigits: Money.decimalsOf(currency),
      });
    } catch {
      // Not an ISO 4217 code Intl knows (a token, a loyalty point): drawn as «amount CODE».
      unknownCurrencies.add(key);
      return null;
    }
    formatters.set(key, format);
  }
  return format;
}

/**
 * A money as a person reads it: `{ amount: "1150.5", currency: "BOB" }` → «Bs 1.150,50». The
 * amount goes to `Intl` as text, so no digit passes through a float, rounded to the currency's
 * decimals as an invoice shows it (`Money.rounded`).
 */
function moneyText(
  value: { amount: string | number; currency: string },
  locale?: string,
): string | null {
  let money: Money;
  try {
    money = Money.fromJSON(value).rounded();
  } catch {
    // A money of the right shape with an amount or a code that is not one (`"1,50"`, `""`): no
    // text, as any value object — never an error that takes the whole view down.
    return null;
  }
  const amount = money.amount as Intl.StringNumericLiteral;
  return (
    currencyFormat(locale, money.currency)?.format(amount) ??
    `${numberFormat(locale, money.decimals).format(amount)} ${money.currency}`
  );
}

/** What a record's model displays of it, as text; `null` when it displays nothing, or this record
 *  holds nothing there. Where a key would say nothing: a heading, a sentence about several. */
export function displayedNameOf(
  meta: Meta | null | undefined,
  record: AnyRecord,
  locale?: string,
): string | null {
  const display = meta?.display;
  return display ? textOf(meta, display, valueAt(meta, record, display), locale) : null;
}

/**
 * The name a record is read by: the field its model displays, as text; else the one it came with
 * under a conventional name (`display_name`, `name`); else its key. `""` when it holds none.
 *
 *     recordNameOf(invoiceMeta, invoice, "es")            -> "F-2026-0004"
 *     recordNameOf(null, { id: "BO", name: "Bolivia" })   -> "Bolivia"
 *     recordNameOf(noteMeta, { id: "N-9", name: "" })     -> "N-9"
 *
 * Context: a link, a choice, a tab, a crumb and a many2one each answered this on their own and
 * did not agree: a record whose model the contract does not describe read as its key though its
 * name had come with it, and a choice named by a date wrote it as the server sends it.
 */
export function recordNameOf(
  meta: Meta | null | undefined,
  record: AnyRecord,
  locale?: string,
): string {
  const displayed = displayedNameOf(meta, record, locale);
  if (displayed !== null) return displayed;
  const conventional = record["display_name"] ?? record["name"];
  return typeof conventional === "string" && conventional !== ""
    ? conventional
    : recordKeyOf(meta, record);
}

/**
 * What a value reads as when a screen holds it outside any model — a total it added up, a
 * due date of its own: the same text `textOf` gives a field of that type, in `locale`, on the
 * zone the application installed. `null` when there is nothing to read. `useTextOf()` binds them
 * to the provider's locale.
 *
 *     numberTextOf("1150.5", "es-BO")                              -> "1.150,5"
 *     dayTextOf("2026-03-12", "es")                                -> "12/03/2026"
 *     instantTextOf("2026-03-12T14:00:00Z", "es")                  -> "12/03/2026 10:00" (La Paz)
 *     moneyTextOf({ amount: "1150.5", currency: "BOB" }, "es-BO")  -> "Bs 1.150,50"
 *
 * Context: every application wrote its own money and date formatting for its own screens, on
 * the browser's zone and its own locale, while the framework had the right one private.
 */
export function numberTextOf(value: unknown, locale?: string): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (Number.isNaN(Number(value))) return String(value);
  // A decimal that travels as text goes to `Intl` as text: every digit kept, none through a
  // float (`"12345678901234567.89"` reads whole).
  if (typeof value === "string")
    return numberFormat(locale, decimals(value)).format(
      value.trim() as Intl.StringNumericLiteral,
    );
  return numberFormat(locale, undefined).format(Number(value));
}

/** A day (`"2026-03-12"`) as a person reads it. A day has no zone: it is never converted. */
export function dayTextOf(value: unknown, locale?: string): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string") return String(value);
  const day = localDate(value.slice(0, 10));
  return Number.isNaN(day.getTime()) ? value : dateText(day, locale, false);
}

/** An instant as a person reads it, on the wall clock of the zone the application installed. */
export function instantTextOf(value: unknown, locale?: string): string | null {
  if (value === null || value === undefined || value === "") return null;
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? String(value) : dateText(date, locale, true);
}

/** A money (`{ amount, currency }`) as a person reads it, rounded to its currency's decimals;
 *  `null` when the value is not one. */
export function moneyTextOf(value: unknown, locale?: string): string | null {
  return Money.isMoney(value) ? moneyText(value, locale) : null;
}

/**
 * The currency an amount is in when it carries none — a decimal the model draws as money
 * (`widget: "money"`, «Monto (Bs.)»): the business's, installed once with the zone
 * (`FrameworkProvider currency`). Without one, such an amount is rounded to two decimals and
 * written with no symbol.
 */
let currency: string | undefined;

/** Install the business's currency (`"BOB"`); `undefined` forgets it. */
export function installCurrency(code: string | undefined): void {
  currency = code;
}

/** The business's currency now, if one was installed. */
export const currencyNow = (): string | undefined => currency;

/** A bare amount drawn as money: in the business's currency, or rounded to cents. */
function amountText(value: unknown, locale: string | undefined): string | null {
  const amount = typeof value === "number" ? String(value) : value;
  if (typeof amount !== "string" || amount.trim() === "" || Number.isNaN(Number(amount)))
    return null;
  if (currency !== undefined) return moneyText({ amount, currency }, locale);
  return numberFormat(locale, 2).format(Number(amount));
}

/**
 * An amount as money, whatever shape it came in: a money (`{ amount, currency }`) in its own
 * currency, a bare amount (`1150.5`, `"1150.50"`) in the business's — a total a use case
 * answered, outside any model. `null` when it is neither.
 *
 *     amountTextOf("1150.5", "es")    -> "Bs 1.150,50"   (BOB installed, region es-BO)
 *     amountTextOf({ amount: "3", currency: "USD" }, "es")   -> "US$ 3,00"
 *
 * Context: `moneyTextOf` reads only a money, so a panel's «por revisar» — a plain decimal —
 * was wrapped by hand in `{ amount, currency: currencyNow() }` (#42).
 */
export function amountTextOf(value: unknown, locale?: string): string | null {
  return Money.isMoney(value) ? moneyText(value, locale) : amountText(value, locale);
}

/** A definition of exactly an amount and a currency: a money, whatever the entity calls it. */
export function isMoneyDefinition(definition: Meta | null | undefined): boolean {
  const parts = Object.keys(definition?.fields ?? {});
  return parts.length === 2 && parts.includes("amount") && parts.includes("currency");
}

/**
 * A value object read through its definition: «N.º de recibo: 0042 · Concepto: Cuota» — each
 * field by its label, in the order the definition declares them, the empty ones left out. A
 * money stays a money; a list of values reads as how many there are.
 */
function embeddedText(
  field: FieldMeta,
  value: unknown,
  locale: string | undefined,
): string | null {
  const definition = field.definition;
  // A money — by its value, or by a definition of an amount and a currency — is one, or nothing:
  // an amount that is not one never reads as «amount: 1,50 · currency: BOB».
  if (Money.isMoney(value) || isMoneyDefinition(definition))
    return moneyTextOf(value, locale);
  if (Array.isArray(value))
    return value.length === 0 ? null : frameworkCopy().value.items(value.length, true);
  if (!definition || typeof value !== "object" || value === null) return null;
  const parts = Object.keys(definition.fields)
    .map((name) => {
      const text = textOf(definition, name, (value as AnyRecord)[name], locale);
      return text === null ? null : `${fieldLabelOf(definition, name, locale)}: ${text}`;
    })
    .filter((part): part is string => part !== null);
  return parts.length === 0 ? null : parts.join(" · ");
}

/**
 * The text a value reads as. `null` when there is nothing to read — the caller draws its own
 * «empty» (a dash in a fact, nothing in a cell).
 *
 *     textOf(meta, "state", "paid", "es")            -> "Pagada"     (choice_labels)
 *     textOf(meta, "active", true, "es")              -> "sí"
 *     textOf(meta, "due", "2026-03-12", "es")         -> "12/03/2026" («12 mar 2026» literal)
 *     textOf(meta, "total", "1150.5", "es")           -> "1150,5"     (exact: digits kept)
 *     textOf(meta, "price", { amount: "19.9", currency: "BOB" }, "es") -> "19,90 Bs"
 *     textOf(meta, "monto", "25", "es")               -> "Bs 25,00"  (widget money, BOB installed)
 *     textOf(meta, "recibo", {numero: "0042", …})     -> "N.º de recibo: 0042 · …"
 *     textOf(meta, "recibo.numero", "0042")           -> "0042"
 *     textOf(meta, "lines", {items, count: {value: 30}}) -> "30 elementos"
 */
export function textOf(
  meta: Meta | null | undefined,
  name: string,
  value: unknown,
  locale?: string,
): string | null {
  if (value === null || value === undefined || value === "") return null;
  const place = fieldAt(meta, name);
  if (place.meta !== meta) return textOf(place.meta, place.name, value, locale);
  const field = fieldOf(meta, name);
  const copy = frameworkCopy();

  if (field.choices && field.choices.length > 0)
    return choiceLabelOf(meta, name, value, locale);

  // A file reads as the name it was sent with — never its storage key, never its JSON.
  if (holdsFile(field)) {
    const files = field.many === true ? storedFilesOf(value) : [storedFileOf(value)];
    return files.map((file) => file?.name).join(", ") || null;
  }

  // Formatted text reads as its words where there is one line: never its tags.
  if (holdsRichText(field) && typeof value === "string")
    return richTextPlainOf(value) || null;

  // An amount the model draws as money is money, though it travels bare.
  if (field.widget === "money" && field.kind === "scalar") {
    const amount = amountText(value, locale);
    if (amount !== null) return amount;
  }

  switch (field.type) {
    case "boolean":
      return value ? copy.value.yes : copy.value.no;
    case "date":
      return dayTextOf(value, locale);
    case "datetime":
      return instantTextOf(value, locale);
    case "integer":
    case "number":
      return numberTextOf(value, locale);
    case "text[]":
      return Array.isArray(value)
        ? value.length === 0
          ? null
          : value.join(", ")
        : String(value);
    case "one2many":
    case "many2many": {
      const related = relatedOf(value);
      return copy.value.items(related.count.value, related.count.exact);
    }
    case "many2one":
      return typeof value === "object"
        ? recordNameOf(field.definition, value as AnyRecord, locale) || null
        : String(value);
    case "embedded":
      // A value object reads through its definition; a money, the one every ERP holds, as one.
      return embeddedText(field, value, locale);
    default:
      return typeof value === "object" ? JSON.stringify(value) : String(value);
  }
}

function compactFormat(
  given: string | undefined,
  currency: string | undefined,
): Intl.NumberFormat | null {
  const locale = region ?? given;
  const key = `k|${locale ?? ""}|${currency ?? ""}`;
  let format = formatters.get(key) as Intl.NumberFormat | undefined;
  if (format === undefined) {
    try {
      format = new Intl.NumberFormat(locale, {
        notation: "compact",
        maximumFractionDigits: 1,
        ...(currency === undefined ? {} : { style: "currency", currency }),
      });
    } catch {
      // A currency `Intl` does not know: the long text says it whole.
      return null;
    }
    formatters.set(key, format);
  }
  return format;
}

/**
 * A number where room is short — a chart's axis, beside a sparkline: the same value `textOf`
 * reads, to the thousand or the million, money still in its currency.
 *
 *     shortTextOf(meta, "monto", 120000, "es-BO")   -> "Bs 120 k"   (widget money, BOB installed)
 *     shortTextOf(meta, "bytes", 79691776, "es")    -> "79,7 M"
 *     shortTextOf(meta, "state", "paid", "es")      -> "Pagada"     (not a number: as textOf)
 *
 * Context: web-ui's `PivotMeasure.formatShort`. Without it an axis wrote the bare number, and a
 * money lost its currency under every tick.
 */
export function shortTextOf(
  meta: Meta | null | undefined,
  name: string,
  value: unknown,
  locale?: string,
): string | null {
  const field = fieldOf(meta, name);
  const money = field.widget === "money" && field.kind === "scalar";
  const number = value === null || value === undefined || value === "" ? NaN : Number(value);
  if ((!money && field.type !== "number" && field.type !== "integer") || Number.isNaN(number))
    return textOf(meta, name, value, locale);
  return (
    compactFormat(locale, money ? currency : undefined)?.format(number) ??
    textOf(meta, name, value, locale)
  );
}

/**
 * The value a column orders and groups on: the raw scalar, never the text. ISO dates order
 * as text; a decimal that travels as text orders as a number.
 */
export function sortKeyOf(
  meta: Meta | null | undefined,
  name: string,
  value: unknown,
): string | number | boolean | null {
  if (value === null || value === undefined) return null;
  const field = fieldOf(meta, name);
  if (field.type === "number" || field.type === "integer") {
    const number = Number(value);
    return Number.isNaN(number) ? null : number;
  }
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean")
    return value;
  if (field.type === "one2many" || field.type === "many2many")
    return relatedOf(value).count.value;
  return textOf(meta, name, value);
}

/**
 * How a person calls a place inside a record, named as the server points at it (`lines/33/qty`) or
 * as a screen writes it (`receipt.number`): «Email», «Lines 34 · Quantity», «Receipt · Number». A
 * line is counted from one, found by its identity or its position (`linePlacesOf`). `undefined` for
 * a place the model does not have: a name of the server's is nobody's label.
 */
export function placeLabelOf(
  meta: Meta | null | undefined,
  place: string,
  values: AnyRecord,
  locale?: string,
): string | undefined {
  const [head = "", ...rest] = fieldPathOf(place).split("/");
  const field = meta?.fields[head];
  if (field === undefined) return undefined;
  const label = fieldLabelOf(meta, head, locale);
  const held = values[head];
  const inside = (path: readonly string[], within: unknown): string => {
    const part =
      path.length === 0
        ? undefined
        : placeLabelOf(field.definition, path.join("/"), recordIn(within), locale);
    return part === undefined ? "" : ` · ${part}`;
  };
  if (!Array.isArray(held) && !isCollection(held)) return `${label}${inside(rest, held)}`;
  const [at = "", ...inLine] = rest;
  const { items } = relatedOf<AnyRecord>(held);
  const identity = identityFieldOf(field.definition);
  const found = items.findIndex((line) => String(line[identity]) === at);
  const index = found === -1 && at !== "" ? Number(at) : found;
  const line = index >= 0 ? `${label} ${String(index + 1)}` : label;
  return `${line}${inside(inLine, items[index])}`;
}

/** Several places by the words a person knows them by — what a record lacks (`missingOf`) —, without
 *  the ones its model does not have. */
export function placeLabelsOf(
  meta: Meta | null | undefined,
  places: readonly string[],
  values: AnyRecord,
  locale?: string,
): string[] {
  return places.flatMap((place) => placeLabelOf(meta, place, values, locale) ?? []);
}

/** What a value holds by name: nothing, when it is not one of several fields. */
const recordIn = (value: unknown): AnyRecord =>
  typeof value === "object" && value !== null ? (value as AnyRecord) : {};
