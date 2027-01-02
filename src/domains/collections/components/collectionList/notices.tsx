"use client";

import { listPart } from "@sincpro/web-framework/domains/collections/components/collectionList/state";
import type { NoProps } from "@sincpro/web-framework/domains/common/entrypoints";
import { frameworkCopy } from "@sincpro/web-framework/domains/common/entrypoints";
import { Callout } from "@sincpro/web-ui";

/** What happened to a gesture on the list: rows moved by someone else, a command refused. */
export const Notices = listPart<NoProps>("Notices", (_props, { notices }) => [
  notices.movedElsewhere ? (
    <Callout key="moved" tone="warn" onDismiss={notices.dismissMoved}>
      {frameworkCopy().list.reorderElsewhere}
    </Callout>
  ) : null,
  notices.refused === null ? null : (
    <Callout key="refused" tone="bad" title={notices.refused.heading}>
      {notices.refused.sentence}
    </Callout>
  ),
  notices.branch === null ? null : (
    <Callout key="branch" tone="bad" title={notices.branch.heading}>
      {notices.branch.sentence}
    </Callout>
  ),
  notices.branchCapped ? (
    <Callout key="branch-capped" tone="warn">
      {frameworkCopy().list.branchCapped}
    </Callout>
  ) : null,
]);
