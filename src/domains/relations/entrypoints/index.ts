export {
  EntityPicker,
  type EntityPickerProps,
  type RecordChoice,
} from "@sincpro/web-framework/domains/relations/components/EntityPicker";
export {
  EntityTags,
  type EntityTagsProps,
} from "@sincpro/web-framework/domains/relations/components/EntityTags";
export {
  isPersonEntity,
  PersonValue,
} from "@sincpro/web-framework/domains/relations/components/person";
export {
  RelationPicker,
  type RelationPickerProps,
} from "@sincpro/web-framework/domains/relations/components/RelationPicker";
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
} from "@sincpro/web-framework/domains/relations/services/choices";
export {
  type NewChoices,
  useNewChoices,
} from "@sincpro/web-framework/domains/relations/services/newChoices";
export {
  OwnChooser,
  type RecordOpening,
  RecordOpeningProvider,
  useRecordOpening,
} from "@sincpro/web-framework/domains/relations/services/opening";
