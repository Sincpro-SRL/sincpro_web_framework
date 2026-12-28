"use client";

import type { Entity } from "@sincpro/client-framework";
import { useFramework } from "@sincpro/web-framework/react/context";
import type { Editing, RecordReading } from "@sincpro/web-framework/react/useRecord";
import { attachmentOf } from "@sincpro/web-framework/web/files";
import { FileShown } from "@sincpro/web-framework/web/FileShown";
import { FileControl } from "@sincpro/web-framework/web/record/fileControl";
import { FilesControl, type FilesLook } from "@sincpro/web-framework/web/record/filesControl";
import {
  FieldBlock,
  type FieldPiece,
  FieldPlace,
  Refusal,
  useDrawnField,
} from "@sincpro/web-framework/web/record/recordField/place";
import { ReadValue } from "@sincpro/web-ui";
import { memo } from "react";

/** What a file needs besides its field: it travels apart from the record, and a save waits for
 *  it. */
export type SentApart = {
  isImage: boolean;
  entity: Entity;
  recordId: string;
  /** What the record holds as saved. */
  stored: unknown;
  hold: Editing["hold"];
  notSent: Editing["notSent"];
  refresh: RecordReading<unknown>["refresh"];
  /** Another edit — another record, a discarded one —, or another field drawn in the same place,
   *  starts with nothing on its way. */
  sitting: string;
};

/**
 * What is done when the backend put a file in the record by itself: a write no operation
 * announced. Said, what was remembered of the record is forgotten, and its list reads it again as
 * this form does.
 */
function useStoredApart({
  entity,
  recordId,
  refresh,
}: Pick<SentApart, "entity" | "recordId" | "refresh">): () => void {
  const { changes } = useFramework();
  return () => {
    changes.announce({
      operation: `${entity.key}.upload`,
      entities: [entity.model],
      keys: recordId === "" ? {} : { [entity.model]: [recordId] },
    });
    refresh();
  };
}

/** What a save has to know of a file: that it is on its way, that it did not get there. */
const sendingOf = ({ name, hold, notSent }: FieldPiece & SentApart) => ({
  onSending: (work: Promise<boolean>) => hold(work, name),
  onNotSent: (is: boolean) => notSent(name, is),
});

/**
 * A file is ONE value — its picture or its kind, the name it was sent with, its type and size —,
 * never a section of its parts. Another one is given through the application's uploads
 * (`FrameworkProvider uploads`); without them, it is only read.
 */
export const FileField = memo(function FileField(field: FieldPiece & SentApart & FilesLook) {
  const drawn = useDrawnField(field);
  const { uploads } = useFramework();
  const storedApart = useStoredApart(field);
  const { control } = drawn;
  const file = attachmentOf(field.value);
  return (
    <FieldPlace field={field} drawn={drawn}>
      {!field.isReadonly && uploads !== undefined ? (
        <FileControl
          key={field.sitting}
          {...sendingOf(field)}
          camera={field.camera}
          microphone={field.microphone}
          accept={field.accept}
          control={control}
          image={field.isImage}
          stored={field.stored}
          onKept={({ value: kept }) => {
            if (kept !== undefined) control.set(kept);
            else storedApart();
          }}
        />
      ) : file === null ? (
        <ReadValue value="—" />
      ) : (
        <FileShown file={file} size="md" />
      )}
    </FieldPlace>
  );
});

/** Several — the photos of a delivery — are a block, as any list inside a record is. */
export const FilesField = memo(function FilesField(
  field: FieldPiece & SentApart & FilesLook,
) {
  const { control } = useDrawnField(field);
  const storedApart = useStoredApart(field);
  return (
    <FieldBlock field={field}>
      <div className="flex min-w-0 flex-col gap-1">
        <FilesControl
          key={field.sitting}
          {...sendingOf(field)}
          camera={field.camera}
          microphone={field.microphone}
          accept={field.accept}
          layout={field.layout}
          max={field.max}
          control={control}
          image={field.isImage}
          onStored={storedApart}
        />
        <Refusal>{field.error}</Refusal>
      </div>
    </FieldBlock>
  );
});
