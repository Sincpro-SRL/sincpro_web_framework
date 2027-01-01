"use client";

import {
  attachmentOf,
  attachmentsOf,
} from "@sincpro/web-framework/domains/fields/domain/files";
import { type AttachmentFile, FilePreviewDialog, FileValue } from "@sincpro/web-ui";
import { type SyntheticEvent, useState } from "react";

/* The window is drawn in the page and belongs, for React, to the row that holds the name: what
   is pressed in it is not a press on the row. */
const stay = (event: SyntheticEvent) => event.stopPropagation();

/** What a `<FileShown>` takes: the file, and the ones it is one of. */
export type FileShownProps = {
  /** The file to look at; `null`, none: nothing is drawn. */
  file: AttachmentFile | null;
  /** The ones it is one of: the window goes from one to the next. */
  among?: readonly AttachmentFile[];
  /** `sm`, a table's line — the default —; `md`, a record's field. */
  size?: "sm" | "md";
};

/**
 * A file a record holds, looked at where it is: its name opens it over the page — the receipt,
 * the photo of the damage, the call —, and closing it leaves the record as it was.
 *
 *     <FileShown file={attachmentOf(invoice.record.receipt)} size="md" />
 *
 * Context: the name downloaded it, so telling one receipt from another was a trip to the
 * downloads folder per row. What it is decides how it is drawn (web-ui's `FilePreview`): a PDF by
 * pages, a photo closer and turned, a video and a recording played, an Office file handed to its
 * program. The download is beside the name in a record, and in the window everywhere. A file the
 * server gave no link for is only named.
 */
export function FileShown({ file, among, size }: FileShownProps) {
  const [open, setOpen] = useState<AttachmentFile | null>(null);
  if (file === null) return null;
  return (
    <>
      <FileValue
        file={file}
        size={size}
        onOpen={file.url === undefined ? undefined : setOpen}
      />
      <span
        role="presentation"
        className="contents"
        onClick={stay}
        onDoubleClick={stay}
        onPointerDown={stay}
        onKeyDown={stay}
      >
        <FilePreviewDialog
          file={open}
          files={among}
          onOpen={setOpen}
          onClose={() => setOpen(null)}
        />
      </span>
    </>
  );
}

/**
 * The files a value holds — one or several —, in one line: the first by its picture, how many
 * more, and the window that goes through all of them. Nothing when it holds none.
 *
 *     <FilesShown value={delivery.photos} />
 */
export function FilesShown({ value, size }: { value: unknown; size?: "sm" | "md" }) {
  const only = attachmentOf(value);
  const files = only === null ? attachmentsOf(value) : [only];
  const [first, ...rest] = files;
  if (first === undefined) return null;
  return (
    <span className="flex min-w-0 items-center gap-2">
      <FileShown file={first} among={files} size={size} />
      {rest.length === 0 ? null : (
        <span className="shrink-0 text-meta text-muted">+{rest.length}</span>
      )}
    </span>
  );
}
