"use client";

import type { Entity, ListDefinition } from "@sincpro/client-framework";
import {
  isList,
  listChooserRef,
  type ListedEntity,
} from "@sincpro/client-framework/entities";
import { nameHeldBy, recordNameOf } from "@sincpro/client-framework/fields";
import type { RecordReading } from "@sincpro/client-framework/react";
import { type AnyRecord, type Meta, nameOf } from "@sincpro/criteria";
import {
  type ResourceRef,
  useWorkspaceContext,
  type WorkspaceApi,
} from "@sincpro/web-composer";
import { frameworkCopy } from "@sincpro/web-framework/domains/common/entrypoints";
import {
  inSameView,
  useTellShown,
  useViewShown,
} from "@sincpro/web-framework/domains/views/components/recordView";
import { useEffect } from "react";

/**
 * A record told to the workspace it is open in: its real name and whether it holds unsaved work.
 *
 * Context: the composer 1.0 lets a view say both (`setTitle`, `setDirty`). The name replaces the
 * reference in the breadcrumb, the panel frame and ⌘K once the record is read — «Globex Bolivia»
 * instead of «C-004». «Dirty» makes a crumb, a close or the browser's Back ask before throwing
 * away what was typed. The record already knows both (its `display`, its `edit.unsaved`), so the
 * screen only has to connect them — one line.
 *
 * A NEW record (opened with `entity.newRef()`) reads «Facturas · nuevo» until it exists; the
 * moment its create answers, the surface is REPLACED by the record it became (`api.replace`):
 * no crumb leads back to an empty form, and the window, peek or page it was in stays. Opened
 * to ANSWER (`api.pick(entity.newRef(…))` — «Agregar» on a record's one2many), it answers the
 * record it became instead, and the surface closes: whoever asked reads it again.
 *
 * Its name is the model's display field — or the screen's word for it (`title`), for a record
 * whose model has none: a singleton («the institution's texts») would read as its key. One that
 * holds nothing there — a draft with no number yet — leaves its tab the name of its view.
 *
 *     const invoice = useRecord(invoices.record, openedBy(resource));
 *     useRecordInWorkspace(api, invoices, invoice);
 *     useRecordInWorkspace(api, texts, text, { title: () => "Textos de la institución" });
 */
export function useRecordInWorkspace<T extends object>(
  api: WorkspaceApi,
  /** Whose record it is: where what it became opens. */
  entity: Entity<T>,
  record: RecordReading<T>,
  options: {
    /** Its tab's name, the screen's way; `standard` is the model's display field, to extend. */
    title?: ((record: T, standard: string | undefined) => string | null) | undefined;
    /** How a new one is named in its tab: «Nueva noticia». Without it, «Noticia · nuevo». */
    creating?: string | undefined;
    /** Something else on its screen holds unsaved work. */
    unsaved?: boolean | undefined;
  } = {},
): void {
  // The key only of a model that displays no field: where one is still empty, it says nothing.
  const read = record.meta?.display ? nameHeldBy : recordNameOf;
  const standard =
    record.status === "ready"
      ? read(record.meta, record.record, record.locale) || undefined
      : undefined;
  const named =
    record.status === "ready" && options.title !== undefined
      ? options.title(record.record, standard)
      : null;
  const title = record.isNew
    ? (options.creating ?? newTitle(record.meta, record.locale))
    : (named ?? standard ?? null);
  const dirty = record.edit.unsaved || options.unsaved === true;
  const opened = api.self.id ?? "";
  const { id } = record;

  // Created here: show what it became in place of the form — or hand it to whoever asked. Not
  // while something is typed: what was written as it was being created would close with the form,
  // and it is saved from this one just as well.
  useEffect(() => {
    if (opened !== "" || id === "" || dirty) return;
    if (api.choosing === null) api.replace(inSameView(entity.ref(id), api.self));
    else api.answer(entity.ref(id));
  }, [api, opened, entity, id, dirty]);

  useTellShown(record as RecordReading<AnyRecord>);

  // Opened in one of its views, its tab says which: two of the same record are told apart.
  const view = useViewShown(entity, api.self)?.title;
  const tab = title === null || view === undefined ? title : `${title} · ${view}`;
  useEffect(() => {
    api.setTitle(tab);
  }, [api, tab]);
  useEffect(() => {
    api.setDirty(dirty);
    return () => api.setDirty(false);
  }, [api, dirty]);
}

function newTitle(meta: Meta | null, locale: string | undefined): string {
  return frameworkCopy().record.creating(nameOf(meta, locale) || "");
}

/**
 * «Browse everything» as the composer's chooser: the entity's own list — or a named list's own
 * view (`listView`) — opens in a window and the row clicked there answers the field.
 *
 * Context: an `EntityPicker` inside an `entityView` already does this by itself (its
 * `RecordOpening`), carrying its cut. This is for a screen that wires a chooser by hand — a
 * button of its own, another `pick` option — and it carries no cut. Given a named list, it
 * opens that list's view, which the workspace must hold (`listView(list)`).
 *
 *     <EntityPicker entity={customers} onChange={set} onBrowseAll={chooserIn(api, customers, set)} />
 *     <EntityPicker entity={active} onChange={set} onBrowseAll={chooserIn(api, active, set)} />
 */
export function chooserIn<T extends object>(
  api: WorkspaceApi,
  entity: ListedEntity<T> | ListDefinition<T>,
  onChange: (id: string) => void,
  options?: Parameters<WorkspaceApi["pick"]>[2],
): (query?: unknown) => void {
  // A button's `onClick` hands it the event: only a text is what was typed.
  return (query) => {
    const typed = typeof query === "string" ? query : undefined;
    api.pick(
      isList<T>(entity as ListDefinition<T>)
        ? listChooserRef(entity as ListDefinition<T>, typed)
        : (entity as ListedEntity<T>).chooserRef(typed),
      (ref) => ref.id === undefined || onChange(ref.id),
      options,
    );
  };
}

/**
 * The record of an entity the person is on right now — what a detail panel beside a list
 * follows, without knowing the list.
 *
 * Context: a list publishes what is ticked (`api.select`) and the workspace knows what is
 * focused; both are references (`domain:kind/id`). A panel that shows «the invoice I am on»
 * only needs the last one of ITS entity: the last ticked, else the focused record. It redraws
 * when either changes (composer's `useWorkspaceContext`), and is `undefined` when the person is
 * on none — the panel says so.
 *
 *     function Detail({ api }: ViewProps) {
 *       const id = useFollowed(api, invoices);
 *       const invoice = useRecord(invoices.record, id ?? null);   // or «tick an invoice»
 *     }
 */
export function useFollowed<T extends object>(
  api: WorkspaceApi,
  entity: Entity<T>,
): string | undefined {
  const { focused, selection } = useWorkspaceContext(api);
  const mine = (ref: ResourceRef | null | undefined): ref is ResourceRef =>
    ref != null &&
    ref.domain === entity.boundedContext &&
    ref.kind === entity.kind &&
    ref.id !== undefined;
  const ticked = [...selection].reverse().find(mine);
  return ticked?.id ?? (mine(focused) ? focused.id : undefined);
}
