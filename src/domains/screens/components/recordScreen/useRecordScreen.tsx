"use client";

import { refusalOf } from "@sincpro/client-framework";
import { openedBy, type OpenedEntity } from "@sincpro/client-framework/entities";
import { type RecordReading, useRecord } from "@sincpro/client-framework/react";
import type { RecordCommands } from "@sincpro/client-framework/records";
import { useSummaryOf } from "@sincpro/client-framework/screens";
import { useCrumbs, type ViewProps } from "@sincpro/web-composer";
import { dirtyOf } from "@sincpro/web-framework/domains/records/entrypoints";
import { useAuthorship } from "@sincpro/web-framework/domains/screens/components/recordScreen/authorship";
import {
  headingOf,
  momentOf,
} from "@sincpro/web-framework/domains/screens/components/recordScreen/heading";
import { useNeighbours } from "@sincpro/web-framework/domains/screens/components/recordScreen/neighbours";
import type { RecordScreenOptions } from "@sincpro/web-framework/domains/screens/components/recordScreen/options";
import { useSaveAndNew } from "@sincpro/web-framework/domains/screens/components/recordScreen/saveAndNew";
import { useRecordInWorkspace } from "@sincpro/web-framework/domains/views/entrypoints";
import {
  placementIn,
  useViewOf,
} from "@sincpro/web-framework/domains/views/entrypoints/internal";

/** The view a record screen is drawn in: given, or read from the view (`useView()`). */
type ScreenView = Pick<ViewProps, "api" | "resource">;

/**
 * What every record screen in a workspace does before drawing its own — what `EntityRecord`
 * does, as values: read the record for editing, follow the workspace's breadcrumb, tell the
 * workspace its name and its unsaved work, read its history, step to its neighbours in the list
 * it was opened from, and say its name, state, unsaved work, refusal and authorship the way
 * web-ui's `Record` takes them. A screen that draws its own history passes `history: false`, and
 * nothing asks for it. The state's tag and each fact of the history take the colours of their look
 * (`RecordLook.tones`, `RecordLook.facts`).
 *
 *     function InvoiceScreen() {
 *       const screen = useRecordScreen(invoices);   // the view's record — or (invoices, { title })
 *       if (screen.reading.status !== "ready") return <Skeleton rows={6} />;
 *       return (
 *         <Record {...screen.record}>
 *           <Record.Rail>
 *             <Record.Crumbs crumbs={screen.crumbs} />
 *             {screen.pager ? <Record.Pager {...screen.pager} /> : null}
 *           </Record.Rail>
 *           <Record.Paper>…your own fields…</Record.Paper>
 *         </Record>
 *       );
 *     }
 *
 * Context: the level between `EntityRecord` and `useRecord` — a screen of its own keeps every
 * behaviour of the framework's record and writes its own tree. It answers PROPS, never
 * components: web-ui finds a record's regions by type (`Record.Crumbs` a direct child of
 * `Record.Rail`), and a region wrapped in one of ours is not found. Before it, forge's console
 * carried these 150 lines itself (`shared/record_screen.tsx`).
 */
export function useRecordScreen<T extends object, Commands = RecordCommands>(
  opened: OpenedEntity<T, Commands>,
  viewOrOptions: Partial<ScreenView> | RecordScreenOptions<T> = {},
  givenOptions: RecordScreenOptions<T> = {},
) {
  const entity = opened as OpenedEntity<T>;
  // `(entity, options)` reads the view; `(entity, { api, resource }, options)` is given it.
  const given = "api" in viewOrOptions || "resource" in viewOrOptions;
  const own = given ? viewOrOptions : {};
  const options = given ? givenOptions : (viewOrOptions as RecordScreenOptions<T>);
  const view = useViewOf("useRecordScreen", entity, own.api, own.resource);
  const { api, resource } = view;
  const reading = useRecord(entity.record, openedBy(resource), { initial: options.initial });
  const crumbs = useCrumbs(api);
  useRecordInWorkspace(api, entity, reading, options);
  const { edit } = reading;
  const ready = reading.status === "ready";

  const summarize = useSummaryOf(entity);
  const summary =
    ready && !reading.isNew ? summarize(reading.record, reading.meta) : undefined;
  const { history, audit } = useAuthorship(reading, summary, options);
  const pager = useNeighbours(entity, view, {
    id: reading.id,
    held: reading.isNew || edit.unsaved || options.unsaved === true,
  });
  const saveAndNew = useSaveAndNew(entity, reading, api, options);
  const unsaved = ready ? dirtyOf(reading) : undefined;
  const dirty = unsaved && { ...unsaved, onSaveAndNew: saveAndNew.run };

  return {
    reading: reading as RecordReading<T, Commands>,
    /** How many «save and new» stored from this form: the key of a tree that starts clean for
     *  each. `0` until the first. */
    stored: saveAndNew.stored,
    crumbs,
    history,
    summary,
    /** web-ui `Record`'s own props: where it is drawn, its name, its unsaved work, its refusal. */
    record: {
      // Where it is mounted decides the paper, not what the rail carries: crumbs, pager and
      // actions come and go while it is on screen, and the paper flipping with them remounted
      // the form under the field being typed in. A modal is already a card.
      placement: placementIn(api),
      identity: headingOf(reading, summary, options),
      dirty,
      // The refusal in words; its heading when the server said nothing more (no detail).
      ...(edit.failure == null ? {} : { error: refusalOf(edit.failure) }),
    },
    /** `Record.Dock moment`: the application's word on the record's moment (`presented`) — while
     *  nothing is typed: then the dock says what is unsaved. */
    moment: dirty === undefined ? momentOf(reading, options.moment) : undefined,
    /** `Record.Pager`'s props, when it was opened from a list and nothing is typed. */
    pager,
    /** `Record.Audit`'s props, when the record says who made it or changed it. */
    audit,
  };
}
