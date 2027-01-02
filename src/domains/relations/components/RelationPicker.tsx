"use client";

import type { AnyRecord } from "@sincpro/criteria";
import {
  type RecordChoice,
  RecordPicker,
} from "@sincpro/web-framework/domains/relations/components/RecordPicker";
import type { ChosenFrom } from "@sincpro/web-framework/domains/relations/domain/target";

/** What a `<RelationPicker>` takes: what a field points at, and the key it holds. */
export type RelationPickerProps<MayBeEmpty extends boolean = false> = {
  /** What the field points at, or what it is chosen from. */
  from: ChosenFrom;
  /** The key it holds; `null`, none. */
  value: string | null;
  /** What the field is called. */
  label: string;
  /** The built-in chooser even inside a workspace, as `RecordPicker`'s. */
  ownChooser?: boolean;
  /** No `Field` names it (a cell): it carries `label` itself — as `FieldControl.standalone`. */
  standalone?: boolean;
} & RecordChoice<AnyRecord, MayBeEmpty>;

/**
 * A many2one's control: the picker of what it points at — the literal search, the first ten,
 * «Buscar más…» — opening the chosen one where the view says.
 *
 * Context: shared by a record's field and a line. Where it opens is `RecordPicker`'s — the
 * workspace's when there is one. Inside a line the lines editor gives an opening without the
 * workspace's chooser (`RecordLinesEditor`), so «Buscar más…» is the picker's own there;
 * `ownChooser` asks for it anywhere else.
 */
export function RelationPicker<MayBeEmpty extends boolean = false>({
  from,
  value,
  label,
  ownChooser = false,
  standalone = false,
  ...choice
}: RelationPickerProps<MayBeEmpty>) {
  return (
    <RecordPicker<AnyRecord, MayBeEmpty>
      from={from as ChosenFrom<AnyRecord>}
      value={value}
      {...choice}
      // «Buscar más…» is an option of the picker already: no second button beside it.
      browse={false}
      ownChooser={ownChooser}
      aria-label={standalone ? label : undefined}
    />
  );
}
