import {
  type Entity,
  instantOf,
  Money,
  type OperationTransport,
  readPage,
  timeZoneNow,
} from "@sincpro/client-framework";
import { type AnyRecord, choicesOf, matching, type Meta } from "@sincpro/criteria";
import { frameworkCopy } from "@sincpro/web-framework/core/copy";
import { lookupOf } from "@sincpro/web-framework/core/lookup";
import { viewOf } from "@sincpro/web-framework/core/present";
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
 * cannot be read is left out and said, never guessed. A blank cell leaves its field as it is.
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
      const number = readNumber(said, locale);
      if (number === null || (type === "integer" && !Number.isInteger(number)))
        return undefined;
      if (Money.isMoney(held)) return { amount: String(number), currency: held.currency };
      // As its control writes it: a decimal travels as text.
      return definition?.fields[field]?.exact === true ? String(number) : number;
    }
    case "date":
      return readDate(said, locale) ?? undefined;
    case "datetime": {
      // «24/12/2026 14:30»: the day as the language writes it, then the wall clock's hour.
      const [, day = said, hour = "00:00"] = /^(.+?)[ T]+(\d{1,2}:\d{2})/.exec(said) ?? [];
      const date = readDate(day, locale);
      return date === null
        ? undefined
        : instantOf(`${date}T${hour.padStart(5, "0")}`, timeZoneNow());
    }
    case "text":
      return text.trim();
    default:
      return undefined;
  }
}

/** How many different texts are asked at once, and how many of one paste at most: past it they
 *  are said as not read, not asked in a row that never ends. */
const AT_ONCE = 6;
const MOST_ASKED = 200;

/**
 * The record of `entity` a text names: its display, its key or any other word it is found by
 * (a product's code), exactly. The search is the entity's own (`matching`), as a picker's.
 */
export async function recordNamed(
  operations: OperationTransport,
  entity: Entity,
  meta: Meta | null,
  text: string,
): Promise<Found | null> {
  const page = await readPage<AnyRecord>(operations, entity, matching(meta, text), { meta });
  const wanted = folded(text);
  const named = lookupOf(meta, page.rows, entity.summary).filter(
    (one) =>
      folded(one.label) === wanted ||
      folded(one.id) === wanted ||
      Object.values(one.record ?? {}).some(
        (value) => typeof value === "string" && folded(value) === wanted,
      ),
  );
  // The one whose NAME is that wins over one that only mentions it.
  const exact = named.filter((one) => folded(one.label) === wanted);
  const [only, other] = exact.length > 0 ? exact : named;
  return only === undefined || other !== undefined
    ? null
    : { id: only.id, record: only.record ?? {} };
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
      if (relation !== undefined)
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
      if (!known(field)) continue;
      const refuse = () => unread.push({ label: labelOf(field), text: text.trim() });
      if (place.kind === "refused" || !writable(place.line, field)) {
        refuse();
        continue;
      }
      const relation = relationOf(field);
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
