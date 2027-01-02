"use client";

import type { RecordDefinition } from "@sincpro/client-framework";
import { recordKeyOf } from "@sincpro/client-framework/fields";
import type {
  Collection,
  ListSelection,
  TreeBranches,
} from "@sincpro/client-framework/react";
import {
  type ActionScope,
  useActionScope,
} from "@sincpro/web-framework/domains/actions/entrypoints/internal";

/** Where the `<Action>`s written in a list act from. */
export type ListScopes<T extends object> = {
  /** `CollectionList.Actions`, the bar: on nothing. */
  screen: ActionScope<undefined>;
  /** `CollectionList.RowActions`: on each row, busy and refused one by one. */
  rows: ActionScope<T>;
  /** `CollectionList.SelectionActions`: on what is chosen. */
  selection: ActionScope<ListSelection<T>>;
};

/** The scopes of a list's `<Action>`s: each reads the list again once it is done. */
export function useListScopes<T extends object>(
  collection: Collection<T>,
  record: RecordDefinition<T, unknown> | undefined,
  branches: TreeBranches<T>,
): ListScopes<T> {
  const { meta, definition, rows } = collection;
  const about = {
    meta,
    definition: record as RecordDefinition | undefined,
    afterRun: () => {
      collection.reload();
      branches.reload();
    },
  };
  return {
    screen: useActionScope<undefined>({
      ...about,
      name: "CollectionList.Actions",
      keyOf: () => "screen",
      subjects: [undefined],
      record: false,
    }),
    rows: useActionScope<T>({
      ...about,
      name: "CollectionList.RowActions",
      keyOf: (row) => recordKeyOf(meta ?? definition, row),
      subjects: branches.rows.length === 0 ? rows : [...rows, ...branches.rows],
      record: true,
    }),
    selection: useActionScope<ListSelection<T>>({
      ...about,
      name: "CollectionList.SelectionActions",
      keyOf: () => "chosen",
      subjects: [],
      record: false,
      chosenOf: collection as Collection,
    }),
  };
}
