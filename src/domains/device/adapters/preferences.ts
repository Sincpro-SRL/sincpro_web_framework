import type { PreferenceStore, StoredPreferences } from "@sincpro/client-framework/device";
import { logger } from "@sincpro/client-framework/observability";

/**
 * What a person chose, stored in this browser under whose it is: two people who share a computer
 * never see each other's.
 *
 *     export const preferences = new Preferences(browserPreferences());
 *     await preferences.load(person.id);
 *
 * A browser that stores nothing — a private window, no room left — refuses the write, and
 * `Preferences` says so to whoever chose.
 */
export function browserPreferences(): PreferenceStore {
  const place = (owner: string, name = "") =>
    `sincpro/preferences/${encodeURIComponent(owner)}/${name}`;
  return {
    read(owner) {
      const own = place(owner);
      const stored: Record<string, StoredPreferences[string]> = {};
      for (const key of Object.keys(localStorage)) {
        if (!key.startsWith(own)) continue;
        try {
          stored[key.slice(own.length)] = JSON.parse(
            localStorage.getItem(key) ?? "null",
          ) as StoredPreferences[string];
        } catch {
          // One that cannot be read never takes the others with it.
          logger.warn("A preference stored in this browser cannot be read", { key });
        }
      }
      return stored;
    },
    write(owner, name, value) {
      if (value === undefined) localStorage.removeItem(place(owner, name));
      else localStorage.setItem(place(owner, name), JSON.stringify(value));
    },
  };
}
