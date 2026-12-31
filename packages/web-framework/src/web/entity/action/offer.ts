import { timeZoneNow } from "@sincpro/client-framework";
import { type AnyRecord, matches, type Meta } from "@sincpro/criteria";
import type { ActionProps } from "@sincpro/web-framework/web/entity/action/props";
import type { ScopeView } from "@sincpro/web-framework/web/entity/action/registry";
import type { DockAction, RowAction } from "@sincpro/web-ui";
import type { LucideIcon } from "lucide-react";

/** An action as its scope offers it on one subject: its look, its state, how it starts. */
export type OfferedAction = {
  id: string;
  label: string;
  icon: LucideIcon | undefined;
  primary: boolean;
  danger: boolean;
  tucked: boolean;
  shortcut: string | undefined;
  hint: string | undefined;
  /** Off: it said so, or it is running on this subject. */
  disabled: boolean;
  busy: boolean;
  start: () => void;
};

/** An action's words on a subject. */
export function labelOn(props: ActionProps<unknown>, subject: unknown): string {
  return typeof props.label === "function" ? props.label(subject) : props.label;
}

/** Whether a subject holds a `when` — an action's, a view's —: a function, or an expression whose
 *  «today» is the day it is on the clock in use. */
export function holdsOn(
  when: ActionProps<unknown>["when"],
  subject: unknown,
  meta: Meta | null,
): boolean {
  if (when === undefined) return true;
  if (typeof when === "function") return when(subject);
  return (
    meta === null || matches(subject as AnyRecord, when, meta, { timeZone: timeZoneNow() })
  );
}

/** Whether an action is offered on a subject. */
export const offeredOn = (
  props: ActionProps<unknown>,
  subject: unknown,
  meta: Meta | null,
): boolean => holdsOn(props.when, subject, meta);

/** Whether an action is offered on a subject without being pressable. */
export function disabledOn(props: ActionProps<unknown>, subject: unknown): boolean {
  const disabled = props.disabled;
  return typeof disabled === "function" ? disabled(subject) : disabled === true;
}

/** Whether what it would do is asked first, and shown: `rehearse`, or a Command that destroys. */
export function rehearses(props: ActionProps<unknown>): boolean {
  return (
    props.rehearse !== undefined ||
    (props.command !== undefined && props.destructive === true)
  );
}

/** What of an action decides what its scope draws now: compared to know when to draw again. */
export function signatureOf(
  props: ActionProps<unknown>,
  view: ScopeView,
): readonly unknown[] {
  return [
    typeof props.label === "function" ? null : props.label,
    props.icon,
    props.primary,
    props.danger,
    props.tucked,
    props.shortcut,
    props.hint,
    props.ask === undefined,
    props.children === undefined,
    ...view.subjects.flatMap((subject) => [
      labelOn(props, subject),
      offeredOn(props, subject, view.meta),
      disabledOn(props, subject),
    ]),
  ];
}

/** Whether nothing an action draws changed. */
export function sameSignature(one: readonly unknown[], other: readonly unknown[]): boolean {
  return (
    one.length === other.length && one.every((value, index) => Object.is(value, other[index]))
  );
}

/** An offered action as a row's (`RowAction`): an icon is required there. */
export function rowActionOf(offered: OfferedAction, scope: string): RowAction {
  if (offered.icon === undefined)
    throw new Error(
      `Action "${offered.id}" in ${scope} has no icon: a row draws its actions as icons.`,
    );
  return {
    id: offered.id,
    label: offered.label,
    icon: offered.icon,
    tone: offered.danger ? "danger" : offered.primary ? "action" : undefined,
    disabled: offered.disabled,
    onSelect: offered.start,
  };
}

/** An offered action as a dock's (`DockAction`). */
export function dockActionOf(offered: OfferedAction): DockAction {
  return {
    id: offered.id,
    label: offered.label,
    icon: offered.icon,
    primary: offered.primary,
    danger: offered.danger,
    tucked: offered.tucked,
    shortcut: offered.shortcut,
    hint: offered.hint,
    disabled: offered.disabled,
    onSelect: offered.start,
  };
}
