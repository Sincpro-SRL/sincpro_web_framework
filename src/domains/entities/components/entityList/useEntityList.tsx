"use client";

import type {
  CollectionDefinition,
  ListDefinition,
  RecordDefinition,
  Selection,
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
import type { RecordLook } from "@sincpro/web-framework/domains/fields/entrypoints";
import type { OpenTarget } from "@sincpro/web-ui";
import { useMemo } from "react";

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
   * record's form with no id (`entity.newRef()`) — or does what `onCreate` says. `false` hides it:
   * a list of what only a command produces, or a caller who may not create. A text is its words,
   * the business's way: `create="Nueva noticia"` — and says the application creates it, even
   * through a command of its own name and a record view of its own for the new one.
   */
  create?: boolean | string | undefined;
  /**
   * The bar remembers, in this browser, the last searches put on this list, and offers them
   * when it takes the focus empty («Recientes»). `true` keeps them under the key of what is listed
   * (`payments:due`, a named list's own); a text, under that name — one per tenant, say. Off by
   * default: what was searched may name a customer, and whether a browser may keep it is the
   * application's call.
   */
  recent?: boolean | string | undefined;
  /** Whether it offers the person's saved views, where the application keeps them
   *  (`GlobalContext savedViews`): under the key of what is listed, by default and only where the list
   *  is the person's own — never inside a record nor while choosing —, or under the name given. */
  savedViews?: boolean | string | undefined;
  /** The actions modules publish on its records (`defineAction`), on each row. On by default; never in
   *  the trash, nor while the list is open to choose. */
  publishedActions?: boolean | undefined;
};

/** What an `<EntityList>` takes: what it lists, and everything a `CollectionList` takes. */
export type EntityListProps<
  T extends object,
  Commands = RecordCommands,
  Many = CollectionCommands,
> = Opened<T, Commands, Many> &
  Omit<CollectionListProps<T, Commands, Many>, "collection" | "recent" | "savedViews"> &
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

/** How its records look, with the faces a named list offers: those its tree writes win over them. */
function useLook<T extends object>(
  listed: Listed<T>,
  asked: RecordLook<T> | undefined,
): RecordLook<T> {
  const views = asked?.views ?? (isList<T>(listed) ? listed.views : undefined);
  return useMemo(() => {
    const look = asked ?? presentationOf<T>(listed);
    return views === undefined ? look : { ...look, views };
  }, [listed, asked, views]);
}

/**
 * What an entity tells the list of its collection, as the props a `CollectionList` takes: who
 * answers for one of its rows, how one looks, and where each opens in the workspace. It is all that
 * this level adds, and it is values: a screen that wants one of them its way writes that one, and
 * one that wants none writes `CollectionList`.
 *
 * | The entity says                                      | `CollectionList` is told         |
 * | ---------------------------------------------------- | -------------------------------- |
 * | who reads, stores and commands one (`record`)        | `record`                         |
 * | how one looks (`presented`)                          | `look`                           |
 * | its named list: title, columns, filters, faces       | `title`, `columns`, `look.views`… |
 * | where a record opens (`ref`), and the trail it walks | `onOpen`, `onOpenIn`, `nameCell` |
 * | where its list opens, cut to some (`listRef`)        | `onOpenGroup`                    |
 * | where a new one opens (`newRef`)                     | `onCreate`                       |
 * | that it was opened to choose (`chooserRef`)          | `onChoose`, `onChooseMany`       |
 * | the name its views are kept under (`key`)            | `savedViews`, `recent`           |
 *
 * What the screen asks wins over the named list's, which wins over how its records look, which wins
 * over their structure. What is chosen is told to both: to the workspace and to the screen.
 */
export function useEntityList<T extends object, Commands = RecordCommands>({
  entity: listed,
  api,
  create = true,
  recent = false,
  savedViews = true,
  publishedActions: _published,
  ...asked
}: Omit<EntityListProps<T, Commands>, keyof Asked<T> | "collection"> & {
  collection: Collection<T>;
}): CollectionListProps<T, Commands> {
  const named = isList<T>(listed) ? (listed as ListDefinition<T>) : undefined;
  const entity = entityOf<T>(listed);
  const { collection, embedded = false } = asked;
  const { meta } = collection;
  const idOf = (row: T) => recordKeyOf(meta ?? entity, row);
  const look = useLook<T>(listed, asked.look);

  // 1. Why it is open. Opened by `api.pick` (`entity.chooserRef()`), a press ANSWERS whoever asked, it
  // does not open; asked for SEVERAL (`CHOOSE_MANY`, a many2many's «Buscar más…»), it ticks the row, and
  // «Agregar (N)» answers what was chosen: the keys, or every record the list matches.
  const isAsked = api?.self.params?.[PICK_PARAM] !== undefined;
  const isAskedMany = isAsked && choosesMany(api?.choosing?.question);
  const onChoose =
    asked.onChoose ??
    (isAsked && !isAskedMany ? (row: T) => api?.answer(entity.ref(idOf(row))) : undefined);
  const onChooseMany =
    asked.onChooseMany ??
    (isAskedMany ? (chosen: Selection<T>) => api?.answer(chosen) : undefined);
  const isChoosing = onChoose !== undefined || onChooseMany !== undefined;
  // What is part of something else — inside a record — or opened to choose is not the person's own
  // list: its views are not kept, and it starts nothing.
  const isOwn = !embedded && !isChoosing;

  // 2. Where a record opens. On a page of the application's own, one may show the list and none its
  // records.
  const trailKey = useListTrail(collection, api, idOf);
  const opened = named?.opens ?? entity;
  const isShown = opensIn(api, entity.ref(""));
  const refOf = (row: T) => rowRefOf(opened, idOf(row), trailKey);
  const open = api === undefined || !isShown ? undefined : (row: T) => api.open(refOf(row));
  const openIn =
    api === undefined || !isShown
      ? undefined
      : (row: T, to: OpenTarget) =>
          to === "page" ? api.open(refOf(row)) : api.open(refOf(row), openOptions(to));
  usePhone(api ?? NO_WORKSPACE); // where a row opens follows the mode (`targetsFor`)
  // What a figure of its pivot counted is a list of them, already cut to those. A reference carries
  // conditions: under what this one hangs from (`params`), or brought by name (`specification`), the
  // list opened there would be another set.
  const isSaidByConditions =
    Object.keys(collection.params).length === 0 &&
    collection.question.specification === undefined;
  const openGroup =
    isChoosing || !isSaidByConditions || !opensIn(api, entity.listRef({ all: [] }))
      ? undefined
      : ({ criteria: { selection, archived }, name }: PressedGroup<T>) =>
          api?.open(entity.listRef(selection ?? { all: [] }, name, archived));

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
    ...asked,
    record: asked.record ?? (entity.record as RecordDefinition<T, Commands> | undefined),
    look,
    title: asked.title ?? named?.title,
    description: asked.description ?? named?.description,
    columns: asked.columns ?? named?.columns,
    filters: asked.filters ?? named?.filters,
    facets: asked.facets ?? named?.facets,
    groupable: asked.groupable ?? named?.groupable,
    trash: asked.trash ?? named?.trash === true,
    crumbs: asked.crumbs ?? trail,
    onOpen: asked.onOpen ?? open,
    onOpenIn: asked.onOpenIn ?? openIn,
    onOpenGroup: asked.onOpenGroup ?? openGroup,
    openTargets: asked.openTargets ?? (api === undefined ? undefined : targetsFor(api)),
    nameCell:
      asked.nameCell ??
      (api === undefined
        ? undefined
        : (row, name) => (
            <RowLink
              api={api}
              entity={opened}
              id={idOf(row)}
              trailKey={trailKey}
              name={name}
            />
          )),
    onCreate: create === false ? undefined : (asked.onCreate ?? creating),
    createLabel: asked.createLabel ?? (typeof create === "string" ? create : undefined),
    onChoose,
    onChooseMany,
    onSelect: (keys) => {
      api?.select(keys.map((id) => entity.ref(id)));
      asked.onSelect?.(keys);
    },
    searchText: asked.searchText ?? api?.self.params?.[QUERY_PARAM],
    recent: typeof recent === "string" ? recent : recent ? listed.key : undefined,
    savedViews:
      typeof savedViews === "string"
        ? savedViews
        : savedViews && isOwn
          ? listed.key
          : undefined,
  };
}
