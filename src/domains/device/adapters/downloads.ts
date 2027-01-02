import type { FileSharing } from "@sincpro/client-framework/device";
import { downloadFile } from "@sincpro/web-ui";

/** A file given to a person by the browser: it downloads it, as a link they followed. */
export function browserDownloads(): FileSharing {
  return {
    async share({ name, type, content }) {
      downloadFile(new Blob([content as BlobPart], { type }), name);
    },
  };
}
