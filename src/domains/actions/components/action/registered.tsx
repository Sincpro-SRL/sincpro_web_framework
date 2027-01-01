"use client";

import { useLatest } from "@sincpro/client-framework/react";
import type { RecordAction } from "@sincpro/client-framework/records";
import {
  sameSignature,
  signatureOf,
} from "@sincpro/web-framework/domains/actions/components/action/offer";
import type { ActionProps } from "@sincpro/web-framework/domains/actions/components/action/props";
import type { ActionRegistry } from "@sincpro/web-framework/domains/actions/components/action/registry";
import { type ReactNode, useEffect, useLayoutEffect, useRef } from "react";

/** A layout effect where there is a layout; on a server, nothing runs anyway. */
const useMountEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * Registers an action with its scope while it is mounted, and answers its mark: where it is drawn
 * is its place among the others.
 */
export function useRegisteredAction(
  scope: ActionRegistry,
  props: ActionProps<unknown>,
  published?: RecordAction,
): ReactNode {
  const { id } = props;
  const latest = useLatest(props);
  const marker = useRef<HTMLSpanElement>(null);
  const seen = useRef<readonly unknown[]>([]);
  useMountEffect(() => {
    seen.current = signatureOf(latest.current, scope.view.current);
    return scope.register({ id, props: latest, marker, published });
  }, [scope, id, published]);
  // A label, a look or what it is offered on changed: the root draws again. Its functions are
  // read when they run, so an inline `run` never redraws anything.
  useMountEffect(() => {
    const now = signatureOf(latest.current, scope.view.current);
    if (sameSignature(now, seen.current)) return;
    seen.current = now;
    scope.changed();
  });
  return <span ref={marker} hidden data-action={id} />;
}
