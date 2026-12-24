"use client";

import type { Published } from "@sincpro/web-framework/core/files";
import { useUpload } from "@sincpro/web-framework/react/useUpload";
import { attachmentOf } from "@sincpro/web-framework/web/files";
import type { FieldControl } from "@sincpro/web-framework/web/record/control";
import { type AttachmentFile, DropZone, FileValue } from "@sincpro/web-ui";
import { useRef, useState } from "react";

/**
 * A record's file or picture, given by a person: what it holds now — its picture or its kind,
 * the name it was sent with —, and the zone that takes another — dropped, pasted or chosen —, its
 * bytes sent where the application says (`uploads`) with their progress, a cancel, a retry, and a
 * refusal in the copy's words by the backend's reason.
 *
 * Context: an application saved the record first, then uploaded through a picker of its own.
 * sincpro_framework takes no file inside a Command (#364): its Command asks for an upload id, the
 * bytes go there (`uploadTo`), and the save names it. Once the bytes are there the field holds
 * what the application answered (`Published.value`: the id the save's Command names), and the
 * record is dirty as with any field; when it answered none, the backend already put the file in
 * the record, and `onKept` reads it again.
 */
export function FileControl({
  control,
  image = false,
  onKept,
}: {
  control: FieldControl;
  /** A picture: the zone's dialog offers images only. What it may be is still the backend's. */
  image?: boolean;
  /** What to do once the bytes are there; by default the field takes `Published.value`. */
  onKept?: (published: Published) => void;
}) {
  const upload = useUpload(control.about ?? { entity: "", id: null, field: control.label });
  // The file just sent, shown by its name while the field holds what it answered — until the
  // record holds it as a stored file, or the edit is discarded.
  const [sent, setSent] = useState<{ file: AttachmentFile; value: unknown } | null>(null);
  const stored = attachmentOf(control.value);
  const shown =
    stored ??
    (sent !== null && (sent.value === undefined || sent.value === control.value)
      ? sent.file
      : null);
  const last = useRef<File | null>(null);
  const take = async (file: File) => {
    last.current = file;
    const published = await upload.send(file);
    if (published === undefined) return;
    setSent({
      file: { id: file.name, name: file.name, type: file.type, size: file.size },
      value: published.value,
    });
    if (onKept !== undefined) onKept(published);
    else if (published.value !== undefined) control.set(published.value);
  };
  return (
    <div className="flex min-w-0 flex-col gap-2">
      {shown === null ? null : <FileValue file={shown} size="md" />}
      {control.readonly || !upload.available ? null : (
        <DropZone
          onFile={(file) => void take(file)}
          accept={image ? "image/*" : undefined}
          busy={upload.busy}
          progress={Math.round((upload.progress ?? 0) * 100)}
          fileName={upload.name ?? undefined}
          error={upload.error}
          // Nothing to cancel while nothing is on its way.
          onCancel={upload.busy ? upload.cancel : undefined}
          // Again through `take`: the field takes what the new link answers.
          onRetry={() => (last.current === null ? undefined : void take(last.current))}
          invalid={control.invalid || upload.error !== null}
        />
      )}
    </div>
  );
}
