import { failureOf, type Transport, uploadTo } from "@sincpro/client-framework";
import type { Problem } from "@sincpro/criteria";
import { notStoredCopy, uploadCopy } from "@sincpro/web-framework/core/copy";
import { relatedOf } from "@sincpro/web-framework/core/related";

/**
 * A file a record holds — sincpro_framework's `StoredFile`, as a read answers it: its name as it
 * was sent, its type, its size, a link to see it (`url`), and for a picture its renditions,
 * `thumb` for a list's line and `view` for a record.
 *
 *     holdsFile(meta.fields.foto)                          -> true     (widget "image" or "file")
 *     storedFileOf({ key: "fotos/01a1e.jpg", name: "Directorio.jpg", … })   -> StoredFileValue
 *     storedFileOf("fotos/01a1e.jpg")                      -> null     (a bare key names nothing)
 *     renditionUrl(foto, "thumb")                          -> "/files/cGhv…"   (else the original's)
 *
 * Context: the model publishes such a field as `embedded` with the widget `file` — or `image`,
 * by its presentation —; read as any embedded value it was a section of its parts (key, name,
 * type…) and a list's cell its JSON. Drawn by its widget it is ONE value: the picture and the
 * name it was sent with, the name downloading it (web-ui's `FileValue`).
 */

/** A rendition of a stored picture, as answered. */
export type RenditionValue = {
  name: string;
  key: string;
  content_type: string;
  size: number;
  width: number;
  height: number;
  url?: string;
};

/** A stored file, as answered. */
export type StoredFileValue = {
  key: string;
  name: string;
  content_type: string;
  size: number;
  width?: number | null;
  height?: number | null;
  url?: string;
  renditions?: readonly RenditionValue[];
};

/** The widgets that draw a field as one file: sincpro_framework's `Widget.FILE` / `IMAGE`. */
export const FILE_WIDGETS: ReadonlySet<string> = new Set(["file", "image"]);

/** Whether a field holds a file — drawn as one value, by its widget. */
export function holdsFile(
  field: { widget?: string | undefined } | null | undefined,
): boolean {
  return field?.widget !== undefined && FILE_WIDGETS.has(field.widget);
}

/** The stored file a value is — `null` for nothing, or for anything that is not one. */
export function storedFileOf(value: unknown): StoredFileValue | null {
  if (typeof value !== "object" || value === null) return null;
  const held = value as Partial<StoredFileValue>;
  return typeof held.key === "string" && typeof held.name === "string"
    ? (held as StoredFileValue)
    : null;
}

/** The stored files a value holds: a list of them (`list[StoredFile]`), or a page of one. */
export function storedFilesOf(value: unknown): StoredFileValue[] {
  return relatedOf<unknown>(value).items.flatMap((one) => storedFileOf(one) ?? []);
}

/** Which file a value is, to find it in another answer: a stored one by its key, what an upload
 *  answered by itself. */
const fileIdentityOf = (value: unknown): unknown => storedFileOf(value)?.key ?? value;

/**
 * The files of a field as a person left them, over what the server answered of it since: the ones
 * it holds now, without the ones taken out, with the ones given since — each in its place.
 *
 *     filesOver([a, "up-1"], [a, "up-1", "up-2"], [a, b])   -> [a, b, "up-2"]    (b is up-1, stored)
 *     filesOver([a, b], [b], [a, b, c])                     -> [b, c]            (c, somebody else's)
 *
 * Context: the field holds the list whole, and a file sent travels as the id its upload answered.
 * What was given while a save travelled went out next with the ids of the save before — a photo
 * stored twice, or refused as used —, and a file the backend put by itself in a list with one
 * taken out was nowhere to be seen.
 *
 * `before`: the list the answer is of, `given` the one on the form now.
 */
export function filesOver(
  before: readonly unknown[],
  given: readonly unknown[],
  answered: readonly unknown[],
): unknown[] {
  const places = new Map(answered.map((one, at) => [fileIdentityOf(one), at]));
  const found = before.map((one) => places.get(fileIdentityOf(one)));
  // What was sent as an id comes back as a file: the same ones, in the same order.
  const known = new Set(found);
  const born = answered.flatMap((_, at) => (known.has(at) ? [] : [at]));
  const unknown = before.flatMap((_, at) => (found[at] === undefined ? [at] : []));
  if (born.length === unknown.length)
    for (const [turn, at] of unknown.entries()) found[at] = born[turn];
  const left = new Map(before.map((one, at) => [fileIdentityOf(one), at]));
  const kept = given.flatMap((one) => {
    const at = left.get(fileIdentityOf(one));
    if (at === undefined) return [one];
    const now = found[at];
    return now === undefined ? [] : [answered[now]];
  });
  const theirs = new Set(found);
  return [...kept, ...answered.filter((_, at) => !theirs.has(at))];
}

/** A save that waited for a file, and the file did not get there: nothing was stored. */
export class FileNotSent extends Error {
  constructor(
    /** The fields it was for. */
    readonly fields: readonly string[],
  ) {
    super(notStoredCopy().sentence);
    this.name = "FileNotSent";
  }
}

/** Where to see the rendition `name` of a stored picture — the original's link when it has
 *  none (a file put whole, a picture smaller than the rendition). */
export function renditionUrl(file: StoredFileValue, name: string): string | undefined {
  return file.renditions?.find((one) => one.name === name)?.url ?? file.url;
}

/** What a file being sent is for: the field of a record it goes into. */
export type UploadAbout = {
  /** The entity's key (`aggregate`): `"Organo"`. */
  entity: string;
  /** The record's id — a new one's too, when the framework gave it one —; `null` when none yet. */
  id: string | null;
  /** The field it goes into: `"foto"`, or a rich text's `"cuerpo"` for a picture inside it. */
  field: string;
};

/** Where a file goes, as the application's Command answered it. */
export type Published = {
  /** Where its bytes are sent: the service's `/files/uploads/{id}`, or a bucket's signed URL. */
  link: string;
  /** What the field holds once the bytes are there, as the Command that saves it takes it. The
   *  framework's `Edit` takes the file as the record will hold it (`StoredFile`: its key, name,
   *  type and size) and refuses an id; a Command of the application's may take the upload's id.
   *  Left out when the backend already put it in the record (its Command claims the upload): the
   *  record is read again. */
  value?: unknown;
  /** Where the file is seen — a picture inside a rich text: `/media/…`, a CDN's address. */
  src?: string;
  /** What a picture shows, for whoever cannot see it. */
  alt?: string;
};

/**
 * How a file a person chose reaches the backend — the application's, because sincpro_framework
 * publishes no route for it: a Command of its own asks for an upload id (`ObjectStorage.publish`
 * with `Access.WRITE`, what it may be, how large), and the next Command holds it.
 *
 *     uploads={{
 *       publish: async (file, { entity, id, field }, signal) => {
 *         const { upload_id, key } = await media.execute(new CommandStartUpload(entity, id, field, file.name), { signal });
 *         return {
 *           link: `/files/uploads/${upload_id}`,
 *           value: { key, name: file.name, content_type: file.type, size: file.size },
 *         };
 *       },
 *     }}
 */
export type Uploads = {
  publish: (file: File, about: UploadAbout, signal: AbortSignal) => Promise<Published>;
};

/**
 * A file sent where the application says: asked for its link (`publish`), its bytes sent raw to
 * it (`uploadTo`, client-framework) with the progress a screen draws and the signal that cancels
 * it. Answers what was published; a refusal is the transport's (`uploadRefusalOf` says it).
 *
 * Context: sincpro_framework takes no file inside a Command (#364): the bytes go to an upload id,
 * the same request whether they land on the service or on a bucket. One way in for every place a
 * person gives a file — a record's file field, a picture inside a rich text.
 */
export async function sendFile(
  transport: Transport,
  uploads: Uploads,
  file: File,
  about: UploadAbout,
  options: { signal: AbortSignal; onProgress?: (fraction: number) => void },
): Promise<Published> {
  const published = await uploads.publish(file, about, options.signal);
  const progress = options.onProgress;
  await uploadTo(transport, published.link, file, options.signal, {
    ...(progress === undefined
      ? {}
      : {
          onProgress: ({ loaded, total }: { loaded: number; total: number }) =>
            progress(total > 0 ? loaded / total : 1),
        }),
  });
  return published;
}

/** How much of a transfer went, as a person reads it: 0 to 100, whole. */
export const percentOf = (fraction: number): number =>
  Math.round(Math.min(1, Math.max(0, fraction)) * 100);

/** A size as a person reads it: «5 MB», «300 KB». */
function sizeText(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${Math.round((bytes / (1024 * 1024)) * 10) / 10} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

const problemIn = (error: unknown): Problem | null =>
  typeof error === "object" && error !== null && "problem" in error
    ? (error as { problem: Problem | null }).problem
    : null;

/** The link a file was sent to had ended: another one is asked for each time it is sent. */
const LINK_ENDED: ReadonlySet<string> = new Set([
  "PUBLICATION_EXPIRED",
  "PUBLICATION_USED_UP",
]);

/** Whether the SAME file is worth sending again. Yes when nobody answered — the network —, when
 *  the link had ended, and when the server says it may be tried again; not when it was refused:
 *  too large, of a type not taken, or not allowed there. */
export function isWorthSendingAgain(error: unknown): boolean {
  const status = (error as { status?: unknown } | null)?.status;
  const problem = problemIn(error);
  if (problem === null && typeof status !== "number") return true;
  return LINK_ENDED.has(problem?.reason ?? "") || failureOf(error).retryable;
}

/**
 * Why a file was not taken, in the copy table's words — by the problem's `reason`, with what it
 * disclosed (`max_bytes`, `allowed`), never what a screen believes a file may be.
 *
 *     uploadRefusalOf(transportError)   -> "El archivo pesa más de 5 MB."
 */
export function uploadRefusalOf(error: unknown): string {
  const copy = uploadCopy();
  const problem = problemIn(error);
  const said = problem?.extensions ?? {};
  switch (problem?.reason) {
    case "FILE_TOO_LARGE":
      return copy.tooLarge(
        typeof said["max_bytes"] === "number" ? sizeText(said["max_bytes"]) : null,
      );
    case "FILE_TYPE_NOT_ALLOWED":
      return copy.typeNotAllowed(
        Array.isArray(said["allowed"]) ? said["allowed"].map(String) : [],
      );
    case "FILE_EMPTY":
      return copy.empty;
    case "PUBLICATION_EXPIRED":
    case "PUBLICATION_USED_UP":
      return copy.expired;
    default:
      // Refused by the application's own Command: its sentence says why better than ours.
      return isWorthSendingAgain(error) ? copy.failed : problem?.detail || copy.failed;
  }
}
