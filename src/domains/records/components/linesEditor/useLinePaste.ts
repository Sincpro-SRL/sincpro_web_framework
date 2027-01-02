"use client";

import { knownModelOf } from "@sincpro/client-framework/fields";
import { type Editing, useGlobalContext } from "@sincpro/client-framework/react";
import { sameLine, writtenLine } from "@sincpro/client-framework/records";
import type { LatestWriter } from "@sincpro/client-framework/screens";
import type { AnyRecord } from "@sincpro/criteria";
import { frameworkCopy } from "@sincpro/web-framework/domains/common/entrypoints";
import type { LineColumn } from "@sincpro/web-framework/domains/records/components/linesEditor/look";
import type { LinesModel } from "@sincpro/web-framework/domains/records/components/linesEditor/model";
import {
  type PastedLines,
  type ReadLine,
  readPastedLines,
  recordNamed,
} from "@sincpro/web-framework/domains/records/domain/pastedLines";
import { refusalNotice } from "@sincpro/web-framework/domains/relations/entrypoints";
import {
  chosenFrom,
  collectionOf,
} from "@sincpro/web-framework/domains/relations/entrypoints/internal";
import { type PastedLine, useToastIfAny } from "@sincpro/web-ui";
import { useCallback, useEffect, useRef } from "react";

/** The lines with what a pasted range wrote: over the ones it fell on, and new ones at the end.
 *  A line that went meanwhile is not brought back. */
function withPasted(
  { definition, keyOf }: LinesModel,
  lines: readonly AnyRecord[],
  read: readonly ReadLine[],
): AnyRecord[] {
  const changed = new Map(
    read.filter((one) => one.kind === "change").map((one) => [keyOf(one.line), one.changes]),
  );
  return [
    ...lines.map((line) => writtenLine(definition, line, changed.get(keyOf(line)) ?? {})),
    ...read
      .filter((one) => one.kind === "add")
      .map((one) => writtenLine(definition, one.line, one.changes)),
  ];
}

/** …and without it: each field it wrote as it was, its new lines out. What was written since in
 *  the others stays. */
function withoutPasted(
  { definition, keyOf }: LinesModel,
  lines: readonly AnyRecord[],
  read: readonly ReadLine[],
  before: ReadonlyMap<string, AnyRecord>,
): AnyRecord[] {
  const pasted = new Map(read.map((one) => [keyOf(one.line), one]));
  return lines.flatMap((line) => {
    const one = pasted.get(keyOf(line));
    if (one === undefined) return [line];
    if (one.kind === "add") return [];
    const was = before.get(keyOf(line)) ?? one.line;
    // What a part of an embedded value changed is that value, whole.
    const written = Object.keys(writtenLine(definition, {}, one.changes));
    return [
      sameLine(line, {
        ...line,
        ...Object.fromEntries(written.map((field) => [field, was[field]])),
      }),
    ];
  });
}

/** What could not be written, in words: the titles that name no column, and the cells that say
 *  nothing their field can hold. */
function leftOutOf({ unread, strange }: PastedLines): string {
  const copy = frameworkCopy().record;
  const cells = unread.slice(0, 3).map((one) => `${one.label} «${one.text}»`.trim());
  return [
    ...(strange.length > 0 ? [copy.noColumnFor(strange)] : []),
    ...(unread.length > 0 ? [copy.notRead(unread.length, cells)] : []),
  ].join(" · ");
}

/**
 * A range copied from a spreadsheet, written on the lines: each cell read by its field's type, a
 * relation by the name of its record (`readPastedLines`).
 *
 * The server may take a moment to find them, so the answer is written over the lines there are
 * THEN, and a save pressed meanwhile waits (`edit.hold`). What was pasted belongs to the edit it
 * was pasted in: saved, discarded, or another record in its place, what is still being read is
 * dropped and there is nothing left to undo.
 */
export function useLinePaste(
  model: LinesModel,
  edit: Editing,
  list: LatestWriter<readonly AnyRecord[]>,
  extra: readonly LineColumn[] = [],
): (pasted: readonly PastedLine<AnyRecord>[]) => void {
  const { metas, operations } = useGlobalContext();
  const toast = useToastIfAny();
  const { name, definition, shown, locale, keyOf, indexOf, relationOf, chosenFromOf } = model;

  const sitting = useRef(0);
  const undoNotice = useRef<number | null>(null);
  const forgetUndo = useCallback(() => {
    if (undoNotice.current !== null) toast?.dismiss(undoNotice.current);
    undoNotice.current = null;
  }, [toast]);
  const { key, dirty } = edit;
  const before = useRef({ key, dirty });
  useEffect(() => {
    const was = before.current;
    before.current = { key, dirty };
    if (was.key === key && (dirty || !was.dirty)) return;
    sitting.current += 1;
    forgetUndo();
  }, [key, dirty, forgetUndo]);
  useEffect(() => forgetUndo, [forgetUndo]);

  const put = (read: PastedLines) => {
    if (read.lines.length > 0) {
      const copy = frameworkCopy().record;
      const linesBefore = new Map(list.now().map((line) => [keyOf(line), line]));
      list.write((all) => withPasted(model, all, read.lines));
      undoNotice.current =
        toast?.show({
          message: copy.pasted(read.lines.length),
          action: {
            label: copy.undoPaste,
            onSelect: () =>
              list.write((all) => withoutPasted(model, all, read.lines, linesBefore)),
          },
        }) ?? null;
    }
    const leftOut = leftOutOf(read);
    if (leftOut !== "") toast?.show({ tone: "warn", message: leftOut });
  };

  return (pasted) => {
    const pastedIn = sitting.current;
    const work = readPastedLines(pasted, {
      definition,
      columns: shown,
      locale: locale ?? "en",
      headers: Object.fromEntries(extra.map((one) => [one.id, one.header])),
      writable: (line, field) => {
        const { visible, readonly } = edit.cell(name, indexOf(line), field, line);
        return visible && !readonly;
      },
      relationOf,
      find: async (relation, text) => {
        const from = chosenFromOf(relation.key);
        if (from === undefined) return null;
        const chosen = chosenFrom(from);
        const collection = collectionOf(chosen.from);
        const meta = knownModelOf(metas, chosen.target ?? collection) ?? null;
        return recordNamed(collection, meta, text, { operations });
      },
    }).then(
      (read) => {
        if (pastedIn === sitting.current) put(read);
        return true;
      },
      (failure: unknown) => {
        toast?.show(refusalNotice(failure));
        return false;
      },
    );
    edit.hold(work);
  };
}
