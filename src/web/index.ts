/**
 * The web bindings: what draws a `Listing` and a record with `@sincpro/web-ui`.
 */
export { AutoReloadControl } from "@sincpro/web-framework/web/AutoReloadControl";
export * from "@sincpro/web-framework/web/board";
export { Action } from "@sincpro/web-framework/web/entity/action/Action";
export type { OfferedAction } from "@sincpro/web-framework/web/entity/action/offer";
export type { ActionProps } from "@sincpro/web-framework/web/entity/action/props";
export { useActions } from "@sincpro/web-framework/web/entity/action/scope";
export {
  useActionSubject,
  useActionWindow,
} from "@sincpro/web-framework/web/entity/action/window";
export type { ActionDialog, Asked } from "@sincpro/web-framework/web/entity/ActionButton";
export {
  type AnswersOf,
  type AskedField,
  type AskField,
  type AskForm,
  askFormOf,
  unansweredOf,
} from "@sincpro/web-framework/web/entity/ask";
export {
  ChoiceTag,
  type ChoiceTagLook,
  choiceTagOf,
} from "@sincpro/web-framework/web/entity/choice";
export type { FieldControl } from "@sincpro/web-framework/web/entity/control";
export {
  type ActionLook,
  actionsOf,
  type DockedAction,
  type ScreenActions,
} from "@sincpro/web-framework/web/entity/dock";
export {
  EntityPicker,
  type RecordChoice,
} from "@sincpro/web-framework/web/entity/EntityPicker";
export { EntityTags } from "@sincpro/web-framework/web/entity/EntityTags";
export {
  OwnChooser,
  type RecordOpening,
  RecordOpeningProvider,
  useRecordOpening,
} from "@sincpro/web-framework/web/entity/opening";
export { isPersonEntity, PersonValue } from "@sincpro/web-framework/web/entity/person";
export {
  type CardLook,
  type ChoiceTones,
  type OptionLook,
  type PartLook,
  partLookOf,
  type PartLooks,
  type PartOf,
  type Presentation,
  presentationOf,
  type Presented,
  presented,
  type RowLook,
  type TileLook,
  tonesOver,
} from "@sincpro/web-framework/web/entity/presentation";
export {
  type Choice,
  type Chooser,
  findChoices,
  type FrameworkReads,
  modelLoader,
  recordsBrowser,
  RecordsBrowserProvider,
  recordsSearch,
  refusalNotice,
  useLoadModel,
  useRecordsBrowser,
  useSearchRecords,
} from "@sincpro/web-framework/web/entity/records";
export { RelationPicker } from "@sincpro/web-framework/web/entity/RelationPicker";
export { facetsOf, modelOf } from "@sincpro/web-framework/web/entity/search";
export {
  attachmentOf,
  attachmentOfSending,
  attachmentsOf,
} from "@sincpro/web-framework/web/files";
export { FileShown } from "@sincpro/web-framework/web/FileShown";
export * from "@sincpro/web-framework/web/interaction";
export { Isolated, type IsolatedProps } from "@sincpro/web-framework/web/Isolated";
export { BatchProgress } from "@sincpro/web-framework/web/list/BatchProgress";
export {
  aggregateOf,
  type ColumnOptions,
  columnsOf,
} from "@sincpro/web-framework/web/list/columns";
export { EntityList } from "@sincpro/web-framework/web/list/EntityList";
export type { ListMetricProps } from "@sincpro/web-framework/web/list/entityList/figures";
export type {
  EditableColumns,
  EntityCalendar,
  EntityCompare,
  EntityEmpty,
  EntityFace,
  EntityGantt,
  EntityListProps,
  EntityListSet,
  EntityMap,
  EntityPlan,
  EntityQueue,
  EntityReview,
  EntityTimeline,
  View,
} from "@sincpro/web-framework/web/list/entityList/props";
export { useScreenListing } from "@sincpro/web-framework/web/list/entityList/state";
export { EntitySearchBar } from "@sincpro/web-framework/web/list/EntitySearchBar";
export { groupableOf, pilesOf } from "@sincpro/web-framework/web/list/groups";
export { NextStageTag } from "@sincpro/web-framework/web/list/NextStageTag";
export { OpenInMenu } from "@sincpro/web-framework/web/list/openIn";
export { openOptions, RECORD_SIZE, targetsFor } from "@sincpro/web-framework/web/list/openIn";
export {
  periodFace,
  type PeriodFaceOptions,
} from "@sincpro/web-framework/web/list/periodFace";
export { pivotOf } from "@sincpro/web-framework/web/list/pivot";
export { type Reorder, useReorder } from "@sincpro/web-framework/web/list/reorder";
export {
  type RowCommand,
  type RowCommands,
  useRowCommands,
} from "@sincpro/web-framework/web/list/rowCommands";
export { browserSavedViews } from "@sincpro/web-framework/web/list/savedViews";
export type { StagesProps } from "@sincpro/web-framework/web/list/stages";
export {
  type EntityListState,
  type ListContributions,
  useEntityList,
} from "@sincpro/web-framework/web/list/useEntityList";
export {
  type FoldedPivotReading,
  useFoldedPivot,
} from "@sincpro/web-framework/web/list/useFoldedPivot";
export {
  dirtyOfAggregates,
  refusalOfAggregates,
} from "@sincpro/web-framework/web/record/aggregates";
export {
  type CommandActionProps,
  CommandButton,
  useCommandAction,
} from "@sincpro/web-framework/web/record/CommandButton";
export {
  type ConversationActivity,
  type ConversationSetup,
  EntityConversation,
  type EntityConversationProps,
  useConversationActivity,
} from "@sincpro/web-framework/web/record/conversation";
export { dirtyOf } from "@sincpro/web-framework/web/record/dirty";
export { EditNotices, UnsaidNotices } from "@sincpro/web-framework/web/record/EditNotices";
export { FileControl, type FileLook } from "@sincpro/web-framework/web/record/fileControl";
export { FilesControl, type FilesLook } from "@sincpro/web-framework/web/record/filesControl";
export { RecordLinesEditor } from "@sincpro/web-framework/web/record/lines";
export type {
  LineColumn,
  LineControl,
  LinesLook,
} from "@sincpro/web-framework/web/record/linesEditor/look";
export {
  countOf,
  factsOf,
  RecordLines,
  usePartLook,
} from "@sincpro/web-framework/web/record/record";
export {
  RecordField,
  type RecordFieldProps,
} from "@sincpro/web-framework/web/record/RecordField";
export {
  type LifecycleDone,
  RecordLifecycle,
  useRecordLifecycleActions,
} from "@sincpro/web-framework/web/record/RecordLifecycle";
export {
  RelatedList,
  type RelatedListProps,
} from "@sincpro/web-framework/web/record/RelatedList";
export {
  RichTextControl,
  richTextControl,
  RichTextFact,
} from "@sincpro/web-framework/web/record/richText";
export {
  type ServiceActionProps,
  ServiceButton,
  useServiceAction,
} from "@sincpro/web-framework/web/record/ServiceButton";
export { cardOf, relationOf } from "@sincpro/web-framework/web/record/summary";
export {
  useWizardRecord,
  Wizard,
  type WizardProps,
  type WizardStepProps,
} from "@sincpro/web-framework/web/record/Wizard";
export { Refused } from "@sincpro/web-framework/web/Refused";
export { RouteError, type RouteErrorProps } from "@sincpro/web-framework/web/RouteError";
export {
  type AutoReload,
  type AutoReloadState,
  useAutoReload,
} from "@sincpro/web-framework/web/useAutoReload";
export {
  AggregatesScreen,
  type AggregatesScreenProps,
} from "@sincpro/web-framework/web/workspace/AggregatesScreen";
export type { BoundedContextScreens } from "@sincpro/web-framework/web/workspace/boundedContexts";
export {
  entityView,
  type EntityViewOptions,
  listView,
  type ListViewOptions,
  screenView,
  WorkspaceViewsProvider,
} from "@sincpro/web-framework/web/workspace/composer";
export {
  ListScreen,
  type ListScreenProps,
} from "@sincpro/web-framework/web/workspace/ListScreen";
export { openIn, RelatedRecord } from "@sincpro/web-framework/web/workspace/open";
export { useRecordScreen } from "@sincpro/web-framework/web/workspace/record";
export {
  EntityRecord,
  RecordScreen,
  type RecordScreenProps,
} from "@sincpro/web-framework/web/workspace/RecordScreen";
export {
  type RecordAddition,
  recordPoint,
} from "@sincpro/web-framework/web/workspace/recordScreen/added";
export type { RecordAudit } from "@sincpro/web-framework/web/workspace/recordScreen/authorship";
export type { FieldDrawn } from "@sincpro/web-framework/web/workspace/recordScreen/fields";
export type { RecordHeading } from "@sincpro/web-framework/web/workspace/recordScreen/heading";
export type { RelatedLink } from "@sincpro/web-framework/web/workspace/recordScreen/links";
export type { RecordPager } from "@sincpro/web-framework/web/workspace/recordScreen/neighbours";
export { useRecordNotices } from "@sincpro/web-framework/web/workspace/recordScreen/notices";
export type {
  RecordScreenOptions,
  RecordTag,
  Stamp,
} from "@sincpro/web-framework/web/workspace/recordScreen/options";
export {
  type RelatedRecords,
  useRelatedRecords,
} from "@sincpro/web-framework/web/workspace/recordScreen/Related";
export {
  useScreenColumns,
  useScreenRecord,
} from "@sincpro/web-framework/web/workspace/recordScreen/state";
export { WorkspaceShortcuts } from "@sincpro/web-framework/web/workspace/shortcuts";
export { SincproApp } from "@sincpro/web-framework/web/workspace/SincproApp";
export { webUiSkin } from "@sincpro/web-framework/web/workspace/skin";
export {
  useOpen,
  useRecordPlacement,
  useReplace,
} from "@sincpro/web-framework/web/workspace/view";
export {
  chooserIn,
  useFollowed,
  useRecordInWorkspace,
} from "@sincpro/web-framework/web/workspace/workspace";
