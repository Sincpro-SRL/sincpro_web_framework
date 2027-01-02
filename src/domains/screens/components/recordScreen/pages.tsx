"use client";

import {
  fieldLabelOf,
  fieldMetaOf,
  type FieldName,
  holdsFile,
} from "@sincpro/client-framework/records";
import type { AnyRecord, Meta } from "@sincpro/criteria";
import { topOf } from "@sincpro/web-framework/domains/common/entrypoints/internal";
import { RecordField } from "@sincpro/web-framework/domains/records/entrypoints";
import {
  recordPart,
  RecordScreenContext,
  type ScreenState,
  useScreenState,
} from "@sincpro/web-framework/domains/screens/components/recordScreen/state";
import { Record } from "@sincpro/web-ui";
import { cloneElement, type ReactElement, type ReactNode, useEffect, useState } from "react";

/** What a `<RecordScreen.Pages>` takes: which fields are its pages, or pages of one's own. */
export type RecordPagesProps<T extends object = AnyRecord> = {
  /** Which ones, in this order. Without it, every one the record has. */
  names?: readonly FieldName<T>[];
  /** The application's own pages, web-ui's `Record.Page`s. */
  children?: ReactNode;
};

/**
 * The one2many and the fields of several files as pages of a notebook — `names` chooses and orders
 * them. On a new record, the files alone: they travel with it, and its lines need it stored.
 *
 * Or the application's own pages, web-ui's `Record.Page`s written in it.
 *
 *     <RecordScreen.Pages>
 *       <Record.Page id="account" label="Account"><AccountBlock /></Record.Page>
 *       <Record.Page id="payments" label="Payments"><Payments /></Record.Page>
 *     </RecordScreen.Pages>
 *
 * Either way each is drawn when it is first opened, so what it reads is asked for then, and kept
 * from there on: what was typed, searched or is being sent in one survives a look at another. A
 * refused save draws them all: what has to be corrected may be in one nobody opened.
 */
export const Pages = recordPart<RecordPagesProps>("Pages", ({ names, children }, state) => {
  const { reading, page, setPage } = state;
  const tabs = (names ?? state.pages).filter((name) => isPageOf(reading, name));
  const pages: readonly ReactElement<WrittenPage>[] =
    children === undefined
      ? tabs.map((name) => (
          <Record.Page
            key={name}
            id={name}
            label={fieldLabelOf(reading.meta, name, reading.locale)}
          >
            <RecordField record={reading} name={name} bare />
          </Record.Page>
        ))
      : (topOf(children) as ReactElement<WrittenPage>[]);
  if (children === undefined && pages.length === 0) return null;
  // One this notebook does not draw is not opened: it would be left blank, with no tab chosen.
  const ids = pages.map(({ props }) => props.id);
  const current = (page !== undefined && ids.includes(page) ? page : ids[0]) ?? "";
  return (
    <Record.Pages current={current} onChange={setPage}>
      {state.sectioned
        ? (children ?? pages)
        : pages.map((one) =>
            // web-ui draws the open page's children: the same element in every page, so that
            // React keeps it when another one opens.
            cloneElement(
              one,
              { key: one.props.id },
              <OpenedPages pages={pages} current={current} />,
            ),
          )}
    </Record.Pages>
  );
});

/** The page of the notebook a person opened. The next one of a pile (`stored`) starts on its
 *  first. */
export function useOpenPage(stored: number): Pick<ScreenState, "page" | "setPage"> {
  const [opened, setOpened] = useState<{ of: number; page: string } | undefined>(undefined);
  return {
    page: opened?.of === stored ? opened.page : undefined,
    setPage: (page) => setOpened({ of: stored, page }),
  };
}

/** Whether a record has `name` as a page now: a new one, only the files that travel with it. */
export function isPageOf(
  reading: { isNew: boolean; meta: Meta | null },
  name: string,
): boolean {
  return !reading.isNew || holdsFile(fieldMetaOf(reading.meta, name));
}

type WrittenPage = { id: string; children?: ReactNode };

/** The pages opened so far —every one, once a save was refused—, the current one in sight. */
function OpenedPages({
  pages,
  current,
}: {
  pages: readonly ReactElement<WrittenPage>[];
  current: string;
}) {
  const state = useScreenState("Pages");
  const [opened, setOpened] = useState<ReadonlySet<string>>(() => new Set([current]));
  const isRefused = Object.keys(state.reading.edit.errors).length > 0;
  const due = isRefused ? pages.map(({ props }) => props.id) : [current];
  if (due.some((id) => !opened.has(id))) setOpened(new Set([...opened, ...due]));
  // The one a new record was being written in is the one it is left on when it is stored: the
  // pages it gains then — its lines — may go before it.
  const { page, setPage, reading } = state;
  useEffect(() => {
    if (reading.isNew && page === undefined) setPage(current);
    // Which page a new record shows is said once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reading.isNew, page]);
  return pages
    .filter(({ props }) => opened.has(props.id))
    .map(({ props }) => (
      <div
        key={props.id}
        data-record-page={props.id}
        hidden={props.id !== current}
        className="flex min-w-0 flex-col gap-5"
      >
        <RecordScreenContext.Provider
          value={{ ...state, hidden: state.hidden || props.id !== current }}
        >
          {props.children}
        </RecordScreenContext.Provider>
      </div>
    ));
}
