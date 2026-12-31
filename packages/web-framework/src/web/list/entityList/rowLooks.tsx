import type { EntityOperations } from "@sincpro/client-framework";
import type { AnyRecord } from "@sincpro/criteria";
import { valueAt } from "@sincpro/web-framework/core/fieldPlace";
import { keyFieldOf, nameFieldOf, recordKeyOf } from "@sincpro/web-framework/core/identity";
import { recordNameOf, textOf } from "@sincpro/web-framework/core/present";
import { summaryFieldsOf } from "@sincpro/web-framework/core/summary";
import type { Listing } from "@sincpro/web-framework/react/useListing";
import {
  over,
  presentationOf,
  type TileLook,
} from "@sincpro/web-framework/web/entity/presentation";
import { type CardWays, type DataColumn, RecordCard, type RowOf, Tag } from "@sincpro/web-ui";
import type { ReactNode } from "react";

/** How many facts a row says beside its name. */
const FACTS = 3;

/**
 * How a record reads where there are no columns: a row, a card on the board, a tile at the till.
 *
 * Context: one set of fields, many faces. Every one of them reads the record from the list's own
 * columns (`useListColumns`) — its name, the first fields beside it, its state as a tag —, never
 * from a second list of fields, and the entity's own look goes over that (`presented`).
 */
export function rowLooksOf<T extends AnyRecord, Operations extends EntityOperations>({
  listing,
  columns,
  naming,
  openInOf,
}: {
  listing: Listing<T, Operations>;
  columns: readonly DataColumn<T>[];
  /** The column that names a row in the table. */
  naming: string;
  openInOf: (row: T) => ReactNode;
}): {
  rowOf: (row: T) => RowOf;
  /** Present when the entity draws its own card; without one, web-ui's is made of the row. */
  cardOf: ((row: T, ways: CardWays) => ReactNode) | undefined;
  tileOf: ((row: T, ways: CardWays) => ReactNode) | undefined;
} {
  const { entity, meta, locale } = listing;
  const look = presentationOf(entity);
  const textAt = (row: T, name: string) =>
    textOf(meta, name, valueAt(meta, row, name), locale);

  // A state the application gave colours to is the row's tag — and not again among its facts.
  const state = summaryFieldsOf(meta, {}, entity.summary).state;
  const tones = state === undefined ? undefined : look.tones?.[state];
  const tagOf = (row: T): ReactNode => {
    if (state === undefined || tones === undefined) return undefined;
    const word = textAt(row, state);
    return word === null ? undefined : (
      <Tag tone={tones[String(valueAt(meta, row, state))] ?? "neutral"}>{word}</Tag>
    );
  };

  const key = keyFieldOf(meta);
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
          saysKey ? recordKeyOf(meta, row) : null,
          ...facts.map(({ id }) => textAt(row, id)),
        ]
          .filter(Boolean)
          .join(" · "),
        actions: openInOf(row),
        tags: tagOf(row),
      },
      look.row?.(row),
    );

  // The same card under the entity's own look, and pressing it is still the list's: web-ui hands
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
