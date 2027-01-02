import type { Groups } from "@sincpro/client-framework/react";
import {
  detailOf,
  explain,
  fieldLabelOf,
  type Figure,
  figuresOf,
  groupKeyOf,
  measuresOf,
  partTextOf,
  relationFieldOf,
  textOf,
} from "@sincpro/client-framework/records";
import type { Bucket, FieldMeta, Level, Meta } from "@sincpro/criteria";
import { frameworkCopy } from "@sincpro/web-framework/domains/common/entrypoints";
import {
  dateLabel,
  type GroupableField,
  type GroupGrain,
  pathKey,
  type Pile,
} from "@sincpro/web-ui";

/**
 * Grouping, as web-ui draws it: which fields may split a set, and the server's groups as the
 * piles a `List` shows.
 *
 * Context: web-ui keeps «what was asked» (`Level`) apart from «what is drawn» (`Pile`)
 * precisely so that piles can come counted from whoever keeps the data. These are the two
 * translations from the model and from criteria's `Bucket`.
 */

/** The cuts a date offers, coarse to fine — web-ui orders the levels by them. */
const DATE_GRAINS: readonly GroupGrain[] = ["year", "quarter", "month", "week", "day"];

/** A level as web-ui draws it: its field, and its cut of time. */
export function drawnLevel({ field, grain }: Pick<Level, "field" | "grain">): {
  field: string;
  grain?: GroupGrain;
} {
  return grain == null ? { field } : { field, grain };
}

/** A field the server will split a set by: a scalar it marked, or a to-one (a to-many is
 *  refused by name). The identity splits into groups of one; the version means nothing. */
function splits(field: FieldMeta, name: string, identity: string): boolean {
  if (field.groupable !== true || name === identity || name === "version") return false;
  if (field.kind === "scalar") return true;
  return field.kind === "relation" && field.type === "many2one" && field.many !== true;
}

function grainsOf(field: FieldMeta): Pick<GroupableField, "grains"> | undefined {
  return field.type === "date" || field.type === "datetime"
    ? { grains: DATE_GRAINS }
    : undefined;
}

/** One field, or one step into a to-one (`customer.country`). Deeper paths are not offered:
 *  the server walks one, and a second step is another question. */
function offered(
  meta: Meta,
  name: string,
  locale: string | undefined,
): GroupableField | undefined {
  const dot = name.indexOf(".");
  if (dot < 0) {
    const field = meta.fields[name];
    if (field === undefined || !splits(field, name, meta.identity)) return undefined;
    const grains = grainsOf(field);
    return grains === undefined
      ? { field: name, label: fieldLabelOf(meta, name, locale) }
      : { field: name, label: fieldLabelOf(meta, name, locale), ...grains };
  }
  const head = name.slice(0, dot);
  const child = name.slice(dot + 1);
  if (child.includes(".")) return undefined;
  const relation = meta.fields[head];
  const definition = relation?.definition;
  if (relation === undefined || definition == null || !splits(relation, head, meta.identity))
    return undefined;
  const nested = definition.fields[child];
  if (nested === undefined || !splits(nested, child, definition.identity)) return undefined;
  const grains = grainsOf(nested);
  const label = `${fieldLabelOf(meta, head, locale)} › ${fieldLabelOf(definition, child, locale)}`;
  return grains === undefined ? { field: name, label } : { field: name, label, ...grains };
}

/**
 * The fields the model says may split a set (`groupable`), in its words: its own scalars, a
 * to-one, and one level of that record's groupable fields (`customer.country`, «Cliente ›
 * País»). The identity splits into groups of one, and the version means nothing to a person:
 * neither is offered. With `only`, the screen's own choice among them, in its order — a name
 * the model does not let split the set is still not offered.
 *
 * Context: sincpro_framework marks a field groupable by its TYPE, so a context's log offered
 * «group by» `correlation_id` and `causation_id`. Which of them mean something to a person is
 * the model's to say (ROADMAP); until it does, and wherever a screen knows better, the screen
 * names them (`CollectionList groupable`, `defineList({ groupable })`). Never a list of technical
 * names kept here. A to-many is never offered: the server refuses it by name.
 */
export function groupableOf(
  meta: Meta | null,
  locale?: string,
  only?: readonly string[],
): GroupableField[] {
  if (meta === null) return [];
  if (only !== undefined) {
    return only.flatMap((name) => {
      const one = offered(meta, name, locale);
      return one === undefined ? [] : [one];
    });
  }
  const out: GroupableField[] = [];
  for (const name of Object.keys(meta.fields)) {
    const one = offered(meta, name, locale);
    if (one === undefined) continue;
    out.push(one);
    const relation = meta.fields[name];
    const definition = relation?.definition;
    if (
      relation === undefined ||
      definition == null ||
      !splits(relation, name, meta.identity)
    )
      continue;
    for (const child of Object.keys(definition.fields)) {
      const path = offered(meta, `${name}.${child}`, locale);
      if (path !== undefined) out.push(path);
    }
  }
  return out;
}

/** Whether grouping by `path` names a record — a relation, or a step into one
 *  (`customer.country`) — rather than a value of the row's own. */
function namesARecord(meta: Meta | null | undefined, path: string): boolean {
  const [first = "", ...rest] = path.split(".");
  if (rest.length === 0) return relationFieldOf(meta, first) !== undefined;
  const definition = meta?.fields[first]?.definition;
  return definition != null && namesARecord(definition, rest.join("."));
}

/** What a group is called when it is not a period. A name the server sent (`display`) is
 *  already the caller's language. A group of a record counted without permission to read it
 *  (`display: null` on a relation) says so — never the raw id. A value of the row's own has no
 *  record behind it: the server sends `display: null` for it too, and it is named by its
 *  field's words (`textOf`). One of a part of a date — every Wednesday — is named by the part. */
export function groupNameOf(
  bucket: { value: unknown; field: string; display?: string | null },
  meta: Meta | null | undefined,
  locale: string | undefined,
  fallback: string,
  level?: Pick<Level, "part">,
): string {
  if (level?.part != null) return partTextOf(level.part, bucket.value, locale) ?? fallback;
  if (typeof bucket.display === "string" && bucket.display !== "") return bucket.display;
  if (bucket.display === null && namesARecord(meta, bucket.field))
    return frameworkCopy().list.noAccess;
  return textOf(meta, bucket.field, bucket.value, locale) || fallback;
}

/** A summed figure as a number — the wire may carry an exact decimal as text («1204.50»). */
function figureOf(value: unknown): number | undefined {
  const figure =
    typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return value === "" || !Number.isFinite(figure) ? undefined : figure;
}

/** The levels below the first, as `useGroups` reads them: each when its group opens, a page at
 *  a time. Without it, the levels below are the ones each bucket carries (`bucket.groups`). */
export type GroupTree<T> = Pick<
  Groups<T>,
  "groupsOf" | "groupsCountOf" | "bringsGroups" | "isDeepest" | "errorOf" | "figures"
> &
  Partial<Pick<Groups<T>, "fromOf">>;

/**
 * The server's groups as piles, with the words a person reads, and each pile's group so that
 * opening one reads its rows. Rows sit only on the deepest level, once read.
 *
 * With `tree` (a `useGroups`), the level below a pile is the one read when it opened, and the
 * pile says how many groups that level makes in all (`pilesCount`) and what its next page
 * brings (`morePiles`) — web-ui 2.19 draws «Ver N grupos más» from them. A group whose reading
 * failed says why beside its name.
 *
 * What the server summed for a group is its `totals` — web-ui (2.9) says each figure under its
 * column in a grouped table and a sheet, as Odoo's grouped list — and, in words beside the
 * group's name (`detail`), what no column on screen says: a board's card has no columns.
 */
export function pilesOf<T extends object>(
  buckets: readonly Bucket<T>[],
  levels: readonly Level<T>[],
  meta: Meta | null,
  locale: string | undefined,
  rowsOf: (bucket: Bucket<T>) => readonly T[] | undefined,
  /** What a group's next «more» brings (`Pile.more`); omitted, web-ui says nothing about it. */
  brings?: (bucket: Bucket<T>) => number | false | undefined,
  /** The figures a column on screen already says under itself: not said again in words. */
  underColumns: ReadonlySet<string> = new Set(),
  tree?: GroupTree<T>,
): { piles: Pile<T>[]; bucketAt: ReadonlyMap<string, Bucket<T>>; deepest: number } {
  const bucketAt = new Map<string, Bucket<T>>();
  const none = frameworkCopy().list.noValue;

  const labelFor = (bucket: Bucket<T>, depth: number, key: string): string => {
    const level = levels[depth];
    if (bucket.value === null || bucket.value === undefined || bucket.value === "")
      return none;
    if (level?.grain) {
      const within = levels
        .slice(0, depth)
        .flatMap((one) => (one.field === level.field && one.grain ? [one.grain] : []));
      return dateLabel(key, level.grain, within);
    }
    return groupNameOf(bucket, meta, locale, key, level);
  };
  // Groups nobody reads through a `useGroups` say their fields by name.
  const figuresIn = (names: readonly string[]): readonly Figure[] =>
    tree?.figures ?? figuresOf(measuresOf(names, meta), meta, locale);

  const summed = (bucket: Bucket<T>) => {
    const measures = Object.entries(bucket.measures ?? {});
    const totals = Object.fromEntries(
      measures.flatMap(([field, value]) => {
        const figure = figureOf(value);
        return figure === undefined ? [] : [[field, figure] as const];
      }),
    );
    const inWords = figuresIn(measures.map(([name]) => name)).filter(
      ({ name }) => !underColumns.has(name),
    );
    const failure = tree?.errorOf(bucket);
    const refused =
      failure === null || failure === undefined
        ? undefined
        : (({ heading, sentence }) => [heading, sentence].filter(Boolean).join(". "))(
            explain(failure),
          );
    const detail = refused ?? detailOf(inWords, bucket.measures);
    return {
      ...(Object.keys(totals).length === 0 ? {} : { totals }),
      detail,
    };
  };

  const more = (bucket: Bucket<T>, deepest: boolean): { more?: number | false } => {
    const next = deepest ? brings?.(bucket) : undefined;
    return next === undefined ? {} : { more: next };
  };

  const walk = (
    level: readonly Bucket<T>[],
    above: readonly string[],
    depth: number,
  ): Pile<T>[] =>
    level.map((bucket) => {
      const key = groupKeyOf(bucket);
      const path = [...above, key];
      bucketAt.set(pathKey(path), bucket);
      const deepest =
        tree === undefined ? (bucket.groups ?? []).length === 0 : tree.isDeepest(bucket);
      const below = (tree === undefined ? bucket.groups : tree.groupsOf(bucket)) ?? [];
      const counted = deepest ? undefined : tree?.groupsCountOf(bucket);
      const next = deepest || tree === undefined ? undefined : tree.bringsGroups(bucket);
      return {
        path,
        depth,
        field: bucket.field,
        key,
        label: labelFor(bucket, depth, key),
        count: bucket.count,
        ...summed(bucket),
        items: deepest ? [...(rowsOf(bucket) ?? [])] : [],
        // Where those rows start among the group's, when a page was turned (web-ui's pager).
        ...(deepest && (tree?.fromOf?.(bucket) ?? 0) > 0
          ? { from: tree?.fromOf?.(bucket) }
          : {}),
        piles: deepest ? [] : walk(below, path, depth + 1),
        ...more(bucket, deepest),
        ...(counted === null || counted === undefined ? {} : { pilesCount: counted }),
        ...(next === undefined ? {} : { morePiles: next }),
      };
    });

  return { piles: walk(buckets, [], 0), bucketAt, deepest: levels.length - 1 };
}

/**
 * The levels that split by a key of another record (`organo`: an `EntityID[Organo]`, or
 * `customer_id` beside its relation), by the aggregate each key names. Their groups are the
 * keys; a person reads the records' names (`namedPiles`).
 */
export function keyedLevels(
  meta: Meta | null | undefined,
  levels: readonly Pick<Level, "field">[],
): ReadonlyMap<string, string> {
  return new Map(
    levels.flatMap((level) => {
      const relation = relationFieldOf(meta, level.field);
      return relation !== undefined && !relation.many && relation.key === level.field
        ? [[level.field, relation.target] as const]
        : [];
    }),
  );
}

/** The keys a person reads as names in these piles, each with the aggregate it names. */
export function keysOfPiles<T>(
  piles: readonly Pile<T>[],
  keyed: ReadonlyMap<string, string>,
): { target: string; id: string }[] {
  return piles.flatMap((pile) => {
    const target = pile.field === undefined ? undefined : keyed.get(pile.field);
    const own = target === undefined || pile.key === "" ? [] : [{ target, id: pile.key }];
    return [...own, ...keysOfPiles(pile.piles ?? [], keyed)];
  });
}

/**
 * The piles with each key named by its record — «Consejo Técnico», not «CONSEJO_TECNICO» —, as a
 * column of the same key reads. The key until the name arrives, or when nobody names it.
 */
export function namedPiles<T>(
  piles: readonly Pile<T>[],
  keyed: ReadonlyMap<string, string>,
  nameOf: (target: string, id: string) => string | undefined,
): Pile<T>[] {
  if (keyed.size === 0) return [...piles];
  return piles.map((pile) => {
    const target = pile.field === undefined ? undefined : keyed.get(pile.field);
    const name = target === undefined ? undefined : nameOf(target, pile.key);
    return {
      ...pile,
      ...(name === undefined ? {} : { label: name }),
      ...(pile.piles === undefined ? {} : { piles: namedPiles(pile.piles, keyed, nameOf) }),
    };
  });
}
