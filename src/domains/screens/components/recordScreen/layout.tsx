"use client";

import { type FieldName, isPlaceOf } from "@sincpro/client-framework/records";
import type { AnyRecord } from "@sincpro/criteria";
import { frameworkCopy } from "@sincpro/web-framework/domains/common/entrypoints";
import { Fields } from "@sincpro/web-framework/domains/screens/components/recordScreen/fields";
import {
  aboutOne,
  RecordScreenContext,
  useBlocksState,
} from "@sincpro/web-framework/domains/screens/components/recordScreen/state";
import { Disclosure as FoldedSection, Skeleton, useFormIndexEntry } from "@sincpro/web-ui";
import {
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

/**
 * Two things read together, side by side: what a payment covers and its proof, a member and the
 * account they sign in with.
 *
 *     <RecordScreen.Columns side={<ProofOfThePayment />}>
 *       <DuesOfThePayment />
 *     </RecordScreen.Columns>
 *
 * The side is a third of the width, its fields in one column; one that draws nothing — a proof not
 * sent yet — leaves the whole width to the main one. How they are placed follows the room there
 * really is, not the kind of surface: with the activity open the main one's fields go one per
 * line, and where two columns would be two strips — a phone, a panel — the side follows below.
 */
export function Columns({ side, children }: { side: ReactNode; children: ReactNode }) {
  const state = useBlocksState("Columns");
  const [place, width] = useOwnWidth();
  // The same tree in all three: a window made narrower moves the side, never starts over what is
  // being typed in it.
  const beside = state.columns > 1 && width >= SIDE_BY_SIDE;
  const main = beside && width < TWO_AND_A_SIDE ? 1 : state.columns;
  return (
    <div
      ref={place}
      className={
        beside
          ? "grid grid-cols-3 items-start gap-8 has-[>aside:empty]:grid-cols-1"
          : "flex min-w-0 flex-col gap-5"
      }
    >
      <div
        className={`flex min-w-0 flex-col gap-5 ${beside ? "col-span-2 has-[+aside:empty]:col-span-1" : ""}`}
      >
        <RecordScreenContext.Provider value={{ ...state, columns: main }}>
          {children}
        </RecordScreenContext.Provider>
      </div>
      <aside
        className={`flex min-w-0 flex-col gap-5 empty:hidden ${beside && !state.settings && !state.sectioned ? "border-l border-line pl-8" : ""}`}
      >
        <RecordScreenContext.Provider
          value={{ ...state, columns: beside ? 1 : state.columns }}
        >
          {side}
        </RecordScreenContext.Provider>
      </aside>
    </div>
  );
}

/** The narrowest a side column is read beside the main one, and the narrowest that leaves the main
 *  one two fields per line with their labels whole — in pixels of what the two share, which the
 *  activity beside the paper takes from. */
const SIDE_BY_SIDE = 760;

const TWO_AND_A_SIDE = 1240;

/** The width an element really has, followed as it changes. Wide until it is measured: what a
 *  server draws. */
function useOwnWidth(): [RefObject<HTMLDivElement | null>, number] {
  const place = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(Number.POSITIVE_INFINITY);
  useLayoutEffect(() => {
    const element = place.current;
    if (element === null) return;
    const measure = () => setWidth(element.getBoundingClientRect().width);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [place, width];
}

/** What a `<RecordScreen.Disclosure>` takes: its name, and what is in it. */
export type RecordDisclosureProps<T extends object = AnyRecord> = {
  /** Its name in this browser's memory: the same on every record of the entity. */
  id: string;
  title: string;
  /** Its fields. */
  names?: readonly FieldName<T>[] | undefined;
  /** What it says closed: a count, a date, «Nothing yet». A function reads the record it is about:
   *  on a screen about several, inside one of their blocks. */
  detail?: ReactNode | ((record: T) => ReactNode);
  /** Its blocks, drawn when it is first opened. */
  children?: ReactNode;
};

/**
 * What a record has and few people need every day: a section folded to its name.
 *
 *     <RecordScreen.Disclosure id="education" title="Education" names={["diploma", "degree"]}
 *       detail={(member) => member.degree ?? "No degree yet"} />
 *     <RecordScreen.Disclosure id="payments" title="Payments">   // asked for when it is opened
 *       <PaymentsOfTheMember />
 *     </RecordScreen.Disclosure>
 *
 * It is the simple and the advanced mode of a screen without a switch: the day's fields in
 * sight, the rest one press away — and each person finds open what they left open, on every
 * record of that entity in this browser (only the section's id is kept, no data).
 *
 *   - **It never hides a problem.** A field of `names` the server refused, or one still required
 *     while something is typed, opens it.
 *   - **It costs nothing closed.** `children` are drawn when it is first opened, so what they
 *     read — a list, another record, a chart — is asked for then. Fields are the record's, in
 *     hand: they are always there, and the browser's find reaches them.
 *
 * Context: a screen-wide «advanced mode» was the alternative. It makes two screens to learn,
 * nobody knows which one a colleague is looking at, and what it hides stays unsaid.
 */
export function Disclosure<T extends object = AnyRecord>({
  id,
  title,
  names,
  detail,
  children,
}: RecordDisclosureProps<T>) {
  const state = useBlocksState("Disclosure");
  const { reading } = state;
  const kept = `sincpro/record/${reading?.definition.key ?? "several"}/${id}`;
  const [open, setOpen] = useState(false);
  const [asked, setAsked] = useState(false);
  // After the first drawing: a server draws it closed, and so must the browser's first.
  useEffect(() => {
    if (recalled(kept)) setOpen(true);
  }, [kept]);
  const calls = (place: string) =>
    (names ?? []).some((name) => isPlaceOf(reading?.meta, name, place));
  const needed =
    reading !== null &&
    (Object.keys(reading.edit.errors).some(calls) ||
      ((reading.edit.dirty || reading.isNew) && reading.edit.missing.some(calls)));
  const expanded = open || needed;
  const place = useFormIndexEntry(title);
  useEffect(() => {
    if (expanded) setAsked(true);
  }, [expanded]);
  return (
    <div id={place} className="min-w-0 scroll-mt-3">
      <FoldedSection
        title={title}
        detail={
          typeof detail === "function"
            ? detail(aboutOne("Disclosure", state).reading.record as T)
            : detail
        }
        expanded={expanded}
        onExpandedChange={(next) => {
          setOpen(next);
          recall(kept, next);
        }}
      >
        {names === undefined ? null : <Fields names={names} />}
        {asked || expanded ? children : null}
      </FoldedSection>
    </div>
  );
}

/**
 * Blocks drawn when they are scrolled to — so what they read is asked for then, once.
 *
 *     <RecordScreen.WhenVisible>
 *       <SalesOfTheYear />
 *     </RecordScreen.WhenVisible>
 *
 * For a screen read from top to bottom, where nothing is folded and the last blocks are heavy.
 * Its place is held by a skeleton; a browser that cannot tell draws them at once.
 */
export function WhenVisible({ children }: { children: ReactNode }) {
  const [seen, setSeen] = useState(false);
  const place = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (seen || place.current === null) return;
    if (typeof IntersectionObserver === "undefined") {
      setSeen(true);
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((one) => one.isIntersecting)) setSeen(true);
    });
    observer.observe(place.current);
    return () => observer.disconnect();
  }, [seen]);
  if (seen) return <>{children}</>;
  return (
    <div ref={place}>
      <Skeleton rows={4} label={frameworkCopy().record.loading} />
    </div>
  );
}

/** A browser that keeps nothing (a private window, a full store) starts each one closed. */
function recalled(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === "open";
  } catch {
    return false;
  }
}

function recall(key: string, open: boolean): void {
  try {
    if (open) window.localStorage.setItem(key, "open");
    else window.localStorage.removeItem(key);
  } catch {
    // Not kept: the section still opens and closes.
  }
}
