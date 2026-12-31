"use client";

import type { Entity, ResourceRef } from "@sincpro/client-framework";
import type { AnyRecord } from "@sincpro/criteria";
import { frameworkCopy } from "@sincpro/web-framework/core/copy";
import { placeLabelsOf } from "@sincpro/web-framework/core/present";
import { errorAt } from "@sincpro/web-framework/core/refusals";
import { fieldAliasesOf, isPlaceOf } from "@sincpro/web-framework/core/relation";
import { type RecordReading, useRecord } from "@sincpro/web-framework/react/useRecord";
import { type Part, part, resolveParts } from "@sincpro/web-framework/web/parts";
import { EditNotices, UnsaidNotices } from "@sincpro/web-framework/web/record/EditNotices";
import { RecordField } from "@sincpro/web-framework/web/record/RecordField";
import { Refused } from "@sincpro/web-framework/web/Refused";
import { FormSection, Skeleton, StepFlow } from "@sincpro/web-ui";
import {
  Children,
  createContext,
  isValidElement,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

/** What a step of a wizard takes: who it is, what it is called, and the fields it asks for. */
export type WizardStepProps = {
  /** Who the step is: what `step` and `onStepChange` speak. */
  id: string;
  title: string;
  /** One sentence under the title: what this step asks for. */
  description?: string;
  /** The record's fields this step writes, drawn as the record draws them, in this order. */
  fields?: readonly string[];
  /** What the forward button says from this step: on the last, what finishing does. */
  nextLabel?: string;
  /** What the step adds under its fields: a summary, a block of the application's. */
  children?: ReactNode;
};

type WizardState = {
  reading: RecordReading<AnyRecord>;
  /** The fields of every step: what is refused of one of them takes the person to it. */
  asked: readonly string[];
  blockedOf: (fields: readonly string[]) => string | undefined;
};

const Held = createContext<RecordReading<AnyRecord> | null>(null);

/** The record the wizard around is filling — for a part of the application's inside a step. */
export function useWizardRecord<T extends AnyRecord = AnyRecord>(): RecordReading<T> {
  const reading = useContext(Held);
  if (reading === null) throw new Error("useWizardRecord is read inside a Wizard.");
  return reading as RecordReading<T>;
}

const Step: Part<WizardStepProps, WizardState> = part(
  "Wizard.Step",
  (
    { id, title, description, fields = [], nextLabel, children },
    { reading, asked, blockedOf },
  ) => {
    const blocked = blockedOf(fields);
    return (
      <StepFlow.Step
        key={id}
        id={id}
        title={title}
        description={description}
        blocked={blocked}
        nextLabel={nextLabel}
      >
        <EditNotices reading={reading} />
        <UnsaidNotices reading={reading} drawn={asked} />
        {fields.length === 0 ? null : (
          <FormSection>
            {fields.map((name) => (
              <RecordField key={name} record={reading} name={name} />
            ))}
          </FormSection>
        )}
        {children}
      </StepFlow.Step>
    );
  },
);

/**
 * What a `<Wizard>` takes: the entity, the record it fills in, its steps, and what is done at
 * the end.
 */
export type WizardProps<T extends AnyRecord> = {
  /** Whose record it fills. */
  entity: Entity<T>;
  /** The record it fills: `entity.newRef()` to create one, its id or reference to go on one. */
  resource: string | ResourceRef;
  /** The step on screen, when the screen holds it (a window's `params`). */
  step?: string;
  /** Another step is on screen, by its id: for the screen that holds it. */
  onStepChange?: (id: string) => void;
  /** Saved: the record as the server answered it. */
  onDone?: (record: unknown) => void;
  /** Leave without finishing. Without it there is no «Cancel» — the window has its own way out. */
  onCancel?: () => void;
  /** `Wizard.Step`s, in order. */
  children: ReactNode;
};

/** The steps written under the root, as marks: which fields each one holds. */
function stepsIn(children: ReactNode): WizardStepProps[] {
  return Children.toArray(children)
    .filter((child) => isValidElement(child) && child.type === Step)
    .map((child) => (child as { props: WizardStepProps }).props);
}

/**
 * A wizard: ONE record filled in steps. Each step names its fields; «Next» stays off while one of
 * them lacks something — the reason beside it, in the model's words —; the last step names what
 * finishing does, and finishing saves the record. What the server refuses then takes the person
 * back to the step that holds the field, its message on it; what no step asks — a rule about the
 * whole record, the server down — is said over the step they are on.
 *
 *     <Wizard entity={invoices} resource={invoices.newRef()} onDone={(invoice) => …}>
 *       <Wizard.Step id="customer" title="Cliente" fields={["customer_id", "invoice_date"]} />
 *       <Wizard.Step id="payment" title="Cobro" fields={["payment"]} nextLabel="Registrar factura">
 *         <Summary />
 *       </Wizard.Step>
 *     </Wizard>
 *
 * Context: a flow over one entity is that entity's record, not a state of its own — the draft,
 * the preview, the rules and the refusals are `useRecord`'s, and what may move on is what the
 * backend publishes (a required field, a field's error), never a rule written here. web-ui's
 * `StepFlow` draws the strip, the buttons and the blocked reason; its `Step` is a slot, so a
 * `Wizard.Step` is a MARK the root resolves (`web/parts.tsx`), never a component that draws one.
 * The step on screen can be the screen's (`step` / `onStepChange`: a window's `params`, so a
 * reload lands on it). Inside a step, a part of the application's reads the record with
 * `useWizardRecord()`.
 */
export function Wizard<T extends AnyRecord>({
  entity,
  resource,
  step,
  onStepChange,
  onDone,
  onCancel,
  children,
}: WizardProps<T>) {
  const reading = useRecord(entity, resource);
  const { edit, meta, locale } = reading;
  const [own, setOwn] = useState<string | undefined>(undefined);
  const go = (id: string) => {
    if (step === undefined) setOwn(id);
    onStepChange?.(id);
  };
  // Finishing is a save; what it ends in arrives in the renders after it.
  const finishing = useRef(false);
  const [finished, setFinished] = useState(false);
  const reported = useRef(false);
  const steps = stepsIn(children);

  // Refused: back to the first step that holds a field the server named — by its other name
  // (`customer_id` of `customer`), or by a cell of it (`lines/1/quantity`).
  const refusalOf = (fields: readonly string[]) =>
    errorAt(edit.errors, ...fields.flatMap((name) => fieldAliasesOf(meta, name)));
  const failing = steps.find((one) => refusalOf(one.fields ?? []) !== undefined)?.id;
  useEffect(() => {
    if (!finishing.current || failing === undefined) return;
    finishing.current = false;
    go(failing);
    // Only a new refusal moves the flow; the steps are read as written now.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [failing]);

  // Saved: the record the hook became, or what a create answered without an identity.
  useEffect(() => {
    if (!finished || reported.current) return;
    if (!reading.isNew && reading.status === "ready") {
      reported.current = true;
      onDone?.(reading.record);
    } else if (reading.isNew && edit.created !== null) {
      reported.current = true;
      onDone?.(edit.created);
    }
  }, [finished, reading.isNew, reading.status, reading.record, edit.created, onDone]);

  const copy = frameworkCopy().record;
  if (reading.status === "failed")
    return <Refused error={reading.error} onRetry={reading.reload} />;
  if (reading.status === "loading") return <Skeleton rows={4} label={copy.loading} />;

  const asked = steps.flatMap(({ fields = [] }) => fields);
  const blockedOf = (fields: readonly string[]): string | undefined => {
    const refusal = refusalOf(fields);
    if (refusal !== undefined) return refusal;
    const missing = edit.missing.filter((place) =>
      fields.some((name) => isPlaceOf(meta, name, place)),
    );
    return missing.length === 0
      ? undefined
      : copy.missing(placeLabelsOf(meta, missing, edit.values, locale));
  };
  const finish = async () => {
    finishing.current = true;
    if (await edit.save()) {
      finishing.current = false;
      setFinished(true);
    }
  };
  const current = step ?? own;

  return (
    <Held.Provider value={reading}>
      <StepFlow
        current={current}
        onCurrentChange={go}
        onFinish={() => void finish()}
        onCancel={onCancel}
        busy={edit.saving}
      >
        {resolveParts<WizardState>(children, { reading, asked, blockedOf })}
      </StepFlow>
    </Held.Provider>
  );
}

Wizard.Step = Step;
