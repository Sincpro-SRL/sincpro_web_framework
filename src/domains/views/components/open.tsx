"use client";

import type { Entity } from "@sincpro/client-framework";
import { useNameOf } from "@sincpro/client-framework/react";
import { useSummaryOf } from "@sincpro/client-framework/screens";
import type { AnyRecord, Meta } from "@sincpro/criteria";
import { type ResourceRef, usePhone, type WorkspaceApi } from "@sincpro/web-composer";
import { targetsFor } from "@sincpro/web-framework/domains/entities/entrypoints";
import { openOptions } from "@sincpro/web-framework/domains/entities/entrypoints/internal";
import { relationOf } from "@sincpro/web-framework/domains/records/entrypoints";
import { useViewApi } from "@sincpro/web-framework/domains/views/services/view";
import { type OpenTarget, RelationValue } from "@sincpro/web-ui";
import type { ReactNode } from "react";

/**
 * Where a record opens, in the words of web-ui (`OpenTarget`) and the workspace of composer.
 *
 * Context: web-ui only SAYS where the person asked to open something — the name of a many2one
 * opens in the first of its `openTargets`, «Abrir en…» offers the rest — and composer decides
 * what each place is. This is the one translation between them, so every screen agrees:
 *
 * - a related record opens in a MODAL over the surface that asked: the person was doing
 *   something here, and comes back to exactly where they were;
 * - from INSIDE a modal it opens beside or as a preview, never a modal over a modal (a second
 *   one would replace the first, and what was typed in it is lost) — composer says where a
 *   view is (`api.over`), so no screen has to;
 * - a modal is the size of a record unless the caller says otherwise.
 *
 * The phone is composer's: a modal becomes a sheet, a side panel the page. No view asks.
 */

/**
 * Open a record where it was asked, or where it belongs from here.
 *
 *     <RelationValue onOpenIn={(to) => openIn(api, clientes.ref(id), to)} />
 *     openIn(api, pagoRef, "modal", { w: 640, h: 460 })   // a short task, at its own size
 */
export function openIn(
  api: Pick<WorkspaceApi, "open" | "over">,
  ref: ResourceRef,
  to?: OpenTarget,
  size?: { w: number; h: number },
): void {
  const targets = targetsFor(api);
  const where = to === undefined || !targets.includes(to) ? targets[0] : to;
  api.open(ref, openOptions(where ?? "page", size));
}

/** What a `<RelatedRecord>` takes: the record it names, and the control that changes it. */
export type RelatedRecordProps<T extends object> = {
  /** The workspace it opens in. Without it, the view's it is drawn in (`useView()`). */
  api?: WorkspaceApi | undefined;
  /** The entity on the other side. */
  entity: Entity<T>;
  /** The record as the relation brought it, or its key alone: its name is then asked for. */
  value: AnyRecord | string | null | undefined;
  /** The model of the record it names, when it is in hand. */
  meta?: Meta | null;
  /** The control that edits the relation — an `EntityPicker` — drawn in a form's edit mode. */
  editor?: ReactNode;
};

/**
 * A record this one points at — the customer of an invoice — read and opened: its name as a
 * link, its face and what it is, the summary that floats from the name, and «Abrir en…».
 *
 * `value` is what the server sent for the many2one: the record it points at (expanded), or its
 * key alone. Its model is the one this application knows for `entity`, unless given.
 *
 *     <RelatedRecord entity={clientes} value={factura.record.customer} />
 */
export function RelatedRecord<T extends object>({
  api: ownApi,
  entity,
  value,
  meta,
  editor,
}: RelatedRecordProps<T>) {
  const api = useViewApi("RelatedRecord", ownApi);
  const summarize = useSummaryOf(entity);
  usePhone(api); // «Abrir en…» follows the mode: on a phone, no side panel and no window
  // A key alone (`payment_id`, an `EntityID`) is read by its name, asked once by key — the key
  // until it answers, and when nothing does. It used to stay the key: «P-0192…» for a payment.
  const named = useNameOf(entity.collection, typeof value === "string" ? value : "");
  const extra = editor === undefined ? {} : { editor };
  if (value === null || value === undefined || value === "")
    return <RelationValue name={null} {...extra} />;
  const summary = summarize(typeof value === "string" ? { id: value } : value, meta);
  return (
    <RelationValue
      {...relationOf(named === undefined ? summary : { ...summary, name: named })}
      onOpenIn={(to) => openIn(api, entity.ref(summary.id), to)}
      openTargets={targetsFor(api)}
      {...extra}
    />
  );
}
