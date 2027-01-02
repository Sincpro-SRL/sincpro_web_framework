"use client";

import type {
  Asking,
  CollectionDefinition,
  MetaOf,
  RecordDefinition,
} from "@sincpro/client-framework";
import { askingOf } from "@sincpro/client-framework/collections";
import { type FieldName, knownModelOf, recordKeyOf } from "@sincpro/client-framework/fields";
import { useCollection, useGlobalContext, useLookup } from "@sincpro/client-framework/react";
import { excluding, useDefinition, useLatest } from "@sincpro/client-framework/screens";
import { type Criteria, nameOf } from "@sincpro/criteria";
import { frameworkCopy } from "@sincpro/web-framework/domains/common/entrypoints";
import { lookOf, type RecordLook } from "@sincpro/web-framework/domains/fields/entrypoints";
import { over } from "@sincpro/web-framework/domains/fields/entrypoints/internal";
import {
  type ChosenFrom,
  chosenFrom,
  type RelationTarget,
} from "@sincpro/web-framework/domains/relations/domain/target";
import { useNewChoices } from "@sincpro/web-framework/domains/relations/services/newChoices";
import {
  chooserScopeOf,
  useOpeningOf,
  useRecordOpening,
} from "@sincpro/web-framework/domains/relations/services/opening";
import {
  Dialog,
  IconButton,
  lazyComponent,
  type OpenTarget,
  Picker,
  Skeleton,
} from "@sincpro/web-ui";
import { TextSearch } from "lucide-react";
import { useRef, useState } from "react";

/** The list the built-in chooser holds, loaded when it opens: a list edits its cells with the
 *  controls a picker is one of, so a picker that imported it would be importing itself. */
const CollectionList = lazyComponent(
  () =>
    import("@sincpro/web-framework/domains/collections/components/CollectionList").then(
      (module) => module.CollectionList,
    ),
  () => <Skeleton rows={6} label={frameworkCopy().record.loading} />,
);

/**
 * What a picker of records says: the key, and its record when the choice brought it — what a line
 * keeps beside the key so its cell names the choice without asking again. `null` arrives only from
 * a field that may stay empty (`clearable`): a × beside the name, or the name erased and the field
 * left — the same door as every other control's, so a form that keeps what it hears is right.
 */
export type RecordChoice<T, MayBeEmpty extends boolean = false> = {
  /** It may be left with none: then `onChange` is told `null` too. */
  clearable?: MayBeEmpty;
  /** The key now chosen, and its record when the choice brought it. */
  onChange: (id: MayBeEmpty extends true ? string | null : string, chosen?: T) => void;
};

/** What a `<RecordPicker>` takes: what is chosen from, the key chosen, and how the rest is found. */
export type RecordPickerProps<T extends object, MayBeEmpty extends boolean = false> = {
  /** What is chosen from: rows, a source, a collection (`defineCollection`, `defineList`), or what a
   *  field points at. */
  from: ChosenFrom<T>;
  /** The structure of rows in hand, or of a source: a collection already defined says its own. */
  meta?: MetaOf<T> | undefined;
  /** How a choice looks (`RecordLook.option`). Without it, as what it is chosen from was presented. */
  look?: RecordLook<T> | undefined;
  /** Who stores one that is not there, for `create`. What a field points at says its own. */
  record?: RecordDefinition<T> | undefined;
  /** The chooser's columns. Without it, every scalar field. */
  columns?: readonly FieldName<T>[] | undefined;
  /** What the chooser is called. Without it, the structure's own name. */
  title?: string | undefined;
  /** A button beside the field that opens the chooser: the literal search, as a table. */
  browse?: boolean;
  /** Which records may be chosen at all, `["active", "=", true]`: applied under what is typed, by
   *  whoever has them. */
  criteria?: Asking<NoInfer<T>>;
  /** A first choice that is none of the records, answered as `""` — `true` says «Ninguno», a text
   *  is the screen's own word for it. */
  none?: boolean | string;
  /** Keys never offered — those already chosen elsewhere. Left out by whoever has them. */
  exclude?: readonly string[];
  /** The key chosen; `null`, none. */
  value?: string | null;
  /** Open the chosen record where the person asked. Inside a workspace, what a field points at
   *  opens by itself. */
  onOpen?: (id: string, to: OpenTarget) => void;
  /** Where it may open, the default first. Inside a workspace, the workspace's. */
  openTargets?: readonly OpenTarget[];
  /** Replace the chooser — the workspace's, or the built-in one. It gets what was typed, so
   *  the list opens on the same search. */
  onBrowseAll?: (query: string) => void;
  /** The built-in chooser even inside a workspace, and nothing created from here: where an answer
   *  arriving later would land somewhere else — a line that committed when the focus left it. */
  ownChooser?: boolean;
  /** Whether it offers to create who is not there: «Crear «Globex»», when the name alone makes the
   *  record, and «Crear y editar…», its form in the workspace. It does when somebody stores them,
   *  unless their look says no (`RecordLook.create`). */
  create?: boolean;
  /** What it says while nothing is chosen. */
  placeholder?: string;
  /** Shown, and not chosen from. */
  disabled?: boolean;
  /** Its name, where no `Field` around it says one. */
  "aria-label"?: string;
} & RecordChoice<T, MayBeEmpty>;

/**
 * A many2one: pick ONE record of a collection — web-ui's `Picker` fed by `useLookup`, with a way
 * into the whole set however big it is.
 *
 *     <RecordPicker from={[{ id: "bo", name: "Bolivia" }, …]} value={country} onChange={set} />
 *     <RecordPicker from={customers} value={id} onChange={set} />          ← a collection
 *     <RecordPicker from={tenants} none="Sin tenant" exclude={sharedWith} … />
 *
 * Context: two ways to choose, for two sizes. The picker opens on the first ten in the collection's
 * order, and what is typed is the structure's literal search, asked of whoever has the rows (`Picker
 * onSearch`): the record 123 455 of 200 000 is found by its name. The chosen one keeps its name
 * when it is not among the ten (`valueLabel`). For a question the ten cannot answer — two of the
 * same name, a column to compare — «Buscar más…» opens a chooser: the full list, searched, ordered
 * and paged by whoever has it, where clicking a row answers the field. A structure without a search
 * template is filtered where it is.
 *
 * Inside a workspace, what a field points at opens THERE (`RecordOpening`, which every view gives):
 * the chosen record opens where the workspace puts it, and «Buscar más…» is its own list opened to
 * choose — carrying the picker's cut, so it offers only what the picker would. The built-in chooser
 * is for a picker outside any workspace, for a collection with no place of its own, or where the
 * workspace's must not be used (`ownChooser`). `onOpen` / `onBrowseAll` replace either.
 *
 * `criteria` narrows what may be chosen — the contacts of the chosen customer — in the picker and in
 * its chooser alike; a new one starts the choices over. The chooser is ALWAYS one click away
 * (`browse`, on by default): web-ui's `Picker` offers «see all…» only while it holds rows it does
 * not draw, so with a short first page there was no way to the literal search.
 *
 * Who is not there is created without leaving the form (`create`): «Crear «Globex»» stores it from
 * what was typed when its name is enough, and «Crear y editar…» opens its form with the name
 * written; either way the field answers with it once it exists. It holds what narrows the picker
 * too — a contact created under the chosen customer is that customer's.
 *
 * A field that may stay empty says so with `clearable`: a × beside the chosen name, or the name
 * erased and the field left, and `onChange` hears `null`. `none` is another thing: an OPTION, the
 * first one, with a word of its own and `""` as its key, for a backend where none is a value too.
 *
 * What picks one of an entity's, with its name's places and the columns of its named list, is
 * `EntityPicker`: this one, told all of that.
 */
export function RecordPicker<T extends object, MayBeEmpty extends boolean = false>({
  from: given,
  meta: described,
  look: asked,
  record,
  value,
  onChange,
  clearable,
  onOpen,
  openTargets,
  onBrowseAll,
  ownChooser = false,
  create,
  criteria: offers,
  columns,
  title,
  browse = true,
  none,
  exclude,
  placeholder,
  disabled,
  "aria-label": ariaLabel,
}: RecordPickerProps<T, MayBeEmpty>) {
  // `RecordChoice` ties the two where the picker is written: one that may be left empty was given
  // an `onChange` that takes `null`, and only that one says it.
  const latest = useLatest(onChange as (id: string | null, chosen?: T) => void);
  const criteria = offers && askingOf<T>(offers);
  const answers = useRef(0);
  const say = (id: string | null, chosen?: T) => {
    answers.current += 1;
    latest.current(id, chosen);
  };
  const { from, target } = chosenFrom(given);
  const collection = useDefinition(from, { meta: described });
  const { metas } = useGlobalContext();
  const opening = useRecordOpening();
  const shown = useOpeningOf(target);
  const lookup = useLookup(collection, {
    criteria,
    ...(value === undefined || value === null ? {} : { value }),
    exclude,
  });
  const meta = knownModelOf(metas, target ?? collection);
  // The chooser opens after the picker read the structure: it excludes from its first page.
  const scope = excluding(criteria, exclude, meta);
  const person = collection.summary.person === true;
  const nothing =
    none === undefined || none === false || lookup.text !== ""
      ? []
      : [{ id: "", name: none === true ? frameworkCopy().picker.none : none }];
  const look = asked ?? lookOf<T>(target ?? collection);
  const { option } = look;
  const [choosing, setChoosing] = useState(false);
  const opens =
    onOpen ??
    (shown === null || target === undefined
      ? undefined
      : (id: string, to: OpenTarget) => shown.open(target.ref(id), to));
  const targets = openTargets ?? opening?.targets;
  const choose = ownChooser || target === undefined ? undefined : opening?.choose;
  /** The workspace's chooser answers a key, and so does a new one's form: its record is read before
   *  it is said, as the built-in one brings its row. Another choice made meanwhile is the one that
   *  stands. */
  const answered = (id: string) => {
    const mine = (answers.current += 1);
    void lookup.recordsOf([id]).then((records) => {
      if (mine === answers.current) say(id, records.get(id) as T | undefined);
    });
  };
  const always = collection.opening.criteria;
  const offered = chooserScopeOf(always, scope as Criteria | undefined);
  const creating = useNewChoices(
    {
      record: record ?? target?.record,
      target: target,
      meta,
      cut: chooserScopeOf(always, criteria as Criteria | undefined),
    },
    {
      lookup,
      isOffered: !ownChooser && (create ?? look.create ?? true),
      begin: () => {
        const mine = (answers.current += 1);
        return () => mine === answers.current;
      },
      onCreated: answered,
    },
  );
  const browseAll: (query: string) => void =
    onBrowseAll ??
    (choose === undefined
      ? () => setChoosing(true)
      : (query) =>
          choose(
            target as RelationTarget,
            answered,
            query,
            offered.selection,
            offered.archived,
          ));
  const picker = (
    <Picker
      items={[
        ...nothing,
        ...lookup.options.map((one) =>
          over(
            {
              id: one.id,
              name: one.label,
              ...(one.detail === undefined ? {} : { meta: one.detail, haystack: one.detail }),
              // A person or a company is chosen by their face: the photo, or their initials.
              ...(person ? { avatar: one.image ?? true } : {}),
            },
            // How a choice of these looks, over the default.
            option === undefined || one.record === undefined
              ? undefined
              : option(one.record as T),
          ),
        ),
      ]}
      value={value}
      valueLabel={
        lookup.chosen === undefined
          ? undefined
          : ((lookup.chosen.record === undefined || option === undefined
              ? undefined
              : option(lookup.chosen.record as T).name) ?? lookup.chosen.label)
      }
      onChange={(id) => {
        const one = lookup.options.find((choice) => choice.id === id);
        // One just created is not among them: its record is read before it is said.
        if (id !== null && id !== "" && one === undefined) answered(id);
        else say(id, one?.record as T | undefined);
      }}
      // Typed text is the literal search; the options are its answer, drawn whole.
      onSearch={lookup.searchable ? lookup.search : undefined}
      // «Loading» only before there is anything: refining keeps the ten on screen.
      loading={lookup.status === "loading" && lookup.options.length === 0}
      // No «load more»: ten, and past them the literal search or the chooser.
      clearable={clearable === true && disabled !== true}
      onOpen={opens === undefined || !value ? undefined : opens}
      openTargets={targets}
      onCreate={creating.store}
      onCreateAndEdit={creating.open}
      onBrowseAll={browseAll}
      placeholder={placeholder}
      disabled={disabled}
      aria-label={ariaLabel}
    />
  );
  return (
    <>
      {browse ? (
        <span className="flex min-w-0 items-start gap-1">
          <span className="min-w-0 flex-1">{picker}</span>
          <IconButton
            icon={TextSearch}
            label={frameworkCopy().picker.browse}
            onClick={() => browseAll(lookup.text)}
            disabled={disabled}
          />
        </span>
      ) : (
        picker
      )}
      {choosing ? (
        <Chooser
          of={collection}
          look={look}
          title={title}
          columns={columns}
          criteria={scope}
          onChoose={(id, row) => {
            say(id, row);
            setChoosing(false);
          }}
          onClose={() => setChoosing(false)}
        />
      ) : null}
    </>
  );
}

/** The whole set in a window, as a table: literal search and pages, a row answers the field. */
function Chooser<T extends object>({
  of,
  look,
  title,
  columns,
  criteria,
  onChoose,
  onClose,
}: {
  of: CollectionDefinition<T>;
  look: RecordLook<T>;
  title: string | undefined;
  columns: readonly FieldName<T>[] | undefined;
  criteria: Criteria<T> | undefined;
  onChoose: (id: string, row: T) => void;
  onClose: () => void;
}) {
  const collection = useCollection(of, { pageSize: 20, criteria });
  return (
    <Dialog
      open
      width="lg"
      title={
        title ??
        (nameOf(collection.meta, collection.locale) ||
          (of.name ?? frameworkCopy().picker.browse))
      }
      onClose={onClose}
    >
      <CollectionList
        collection={collection}
        look={look}
        embedded
        // The whole set to choose from is searched with the bar and its builder, like any list.
        columns={columns}
        onChoose={(row) => onChoose(recordKeyOf(collection.meta ?? of, row), row)}
      />
    </Dialog>
  );
}
