"use client";

import { relatedOf, textOf } from "@sincpro/client-framework";
import {
  fieldMetaOf,
  type FieldName,
  holdsRichText,
  isKeyValue,
  type RelationField,
  relationFieldOf,
  valueAt,
  viewOf,
} from "@sincpro/client-framework/fields";
import { lineIdentityOf, lineKey } from "@sincpro/client-framework/records";
import { useGlobalContextIfAny } from "@sincpro/client-framework/screens";
import { type AnyRecord, describeRows, type Meta } from "@sincpro/criteria";
import { columnsOf } from "@sincpro/web-framework/domains/collections/entrypoints";
import { frameworkCopy } from "@sincpro/web-framework/domains/common/entrypoints";
import {
  type ChoiceTones,
  lookOf,
  type PartLook,
  type RecordLook,
  RichTextFact,
  tonesOver,
} from "@sincpro/web-framework/domains/fields/entrypoints";
import { partLookOf } from "@sincpro/web-framework/domains/fields/entrypoints/internal";
import { PointedRecord } from "@sincpro/web-framework/domains/records/components/PointedRecord";
import {
  targetFor,
  useTarget,
} from "@sincpro/web-framework/domains/relations/entrypoints/internal";
import { type DockAction, List, type RowAction, type SheetField } from "@sincpro/web-ui";
import { type ReactNode, useState } from "react";

/**
 * The parts of ONE record, from the model.
 *
 * Context: `Record.*` in web-ui is a tree of slots — `Record.Facts` must be written as a child
 * of `Record.Paper`, not hidden inside a component of ours, or the record does not find it.
 * So these are not components that wrap `Record`: they are the PROPS of its slots, built from
 * the model, and the screen keeps writing the tree:
 *
 *     <Record.Paper>
 *       <Record.Facts fields={factsOf(record, meta, ["number", "customer", "due"])} />
 *       <Record.Facts fields={factsOf(pago, meta, ["recibo.numero", "recibo.concepto"])} />
 *       <Record.Pages>
 *         <Record.Page id="lines" label={labelOf(meta, "lines")} count={countOf(record, "lines")}>
 *           <RecordLines record={record} meta={meta} name="lines" />
 *         </Record.Page>
 *       </Record.Pages>
 *     </Record.Paper>
 */

const EMPTY = "—";

/**
 * A record's fields as `Record.Facts` takes them: each one's word and its value as text, a link
 * when it points at a record. The props of a slot, never a component around it: web-ui finds
 * its slots by type.
 */
export function factsOf<T extends object>(
  record: T,
  meta: Meta | null | undefined,
  names: readonly string[],
  options: {
    locale?: string | undefined;
    cells?: Readonly<Partial<Record<string, (record: T) => ReactNode>>>;
  } = {},
): SheetField[] {
  return names.map((name) => {
    const view = viewOf(meta, name, options.locale);
    const own = options.cells?.[name];
    const relation = relationFieldOf(meta, name);
    return {
      label: view.label,
      value: own ? (
        own(record)
      ) : holdsRichText(fieldMetaOf(meta, name)) ? (
        <RichTextFact value={valueAt(meta, record, name)} />
      ) : relation !== undefined && !relation.many ? (
        <RelationFact
          record={record}
          meta={meta}
          name={name}
          relation={relation}
          locale={options.locale}
        />
      ) : (
        // A field of an embedded value is named by its path: `recibo.numero`.
        (textOf(meta, name, valueAt(meta, record, name), options.locale) ?? EMPTY)
      ),
      hint: view.help,
      ...(name === meta?.identity ? { mono: true } : {}),
    };
  });
}

/**
 * A many2one read as a fact: the record it points at, as a link that opens it where the view says
 * — when the application declared what it points at. Otherwise it is the text it always was.
 *
 * Context: a fact a person read as «Globex Bolivia» led nowhere, so an application wrote its own
 * link for «this payment's member», or misused a smart button for it. A component inside the
 * fact's VALUE is fine: what web-ui finds by type are the slots, never their content.
 */
function RelationFact({
  record,
  meta,
  name,
  relation: { key, relation, target: aggregate, held },
  locale,
}: {
  record: object;
  meta: Meta | null | undefined;
  name: string;
  relation: RelationField;
  locale: string | undefined;
}) {
  const target = useTarget(aggregate);
  const id = valueAt(meta, record, key);
  if (target === undefined || !isKeyValue(id))
    return <>{textOf(meta, name, valueAt(meta, record, name), locale) ?? EMPTY}</>;
  return (
    <PointedRecord
      from={target}
      id={String(id)}
      meta={meta}
      locale={locale}
      relation={relation}
      held={valueAt(meta, record, relation)}
      isHeld={held}
    />
  );
}

/** How many records a relation of this record holds — the TOTAL, not the page it brought. */
export function countOf(record: object, name: string): number {
  return relatedOf(valueAt(null, record, name)).count.value;
}

/**
 * How the rows of `name` look, layer over layer: as what the relation points at was presented (when
 * the application declared it), the parts the record's own look says (`RecordLook.parts`), and what
 * the screen passes — each over the one before, so a screen changes one colour and keeps the rest.
 *
 * The record's look is the one given, over the one of what the application declared for it.
 */
export function usePartLook<T extends object>(
  meta: Meta | null | undefined,
  name: string,
  own: {
    look?: RecordLook<AnyRecord> | undefined;
    columns?: readonly string[] | undefined;
    tones?: ChoiceTones<T> | undefined;
  },
): PartLook<T> {
  const framework = useGlobalContextIfAny();
  const lookFor = (target: string | undefined) =>
    target === undefined || target === "" || framework === null
      ? {}
      : lookOf(targetFor(framework, target));
  const declared = partLookOf(lookFor(meta?.aggregate), name);
  const said = partLookOf(own.look ?? {}, name);
  const relation = relationFieldOf(meta, name);
  const itself = lookFor(relation?.many === true ? relation.target : undefined);
  return {
    columns: (own.columns ??
      said.columns ??
      declared.columns ??
      itself.columns) as PartLook<T>["columns"],
    tones: tonesOver<T>(itself.tones, declared.tones, said.tones, own.tones),
  };
}

/**
 * What a `<RecordLines>` takes: the record, which of its relations, and how its parts are
 * drawn.
 */
export type RecordLinesProps<T extends object = AnyRecord> = {
  /** The record they are parts of. */
  record: object;
  /** Its model. */
  meta: Meta | null | undefined;
  /** Which of its relations. */
  name: string;
  /** How the record looks, whose `parts` say how these rows do: over what was declared for it. */
  look?: RecordLook<AnyRecord> | undefined;
  /** The fields of a part shown, in this order. Without it, the ones declared for them
   *  (`RecordLook.parts`), or the structure's. */
  columns?: readonly FieldName<T>[];
  /** The cells that are not plain text, by field name. */
  cells?: Readonly<Partial<Record<FieldName<T>, (row: T) => ReactNode>>>;
  /** The colour of each value of a choice of a row, over what the entities declared. */
  tones?: ChoiceTones<T> | undefined;
  /** The language its words are read in (`"es"`). */
  locale?: string | undefined;
  /** A part was pressed. */
  onOpen?: (row: T) => void;
  /** What a row's part can be acted on with — a Command of the record. */
  rowActions?: (row: T) => readonly RowAction[];
  /** What is done to several parts at once; giving it makes the parts choosable. Handed the
   *  chosen parts, and `clear` to drop the choice once done. */
  selectionActions?: (chosen: readonly T[], clear: () => void) => readonly DockAction[];
};

/**
 * A one2many / many2many of the record, as an embedded list.
 *
 * Its columns come from the relation's own definition when the server expanded it, and are
 * read off the rows otherwise. When the record brought only one page of them, it says so —
 * «se muestran 50 de 1000» — instead of drawing 50 as if they were all.
 *
 * A choice of a row — a run's state, a member's role — is a tag in the colour declared ONCE
 * in the record's look (`{ parts: { runs: { tones } } }`); `tones` here
 * changes it for this screen, value by value.
 *
 * `rowActions` acts on a part from its row — a group's member, a project's share — with a
 * Command of the record (`useCommand(projects, "unshareProject")`): the parts have no route of
 * their own, so what removes one is the record's, and the screen names it.
 *
 *     <RecordLines record={project} meta={meta} name="shares"
 *       rowActions={(share) => [{ id: "unshare", label: "Quitar", icon: X, tone: "danger",
 *         onSelect: () => unshare.run(project.id, { tenant_id: share.tenant_id }) }]} />
 *
 * `selectionActions` acts on SEVERAL: the parts get ticks, and what is done to the chosen ones
 * is web-ui's dock — in the collection's line in the traditional style, floating in the modern
 * one, where it takes the record's place while parts are chosen. It is handed the chosen parts
 * and a way to clear the choice once done.
 *
 *     selectionActions={(chosen, clear) => [{ id: "unshare", label: `Quitar ${chosen.length}`,
 *       icon: X, onSelect: () => { void unshareAll(chosen); clear(); } }]}
 */
export function RecordLines<T extends object = AnyRecord>({
  record,
  meta,
  name,
  look: own,
  columns,
  cells,
  tones,
  locale,
  onOpen,
  rowActions,
  selectionActions,
}: RecordLinesProps<T>) {
  const look = usePartLook<T>(meta, name, { look: own, columns, tones });
  const related = relatedOf<T>(valueAt(meta, record, name));
  const field = fieldMetaOf(meta, name);
  const definition = field?.definition ?? describeRows(related.items);
  const copy = frameworkCopy();
  // A value of the record has no identity, and what `describeRows` takes for one is a guess: each
  // row is told apart by its own, else by being that row.
  const keyOf = (row: T) => lineKey(row, lineIdentityOf(field));
  // The choice is the screen's moment, not the record's: held here, by key, and dropped of the
  // keys no longer among the parts (a part the Command removed is not chosen any more).
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set());
  const present = new Set(related.items.map(keyOf));
  const chosenKeys = [...picked].filter((key) => present.has(key));
  const clear = () => setPicked(new Set());
  const chosen = related.items.filter((row) => picked.has(keyOf(row)));

  return (
    <div className="flex flex-col gap-2">
      <List<T>
        embedded
        items={related.items}
        keyOf={keyOf}
        present="table"
        empty={{ sentence: copy.list.empty }}
        onOpen={onOpen}
        selection={
          selectionActions === undefined
            ? undefined
            : {
                has: (key: string) => picked.has(key),
                toggle: (key: string) =>
                  setPicked((now) => {
                    const next = new Set(now);
                    if (next.has(key)) next.delete(key);
                    else next.add(key);
                    return next;
                  }),
                count: chosenKeys.length,
                clear,
              }
        }
      >
        {selectionActions === undefined || chosen.length === 0 ? null : (
          <List.Bar>
            <List.Dock selection={selectionActions(chosen, clear)} />
          </List.Bar>
        )}
        {/* web-ui takes a row's actions on the table, not on the list: on the root a spread
            drops them silently (no excess-property check through a spread). */}
        <List.Table<T>
          columns={columnsOf<T>(definition, look.columns, {
            locale,
            ...(cells ? { cells } : {}),
            tones: look.tones,
          })}
          rowActions={rowActions}
        />
      </List>
      {related.partial ? (
        <p className="text-meta text-muted">
          {copy.record.partial(
            related.items.length,
            related.count.value,
            related.count.exact,
          )}
        </p>
      ) : null}
    </div>
  );
}
