"use client";

import type { Published } from "@sincpro/web-framework/core/files";
import { relatedOf } from "@sincpro/web-framework/core/related";
import { useUploads } from "@sincpro/web-framework/react/useUploads";
import { attachmentOf } from "@sincpro/web-framework/web/files";
import type { FieldControl } from "@sincpro/web-framework/web/record/control";
import type { FileLook } from "@sincpro/web-framework/web/record/fileControl";
import { useNotSent } from "@sincpro/web-framework/web/record/notSent";
import { type AttachmentFile, Attachments, FilePreviewDialog } from "@sincpro/web-ui";
import { useEffect, useRef, useState } from "react";

/** How several files are given, the screen's way (`RecordField file`). */
export type FilesLook = FileLook & {
  /** `grid`: each by its picture, recognised by looking — by default, for pictures —; `list`: a
   *  line per file. */
  layout?: "grid" | "list";
  /** At most this many per batch; the zone says how many it left out. */
  max?: number;
};

/**
 * The files a record holds — the photos of a delivery, the papers of an import —, given by a
 * person: several at a time, each with its progress, its refusal in the copy's words and its
 * retry; looked at one after another; taken away with a way back until the record is saved.
 *
 * Context: sincpro_framework publishes `list[StoredFile]` as the same field of a file, `many`. Read
 * as any list inside a record it was a table of lines, with the storage key and the type of each to
 * type in. The field holds the list whole and in order — what the record brought, and for each new
 * one what the application answered (`Published.value`) —, saved with the record as any field: a
 * file taken away is gone when the record is saved, and «Discard» brings it back.
 */
export function FilesControl({
  control,
  image = false,
  camera = image,
  microphone,
  accept = image ? "image/*" : undefined,
  layout = image ? "grid" : "list",
  max,
  onStored,
  onSending,
  onNotSent,
}: FilesLook & {
  control: FieldControl;
  /** Pictures: their dialog offers images only, and they are drawn as a grid. */
  image?: boolean;
  /** The application answered no value for one: the backend already put it in the record, which
   *  is to be read again (`RecordReading.refresh`). */
  onStored?: () => void;
  /** Told of each file as it leaves: it answers whether it got there (`Editing.hold`: a save
   *  pressed meanwhile waits for it). */
  onSending?: (work: Promise<boolean>) => void;
  /** Whether it shows one that did not get there (`Editing.notSent`). */
  onNotSent?: (is: boolean) => void;
}) {
  const uploads = useUploads(control.about ?? { entity: "", id: null, field: control.label });
  const { items, partial } = relatedOf<unknown>(control.value);
  // The list as it is NOW: two files that arrive together are both added to it.
  const held = useRef(items);
  held.current = items;
  // The ones sent from here, by what the field holds of each: how it is drawn, and its place.
  const [sent] = useState(() => new Map<unknown, { shown: AttachmentFile; order: number }>());
  const [pictures] = useState(() => new Map<File, string>());
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      for (const address of pictures.values()) URL.revokeObjectURL(address);
      pictures.clear();
    };
  }, [pictures]);
  useNotSent(
    uploads.files.some(({ error }) => error !== null),
    onNotSent,
  );
  const [open, setOpen] = useState<AttachmentFile | null>(null);
  const removed = useRef(new Map<string, unknown>());
  // The place each was given in, until it is taken out.
  const orders = useRef(new Map<string, number>());
  const turn = useRef(0);

  /** A file of this machine, seen from here until the record brings the stored one. */
  const localOf = (id: string, file: File): AttachmentFile => {
    const url = pictures.get(file) ?? URL.createObjectURL(file);
    pictures.set(file, url);
    return { id, name: file.name, type: file.type, size: file.size, url };
  };
  const write = (next: unknown[]) => {
    held.current = next;
    control.set(next);
  };
  const shownOf = (value: unknown): AttachmentFile =>
    attachmentOf(value) ??
    // Sent before this screen was open — a draft's —: the field knows only its id.
    sent.get(value)?.shown ?? { id: String(value), name: control.label };
  // The same value twice — an application that names a file by its content — is two files.
  const seen = new Map<string, number>();
  const stored = items.map((value) => {
    const shown = shownOf(value);
    const times = (seen.get(shown.id) ?? 0) + 1;
    seen.set(shown.id, times);
    return times === 1 ? shown : { ...shown, id: `${shown.id} ${times}` };
  });
  const files: AttachmentFile[] = [
    ...stored,
    ...uploads.files.map(({ id, file, progress, error }): AttachmentFile => {
      const { url, ...local } = localOf(id, file);
      return {
        ...local,
        ...(file.type.startsWith("image/") ? { thumbnail: url } : {}),
        ...(error === null
          ? { status: "uploading", progress: Math.round((progress ?? 0) * 100) }
          : { status: "failed", error }),
      };
    }),
  ];
  const window = (
    <FilePreviewDialog
      file={open}
      files={files}
      onOpen={setOpen}
      onClose={() => setOpen(null)}
    />
  );
  if (control.readonly || partial || !uploads.available)
    return (
      <>
        <Attachments
          files={files}
          onOpen={setOpen}
          layout={layout}
          label={control.label}
          mode="read"
        />
        {window}
      </>
    );

  /** Once it is there, it goes where it was given: a batch keeps its order, whichever arrives
   *  first. */
  const take = (id: string, file: File, sending: Promise<Published | undefined>) => {
    const order = orders.current.get(id) ?? 0;
    const work = sending.then((published) => {
      // Taken out by the person: nothing a save has to wait for, or stop at.
      if (published === undefined) return !orders.current.has(id);
      if (published.value === undefined) {
        onStored?.();
        return true;
      }
      sent.set(published.value, { shown: localOf(id, file), order });
      const at = held.current.findLastIndex((one) => (sent.get(one)?.order ?? -1) < order);
      write(held.current.toSpliced(at + 1, 0, published.value));
      return true;
    });
    onSending?.(work);
  };
  const add = (given: readonly File[]) => {
    for (const file of given) {
      const { id, published } = uploads.send(file);
      orders.current.set(id, (turn.current += 1));
      take(id, file, published);
    }
  };
  const again = (file: AttachmentFile) => {
    const one = uploads.files.find(({ id }) => id === file.id);
    if (one !== undefined) take(one.id, one.file, uploads.retry(one.id));
  };
  const remove = (file: AttachmentFile) => {
    const at = stored.findIndex(({ id }) => id === file.id);
    if (at < 0) {
      orders.current.delete(file.id);
      return uploads.remove(file.id);
    }
    removed.current.set(file.id, held.current[at]);
    write(held.current.toSpliced(at, 1));
  };
  const restore = (file: AttachmentFile, at: number) => {
    // Its notice outlives a «Discard», which already brought it back with another edit.
    if (!mounted.current) return;
    write(held.current.toSpliced(at, 0, removed.current.get(file.id)));
  };

  return (
    <>
      <Attachments
        files={files}
        onAdd={add}
        onRemove={remove}
        onRestore={restore}
        // One nobody takes is not taken the second time either: with nothing else, no retry.
        onRetry={uploads.files.some(({ retryable }) => retryable) ? again : undefined}
        onOpen={setOpen}
        accept={accept}
        max={max}
        layout={layout}
        camera={camera}
        microphone={microphone}
        label={control.label}
        mode="edit"
      />
      {window}
    </>
  );
}
