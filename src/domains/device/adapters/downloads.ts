import type { FileSharing } from "@sincpro/client-framework";

/** A file given to a person by the browser: it downloads it, as a link they followed. */
export function browserDownloads(): FileSharing {
  return {
    async share({ name, type, content }) {
      const url = URL.createObjectURL(new Blob([content as BlobPart], { type }));
      const link = document.createElement("a");
      link.href = url;
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 0);
    },
  };
}
