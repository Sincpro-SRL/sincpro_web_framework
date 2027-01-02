"use client";

import type { OpenedEntity } from "@sincpro/client-framework/entities";
import type { FieldName } from "@sincpro/client-framework/fields";
import { ReadingsBoundary, type RecordReading } from "@sincpro/client-framework/react";
import type { RecordCommands } from "@sincpro/client-framework/records";
import { AggregatesContext, type ReadyRecord } from "@sincpro/client-framework/screens";
import type { AnyRecord } from "@sincpro/criteria";
import { usePhone, type ViewProps } from "@sincpro/web-composer";
import type { ScreenActions } from "@sincpro/web-framework/domains/actions/entrypoints";
import {
  type AutoReload,
  type StagesProps,
  useAutoReload,
} from "@sincpro/web-framework/domains/collections/entrypoints";
import { reloadControlOf } from "@sincpro/web-framework/domains/collections/entrypoints/internal";
import {
  filled,
  frameworkCopy,
  type Hole,
  Refused,
  resolveParts,
} from "@sincpro/web-framework/domains/common/entrypoints";
import { opensIn } from "@sincpro/web-framework/domains/entities/entrypoints/internal";
import {
  type ConversationSetup,
  useConversationActivity,
} from "@sincpro/web-framework/domains/records/entrypoints";
import { useRecordActions } from "@sincpro/web-framework/domains/screens/components/recordScreen/actions";
import {
  Added,
  useLeftOut,
  useRecordAdditions,
} from "@sincpro/web-framework/domains/screens/components/recordScreen/added";
import { Aggregate } from "@sincpro/web-framework/domains/screens/components/recordScreen/Aggregate";
import { BlockActions } from "@sincpro/web-framework/domains/screens/components/recordScreen/blocks";
import { useOffers } from "@sincpro/web-framework/domains/screens/components/recordScreen/dock";
import {
  Fields,
  Sections,
} from "@sincpro/web-framework/domains/screens/components/recordScreen/fields";
import { formOnScreen } from "@sincpro/web-framework/domains/screens/components/recordScreen/form";
import {
  Columns,
  Disclosure,
  WhenVisible,
} from "@sincpro/web-framework/domains/screens/components/recordScreen/layout";
import {
  type RelatedLink,
  useSmartLinks,
} from "@sincpro/web-framework/domains/screens/components/recordScreen/links";
import {
  Advice,
  Notice,
  Notices,
} from "@sincpro/web-framework/domains/screens/components/recordScreen/notices";
import type { RecordScreenOptions } from "@sincpro/web-framework/domains/screens/components/recordScreen/options";
import {
  Pages,
  type RecordPagesProps,
  useOpenPage,
} from "@sincpro/web-framework/domains/screens/components/recordScreen/pages";
import { Paper } from "@sincpro/web-framework/domains/screens/components/recordScreen/paper";
import { Problems } from "@sincpro/web-framework/domains/screens/components/recordScreen/problems";
import {
  Actions,
  Activity,
  Audit,
  Crumbs,
  Metrics,
  Pager,
  Rail,
  Reload,
  Smart,
} from "@sincpro/web-framework/domains/screens/components/recordScreen/rail";
import { Related } from "@sincpro/web-framework/domains/screens/components/recordScreen/Related";
import {
  NextStage,
  Stages,
} from "@sincpro/web-framework/domains/screens/components/recordScreen/stages";
import {
  activityOf,
  RecordScreenContext,
  type RecordScreenState,
} from "@sincpro/web-framework/domains/screens/components/recordScreen/state";
import { Summary } from "@sincpro/web-framework/domains/screens/components/recordScreen/Summary";
import {
  useKeptScreen,
  useUnsavedBlocks,
} from "@sincpro/web-framework/domains/screens/components/recordScreen/unsaved";
import { useRecordScreen } from "@sincpro/web-framework/domains/screens/components/recordScreen/useRecordScreen";
import {
  paperContent,
  readRecordScreen,
} from "@sincpro/web-framework/domains/screens/components/recordScreen/written";
import {
  OpensOnPage,
  useOfferedInSearch,
  useViewOf,
} from "@sincpro/web-framework/domains/views/entrypoints/internal";
import { Record, RecordSkeleton, type SmartLink, useFormStyle } from "@sincpro/web-ui";
import { type ReactNode, useRef, useState } from "react";

/** A record's screen, as an application writes it: how it names its record (`RecordScreenOptions`),
 *  what it shows and what it offers. */
export type RecordScreenProps<T extends object, Commands = RecordCommands> = Omit<
  RecordScreenOptions<T>,
  "unsaved"
> & {
  /** Whose record it is. */
  entity: OpenedEntity<T, Commands>;
  /** The record it shows. Without it, the view's it is drawn in (`useView()`): a view's
   *  screen writes `<RecordScreen entity={…} />`, nothing handed down. */
  resource?: ViewProps["resource"] | undefined;
  /** The workspace it opens and closes in. Without it, the view's. */
  api?: ViewProps["api"] | undefined;
  /** What hangs off it, opened in the workspace — `RecordScreen.Smart`, in the rail: a list of
   *  related records declared (`RelatedLink`: counted and opened by the screen), or a link of the
   *  screen's own. Not while it is new: nothing hangs off a record that does not exist yet. */
  links?: ((record: T) => readonly (SmartLink | RelatedLink | Hole)[]) | undefined;
  /** The fields `RecordScreen.Fields` shows, in this order. Without it, the model's (`formOf`). */
  fields?: readonly FieldName<T>[] | undefined;
  /** The one2many `RecordScreen.Pages` shows, in this order. Without it, every one the model has. */
  pages?: readonly FieldName<T>[] | undefined;
  /**
   * The record's own actions, beside «save / discard» and its lifecycle («Eliminar»). As data
   * (`DockAction`s) the view style draws them with the lifecycle's: the rail's buttons in
   * `traditional`, one floating pill in `modern`. A node drawn by hand stays in the rail.
   *
   *     actions={(invoice) => <CommandButton command={invoice.commands.post} label="Post" />}
   */
  actions?: ((record: RecordReading<T, Commands>) => ScreenActions) | undefined;
  /** The actions modules publish on its records (`defineAction`), after its own. On by default. */
  publishedActions?: boolean | undefined;
  /**
   * Its conversation: where its messages are read and written (`ConversationSetup`), drawn in
   * the activity beside its history — the messages, the box, editing, files. Not on a new
   * record: nobody writes about a record that does not exist yet.
   */
  conversation?: ConversationSetup | undefined;
  /**
   * A button that reads the whole screen again: the record, its related lists, its history.
   * Beside it, how often it does so alone: `true` lets the person choose, starting off;
   * `{ seconds: 30 }` starts on; `{ seconds: 30, choices: [] }` fixes it.
   * It waits while something typed is not saved, and while nobody looks at the tab
   * (`useAutoReload`).
   */
  autoReload?: AutoReload | undefined;
  /** The screen's tree. Without it, the default screen. */
  children?: ReactNode;
};

/**
 * The root reads what is written (`readRecordScreen`), asks each concern of its own hook and hands
 * web-ui's `Record` the tree its parts resolve to: it decides nothing by itself.
 */
function RecordScreenRoot<T extends object, Commands = RecordCommands>(
  given: RecordScreenProps<T, Commands>,
) {
  // Which commands it has is for who writes the screen: here they are a record's, whichever.
  const props = given as RecordScreenProps<T>;
  const { entity, links, fields, pages, autoReload } = props;
  const written = readRecordScreen(props.children);
  const view = useViewOf("RecordScreen", entity, props.api, props.resource);
  const { api } = view;
  // The other records of the screen (`Aggregate`): whether one holds unsaved work, what they offer.
  const [isBlockUnsaved, holdUnsaved] = useUnsavedBlocks();
  const [others, offerInDock] = useOffers();
  const { screen, refused } = useKeptScreen(
    useRecordScreen(entity, { ...props, ...view, unsaved: isBlockUnsaved }),
    isBlockUnsaved,
  );
  const { reading } = screen;
  const isUnsaved = (reading.status === "ready" && reading.edit.unsaved) || isBlockUnsaved;
  const reloading = useAutoReload(autoReload, { of: entity.record, paused: isUnsaved });
  const talk = useConversationActivity(props.conversation, reading.isNew ? "" : reading.id);
  const openPage = useOpenPage(screen.stored);
  const phone = usePhone(api);
  // On a phone the cursor brings the keyboard, over what there is to read: the person puts it there.
  const cursorFor = useRef(phone ? screen.stored : null);
  const [restoredAway, setRestoredAway] = useState(false);

  const stored = reading.status === "ready" && !reading.isNew ? reading.record : undefined;
  // What other bounded contexts know about it: their blocks, their actions and their links.
  const added = useRecordAdditions(entity, stored);
  const addedDrawn = useLeftOut(entity, added.pieces, written.drawsAdded);
  useLeftOut(entity, added.pieces, written.drawsMetrics, "Metrics");
  const smart = useSmartLinks(
    stored === undefined ? [] : [...filled(links?.(stored) ?? []), ...added.links],
    (ref) => api.open(ref),
    (ref) => opensIn(api, ref),
  );
  const { hosted, ...offered } = useRecordActions(reading, {
    actions: props.actions,
    written: written.actions,
    offersPublished: props.publishedActions !== false,
    added: added.pieces,
    others,
    close: () => api.close(),
  });
  useOfferedInSearch(api, {
    docked: offered.docked,
    isTyped: screen.record.dirty !== undefined,
  });
  const formStyle = useFormStyle();
  const settings = formStyle === "settings";

  if (reading.status === "loading")
    return <RecordSkeleton label={frameworkCopy().record.loading} />;
  if (reading.status === "failed")
    return <Refused error={reading.error} onRetry={reading.reload} />;

  const form = formOnScreen(reading, { fields, pages }, written.asked);
  const state: RecordScreenState = {
    screen,
    reading: reading as ReadyRecord<AnyRecord>,
    ...form,
    ...openPage,
    ...offered,
    staged: written.staged,
    paper: paperContent(settings && form.sections.length > 0, written.staged),
    cursorFor,
    // On a phone a form is one column: two side by side at 400 px squeezed a text area beside
    // its word (web-ui's grid does not narrow by itself).
    columns: phone || (api.surface !== "page" && api.surface !== "modal") ? 1 : 2,
    phone,
    settings,
    sectioned: formStyle === "sections",
    hidden: false,
    autoReload:
      autoReload === undefined || reading.isNew
        ? undefined
        : reloadControlOf({ options: autoReload, state: reloading, unsaved: isUnsaved }),
    offerInDock,
    tellsRefusals: false,
    holdUnsaved,
    restoredAway,
    putRestoredAway: () => setRestoredAway(true),
    talk: activityOf(talk),
    addedDrawn,
    links: smart,
    metrics: written.metrics,
    added: added.pieces,
  };
  // It is about its record: the aggregates of a screen around it are not its blocks'.
  return (
    <ReadingsBoundary readings={reloading.readings}>
      <AggregatesContext.Provider value={null}>
        <RecordScreenContext.Provider value={state}>
          {refused?.status === "failed" ? (
            <Refused error={refused.error} onRetry={refused.reload} />
          ) : null}
          {/* The next one of a pile starts clean: nothing half written in a control stays. */}
          <OpensOnPage api={api}>
            <Record key={screen.stored} {...screen.record}>
              {resolveParts(written.tree, state)}
            </Record>
            {hosted}
          </OpensOnPage>
        </RecordScreenContext.Provider>
      </AggregatesContext.Provider>
    </ReadingsBoundary>
  );
}

/**
 * A record screen written as a tree of the framework's parts.
 *
 *     <RecordScreen entity={invoices} {...props} actions={(invoice) => [...]}>
 *       <RecordScreen.Rail />                         ← crumbs, pager and actions
 *       <RecordScreen.Paper>
 *         <RecordScreen.Notices />
 *         <InvoiceTotals />                           ← the application's own block
 *         <RecordScreen.Fields names={["customer_id", "due_date"]} />
 *         <RecordScreen.Audit />
 *       </RecordScreen.Paper>
 *     </RecordScreen>
 *
 * With no children it draws the whole default screen (`EntityRecord` is exactly that). With
 * children it draws only what is written: a part that is not written is not there, as in web-ui.
 * A part written with no children of its own (`Rail`, `Paper`) draws its default content.
 *
 * Context: before it, a screen of its own had two choices — the whole `EntityRecord`, or
 * `useRecordScreen` and web-ui's slot tree written by hand: the loading and failure guards, the
 * crumbs, the pager, the audit, the notices `EntityRecord` drew and nobody else could. Each
 * application wrote that again, or built a factory of screens to avoid it (quipu's
 * `registroSimple`). The parts close that gap: take the default, replace one piece, keep the rest.
 *
 * How the parts reach web-ui: web-ui's `Record` reads its slots as DATA, by a mark on the
 * element, and a slot wrapped in one of our components is never found (AGENTS.md). So a part
 * here draws nothing itself: it is a mark (`part`), and the root replaces it by
 * web-ui's own slot, filled from the screen, before handing the tree to `Record`. A part that is
 * drawn inside the paper (`Fields`, `Sections`) is an ordinary component that reads the screen
 * from context. Anything else — web-ui's own slots, the application's components — passes as it
 * was written.
 *
 * A part cannot see which record its screen opens. Told whose the fields are, one it does not have
 * does not compile: `<RecordScreen.Fields<Invoice> names={["customer_id"]} />`.
 */
export const RecordScreen = Object.assign(RecordScreenRoot, {
  Rail,
  Crumbs,
  Pager,
  Reload,
  Smart,
  Metrics,
  Stages: Stages as <T extends object = AnyRecord>(props: StagesProps<T>) => ReactNode,
  NextStage,
  Actions,
  Paper,
  Notice,
  Notices,
  Problems,
  Fields,
  Sections,
  Aggregate,
  BlockActions,
  Columns,
  Disclosure,
  Summary,
  Related,
  WhenVisible,
  Advice,
  Pages: Pages as <T extends object = AnyRecord>(props: RecordPagesProps<T>) => ReactNode,
  Added,
  Audit,
  Activity,
});

/** What an `<EntityRecord>` takes: a record's screen, without a tree of its own. */
export type EntityRecordProps<T extends object, Commands = RecordCommands> = Omit<
  RecordScreenProps<T, Commands>,
  "children" | "history"
>;

/**
 * The record of an entity, drawn from its model — the screen `entityView` opens when the
 * application writes none: in the page, a modal, the preview or a panel, the same. It is
 * `RecordScreen` with no tree of its own.
 *
 *     entityView(invoices, { name: "Facturas" })                     // this screen
 *     entityView(invoices, { …, record: (props) =>
 *       <EntityRecord {...props} entity={invoices} fields={["customer_id", "due_date"]}
 *         actions={(invoice) => <CommandButton command={invoice.commands.post} label="Post" />} /> })
 */
export function EntityRecord<T extends object, Commands = RecordCommands>(
  props: EntityRecordProps<T, Commands>,
) {
  return <RecordScreen {...props} />;
}
