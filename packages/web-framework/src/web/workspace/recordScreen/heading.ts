import { type AnyRecord, nameOf } from "@sincpro/criteria";
import { frameworkCopy } from "@sincpro/web-framework/core/copy";
import type { RecordSummary } from "@sincpro/web-framework/core/summary";
import type { RecordReading } from "@sincpro/web-framework/react/useRecord";
import { presentationOf, stateToneOf } from "@sincpro/web-framework/web/entity/presentation";
import type {
  RecordScreenOptions,
  RecordTag,
} from "@sincpro/web-framework/web/workspace/recordScreen/options";
import type { DockMoment } from "@sincpro/web-ui";

/** What a record's heading says: web-ui `Record`'s `identity`. */
export type RecordHeading = {
  title: string;
  subtitle: string | undefined;
  tag: RecordTag | undefined;
};

/**
 * The heading of a record: its name, the line under it and its tag, each the screen's way when it
 * has one, else the model's (`summary`). A new one is named as what is being created, and one that
 * is not read yet has no name.
 */
export function headingOf<T extends AnyRecord>(
  reading: RecordReading<T>,
  summary: RecordSummary | undefined,
  options: Pick<RecordScreenOptions<T>, "title" | "subtitle" | "tag" | "creating">,
): RecordHeading {
  const { entity, meta, locale } = reading;
  if (summary === undefined || reading.status !== "ready") {
    const creating = () =>
      options.creating ?? frameworkCopy().record.creating(nameOf(meta, locale) || "");
    return {
      title: reading.isNew ? creating() : "",
      subtitle: undefined,
      tag: undefined,
    };
  }
  const { record } = reading;
  const tag: RecordTag | undefined =
    summary.state === null
      ? undefined
      : { label: summary.state, tone: stateToneOf(entity, meta, record) };
  return {
    title: options.title?.(record, summary.name ?? undefined) ?? summary.name ?? "",
    subtitle:
      options.subtitle?.(record, summary.type ?? undefined) ?? summary.type ?? undefined,
    tag: options.tag?.(record, tag) ?? tag,
  };
}

/** The application's word on a record's moment, for the dock: the screen's, else the entity's. */
export function momentOf<T extends AnyRecord>(
  reading: RecordReading<T>,
  own: RecordScreenOptions<T>["moment"],
): DockMoment | undefined {
  if (reading.status !== "ready") return undefined;
  return own?.(reading.record) ?? presentationOf(reading.entity).moment?.(reading.record);
}
