"use client";

import { labelOf } from "@sincpro/criteria";
import { holdsFile } from "@sincpro/web-framework/core/files";
import { fieldMetaOf } from "@sincpro/web-framework/core/present";
import { topOf } from "@sincpro/web-framework/web/parts";
import { RecordField } from "@sincpro/web-framework/web/record/edit";
import {
  RecordScreenContext,
  screenPart,
  useScreenState,
} from "@sincpro/web-framework/web/workspace/recordScreen/state";
import { Record } from "@sincpro/web-ui";
import { cloneElement, type ReactElement, type ReactNode, useState } from "react";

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
export const Pages = screenPart<{ names?: readonly string[]; children?: ReactNode }>(
  "Pages",
  ({ names, children }, state) => {
    const { reading, page, setPage } = state;
    const tabs = (names ?? state.pages).filter(
      (name) => !reading.isNew || holdsFile(fieldMetaOf(reading.meta, name)),
    );
    const pages =
      children === undefined
        ? tabs.map((name) => (
            <Record.Page
              key={name}
              id={name}
              label={labelOf(reading.meta, name, reading.locale)}
            >
              <RecordField record={reading} name={name} bare />
            </Record.Page>
          ))
        : (topOf(children) as ReactElement<WrittenPage>[]);
    if (children === undefined && pages.length === 0) return null;
    const current = page ?? pages[0]?.props.id ?? "";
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
  },
);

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
