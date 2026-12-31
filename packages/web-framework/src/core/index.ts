/**
 * The plain logic of the screens: no React, no DOM, no design system — so it is tested in Node,
 * fast, with no browser. What a value reads as, what a form sends, how lines are edited, a
 * record's place in its list, a failure in a person's words. `make doctor` keeps it that way.
 *
 * Context: the transport, the entity, the client contract, the model definitions and the
 * day/instant conversions (`installTimeZone`, `wallTimeOf`, `instantOf`, `dayOf`) are
 * @sincpro/client-framework's — the same on every platform — and are imported from there.
 */
export {
  type CachedOperations,
  cachedOperations,
  type CacheOptions,
} from "@sincpro/web-framework/core/cache";
export {
  amountOf,
  boxOf,
  type CatalogBox,
  type CatalogPoint,
  categoriesOf,
  categoryOf,
  dateOf,
  isDayField,
  periodOf,
  pointOf,
  sameValue,
} from "@sincpro/web-framework/core/catalog";
export {
  type ChatDraft,
  type ChatEntity,
  type ChatItem,
  type ChatKind,
  type ChatLevel,
  chatOf,
  type ChatRoles,
  type ChatsPage,
  type ChatsSource,
  chatsSource,
} from "@sincpro/web-framework/core/chats";
export {
  type AnswerOf,
  type BodyOf,
  callFor,
  type CommandName,
  type CommandsOf,
  type InputOf,
} from "@sincpro/web-framework/core/command";
export {
  comparisonOf,
  differenceOf,
  weightedAverageOf,
} from "@sincpro/web-framework/core/comparison";
export {
  type ConversationFile,
  type ConversationMessage,
  type ConversationPage,
  type ConversationPost,
  type ConversationReaction,
  type ConversationSource,
  pendingOf,
  reacted,
  refreshed,
  withOlder,
  withoutEchoes,
} from "@sincpro/web-framework/core/conversation";
export {
  ENGLISH_FRAMEWORK_COPY,
  type FrameworkCopy,
  frameworkCopy,
  type FrameworkWords,
  installFrameworkCopy,
  SPANISH_FRAMEWORK_COPY,
  SPANISH_FRAMEWORK_COPY_TU,
} from "@sincpro/web-framework/core/copy";
export {
  canCreate,
  changesOf,
  creationOf,
  defaultsOf,
  editedOf,
} from "@sincpro/web-framework/core/edit";
export { isEmptyValue } from "@sincpro/web-framework/core/emptyValue";
export {
  type ConversationRoles,
  type ConversedEntity,
  type EntityConversationOptions,
  entityConversationSource,
  type EntityMessage,
  messageOf,
} from "@sincpro/web-framework/core/entity-conversation";
export { explain } from "@sincpro/web-framework/core/explain";
export {
  csvOf,
  decimalOf,
  type ExportColumn,
  exportColumnsOf,
} from "@sincpro/web-framework/core/export";
export {
  type Addition,
  type ExtensionPoint,
  extensionPoint,
  type Piece,
  type Placement,
} from "@sincpro/web-framework/core/extension";
export { type FieldKind, fieldKindOf } from "@sincpro/web-framework/core/fieldKind";
export {
  changeAt,
  fieldAt,
  fieldMetaOf,
  type FieldName,
  fieldPathOf,
  valueAt,
} from "@sincpro/web-framework/core/fieldPlace";
export {
  type FieldState,
  fieldStateOf,
  type FieldStates,
  lineStatesOf,
  type ServerFieldState,
} from "@sincpro/web-framework/core/fieldState";
export {
  FILE_WIDGETS,
  FileNotSent,
  holdsFile,
  isWorthSendingAgain,
  type Published,
  renditionUrl,
  type RenditionValue,
  sendFile,
  storedFileOf,
  storedFilesOf,
  type StoredFileValue,
  type UploadAbout,
  uploadRefusalOf,
  type Uploads,
} from "@sincpro/web-framework/core/files";
export { type FormLayout, formOf } from "@sincpro/web-framework/core/form";
export type { Gesture } from "@sincpro/web-framework/core/gesture";
export {
  areGroups,
  groupKeyOf,
  type GroupPage,
  isGroupedAnswer,
  levelQuestion,
  nextGroups,
  NotGrouped,
  rowsQuestion,
} from "@sincpro/web-framework/core/groups";
export {
  FACT_TONES,
  type FactTone,
  type HistoryChange,
  type HistoryEntry,
  historyOf,
  toneOfFact,
} from "@sincpro/web-framework/core/history";
export { filled, type Hole } from "@sincpro/web-framework/core/holes";
export { keyFieldOf, keyTextOf, recordKeyOf } from "@sincpro/web-framework/core/identity";
export {
  addingOf,
  type AddingRule,
  addManyOf,
  blankLine,
  type Declared,
  editableLines,
  isReference,
  type LineAdding,
  lineFields,
  lineKey,
  linesAnswered,
  moved,
  sameLine,
  writtenInCell,
} from "@sincpro/web-framework/core/lines";
export {
  CHOOSE_MANY,
  choosesMany,
  defineList,
  type GroupLevel,
  isList,
  listChooserRef,
  type ListDefinition,
  listingAsk,
  type ListingQuestion,
  type ListSpec,
  type ListTree,
  type NamedFilter,
  namedListOf,
  readListing,
  scopeOf,
  trashOf,
} from "@sincpro/web-framework/core/list";
export type { Paging } from "@sincpro/web-framework/core/listingSession";
export { lookupOf, type LookupOption } from "@sincpro/web-framework/core/lookup";
export {
  detailOf,
  measuresOf,
  sumsOf,
  type Total,
  totalOf,
} from "@sincpro/web-framework/core/measure";
export { isEmptyField, missingOf, needsToReach } from "@sincpro/web-framework/core/missing";
export { knownModelOf, modelsOf } from "@sincpro/web-framework/core/models";
export {
  BOOKKEEPING,
  defaultFields,
  fieldLabelOf,
  type FieldView,
  placeLabelOf,
  placeLabelsOf,
  recordNameOf,
  shortTextOf,
  sortKeyOf,
  STAMPS,
  textOf,
  viewOf,
} from "@sincpro/web-framework/core/present";
export {
  type DehydratedState,
  getQueryData,
  type QueryBoundedContext,
  QueryCache,
  queryKeyOf,
  queryOf,
  type QueryState,
  type ResponseOf,
  type ScreenQuery,
} from "@sincpro/web-framework/core/queries";
export { computedLocally, needsPreview } from "@sincpro/web-framework/core/reach";
export type { RecordState, StoredRecord } from "@sincpro/web-framework/core/recordSession";
export {
  type Advice,
  adviceAt,
  errorAt,
  errorsByField,
  linePlacesOf,
  pathOf,
} from "@sincpro/web-framework/core/refusals";
export { type Related, relatedOf } from "@sincpro/web-framework/core/related";
export {
  backReference,
  entityFor,
  fieldAliasesOf,
  isPlaceOf,
  relatedScope,
  type RelationField,
  relationFieldOf,
} from "@sincpro/web-framework/core/relation";
export {
  GAP,
  HANDLE_WIDGET,
  handleOf,
  type Move,
  movesFor,
  placed,
  type Reordering,
  reorderingOf,
} from "@sincpro/web-framework/core/reorder";
export {
  holdsRichText,
  RICH_TEXT_WIDGET,
  richTextPlainOf,
  type RichTextSettings,
} from "@sincpro/web-framework/core/richText";
export {
  type ApplicationRoutes,
  type EntityPages,
  pathOfReference,
  referenceAtPath,
} from "@sincpro/web-framework/core/routes";
export {
  type SavedFilter,
  type SavedLayout,
  type SavedLook,
  type SavedView,
  type SavedViews,
  viewsFrom,
} from "@sincpro/web-framework/core/savedViews";
export {
  prefetchQueries,
  readRecordOnServer,
  type RecordRead,
} from "@sincpro/web-framework/core/server";
export {
  type RecordStage,
  type StageAhead,
  stagesAhead,
  type StagesAsked,
  stagesOf,
} from "@sincpro/web-framework/core/stages";
export {
  type RecordSummary,
  summaryFieldsOf,
  summaryOf,
} from "@sincpro/web-framework/core/summary";
export { placeOf, stepIn, type Trail } from "@sincpro/web-framework/core/trail";
export {
  amountTextOf,
  currencyNow,
  type DateStyle,
  dateStyleNow,
  dayTextOf,
  installCurrency,
  installDateStyle,
  installRegion,
  instantTextOf,
  moneyTextOf,
  numberTextOf,
  regionNow,
} from "@sincpro/web-framework/core/valueText";
