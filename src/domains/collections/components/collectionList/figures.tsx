"use client";

import { type Collection, useCollection, useStages } from "@sincpro/client-framework/react";
import { detailOf, fieldLabelOf } from "@sincpro/client-framework/records";
import { type AnyRecord, type Criteria, type Expression, merge } from "@sincpro/criteria";
import { useListState } from "@sincpro/web-framework/domains/collections/components/collectionList/state";
import {
  type StagesProps,
  wayOf,
} from "@sincpro/web-framework/domains/collections/domain/stages";
import { Metric as MetricFigure, Metrics as MetricsRow, type Tone } from "@sincpro/web-ui";
import type { LucideIcon } from "lucide-react";

/** What a figure says beside its count. */
export type ListMetricProps<T extends AnyRecord = AnyRecord> = {
  label: string;
  /** What it counts inside the list's search: a criteria expression. Without it, the whole set
   *  as searched. */
  where?: Expression<T> | undefined;
  icon?: LucideIcon | undefined;
  tone?: Tone | undefined;
  /** A second reading under the label, already written. */
  detail?: string | undefined;
  /** Pressing it narrows the list to what it counts (`collection.pin`), and again lets go.
   *  With a `where`, it does by default. */
  narrows?: boolean | undefined;
};

/**
 * One figure of the list, counted over the list's search by whoever has the rows — «Pendientes 3» —,
 * and pressed, the list narrowed to it. Written in `CollectionList.Metrics`.
 *
 * Context: the screens drew their figures OUTSIDE the list, each read apart (`por estado`), so a
 * search changed the rows and never the figures, and pressing one did nothing. Here the figure
 * counts the list's own question (`searched`: scope, search, filter — not another figure's pin)
 * AND its `where`, follows every search and every write, and pins its `where` under the search
 * when pressed: the list says what the figure said. Never a page folded here.
 */
export function Metric<T extends AnyRecord = AnyRecord>({
  label,
  where,
  icon,
  tone,
  detail,
  narrows = where !== undefined,
}: ListMetricProps<T>) {
  const collection = useListState("CollectionList.Metric").collection as Collection<T>;
  const {
    order: _order,
    pagination: _page,
    ...asked
  } = collection.searched ?? collection.question;
  const counted: Criteria<T> =
    where === undefined ? asked : merge<T>(asked, { selection: where });
  const reading = useCollection(collection.definition, {
    pageSize: 1,
    criteria: counted,
    params: collection.params,
  });
  const pinned = collection.pinned;
  const active =
    where !== undefined &&
    pinned !== undefined &&
    JSON.stringify(pinned) === JSON.stringify(where);
  const pin = collection.pin;
  return (
    <MetricFigure
      label={label}
      loading={reading.status === "loading" && reading.count === null}
      value={reading.count?.value}
      icon={icon}
      tone={tone}
      detail={detail}
      onClick={
        narrows && where !== undefined && pin !== undefined
          ? () => pin(active ? undefined : where)
          : undefined
      }
      active={narrows && where !== undefined && pin !== undefined ? active : undefined}
    />
  );
}

/**
 * The way the list's records go: a figure per stage, in order, with how many stand there —
 * «Pedido 2 › Factura 4 › Packing list 3 › Embarque 0» —, and pressed, the list narrowed to it.
 * Written alone, or in `CollectionList.Metrics` beside any other figure:
 *
 *     <CollectionList collection={shipments}>
 *       <CollectionList.Metrics>
 *         <CollectionList.Stages />
 *       </CollectionList.Metrics>
 *     </CollectionList>
 *
 * The stages are the structure's (`useStages`): its state's values, less the ones that are said to be
 * ways out (`RecordLook.exits`). Every count comes in one question, whatever the
 * number of stages; the colour of each is its state's (`tones`). `sums={["value"]}` adds up each
 * stage in that same question and says it under its count.
 */
export function Stages({
  sums,
  ...asked
}: StagesProps & {
  /** The fields each stage adds up under its count — how many and how much: `sums={["value"]}`. */
  sums?: readonly string[];
}) {
  const { collection, look } = useListState("CollectionList.Stages");
  const { definition, meta, pin } = collection;
  const way = wayOf("CollectionList.Stages", { ...definition, look }, meta, asked);
  const { stages, loading } = useStages(collection, way?.field ?? "", {
    ...way?.path,
    sums,
  });
  if (way === undefined) return null;
  const pinned = JSON.stringify(collection.pinned);
  return (
    <MetricsRow ordered label={fieldLabelOf(meta, way.field, collection.locale)}>
      {stages.map(({ id, value, label, count, measures }) => {
        const where = { field: way.field, operator: "=", value } as Expression;
        const active = pinned === JSON.stringify(where);
        return (
          <MetricFigure
            key={id}
            label={label}
            value={count}
            detail={detailOf(meta, measures, collection.locale)}
            loading={loading}
            tone={way.toneOf(id)}
            active={active}
            onClick={pin === undefined ? undefined : () => pin(active ? undefined : where)}
          />
        );
      })}
    </MetricsRow>
  );
}
