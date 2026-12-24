"use client";

import { type Entity, TRAIL_PARAM } from "@sincpro/client-framework";
import type { AnyRecord, Meta } from "@sincpro/criteria";
import { nameOf } from "@sincpro/criteria";
import { useCrumbs, type ViewProps } from "@sincpro/web-composer";
import { frameworkCopy } from "@sincpro/web-framework/core/copy";
import { explain } from "@sincpro/web-framework/core/explain";
import type { RecordRead } from "@sincpro/web-framework/core/server";
import { summaryFieldsOf } from "@sincpro/web-framework/core/summary";
import { placeOf, stepIn } from "@sincpro/web-framework/core/trail";
import { useFramework } from "@sincpro/web-framework/react/context";
import { useHistory } from "@sincpro/web-framework/react/useHistory";
import { usePeopleOf } from "@sincpro/web-framework/react/usePeopleOf";
import { useRecord } from "@sincpro/web-framework/react/useRecord";
import { useSummaryOf } from "@sincpro/web-framework/react/useSummary";
import { presentationOf } from "@sincpro/web-framework/web/list/presentation";
import { dirtyOf } from "@sincpro/web-framework/web/record/edit";
import { handInTyped } from "@sincpro/web-framework/web/record/handIn";
import { placementIn, useViewOf } from "@sincpro/web-framework/web/workspace/view";
import { useRecordInWorkspace } from "@sincpro/web-framework/web/workspace/workspace";
import { type DockMoment, useToastIfAny } from "@sincpro/web-ui";
import { useRef, useState } from "react";

/** A save's refusal as a sentence — its heading when the server gave no detail. */
function refusalOf(failure: unknown): string {
  const said = explain(failure);
  return said.sentence || said.heading;
}

/** Who made a record, or changed it last, and when: `Record.Audit`'s. */
export type Stamp = { at: string; by?: string };

/** A record's tag in its heading: its word, and the tone that says how it is going. */
export type RecordTag = {
  label: string;
  tone?: "neutral" | "good" | "warn" | "bad" | "info" | "accent";
};

/** How a screen of its own names, tags and reads its record — `useRecordScreen`'s options. */
export type RecordScreenOptions<T extends AnyRecord> = {
  /** Its name, the screen's way. `standard` is the framework's (the model's display field), to
   *  extend rather than replace. */
  title?: ((record: T, standard: string | undefined) => string | null) | undefined;
  /** The line under its name, the screen's way (an enrollment's course, an order's detail).
   *  Without it, or when it answers `null`, the record's type when the model has one —
   *  `standard`, to extend: `(c, type) => [type, `usuario ${c.id}`].join(" · ")`. */
  subtitle?: ((record: T, standard: string | undefined) => string | null) | undefined;
  /** Its tag, the screen's way («Publicada», good). Without it, or `null`, the record's state
   *  in the tone the entity declared — `standard`. */
  tag?:
    | ((record: T, standard: RecordTag | undefined) => RecordTag | null | undefined)
    | undefined;
  /** How a new one is named in its heading and its tab: «Nueva noticia». Without it, the
   *  model's name and «nuevo». */
  creating?: string | undefined;
  /** The dock's word on the record's moment, the screen's way — one that depends on who looks
   *  («Comprobante por revisar» for whoever reviews it). Without it, the entity's (`presented`). */
  moment?: ((record: T) => DockMoment | undefined) | undefined;
  /** `false`: the screen draws its own history — it is not read here. */
  history?: boolean | undefined;
  /** Something else on the screen holds unsaved work: leaving, or stepping to a neighbour, would
   *  lose it as it would the record's own. */
  unsaved?: boolean | undefined;
  /** The record and its model already read on the server that renders the screen
   *  (`readRecordOnServer`): it starts from it, filled in the HTML (`useRecord`). */
  initial?: RecordRead<T> | undefined;
  /** «Save and new» beside Save while the record is new — an entity loaded by the pile:
   *  expenses, products, entries —: it stores this one, says which it was with the way to open
   *  it, and leaves the next in its place. A function answers what the next one starts with from
   *  the one stored: `(expense) => ({ supplier_id: expense.supplier_id })`. Never on a record
   *  opened to answer a chooser: it is that one that was asked for. */
  saveAndNew?: boolean | ((stored: T) => Partial<T>) | undefined;
};

/** The view a record screen is drawn in: given, or read from the view (`useView()`). */
type ScreenView = Pick<ViewProps, "api" | "resource">;

/**
 * What every record screen in a workspace does before drawing its own — what `EntityRecord`
 * does, as values: read the record for editing, follow the workspace's breadcrumb, tell the
 * workspace its name and its unsaved work, read its history, step to its neighbours in the list
 * it was opened from, and say its name, state, unsaved work, refusal and authorship the way
 * web-ui's `Record` takes them. A screen that draws its own history passes `history: false`, and
 * nothing asks for it. The state's tag and each fact of the history take the colours the entity
 * was presented with (`presented(entity, { tones, facts })`).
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
export function useRecordScreen<T extends AnyRecord>(
  entity: Entity<T>,
  viewOrOptions: Partial<ScreenView> | RecordScreenOptions<T> = {},
  givenOptions: RecordScreenOptions<T> = {},
) {
  // `(entity, options)` reads the view; `(entity, { api, resource }, options)` is given it.
  const given = "api" in viewOrOptions || "resource" in viewOrOptions;
  const view = given ? (viewOrOptions as Partial<ScreenView>) : {};
  const options = given ? givenOptions : (viewOrOptions as RecordScreenOptions<T>);
  const { api, resource } = useViewOf("useRecordScreen", view.api, view.resource);
  const reading = useRecord(entity, resource, { initial: options.initial });
  const crumbs = useCrumbs(api);
  useRecordInWorkspace(api, reading, options);
  const look = presentationOf(entity);
  const read = useHistory(
    entity,
    reading.isNew || options.history === false ? "" : reading.id,
    [reading.record],
    { tones: look.facts },
  );
  const summarize = useSummaryOf(entity);
  const copy = frameworkCopy().record;
  // Opened from a list: where it stands in it, and its neighbours (`Trail`).
  const { trails, operations } = useFramework();
  const trailKey = resource.params?.[TRAIL_PARAM];
  const trail = trailKey === undefined ? undefined : trails.get(trailKey);
  const go = (step: 1 | -1) => () => {
    if (trail === undefined || trailKey === undefined) return;
    void stepIn(operations, trail, reading.id, step).then((moved) => {
      if (moved === null) return;
      trails.set(trailKey, moved.trail);
      const ref = entity.ref(moved.id);
      // In place, as Odoo's pager: the neighbour is not a step deeper, no crumb leads back.
      api.replace({ ...ref, params: { ...ref.params, [TRAIL_PARAM]: trailKey } });
    });
  };
  const ready = reading.status === "ready";
  const summary =
    ready && !reading.isNew ? summarize(reading.record, reading.meta) : undefined;
  // The state's colour is the application's, declared once with the entity.
  const stateField = ready
    ? summaryFieldsOf(reading.meta, reading.record, entity.summary).state
    : undefined;
  const tone =
    stateField === undefined || !ready
      ? undefined
      : look.tones?.[stateField as keyof T & string]?.[String(reading.record[stateField])];
  // How many were stored from this form, each leaving the next in its place.
  const [stored, setStored] = useState(0);
  const toast = useToastIfAny();
  const told = useRef<number | null>(null);
  const { saveAndNew } = options;
  const byThePile =
    saveAndNew === undefined || saveAndNew === false || api.choosing !== null
      ? undefined
      : reading.edit.saveAndNew;
  const storeAndGoOn = async (
    store: NonNullable<typeof byThePile>,
    meta: Meta | null,
  ): Promise<void> => {
    handInTyped();
    const broken: unknown[] = [];
    const one = await store((values) => {
      if (typeof saveAndNew !== "function") return {};
      try {
        return saveAndNew(values as T);
      } catch (error) {
        broken.push(error);
        return {};
      }
    });
    if (one === null) return;
    setStored((now) => now + 1);
    const { id } = one;
    const { name } = summarize(one.values as T, meta);
    // The screen's own title reads the record as it is READ: what a write answers may lack what
    // it reads — a customer expanded —, and the name is said all the same.
    const titled = (): string | null | undefined => {
      try {
        return options.title?.(one.values as T, name ?? undefined);
      } catch {
        return null;
      }
    };
    // The one before gives its place: thirty invoices are not thirty notices.
    if (told.current !== null) toast?.dismiss(told.current);
    told.current =
      toast?.show({
        tone: "good",
        message: copy.stored(titled() ?? name ?? ""),
        ...(id === null
          ? {}
          : {
              action: { label: copy.openStored, onSelect: () => api.open(entity.ref(id)) },
            }),
      }) ?? null;
    // It is stored, and said so: what broke is the application's, for whoever reports it.
    if (broken.length > 0) throw broken[0];
  };
  const unsavedWork = ready ? dirtyOf(reading) : undefined;
  const dirty =
    unsavedWork === undefined || byThePile === undefined
      ? unsavedWork
      : {
          ...unsavedWork,
          onSaveAndNew: () => void storeAndGoOn(byThePile, reading.meta),
        };
  // What the application says of this record's moment — while nothing is being edited: then the
  // pill says the unsaved changes itself.
  const moment =
    ready && dirty === undefined
      ? (options.moment?.(reading.record) ?? look.moment?.(reading.record))
      : undefined;
  const failure = reading.edit.failure;
  // Who, only when the record says it (an author is optional: the line then says only when).
  const stamp = (
    one: { at: string | null; by: string | null } | undefined,
  ): Stamp | undefined =>
    one?.at == null
      ? undefined
      : { at: one.at, ...(one.by == null ? {} : { by: personOf(one.by) }) };
  // Who did it reads as a person, not a username, when the application names its people.
  const personOf = usePeopleOf([
    ...(read ?? []).map((one) => one.by),
    summary?.created?.by,
    summary?.updated?.by,
  ]);
  const history = read?.map((one) =>
    one.by == null ? one : { ...one, by: personOf(one.by) },
  );
  const created = stamp(summary?.created);
  const standardTag: RecordTag | undefined =
    summary?.state == null ? undefined : { label: summary.state, tone };
  const ownTag =
    ready && !reading.isNew ? options.tag?.(reading.record, standardTag) : undefined;
  const subtitle =
    (ready && !reading.isNew
      ? options.subtitle?.(reading.record, summary?.type ?? undefined)
      : null) ?? summary?.type;
  const updated = stamp(summary?.updated);
  // Moving away with something typed would lose it: «save / discard» comes first.
  const place =
    trail === undefined || reading.isNew || reading.edit.unsaved || options.unsaved === true
      ? null
      : placeOf(trail, reading.id);
  return {
    reading,
    /** How many «save and new» stored from this form: the key of a tree that starts clean for
     *  each. `0` until the first. */
    stored,
    crumbs,
    history,
    summary,
    /** web-ui `Record`'s own props: where it is drawn, its name, its unsaved work, its refusal. */
    record: {
      // Where it is mounted decides the paper, not what the rail carries: crumbs, pager and
      // actions come and go while it is on screen, and the paper flipping with them remounted
      // the form under the field being typed in. A modal is already a card.
      placement: placementIn(api),
      identity: {
        // A new record is «creating»; an existing one has no name until it is read.
        title:
          (ready && !reading.isNew
            ? options.title?.(reading.record, summary?.name ?? undefined)
            : null) ??
          summary?.name ??
          (reading.isNew
            ? (options.creating ?? copy.creating(nameOf(reading.meta, reading.locale) || ""))
            : ""),
        subtitle: subtitle ?? undefined,
        tag: ownTag ?? standardTag,
      },
      ...(dirty === undefined ? {} : { dirty }),
      // The refusal in words; its heading when the server said nothing more (no detail).
      ...(failure === null || failure === undefined ? {} : { error: refusalOf(failure) }),
    },
    /** `Record.Dock moment`: the application's word on the record's moment (`presented`). */
    moment,
    /** `Record.Pager`'s props, when it was opened from a list and nothing is typed. */
    pager:
      place === null
        ? undefined
        : { index: place.index, total: place.total, onPrev: go(-1), onNext: go(1) },
    /** `Record.Audit`'s props, when the record says who made it or changed it. */
    audit:
      created === undefined && updated === undefined
        ? undefined
        : {
            ...(created === undefined ? {} : { created }),
            ...(updated === undefined ? {} : { updated }),
          },
  };
}
