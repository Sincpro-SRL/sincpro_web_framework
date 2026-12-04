/**
 * The state of a list and a record and the gestures that drive them. It draws nothing — no
 * DOM, no design system — so a screen can drop `EntityList` and still keep it. `make doctor`
 * keeps it that way.
 */
export {
  FrameworkProvider,
  ModelDefinitions,
  type People,
  useEntityFor,
  useFramework,
} from "@sincpro/web-framework/react/context";
export {
  type ListScope,
  ListScopeProvider,
  useListScope,
} from "@sincpro/web-framework/react/scope";
export {
  BATCH_LIMIT,
  type BatchCommandState,
  useBatchCommand,
} from "@sincpro/web-framework/react/useBatchCommand";
export {
  type AnswerOf,
  type CommandState,
  type Rehearsal,
  useCommand,
  useRouteCommand,
} from "@sincpro/web-framework/react/useCommand";
export { useContextValues } from "@sincpro/web-framework/react/useContextValues";
export { useCount } from "@sincpro/web-framework/react/useCount";
export { type CountAsked, useCounts } from "@sincpro/web-framework/react/useCounts";
export { type Groups, useGroups } from "@sincpro/web-framework/react/useGroups";
export { useHistory } from "@sincpro/web-framework/react/useHistory";
export {
  type Listing,
  type ListingOptions,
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
export {
  type Editing,
  type RecordReading,
  type RecordState,
  useRecord,
} from "@sincpro/web-framework/react/useRecord";
export {
  type LifecycleAction,
  type RecordLifecycleActions,
  useRecordLifecycle,
} from "@sincpro/web-framework/react/useRecordLifecycle";
export { useRelated } from "@sincpro/web-framework/react/useRelated";
export { type ListSelection, useSelection } from "@sincpro/web-framework/react/useSelection";
export { type ServiceState, useService } from "@sincpro/web-framework/react/useService";
export {
  type ServiceReading,
  useServiceReading,
} from "@sincpro/web-framework/react/useServiceReading";
export { useSummaryOf } from "@sincpro/web-framework/react/useSummary";
export { useTextOf, type ValueTexts } from "@sincpro/web-framework/react/useTextOf";
export { type Upload, useUpload } from "@sincpro/web-framework/react/useUpload";
export { useWrites } from "@sincpro/web-framework/react/useWrites";
