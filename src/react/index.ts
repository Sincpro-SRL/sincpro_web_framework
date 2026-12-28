/**
 * The state of a list and a record and the gestures that drive them. It draws nothing — no
 * DOM, no design system — so a screen can drop `EntityList` and still keep it. `make doctor`
 * keeps it that way.
 */
export { AdditionsProvider, useAdded } from "@sincpro/web-framework/react/additions";
export {
  AggregatesProvider,
  type AggregatesProviderProps,
  useAggregate,
  useAggregatesContext,
  useJoinedAggregate,
} from "@sincpro/web-framework/react/aggregates/context";
export type {
  AggregateDeclaration,
  AggregateDeclarations,
  AggregateReading,
  AggregateReadings,
  AggregateRecords,
  AggregateResource,
  SettledAggregate,
  SettledAggregates,
} from "@sincpro/web-framework/react/aggregates/declaration";
export {
  type Aggregates,
  type AggregatesOptions,
  type AggregatesOutcome,
  useAggregates,
} from "@sincpro/web-framework/react/aggregates/useAggregates";
export {
  FrameworkProvider,
  type FrameworkProviderProps,
  ModelDefinitions,
  type People,
  useEntityFor,
  useFramework,
} from "@sincpro/web-framework/react/context";
export { HydrationBoundary } from "@sincpro/web-framework/react/hydration";
export { ReadingsBoundary } from "@sincpro/web-framework/react/readings";
export {
  type ListScope,
  ListScopeProvider,
  useListScope,
} from "@sincpro/web-framework/react/scope";
export { BATCH_LIMIT, type BatchOptions } from "@sincpro/web-framework/react/useBatch";
export {
  type BatchCommandState,
  useBatchCommand,
} from "@sincpro/web-framework/react/useBatchCommand";
export { useBatchEdit } from "@sincpro/web-framework/react/useBatchEdit";
export {
  type CommandState,
  type Rehearsal,
  useCommand,
  useOperationCommand,
} from "@sincpro/web-framework/react/useCommand";
export { useContextValues } from "@sincpro/web-framework/react/useContextValues";
export {
  type Conversation,
  useConversation,
} from "@sincpro/web-framework/react/useConversation";
export { useCount } from "@sincpro/web-framework/react/useCount";
export { type CountAsked, useCounts } from "@sincpro/web-framework/react/useCounts";
export { useEntityConversation } from "@sincpro/web-framework/react/useEntityConversation";
export { type Groups, useGroups } from "@sincpro/web-framework/react/useGroups";
export { useHistory } from "@sincpro/web-framework/react/useHistory";
export {
  type Interaction,
  type InteractionGestures,
  type StateOf,
  useInteraction,
} from "@sincpro/web-framework/react/useInteraction";
export {
  type Listing,
  type ListingOptions,
  type ListingTree,
  type Paging,
  useListing,
} from "@sincpro/web-framework/react/useListing";
export { excluding, type Lookup, useLookup } from "@sincpro/web-framework/react/useLookup";
export { useNameOf, useNamesOf } from "@sincpro/web-framework/react/useNameOf";
export { usePeopleOf } from "@sincpro/web-framework/react/usePeopleOf";
export {
  type PivotAxes,
  type PivotReading,
  usePivot,
} from "@sincpro/web-framework/react/usePivot";
export { useQueryCache } from "@sincpro/web-framework/react/useQueryCache";
export {
  type AbsentRecord,
  type Editing,
  type ReadyRecord,
  type RecordReading,
  useRecord,
} from "@sincpro/web-framework/react/useRecord";
export {
  type LifecycleAction,
  type RecordLifecycleActions,
  useRecordLifecycle,
} from "@sincpro/web-framework/react/useRecordLifecycle";
export { useRelated } from "@sincpro/web-framework/react/useRelated";
export {
  type ChosenGroup,
  type ListSelection,
  splitOf,
  useChosenGroups,
  useSelection,
} from "@sincpro/web-framework/react/useSelection";
export {
  type ServiceCommand,
  useServiceCommand,
} from "@sincpro/web-framework/react/useServiceCommand";
export {
  type ServiceQuery,
  type ServiceQueryOptions,
  useServiceQuery,
} from "@sincpro/web-framework/react/useServiceQuery";
export {
  type CountedStage,
  type StageCounts,
  useStages,
} from "@sincpro/web-framework/react/useStages";
export { useSummaryOf } from "@sincpro/web-framework/react/useSummary";
export { useTextOf, type ValueTexts } from "@sincpro/web-framework/react/useTextOf";
export {
  type TreeBranches,
  type TreeOptions,
  useTree,
} from "@sincpro/web-framework/react/useTree";
export { type Upload, useUpload } from "@sincpro/web-framework/react/useUpload";
export {
  type SendingFile,
  type UploadsInCourse,
  useUploads,
} from "@sincpro/web-framework/react/useUploads";
export { useWrites } from "@sincpro/web-framework/react/useWrites";
