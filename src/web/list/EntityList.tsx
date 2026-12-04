"use client";

import type { Entity, EntityOperations } from "@sincpro/client-framework";
import type { AnyRecord } from "@sincpro/criteria";
import { frameworkCopy } from "@sincpro/web-framework/core/copy";
import { textOf } from "@sincpro/web-framework/core/present";
import type { Listing } from "@sincpro/web-framework/react/useListing";
import { EntitySearchBar } from "@sincpro/web-framework/web/list/EntitySearchBar";
import { pivotOf } from "@sincpro/web-framework/web/list/pivot";
import {
  type EntityListProps,
  type EntityListState,
  useEntityList,
} from "@sincpro/web-framework/web/list/useEntityList";
import { kindsIn, type NoProps, part, resolveParts } from "@sincpro/web-framework/web/parts";
import { Button, Callout, List, SearchField } from "@sincpro/web-ui";
import { createContext, type ReactNode, useContext } from "react";

export type {
  EntityEmpty,
  EntityFace,
  EntityListProps,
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
  embedded ? null : (
    <List.Identity
      title={bar.title}
      {...(bar.description === undefined ? {} : { description: bar.description })}
    />
  ),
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
          {...(bar.groupable === undefined ? {} : { groupable: bar.groupable })}
          {...(bar.facets === undefined ? {} : { facets: bar.facets })}
          {...(bar.asked === "" ? {} : { seed: bar.asked })}
          {...(bar.recent === undefined ? {} : { recentKey: bar.recent })}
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
 *  bar when drawn by hand; and what is done to the chosen rows. */
const Actions = listPart<NoProps>("Actions", (_props, { bar }) => [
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
      {...(bar.startDock.length === 0 ? {} : { actions: bar.startDock })}
      {...(bar.chosenDock.length === 0 ? {} : { selection: bar.chosenDock })}
    />
  ),
]);

/** The way through the set: the pager, «more», the groups counted. Written only when it says
 *  something — web-ui draws an embedded list's bar for any slot written, an empty one too. */
const Pager = listPart<NoProps>("Pager", (_props, { bar }) =>
  bar.paging === null ? null : <List.Pagination>{bar.paging}</List.Pagination>,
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
      // On the table, as its row actions: on the root a spread drops it silently.
      {...(face.totalled ? { totals: true } : {})}
      {...(face.rowActions === undefined ? {} : { rowActions: face.rowActions })}
      {...(face.reorder === undefined ? {} : { onReorder: face.reorder })}
    />
  ),
  "table",
);

/** A name and its facts per row: what a narrow panel wants. */
const Rows = listPart<NoProps>(
  "Rows",
  (_props, { face }) => <List.Rows<AnyRecord> row={face.rowOf} />,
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
  (_props, { face }) => (
    <List.Board<AnyRecord>
      {...(face.cardOfRow === undefined ? {} : { card: face.cardOfRow })}
    />
  ),
  "board",
);

/** A grid of pictures — a till's products, a shop's items. */
const Tiles = listPart<NoProps>(
  "Tiles",
  (_props, { face }) => (
    <List.Tiles<AnyRecord>
      {...(face.tileOfRow === undefined ? {} : { card: face.tileOfRow })}
    />
  ),
  "tiles",
);

/** The faces the screen gave as data (`faces`), each one web-ui's `List.Present`. */
const Faces = listPart<NoProps>("Faces", (_props, { face }) =>
  face.faces.map((one) => (
    <List.Present<AnyRecord>
      key={one.id}
      id={one.id}
      label={one.label}
      icon={one.icon}
      {...(one.wide === undefined ? {} : { wide: one.wide })}
    >
      {one.render as (set: unknown) => ReactNode}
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
]);

/** The built-in faces in the order the switcher offers them. */
const FACES = [
  ["table", Table],
  ["rows", Rows],
  ["sheet", Sheet],
  ["pivot", Pivot],
  ["board", Board],
  ["tiles", Tiles],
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
  const { children, ...asked } = props;
  const written = children === undefined ? undefined : kindsIn(children);
  const state = useEntityList(
    asked,
    written === undefined || written.length === 0 ? undefined : written,
  ) as unknown as EntityListState;
  // A rows face is always there, asked for or not: web-ui draws a NARROW list — a window, a side
  // panel, a phone — as rows whatever was asked, and a list with no rows face draws nothing there.
  const tree = children ?? (
    <>
      <Bar />
      {FACES.flatMap(([view, Face]) =>
        view === "rows" || state.views.includes(view) ? [<Face key={view} />] : [],
      )}
      <Faces />
      <Notices />
    </>
  );
  const rows = written === undefined || written.includes("rows") ? null : <Rows key="rows" />;
  return (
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
    </ListContext.Provider>
  );
}

/**
 * A list by parts: the framework's default, or any part of it replaced. See the top of this file.
 */
export const EntityList = Object.assign(EntityListRoot, {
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
  Faces,
  Notices,
});
