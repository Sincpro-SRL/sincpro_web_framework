"use client";

import type { EntityOperations } from "@sincpro/client-framework";
import type { AnyRecord } from "@sincpro/criteria";
import { recordKeyOf } from "@sincpro/web-framework/core/identity";
import type { Listing } from "@sincpro/web-framework/react/useListing";
import type { ListSelection } from "@sincpro/web-framework/react/useSelection";
import type { TreeBranches } from "@sincpro/web-framework/react/useTree";
import {
  type ActionScope,
  useActionScope,
} from "@sincpro/web-framework/web/entity/action/scope";

/** Where the `<Action>`s written in a list act from. */
export type ListScopes<T extends AnyRecord> = {
  /** `EntityList.Actions`, the bar: on nothing. */
  screen: ActionScope<undefined>;
  /** `EntityList.RowActions`: on each row, busy and refused one by one. */
  rows: ActionScope<T>;
  /** `EntityList.SelectionActions`: on what is chosen. */
  selection: ActionScope<ListSelection<T>>;
};

/** The scopes of a list's `<Action>`s: each reads the list again once it is done. */
export function useListScopes<T extends AnyRecord, Operations extends EntityOperations>(
  listing: Listing<T, Operations>,
  branches: TreeBranches<T>,
): ListScopes<T> {
  const { meta, entity, rows } = listing;
  const about = {
    meta,
    entity,
    afterRun: () => {
      listing.reload();
      branches.reload();
    },
  };
  return {
    screen: useActionScope<undefined>({
      ...about,
      name: "EntityList.Actions",
      keyOf: () => "screen",
      subjects: [undefined],
      record: false,
    }),
    rows: useActionScope<T>({
      ...about,
      name: "EntityList.RowActions",
      keyOf: (row) => recordKeyOf(meta, row),
      subjects: branches.rows.length === 0 ? rows : [...rows, ...branches.rows],
      record: true,
    }),
    selection: useActionScope<ListSelection<T>>({
      ...about,
      name: "EntityList.SelectionActions",
      keyOf: () => "chosen",
      subjects: [],
      record: false,
    }),
  };
}
