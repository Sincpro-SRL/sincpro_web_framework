"use client";

import type { Entity, EntityOperations } from "@sincpro/client-framework";
import {
  type AnyRecord,
  type Criteria,
  type Expression,
  labelOf,
  merge,
} from "@sincpro/criteria";
import { frameworkCopy } from "@sincpro/web-framework/core/copy";
import { detailOf } from "@sincpro/web-framework/core/measure";
import { textOf } from "@sincpro/web-framework/core/present";
import { ReadingsBoundary } from "@sincpro/web-framework/react/readings";
import type { Listing } from "@sincpro/web-framework/react/useListing";
import { useListing } from "@sincpro/web-framework/react/useListing";
import type { ListSelection } from "@sincpro/web-framework/react/useSelection";
import { useStages } from "@sincpro/web-framework/react/useStages";
import { useTree } from "@sincpro/web-framework/react/useTree";
import { AutoReloadControl } from "@sincpro/web-framework/web/AutoReloadControl";
import { EntityMap } from "@sincpro/web-framework/web/list/entityList/EntityMap";
import type {
  EntityCalendar,
  EntityCompare,
  EntityGantt,
  EntityMap as EntityMapAsked,
  EntityPlan,
  EntityQueue,
  EntityReview,
  EntityTimeline,
} from "@sincpro/web-framework/web/list/entityList/props";
import { askedOf } from "@sincpro/web-framework/web/list/entityList/props";
import { EntitySearchBar } from "@sincpro/web-framework/web/list/EntitySearchBar";
import { pivotOf } from "@sincpro/web-framework/web/list/pivot";
import { type StagesProps, wayOf } from "@sincpro/web-framework/web/list/stages";
import {
  type EntityListProps,
  type EntityListState,
  useEntityList,
} from "@sincpro/web-framework/web/list/useEntityList";
import {
  kindsIn,
  type NoProps,
  part,
  partsIn,
  resolveParts,
  topOf,
} from "@sincpro/web-framework/web/parts";
import { useActionScope } from "@sincpro/web-framework/web/record/action";
import {
  Button,
  Callout,
  List,
  type ListSet,
  Metric as MetricFigure,
  Metrics as MetricsRow,
  type RowAction,
  SearchField,
  type Tone,
} from "@sincpro/web-ui";
import type { LucideIcon } from "lucide-react";
import {
  type ComponentType,
  createContext,
  Fragment,
  type ReactNode,
  useContext,
} from "react";

export type {
  EditableColumns,
  EntityCalendar,
  EntityCompare,
  EntityEmpty,
  EntityFace,
  EntityGantt,
  EntityListProps,
  EntityListSet,
  EntityMap,
  EntityPlan,
  EntityQueue,
  EntityReview,
  EntityTimeline,
  NamedFilter,
  View,
} from "@sincpro/web-framework/web/list/useEntityList";

/**
 * A whole collection from a `Listing`: the bar, the search, the set in the faces it offers, and
 * the way through it — written as a tree of the framework's parts.
 *
 *     <EntityList listing={invoices} api={api} />                  ← the whole default
 *
 *     <EntityList listing={invoices} api={api}>
 *       <EntityList.Bar />                                         ← crumbs, title, search, pager
 *       <EntityList.Table />
 *       <EntityList.Board />
 *       <InvoicesMap />                                            ← the application's own block
 *     </EntityList>
 *
 * The same rules as `RecordScreen` (docs/PATTERNS.md): with no children it draws the default;
 * with children only what is written — the faces offered are the faces written; a part written
 * empty draws its default content. A block of the application reads the list with
 * `useScreenListing`.
 *
 * Built for sets of any size: in `pages` mode (the default) the screen holds ONE page and walks
 * the server's cursor, so a million rows cost what fifty do; in `more` mode it stops growing at
 * its ceiling and asks to narrow the search. Nothing is filtered, ordered or counted on the
 * page: every gesture is a question to the server. Grouping obeys the same rule: the SERVER
 * counts the groups, and a group's rows are read when it is opened (`useGroups`).
 *
 * Where a record opens is the composer's question: with `api`, a row opens the page and the
 * identity column is the composer's `RecordLink` (peek, side panel, window); without it, the
 * screen passes `onOpen`. What the list knows before it draws is `useEntityList`'s.
 */

const ListContext = createContext<EntityListState | null>(null);

/** The kind of the parts a tree CONTRIBUTES: written alone, they add to the default tree. */
const CONTRIBUTION = "contribution";

/** No row offers anything. */
const NO_ACTIONS = (): readonly RowAction[] => [];

/**
 * The listing on the list around it, for a block the application writes inside an
 * `EntityList` — a map of the same set, a summary over its page. The entity is only its type.
 *
 *     function InvoicesMap() {
 *       const invoices = useScreenListing(facturas);
 *       return <Map points={invoices.rows.map(pointOf)} />;
 *     }
 */
export function useScreenListing<T extends AnyRecord>(_entity?: Entity<T>): Listing<T> {
  const state = useContext(ListContext);
  if (state === null) throw new Error("useScreenListing is called inside an EntityList.");
  return state.listing as unknown as Listing<T>;
}

/** A part of the list, resolved against its state. */
function listPart<P>(
  name: string,
  resolve: (props: P, state: EntityListState) => ReactNode,
  kind?: string,
) {
  return part<P, EntityListState>(`EntityList.${name}`, resolve, kind);
}

/* ----------------------------------------------------------------------------------------- *
 *  The bar
 * ----------------------------------------------------------------------------------------- */

/** Where the list stands in the workspace: the crumbs that lead back. */
const Crumbs = listPart<NoProps>("Crumbs", (_props, { bar }) =>
  bar.trail === undefined || bar.trail.length === 0 ? null : (
    <List.Crumbs crumbs={bar.trail} />
  ),
);

/** Its name and what it is for. Not inside a record: there the field's label says it. */
const Identity = listPart<NoProps>("Identity", (_props, { bar, embedded }) =>
  embedded ? null : <List.Identity title={bar.title} description={bar.description} />,
);

/** The search: the full bar with the criteria builder, or one box over the search template. */
const Search = listPart<NoProps>("Search", (_props, { bar, listing, meta }) => {
  if (bar.search === "bar")
    return (
      <List.Search>
        <EntitySearchBar
          listing={listing}
          filters={bar.filters}
          groups={bar.groups}
          groupable={bar.groupable}
          facets={bar.facets}
          seed={bar.asked === "" ? undefined : bar.asked}
          recentKey={bar.recent}
          saved={bar.saved}
        />
      </List.Search>
    );
  if (bar.search !== "box" || meta?.search == null) return null;
  const copy = frameworkCopy().list;
  // The box's text is a draft until Enter: typing asks the server nothing.
  return (
    <List.Search>
      <SearchField
        value={bar.draft}
        onChange={(next) => {
          bar.setDraft(next);
          // Emptied (or cleared with ×): the whole set again, at once.
          if (next === "" && listing.text !== "") listing.search("", { now: true });
        }}
        onSubmit={(text) => listing.search(text, { now: true })}
        placeholder={copy.search}
        aria-label={copy.search}
      />
    </List.Search>
  );
});

/** What the list starts — «Nuevo» and the screen's — floating in the dock as data, or in the
 *  bar when drawn by hand; and what is done to the chosen rows. The `<Action>`s written inside
 *  it start from the bar too, with nothing as their subject:
 *
 *      <EntityList.Actions>
 *        <Action id="importar" label="Importar…" icon={Upload}><Importar /></Action>
 *      </EntityList.Actions>
 */
const Actions = listPart<{ children?: ReactNode }>("Actions", (_props, { bar }) => [
  bar.drawn === null ? null : (
    <List.Actions key="actions">
      {bar.drawn}
      {bar.creating === undefined ? null : (
        <Button role="primary" size="sm" onClick={bar.creating}>
          {frameworkCopy().record.create}
        </Button>
      )}
    </List.Actions>
  ),
  bar.startDock.length === 0 && bar.chosenDock.length === 0 ? null : (
    <List.Dock
      key="dock"
      actions={bar.startDock.length === 0 ? undefined : bar.startDock}
      selection={bar.chosenDock.length === 0 ? undefined : bar.chosenDock}
    />
  ),
]);

/** The way through the set: the pager, «more», the groups counted. Written only when it says
 *  something — web-ui draws an embedded list's bar for any slot written, an empty one too. */
const Pager = listPart<NoProps>("Pager", (_props, { bar }) =>
  bar.paging === null && bar.autoReload === undefined ? null : (
    <List.Pagination>
      {bar.autoReload === undefined ? (
        bar.paging
      ) : (
        <span className="flex items-center gap-3">
          <AutoReloadControl
            options={bar.autoReload}
            state={bar.reloading}
            busy={bar.refreshing}
          />
          {bar.paging}
        </span>
      )}
    </List.Pagination>
  ),
);

/** The bar over the set. Empty, it draws crumbs, name, search, actions and the pager. */
const Bar = listPart<{ children?: ReactNode }>("Bar", ({ children }, state) => (
  <List.Bar>
    {resolveParts(
      children ?? [
        <Crumbs key="crumbs" />,
        <Identity key="identity" />,
        <Search key="search" />,
        <Actions key="actions" />,
        <Pager key="pager" />,
      ],
      state,
    )}
  </List.Bar>
));

/* ----------------------------------------------------------------------------------------- *
 *  The faces: the same set, read several ways
 * ----------------------------------------------------------------------------------------- */

/** Columns: the fields shown, their totals at the foot, the row's actions, a grip to reorder. */
const Table = listPart<NoProps>(
  "Table",
  (_props, { face }) => (
    <List.Table<AnyRecord>
      columns={face.columns}
      visibleColumnIds={face.columnsChosen}
      onVisibleColumnIdsChange={face.chooseColumns}
      arrangeable={face.arrangeable}
      columnLayout={face.columnsLayout}
      onColumnLayoutChange={face.arrangeable ? face.arrangeColumns : undefined}
      totals={face.totalled ? true : undefined}
      rowActions={face.rowActions}
      onReorder={face.reorder}
      tree={face.tree}
      detail={face.detail}
    />
  ),
  "table",
);

/** A name and its facts per row: what a narrow panel wants — and the same row actions as the
 *  table, at the row's end: a list written with rows alone loses none. */
const Rows = listPart<NoProps>(
  "Rows",
  (_props, { face }) => (
    <List.Rows<AnyRecord> row={face.rowOf} rowActions={face.rowActions} />
  ),
  "rows",
);

/** A spreadsheet of the page: every cell a value, the states in their tones. */
const Sheet = listPart<NoProps>(
  "Sheet",
  (_props, { face, meta, locale }) => (
    <List.Sheet<AnyRecord>
      // The set comes in pages (50 by default): the sheet grows with its page, as the table
      // does, instead of web-ui's fixed box — which suits a sheet of thousands, not a page.
      height="auto"
      columns={face.sheetColumns}
      cell={(row, column) => {
        const value = row[column.id];
        return value === null || value === undefined
          ? null
          : (textOf(meta, column.id, value, locale) ?? String(value));
      }}
      // The tones the application gave its choices (`presented(entity, { tones })`): the same
      // colour a state has in the table, the record and its tag.
      tone={(row, column) => {
        const tones = face.tones?.[column.id];
        const value = row[column.id];
        return tones === undefined || value === null || value === undefined
          ? undefined
          : (tones[String(value)] ?? "neutral");
      }}
    />
  ),
  "sheet",
);

/** The set crossed by two fields, counted by the server (`EntityList pivot`). */
const Pivot = listPart<NoProps>(
  "Pivot",
  (_props, { face, meta, locale }) => (
    <List.Pivot<AnyRecord>
      folded={
        face.folded ??
        pivotOf({
          crossed: [],
          byColumn: [],
          rows: { field: "" },
          columns: { field: "" },
          measures: [],
          meta,
          locale,
        })
      }
    />
  ),
  "pivot",
);

/** Cards: the entity's own (`presented card`), else web-ui's made of the row. */
const Board = listPart<NoProps>(
  "Board",
  (_props, { face }) => <List.Board<AnyRecord> card={face.cardOfRow} />,
  "board",
);

/** A grid of pictures — a till's products, a shop's items. */
const Tiles = listPart<NoProps>(
  "Tiles",
  (_props, { face }) => <List.Tiles<AnyRecord> card={face.tileOfRow} />,
  "tiles",
);

/**
 * Records waiting in lanes. The lane is a field (`category="state"`); inside it the order
 * is the list's, so the first numbered record is the first the server sent. A grouped list
 * uses the server's piles as lanes.
 */
const Queue = listPart<EntityQueue>(
  "Queue",
  (_props, { catalog }) => {
    const look = catalog.queue;
    if (look === undefined) return null;
    return <List.Queue<AnyRecord> {...look} />;
  },
  "queue",
);

/** Chosen records side by side. The selection stays the list's. */
const Compare = listPart<EntityCompare>(
  "Compare",
  (_props, { catalog }) =>
    catalog.compare === undefined ? null : (
      <List.Compare<AnyRecord, string> {...catalog.compare} />
    ),
  "compare",
);

/** Walk the page one record at a time. */
const Review = listPart<EntityReview>(
  "Review",
  (_props, { catalog }) =>
    catalog.review === undefined ? null : <List.Review<AnyRecord> {...catalog.review} />,
  "review",
);

/** When each record of the page happens. */
const Calendar = listPart<Partial<EntityCalendar>>(
  "Calendar",
  (_props, { catalog }) =>
    catalog.calendar === undefined ? null : (
      <List.Calendar<AnyRecord> {...catalog.calendar} />
    ),
  "calendar",
);

/** Each record of the page as a span. */
const Gantt = listPart<Partial<EntityGantt>>(
  "Gantt",
  (_props, { catalog }) =>
    catalog.gantt === undefined ? null : <List.Gantt<AnyRecord> {...catalog.gantt} />,
  "gantt",
);

/** Records of the page in rows across time. */
const Timeline = listPart<Partial<EntityTimeline>>(
  "Timeline",
  (_props, { catalog }) =>
    catalog.timeline === undefined ? null : (
      <List.Timeline<AnyRecord> {...catalog.timeline} />
    ),
  "timeline",
);

/**
 * Records on a map. Empty, it draws web-ui's `RecordMap` from `map={{ lat, lng }}`.
 * Children draw the application's own map from the same set — Leaflet stays optional.
 */
const MapFace = listPart<
  EntityMapAsked<AnyRecord> & { children?: (set: ListSet<AnyRecord>) => ReactNode }
>(
  "Map",
  (props, { catalog, listing }) => {
    const asked =
      catalog.map ?? (props.lat !== undefined || props.at !== undefined ? props : undefined);
    if (asked === undefined && props.children === undefined) return null;
    return (
      <List.Map wide>
        {props.children ??
          ((set: ListSet<AnyRecord>) =>
            asked === undefined ? null : (
              <EntityMap
                set={set}
                listing={listing as Listing<AnyRecord>}
                asked={asked}
                titleOf={catalog.titleOf}
                toneOf={catalog.toneOf}
              />
            ))}
      </List.Map>
    );
  },
  "map",
);

/** Records on a drawing of the place. */
const Plan = listPart<Partial<EntityPlan<AnyRecord>>>(
  "Plan",
  (_props, { catalog }) =>
    catalog.plan === undefined ? null : <List.Plan<AnyRecord> {...catalog.plan} />,
  "plan",
);

/** The faces the screen gave as data (`faces`), each one web-ui's `List.Present`. */
const Faces = listPart<NoProps>("Faces", (_props, { face }) =>
  face.faces.map((one) => (
    <List.Present<AnyRecord>
      key={one.id}
      id={one.id}
      label={one.label}
      icon={one.icon}
      wide={one.wide}
    >
      {(set: ListSet<AnyRecord>) =>
        one.render({ ...set, actionsOf: face.rowActions ?? NO_ACTIONS } as never)
      }
    </List.Present>
  )),
);

/** What happened to a gesture on the list: rows moved by someone else, a command refused. */
const Notices = listPart<NoProps>("Notices", (_props, { notices }) => [
  notices.movedElsewhere ? (
    <Callout key="moved" tone="warn" onDismiss={notices.dismissMoved}>
      {frameworkCopy().list.reorderElsewhere}
    </Callout>
  ) : null,
  notices.refused === null ? null : (
    <Callout key="refused" tone="bad" title={notices.refused.heading}>
      {notices.refused.sentence}
    </Callout>
  ),
  notices.branch === null ? null : (
    <Callout key="branch" tone="bad" title={notices.branch.heading}>
      {notices.branch.sentence}
    </Callout>
  ),
  notices.branchCapped ? (
    <Callout key="branch-capped" tone="warn">
      {frameworkCopy().list.branchCapped}
    </Callout>
  ) : null,
]);

/* ----------------------------------------------------------------------------------------- *
 *  What the tree contributes: added to the default, never in place of it
 * ----------------------------------------------------------------------------------------- */

/**
 * What each row offers, written as `<Action>`s — their subject is the row:
 *
 *     <EntityList.RowActions>
 *       <Action id="confirmar" label="Confirmar" icon={Check} command="confirmar"
 *         when={{ field: "state", operator: "=", value: "draft" }} />
 *       <AccionRecibo />
 *     </EntityList.RowActions>
 *
 * In the table's row actions (two in sight, the rest in «⋯»), and in `actionsOf` for a face of
 * the screen's. Busy and refused per row.
 */
const RowActions = listPart<{ children?: ReactNode }>("RowActions", () => null, CONTRIBUTION);

/** What is done to the chosen rows, written as `<Action>`s — their subject is the selection
 *  (`ListSelection`: the keys, or every row the search matches). Writing one makes the rows
 *  choosable. */
const SelectionActions = listPart<{ children?: ReactNode }>(
  "SelectionActions",
  () => null,
  CONTRIBUTION,
);

/**
 * The list's figures, under the bar and over the rows: `EntityList.Metric`s — or any component of
 * the application's, reading the list with `useScreenListing`.
 *
 *     <EntityList.Metrics>
 *       <EntityList.Metric label="Pendientes" icon={Hourglass} tone="info"
 *         where={{ field: "estado", operator: "=", value: "EN_REVISION" }} />
 *     </EntityList.Metrics>
 */
const Metrics = listPart<{ children?: ReactNode }>(
  "Metrics",
  ({ children }) => (
    <List.Metrics>
      <MetricsRow>{children}</MetricsRow>
    </List.Metrics>
  ),
  CONTRIBUTION,
);

/**
 * A cell of a column drawn by a COMPONENT — over the model's text, and over `cells` —, handed its
 * row. A component written once at module level: no memo, and hooks inside it.
 *
 *     function CeldaPersona({ row }: { row: Colegiado }) { … }
 *     <EntityList.Column name="nombre_completo" cell={CeldaPersona} />
 */
const ColumnPart = listPart<{ name: string; cell: ComponentType<{ row: never }> }>(
  "Column",
  () => null,
  CONTRIBUTION,
);
const Column = ColumnPart as unknown as (<T>(props: {
  name: string;
  cell: ComponentType<{ row: T }>;
}) => null) & { displayName: string };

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
  /** Pressing it narrows the list to what it counts (`listing.pin`), and again lets go.
   *  With a `where`, it does by default. */
  narrows?: boolean | undefined;
};

/**
 * One figure of the list, counted by the SERVER over the list's search — «Pendientes 3» —, and
 * pressed, the list narrowed to it. Written in `EntityList.Metrics`.
 *
 * Context: the screens drew their figures OUTSIDE the list, each read apart (`por estado`), so a
 * search changed the rows and never the figures, and pressing one did nothing. Here the figure
 * counts the list's own question (`searched`: scope, search, filter — not another figure's pin)
 * AND its `where`, follows every search and every write, and pins its `where` under the search
 * when pressed: the list says what the figure said. Never a page folded here.
 */
function Metric<T extends AnyRecord = AnyRecord>({
  label,
  where,
  icon,
  tone,
  detail,
  narrows = where !== undefined,
}: ListMetricProps<T>) {
  const state = useContext(ListContext);
  if (state === null) throw new Error("EntityList.Metric is written inside an EntityList.");
  const listing = state.listing as unknown as Listing<T>;
  const { order: _order, pagination: _page, ...asked } = listing.searched ?? listing.question;
  const counted: Criteria<T> =
    where === undefined ? asked : merge<T>(asked, { selection: where });
  const reading = useListing(listing.entity, {
    pageSize: 1,
    criteria: counted,
    params: listing.input,
  });
  const pinned = listing.pinned;
  const active =
    where !== undefined &&
    pinned !== undefined &&
    JSON.stringify(pinned) === JSON.stringify(where);
  const pin = listing.pin;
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
 * Written alone, or in `EntityList.Metrics` beside any other figure:
 *
 *     <EntityList listing={shipments} api={api}>
 *       <EntityList.Metrics>
 *         <EntityList.Stages />
 *       </EntityList.Metrics>
 *     </EntityList>
 *
 * The stages are the model's (`useStages`): its state's values, or the ones the entity declares as
 * its way (`presented(entity, { stages })`). Every count comes in one question, whatever the
 * number of stages; the colour of each is its state's (`tones`). `sums={["value"]}` adds up each
 * stage in that same question and says it under its count.
 */
function Stages({
  field,
  only,
  sums,
}: StagesProps & {
  /** The fields each stage adds up under its count — how many and how much: `sums={["value"]}`. */
  sums?: readonly string[];
}) {
  const state = useContext(ListContext);
  if (state === null) throw new Error("EntityList.Stages is written inside an EntityList.");
  const { listing } = state;
  const { meta, pin } = listing;
  const way = wayOf("EntityList.Stages", listing.entity, meta, { field, only });
  const { stages, loading } = useStages(listing, way?.field ?? "", {
    only: way?.only,
    sums,
  });
  if (way === undefined) return null;
  const pinned = JSON.stringify(listing.pinned);
  return (
    <MetricsRow ordered label={labelOf(meta, way.field, listing.locale)}>
      {stages.map(({ id, value, label, count, measures }) => {
        const where = { field: way.field, operator: "=", value } as Expression;
        const active = pinned === JSON.stringify(where);
        return (
          <MetricFigure
            key={id}
            label={label}
            value={count}
            detail={detailOf(meta, measures, listing.locale)}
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

/** What is drawn among the list's figures, written in `Metrics` or alone. */
const FIGURES: readonly unknown[] = [Metric, Stages];

/** The built-in faces in the order the switcher offers them. */
const FACES = [
  ["table", Table],
  ["rows", Rows],
  ["sheet", Sheet],
  ["pivot", Pivot],
  ["board", Board],
  ["tiles", Tiles],
  ["queue", Queue],
  ["compare", Compare],
  ["review", Review],
  ["calendar", Calendar],
  ["gantt", Gantt],
  ["timeline", Timeline],
  ["map", MapFace],
  ["plan", Plan],
] as const;

/* ----------------------------------------------------------------------------------------- *
 *  The root
 * ----------------------------------------------------------------------------------------- */

function EntityListRoot<T extends AnyRecord, O extends EntityOperations = EntityOperations>(
  props: EntityListProps<T, O> & {
    /** The list's tree. Without it, the default: the bar, the faces of `views`, the notices. */
    children?: ReactNode;
  },
) {
  const { children, ...root } = props;
  // A catalog face written as a part carries its field names: `EntityList.Queue category="state"`
  // is the same as `queue={{ category: "state" }}` on the root. The part wins when both are written.
  const writtenQueue = children === undefined ? undefined : partsIn(children, Queue)[0];
  const writtenCompare = children === undefined ? undefined : partsIn(children, Compare)[0];
  const writtenReview = children === undefined ? undefined : partsIn(children, Review)[0];
  const writtenCalendar = children === undefined ? undefined : partsIn(children, Calendar)[0];
  const writtenGantt = children === undefined ? undefined : partsIn(children, Gantt)[0];
  const writtenTimeline = children === undefined ? undefined : partsIn(children, Timeline)[0];
  const writtenMap = children === undefined ? undefined : partsIn(children, MapFace)[0];
  const writtenPlan = children === undefined ? undefined : partsIn(children, Plan)[0];
  const asked = {
    ...root,
    queue:
      writtenQueue === undefined ? root.queue : { ...askedOf(root.queue), ...writtenQueue },
    compare:
      writtenCompare === undefined
        ? root.compare
        : { ...askedOf(root.compare), ...writtenCompare },
    review:
      writtenReview === undefined
        ? root.review
        : { ...askedOf(root.review), ...writtenReview },
    calendar:
      writtenCalendar?.start === undefined
        ? root.calendar
        : { ...root.calendar, ...writtenCalendar, start: writtenCalendar.start },
    gantt:
      writtenGantt?.start === undefined || writtenGantt.end === undefined
        ? root.gantt
        : {
            ...root.gantt,
            ...writtenGantt,
            start: writtenGantt.start,
            end: writtenGantt.end,
          },
    timeline:
      writtenTimeline?.start === undefined || writtenTimeline.row === undefined
        ? root.timeline
        : {
            ...root.timeline,
            ...writtenTimeline,
            start: writtenTimeline.start,
            row: writtenTimeline.row,
          },
    map:
      writtenMap === undefined
        ? root.map
        : {
            ...root.map,
            bounds: writtenMap.bounds ?? root.map?.bounds,
            options: writtenMap.options ?? root.map?.options,
            lat: writtenMap.lat ?? root.map?.lat,
            lng: writtenMap.lng ?? root.map?.lng,
            at: writtenMap.at ?? root.map?.at,
            routes: writtenMap.routes ?? root.map?.routes,
            onMove: writtenMap.onMove ?? root.map?.onMove,
          },
    plan:
      writtenPlan?.image !== undefined && writtenPlan.label !== undefined
        ? {
            image: writtenPlan.image,
            options: writtenPlan.options ?? root.plan?.options,
            label: writtenPlan.label,
            x: writtenPlan.x ?? root.plan?.x,
            y: writtenPlan.y ?? root.plan?.y,
            w: writtenPlan.w ?? root.plan?.w,
            h: writtenPlan.h ?? root.plan?.h,
            boxOf: writtenPlan.boxOf ?? root.plan?.boxOf,
            onPlace: writtenPlan.onPlace ?? root.plan?.onPlace,
          }
        : root.plan,
  };
  const { listing } = asked;
  const identity = listing.meta?.identity ?? "id";
  const branches = useTree(listing);
  const reload = () => {
    listing.reload();
    branches.reload();
  };
  // What the tree contributes — actions, figures, cells — is collected before it is resolved.
  // Written alone it ADDS to the default tree: an `EntityList.RowActions` does not take the bar.
  const top = children === undefined ? [] : topOf(children);
  const contributing =
    top.length > 0 &&
    top.every(
      (one) =>
        (one.type as { kind?: string }).kind === CONTRIBUTION ||
        FIGURES.includes(one.type) ||
        (one.type === Actions &&
          (one.props as { children?: ReactNode }).children !== undefined),
    );
  const rowScope = useActionScope<T>({
    name: "EntityList.RowActions",
    keyOf: (row) => String(row[identity]),
    subjects: branches.rows.length === 0 ? listing.rows : [...listing.rows, ...branches.rows],
    meta: listing.meta,
    entity: listing.entity,
    record: true,
    afterRun: reload,
  });
  const selectionScope = useActionScope<ListSelection<T>>({
    name: "EntityList.SelectionActions",
    keyOf: () => "chosen",
    subjects: [],
    meta: listing.meta,
    entity: listing.entity,
    record: false,
    afterRun: reload,
  });
  const screenScope = useActionScope<undefined>({
    name: "EntityList.Actions",
    keyOf: () => "screen",
    subjects: [undefined],
    meta: listing.meta,
    entity: listing.entity,
    record: false,
    afterRun: reload,
  });
  // Each scope's actions as written, kept apart by where they were written.
  const contributed = (part: typeof RowActions): ReactNode => {
    const found = children === undefined ? [] : partsIn(children, part);
    return found.length === 0
      ? null
      : found.map((one, i) => <Fragment key={i}>{one.children}</Fragment>);
  };
  const columns = children === undefined ? [] : partsIn(children, ColumnPart);
  const written =
    children === undefined || contributing
      ? undefined
      : kindsIn(children).filter((kind) => kind !== CONTRIBUTION);
  const state = useEntityList(
    asked,
    written === undefined || written.length === 0 ? undefined : written,
    {
      branches,
      rows: rowScope,
      selection: selectionScope,
      screen: { any: screenScope.any, offered: () => screenScope.offered(undefined) },
      cells:
        columns.length === 0
          ? undefined
          : Object.fromEntries(
              columns.map(({ name, cell: Cell }) => [
                name,
                (row: T) => <Cell row={row as never} />,
              ]),
            ),
    },
  ) as unknown as EntityListState;
  // A rows face is always there, asked for or not: web-ui draws a NARROW list — a window, a side
  // panel, a phone — as rows whatever was asked, and a list with no rows face draws nothing there.
  const fallback = (
    <>
      <Bar />
      {FACES.flatMap(([view, Face]) =>
        view === "rows" || state.views.includes(view) ? [<Face key={view} />] : [],
      )}
      <Faces />
      <Notices />
    </>
  );
  const tree =
    children === undefined ? (
      fallback
    ) : contributing ? (
      <>
        {fallback}
        {/* A figure written alone goes where the figures do, with the others when there are. */}
        {top.some((one) => FIGURES.includes(one.type)) ? (
          <Metrics>
            {top.map((one) =>
              one.type === Metrics
                ? (one.props as { children?: ReactNode }).children
                : FIGURES.includes(one.type)
                  ? one
                  : null,
            )}
          </Metrics>
        ) : (
          top.filter((one) => one.type === Metrics)
        )}
      </>
    ) : (
      children
    );
  const rows =
    children === undefined ||
    contributing ||
    written === undefined ||
    written.includes("rows") ? null : (
      <Rows key="rows" />
    );
  return (
    <ReadingsBoundary readings={state.readings}>
      <ListContext.Provider value={state}>
        <List<AnyRecord> {...state.root}>
          {resolveParts(
            <>
              {tree}
              {rows}
            </>,
            state,
          )}
        </List>
        {/* What the tree wrote as actions — drawn by the list with its own, from here. */}
        {screenScope.host(contributed(Actions as unknown as typeof RowActions))}
        {rowScope.host(contributed(RowActions))}
        {selectionScope.host(contributed(SelectionActions))}
        {screenScope.window}
        {rowScope.window}
        {selectionScope.window}
        {state.bar.dialogs}
        {state.bar.window}
      </ListContext.Provider>
    </ReadingsBoundary>
  );
}

/**
 * A list by parts: the framework's default, or any part of it replaced. See the top of this file.
 */
export const EntityList = Object.assign(EntityListRoot, {
  RowActions,
  SelectionActions,
  Metrics,
  Metric,
  Stages,
  Column,
  Bar,
  Crumbs,
  Identity,
  Search,
  Actions,
  Pager,
  Table,
  Rows,
  Sheet,
  Pivot,
  Board,
  Tiles,
  Queue,
  Compare,
  Review,
  Calendar,
  Gantt,
  Timeline,
  Map: MapFace,
  Plan,
  Faces,
  Notices,
});
