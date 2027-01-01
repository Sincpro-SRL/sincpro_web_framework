import type { AnyRecord } from "@sincpro/criteria";
import type { Hole } from "@sincpro/web-framework/domains/common/entrypoints";
import type { RelatedLink } from "@sincpro/web-framework/domains/screens/components/recordScreen/links";
import type { MetricsProps, SmartLink } from "@sincpro/web-ui";
import type { ComponentType, ReactNode } from "react";

/** What `RecordScreen.Metrics` takes: its figures, and what they are called together. Not `ordered`: the
 *  ones another context adds are no step of a way. */
export type RecordMetricsProps = Omit<MetricsProps, "children" | "ordered"> & {
  children?: ReactNode;
};

/** What another bounded context adds to a record's screen: any of the four. */
export type RecordAddition<T extends AnyRecord = AnyRecord> = {
  /** Drawn in the paper, where the screen writes `RecordScreen.Added`. It reads the record with
   *  `useScreenRecord(entity)`, and draws nothing for whoever may not see it. */
  Block?: ComponentType | undefined;
  /** Its `<Action>`s on the record, after the screen's own. */
  Actions?: ComponentType | undefined;
  /** How the record stands for it, in figures — web-ui `Metric`s —, after the screen's own
   *  (`RecordScreen.Metrics`): what a member owes. It reads the record as `Block` does. */
  Metrics?: ComponentType | undefined;
  /** What hangs off the record, after the screen's own (`RecordScreen links`). */
  links?: ((record: T) => readonly (SmartLink | RelatedLink | Hole)[]) | undefined;
};
