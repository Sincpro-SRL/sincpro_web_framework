"use client";

import type { RecordReading } from "@sincpro/client-framework/react";
import { useSummaryOf } from "@sincpro/client-framework/react";
import type { Entity } from "@sincpro/client-framework/records";
import type { AnyRecord } from "@sincpro/criteria";
import type { WorkspaceApi } from "@sincpro/web-composer";
import { frameworkCopy } from "@sincpro/web-framework/domains/common/entrypoints";
import { handInTyped } from "@sincpro/web-framework/domains/records/entrypoints/internal";
import type { RecordScreenOptions } from "@sincpro/web-framework/domains/screens/components/recordScreen/options";
import { useToastIfAny } from "@sincpro/web-ui";
import { useRef, useState } from "react";

/**
 * «Save and new» (`saveAndNew`): stores the record, says which it was with the way to open it, and
 * leaves the next in its place.
 *
 * `run` is `undefined` where it is not offered: the screen does not ask for it, the record is
 * stored already, or it was opened to answer a chooser — it is that one that was asked for.
 * `stored` counts the ones stored so from this form: the key of a tree that starts clean for each.
 */
export function useSaveAndNew<T extends AnyRecord>(
  entity: Entity<T>,
  reading: RecordReading<T>,
  api: WorkspaceApi,
  { saveAndNew, title }: Pick<RecordScreenOptions<T>, "saveAndNew" | "title">,
): { stored: number; run: (() => void) | undefined } {
  const { meta } = reading;
  const summarize = useSummaryOf(entity);
  const toast = useToastIfAny();
  const [stored, setStored] = useState(0);
  const said = useRef<number | null>(null);

  const isOffered = saveAndNew !== undefined && saveAndNew !== false && api.choosing === null;
  const store = isOffered ? reading.edit.saveAndNew : undefined;
  if (store === undefined) return { stored, run: undefined };

  /** The name of the one just stored. The screen's own reads the record as it is READ: what a
   *  write answers may lack what it reads — a customer expanded —, and it is named all the same. */
  const nameOf = (values: AnyRecord): string => {
    const { name } = summarize(values, meta);
    try {
      return title?.(values as T, name) ?? name;
    } catch {
      return name;
    }
  };
  const say = (id: string | null, name: string) => {
    const copy = frameworkCopy().record;
    // The one before gives its place: thirty invoices are not thirty notices.
    if (said.current !== null) toast?.dismiss(said.current);
    said.current =
      toast?.show({
        tone: "good",
        message: copy.stored(name),
        ...(id === null
          ? {}
          : {
              action: { label: copy.openStored, onSelect: () => api.open(entity.ref(id)) },
            }),
      }) ?? null;
  };
  const storeAndGoOn = async (): Promise<void> => {
    handInTyped();
    const broken: unknown[] = [];
    const one = await store((values) => {
      if (typeof saveAndNew !== "function") return {};
      try {
        return saveAndNew(values as T);
      } catch (error) {
        broken.push(error);
        return {};
      }
    });
    if (one === null) return;
    setStored((now) => now + 1);
    say(one.id, nameOf(one.values));
    // It is stored, and said so: what broke is the application's, for whoever reports it.
    if (broken.length > 0) throw broken[0];
  };
  return { stored, run: () => void storeAndGoOn() };
}
