import type { Network, NetworkReading } from "@sincpro/client-framework/device";

/**
 * The browser's connection, as the client's `Connectivity` asks for it.
 *
 *     export const connectivity = new Connectivity(browserNetwork(), {
 *       serverAnswers: async () => (await fetch("/health", { cache: "no-store" })).ok,
 *     });
 *
 * Context: `navigator.onLine` says that there is a network, never that the internet is reached:
 * that is what `Connectivity` finds out, asking the application's server.
 */
export function browserNetwork() {
  return {
    read: (): NetworkReading => ({ connected: globalThis.navigator?.onLine !== false }),
    watch(listener: () => void): () => void {
      globalThis.addEventListener("online", listener);
      globalThis.addEventListener("offline", listener);
      return () => {
        globalThis.removeEventListener("online", listener);
        globalThis.removeEventListener("offline", listener);
      };
    },
  } satisfies Network;
}
