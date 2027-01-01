"use client";

import type { Download as FileDownload } from "@sincpro/client-framework";
import type { Listing } from "@sincpro/client-framework/react";
import { useGlobalContext } from "@sincpro/client-framework/react";
import { csvOf, exportColumnsOf } from "@sincpro/client-framework/records";
import { type AnyRecord, nameOf } from "@sincpro/criteria";
import { frameworkCopy } from "@sincpro/web-framework/domains/common/entrypoints";
import { browserDownloads } from "@sincpro/web-framework/domains/device/entrypoints";
import { refusalNotice } from "@sincpro/web-framework/domains/relations/entrypoints";
import { type DockAction, useToastIfAny } from "@sincpro/web-ui";
import { Download } from "lucide-react";

/**
 * «Exportar»: the list's records — its question on screen, filter and order, every page — as a
 * spreadsheet (`csvOf`), saved by the browser. Offered when the entity has an `export`
 * operation (its contract publishes one); `null` otherwise. `EntityList` has it by itself; a list
 * drawn by hand puts it in its own dock:
 *
 *     const exporting = useListExport(listing);
 *     <List.Dock actions={exporting === null ? [] : [exporting]} />
 *
 * Context: the server writes the export (JSON Lines, read as it streams: no page of the list is
 * fetched to build it, so a million rows is the server's work, not the page's), and this writes
 * what a person opens: the model's words as headers, the region's separator and decimal.
 */
export function useListExport<T extends AnyRecord>(
  listing: Listing<T>,
  enabled = true,
): DockAction | null {
  const { operations, locale } = useGlobalContext();
  const toast = useToastIfAny();
  const exporting = listing.entity.operations.export;
  if (!enabled || exporting === undefined) return null;
  return {
    id: "export",
    label: frameworkCopy().list.export,
    icon: Download,
    tucked: true,
    onSelect: () => {
      // The question on screen without its page: every record it keeps, in its order — of a tree,
      // every level of it and not the first one, which is only how it opens.
      const onScreen =
        listing.pinned === undefined
          ? (listing.searched ?? listing.question)
          : listing.question;
      const { pagination: _page, ...asked } = onScreen;
      void operations
        .call<FileDownload>(exporting, { ...listing.input, criteria: asked, format: "jsonl" })
        .then((download) => download.blob())
        .then((blob) => blob.text())
        .then((text) =>
          browserDownloads().share({
            name: fileNameOf(listing.meta, locale),
            type: "text/csv;charset=utf-8",
            content: csvOf(
              text.split("\n"),
              exportColumnsOf(listing.meta, locale),
              regionOf(),
            ),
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

function fileNameOf(meta: Listing<AnyRecord>["meta"], locale: string | undefined): string {
  const name = nameOf(meta, locale) || "export";
  return `${name.toLowerCase().replace(/\s+/g, "-")}.csv`;
}
