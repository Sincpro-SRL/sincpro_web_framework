"use client";

import type { Entity } from "@sincpro/client-framework";
import { type AnyRecord, type Criteria, nameOf } from "@sincpro/criteria";
import { frameworkCopy } from "@sincpro/web-framework/core/copy";
import type { FieldName } from "@sincpro/web-framework/core/fieldPlace";
import { recordKeyOf } from "@sincpro/web-framework/core/identity";
import { isList, type ListDefinition, namedListOf } from "@sincpro/web-framework/core/list";
import { knownModelOf } from "@sincpro/web-framework/core/models";
import { useGlobalContext } from "@sincpro/web-framework/react/globalContext";
import { useLatest } from "@sincpro/web-framework/react/useLatest";
import { useListing } from "@sincpro/web-framework/react/useListing";
import { excluding, useLookup } from "@sincpro/web-framework/react/useLookup";
import { useNewChoices } from "@sincpro/web-framework/web/entity/newChoices";
import {
  chooserScopeOf,
  useOpeningOf,
  useRecordOpening,
} from "@sincpro/web-framework/web/entity/opening";
import { over, presentationOf } from "@sincpro/web-framework/web/entity/presentation";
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
const EntityList = lazyComponent(
  () =>
    import("@sincpro/web-framework/web/list/EntityList").then((module) => module.EntityList),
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

/**
 * What an `<EntityPicker>` takes: what is chosen from, the key chosen, and how the rest is
 * found.
 */
export type EntityPickerProps<T extends AnyRecord, MayBeEmpty extends boolean = false> = {
  /** What is chosen from: an entity, or a named list of it (its cut, columns and title). */
  entity: Entity<T> | ListDefinition<T>;
  /** The chooser's columns. Without it, the named list's, or every scalar field. */
  columns?: readonly FieldName<T>[];
  /** A button beside the field that opens the chooser: the server's literal search, as a table. */
  browse?: boolean;
  /** Which records may be chosen at all: applied by the server under what is typed. */
  criteria?: Criteria<T>;
  /** A first choice that is none of the records, answered as `""` — `true` says «Ninguno», a text
   *  is the screen's own word for it. */
  none?: boolean | string;
  /** Keys never offered — those already chosen elsewhere. Left out by the server. */
  exclude?: readonly string[];
  /** The key chosen; `null`, none. */
  value?: string | null;
  /** Open the chosen record where the person asked — in composer,
   *  `(id, to) => openIn(api, entity.ref(id), to)`. */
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
   *  record, and «Crear y editar…», its form in the workspace. It does for an entity whose list
   *  offers «Nuevo», unless the entity says no (`presented(entity, { create: false })`). */
  create?: boolean;
  /** What it says while nothing is chosen. */
  placeholder?: string;
  /** Shown, and not chosen from. */
  disabled?: boolean;
  /** Its name, where no `Field` around it says one. */
  "aria-label"?: string;
} & RecordChoice<T, MayBeEmpty>;

/**
 * A many2one: pick ONE record of an entity — web-ui's `Picker` fed by `useLookup`, with a way
 * into the whole set however big it is.
 *
 * Context: two ways to choose, for two sizes. The picker opens on the first ten in the entity's
 * order, and what is typed is the entity's literal search, asked of the SERVER (`Picker
 * onSearch`): the record 123 455 of 200 000 is found by its name. The chosen one keeps its name
 * when it is not among the ten (`valueLabel`). For a question the ten cannot answer — two of the
 * same name, a column to compare — «Buscar más…» opens a chooser: the entity's full list,
 * searched, ordered and paged by the server, where clicking a row answers the field. An entity
 * without a search template is filtered where it is.
 *
 * Inside a workspace, «open» and the chooser ARE the workspace's (`RecordOpening`, which
 * `entityView` gives every view): the chosen record opens where the workspace puts it, and
 * «Buscar más…» is the entity's own list opened to choose — carrying the picker's cut, so it
 * offers only what the picker would. A picker written by hand used to open web-ui's `Dialog`
 * there unless the screen remembered to pass `onBrowseAll`. The built-in chooser is for a
 * picker outside any workspace, or where the workspace's must not be used (`ownChooser`).
 * `onOpen` / `onBrowseAll` still replace either.
 *
 * `criteria` narrows what may be chosen — the contacts of the chosen customer — in the picker
 * and in its chooser alike; the server applies it, and a new one starts the choices over. A
 * named list (`defineList`) does the same declared once: «active customers» brings its cut, its
 * columns and its title to the chooser.
 *
 * The chooser is ALWAYS one click away (`browse`, on by default): web-ui's `Picker` offers
 * «see all…» only while it holds rows it does not draw, so with a short first page there was no
 * way to the server's literal search. The chooser is a table — the columns the list declares,
 * or `columns` — searched by the entity's literal search on the server.
 *
 * Who is not there is created without leaving the form (`create`): «Crear «Globex»» stores it from
 * what was typed when its name is enough, and «Crear y editar…» opens its form with the name
 * written; either way the field answers with it once it exists. It holds what narrows the picker
 * too — a contact created under the chosen customer is that customer's.
 *
 * A field that may stay empty says so with `clearable`: a × beside the chosen name, or the name
 * erased and the field left, and `onChange` hears `null`. `none` is another thing: an OPTION, the
 * first one, with a word of its own («Sin tenant») and `""` as its key, for a backend where none is
 * a value too. `exclude` leaves keys out of the choices — the
 * tenants a project is already shared with —, in the picker and its chooser, and the SERVER
 * leaves them out (`useLookup exclude`).
 *
 *     <EntityPicker entity={customers} value={id} onChange={set} />
 *     <EntityPicker entity={activeCustomers} columns={["name", "tax_id", "city"]} … />
 *     <EntityPicker entity={tenants} none="Sin tenant" exclude={sharedWith} … />
 */
export function EntityPicker<T extends AnyRecord, MayBeEmpty extends boolean = false>({
  entity,
  value,
  onChange,
  clearable,
  onOpen,
  openTargets,
  onBrowseAll,
  ownChooser = false,
  create,
  criteria,
  columns,
  browse = true,
  none,
  exclude,
  placeholder,
  disabled,
  "aria-label": ariaLabel,
}: EntityPickerProps<T, MayBeEmpty>) {
  // `RecordChoice` ties the two where the picker is written: one that may be left empty was given
  // an `onChange` that takes `null`, and only that one says it.
  const latest = useLatest(onChange as (id: string | null, chosen?: T) => void);
  const answers = useRef(0);
  const say = (id: string | null, chosen?: T) => {
    answers.current += 1;
    latest.current(id, chosen);
  };
  const base = isList(entity) ? entity.entity : entity;
  const { metas } = useGlobalContext();
  const opening = useRecordOpening();
  const shown = useOpeningOf(base);
  const lookup = useLookup(entity, {
    criteria,
    ...(value === undefined || value === null ? {} : { value }),
    exclude,
  });
  // The chooser opens after the picker read the definition: it excludes from its first page.
  const scope = excluding(criteria, exclude, knownModelOf(metas, base));
  const person = base.summary.person === true;
  const nothing =
    none === undefined || none === false || lookup.text !== ""
      ? []
      : [{ id: "", name: none === true ? frameworkCopy().picker.none : none }];
  const look = presentationOf(entity).option;
  const [choosing, setChoosing] = useState(false);
  const opens =
    onOpen ??
    (shown === null
      ? undefined
      : (id: string, to: OpenTarget) => shown.open(base.ref(id), to));
  const targets = openTargets ?? opening?.targets;
  const choose = ownChooser ? undefined : opening?.choose;
  /** The workspace's chooser answers a key, and so does a new one's form: its record is read before
   *  it is said, as the built-in one brings its row. Another choice made meanwhile is the one that
   *  stands. */
  const answered = (id: string) => {
    const mine = (answers.current += 1);
    void lookup.recordsOf([id]).then((records) => {
      if (mine === answers.current) say(id, records.get(id) as T | undefined);
    });
  };
  const creating = useNewChoices(entity, {
    criteria,
    lookup,
    isOffered: ownChooser ? false : create,
    byDefault: true,
    begin: () => {
      const mine = (answers.current += 1);
      return () => mine === answers.current;
    },
    onCreated: answered,
  });
  const browseAll: (query: string) => void =
    onBrowseAll ??
    (choose === undefined
      ? () => setChoosing(true)
      : (query) => {
          const offered = chooserScopeOf(entity, scope);
          choose(
            base,
            answered,
            query,
            offered.selection,
            offered.archived,
            namedListOf(entity),
          );
        });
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
            // The entity's own look of a choice, over the default (`presented`).
            look === undefined || one.record === undefined
              ? undefined
              : look(one.record as T),
          ),
        ),
      ]}
      value={value}
      valueLabel={
        lookup.chosen === undefined
          ? undefined
          : ((lookup.chosen.record === undefined || look === undefined
              ? undefined
              : look(lookup.chosen.record as T).name) ?? lookup.chosen.label)
      }
      onChange={(id) => {
        const one = lookup.options.find((option) => option.id === id);
        // One just created is not among them: its record is read before it is said.
        if (id !== null && id !== "" && one === undefined) answered(id);
        else say(id, one?.record as T | undefined);
      }}
      // Typed text is the server's literal search; the options are its answer, drawn whole.
      onSearch={lookup.searchable ? lookup.search : undefined}
      // «Loading» only before there is anything: refining keeps the ten on screen.
      loading={lookup.loading && lookup.options.length === 0}
      // No «load more»: ten, and past them the server's search or the chooser.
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
          entity={entity}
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

/** The whole set in a window, as a table: literal search and pages on the server, a row
 *  answers the field. */
function Chooser<T extends AnyRecord>({
  entity,
  columns,
  criteria,
  onChoose,
  onClose,
}: {
  entity: Entity<T> | ListDefinition<T>;
  columns?: readonly FieldName<T>[];
  criteria?: Criteria<T>;
  onChoose: (id: string, row: T) => void;
  onClose: () => void;
}) {
  const listing = useListing(entity, {
    pageSize: 20,
    criteria,
  });
  return (
    <Dialog
      open
      width="lg"
      title={
        (isList(entity) ? entity.title : nameOf(listing.meta, listing.locale)) ||
        listing.entity.kind
      }
      onClose={onClose}
    >
      <EntityList
        listing={listing}
        embedded
        // The whole set to choose from is searched with the bar and its builder, like any list.
        columns={columns}
        onOpen={(row) => onChoose(recordKeyOf(listing.meta, row), row)}
      />
    </Dialog>
  );
}
