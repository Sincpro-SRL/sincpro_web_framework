"use client";

import type { RecordsWith } from "@sincpro/client-framework";
import type { AnyRecord } from "@sincpro/criteria";
import {
  EntityPicker,
  type RecordChoice,
} from "@sincpro/web-framework/domains/relations/components/EntityPicker";

/** What a `<RelationPicker>` takes: the entity a field points at, and the key it holds. */
export type RelationPickerProps<MayBeEmpty extends boolean = false> = {
  /** The entity the field points at. */
  target: RecordsWith<"search">;
  /** The key it holds; `null`, none. */
  value: string | null;
  /** What the field is called. */
  label: string;
  /** The built-in chooser even inside a workspace, as `EntityPicker`'s. */
  ownChooser?: boolean;
  /** No `Field` names it (a cell): it carries `label` itself — as `FieldControl.standalone`. */
  standalone?: boolean;
} & RecordChoice<AnyRecord, MayBeEmpty>;

/**
 * A many2one's control: the picker of the entity it points at — the server's literal search,
 * the first ten, «Buscar más…» — opening the chosen one where the view says.
 *
 * Context: shared by a record's field and a line. Where it opens is `EntityPicker`'s — the
 * workspace's when there is one. Inside a line the lines editor gives an opening without the
 * workspace's chooser (`RecordLinesEditor`), so «Buscar más…» is the picker's own there;
 * `ownChooser` asks for it anywhere else.
 */
export function RelationPicker<MayBeEmpty extends boolean = false>({
  target,
  value,
  label,
  ownChooser = false,
  standalone = false,
  ...choice
}: RelationPickerProps<MayBeEmpty>) {
  // Opening the chosen record and «Buscar más…» are the workspace's when there is one: the
  // picker reads it (`RecordOpening`); a line keeps its own chooser.
  return (
    <EntityPicker<AnyRecord, MayBeEmpty>
      entity={target}
      value={value}
      {...choice}
      // «Buscar más…» is an option of the picker already: no second button beside it.
      browse={false}
      ownChooser={ownChooser}
      aria-label={standalone ? label : undefined}
    />
  );
}
