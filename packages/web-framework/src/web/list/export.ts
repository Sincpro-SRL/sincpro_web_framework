"use client";

import type { Download as FileDownload } from "@sincpro/client-framework";
import { type AnyRecord, nameOf } from "@sincpro/criteria";
import { frameworkCopy } from "@sincpro/web-framework/core/copy";
import { csvOf, exportColumnsOf } from "@sincpro/web-framework/core/export";
import { useGlobalContext } from "@sincpro/web-framework/react/globalContext";
import type { Listing } from "@sincpro/web-framework/react/useListing";
import { refusalNotice } from "@sincpro/web-framework/web/entity/records";
import { type DockAction, useToastIfAny } from "@sincpro/web-ui";
import { Download } from "lucide-react";

/**
 * «Exportar»: the list's records — its question on screen, filter and order, every page — as a
 * spreadsheet (`core/export`), saved by the browser. Offered when the entity has an `export`
 * operation (its contract publishes one); `null` otherwise.
 *
 * Context: the server writes the export (JSON Lines, read as it streams: no page of the list is
 * fetched to build it, so a million rows is the server's work, not the page's), and this writes
 * what a person opens: the model's words as headers, the region's separator and decimal.
 */
export function useListExport<T extends AnyRecord>(
  listing: Listing<T>,
  enabled: boolean,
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
        .then((text) => {
          const csv = csvOf(
            text.split("\n"),
            exportColumnsOf(listing.meta, locale),
            regionOf(),
          );
          save(
            new Blob([csv], { type: "text/csv;charset=utf-8" }),
            fileNameOf(listing.meta, locale),
          );
        })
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

/** Saved by the browser, as a link the person followed. */
function save(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
