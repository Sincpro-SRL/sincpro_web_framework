"use client";

import type { Collection } from "@sincpro/client-framework/react";
import { useGlobalContext } from "@sincpro/client-framework/react";
import { csvOf, exportCollection, exportColumnsOf } from "@sincpro/client-framework/records";
import { type AnyRecord, nameOf } from "@sincpro/criteria";
import { frameworkCopy } from "@sincpro/web-framework/domains/common/entrypoints";
import { browserDownloads } from "@sincpro/web-framework/domains/device/entrypoints";
import { refusalNotice } from "@sincpro/web-framework/domains/relations/entrypoints";
import { type DockAction, useToastIfAny } from "@sincpro/web-ui";
import { Download } from "lucide-react";

/**
 * «Exportar»: the list's records — its question on screen, filter and order, every page — as a
 * spreadsheet (`csvOf`), saved by the browser. Offered when somebody exports the collection
 * (`defineCollection({ export })`); `null` otherwise. `CollectionList` has it by itself; a list
 * drawn by hand puts it in its own dock:
 *
 *     const exporting = useListExport(collection);
 *     <List.Dock actions={exporting === null ? [] : [exporting]} />
 *
 * Context: whoever has the rows writes them all — no page of the list is fetched to build it, so a
 * million of them is their work, not the page's —, and this writes what a person opens: the
 * structure's words as headers, the region's separator and decimal.
 */
export function useListExport<T extends AnyRecord>(
  collection: Collection<T>,
  enabled = true,
): DockAction | null {
  const { operations, locale } = useGlobalContext();
  const toast = useToastIfAny();
  const { definition, meta, params } = collection;
  if (!enabled || definition.export === undefined) return null;
  return {
    id: "export",
    label: frameworkCopy().list.export,
    icon: Download,
    tucked: true,
    onSelect: () => {
      // The question on screen, every record it holds and in its order — of a tree, every level
      // of it and not the first one, which is only how it opens.
      const asked =
        collection.pinned === undefined
          ? (collection.searched ?? collection.question)
          : collection.question;
      void exportCollection(definition, asked, { operations, params })
        .then((lines) =>
          browserDownloads().share({
            name: fileNameOf(meta, locale),
            type: "text/csv;charset=utf-8",
            content: csvOf(lines, exportColumnsOf(meta, locale), regionOf()),
          }),
        )
        .catch((failure: unknown) => toast?.show(refusalNotice(failure)));
    },
  };
}

/** The region numbers are written in: the browser's, as a spreadsheet on this machine reads. */
function regionOf(): string | undefined {
  return typeof navigator === "undefined" ? undefined : navigator.language;
}

function fileNameOf(meta: Collection["meta"], locale: string | undefined): string {
  const name = nameOf(meta, locale) || "export";
  return `${name.toLowerCase().replace(/\s+/g, "-")}.csv`;
}
