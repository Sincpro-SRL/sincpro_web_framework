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
  choicesOf,
  type Criteria,
  type Expression,
  matching,
  type Meta,
  searchOver,
} from "@sincpro/criteria";
import { frameworkCopy } from "@sincpro/web-framework/core/copy";
import { lookupOf } from "@sincpro/web-framework/core/lookup";
import { regionNow, viewOf } from "@sincpro/web-framework/core/present";
import { type RelationField } from "@sincpro/web-framework/core/relation";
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
 * order than the screen's, and a price read as a quantity is a wrong order nobody notices.
 */

/** A record found for the text of a cell, or `null`: none, or more than one. */
export type Found = { id: string; record: AnyRecord };

/** What a pasted row writes on its line. */
export type ReadLine = { kind: "change" | "add"; line: AnyRecord; changes: AnyRecord };

/** A cell that was not written: the field's label — none, past the last column — and what it
 *  said. */
export type Unread = { label: string; text: string };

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
  const type = viewOf(definition, field, locale).type;
  const choices = choicesOf(definition, field, locale);
  if (choices.length > 0 && !type.endsWith("[]"))
    return choices.find(
      (one) =>
        folded(one.label) === folded(said) || folded(String(one.value)) === folded(said),
    )?.value;
  switch (type) {
    case "boolean": {
      const words = frameworkCopy().value;
      const word = folded(said);
      if ([folded(words.yes), "true", "1", "x"].includes(word)) return true;
      if ([folded(words.no), "false", "0"].includes(word)) return false;
      return undefined;
    }
    case "integer":
    case "number": {
      // Numbers are written in the region, words in the language: read as they are drawn.
      const number = readNumber(said, regionNow() ?? locale);
      if (number === null || (type === "integer" && !Number.isInteger(number)))
        return undefined;
      if (Money.isMoney(held)) return { amount: String(number), currency: held.currency };
      // As its control writes it: a decimal travels as text.
      return definition?.fields[field]?.exact === true ? String(number) : number;
    }
    case "date":
      return readDate(said, locale) ?? undefined;
    case "datetime":
      return instantSaid(said, locale);
    case "text":
      return text.trim();
    default:
      return undefined;
  }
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

export async function readPastedLines(
  pasted: readonly PastedLine<AnyRecord>[],
  {
    definition,
    columns,
    locale,
    writable,
    relationOf,
    find,
    headers = {},
  }: {
    definition: Meta | null;
    /** The fields on screen, one per column: what a title may name. */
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
  },
): Promise<{ lines: ReadLine[]; unread: Unread[]; strange: string[] }> {
  const labelOf = (field: string) => viewOf(definition, field, locale).label;
  const known = (field: string) => definition?.fields[field] !== undefined;
  const titles = titlesOf(pasted[0], columns, labelOf);
  /** The titles of the range that name no column here. */
  const strange = (pasted[0]?.texts ?? []).filter(
    (text, at) => titles !== null && titles[at] === undefined && text !== "",
  );
  const rows = (titles === null ? pasted : pasted.slice(1)).map(
    ({ cells, texts }): readonly (readonly [string | undefined, string])[] => {
      if (titles !== null)
        return texts.flatMap((text, at) =>
          titles[at] === undefined ? [] : [[titles[at], text] as const],
        );
      const own = Object.entries(cells);
      return [...own, ...texts.slice(own.length).map((text) => [undefined, text] as const)];
    },
  );

  // Each different name is asked once, a few at a time.
  const asked = new Map<string, { relation: RelationField; text: string }>();
  const keyOf = (field: string, text: string) => `${field}\u0000${folded(text)}`;
  for (const cells of rows)
    for (const [field, text] of cells) {
      if (field === undefined || !known(field) || text.trim() === "") continue;
      const relation = relationOf(field);
      if (relation !== undefined && !relation.many)
        asked.set(keyOf(field, text), { relation, text: text.trim() });
    }
  const found = new Map<string, Found | null>();
  const waiting = [...asked].slice(0, MOST_ASKED);
  for (let at = 0; at < waiting.length; at += AT_ONCE)
    await Promise.all(
      waiting.slice(at, at + AT_ONCE).map(async ([key, { relation, text }]) => {
        found.set(key, await find(relation, text));
      }),
    );

  const lines: ReadLine[] = [];
  const unread: Unread[] = [];
  // With the titles in the range, each row falls one line higher than web-ui counted: the first
  // line keeps what it had and the rest would be off by one, so they are shifted back.
  const places = pasted.slice(0, rows.length);
  rows.forEach((cells, index) => {
    const place = places[index]!;
    const changes: AnyRecord = {};
    for (const [field, text] of cells) {
      if (text.trim() === "") continue;
      if (field === undefined) {
        unread.push({ label: "", text: text.trim() });
        continue;
      }
      const refuse = () =>
        unread.push({
          label: known(field) ? labelOf(field) : (headers[field] ?? field),
          text: text.trim(),
        });
      // Several records do not fit the text of one cell.
      const relation = relationOf(field);
      if (
        place.kind === "refused" ||
        !known(field) ||
        relation?.many === true ||
        !writable(place.line, field)
      ) {
        refuse();
        continue;
      }
      if (relation !== undefined) {
        const record = found.get(keyOf(field, text)) ?? null;
        if (record === null) refuse();
        else {
          changes[relation.key] = record.id;
          // A key alone is only its key (`EntityID`): the record never goes INTO it.
          if (relation.held) changes[relation.relation] = record.record;
        }
        continue;
      }
      const value = valuePasted(definition, field, text, locale, place.line[field]);
      if (value === undefined) refuse();
      else changes[field] = value;
    }
    if (place.kind !== "refused" && Object.keys(changes).length > 0)
      lines.push({ kind: place.kind, line: place.line, changes });
  });
  return { lines, unread, strange };
}
