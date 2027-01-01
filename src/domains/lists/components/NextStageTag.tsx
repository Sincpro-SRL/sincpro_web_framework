"use client";

import type { Records } from "@sincpro/client-framework";
import { useGlobalContext } from "@sincpro/client-framework/react";
import { fieldLabelOf, knownModelOf, stagesAhead } from "@sincpro/client-framework/records";
import type { AnyRecord } from "@sincpro/criteria";
import { stagesCopy } from "@sincpro/web-framework/domains/common/entrypoints/internal";
import { type StagesProps, wayOf } from "@sincpro/web-framework/domains/lists/domain/stages";
import { Tag } from "@sincpro/web-ui";

/** What a `<NextStageTag>` takes: the record, its entity, and how its stages are read. */
export type NextStageTagProps<T extends AnyRecord> = StagesProps & {
  /** Whose stages they are. */
  entity: Records<T>;
  /** The record, as the list read it. */
  record: T;
};

/**
 * What holds a record back from its next stage — «Falta: Packing list» —, or that nothing does:
 * «Listo para Embarcada». For a row, a card or a cell of a list of records on their way.
 *
 *     presented(shipments, { card: (one) => ({ tags: <NextStageTag entity={shipments} record={one} /> }) })
 *
 * Context: a board says how many wait in each stage and not why. The model publishes it
 * (`required_when`), so a person sees from the list which ones to chase and which to move, without
 * opening them one by one. Nothing is drawn when the next stage asks for nothing, on the last one
 * and off the path.
 */
export function NextStageTag<T extends AnyRecord>({
  entity,
  record,
  ...asked
}: NextStageTagProps<T>) {
  const { metas, locale } = useGlobalContext();
  const meta = knownModelOf(metas, entity);
  const way = wayOf("NextStageTag", entity, meta, asked);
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
