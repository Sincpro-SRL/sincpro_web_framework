"use client";

import {
  allMatching,
  isChosen,
  NOTHING_CHOSEN,
  type Selection,
  sizeOf,
  toggled,
} from "@sincpro/client-framework";
import type { AnyRecord, Expression } from "@sincpro/criteria";
import type { Listing } from "@sincpro/web-framework/react/useListing";
import { useCallback, useMemo, useState } from "react";

/** A group of a grouped list, as the selection keeps it once chosen whole: where it is in the
 *  tree, the question that IS the group (its bucket's, on the server) and how many it holds. */
export type ChosenGroup = {
  path: readonly string[];
  where: Expression | undefined;
  count: number;
};

/**
 * What is chosen in a list, and how a screen changes it — one state, reachable from outside the
 * list: a bulk action reads it, a screen sets it, a chooser answers it.
 */
export type ListSelection<T extends AnyRecord = AnyRecord> = {
  /** The value (@sincpro/client-framework's `Selection`): these keys, or every record the
   *  list's question matches but some. */
  selection: Selection<T>;
  /** How many are chosen; `null` when «all that match» has no exact count. */
  size: number | null;
  /** `path` — the group a row is drawn in, when the list is grouped — answers for a row of a
   *  group chosen whole: its key alone cannot say it. */
  isChosen: (key: string, path?: readonly string[]) => boolean;
  toggle: (key: string, path?: readonly string[]) => void;
  /** Every record the list's question matches, as the server counted them. */
  chooseAllMatching: () => void;
  /** A group whole — or, chosen already, let go. Its subgroups follow it. */
  toggleGroup: (group: ChosenGroup) => void;
  /** `true` chosen whole, `"some"` part of it (a row or a subgroup let go, or some of what is
   *  inside chosen), `false` none. */
  groupState: (path: readonly string[]) => boolean | "some";
  clear: () => void;
  set: (selection: Selection<T>) => void;
};

/** A group chosen whole, and what was let go inside it: subgroups and rows. */
type Whole = ChosenGroup & { without: ChosenGroup[]; except: string[] };

type Held<T> = {
  question: string;
  selection: Selection<T>;
  /** While a group is chosen whole the value is built from these, and `extra` — rows ticked
   *  outside any of them. */
  wholes: Whole[];
  extra: string[];
};

const within = (path: readonly string[], above: readonly string[]) =>
  above.length <= path.length && above.every((part, at) => path[at] === part);
const same = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && within(a, b);

/**
 * The groups chosen whole as ONE value a backend reads: every record of any of them — less the
 * subgroups let go — and the rows ticked outside them, but the rows let go.
 *
 *     December (24) chosen, «Pasivo» under it let go, one row let go, one row of November ticked
 *       ->  { by: "matching", matching: { any: [ { all: [December, { negate: Pasivo }] },
 *                                               { field: "id", operator: "in", value: [n1] } ] },
 *             total: 24 - 3 + 1, except: [d7] }
 */
function valueOf<T>(wholes: readonly Whole[], extra: readonly string[], identity: string) {
  const parts: Expression[] = wholes.map((whole) => {
    const own = whole.where ?? { all: [] };
    return whole.without.length === 0
      ? own
      : {
          all: [
            own,
            ...whole.without.flatMap((one) =>
              one.where === undefined ? [] : [{ negate: one.where }],
            ),
          ],
        };
  });
  if (extra.length > 0) parts.push({ field: identity, operator: "in", value: [...extra] });
  const total =
    wholes.reduce(
      (sum, whole) => sum + whole.count - whole.without.reduce((n, one) => n + one.count, 0),
      0,
    ) + extra.length;
  return {
    by: "matching",
    matching: parts.length === 1 ? parts[0] : { any: parts },
    total,
    except: wholes.flatMap((whole) => whole.except),
  } as Selection<T>;
}

/**
 * The selection of a list: ticking chooses keys, «Elegir los 187 que coinciden» chooses the
 * list's question — its scope, search and filter — with the total the server counted, and the
 * check on a group's band chooses that group whole.
 *
 *     const listing = useListing(invoices);
 *     const chosen = useSelection(listing);
 *     <EntityList listing={listing} selectable selection={chosen} />
 *     <ConfirmAll selection={chosen.selection} />
 *
 * Context: `EntityList` kept what was ticked in its own state — the page's keys, reachable by
 * nothing outside it. The value is client-framework's, the same a phone or a script holds; this
 * is only where a screen keeps it.
 *
 * A group chosen whole is its QUESTION, not its rows: a closed group holds no rows in hand, and
 * «every due of December» is what the server answers for December — the bucket's criteria. Rows
 * let go inside it are its exceptions; rows ticked outside any chosen group go by their keys.
 *
 * Another question is another set: a selection made under one filter is forgotten when the
 * list's question changes — what was chosen is not among what is on screen anymore.
 */
export function useSelection<T extends AnyRecord>(listing: Listing<T>): ListSelection<T> {
  const asked = listing.question.selection;
  const question = useMemo(() => JSON.stringify(asked ?? null), [asked]);
  const identity = listing.meta?.identity ?? "id";
  const [held, setHeld] = useState<Held<T>>({
    question,
    selection: NOTHING_CHOSEN,
    wholes: [],
    extra: [],
  });
  // Held under the question it was made for: under another one, nothing is chosen.
  const now: Held<T> =
    held.question === question
      ? held
      : { question, selection: NOTHING_CHOSEN, wholes: [], extra: [] };
  const set = useCallback(
    (next: Selection<T>) => setHeld({ question, selection: next, wholes: [], extra: [] }),
    [question],
  );
  const keep = (wholes: Whole[], extra: string[]) =>
    setHeld(
      wholes.length === 0
        ? {
            question,
            selection: extra.length === 0 ? NOTHING_CHOSEN : { by: "keys", keys: extra },
            wholes,
            extra: [],
          }
        : { question, selection: valueOf<T>(wholes, extra, identity), wholes, extra },
    );
  const total = listing.count?.exact === true ? listing.count.value : null;
  const { selection, wholes, extra } = now;

  /** The chosen group a row or a group is inside, if any. */
  const holder = (path: readonly string[]) =>
    wholes.find((whole) => within(path, whole.path));

  const rowChosen = (key: string, path?: readonly string[]) => {
    if (wholes.length === 0) return isChosen(selection, key);
    if (extra.includes(key)) return true;
    const whole = path === undefined ? undefined : holder(path);
    if (whole === undefined) return false;
    if (whole.except.includes(key)) return false;
    return !whole.without.some((one) => path !== undefined && within(path, one.path));
  };

  return {
    selection,
    size: sizeOf(selection),
    isChosen: rowChosen,
    toggle: (key, path) => {
      if (wholes.length === 0) return set(toggled(selection, key));
      const whole = path === undefined ? undefined : holder(path);
      const inWhole =
        whole !== undefined &&
        !whole.without.some((one) => path !== undefined && within(path, one.path));
      if (!inWhole) {
        // Outside every chosen group: by its key.
        return keep(
          wholes,
          extra.includes(key) ? extra.filter((one) => one !== key) : [...extra, key],
        );
      }
      // Inside one: let go, or taken back.
      keep(
        wholes.map((one) =>
          one !== whole
            ? one
            : {
                ...one,
                except: one.except.includes(key)
                  ? one.except.filter((id) => id !== key)
                  : [...one.except, key],
              },
        ),
        extra,
      );
    },
    chooseAllMatching: () => set(allMatching(asked, total)),
    toggleGroup: (group) => {
      const own = wholes.find((whole) => same(whole.path, group.path));
      if (own !== undefined) {
        // Chosen whole: let go — with what was let go inside it.
        return keep(
          wholes.filter((whole) => whole !== own),
          extra,
        );
      }
      const above = holder(group.path);
      if (above !== undefined) {
        // Inside a chosen group: let go of it there, or take it back.
        const out = above.without.find((one) => same(one.path, group.path));
        return keep(
          wholes.map((whole) =>
            whole !== above
              ? whole
              : {
                  ...whole,
                  without: out
                    ? whole.without.filter((one) => one !== out)
                    : [...whole.without, group],
                },
          ),
          extra,
        );
      }
      // Chosen whole: its subgroups chosen before fold into it. What was ticked by key is
      // kept — a row of it is answered by the group anyway.
      const start: Whole[] = wholes.length === 0 && selection.by === "keys" ? [] : wholes;
      keep(
        [
          ...start.filter((whole) => !within(whole.path, group.path)),
          { ...group, without: [], except: [] },
        ],
        wholes.length === 0 && selection.by === "keys" ? [...selection.keys] : extra,
      );
    },
    groupState: (path) => {
      const above = holder(path);
      if (above !== undefined) {
        if (same(above.path, path))
          return above.without.length > 0 || above.except.length > 0 ? "some" : true;
        if (above.without.some((one) => within(path, one.path))) return false;
        return true;
      }
      return wholes.some((whole) => within(whole.path, path)) ? "some" : false;
    },
    clear: () => set(NOTHING_CHOSEN),
    set,
  };
}
