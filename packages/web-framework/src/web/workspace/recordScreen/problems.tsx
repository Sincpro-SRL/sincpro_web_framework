"use client";

import type { AnyRecord } from "@sincpro/criteria";
import { fieldNameOf } from "@sincpro/web-framework/core/fieldPlace";
import { lineIdentityOf, lineKey } from "@sincpro/web-framework/core/lines";
import { placeLabelOf } from "@sincpro/web-framework/core/present";
import { relatedOf } from "@sincpro/web-framework/core/related";
import { isPlaceOf } from "@sincpro/web-framework/core/relation";
import { useScreenState } from "@sincpro/web-framework/web/workspace/recordScreen/state";
import { FormProblems, goToRow, revealField } from "@sincpro/web-ui";
import { useEffect, useRef, useState } from "react";

const AGGREGATE = "[data-record-aggregate]";

/** What one refusal left to look at: which of its places this screen draws, and whether the
 *  list says something the fields themselves do not. */
type Found = { failure: unknown; drawn: ReadonlySet<string>; needed: boolean };

/**
 * What the server refused, together, each sentence with its way to the field.
 *
 *     <RecordScreen.Paper>
 *       <RecordScreen.Problems />
 *       …
 *     </RecordScreen.Paper>
 *
 * Context: a refused save marks its fields where they are, and in a long record the wrong one is
 * under the fold, on line 34 or in a page that is not the open one: «could not be saved» with
 * nothing red in sight. It is drawn when there is more than one, or when the only one is out of
 * sight — a single field in sight already says it, and twice is noise. Each sentence opens the
 * page that holds the field, unfolds its section and leaves the cursor in it; for a line, on its
 * row. One about a field this screen does not draw is still said, with nowhere to go.
 *
 * It is in the default paper. A screen that writes its own paper puts it where it wants it;
 * inside a `RecordScreen.Aggregate` it is that record's.
 */
export function Problems() {
  const { reading, pages, setPage } = useScreenState("Problems");
  const { edit, meta, locale } = reading;
  const { failure, errors } = edit;
  const mark = useRef<HTMLSpanElement>(null);
  const [found, setFound] = useState<Found | null>(null);
  const paths = Object.keys(errors);

  /** The field that says `path`: the place itself (`receipt/number`), else the one that holds it
   *  (`lines` of `lines/1/quantity`, `customer` of `customer_id`) — this record's, never another's
   *  drawn beside it. */
  function fieldOf(path: string): HTMLElement | undefined {
    const own = mark.current?.closest(AGGREGATE) ?? null;
    const screen = own ?? mark.current?.closest("article") ?? document;
    const drawn = [...screen.querySelectorAll<HTMLElement>("[data-field-name]")].filter(
      (one) => one.closest(AGGREGATE) === own,
    );
    const nameOf = (one: HTMLElement) => one.dataset["fieldName"] ?? "";
    return (
      drawn.find((one) => nameOf(one) === path) ??
      drawn.find((one) => isPlaceOf(meta, fieldNameOf(nameOf(one)), path))
    );
  }

  /** The key on screen of the line a path points at; `undefined` when it points at none. */
  function rowOf(path: string): string | undefined {
    const [head = path, at] = path.split("/");
    if (at === undefined) return undefined;
    const identity = lineIdentityOf(meta?.fields[head]);
    const { items } = relatedOf<AnyRecord>(edit.values[head]);
    const line = items.find((one) => String(one[identity]) === at) ?? items[Number(at)];
    // One of a list of values — a file just given, by the id its upload answered — has no row.
    return typeof line === "object" && line !== null ? lineKey(line, identity) : undefined;
  }

  /** What there is to see of a path: its line, when it is one's; a table of hundreds draws only
   *  the ones in view, and one it does not draw is out of sight. */
  function shownOf(field: HTMLElement, path: string): Element | undefined {
    const key = rowOf(path);
    if (key === undefined) return boxOf(field);
    return [...field.querySelectorAll<HTMLElement>("[data-row-id]")].find(
      (one) => one.dataset["rowId"] === key,
    );
  }

  const pageOf = (path: string): string | undefined =>
    fieldOf(path)?.closest<HTMLElement>("[data-record-page]")?.dataset["recordPage"] ??
    pages.find((one) => one === path.split("/")[0]);

  // Looked at once per refusal: where each field is then. What the person scrolls or corrects
  // afterwards does not take the list away from under them.
  useEffect(() => {
    if (failure == null || paths.length === 0) return;
    let sight: IntersectionObserver | undefined;
    const look = () => {
      const places = paths.map((path) => {
        const field = fieldOf(path);
        return { path, field, box: field && shownOf(field, path) };
      });
      const boxes = places.flatMap(({ box }) => (box === undefined ? [] : [box]));
      const settle = (away: boolean) =>
        setFound({
          failure,
          drawn: new Set(
            places
              .filter(({ path, field }) => field !== undefined || pageOf(path) !== undefined)
              .map(({ path }) => path),
          ),
          needed: paths.length > 1 || away,
        });
      if (boxes.length < paths.length) return settle(true);
      sight = new IntersectionObserver((entries) => {
        sight?.disconnect();
        settle(entries.some((one) => !one.isIntersecting));
      });
      for (const box of boxes) sight.observe(box);
    };
    // A folded section with a refused field unfolds by itself: it is drawn first.
    const stop = afterDrawing(look);
    return () => {
      stop();
      sight?.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [failure]);

  function go(path: string) {
    const arrive = () => {
      const field = fieldOf(path);
      if (field === undefined) return;
      const key = rowOf(path);
      if (key === undefined || !goToRow(field, key)) revealField(field);
    };
    const holder = pageOf(path);
    if (holder === undefined) return arrive();
    // Asked for even when it is the open one: which page opens first is the notebook's to know.
    setPage(holder);
    afterDrawing(arrive);
  }

  return (
    <>
      <span ref={mark} hidden />
      {found === null ||
      found.failure !== failure ||
      !found.needed ||
      paths.length === 0 ? null : (
        <FormProblems
          items={paths.map((path) => ({
            id: path,
            label: placeLabelOf(meta, path, edit.values, locale),
            message: errors[path],
            onOpen: found.drawn.has(path) ? () => go(path) : undefined,
          }))}
        />
      )}
    </>
  );
}

/** Runs `then` once what React is about to draw is on screen. Returns the way to call it off. */
function afterDrawing(then: () => void): () => void {
  let frame = requestAnimationFrame(() => {
    frame = requestAnimationFrame(then);
  });
  return () => cancelAnimationFrame(frame);
}

/** What has a box to look at: a mark around a block (`display: contents`) has none of its own. */
function boxOf(element: HTMLElement): Element {
  return getComputedStyle(element).display === "contents"
    ? (element.firstElementChild ?? element)
    : element;
}
