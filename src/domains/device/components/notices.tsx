"use client";

import type { UserNotice, UserNotifier } from "@sincpro/client-framework/device";
import { useLatest } from "@sincpro/client-framework/screens";
import { type Tone, useToast } from "@sincpro/web-ui";
import { useEffect } from "react";

/** The notices of the web as the port a use case holds; `<UserNotices>` draws what it is told. */
export type ToastNotifier = UserNotifier & {
  /** Calls `listener` with each notice; answers the way to stop. The first to listen hears what was
   *  told while nobody did. */
  watch(listener: (notice: UserNotice) => void): () => void;
};

/**
 * What a use case tells a person, as the web's toasts.
 *
 *     // infrastructure/ — the use case holds the port, and knows no screen
 *     export const notifier = toastNotifier();
 *     paymentsBoundedContext.addDependency("notifier", notifier);
 *
 *     // the application, once, inside its workspace
 *     <UserWorkspace modules={modules} workspace={workspace}
 *       bar={<UserNotices notifier={notifier} onIntent={(intent) => workspace.push(LEADS[intent])} />} />
 *
 * Context: a job that ended and an answer that came late have no screen to tell for them. What is
 * told before the application draws waits for it.
 */
export function toastNotifier(): ToastNotifier {
  const listeners = new Set<(notice: UserNotice) => void>();
  let waiting: UserNotice[] = [];
  return {
    notify(notice) {
      if (listeners.size === 0) waiting.push(notice);
      for (const listener of [...listeners]) listener(notice);
    },
    watch(listener) {
      const told = (notice: UserNotice) => listener(notice);
      listeners.add(told);
      const meanwhile = waiting;
      waiting = [];
      meanwhile.forEach(told);
      return () => void listeners.delete(told);
    },
  };
}

const TONES: Readonly<Record<NonNullable<UserNotice["variant"]>, Tone>> = {
  info: "info",
  success: "good",
  warning: "warn",
  danger: "bad",
  loading: "neutral",
};

/**
 * Draws what a `toastNotifier` is told, in the stack of notices around: two with one `key` are one,
 * and a step of something still going stays until the next. It draws nothing by itself.
 *
 * Of a notice's `actions`, a toast offers the first.
 */
export function UserNotices({
  notifier,
  onIntent,
}: {
  notifier: Pick<ToastNotifier, "watch">;
  /** Where an action leads: the use case says the intent, and the application its screen. */
  onIntent: (intent: string) => void;
}) {
  const toast = useToast();
  const latest = useLatest({ toast, onIntent });
  useEffect(
    () =>
      notifier.watch(({ title, message, variant = "info", key, actions = [] }) => {
        const [first] = actions;
        latest.current.toast.show({
          message: title,
          detail: message,
          tone: TONES[variant],
          key,
          duration: variant === "loading" ? 0 : undefined,
          action: first && {
            label: first.label,
            onSelect: () => latest.current.onIntent(first.intent),
          },
        });
      }),
    [notifier, latest],
  );
  return null;
}
