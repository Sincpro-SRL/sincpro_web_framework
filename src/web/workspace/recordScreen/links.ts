"use client";

import { type Entity } from "@sincpro/client-framework";
import { type Expression } from "@sincpro/criteria";
import { type WorkspaceApi } from "@sincpro/web-composer";
import { useCounts } from "@sincpro/web-framework/react/useCounts";
import { type SmartLink } from "@sincpro/web-ui";

/**
 * A list of records related to this one, declared — Odoo's smart button: its icon and words, the
 * entity it lists and what keeps them (`where`, from the record), and the title its list opens
 * with. The screen counts it and opens it; the application writes no hook for it.
 *
 *     links={(pago) => [
 *       { icon: Receipt, label: "Sus pagos", list: pagos, title: pago.colegiado_nombre,
 *         where: { field: "colegiado_id", operator: "=", value: pago.colegiado_id } },
 *     ]}
 */
export type RelatedLink = {
  icon: SmartLink["icon"];
  label: string;
  list: Entity;
  where: Expression;
  /** Whose the list is: «María» of «Pagos · María». */
  title?: string;
};

function isRelated(one: SmartLink | RelatedLink): one is RelatedLink {
  return "list" in one;
}

/** What hangs off a screen as web-ui draws it: the related lists counted together, and opened. */
export function useSmartLinks(
  links: readonly (SmartLink | RelatedLink)[],
  open: WorkspaceApi["open"],
): SmartLink[] {
  const related = links.filter(isRelated);
  const counts = useCounts(related.map((one) => ({ entity: one.list, where: one.where })));
  return links.map((one) => {
    if (!isRelated(one)) return one;
    const count = counts[related.indexOf(one)];
    return {
      icon: one.icon,
      label: one.label,
      ...(count === null || count === undefined ? {} : { count }),
      onClick: () => open(one.list.listRef(one.where as never, one.title)),
    };
  });
}
