"use client";

import type { FieldControl } from "@sincpro/web-framework/domains/fields/domain/fieldControl";
import type {
  ValueKind,
  ValueSaid,
} from "@sincpro/web-framework/domains/fields/domain/valueKind";
import { createContext, type ReactNode, useContext, useMemo } from "react";

/** The control an application draws for a kind of value: what a `RecordField`'s `as` is for one field,
 *  and beside it what the model says — its currency, its choices, whether no digit may be lost. */
export type OwnControl = (control: FieldControl, value: ValueSaid) => ReactNode;

/** The controls of an application, by the kind of the value: the ones not named are the framework's. */
export type FieldControls = Readonly<Partial<Record<ValueKind, OwnControl>>>;

const NONE: FieldControls = {};
const Controls = createContext<FieldControls>(NONE);

/**
 * The control of a kind of value, changed once for every screen under it: a record's form, a line's
 * cell and its window, what an action asks.
 *
 *     // one constant, at module scope
 *     const CONTROLS: FieldControls = {
 *       money: (control, { currency }) => <AmountPad control={control} currency={currency} />,
 *       date: (control) => <BusinessDay control={control} />,
 *     };
 *
 *     <FieldControlsProvider controls={CONTROLS}>
 *       <UserWorkspace modules={modules} />
 *     </FieldControlsProvider>
 *
 * A field that says its own (`as`) has its own, and a provider inside another goes over it, kind by kind.
 *
 * Context: a shop that types amounts on a pad passed `as` to each amount of each screen, and the ones
 * the framework drew by itself kept the plain input. It is keyed by what a value IS, a closed list the
 * compiler reads: a name the backend invents is never looked up.
 */
export function FieldControlsProvider({
  controls,
  children,
}: {
  controls: FieldControls;
  children?: ReactNode;
}) {
  const around = useContext(Controls);
  const all = useMemo(() => ({ ...around, ...controls }), [around, controls]);
  return <Controls.Provider value={all}>{children}</Controls.Provider>;
}

/** The controls the application changed, for a drawing of one's own. */
export const useFieldControls = (): FieldControls => useContext(Controls);
