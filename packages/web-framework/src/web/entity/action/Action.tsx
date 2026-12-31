"use client";

import type { AnyRecord } from "@sincpro/criteria";
import { useLatest } from "@sincpro/web-framework/react/useLatest";
import { sameSignature, signatureOf } from "@sincpro/web-framework/web/entity/action/offer";
import type { ActionProps } from "@sincpro/web-framework/web/entity/action/props";
import { ActionScopeContext } from "@sincpro/web-framework/web/entity/action/registry";
import type { AskField } from "@sincpro/web-framework/web/entity/ask";
import { useContext, useEffect, useLayoutEffect, useRef } from "react";

/** A layout effect where there is a layout; on a server, nothing runs anyway. */
const useMountEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * An action as a COMPONENT: what it runs, how it is drawn and when it is offered — written where
 * it is offered, and acting on what is there.
 *
 *     <EntityList listing={pedidos}>
 *       <EntityList.RowActions>
 *         <Action id="recibo" label="Recibo PDF" icon={FileDown}
 *           when={(pedido) => pedido.recibo !== null}
 *           run={(pedido) => tienda.execute(new CommandReciboPedido(pedido.id))}
 *           onDone={guardarDescarga} />
 *         <AccionPagar />                              ← the application's own, with its hooks
 *       </EntityList.RowActions>
 *     </EntityList>
 *
 * Its SUBJECT is the scope it is written in: nothing in `EntityList.Actions` (the bar), the row
 * in `EntityList.RowActions`, the selection in `EntityList.SelectionActions`, the record in
 * `RecordScreen.Actions`. The same component everywhere; the scope says what `run`, `when` and
 * `disabled` receive.
 *
 * Context: web-ui lays actions out as DATA — two in sight and the rest in «⋯», the dock, the
 * modern style's pill, the shortcuts —, so the screens used to write them as arrays of objects
 * and functions returning arrays. An action with state (busy, its window open) could not live in
 * an array: it became a hook hoisted to the top of the screen (`useServiceAction`) that handed
 * back `{ action, dialog }`, and the screen had to remember to draw `dialog`. Here the action is
 * a component that REGISTERS what it offers with its scope, and the scope's root hands web-ui
 * the data. So it can be wrapped in the application's own component, use hooks there, and be
 * written under a condition (`{can(PAGOS) && <AccionCobrar />}`) — React, not array spreads.
 * The root runs every action with ONE runner, busy and refused per action AND per subject (a
 * receipt asked on one row does not turn off the others), and draws the one window open.
 *
 * The gesture is `ActionButton`'s: run on the press; with `rehearse` (or `command` +
 * `destructive`) ask the server's dry run first and show what it would do; with `ask`, its fields
 * first; with children, a window of the application's own (`useActionSubject`,
 * `useActionWindow` inside it); a refusal where it happened.
 *
 * Typed by its functions: `run={(pago: Pago) => pagos.execute(…)}` infers the subject AND what
 * `onDone` receives. `<Action<Pago>>` names the subject only — TypeScript infers every type
 * argument or none —, and `onDone` then receives `unknown`.
 *
 * Order is the order written: each action leaves a hidden mark where it is drawn and the scope
 * reads them in document order — as Radix orders a collection —, so a wrapped or conditional
 * action still takes its written place. It registers once mounted: a server render draws the
 * scope's actions after hydration. A bar action a server page must render goes as data
 * (`EntityList actions`); a row's appear on the pointer or the focus anyway.
 */
export function Action<
  Subject = AnyRecord,
  Answer = unknown,
  const Fields extends readonly AskField[] = readonly AskField[],
>(props: ActionProps<Subject, Answer, Fields>) {
  const scope = useContext(ActionScopeContext);
  if (scope === null)
    throw new Error(
      `<Action id="${props.id}"> is written inside an action scope: EntityList.Actions, ` +
        "EntityList.RowActions, EntityList.SelectionActions, RecordScreen.Actions, or a " +
        "component of the application's that holds `useActions`.",
    );
  const latest = useLatest(props as ActionProps<unknown>);
  const marker = useRef<HTMLSpanElement>(null);
  const seen = useRef<readonly unknown[]>([]);
  useMountEffect(() => {
    seen.current = signatureOf(latest.current, scope.view.current);
    return scope.register({ id: props.id, props: latest, marker });
  }, [scope, props.id]);
  // A label, a look or what it is offered on changed: the root draws again. Its functions are
  // read when they run, so an inline `run` never redraws anything.
  useMountEffect(() => {
    const now = signatureOf(latest.current, scope.view.current);
    if (sameSignature(now, seen.current)) return;
    seen.current = now;
    scope.changed();
  });
  return <span ref={marker} hidden data-action={props.id} />;
}
