import { renditionUrl, storedFileOf, storedFilesOf } from "@sincpro/web-framework/core/files";
import type { SendingFile } from "@sincpro/web-framework/react/useUploads";
import type { AttachmentFile } from "@sincpro/web-ui";

/**
 * A stored file as web-ui draws one (`AttachmentFile`): its name, type and size, its link, and
 * the `thumb` rendition as its thumbnail — so a list of fifty photos loads fifty thumbnails.
 * `null` when the value is no file.
 *
 *     attachmentOf(organo.foto)   -> { id: "fotos/01a1e.jpg", name: "Directorio.jpg", url, thumbnail }
 */
export function attachmentOf(value: unknown): AttachmentFile | null {
  const file = storedFileOf(value);
  if (file === null) return null;
  const thumbnail = renditionUrl(file, "thumb");
  return {
    id: file.key,
    name: file.name,
    type: file.content_type,
    size: file.size,
    ...(file.url === undefined ? {} : { url: file.url }),
    ...(thumbnail === undefined ? {} : { thumbnail }),
  };
}

/**
 * A file on its way (`useUploads`) as web-ui draws one: how far it is, or why it did not get there
 * and whether the same one is worth sending again.
 *
 *     <Attachments files={[...attachmentsOf(photos), ...uploads.files.map(attachmentOfSending)]} … />
 *
 * It has no picture: a `thumbnail` made of the file is an address somebody has to give back
 * (`URL.revokeObjectURL`), so it is the screen's that draws it.
 */
export function attachmentOfSending({
  id,
  file,
  percent,
  error,
  retryable,
}: SendingFile): AttachmentFile {
  return {
    id,
    name: file.name,
    type: file.type,
    size: file.size,
    ...(error === null
      ? { status: "uploading", progress: percent ?? 0 }
      : { status: "failed", error, retryable }),
  };
}

/** The files a field of several holds, each as web-ui draws one. */
export function attachmentsOf(value: unknown): AttachmentFile[] {
  return storedFilesOf(value).flatMap((one) => attachmentOf(one) ?? []);
}
