export {
  isPerson,
  PersonValue,
} from "@sincpro/web-framework/domains/relations/components/person";
export {
  type RecordChoice,
  RecordPicker,
  type RecordPickerProps,
} from "@sincpro/web-framework/domains/relations/components/RecordPicker";
export {
  RecordTags,
  type RecordTagsProps,
} from "@sincpro/web-framework/domains/relations/components/RecordTags";
export {
  RelationPicker,
  type RelationPickerProps,
} from "@sincpro/web-framework/domains/relations/components/RelationPicker";
export type {
  ChosenFrom,
  RelationTarget,
  SearchedTarget,
} from "@sincpro/web-framework/domains/relations/domain/target";
export {
  type Choice,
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
} from "@sincpro/web-framework/domains/relations/services/choices";
export {
  type Born,
  type NewChoices,
  useNewChoices,
} from "@sincpro/web-framework/domains/relations/services/newChoices";
export {
  type Chooser,
  OwnChooser,
  type RecordOpening,
  RecordOpeningProvider,
  useRecordOpening,
} from "@sincpro/web-framework/domains/relations/services/opening";
