"use client";

import { type AttachmentFile, FilePreviewDialog, FileValue } from "@sincpro/web-ui";
import { type SyntheticEvent, useState } from "react";

/* The window is drawn in the page and belongs, for React, to the row that holds the name: what
   is pressed in it is not a press on the row. */
const stay = (event: SyntheticEvent) => event.stopPropagation();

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
export function FileShown({
  file,
  among,
  size,
}: {
  file: AttachmentFile | null;
  /** The ones it is one of: the window goes from one to the next. */
  among?: readonly AttachmentFile[];
  /** `sm`, a table's line — the default —; `md`, a record's field. */
  size?: "sm" | "md";
}) {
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
