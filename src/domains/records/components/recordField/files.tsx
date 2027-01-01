"use client";

import { changeNamesOf } from "@sincpro/client-framework";
import type { Editing, RecordReading } from "@sincpro/client-framework/react";
import { useGlobalContext } from "@sincpro/client-framework/react";
import type { RecordDefinition } from "@sincpro/client-framework/records";
import {
  attachmentOf,
  attachmentsOf,
  FileControl,
  FilesControl,
  type FilesLook,
} from "@sincpro/web-framework/domains/fields/entrypoints";
import { FilesShown } from "@sincpro/web-framework/domains/fields/entrypoints/internal";
import {
  FieldBlock,
  type FieldPiece,
  FieldPlace,
  Refusal,
  useDrawnField,
} from "@sincpro/web-framework/domains/records/components/recordField/place";
import { ReadValue } from "@sincpro/web-ui";
import { memo } from "react";

/** What a file needs besides its field: it travels apart from the record, and a save waits for
 *  it. */
export type SentApart = {
  isImage: boolean;
  definition: RecordDefinition;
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
  definition,
  recordId,
  refresh,
}: Pick<SentApart, "definition" | "recordId" | "refresh">): () => void {
  const { changes } = useGlobalContext();
  return () => {
    const entities = changeNamesOf(definition);
    const keys = entities.map((name) => [name, [recordId]] as const);
    changes.announce({
      operation: `${definition.key}.upload`,
      entities,
      keys: recordId === "" ? {} : Object.fromEntries(keys),
    });
    refresh();
  };
}

/** What a save has to know of a file: that it is on its way, that it did not get there. */
const sendingOf = ({ name, hold, notSent }: FieldPiece & SentApart) => ({
  onSending: (work: Promise<boolean>) => hold(work, name),
  onNotSent: (is: boolean) => notSent(name, is),
});

/** Files that are read and not given: those of a value the record embeds, or of one of its lines —
 *  no field of the record a file could be sent to. */
export const ShownFiles = memo(function ShownFiles(field: FieldPiece) {
  const read = { ...field, isReadonly: true };
  const drawn = useDrawnField(read);
  return (
    <FieldPlace field={read} drawn={drawn}>
      <ReadFiles value={field.value} />
    </FieldPlace>
  );
});

function ReadFiles({ value }: { value: unknown }) {
  const isEmpty = attachmentOf(value) === null && attachmentsOf(value).length === 0;
  return isEmpty ? <ReadValue value="—" /> : <FilesShown value={value} size="md" />;
}

/**
 * A file is ONE value — its picture or its kind, the name it was sent with, its type and size —,
 * never a section of its parts. Another one is given through the application's uploads
 * (`GlobalContext uploads`); without them, it is only read.
 */
export const FileField = memo(function FileField(field: FieldPiece & SentApart & FilesLook) {
  const drawn = useDrawnField(field);
  const { uploads } = useGlobalContext();
  const storedApart = useStoredApart(field);
  const { control } = drawn;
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
      ) : (
        <ReadFiles value={field.value} />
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
