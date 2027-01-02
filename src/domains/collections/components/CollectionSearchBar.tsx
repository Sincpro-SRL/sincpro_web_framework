"use client";

import {
  filterInInstants,
  filterInWallTime,
  groupableOf,
  type SavedFilter,
  type SavedLook,
} from "@sincpro/client-framework/collections";
import type { NamedFilter } from "@sincpro/client-framework/entities";
import type { FieldName } from "@sincpro/client-framework/fields";
import type { Collection, Groups } from "@sincpro/client-framework/react";
import {
  type AnyRecord,
  type Expression,
  type Level,
  matching,
  readFilter,
} from "@sincpro/criteria";
import { useSavedViews } from "@sincpro/web-framework/domains/collections/components/savedViews";
import { drawnLevel } from "@sincpro/web-framework/domains/collections/services/groups";
import { frameworkCopy } from "@sincpro/web-framework/domains/common/entrypoints";
import { facetsOf, modelOf } from "@sincpro/web-framework/domains/fields/entrypoints";
import {
  useLoadModel,
  useRecordsBrowser,
  useSearchRecords,
} from "@sincpro/web-framework/domains/relations/entrypoints";
import {
  CriteriaBuilder,
  describeFilter,
  Dialog,
  fillCopy,
  filterCriteria,
  filtersOf,
  GroupingLevels,
  hasNamed,
  levelLabeler,
  levelsOf,
  type MenuGroup,
  SearchBar,
  type SearchCriteria,
  selectionOf,
  toggleNamed,
  useGroupingControl,
  useSearchSettings,
  useUiCopy,
  withLevels,
} from "@sincpro/web-ui";
import { useEffect, useMemo, useRef, useState } from "react";

/** No grouping: one constant, so the control is not handed a new array on every render. */
const NO_LEVELS: readonly Level[] = [];

/** The same levels, in the same order: the bar asks to group only when they changed. */
const sameLevels = (one: readonly Level[], other: readonly Level[]) =>
  one.length === other.length &&
  one.every(
    (level, at) =>
      level.field === other[at]?.field &&
      (level.grain ?? null) === (other[at]?.grain ?? null),
  );

/** The named filters as the panel lists them: each `group` apart, in the order declared; the
 *  ones without a group together, where the first of them was. */
function panelOf<T>(
  filters: readonly NamedFilter<T>[],
  isSet: (id: string) => boolean,
): MenuGroup[] {
  const order: string[] = [];
  const by = new Map<string, NamedFilter<T>[]>();
  for (const one of filters) {
    const key = one.group ?? "";
    if (!by.has(key)) {
      by.set(key, []);
      order.push(key);
    }
    by.get(key)!.push(one);
  }
  return order.map((key) => ({
    options: (by.get(key) ?? []).map((one) => ({
      id: one.id,
      label: one.label,
      checked: isSet(one.id),
      quick: one.quick,
    })),
  }));
}

/** What a `<CollectionSearchBar>` takes: the collection it searches, and what it offers over it. */
export type CollectionSearchBarProps<T extends object> = {
  /** The collection it searches, filters and orders. */
  collection: Collection<T>;
  /** The cuts this set offers by name: «sólo pagadas», «vencidas». */
  filters?: readonly NamedFilter<T>[];
  /** The grouping of the same set (`useGroups(collection)`): offers «Group by». */
  groups?: Groups<T>;
  /** The fields «Group by» offers, in this order — among those the model lets split the set.
   *  Without it, every one it does. */
  groupable?: readonly FieldName<T>[];
  /** The fields a typed text is offered to be looked up in, in order. Without it, the ones the
   *  structure's search template names, else its display (`facetsOf`). */
  facets?: readonly FieldName<T>[];
  /** A text to start on, put as the literal search chip — what was typed in a picker whose
   *  «Buscar más…» opened this list. */
  seed?: string;
  /** Under which name this bar remembers, in this browser, the last searches put — offered
   *  when the empty bar takes the focus («Recientes», web-ui 2.14). Without it nothing is
   *  remembered: what was searched may name a customer, and only the application knows
   *  whether its browsers may keep that. */
  recentKey?: string;
  /** Offers the person's views of this list, where the application keeps them
   *  (`GlobalContext savedViews`): the list's name in the store, and the face and the columns
   *  it is looked at in, which a view keeps too. */
  saved?:
    | {
        list: string;
        look: SavedLook;
        onLook: (look: SavedLook) => void;
      }
    | undefined;
};

/**
 * web-ui's search bar and criteria builder, bound to a `Collection`.
 *
 * Context: this is the «search over a set» every collection screen needs — a list, the lines
 * of a record, a chooser — so it is a piece of its own, not something only `CollectionList` can do.
 * A screen that writes its own `List` drops it in `List.Search` and gets the same behaviour:
 *
 *   - a free text is the structure's LITERAL search — its whole template, every field at once
 *     (sincpro_framework's `LiteralSearch`, the same question a many2one and ⌘K ask): it is
 *     what Enter puts, unless the model reads the text as a question of its own;
 *   - «search by name»: facets are the fields the screen names (`facets`), else the ones the
 *     search template names — never every text field;
 *   - a typed question («total > 5000») is checked against each field's operators;
 *   - a relation unfolds into its RECORDS that match what was typed — «andres» → the customers
 *     —, chosen by key and read by name («Cliente: Andrés Pérez»), and an enum into its words
 *     («Estado: Pagada», sent as `paid`): the literal search of what it points at
 *     (`useSearchRecords`), unless the application put its own in a web-ui `SearchProvider`;
 *     inside a workspace, «Buscar más…» under them opens their list to choose
 *     (`useRecordsBrowser`) — the bar's, never the builder's: the builder is a modal dialog, and
 *     what opens outside one cannot be used;
 *   - the builder walks relations — «Cliente › País» — through the models along the path
 *     (`useLoadModel`), and picks the related records themselves;
 *   - a named filter is one click; the ones of one `group` add up in one chip («Pedidos o
 *     Trabajando»), as Odoo's; the builder writes what nobody foresaw (all/any/not), a date and
 *     time on the clock in use (the client's `filterClock`);
 *   - everything put becomes ONE `selection` the collection answers (`collection.filter`) — web-ui
 *     writes it in criteria's own shape, a filter through a relation included;
 *   - with `groups`, «Group by» offers the fields the model says may split the set, and the
 *     whoever has the rows counts the groups (`useGroups`); how the set is grouped is a facet of the bar too
 *     («⧉ Estado › Creado el · mes ×»), so a grouped list never looks ungrouped, and removing
 *     the chip ungroups it.
 *
 *     <List.Search><CollectionSearchBar collection={collection} filters={…} /></List.Search>
 */
export function CollectionSearchBar<T extends object>({
  collection: given,
  filters = [],
  groups: grouped,
  groupable: only,
  facets: named,
  seed,
  recentKey,
  saved,
}: CollectionSearchBarProps<T>) {
  // What the bar writes is named by the structure as it is read, never by the compiler.
  const collection = given as Collection<AnyRecord>;
  const groups = grouped as Groups<AnyRecord> | undefined;
  const copy = frameworkCopy().list;
  const { meta, locale } = collection;
  const [put, setPut] = useState<SearchCriteria[]>([]);
  const [building, setBuilding] = useState(false);
  const model = useMemo(() => (meta ? modelOf(meta, locale) : undefined), [meta, locale]);
  // Compared by content: a screen usually writes the list inline.
  const naming = named?.join("\u0000");
  const facets = useMemo(
    () => (meta ? facetsOf(meta, locale, named) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [meta, locale, naming],
  );
  // The bar's model: its text fields are only the facets — every other one is the builder's.
  const asked = useMemo(
    () =>
      meta
        ? modelOf(
            meta,
            locale,
            facets.map((one) => one.id),
          )
        : undefined,
    [meta, locale, facets],
  );
  const groupable = useMemo(() => groupableOf(meta, locale, only), [meta, locale, only]);
  const ui = useUiCopy();
  // The application's own search of records wins; the framework's is the default.
  const framework = useSearchRecords();
  const searchRecords = useSearchSettings().searchRecords ?? framework;
  const browseRecords = useRecordsBrowser();
  const loadModel = useLoadModel(meta);
  const seeded = useRef(false);
  useEffect(() => {
    if (seeded.current || seed === undefined || seed === "" || meta?.search == null) return;
    seeded.current = true;
    const literal = matching(meta, seed).selection;
    if (literal === undefined) return;
    const chip = filterCriteria(literal, fillCopy(ui.search.literalChip, { text: seed }));
    setPut([chip]);
    collection.filter(selectionOf([chip]) as Expression | undefined);
    // Once the definition is known; what the person changes afterwards is theirs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meta, seed]);
  // How a level reads in the bar's chain: the field's label, and its grain for a date.
  const levelName = useMemo(() => levelLabeler(groupableOf(meta, locale)), [meta, locale]);
  const levels = groups?.levels ?? NO_LEVELS;
  const drawn = useMemo(() => levels.map(drawnLevel), [levels]);
  // What the bar draws: how the set is grouped (always first), then what narrows it.
  const shown = useMemo(
    () => (groups === undefined ? put : withLevels(put, drawn, levelName)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [put, drawn, levelName, groups === undefined],
  );
  const control = useGroupingControl({
    levels: drawn,
    onLevelsChange: (next) => groups?.group(next),
  });

  const place = (next: SearchCriteria[]) => {
    setPut(next);
    collection.filter(selectionOf(next) as Expression | undefined);
  };
  // A change made in the bar: the grouping chain to the grouping, the rest to the filter.
  const changed = (next: SearchCriteria[]) => {
    const asked = levelsOf(next);
    if (groups !== undefined && !sameLevels(asked, levels)) groups.group(asked);
    place(filtersOf(next));
  };
  // How the list opened — a named list may open grouped and ordered: nobody touched that.
  const opened = useRef({ levels, order: collection.order });
  const views = useSavedViews({
    list: saved?.list,
    current: () => ({
      filters: put as readonly SavedFilter[],
      levels,
      order: collection.order,
      ...(saved?.look ?? { face: "table" }),
    }),
    apply: (view) => {
      place(view.filters as SearchCriteria[]);
      collection.orderBy(view.order);
      if (groups !== undefined && !sameLevels(view.levels, levels)) groups.group(view.levels);
      saved?.onLook({ face: view.face, columns: view.columns, layout: view.layout });
    },
    untouched: () =>
      put.length === 0 &&
      sameLevels(levels, opened.current.levels) &&
      JSON.stringify(collection.order) === JSON.stringify(opened.current.order),
  });
  if (model === undefined) return null;
  // What the bar holds, as one selection: what the builder opens on, its dates and times on the
  // clock in use.
  const held = selectionOf(put) as Expression | undefined;
  const current = held && filterInWallTime(held, meta);

  return (
    <>
      <SearchBar
        facets={facets}
        model={asked ?? model}
        criteria={shown}
        onCriteriaChange={changed}
        placeholder={copy.searchBar}
        searchRecords={searchRecords}
        browseRecords={browseRecords ?? undefined}
        filters={
          filters.length === 0 ? undefined : panelOf(filters, (id) => hasNamed(put, id))
        }
        onFilterSelect={
          filters.length === 0
            ? undefined
            : (id: string) => {
                const named = filters.find((one) => one.id === id);
                if (named !== undefined)
                  place(
                    toggleNamed(
                      put,
                      {
                        id: named.id,
                        label: named.label,
                        selection: readFilter(named.selection),
                        group: named.group,
                      },
                      { or: ui.search.or },
                    ),
                  );
              }
        }
        grouping={
          groups === undefined || groupable.length === 0 ? undefined : (
            <GroupingLevels fields={groupable} control={control} />
          )
        }
        favorites={views.favorites}
        onFavoriteSelect={views.select}
        onOpenBuilder={() => setBuilding(true)}
        recentKey={recentKey}
        literal={
          meta?.search == null
            ? undefined
            : (text: string) => matching(meta, text).selection ?? null
        }
      />
      {views.windows}
      {building ? (
        <Dialog open width="lg" title={copy.builder} onClose={() => setBuilding(false)}>
          <CriteriaBuilder
            model={model}
            searchRecords={searchRecords}
            loadModel={loadModel}
            // What is on: the filter, the order — by as many fields as were asked, the builder
            // writes `order: [...]` and it is asked whole — AND how the set is
            // grouped. It opened blank of its grouping: grouped by «Situación», the builder
            // said «Sin agrupar», and applying it ungrouped the list.
            initial={
              current === undefined && collection.order.length === 0 && levels.length === 0
                ? undefined
                : {
                    selection: current,
                    ...(levels.length === 0
                      ? {}
                      : {
                          grouping: {
                            group_by: levels.map((level) => ({
                              field: level.field,
                              ...(level.grain == null ? {} : { grain: level.grain }),
                            })),
                          },
                        }),
                    ...(collection.order.length === 0
                      ? {}
                      : {
                          order: collection.order.map((one) => ({
                            field: one.field,
                            ...(one.descending === true ? { descending: true } : {}),
                          })),
                        }),
                  }
            }
            // The chip reads as the builder says it — a chosen record by its name, never its key.
            onApply={(built, said) => {
              place(
                built?.selection === undefined
                  ? []
                  : [
                      filterCriteria(
                        filterInInstants(built.selection as Expression, meta),
                        said ?? describeFilter(built.selection, model),
                      ),
                    ],
              );
              collection.orderBy(
                (built?.order ?? []).map((one) => ({
                  field: one.field,
                  ...(one.descending === true ? { descending: true } : {}),
                })),
              );
              // The levels the builder ends with ARE the list's grouping — none ungroups it.
              if (groups !== undefined) {
                const asked: Level[] = (built?.grouping?.group_by ?? []).map((one) => ({
                  field: one.field,
                  ...(one.grain == null ? {} : { grain: one.grain as Level["grain"] }),
                }));
                if (!sameLevels(asked, levels)) groups.group(asked);
              }
              setBuilding(false);
            }}
            onCancel={() => setBuilding(false)}
          />
        </Dialog>
      ) : null}
    </>
  );
}
