import {
  type Entity,
  instantOf,
  Money,
  type OperationTransport,
  readPage,
  timeZoneNow,
} from "@sincpro/client-framework";
import {
  type AnyRecord,
  type Criteria,
  type Expression,
  matching,
  type Meta,
  searchOver,
} from "@sincpro/criteria";
import { frameworkCopy } from "@sincpro/web-framework/core/copy";
import { fieldMetaOf, valueAt } from "@sincpro/web-framework/core/fieldPlace";
import { lookupOf } from "@sincpro/web-framework/core/lookup";
import { fieldLabelOf } from "@sincpro/web-framework/core/present";
import type { RelationField } from "@sincpro/web-framework/core/relation";
import { type ValueModel, valueModelOf } from "@sincpro/web-framework/core/valueModel";
import {
  currencyNow,
  namesOfCurrency,
  regionNow,
} from "@sincpro/web-framework/core/valueText";
import { type PastedLine, readDate, readNumber } from "@sincpro/web-ui";

/**
 * A range copied from a spreadsheet, read as the lines of a record: each cell by the type its
 * field has in the model.
 *
 * Context: a supplier sends an order of forty lines in Excel, and they were typed one by one.
 * web-ui says which line each row falls on and what each cell SAYS (`LineItems onPasteLines`); it
 * never writes text over a value, because what a column means is the model's. Here a number is
 * read as the person's language writes it, a choice by its label, a yes by its word, and a
 * many2one by what its record is called — asked of the server, once per different text, and
 * taken only when ONE record says exactly that: a near miss is somebody else's product. What
 * cannot be read is left out and said, never guessed. A blank cell leaves its field as it is, and
 * a blank row its line.
 *
 * The titles, when they were copied too, say which column is which: a supplier's come in another
 * order than the screen's, and a price read as a quantity is a wrong order nobody notices. So is a
 * price in dollars read as one in bolivianos: a text that says another currency is not read.
 */

/** A record found for the text of a cell, or `null`: none, or more than one. */
export type Found = { id: string; record: AnyRecord };

/** What a pasted row writes on its line. */
export type ReadLine = { kind: "change" | "add"; line: AnyRecord; changes: AnyRecord };

/** A cell that was not written: the field's label — none, past the last column — and what it
 *  said. */
export type Unread = { label: string; text: string };

/** A pasted range, read: what it writes, the cells that say nothing their field can hold, and the
 *  titles that name no column here. */
export type PastedLines = { lines: ReadLine[]; unread: Unread[]; strange: string[] };

/**
 * The field each column of the range names, when its first row is the titles; `null` when it is a
 * line. Two columns called as ours are titles even among others — no line says both —; a single
 * one is, when it is all the row says.
 */
function titlesOf(
  first: PastedLine<AnyRecord> | undefined,
  columns: readonly string[],
  labelOf: (field: string) => string,
): readonly (string | undefined)[] | null {
  if (first === undefined) return null;
  const free = new Map(columns.map((field) => [folded(labelOf(field)), field]));
  const named = first.texts.map((text) => {
    const field = free.get(folded(text));
    // The second column of the same name is not known which one it is.
    free.delete(folded(text));
    return field;
  });
  const said = first.texts.filter((text) => text !== "").length;
  const known = named.filter((field) => field !== undefined).length;
  return known >= 2 || (known > 0 && known === said) ? named : null;
}

/** Without case, accents or spare spaces: «  Cemento  GRIS » is «cemento gris». */
function folded(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/**
 * The value a text says for `field`, in the shape its control writes it; `undefined` when it says
 * none — a word in a number, a choice that does not exist, a type that is not pasted as text.
 */
export function valuePasted(
  definition: Meta | null,
  field: string,
  text: string,
  locale: string,
  held?: unknown,
): unknown {
  const said = text.trim();
  const model = valueModelOf(definition, field, locale);
  const { type, choices } = model;
  if (choices.length > 0 && !type.endsWith("[]"))
    return choices.find(
      (one) =>
        folded(one.label) === folded(said) || folded(String(one.value)) === folded(said),
    )?.value;
  // Numbers are written in the region, words in the language: read as they are drawn.
  const region = regionNow() ?? locale;
  if (model.widget === "money" || Money.isMoney(held))
    return moneyPasted(said, model, held, region);
  switch (type) {
    case "boolean": {
      const words = frameworkCopy().value;
      const word = folded(said);
      if ([folded(words.yes), "true", "1", "x"].includes(word)) return true;
      if ([folded(words.no), "false", "0"].includes(word)) return false;
      return undefined;
    }
    case "integer":
    case "number":
      return numberPasted(said, model, region);
    case "date":
      return readDate(said, locale) ?? undefined;
    case "datetime":
      return instantSaid(said, locale);
    case "text":
      return said;
    default:
      return undefined;
  }
}

/** The dash of a price without cents — «Bs.- 20», «20.-» —, which is no minus. */
const DASH_OF_PRICE = /(?<=\p{L}\.|\d[.,])[-−–—]/u;

/** A number as its control writes it: a decimal travels as text. */
function numberPasted(
  said: string,
  { type, isExact }: ValueModel,
  region: string,
): number | string | undefined {
  // web-ui reads it since 3.2; before, as a negative amount: left for the person to type.
  if (DASH_OF_PRICE.test(said)) return undefined;
  const number = readNumber(said, region);
  if (number === null || (type === "integer" && !Number.isInteger(number))) return undefined;
  return isExact ? String(number) : number;
}

/** An amount in the currency its field is in; none when the text says another one: «US$ 20» over
 *  a price in bolivianos is not twenty bolivianos. */
function moneyPasted(
  said: string,
  model: ValueModel,
  held: unknown,
  region: string,
): unknown {
  const own = Money.isMoney(held) ? held.currency : model.currency;
  const amount = numberPasted(said, model, region);
  if (amount === undefined || saysAnotherCurrency(said, own ?? currencyNow(), region))
    return undefined;
  return own === undefined ? amount : { amount: String(amount), currency: own };
}

/** Whether a text names a currency that is not `currency`, by its code or by its symbol. */
function saysAnotherCurrency(
  text: string,
  currency: string | undefined,
  region: string,
): boolean {
  const unit = folded(text.replace(/[\d\s.,'’()%+−–—-]/gu, ""));
  if (unit === "" || !currency) return false;
  return !namesOfCurrency(currency, region).some((name) =>
    unit.includes(folded(name).replaceAll(".", "")),
  );
}

/** «24/12/2026 14:30», «24/12/2026, 2:30 p. m.»: the day as the language writes it, then the hour
 *  of the wall clock — the start of the day when it says none. */
const WITH_HOUR =
  /^(.+?),?[\sT]+(\d{1,2}):(\d{2})(?::\d{2}(?:[.,]\d+)?)?(?:\s*([ap])\.?\s*m\.?)?$/i;
/** What a system exports: an instant whole, with its zone. */
const WITH_ZONE = /^\d{4}-\d{2}-\d{2}T.+(?:Z|[+-]\d{2}:?\d{2})$/i;

function instantSaid(said: string, locale: string): string | undefined {
  if (WITH_ZONE.test(said)) {
    const at = new Date(said);
    return Number.isNaN(at.getTime()) ? undefined : at.toISOString();
  }
  const found = WITH_HOUR.exec(said);
  const date = readDate(found?.[1] ?? said, locale);
  if (date === null) return undefined;
  if (found === null) return instantOf(`${date}T00:00`, timeZoneNow()) ?? undefined;
  const [, , hour = "", minute = "", half] = found;
  const written = Number(hour);
  const isPossible = half === undefined ? written <= 23 : written >= 1 && written <= 12;
  if (!isPossible || Number(minute) > 59) return undefined;
  const at =
    half === undefined ? written : (written % 12) + (half.toLowerCase() === "p" ? 12 : 0);
  return (
    instantOf(`${date}T${String(at).padStart(2, "0")}:${minute}`, timeZoneNow()) ?? undefined
  );
}

/** How many different texts are asked at once, and how many of one paste at most: past it they
 *  are said as not read, not asked in a row that never ends. */
const AT_ONCE = 6;
const MOST_ASKED = 200;

/** The fields a record of `meta` is called by: its display, its key and the words it is searched
 *  by — a product's code —, those that are text and can be asked for exactly. */
function namesOf(meta: Meta | null, text: string): string[] {
  const searched: string[] = [];
  const collect = (one: Expression | undefined): void => {
    if (one === undefined) return;
    if ("field" in one) searched.push(one.field);
    else if ("all" in one) one.all.forEach(collect);
    else if ("any" in one) one.any.forEach(collect);
  };
  collect(searchOver(meta, text));
  const names = [meta?.display, meta?.get_id, meta?.identity, ...searched];
  return [...new Set(names)].filter((name): name is string => {
    const field = name === undefined ? undefined : meta?.fields[name];
    return field?.type === "text" && field.ops.includes("=");
  });
}

/**
 * The record of `entity` a text names, exactly: by its display, its key or another word it is
 * searched by (a product's code).
 *
 * 1. Asked for as it is written, whatever page it would fall on: «Cemento» among two hundred that
 *    say it.
 * 2. None: the entity's own search, as a picker's, for the one that says it in other letters or
 *    without its accent — known only when the search fits one page.
 * Final: the one record, its display before its other words; `null` for none, or for two.
 */
export async function recordNamed(
  operations: OperationTransport,
  entity: Entity,
  meta: Meta | null,
  text: string,
): Promise<Found | null> {
  const said = text.trim();
  const names = namesOf(meta, said);
  const read = (criteria: Criteria<AnyRecord>) =>
    readPage<AnyRecord>(operations, entity, criteria, { meta });
  const [first, ...others] = names.map((field) => ({
    field,
    operator: "=" as const,
    value: said,
  }));
  const { pagination } = matching(meta, said);
  if (first !== undefined) {
    const { rows } = await read({
      selection: others.length === 0 ? first : { any: [first, ...others] },
      pagination,
    });
    if (rows.length > 0) return theOne(rows);
  }
  const page = await read(matching(meta, said));
  return page.cursor !== null || page.rows.length < (page.count?.value ?? 0)
    ? null
    : theOne(page.rows);

  function theOne(rows: readonly AnyRecord[]): Found | null {
    const wanted = folded(said);
    const named = lookupOf(meta, rows, entity.summary).filter(
      (one) =>
        folded(one.label) === wanted ||
        folded(one.id) === wanted ||
        names.some((name) => folded(String(one.record?.[name] ?? "")) === wanted),
    );
    // The one whose NAME is that wins over one that only mentions it.
    const exact = named.filter((one) => folded(one.label) === wanted);
    const [only, other] = exact.length > 0 ? exact : named;
    return only === undefined || other !== undefined
      ? null
      : { id: only.id, record: only.record ?? {} };
  }
}

/** A cell of a pasted range: the field its column is — none, past the last one —, and its text. */
type PastedCell = readonly [field: string | undefined, text: string];

/** The cells of each row, under the titles the range came with or where web-ui saw them fall. */
function rowsOf(
  pasted: readonly PastedLine<AnyRecord>[],
  titles: ReturnType<typeof titlesOf>,
): (readonly PastedCell[])[] {
  if (titles === null)
    return pasted.map(({ cells, texts }) => {
      const own = Object.entries(cells);
      return [...own, ...texts.slice(own.length).map((text) => [undefined, text] as const)];
    });
  return pasted
    .slice(1)
    .map(({ texts }) =>
      texts.flatMap((text, at) =>
        titles[at] === undefined ? [] : [[titles[at], text] as const],
      ),
    );
}

/** What each different text of a relation names, asked once and a few at a time. */
async function foundOf(
  cells: Iterable<{ relation: RelationField; text: string }>,
  find: (relation: RelationField, text: string) => Promise<Found | null>,
): Promise<(relation: RelationField, text: string) => Found | null> {
  const keyOf = (relation: RelationField, text: string) =>
    `${relation.key}\u0000${folded(text)}`;
  const asked = new Map(
    [...cells].map((one) => [keyOf(one.relation, one.text), one] as const),
  );
  const found = new Map<string, Found | null>();
  const waiting = [...asked].slice(0, MOST_ASKED);
  for (let at = 0; at < waiting.length; at += AT_ONCE)
    await Promise.all(
      waiting.slice(at, at + AT_ONCE).map(async ([key, { relation, text }]) => {
        found.set(key, await find(relation, text));
      }),
    );
  return (relation, text) => found.get(keyOf(relation, text)) ?? null;
}

/** What a pasted range is read with. */
type PasteReading = {
  definition: Meta | null;
  /** The fields on screen, one per column: what a title may name — a part of a value the line
   *  embeds, by its path. */
  columns: readonly string[];
  locale: string;
  /** Whether a person may write `field` on that line: the model's word and the server's. */
  writable: (line: AnyRecord, field: string) => boolean;
  relationOf: (field: string) => RelationField | undefined;
  /** The record a text names in the entity of `relation`. */
  find: (relation: RelationField, text: string) => Promise<Found | null>;
  /** What the columns that are no field are called (`LinesLook extra`): nothing is written
   *  under one, and it is said. */
  headers?: Readonly<Record<string, string>>;
};

/** Reads a pasted range as what it writes on each line, and what it could not say. */
export async function readPastedLines(
  pasted: readonly PastedLine<AnyRecord>[],
  { definition, columns, locale, writable, relationOf, find, headers = {} }: PasteReading,
): Promise<PastedLines> {
  const labelOf = (field: string) => fieldLabelOf(definition, field, locale);
  const isKnown = (field: string) => fieldMetaOf(definition, field) !== undefined;
  const titles = titlesOf(pasted[0], columns, labelOf);
  const strange = (pasted[0]?.texts ?? []).filter(
    (text, at) => titles !== null && titles[at] === undefined && text !== "",
  );
  const rows = rowsOf(pasted, titles).map((cells) =>
    cells
      .map(([field, text]) => [field, text.trim()] as const)
      .filter(([, text]) => text !== ""),
  );
  const named = rows.flat().flatMap(([field, text]) => {
    const relation = field === undefined ? undefined : relationOf(field);
    return relation === undefined || relation.many ? [] : [{ relation, text }];
  });
  const foundBy = await foundOf(named, find);

  /** What a text writes on `line`, or `undefined` when it says nothing `field` can hold. */
  const changesOf = (line: AnyRecord, field: string, text: string): AnyRecord | undefined => {
    if (!isKnown(field) || !writable(line, field)) return undefined;
    const relation = relationOf(field);
    if (relation === undefined) {
      const held = valueAt(definition, line, field);
      const value = valuePasted(definition, field, text, locale, held);
      return value === undefined ? undefined : { [field]: value };
    }
    // Several records do not fit the text of one cell.
    const record = relation.many ? null : foundBy(relation, text);
    if (record === null) return undefined;
    // A key alone is only its key (`EntityID`): the record never goes INTO it.
    return relation.held
      ? { [relation.key]: record.id, [relation.relation]: record.record }
      : { [relation.key]: record.id };
  };

  const lines: ReadLine[] = [];
  const unread: Unread[] = [];
  rows.forEach((cells, index) => {
    // With the titles in the range, each row falls one line higher than web-ui counted: the first
    // line keeps what it had and the rest would be off by one, so they are shifted back.
    const place = pasted[index];
    const written: AnyRecord = {};
    for (const [field, text] of cells) {
      const changes =
        field === undefined || place === undefined || place.kind === "refused"
          ? undefined
          : changesOf(place.line, field, text);
      if (changes !== undefined) Object.assign(written, changes);
      else unread.push({ label: headOf(field), text });
    }
    if (place !== undefined && place.kind !== "refused" && Object.keys(written).length > 0)
      lines.push({ kind: place.kind, line: place.line, changes: written });
  });
  return { lines, unread, strange };

  /** What a column is called: its field's label, or what the screen heads it with. */
  function headOf(field: string | undefined): string {
    if (field === undefined) return "";
    return isKnown(field) ? labelOf(field) : (headers[field] ?? field);
  }
}
