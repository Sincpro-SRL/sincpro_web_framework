"use client";

import type { Asking, MetaOf, RecordDefinition, Selection } from "@sincpro/client-framework";
import { askingOf, keysOf } from "@sincpro/client-framework/collections";
import { keyFieldOf, knownModelOf } from "@sincpro/client-framework/fields";
import { useGlobalContext, useLookup } from "@sincpro/client-framework/react";
import type { LookupOption } from "@sincpro/client-framework/records";
import {
  BATCH_LIMIT,
  excluding,
  useDefinition,
  useLatest,
} from "@sincpro/client-framework/screens";
import type { AnyRecord, Criteria } from "@sincpro/criteria";
import { lookOf, type RecordLook } from "@sincpro/web-framework/domains/fields/entrypoints";
import {
  type ChosenFrom,
  chosenFrom,
  type RelationTarget,
} from "@sincpro/web-framework/domains/relations/domain/target";
import { refusalNotice } from "@sincpro/web-framework/domains/relations/services/choices";
import { useNewChoices } from "@sincpro/web-framework/domains/relations/services/newChoices";
import {
  chooserScopeOf,
  useOpeningOf,
  useRecordOpening,
} from "@sincpro/web-framework/domains/relations/services/opening";
import { type OpenTarget, type TagOption, TagsField, useToastIfAny } from "@sincpro/web-ui";

/** What a `<RecordTags>` takes: what is chosen from, and the keys chosen. */
export type RecordTagsProps<T extends object> = {
  /** What is chosen from: rows, a source, a collection (`defineCollection`, `defineList`), or what a
   *  field points at. */
  from: ChosenFrom<T>;
  /** The structure of rows in hand, or of a source: a collection already defined says its own. */
  meta?: MetaOf<T> | undefined;
  /** How a choice looks (`RecordLook.option`). Without it, as what it is chosen from was presented. */
  look?: RecordLook<T> | undefined;
  /** Who stores one that is not there, for `create`. What a field points at says its own. */
  record?: RecordDefinition<T> | undefined;
  /** The keys chosen, in the order they were added — what the backend stores. */
  value: readonly string[];
  /** The keys now chosen, and the records in hand among them, each by its key. */
  onChange: (next: string[], chosen: ReadonlyMap<string, T>) => void;
  /** Which records may be put at all, `["active", "=", true]`: applied under what is typed, by whoever
   *  has them. */
  criteria?: Asking<NoInfer<T>>;
  /** Open the record behind a chip. Inside a workspace, what a field points at opens by itself. */
  onOpen?: (id: string, to: OpenTarget) => void;
  /** Where the record behind a chip opens: a look (`peek`) by default. */
  openTarget?: OpenTarget;
  /** «Buscar más…»: the list that adds several at once, opened on what was typed. */
  onBrowseAll?: (query: string) => void;
  /** Whether it offers to create who is not there from its name: a contact's labels. Only where the
   *  screen or their look (`RecordLook.create`) says so: `Enter` takes the first row of a many2many,
   *  and nobody writes a person into the system by a slip of a key. */
  create?: boolean;
  /** What it says while nothing is chosen. */
  placeholder?: string;
  /** Shown, and not chosen from. */
  disabled?: boolean;
  /** Its name, where no `Field` around it says one. */
  "aria-label"?: string;
};

/**
 * A many2many: put SEVERAL records of a collection on this one — the followers of an invoice,
 * the products of a promotion — as web-ui's `TagsField` chips, fed by `useLookup`.
 *
 * Context: the same literal search as a many2one, for N. The field opens on the first ten in
 * the collection's order, and what is typed is asked of whoever has them (`TagsField onSearch`): a
 * product among three thousand is found by its code though no chip shows it. The chosen never
 * come back as options, and they keep their names wherever they lie — remembered, or asked
 * once by their keys. A person or a company (`summary: { person: true }`) is chosen by their face.
 *
 * Inside a workspace, opening a chip and «Buscar más…» are the workspace's (`RecordOpening`),
 * as for a many2one: a chip opens where the workspace puts it, and «Buscar más…» is
 * their list opened to choose SEVERAL (`chooseMany`), offering neither what `criteria` leaves
 * out nor the chips already on — what was ticked there, or every record it matches («Elegir los
 * 37 que coinciden»), is added, at most `BATCH_LIMIT` at once (past it nothing is added and a
 * notice says why). A workspace that cannot choose several adds the one answered (`choose`).
 * `onOpen` / `onBrowseAll` replace either. Without a workspace a chip is a value.
 *
 * With `create`, who is not there is created from its name when that is enough.
 *
 * `onChange` says the keys, and beside them the records in hand by their key — what a screen that
 * keeps a name beside each key needs, as `RecordPicker` says its one record. By key and not as a
 * second list: the record of a chip that was saved long ago may still be on its way, and a list
 * without it would put every name after it on the wrong key.
 *
 *     <RecordTags from={people} value={followers} onChange={setFollowers} />
 *     <RecordTags from={people} value={keys} onChange={(next, chosen) =>
 *       save(next.map((id) => ({ id, name: chosen.get(id)?.name ?? id })))} />
 */
export function RecordTags<T extends object>({
  from: given,
  meta: described,
  look: asked,
  record,
  value,
  onChange,
  criteria: offers,
  onOpen,
  openTarget,
  onBrowseAll,
  create,
  placeholder,
  disabled,
  "aria-label": ariaLabel,
}: RecordTagsProps<T>) {
  const criteria = offers && askingOf<T>(offers);
  const { metas, operations } = useGlobalContext();
  const opening = useRecordOpening();
  const toast = useToastIfAny();
  const { from, target } = chosenFrom(given);
  const collection = useDefinition(from, { meta: described });
  const known = () => knownModelOf(metas, target ?? collection);
  const shown = useOpeningOf(target);
  // «Buscar más…» answers after the chooser closes: it adds to the chips on screen THEN, and
  // tells the screen as it is THEN.
  const now = useLatest({ value, onChange });
  const opens =
    onOpen ??
    (shown === null || target === undefined
      ? undefined
      : (id: string, to: OpenTarget) => shown.open(target.ref(id), to));
  /** Added after the chips on screen THEN, each once, in the order they came. A chooser answers
   *  keys: their records are read before they are said, the read their chips' names needed anyway. */
  const add = async (keys: readonly string[]) => {
    const records = new Map<string, AnyRecord>();
    const asked = new Set<string>();
    // Another may be chosen while these are read: the record of every one that is said, too.
    for (;;) {
      const missing = [...now.current.value, ...keys].filter((key) => !asked.has(key));
      if (missing.length === 0) break;
      for (const key of missing) asked.add(key);
      for (const [key, one] of await lookup.recordsOf(missing)) records.set(key, one);
    }
    const { value: chosen, onChange: say } = now.current;
    const fresh = keys.filter((key) => !chosen.includes(key));
    if (fresh.length > 0) say([...chosen, ...fresh], records as ReadonlyMap<string, T>);
  };
  /** The keys of what a chooser of several answered — in hand, or read once with a ceiling. */
  const addChosen = (selection: Selection) => {
    keysOf(collection, selection as Selection<T>, {
      operations,
      identity: keyFieldOf(known() ?? collection),
      limit: BATCH_LIMIT,
    }).then(add, (failure: unknown) => toast?.show(refusalNotice(failure)));
  };
  const always = collection.opening.criteria;
  const scope = () =>
    chooserScopeOf(always, excluding(criteria, value, known()) as Criteria | undefined);
  const { choose, chooseMany } = opening ?? {};
  const at = target as RelationTarget | undefined;
  const browseAll =
    onBrowseAll ??
    (at === undefined
      ? undefined
      : chooseMany !== undefined
        ? (query: string) => {
            const offered = scope();
            chooseMany(at, addChosen, query, offered.selection, offered.archived);
          }
        : choose === undefined
          ? undefined
          : (query: string) => {
              const offered = scope();
              choose(at, (id) => void add([id]), query, offered.selection, offered.archived);
            });
  const lookup = useLookup(collection, { criteria, values: value });
  const look = asked ?? lookOf<T>(target ?? collection);
  const creating = useNewChoices(
    {
      record: record ?? target?.record,
      target: at,
      meta: known(),
      cut: chooserScopeOf(always, criteria as Criteria | undefined),
    },
    {
      lookup,
      isOffered: create ?? look.create ?? false,
      // One more takes nothing from the others.
      begin: () => () => true,
      onCreated: (id) => void add([id]),
    },
  );
  const person = collection.summary.person === true;
  const { option } = look;
  // A chip says a name and shows a face; the list under it also the datum that tells two apart
  // (web-ui 1.5 `TagOption.meta`, never on the chip). Of how a choice looks, those
  // three — as text: a tag option is plain.
  const asTag = (one: LookupOption): TagOption => {
    const own =
      option === undefined || one.record === undefined ? {} : option(one.record as T);
    const avatar = own.avatar ?? (person ? (one.image ?? true) : undefined);
    const detail = typeof own.meta === "string" ? own.meta : one.detail;
    return {
      value: one.id,
      label: own.name ?? one.label,
      avatar,
      ...(detail === undefined || detail === "" ? {} : { meta: detail }),
    };
  };
  const offered = new Set(lookup.options.map((one) => one.id));
  // The chosen ride along for their labels; the field never offers them again.
  const options = [
    ...lookup.options.map(asTag),
    ...lookup.chosenAll.filter((one) => !offered.has(one.id)).map(asTag),
  ];
  /** Chosen or taken off here: every record is one the field is showing, but one just created. */
  const change = (next: string[]) => {
    const records = new Map<string, T>();
    for (const one of [...lookup.options, ...lookup.chosenAll])
      if (one.record !== undefined && next.includes(one.id))
        records.set(one.id, one.record as T);
    const created = next.filter((id) => !records.has(id) && !value.includes(id));
    if (created.length > 0) void add(created);
    else onChange(next, records);
  };
  return (
    <TagsField
      value={value}
      onChange={change}
      options={options}
      onSearch={lookup.searchable ? lookup.search : undefined}
      onOpen={opens}
      openTarget={openTarget}
      onCreate={creating.store}
      onBrowseAll={browseAll}
      placeholder={placeholder}
      disabled={disabled}
      aria-label={ariaLabel}
    />
  );
}
