import type { Collection } from "@sincpro/client-framework/react";
import {
  keyFieldOf,
  nameFieldOf,
  recordKeyOf,
  recordNameOf,
  summaryFieldsOf,
  textOf,
  valueAt,
} from "@sincpro/client-framework/records";
import type { AnyRecord } from "@sincpro/criteria";
import type { RecordLook, TileLook } from "@sincpro/web-framework/domains/fields/entrypoints";
import { over } from "@sincpro/web-framework/domains/fields/entrypoints/internal";
import {
  type CardWays,
  type DataColumn,
  RecordCard,
  type RowOf,
  Tag,
  type Tone,
} from "@sincpro/web-ui";
import type { ReactNode } from "react";

/** How many facts a row says beside its name. */
const FACTS = 3;

/**
 * How a record reads where there are no columns: a row, a card on the board, a tile at the till.
 *
 * Context: one set of fields, many faces. Every one of them reads the record from the list's own
 * columns (`useListColumns`) — its name, the first fields beside it, its state as a tag —, never
 * from a second list of fields, and how its data look goes over that (`RecordLook`).
 */
export function rowLooksOf<T extends AnyRecord>({
  collection,
  look,
  columns,
  naming,
  openInOf,
}: {
  collection: Collection<T>;
  look: RecordLook<T>;
  columns: readonly DataColumn<T>[];
  /** The column that names a row in the table. */
  naming: string;
  openInOf: (row: T) => ReactNode;
}): {
  rowOf: (row: T) => RowOf;
  /** Present when they have a card of their own; without one, web-ui's is made of the row. */
  cardOf: ((row: T, ways: CardWays) => ReactNode) | undefined;
  tileOf: ((row: T, ways: CardWays) => ReactNode) | undefined;
} {
  const { definition, meta, locale } = collection;
  const textAt = (row: T, name: string) =>
    textOf(meta, name, valueAt(meta, row, name), locale);

  // A state the application gave colours to is the row's tag — and not again among its facts.
  const state = summaryFieldsOf(meta, {}, definition.summary).state;
  const tones: Readonly<Record<string, Tone>> | undefined =
    state === undefined ? undefined : look.tones?.[state as keyof T & string];
  const tagOf = (row: T): ReactNode => {
    if (state === undefined || tones === undefined) return undefined;
    const word = textAt(row, state);
    return word === null ? undefined : (
      <Tag tone={tones[String(valueAt(meta, row, state))] ?? "neutral"}>{word}</Tag>
    );
  };

  const key = keyFieldOf(meta ?? definition);
  const display = nameFieldOf(meta);
  const facts = columns
    .filter(
      ({ id, defaultHidden }) =>
        id !== display &&
        id !== key &&
        !defaultHidden &&
        (tones === undefined || id !== state),
    )
    .slice(0, FACTS);
  // The key only where the list reads it: one that leaves it out (a relation inside a record)
  // does not print a UUID on every row.
  const saysKey = display !== key && naming === key;
  const rowOf = (row: T): RowOf =>
    over(
      {
        name: recordNameOf(meta, row, locale),
        meta: [
          saysKey ? recordKeyOf(meta ?? definition, row) : null,
          ...facts.map(({ id }) => textAt(row, id)),
        ]
          .filter(Boolean)
          .join(" · "),
        actions: openInOf(row),
        tags: tagOf(row),
      },
      look.row?.(row),
    );

  // The same card under their own look, and pressing it is still the list's: web-ui hands
  // an own card the list's press rule (`ways.press`: open, or choose). A tile is the same card in
  // its `tile` shape.
  const cardOf = (own: ((row: T) => TileLook) | undefined, layout?: "tile") =>
    own === undefined
      ? undefined
      : (row: T, ways: CardWays) => {
          const { name, tags, meta: said } = rowOf(row);
          return (
            <RecordCard
              {...over({ title: name, tags, meta: said }, own(row))}
              layout={layout}
              onOpen={ways.press}
            />
          );
        };
  return { rowOf, cardOf: cardOf(look.card), tileOf: cardOf(look.tile, "tile") };
}
