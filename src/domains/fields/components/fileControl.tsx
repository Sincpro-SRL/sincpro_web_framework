"use client";

import type { Published } from "@sincpro/client-framework/files";
import { useUpload } from "@sincpro/client-framework/react";
import { FileShown } from "@sincpro/web-framework/domains/fields/components/FileShown";
import type { FieldControl } from "@sincpro/web-framework/domains/fields/domain/fieldControl";
import { attachmentOf } from "@sincpro/web-framework/domains/fields/domain/files";
import { useNotSent } from "@sincpro/web-framework/domains/fields/domain/notSent";
import {
  type AttachmentFile,
  type CameraMode,
  DropZone,
  type MicrophoneOptions,
} from "@sincpro/web-ui";
import { useRef, useState } from "react";

/** How a file is given, the screen's way (`RecordField file`). */
export type FileLook = {
  /** Offers the device's camera beside the file dialog — «Take a photo» — where there is one. By
   *  default, for a picture; `"video"` or `"both"` for a field that keeps a recording. */
  camera?: boolean | CameraMode;
  /** Offers to record a voice note — heard before it is given — where there is a microphone:
   *  what a visit found, said on the way out. `{ maxSeconds }` for how long it may be. */
  microphone?: boolean | MicrophoneOptions;
  /** What the file dialog offers first, as an input's `accept`. By default pictures for a
   *  picture, anything for a file. What it may be is still the backend's. */
  accept?: string;
};

/** What a `<FileControl>` takes: its field, how a file is given, and who is told of it. */
export type FileControlProps = FileLook & {
  /** The field: its value, how to change it, and its state. */
  control: FieldControl;
  /** A picture: the zone's dialog offers images only. What it may be is still the backend's. */
  image?: boolean;
  /** What the record holds as saved: what a file sent and not saved yet gives way to when it is
   *  taken back. Absent, what the field held before it. */
  stored?: unknown;
  /** What to do once the bytes are there; by default the field takes `Published.value`. */
  onKept?: (published: Published) => void;
  /** Told of each file as it leaves: it answers whether it got there (`Editing.hold`: a save
   *  pressed meanwhile waits for it). */
  onSending?: (work: Promise<boolean>) => void;
  /** Whether it shows one that did not get there (`Editing.notSent`). */
  onNotSent?: (is: boolean) => void;
};

/**
 * A record's file or picture, given by a person: what it holds now — its picture or its kind,
 * the name it was sent with —, in the zone that takes another — dropped, pasted or chosen —, its
 * bytes sent where the application says (`uploads`) with their progress, a cancel, a retry, and a
 * refusal in the copy's words by the backend's reason. A file sent and not saved yet may be taken
 * back: the field returns to what it held; one that did not get there, taken out.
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
  camera = image,
  microphone,
  accept = image ? "image/*" : undefined,
  stored: saved,
  onKept,
  onSending,
  onNotSent,
}: FileControlProps) {
  const upload = useUpload(control.about ?? { entity: "", id: null, field: control.label });
  // The file just sent, shown by its name while the field holds what it answered — until the
  // record holds it as a stored file, or the edit is discarded.
  const [sent, setSent] = useState<{
    file: AttachmentFile;
    value: unknown;
    /** What the field held before it. */
    before: unknown;
  } | null>(null);
  // The field holds what the application answered for the file just sent, and it is not saved.
  const taken =
    sent !== null &&
    sent.value !== undefined &&
    sent.value === control.value &&
    JSON.stringify(sent.value) !== JSON.stringify(saved);
  const stored = attachmentOf(control.value);
  const shown =
    stored ?? (sent !== null && (sent.value === undefined || taken) ? sent.file : null);
  const [last, setLast] = useState<File | null>(null);
  // Which file is the one: another in its place, or none, and what became of it is nobody's.
  const turn = useRef(0);
  const cancel = () => {
    turn.current += 1;
    upload.cancel();
  };
  // Shown by its name while there is nothing else to show, with the way to take it out.
  const failed = upload.error !== null && shown === null ? last : null;
  useNotSent(failed !== null, onNotSent);
  const send = async (file: File): Promise<boolean> => {
    setLast(file);
    const own = (turn.current += 1);
    const published = await upload.send(file);
    if (published === undefined) return turn.current !== own;
    setSent({
      file: { id: file.name, name: file.name, type: file.type, size: file.size },
      value: published.value,
      before: taken ? sent.before : control.value,
    });
    if (onKept !== undefined) onKept(published);
    else if (published.value !== undefined) control.set(published.value);
    return true;
  };
  const take = (file: File) => {
    const work = send(file);
    onSending?.(work);
  };
  const held =
    shown !== null ? (
      <FileShown file={shown} size="md" />
    ) : failed !== null ? (
      <span className="min-w-0 truncate">{failed.name}</span>
    ) : undefined;
  if (control.readonly || !upload.available) return held ?? null;
  const takeBack = () => {
    if (sent === null) return;
    control.set(saved === undefined ? sent.before : saved);
    setSent(null);
  };
  return (
    <DropZone
      size="sm"
      onFile={take}
      accept={accept}
      camera={camera}
      microphone={microphone}
      busy={upload.isRunning}
      progress={upload.percent ?? 0}
      fileName={upload.isRunning ? (upload.name ?? undefined) : undefined}
      value={held}
      error={upload.error}
      // Cancelled while it is on its way, taken out when it did not get there, taken back while
      // it is not saved. What is stored is the backend's: this field does not remove it.
      onCancel={upload.isRunning || failed !== null ? cancel : taken ? takeBack : undefined}
      // A refused file is not sent twice: another is chosen. After anything else the same one goes
      // again, through `take`: the field takes what the new link answers.
      onSendAgain={upload.retryable && last !== null ? () => take(last) : undefined}
      invalid={control.invalid || upload.error !== null}
    />
  );
}
