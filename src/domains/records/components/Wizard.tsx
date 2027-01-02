"use client";

import type { RecordDefinition } from "@sincpro/client-framework";
import { type Definition, isDefinedBy } from "@sincpro/client-framework/contracts";
import {
  fieldAliasesOf,
  type FieldName,
  isPlaceOf,
  placeLabelsOf,
} from "@sincpro/client-framework/fields";
import type { RecordReading } from "@sincpro/client-framework/react";
import { errorAt, type RecordCommands } from "@sincpro/client-framework/records";
import { useStored } from "@sincpro/client-framework/screens";
import type { AnyRecord } from "@sincpro/criteria";
import {
  frameworkCopy,
  type Part,
  part,
  Refused,
  resolveParts,
} from "@sincpro/web-framework/domains/common/entrypoints";
import {
  EditNotices,
  UnsaidNotices,
} from "@sincpro/web-framework/domains/records/components/EditNotices";
import { RecordField } from "@sincpro/web-framework/domains/records/components/RecordField";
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
export type WizardStepProps<T extends object = AnyRecord> = {
  /** Who the step is: what `step` and `onStepChange` speak. */
  id: string;
  title: string;
  /** One sentence under the title: what this step asks for. */
  description?: string;
  /** The record's fields this step writes, drawn as the record draws them, in this order. */
  fields?: readonly FieldName<T>[];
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

/** What has a record: an entity is one, and a wizard does not know it. */
type HasRecord<T extends object, Commands> = {
  readonly key: string;
  readonly record: RecordDefinition<T, Commands>;
};

/**
 * The record the wizard around is filling — for a part of the application's inside a step.
 *
 *     function Summary() {
 *       const { edit } = useWizardRecord(invoice);
 *       return <Money value={edit.values.total} />;
 *     }
 *
 * Asked for by a record or an entity, it is that one, or an error. With no argument, whichever it is.
 */
export function useWizardRecord<T extends object, Commands = RecordCommands>(
  of: RecordDefinition<T, Commands> | HasRecord<T, Commands>,
): RecordReading<T, Commands>;
export function useWizardRecord<T extends object = AnyRecord>(
  of?: Definition<T>,
): RecordReading<T>;
export function useWizardRecord<T extends object>(of?: Definition<T>): RecordReading<T> {
  const reading = useContext(Held);
  if (reading === null) throw new Error("useWizardRecord is read inside a Wizard.");
  const { definition } = reading;
  if (of !== undefined && !isDefinedBy(definition, of))
    throw new Error(
      `useWizardRecord("${of.key}") is read inside the Wizard that fills it: the one around ` +
        `fills "${definition.key}".`,
    );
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
export type WizardProps<T extends object> = {
  /** The record it fills, a new one or one that is there: `useRecord(…)`. */
  record: RecordReading<T>;
  /** The step on screen, when the screen holds it (a window's `params`). */
  step?: string;
  /** Another step is on screen, by its id: for the screen that holds it. */
  onStepChange?: (id: string) => void;
  /** Stored: the record as it was left. */
  onDone?: (record: T) => void;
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
 * finishing does, and finishing saves the record. What is refused then takes the person
 * back to the step that holds the field, its message on it; what no step asks — a rule about the
 * whole record, the server down — is said over the step they are on.
 *
 *     <Wizard record={useRecord(invoice, { new: {} })} onDone={(stored) => …}>
 *       <Wizard.Step id="customer" title="Cliente" fields={["customer_id", "invoice_date"]} />
 *       <Wizard.Step id="payment" title="Cobro" fields={["payment"]} nextLabel="Registrar factura">
 *         <Summary />
 *       </Wizard.Step>
 *     </Wizard>
 *
 * Context: a flow over one record is that record, not a state of its own — the draft,
 * the preview, the rules and the refusals are `useRecord`'s, and what may move on is what its
 * structure says (a required field, a field's error), never a rule written here. web-ui's
 * `StepFlow` draws the strip, the buttons and the blocked reason; its `Step` is a slot, so a
 * `Wizard.Step` is a MARK the root resolves (`resolveParts`), never a component that draws one.
 * The step on screen can be the screen's (`step` / `onStepChange`: a window's `params`, so a
 * reload lands on it). Inside a step, a part of the application's reads the record with
 * `useWizardRecord(invoice)`.
 */
export function Wizard<T extends object>({
  record: reading,
  step,
  onStepChange,
  onDone,
  onCancel,
  children,
}: WizardProps<T>) {
  const store = useStored(reading, onDone);
  const { edit, meta, locale } = reading;
  const [own, setOwn] = useState<string | undefined>(undefined);
  const go = (id: string) => {
    if (step === undefined) setOwn(id);
    onStepChange?.(id);
  };
  // Finishing is a save; what it ends in arrives in the renders after it.
  const finishing = useRef(false);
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
    if (await store()) finishing.current = false;
  };
  const current = step ?? own;
  const held = reading as RecordReading<AnyRecord>;

  return (
    <Held.Provider value={held}>
      <StepFlow
        current={current}
        onCurrentChange={go}
        onFinish={() => void finish()}
        onCancel={onCancel}
        busy={edit.isSaving}
      >
        {resolveParts<WizardState>(children, { reading: held, asked, blockedOf })}
      </StepFlow>
    </Held.Provider>
  );
}

/** Told whose its fields are, one that record does not have does not compile:
 *  `<Wizard.Step<Invoice> id="customer" title="Customer" fields={["customer_id"]} />`. */
Wizard.Step = Step as <T extends object = AnyRecord>(props: WizardStepProps<T>) => ReactNode;
