"use client";

import type { ResourceRef, Selection } from "@sincpro/client-framework/records";
import {
  type AnyRecord,
  type Archived,
  type Criteria,
  type Expression,
  merge,
} from "@sincpro/criteria";
import type { RelationTarget } from "@sincpro/web-framework/domains/relations/domain/target";
import type { OpenTarget } from "@sincpro/web-ui";
import { createContext, type ReactNode, useContext, useMemo } from "react";

/**
 * How a list is opened to choose from it, and what it answers: one record by its key (`choose`) or
 * what was chosen of several (`chooseMany`, a `Selection`) — the workspace's, given to the fields of
 * a record (`RecordOpening`) and to the search bar (`RecordsBrowserProvider`).
 */
export type Chooser<Answer> = (
  of: RelationTarget,
  answer: (value: Answer) => void,
  query: string,
  scope?: Expression,
  archived?: Archived,
) => void;

/**
 * How a record shown in a form opens from here — given by whoever holds the form, used by the
 * fields inside it.
 *
 * Context: a form must work outside a workspace (nothing below a view imports the composer), yet a
 * many2one inside one opens its record in a modal, with «Abrir en…» for the rest. So the form
 * does not decide: the view that holds it says how to open (`entityView` fills it with the
 * composer's `openIn` and the places allowed from where the view is), and a field asks. Without
 * it a related record is a value, not a door.
 *
 * Every picker of what opens somewhere reads it by itself — `RecordField`, and a `RecordPicker` or
 * `RecordTags` a screen writes by hand — so inside a workspace a record and a chooser always
 * open in the workspace; what a screen passes (`onOpen`, `onBrowseAll`) still wins. Where the
 * workspace's chooser must not be used — a line being written, a cell's popover, a window that
 * asks — the holder wraps them in `OwnChooser`.
 */
export type RecordOpening = {
  open: (ref: ResourceRef, to: OpenTarget) => void;
  /** Whether a view here draws it: what nobody registered is not offered as a press that would
   *  open a notice. Without it, everything opens. */
  holds?: (ref: ResourceRef) => boolean;
  /** Where it may open from here, the default first. */
  targets: readonly OpenTarget[];
  /** The form is not on a page — a panel, a peek, a modal: a list inside it starts as rows
   *  (a table of seven columns in 760 px breaks every number and date into three lines). */
  narrow?: boolean;
  /** «Buscar más…»: their own list opened to choose (in composer, a modal that answers), on what was
   *  typed, offering only what `scope` lets the picker choose. Without it the picker brings its own
   *  chooser. */
  choose?: Chooser<string>;
  /** «Buscar más…» for several — a many2many: the same list opened to choose MANY, answering a
   *  `Selection` (what was ticked, or every record it matches). Without it, `choose` adds one. */
  chooseMany?: Chooser<Selection>;
  /** The form of a new one, starting with `values`, opened where it answers:
   *  `created` is told its key once it exists. «Agregar» on a one2many (the key that points back
   *  here) and «Crear y editar…» in a picker (the name that was typed). Without it a record's
   *  one2many only reads, and a picker creates only what its name alone makes. */
  create?: (of: RelationTarget, values: AnyRecord, created: (id: string) => void) => void;
};

const Opening = createContext<RecordOpening | null>(null);
/** Whether the pickers here answer at once or not at all (`OwnChooser`). */
const Apart = createContext(false);

/** Says how the records shown under it open. */
export function RecordOpeningProvider({
  value,
  children,
}: {
  value: RecordOpening;
  children: ReactNode;
}) {
  return <Opening.Provider value={value}>{children}</Opening.Provider>;
}

/**
 * Where a picker brings its own chooser instead of the workspace's: a line being written, a cell's
 * popover, a window that asks. The workspace opens its chooser OUTSIDE them — a row commits when
 * the focus leaves it, a modal layer makes everything outside it inert —, so the answer would
 * land nowhere. For the same reason nothing is created from one: the server answers later, when
 * the line may be another. Opening a chosen record is still the workspace's.
 */
export function OwnChooser({ children }: { children: ReactNode }) {
  const opening = useContext(Opening);
  const own = useMemo(() => {
    if (opening === null) return null;
    const { choose: _one, chooseMany: _many, ...kept } = opening;
    return kept;
  }, [opening]);
  return (
    <Apart.Provider value={true}>
      <Opening.Provider value={own}>{children}</Opening.Provider>
    </Apart.Provider>
  );
}

/** Whether the pickers here bring their own chooser and create nothing (`OwnChooser`). */
export function useOwnChooser(): boolean {
  return useContext(Apart);
}

/** How a record opens from here; `null` when nobody said: then it is a value, not a door. */
export function useRecordOpening(): RecordOpening | null {
  return useContext(Opening);
}

/** The same for the records `target` names: `null` too where nothing here shows them (`holds`), and
 *  for what names none. */
export function useOpeningOf(
  target: Pick<RelationTarget, "ref"> | undefined,
): RecordOpening | null {
  const opening = useContext(Opening);
  return target === undefined || opening?.holds?.(target.ref("")) === false ? null : opening;
}

/**
 * What a picker's chooser may offer: what its collection always asks — the cut of a named list, a
 * trash — and the picker's own, merged: its `selection` as ONE expression and its `archived` beside
 * it, the two parts of a criteria a scope says. What `chooserRef(query, scope, archived)` carries to
 * the workspace, whose list knows nothing of the picker that opened it.
 *
 *     chooserScopeOf({ archived: "only" }, undefined)   ->  { archived: "only" }
 *     chooserScopeOf(undefined, { selection: … })       ->  { selection: … }
 */
export function chooserScopeOf(
  always: Criteria | undefined,
  cut: Criteria | undefined,
): { selection?: Expression; archived?: Archived } {
  const all = always === undefined ? cut : cut === undefined ? always : merge(always, cut);
  return {
    ...(all?.selection === undefined ? {} : { selection: all.selection }),
    ...(all?.archived === undefined ? {} : { archived: all.archived }),
  };
}
