"use client";
import type { CollectionDefinition, RecordDefinition } from "@sincpro/client-framework";
import {
  fieldMetaOf,
  type FieldName,
  type FieldValues,
  isEmptyValue,
} from "@sincpro/client-framework/fields";
import {
  type Collection,
  type ListSelection,
  useBatchEdit,
  useNameOf,
} from "@sincpro/client-framework/react";
import type { AskField } from "@sincpro/web-framework/domains/actions/entrypoints";
import {
  AskFields,
  useAskFormOf,
} from "@sincpro/web-framework/domains/actions/entrypoints/internal";
import { BatchProgress } from "@sincpro/web-framework/domains/collections/components/BatchProgress";
import { frameworkCopy } from "@sincpro/web-framework/domains/common/entrypoints";
import {
  useCursorOnOpen,
  windowTitle,
} from "@sincpro/web-framework/domains/common/entrypoints/internal";
import {
  Button,
  Checkbox,
  Dialog,
  type DockAction,
  Field,
  FormSection,
  Select,
} from "@sincpro/web-ui";
import { type ReactNode, useState } from "react";

/**
 * «Change a field…» on the records chosen: its action for the dock, and its window. `CollectionList
 * changeMany` has it by itself; a list drawn by hand puts both where it wants:
 *
 *     const chosen = useSelection(collection);
 *     const changing = useChangeMany(collection, due, chosen, ["state", "due_date"]);
 *     <List.Dock actions={changing.dock} />
 *     {changing.window}
 *
 * Context: one field at a time, on purpose — twelve records changed in one gesture have to be
 * readable before they are written: which field, which value, on how many. The window stays while
 * it runs and shows what became of each (`useBatchEdit`, `BatchProgress`). Nothing is written
 * from a value nobody gave: empty is only what «Leave it empty» says.
 */
export function useChangeMany<T extends object>(
  collection: Collection<T>,
  /** Who stores one of them: without it, nothing is changed. */
  record: RecordDefinition<T, unknown> | undefined,
  chosen: ListSelection<T>,
  fields: readonly AskField<FieldName<T>>[] | undefined,
): { dock: readonly DockAction[]; window: ReactNode } {
  const [open, setOpen] = useState(false);
  if (fields === undefined || fields.length === 0 || record?.save === undefined)
    return { dock: [], window: null };
  return {
    dock: [
      {
        id: "change-many",
        label: frameworkCopy().batch.change,
        onSelect: () => setOpen(true),
      },
    ],
    window: open ? (
      <ChangeMany
        collection={collection}
        record={record}
        chosen={chosen}
        fields={fields}
        onClose={() => setOpen(false)}
      />
    ) : null,
  };
}

/** A record that could not be changed, by its name — it may be on no page in hand. */
function RecordName({ of, id }: { of: CollectionDefinition; id: string }) {
  return <>{useNameOf(of, id) ?? id}</>;
}

/** A yes/no is chosen between its two words: a box not ticked does not say «no» yet. */
function yesOrNo(field: AskField, isBoolean: boolean): AskField {
  if (!isBoolean) return field;
  const said = typeof field === "string" ? { name: field } : field;
  if (said.as !== undefined || said.choices !== undefined) return field;
  const { yes, no } = frameworkCopy().value;
  return {
    ...said,
    type: "text",
    choices: [
      { value: true, label: yes },
      { value: false, label: no },
    ],
  };
}

function ChangeMany<T extends object>({
  collection,
  record,
  chosen,
  fields,
  onClose,
}: {
  collection: Collection<T>;
  record: RecordDefinition<T, unknown>;
  chosen: ListSelection<T>;
  fields: readonly AskField[];
  onClose: () => void;
}) {
  const { definition, meta, params } = collection;
  const copy = frameworkCopy().batch;
  const batch = useBatchEdit(definition, record, { params });
  const askForm = useAskFormOf();
  const nameOf = (field: AskField) => (typeof field === "string" ? field : field.name);
  const isBoolean = (name: string) => fieldMetaOf(meta, name)?.type === "boolean";
  const { fields: asked } = askForm(
    fields.map((one) => yesOrNo(one, isBoolean(nameOf(one)))),
    { meta },
  );
  const [name, setName] = useState(asked[0]?.name ?? "");
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [emptied, setEmptied] = useState(false);
  const field = asked.find((one) => one.name === name);
  const around = useCursorOnOpen<HTMLDivElement>(asked.length === 1 ? name : "field");
  if (field === undefined) return null;
  const typed = values[name];
  const value = emptied
    ? null
    : isBoolean(name) && typeof typed === "string"
      ? typed === "true"
      : typed;
  const { answer } = batch;
  const complete = answer !== undefined && answer.failed === 0 && answer.skipped === 0;
  const close = () => {
    // Running, the first press stops it: what became of each is read before the window goes.
    if (batch.isRunning) return batch.stop();
    // Done with them: what stays chosen after a failure is what is left to look at.
    if (complete) chosen.clear();
    onClose();
  };
  return (
    <Dialog
      open
      width="sm"
      title={windowTitle(copy.change)}
      onClose={close}
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button size="sm" role="secondary" onClick={close}>
            {answer === undefined ? frameworkCopy().command.cancel : copy.finished}
          </Button>
          {answer === undefined ? (
            <Button
              size="sm"
              role="primary"
              busy={batch.isRunning}
              disabled={!emptied && isEmptyValue(value)}
              onClick={() =>
                void batch.run(chosen.selection, { [name]: value } as FieldValues<T>)
              }
            >
              {copy.changeIn(chosen.size)}
            </Button>
          ) : null}
        </div>
      }
    >
      <div ref={around} className="flex flex-col gap-4">
        {batch.isRunning || answer !== undefined ? null : (
          <FormSection columns={1}>
            {asked.length === 1 ? null : (
              <Field name="field" label={copy.changeField}>
                <Select
                  value={name}
                  options={asked.map((one) => ({ value: one.name, label: one.label }))}
                  onChange={(next) => {
                    setName(next);
                    setEmptied(false);
                  }}
                />
              </Field>
            )}
            {emptied ? null : (
              <AskFields
                fields={[field]}
                values={values}
                set={(changed, next) => setValues((now) => ({ ...now, [changed]: next }))}
              />
            )}
            {field.required || isBoolean(name) ? null : (
              <Checkbox checked={emptied} onChange={setEmptied} label={copy.leaveEmpty} />
            )}
          </FormSection>
        )}
        <BatchProgress
          batch={batch}
          labelOf={(key) => <RecordName of={definition} id={key} />}
        />
      </div>
    </Dialog>
  );
}
