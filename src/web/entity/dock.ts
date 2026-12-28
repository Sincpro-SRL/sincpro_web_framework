import { filled, type Hole } from "@sincpro/web-framework/core/holes";
import type { ActionGesture } from "@sincpro/web-framework/web/entity/ActionButton";
import type { DockAction } from "@sincpro/web-ui";
import {
  createElement,
  Fragment,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react";

/**
 * An action for a dock — web-ui's `Record.Dock` and `List.Dock`, which the application's view
 * style draws: the rail's buttons in `traditional`, one pill floating at the bottom in `modern`
 * — and the window its gesture opens (what it asks, what it would do, a refusal).
 *
 *     const aprobar = useServiceAction({ label: "Aprobar", primary: true, run: aprobarPago });
 *     <Record.Rail>
 *       <Record.Dock actions={[aprobar.action]} />
 *     </Record.Rail>
 *     {aprobar.dialog}
 */
export type DockedAction = {
  action: DockAction;
  /** Put it anywhere on the screen — it opens over everything —; `null` while closed. */
  dialog: ReactNode;
};

/** How an action is drawn in a dock — everything but its words and what it does. Its `id`
 *  defaults to its label. */
export type ActionLook = Pick<
  DockAction,
  "icon" | "primary" | "danger" | "tucked" | "shortcut" | "hint"
> & { id?: string };

/** A look as a hook receives it: a field the screen left out is `undefined`. */
type LookGiven = { [K in keyof ActionLook]?: ActionLook[K] | undefined };

/** The dock's action started by a gesture: off while it runs. */
export function dockedOf(
  gesture: ActionGesture,
  label: string,
  look: LookGiven,
  disabled = false,
): DockedAction {
  const { id, ...drawn } = Object.fromEntries(
    Object.entries(look).filter(([, value]) => value !== undefined),
  ) as ActionLook;
  return {
    action: {
      ...drawn,
      id: id ?? label,
      label,
      disabled: disabled || gesture.busy,
      onSelect: gesture.start,
    },
    dialog: gesture.dialog,
  };
}

/**
 * A screen's actions: as DATA — web-ui's `DockAction`s, which the application's view style
 * draws (the bar's buttons in `traditional`, one pill floating at the bottom in `modern`) — or
 * drawn by hand, a node that stays where it is put.
 *
 *     actions={[{ id: "import", label: "Importar", icon: Upload, onSelect: importar }]}
 *     actions={[aprobar]}                    // `useServiceAction`'s: the screen draws its window
 *     actions={<ImportarColegiados />}       // drawn by hand, in the bar
 */
export type ScreenActions = readonly (DockAction | DockedAction | Hole)[] | ReactNode;

/** An action that brings its own window, told from one that is only data. */
function isDocked(one: unknown): one is DockedAction {
  return typeof one === "object" && one !== null && "action" in one && "dialog" in one;
}

/** One action as data: an object with its id and its words, not an element. */
function isDockAction(one: unknown): one is DockAction {
  return (
    typeof one === "object" &&
    one !== null &&
    !isValidElement(one) &&
    "id" in one &&
    "label" in one
  );
}

const isOffered = (one: unknown): one is DockAction | DockedAction =>
  isDocked(one) || isDockAction(one);

/**
 * The actions split by who draws them: `dock`, the ones given as data, for the view style, and
 * `dialogs`, the windows they open, for the screen; `drawn`, a node drawn by hand, to put where
 * it goes — `null` when there is none.
 */
export function actionsOf(actions: ScreenActions): {
  dock: readonly DockAction[];
  dialogs: readonly ReactElement[];
  drawn: ReactNode;
} {
  if (actions === undefined || actions === null || actions === false)
    return { dock: [], dialogs: [], drawn: null };
  // `can(X) && { … }` leaves a hole where it does not hold (`core/holes.ts`).
  const given: unknown[] | null = Array.isArray(actions) ? filled<unknown>(actions) : null;
  if (given?.every(isOffered) !== true)
    return { dock: [], dialogs: [], drawn: actions as ReactNode };
  return {
    dock: given.map((one) => (isDocked(one) ? one.action : one)),
    dialogs: given
      .filter(isDocked)
      .map(({ action, dialog }) => createElement(Fragment, { key: action.id }, dialog)),
    drawn: null,
  };
}
