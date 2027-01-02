"use client";

import { useSummaryOf } from "@sincpro/client-framework/screens";
import type { AnyRecord } from "@sincpro/criteria";
import type { RelationTarget } from "@sincpro/web-framework/domains/relations/domain/target";
import type { RecordOpening } from "@sincpro/web-framework/domains/relations/services/opening";
import { UserChip } from "@sincpro/web-ui";

/** Whether what a field points at are people (or companies): `summary: { person: true }`. */
export function isPerson(target: Pick<RelationTarget, "summary"> | undefined): boolean {
  return target?.summary.person === true;
}

/**
 * A relation to a person, read: their face — the photo the record holds, else their initials —
 * and their name; pressed, the card that opens their record where the view says. With no place
 * to open it, the face and the name alone: a chip that leads nowhere is not a button.
 *
 * Context: pickers already chose a person by their face, but once chosen a record read them as
 * a plain link, so every application wrote its own chip. web-ui's `UserChip` is the same face
 * and name its audit and attachments draw. The photo comes with the record held beside the key;
 * a key alone (`EntityID`) is named by key and drawn with the initials.
 */
export function PersonValue({
  target,
  id,
  name,
  held,
  opening,
}: {
  target: RelationTarget;
  id: string;
  name: string;
  /** The related record, when the read brought it beside its key: its photo. */
  held?: AnyRecord | null | undefined;
  opening: RecordOpening | null;
}) {
  const summarize = useSummaryOf(target);
  const image =
    held === null || held === undefined || typeof held !== "object"
      ? null
      : summarize(held).image;
  return (
    <UserChip
      name={name}
      size="sm"
      src={image ?? undefined}
      onOpen={
        opening === null || id === ""
          ? undefined
          : () => opening.open(target.ref(id), opening.targets[0] ?? "page")
      }
    />
  );
}
