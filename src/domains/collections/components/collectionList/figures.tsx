"use client";

import { detailOf, type Measures } from "@sincpro/client-framework/collections";
import { fieldLabelOf } from "@sincpro/client-framework/fields";
import { type Collection, useCollection, useStages } from "@sincpro/client-framework/react";
import {
  type AnyRecord,
  type Criteria,
  type Expression,
  type Filter,
  merge,
  readFilter,
} from "@sincpro/criteria";
import { useListState } from "@sincpro/web-framework/domains/collections/components/collectionList/state";
import {
  type StagesProps,
  wayOf,
} from "@sincpro/web-framework/domains/collections/domain/stages";
import { Metric as MetricFigure, Metrics as MetricsRow, type Tone } from "@sincpro/web-ui";
import type { LucideIcon } from "lucide-react";

/** What a figure says beside its count. */
export type ListMetricProps<T extends object = AnyRecord> = {
  label: string;
  /** What it counts inside the list's search: `["state", "=", "open"]`. Without it, the whole set
   *  as searched. */
  where?: Filter<T> | undefined;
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
export function Metric<T extends object = AnyRecord>({
  label,
  where: counts,
  icon,
  tone,
  detail,
  narrows = counts !== undefined,
}: ListMetricProps<T>) {
  const where = counts && readFilter<T>(counts);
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

/** What a `<CollectionList.Stages>` takes: which way, and what each stage of it works out. */
export type ListStagesProps<T extends object = AnyRecord> = StagesProps<T> & {
  /** What each stage works out under its count — how many and how much: `measures={["value"]}`, or
   *  figures of one's own by their name. */
  measures?: Measures<T>;
};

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
 * number of stages; the colour of each is its state's (`tones`). `measures={["value"]}` works each
 * stage out in that same question and says it under its count.
 */
export function Stages<T extends object = AnyRecord>(given: ListStagesProps<T>) {
  const { measures, ...asked } = given as ListStagesProps;
  const { collection, look } = useListState("CollectionList.Stages");
  const { definition, meta, pin } = collection;
  const way = wayOf("CollectionList.Stages", { ...definition, look }, meta, asked);
  const { stages, figures, status } = useStages(collection, way?.field ?? "", {
    ...way?.path,
    measures,
  });
  if (way === undefined) return null;
  const pinned = JSON.stringify(collection.pinned);
  return (
    <MetricsRow ordered label={fieldLabelOf(meta, way.field, collection.locale)}>
      {stages.map(({ id, value, label, count, measures: worked }) => {
        const where = { field: way.field, operator: "=", value } as Expression;
        const active = pinned === JSON.stringify(where);
        return (
          <MetricFigure
            key={id}
            label={label}
            value={count}
            detail={detailOf(figures, worked)}
            loading={status === "loading"}
            tone={way.toneOf(id)}
            active={active}
            onClick={pin === undefined ? undefined : () => pin(active ? undefined : where)}
          />
        );
      })}
    </MetricsRow>
  );
}
