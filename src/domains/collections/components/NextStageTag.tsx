"use client";

import type { SummaryFields } from "@sincpro/client-framework/contracts";
import { fieldLabelOf, knownModelOf } from "@sincpro/client-framework/fields";
import { useGlobalContext } from "@sincpro/client-framework/react";
import { stagesAhead } from "@sincpro/client-framework/records";
import type { Meta } from "@sincpro/criteria";
import {
  type StagesProps,
  wayOf,
} from "@sincpro/web-framework/domains/collections/domain/stages";
import { stagesCopy } from "@sincpro/web-framework/domains/common/entrypoints/internal";
import { lookOf } from "@sincpro/web-framework/domains/fields/entrypoints";
import { Tag } from "@sincpro/web-ui";

/** What a `<NextStageTag>` takes: the record, what it is one of, and how its stages are read. */
export type NextStageTagProps<T extends object> = StagesProps<T> & {
  /** What it is one of — a collection, a record, an entity —: its structure, and how it looks. */
  of: {
    readonly key: string;
    readonly meta?: Meta | undefined;
    readonly summary: SummaryFields;
  };
  /** The record, as the list read it. */
  record: T;
};

/**
 * What holds a record back from its next stage — «Falta: Packing list» —, or that nothing does:
 * «Listo para Embarcada». For a row, a card or a cell of a list of records on their way.
 *
 *     const look = { card: (one) => ({ tags: <NextStageTag of={shipments} record={one} /> }) };
 *
 * Context: a board says how many wait in each stage and not why. The model publishes it
 * (`required_when`), so a person sees from the list which ones to chase and which to move, without
 * opening them one by one. Nothing is drawn when the next stage asks for nothing, on the last one
 * and off the path.
 */
export function NextStageTag<T extends object>({
  of,
  record,
  ...asked
}: NextStageTagProps<T>) {
  const { metas, locale } = useGlobalContext();
  const meta = knownModelOf(metas, of);
  const way = wayOf("NextStageTag", { ...of, look: lookOf(of) }, meta, asked as StagesProps);
  const [next] =
    way === undefined ? [] : stagesAhead(meta, record, way.field, { ...way.path, locale });
  if (next === undefined || next.needs.length === 0) return null;
  const copy = stagesCopy();
  return next.missing.length === 0 ? (
    <Tag tone="good">{copy.ready(next.label)}</Tag>
  ) : (
    <Tag tone="warn">
      {copy.missing(next.missing.map((name) => fieldLabelOf(meta, name, locale)))}
    </Tag>
  );
}
