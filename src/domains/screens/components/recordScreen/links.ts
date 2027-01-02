"use client";

import type { CollectionDefinition } from "@sincpro/client-framework/collections";
import type { ListedEntity } from "@sincpro/client-framework/entities";
import { type CountAsked, useCounts } from "@sincpro/client-framework/react";
import { type AnyRecord, type Filter, readFilter } from "@sincpro/criteria";
import type { ResourceRef, WorkspaceApi } from "@sincpro/web-composer";
import type { SmartLink } from "@sincpro/web-ui";

/**
 * A list of records related to this one, declared — Odoo's smart button: its icon and words, the
 * entity it lists and what keeps them (`where`, from the record), and the title its list opens
 * with. The screen counts it and opens it; the application writes no hook for it.
 *
 *     links={(pago) => [
 *       { icon: Receipt, label: "Sus pagos", list: pagos, title: pago.colegiado_nombre,
 *         where: ["colegiado_id", "=", pago.colegiado_id] },
 *     ]}
 */
export type RelatedLink = {
  icon: SmartLink["icon"];
  label: string;
  list: ListedEntity;
  where: Filter;
  /** Whose the list is: «María» of «Pagos · María». */
  title?: string;
};

function isRelated(one: SmartLink | RelatedLink): one is RelatedLink {
  return "list" in one;
}

/** What hangs off a screen as web-ui draws it: the related lists counted together, and opened —
 *  one that `shows` says nothing here draws is its count alone. */
export function useSmartLinks(
  links: readonly (SmartLink | RelatedLink)[],
  open: WorkspaceApi["open"],
  shows: (ref: ResourceRef) => boolean,
): SmartLink[] {
  const related = links.filter(isRelated);
  // The button says a number, and not «at least»: how many there are is asked for whole.
  const asked: CountAsked[] = related.map(({ list, where }) => ({
    collection: list.collection as CollectionDefinition<AnyRecord>,
    criteria: { selection: readFilter(where), count: "exact" },
  }));
  const counts = useCounts(asked);
  return links.map((one) => {
    if (!isRelated(one)) return one;
    const list = one.list.listRef(one.where, one.title);
    return {
      icon: one.icon,
      label: one.label,
      count: counts[related.indexOf(one)]?.value,
      onClick: shows(list) ? () => open(list) : undefined,
    };
  });
}
