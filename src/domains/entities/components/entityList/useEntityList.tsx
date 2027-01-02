"use client";

import type {
  CollectionDefinition,
  ListDefinition,
  RecordDefinition,
} from "@sincpro/client-framework";
import type { CollectionCommands } from "@sincpro/client-framework/collections";
import { ownCrumbs } from "@sincpro/client-framework/composition";
import {
  choosesMany,
  isList,
  PICK_PARAM,
  QUERY_PARAM,
} from "@sincpro/client-framework/entities";
import { recordKeyOf } from "@sincpro/client-framework/fields";
import type { Collection, CollectionOptions } from "@sincpro/client-framework/react";
import { canCreate, type RecordCommands } from "@sincpro/client-framework/records";
import { useCrumbs, usePhone, type WorkspaceApi } from "@sincpro/web-composer";
import type {
  CollectionListProps,
  PressedGroup,
} from "@sincpro/web-framework/domains/collections/entrypoints";
import {
  RowLink,
  rowRefOf,
} from "@sincpro/web-framework/domains/entities/components/entityList/RowLink";
import { useListTrail } from "@sincpro/web-framework/domains/entities/components/entityList/trail";
import {
  entityOf,
  type Listed,
  presentationOf,
} from "@sincpro/web-framework/domains/entities/domain/target";
import {
  openOptions,
  opensIn,
  targetsFor,
} from "@sincpro/web-framework/domains/entities/services/openIn";
import type { OpenTarget } from "@sincpro/web-ui";

/** What an entity's list asks when it opens its own collection: what `useCollection` is told. */
type Asked<T extends object> = Pick<
  CollectionOptions<T>,
  "criteria" | "order" | "pageSize" | "params" | "paging" | "maxRows" | "page" | "tree"
>;

/** What an entity's list is told of itself, and of where its records open. */
type Opened<T extends object, Commands, Many> = {
  /** What is listed: an entity, or a named list of one (`defineList`) with its cut, its columns,
   *  its filters and its title. */
  entity: Listed<T> & {
    readonly record?: RecordDefinition<T, Commands> | undefined;
    readonly collection?: CollectionDefinition<T, Many> | undefined;
  };
  /**
   * The workspace this list is a view of. With it, a row opens its record as a page, the
   * identity column is the composer's `RecordLink` (peek, side panel, window on hover), the
   * breadcrumb is the composer's, and a list opened to choose answers — nothing for the screen to
   * write.
   */
  api?: WorkspaceApi | undefined;
  /**
   * With `api`, and when somebody stores a new one, the bar offers «New», which opens the
   * record's form with no id (`entity.newRef()`). `false` hides it — a list of what only a
   * command produces, or a caller who may not create. A text is its words, the business's way:
   * `create="Nueva noticia"` — and says the application creates it, even through a command of
   * its own name and a record view of its own for the new one.
   */
  create?: boolean | string | undefined;
  /**
   * The bar remembers, in this browser, the last searches put on this list, and offers them
   * when it takes the focus empty («Recientes»). `true` keeps them under the list's key (a
   * named list's, else its entity's); a text, under that name — one per tenant, say. Off by
   * default: what was searched may name a customer, and whether a browser may keep it is the
   * application's call.
   */
  recent?: boolean | string | undefined;
  /** Whether it offers the person's saved views, where the application keeps them
   *  (`GlobalContext savedViews`). `true` by default; never inside a record or a chooser. */
  savedViews?: boolean | undefined;
  /** The actions modules publish on its records (`defineAction`), on each row. On by default; never in
   *  the trash, nor while the list is open to choose. */
  publishedActions?: boolean | undefined;
};

/** What of a `CollectionList` an entity's list says by itself. */
type SaidByItself =
  | "collection"
  | "record"
  | "nameCell"
  | "onCreate"
  | "createLabel"
  | "onChoose"
  | "onChooseMany"
  | "onSelect"
  | "searchText"
  | "recent"
  | "savedViews"
  | "trash";

/** What an `<EntityList>` takes: what it lists, and anything a `CollectionList` takes. */
export type EntityListProps<
  T extends object,
  Commands = RecordCommands,
  Many = CollectionCommands,
> = Opened<T, Commands, Many> &
  Omit<CollectionListProps<T, Commands, Many>, SaidByItself> &
  Asked<T> & {
    /** Its rows, when the screen holds them: `useCollection(dueEntity.collection, …)`. Without it the
     *  list opens its own, asked with what is said here (`criteria`, `order`, `pageSize`…). */
    collection?: Collection<T, Many> | undefined;
  };

/** What `useCrumbs` reads when the list is not in a workspace: no trail, and nothing to follow. */
const NO_TRAIL: ReturnType<WorkspaceApi["crumbs"]> = [];
const NOTHING_TO_FOLLOW: {
  crumbs: WorkspaceApi["crumbs"];
  context: Pick<WorkspaceApi["context"], "subscribe">;
  layout: Pick<WorkspaceApi["layout"], "phone" | "subscribe">;
} = {
  crumbs: () => NO_TRAIL,
  context: { subscribe: () => () => undefined },
  layout: { phone: () => false, subscribe: () => () => undefined },
};
const NO_WORKSPACE = NOTHING_TO_FOLLOW as WorkspaceApi;

/**
 * Why the list is open: to browse, or to answer whoever asked for one record or several.
 *
 * Opened by `api.pick` (`entity.chooserRef()`), a row ANSWERS whoever asked, it does not open.
 * Asked for SEVERAL (`CHOOSE_MANY`, a many2many's «Buscar más…»), a row press ticks it, and
 * «Agregar (N)» answers what was chosen — the keys, or every record the list matches.
 */
export function purposeOf(api: WorkspaceApi | undefined): {
  choosing: boolean;
  choosingMany: boolean;
} {
  const choosing = api?.self.params?.[PICK_PARAM] !== undefined;
  return { choosing, choosingMany: choosing && choosesMany(api?.choosing?.question) };
}

/**
 * What an entity tells the list of its collection, as the props a `CollectionList` takes: who
 * answers for one of its rows, how one looks, and where each opens in the workspace. It is all that
 * this level adds, and it is values: a screen that wants one of them its way writes that one, and
 * one that wants none writes `CollectionList`.
 *
 * | The entity says                                     | `CollectionList` is told        |
 * | --------------------------------------------------- | ------------------------------- |
 * | who reads, stores and commands one (`record`)       | `record`                        |
 * | how one looks (`presented`)                         | `look`                          |
 * | its named list: title, columns, filters, faces      | `title`, `columns`, `filters`…  |
 * | where a record opens (`ref`), and the trail it walks | `onOpen`, `onOpenIn`, `nameCell` |
 * | where its list opens, cut to some (`listRef`)       | `onOpenGroup`                   |
 * | where a new one opens (`newRef`)                    | `onCreate`                      |
 * | that it was opened to choose (`chooserRef`)         | `onChoose`, `onChooseMany`      |
 *
 * What the screen asks wins over the named list's, which wins over how its records look, which wins
 * over their structure.
 */
export function useEntityList<T extends object, Commands = RecordCommands>({
  entity: listed,
  collection,
  api,
  create = true,
  recent = false,
  savedViews = true,
  publishedActions: _published,
  look = presentationOf<T>(listed),
  crumbs,
  onOpen,
  onOpenIn,
  onOpenGroup,
  openTargets,
  ...list
}: Omit<EntityListProps<T, Commands>, keyof Asked<T> | "collection"> & {
  collection: Collection<T>;
}): CollectionListProps<T, Commands> {
  const named = isList<T>(listed) ? (listed as ListDefinition<T>) : undefined;
  const entity = entityOf<T>(listed);
  const { meta } = collection;
  const { embedded = false } = list;
  const idOf = (row: T) => recordKeyOf(meta ?? entity, row);

  // 1. Why it is open. What is part of something else — inside a record — or opened to choose is
  // not the person's own list: its views are not kept, and it starts nothing.
  const { choosing, choosingMany } = purposeOf(api);
  const isOwn = !embedded && !choosing;
  const key = named?.key ?? entity.kind;

  // 2. Where a record opens. On a page of the application's own, one may show the list and none its
  // records.
  const trailKey = useListTrail(collection, api, idOf);
  const opened = named?.opens ?? entity;
  const isShown = opensIn(api, entity.ref(""));
  const refOf = (row: T) => rowRefOf(opened, idOf(row), trailKey);
  const open =
    onOpen ?? (api === undefined || !isShown ? undefined : (row: T) => api.open(refOf(row)));
  const openIn =
    onOpenIn ??
    (api === undefined || !isShown
      ? undefined
      : (row: T, to: OpenTarget) =>
          to === "page" ? api.open(refOf(row)) : api.open(refOf(row), openOptions(to)));
  usePhone(api ?? NO_WORKSPACE); // where a row opens follows the mode (`targetsFor`)
  // What a figure of its pivot counted is a list of them, already cut to those. A reference carries
  // conditions: under what this one hangs from (`params`), or brought by name (`specification`), the
  // list opened there would be another set.
  const isSaidByConditions =
    Object.keys(collection.params).length === 0 &&
    collection.question.specification === undefined;
  const openGroup =
    onOpenGroup ??
    (choosing || !isSaidByConditions || !opensIn(api, entity.listRef({ all: [] }))
      ? undefined
      : ({ criteria: { selection, archived }, name }: PressedGroup<T>) =>
          api?.open(entity.listRef(selection ?? { all: [] }, name, archived)));

  // 3. «Nuevo» opens the record's form with no id, where one can be created — or where the
  // application said it creates one, naming the button.
  const isCreated =
    typeof create === "string" ||
    (create && entity.record !== undefined && canCreate(entity.record, meta));
  const creating =
    isCreated && api !== undefined && isOwn && opensIn(api, entity.newRef())
      ? () => api.open(entity.newRef())
      : undefined;

  // 4. The crumbs, by a hook and not `api.crumbs()`: one must follow a name given later
  // (`setTitle`). The workspace's say each view's whole name; in the trail a crumb says only what is
  // its own — «Pagos», not «Pagos · María Fernanda» under «María Fernanda».
  const following = useCrumbs(api ?? NO_WORKSPACE);
  const trail = embedded || api === undefined ? undefined : ownCrumbs(following);

  return {
    ...(list as Omit<CollectionListProps<T, Commands>, "collection">),
    collection,
    record: entity.record as RecordDefinition<T, Commands> | undefined,
    look,
    title: list.title ?? named?.title,
    description: list.description ?? named?.description,
    columns: list.columns ?? named?.columns,
    filters: list.filters ?? named?.filters,
    facets: list.facets ?? named?.facets,
    groupable: list.groupable ?? named?.groupable,
    trash: named?.trash === true,
    crumbs: crumbs ?? trail,
    onOpen: open,
    onOpenIn: openIn,
    onOpenGroup: openGroup,
    openTargets: openTargets ?? (api === undefined ? undefined : targetsFor(api)),
    nameCell:
      api === undefined
        ? undefined
        : (row, name) => (
            <RowLink
              api={api}
              entity={opened}
              id={idOf(row)}
              trailKey={trailKey}
              name={name}
            />
          ),
    onCreate: creating,
    createLabel: typeof create === "string" ? create : undefined,
    onChoose:
      choosing && !choosingMany && api !== undefined
        ? (onOpen ?? ((row) => api.answer(entity.ref(idOf(row)))))
        : undefined,
    onChooseMany:
      choosingMany && api !== undefined ? (selection) => api.answer(selection) : undefined,
    onSelect:
      api === undefined ? undefined : (keys) => api.select(keys.map((id) => entity.ref(id))),
    searchText: api?.self.params?.[QUERY_PARAM],
    recent: recent === true ? key : recent === false ? undefined : recent,
    savedViews: savedViews && isOwn ? key : undefined,
  };
}
