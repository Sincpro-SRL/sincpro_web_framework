"use client";
import type { Entity, EntityOperations } from "@sincpro/client-framework";
import type { AnyRecord } from "@sincpro/criteria";
import { frameworkCopy, windowTitle } from "@sincpro/web-framework/core/copy";
import { isEmptyValue } from "@sincpro/web-framework/core/emptyValue";
import { fieldMetaOf } from "@sincpro/web-framework/core/fieldPlace";
import { entityFor } from "@sincpro/web-framework/core/relation";
import { useFramework } from "@sincpro/web-framework/react/context";
import { useBatchEdit } from "@sincpro/web-framework/react/useBatchEdit";
import type { Listing } from "@sincpro/web-framework/react/useListing";
import { useNameOf } from "@sincpro/web-framework/react/useNameOf";
import type { ListSelection } from "@sincpro/web-framework/react/useSelection";
import {
  type AskedField,
  type AskField,
  AskFields,
  askFormOf,
} from "@sincpro/web-framework/web/entity/ask";
import { BatchProgress } from "@sincpro/web-framework/web/list/BatchProgress";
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
 * «Change a field…» on the records chosen: its action for the dock, and its window.
 *
 * Context: one field at a time, on purpose — twelve records changed in one gesture have to be
 * readable before they are written: which field, which value, on how many. The window stays while
 * it runs and shows what became of each (`useBatchEdit`, `BatchProgress`). Nothing is written
 * from a value nobody gave: empty is only what «Leave it empty» says.
 */
export function useChangeMany<T extends AnyRecord, O extends EntityOperations>(
  listing: Listing<T, O>,
  chosen: ListSelection<T>,
  fields: readonly AskField[] | undefined,
): { dock: readonly DockAction[]; window: ReactNode } {
  const [open, setOpen] = useState(false);
  if (
    fields === undefined ||
    fields.length === 0 ||
    listing.entity.operations.edit === undefined
  )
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
        listing={listing}
        chosen={chosen}
        fields={fields}
        onClose={() => setOpen(false)}
      />
    ) : null,
  };
}

/** A record that could not be changed, by its name — it may be on no page in hand. */
function RecordName({ entity, id }: { entity: Entity; id: string }) {
  return <>{useNameOf(entity, id) ?? id}</>;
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

function ChangeMany<T extends AnyRecord, O extends EntityOperations>({
  listing,
  chosen,
  fields,
  onClose,
}: {
  listing: Listing<T, O>;
  chosen: ListSelection<T>;
  fields: readonly AskField[];
  onClose: () => void;
}) {
  const { entity, meta, locale } = listing;
  const copy = frameworkCopy().batch;
  const batch = useBatchEdit<T, O>(entity);
  const { entities, metas } = useFramework();
  const nameOf = (field: AskField) => (typeof field === "string" ? field : field.name);
  const isBoolean = (name: string) => fieldMetaOf(meta, name)?.type === "boolean";
  const asked: readonly AskedField[] = askFormOf(
    fields.map((one) => yesOrNo(one, isBoolean(nameOf(one)))),
    { meta, locale, entityFor: (target) => entityFor(entities, target, metas.get) },
  ).fields;
  const [name, setName] = useState(asked[0]?.name ?? "");
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [emptied, setEmptied] = useState(false);
  const field = asked.find((one) => one.name === name);
  if (field === undefined) return null;
  const typed = values[name];
  const value = emptied
    ? null
    : isBoolean(name) && typeof typed === "string"
      ? typed === "true"
      : typed;
  const { result } = batch;
  const complete = result !== null && result.failed === 0 && result.skipped === 0;
  const close = () => {
    // Running, the first press stops it: what became of each is read before the window goes.
    if (batch.running) return batch.stop();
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
            {result === null ? frameworkCopy().command.cancel : copy.finished}
          </Button>
          {result === null ? (
            <Button
              size="sm"
              role="primary"
              busy={batch.running}
              disabled={!emptied && isEmptyValue(value)}
              onClick={() => void batch.run(chosen.selection, { [name]: value })}
            >
              {copy.changeIn(chosen.size)}
            </Button>
          ) : null}
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        {batch.running || result !== null ? null : (
          <FormSection columns={1}>
            {asked.length === 1 ? null : (
              <Field label={copy.changeField}>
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
          labelOf={(key) => <RecordName entity={entity} id={key} />}
        />
      </div>
    </Dialog>
  );
}
