# Documentation

One page per component. Each page starts from the problem it solves, names the engineering
concept and how the industry solves it, says how this package does it and why, and ends with a
runnable example, the reference, and what it does not do.

## Where to start

| If you are…                                        | Start here                                                         |
| -------------------------------------------------- | ------------------------------------------------------------------ |
| Starting from zero                                 | [One level at a time](one-level-at-a-time.md)                      |
| Choosing how much to write and how much to take    | [The levels](levels.md)                                            |
| Setting up an application                          | [Getting started](getting-started.md)                              |
| Showing many data: search, filter, group, page     | [Many data, drawn](collections.md)                                 |
| Showing and editing one                            | [One datum, drawn](records.md)                                     |
| Analysing a file or another thread's rows          | [Many data, drawn](collections.md#analysing-a-file-with-no-server) |
| Giving them a name: links, pickers, whole screens  | [Entities](entities.md)                                            |
| Following several records in one screen            | [Several aggregates](aggregates.md)                                |
| Writing how a value or a record reads              | [Values and records](values-and-records.md)                        |
| Showing where N records are on their way           | [Stages](stages.md)                                                |
| Acting: a Command or a use case                    | [Commands](commands.md)                                            |
| Moving one process between several people          | [Interactions](interactions.md)                                    |
| Keeping every screen current after a write         | [Queries and changes](queries-and-changes.md), [LIVE](LIVE.md)     |
| Opening a related record, mounting the application | [The workspace](workspace.md)                                      |
| Adding to the screens of another bounded context   | [Extension](extension.md)                                          |
| Giving a file, a notice, or what a person chose    | [The browser as a device](device.md)                               |
| Rendering pages on a server                        | [Server rendering](server-rendering.md)                            |
| Tracing and reporting errors                       | [Telemetry and errors](telemetry-and-errors.md)                    |
| Testing the application in a browser               | [Browser tests](browser-testing.md)                                |
| Adopting the generated client                      | [ADOPTION](ADOPTION.md)                                            |

## Every page

| Page                                              | The question it answers                                                          |
| ------------------------------------------------- | -------------------------------------------------------------------------------- |
| [One level at a time](one-level-at-a-time.md)     | How does somebody new go from a button to a product?                             |
| [The levels](levels.md)                           | What does each level give, what is it made of, and what is touched to change it? |
| [Getting started](getting-started.md)             | What does an application write to get both screens of every entity?              |
| [Values and records](values-and-records.md)       | How does a value or a record read the same in a cell, a card and a link?         |
| [Many data, drawn](collections.md)                | How are many data searched, grouped and paged, whoever has them?                 |
| [One datum, drawn](records.md)                    | How is one edited without losing or overwriting work?                            |
| [Entities](entities.md)                           | What does a name add: links, pickers and screens with nothing written?           |
| [Several aggregates](aggregates.md)               | How are a sale, its invoice and its deliveries worked on as one?                 |
| [Stages](stages.md)                               | How many wait in each stage, and what does each one lack?                        |
| [Commands](commands.md)                           | How does a screen act once, after showing what it would do?                      |
| [Interactions](interactions.md)                   | How do several people move one process, and who says which step follows?         |
| [Queries and changes](queries-and-changes.md)     | How does every screen read again when anyone writes?                             |
| [Server rendering](server-rendering.md)           | How does a page arrive with its data, and hydrate without asking again?          |
| [The workspace](workspace.md)                     | Where does a related record open, and who owns each kind of state?               |
| [Extension](extension.md)                         | How does one bounded context add to another's screens, and come or go whole?     |
| [The browser as a device](device.md)              | How does a use case download, tell and remember without knowing the browser?     |
| [Telemetry and errors](telemetry-and-errors.md)   | How is one trace kept from the click to the database, and a fault reported once? |
| [Browser tests](browser-testing.md)               | How does a test say what a person does, and check what the backend did?          |
| [LIVE](LIVE.md)                                   | What reads again when someone else writes, and how is it turned on?              |
| [ADOPTION](ADOPTION.md)                           | How does an application adopt what is generated from the contract?               |
| [ARCHITECTURE](ARCHITECTURE.md)                   | How is any Sincpro web application laid out?                                     |
| [PATTERNS](PATTERNS.md)                           | How is a piece of this framework written?                                        |
| [PURPOSE](PURPOSE.md)                             | What is this package for, and how do we know it meets it?                        |
| [Maintaining the documentation](documentation.md) | How is a page written and its examples checked?                                  |

<a id="every-abstraction"></a>

## Every abstraction

Each answers one question, and each comes in the three levels — use the component, drop to the
hook and draw your own, or go straight to the loose piece.

| Question                                                | Declarative                                                                            | Hook                                              | Loose piece                                                                      |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------- | -------------------------------------------------------------------------------- |
| Where is the data?                                      | `defineCollection`, `defineRecord`; a name for both, `defineEntity` (client-framework) | —                                                 | rows in hand, a `Source`, `restTransport`, `memoryTransport`                     |
| The application's logic                                 | its `Feature`s and `ApplicationService`s (client-framework)                            | `useServiceCommand`                               | `boundedContext.execute(new CommandX(…))`                                        |
| Read through a use case                                 | its `Feature`s (client-framework)                                                      | `useServiceQuery`                                 | `QueryCache`, `queryKeyOf`                                                       |
| Read it on the server first                             | the same query, before the page is drawn: `<HydrationBoundary state>`                  | `useServiceQuery`                                 | `prefetchQueries`, `DehydratedState`                                             |
| A record read on the server                             | `EntityRecord initial`                                                                 | `useRecord(…, { initial })`                       | `readRecordOnServer`, `RecordRead`                                               |
| What every use case runs with                           | `processContext`, `project.context` (client-framework)                                 | `useContextValues`                                | `ContextStore`                                                                   |
| What happened, what broke                               | `./telemetry`, `./errors` (optional)                                                   | —                                                 | `configureProcess({ tracer, reporter })`                                         |
| What happened, on the server                            | `configureServerProcess` (`./telemetry/server`, optional)                              | —                                                 | `registerServerTracing`, `serverTracer`                                          |
| What broke, on the server                               | `reportRequestError` (`./errors/server`, optional)                                     | —                                                 | `registerServerErrors`, `serverReporter`                                         |
| A page that broke                                       | `RouteError`, in the route's error boundary                                            | —                                                 | `reportError` (client-framework)                                                 |
| What is each field?                                     | `defineMeta`, or the `Meta` a server publishes                                         | —                                                 | `metaOfRows`, `textOf`, `viewOf`, `metaFromSchema`                               |
| A value outside a model                                 | —                                                                                      | `useTextOf`                                       | `moneyTextOf`, `dayTextOf`, `instantTextOf`, `numberTextOf`                      |
| A file or a photo it holds                              | `CollectionList`, `RecordField`: by its widget, opened in place (`FileShown`)          | —                                                 | `attachmentOf`, `storedFileOf`, `renditionUrl`                                   |
| A file given in the record                              | `RecordField file` with `uploads`: `FileControl` (`DropZone`)                          | `useUpload`                                       | `sendFile`, `uploadRefusalOf`                                                    |
| Several files of a record                               | `RecordField file={{ layout, max }}`: `FilesControl` (`Attachments`)                   | `useUploads`                                      | `attachmentsOf`, `storedFilesOf`, `edit.unsaved`                                 |
| Formatted text                                          | `RecordField` (`widget: "html"`), `factsOf`: `RichTextControl`                         | —                                                 | `richTextPlainOf`, `holdsRichText`                                               |
| A person, read                                          | `RecordField`, `factsOf`: `PersonValue` (`UserChip`)                                   | `useSummaryOf`                                    | `isPersonEntity`                                                                 |
| A choice's tag outside a list                           | `ChoiceTag`                                                                            | —                                                 | `choiceTagOf`                                                                    |
| What is a record, at any size?                          | `cardOf`, `relationOf`                                                                 | `useSummaryOf`                                    | `summaryOf`                                                                      |
| How does a record look?                                 | `presented(of, { option, row, card, tile })`: of a collection, a record or an entity   | —                                                 | `lookOf`, `presentationOf`                                                       |
| N records: search, filter, page                         | `CollectionList`, `CollectionSearchBar`                                                | `useCollection`, `useGroups`                      | `readCollection`, `readFirstPage`                                                |
| A named slice (to collect, …)                           | `defineList` + `listView`                                                              | `useCollection(list)`                             | `firstQuestion`                                                                  |
| A record's whole screen                                 | `EntityRecord`, `entityView` without `record`                                          | `useRecordScreen`                                 | `formOf`                                                                         |
| One region of a record screen                           | `RecordScreen.*` (`Rail`, `Paper`, `Fields`, `Pages`, `Audit`…)                        | `useScreenRecord`                                 | web-ui's `Record.*`                                                              |
| What a refused save has to correct                      | `RecordScreen.Problems`                                                                | —                                                 | `placeLabelOf`, web-ui's `FormProblems`                                          |
| A pile of new ones, one after another                   | `EntityRecord saveAndNew`, `RecordScreen saveAndNew`                                   | `useRecordScreen(…, { saveAndNew })`              | `edit.saveAndNew`, web-ui's `dirty.onSaveAndNew`                                 |
| One region of a list                                    | `CollectionList.*` (`Bar`, `Search`, `Table`, `Board`, `Pager`…)                       | `useScreenCollection`, `useCollectionList`        | web-ui's `List.*`                                                                |
| How many in each stage                                  | `CollectionList.Stages`                                                                | `useStages`                                       | `stagesOf`                                                                       |
| What the next stage asks for                            | `RecordScreen.Stages`, `RecordScreen.NextStage`, `NextStageTag`                        | —                                                 | `stagesAhead`, `needsToReach`                                                    |
| The models a face brings                                | `ModelDefinitions entities metas events`; `UserWorkspace` without `operations`         | —                                                 | `metasOf`, `eventMetasOf` (client-framework)                                     |
| What a record screen says of it                         | `RecordScreen title subtitle tag creating moment actions`                              | `useRecordScreen` (same options)                  | web-ui's `Record identity`, `Record.Dock moment`                                 |
| What hangs off a record, counted                        | `RecordScreen links` (`RelatedLink`: entity, `where`, title)                           | `useCounts`                                       | `listRef`                                                                        |
| A relation as a card                                    | `RecordScreen.Related`, `RecordScreen.Summary`                                         | `useRelatedRecords`, `useScreenRecord`            | web-ui's `RecordCard`                                                            |
| Several records in one screen                           | `RecordScreen.Aggregate`                                                               | `useScreenRecord`                                 | —                                                                                |
| Several records, none the owner                         | `AggregatesScreen`, `AggregatesProvider`                                               | `useAggregates`, `useAggregate`                   | `dirtyOfAggregates`, `refusalOfAggregates`                                       |
| The notices, on a hand-written screen                   | —                                                                                      | `useRecordNotices`                                | web-ui's `Record.Notice`                                                         |
| A block laid out as the form                            | —                                                                                      | `useScreenColumns`                                | —                                                                                |
| Who is who in a history                                 | `UserWorkspace people`, `GlobalContext people`, `ModelDefinitions people`              | `usePeopleOf`                                     | the application's use case                                                       |
| «New» in the business's words                           | `EntityList create="Nueva noticia"`                                                    | —                                                 | `canCreate` (`create` or `Edit`)                                                 |
| The list as a spreadsheet                               | `CollectionList` «Exportar» (the collection's `export`)                                | `useListExport`                                   | `csvOf`, `exportColumnsOf`, `exportCollection`; `exportRoute` (client-framework) |
| Spanish in tú                                           | `UserWorkspace voice="tú"`                                                             | —                                                 | `SPANISH_FRAMEWORK_COPY_TU`, web-ui's `SPANISH_COPY_TU`                          |
| Previous / next from a record                           | `EntityRecord` (from a list)                                                           | —                                                 | `placeOf`, `stepIn` (`Trail`)                                                    |
| What each group works out                               | `CollectionList measures`, and the structure's `total`                                 | `useGroups` (`measures`)                          | `sumsOf`, `detailOf`                                                             |
| One record: read, edit, save                            | `RecordForm`, `RecordField`, `factsOf`, `RecordLines`                                  | `useRecord`                                       | `readRecord`, `saveRecord`, `createRecord`                                       |
| Its lines: add, edit, remove                            | `RecordField name="lines"` (`LineItems`)                                               | `useRecord` (`edit.cell`, `errorAt`)              | `lineKey`, `editableLines`, `pathOf`                                             |
| Its lines, from a spreadsheet                           | `RecordField name="lines"` (paste)                                                     | —                                                 | web-ui's `LineItems onPasteLines`                                                |
| Its relations, inside it                                | `RelatedList`                                                                          | `useRelated`                                      | `relatedOf`                                                                      |
| What other records hold of it                           | web-ui's `SmartButton` opening `entity.listRef(cut, name)`                             | `useCount`                                        | `entity.listRef` (client-framework)                                              |
| Choose one (literal search)                             | `RecordPicker from`; `EntityPicker`, `chooserIn`, `listView` of a named list           | `useLookup`                                       | `lookupOf` + criteria's `matching`                                               |
| Create one from the field                               | `RecordPicker record`, `EntityPicker` (`create`), `presented(of, { create })`          | `useNewChoices`                                   | `canCreate`                                                                      |
| Choose several (many2many)                              | `RecordTags from`; `EntityTags`                                                        | `useLookup` (`values`, `recordsOf`)               | `lookupOf`                                                                       |
| A relation, from the model alone                        | `RecordField name="customer_id"`                                                       | `useEntityFor`                                    | `relationFieldOf`, `entityFor`                                                   |
| Open it where it belongs                                | `RelatedRecord`, `entityView`, `EntityList openTargets`                                | —                                                 | `openIn`, `targetsFor`, `OpenInMenu`                                             |
| Look at the set several ways                            | `CollectionList views` (table, rows, board, sheet, tiles)                              | —                                                 | web-ui's `List.*`                                                                |
| The list as a person left it                            | `GlobalContext savedViews`, and the name a list keeps them under                       | —                                                 | `browserSavedViews`, `SavedViews`                                                |
| The columns as a person left them                       | `CollectionList arrangeable`                                                           | —                                                 | `SavedLayout`, web-ui's `arrangeColumns`                                         |
| Change a field from the list                            | `CollectionList record editable`                                                       | `useRecord`                                       | `saveRecord`                                                                     |
| Change a field on many                                  | `CollectionList record changeMany`                                                     | `useBatchEdit`                                    | `keysOf`, `runBatch` (client-framework)                                          |
| What a record holds, under its row                      | `CollectionList detail`                                                                | —                                                 | web-ui's `DataTable detail`                                                      |
| Records that hang from one another                      | `defineCollection({ tree })`, `CollectionList`                                         | `useTree`                                         | `CollectionTree`, web-ui's `DataTable tree`                                      |
| Read it again every so often                            | `CollectionList` / `RecordScreen` / `Dashboard` `autoReload`                           | `useAutoReload`                                   | web-ui's `ReloadControl`, `ReadingsBoundary`                                     |
| Read it again on coming back                            | the same, `autoReload={{ onReturn: true }}`                                            | `useAutoReload`                                   | `ReadingsBoundary`, around the application                                       |
| A screen of your own, in there                          | `screenView`                                                                           | `useRecordOpening`                                | `RecordOpeningProvider`, `OwnChooser`                                            |
| Cross it by two fields                                  | `CollectionList pivot`                                                                 | `useFoldedPivot`, `usePivot`                      | `pivotOf`                                                                        |
| Order by several fields                                 | the bar's criteria builder                                                             | `collection.orderBy([...])`                       | criteria's `order`                                                               |
| Act on it (with a dry run)                              | `CommandButton` (a command of a record), `ServiceButton` (a use case), row commands    | `useRecordCommand`, `useServiceCommand`           | `runOnRecord`, `rehearseOnRecord`                                                |
| What is chosen in a list                                | `CollectionList selectable selection`                                                  | `useSelection`, `useChosenGroups`                 | `Selection`, `chosen`, `allMatching` (client-framework)                          |
| Act on each chosen one                                  | `BatchProgress`, `selectionActions={(chosen) => …}`                                    | `useBatchCommand`, `useCollectionCommand`         | `runBatch`, `keysOf` (client-framework), `sendRoute`                             |
| A list's actions, by the style                          | `CollectionList actions`, `selectionActions` (`DockAction`s)                           | —                                                 | web-ui's `List.Dock`, `ViewStyleProvider`                                        |
| A record's actions, by the style                        | `EntityRecord actions`, web-ui's `Record.Dock`                                         | `useRecordLifecycleActions`                       | `DockedAction`, `ActionLook`                                                     |
| A use case or a Command, there                          | `ServiceButton`, `CommandButton` (as buttons)                                          | `useServiceAction`/`useCommandAction`             | —                                                                                |
| Delete it                                               | `EntityRecord` (`RecordLifecycle`)                                                     | `useRecordLifecycle`                              | `moveRecord(record, "remove", …)`                                                |
| Its trash                                               | `EntityRecord` (`RecordLifecycle`), `listView(trashOf(entity))`                        | `useRecordLifecycle`                              | `moveRecord(record, "archive", …)`, `trashOf`                                    |
| Read again when it was written                          | every reading of this package, by itself                                               | `useWrites`                                       | `processChanges` (client-framework)                                              |
| What happened to it                                     | `Record.Activity` fed by `useHistory`                                                  | `useHistory`                                      | `historyOf`                                                                      |
| Another way of looking at a record                      | `defineView`, in a module's `views`                                                    | `useRecordViews`                                  | `RecordInView`                                                                   |
| What another context adds to a record                   | `recordPoint(entity).add`, `RecordScreen.Added`                                        | `useAdded`                                        | `extensionPoint`, `Isolated`, `AdditionsProvider`                                |
| What may be done to a record, written once              | `defineAction`, in a module's `actions`                                                | `usePublishedActions`                             | `PublishedActions`, `PublishedActionsProvider`                                   |
| What one area brings, whole                             | `UserWorkspace modules` (`ApplicationModule`)                                          | —                                                 | `AdditionsProvider`, `ModelDefinitions`                                          |
| A control for every amount, every date                  | `FieldControlsProvider`                                                                | `useFieldControls`                                | `ValueControl`, `valueKindOf`                                                    |
| A screen of one's own that opens by parts               | `part`, in its root                                                                    | —                                                 | `resolveParts`, `partsIn`, `writtenIn`                                           |
| A list of one's own with the gestures of a built-in one | `CollectionList changeMany`                                                            | `useChangeMany`, `useListExport`, `useNewChoices` | `runBatch`, `csvOf`, `storeNew`                                                  |
| What a use case asks of the browser                     | `UserNotices`                                                                          | —                                                 | `browserDownloads`, `toastNotifier`, `browserPreferences`, `browserNetwork`      |
| What is everybody's: language, currency, who answers    | `GlobalContext`                                                                        | `useGlobalContext`, `useContextValues`            | client-framework's `processContext`                                              |
| The application's own routes, with no workspace         | `GlobalContext routes` with `RecordScreen`, `ListScreen`                               | —                                                 | `pathOfReference`, `referenceAtPath`                                             |
| Where people work: windows, ⌘K, keys                    | `UserWorkspace`                                                                        | `useRecordInWorkspace`, `useFollowed`             | `GlobalContext`, `webUiSkin`                                                     |
| What Ctrl+P prints                                      | `UserWorkspace`, by itself                                                             | —                                                 | web-ui's `usePrintTarget`                                                        |
| Which keys work here («?»)                              | `UserWorkspace shortcuts`, `WorkspaceShortcuts`                                        | —                                                 | web-ui's `KeyboardShortcuts`, `useShortcutGroup`                                 |

The rules behind them, in short:

- **A reference names any record** (`domain:kind/id`, `entity.ref(id)`). Two contexts talk by
  reference, never by import; whatever must survive a reload travels in it.
- **A related record opens in a modal** the size of a record, and «Abrir en…» offers preview,
  side and page. **From inside a modal**, beside or as a preview — never a modal over a modal.
  `openIn` decides it from what composer says about the view, so no screen writes it.
- **What a record does not have is not drawn**: no picture, no image; no state, no tag.
- **Every word on screen** is the model's (`labelOf`, `choiceLabelOf`) or the framework's copy
  table (`frameworkCopy()`), never a string in a component.

What it does **not** do: mobile screens (`@sincpro/mobile` draws them; what it shares with the
web is @sincpro/client-framework), sessions and login (the application's), routing (composer's),
string-named widget registries, technical logs on a record's screen, business rules.
