export {
  type ConversationActivity,
  type ConversationSetup,
  RecordConversation,
  type RecordConversationProps,
  useConversationActivity,
} from "@sincpro/web-framework/domains/records/components/conversation";
export {
  EditNotices,
  type EditNoticesProps,
  UnsaidNotices,
  type UnsaidNoticesProps,
} from "@sincpro/web-framework/domains/records/components/EditNotices";
export {
  countOf,
  factsOf,
  RecordLines,
  type RecordLinesProps,
  usePartLook,
} from "@sincpro/web-framework/domains/records/components/facts";
export {
  RecordLinesEditor,
  type RecordLinesEditorProps,
} from "@sincpro/web-framework/domains/records/components/lines";
export type {
  LineColumn,
  LineControl,
  LinesLook,
} from "@sincpro/web-framework/domains/records/components/linesEditor/look";
export {
  RecordField,
  type RecordFieldProps,
} from "@sincpro/web-framework/domains/records/components/RecordField";
export {
  RecordForm,
  type RecordFormProps,
} from "@sincpro/web-framework/domains/records/components/RecordForm";
export {
  type LifecycleDone,
  RecordLifecycle,
  type RecordLifecycleProps,
  useRecordLifecycleActions,
} from "@sincpro/web-framework/domains/records/components/RecordLifecycle";
export {
  RelatedList,
  type RelatedListLook,
  type RelatedListProps,
} from "@sincpro/web-framework/domains/records/components/RelatedList";
export {
  cardOf,
  relationOf,
} from "@sincpro/web-framework/domains/records/components/summary";
export {
  useWizardRecord,
  Wizard,
  type WizardProps,
  type WizardStepProps,
} from "@sincpro/web-framework/domains/records/components/Wizard";
export {
  dirtyOfAggregates,
  refusalOfAggregates,
} from "@sincpro/web-framework/domains/records/domain/aggregates";
export { dirtyOf } from "@sincpro/web-framework/domains/records/domain/dirty";
export { useStored } from "@sincpro/web-framework/domains/records/services/useStored";
