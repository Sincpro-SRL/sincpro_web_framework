"use client";

import { type Entity } from "@sincpro/client-framework";
import { type AnyRecord, type Expression, nameOf } from "@sincpro/criteria";
import { usePhone, type ViewProps } from "@sincpro/web-composer";
import { frameworkCopy } from "@sincpro/web-framework/core/copy";
import { formOf } from "@sincpro/web-framework/core/form";
import { filled, type Hole } from "@sincpro/web-framework/core/holes";
import { type RecordRead } from "@sincpro/web-framework/core/server";
import { summaryFieldsOf } from "@sincpro/web-framework/core/summary";
import { ReadingsBoundary } from "@sincpro/web-framework/react/readings";
import { useCounts } from "@sincpro/web-framework/react/useCounts";
import { type RecordReading } from "@sincpro/web-framework/react/useRecord";
import { reloadControlOf } from "@sincpro/web-framework/web/AutoReloadControl";
import { actionsOf, type ScreenActions } from "@sincpro/web-framework/web/list/dock";
import type { StagesProps } from "@sincpro/web-framework/web/list/stages";
import { partsIn, resolveParts, topOf } from "@sincpro/web-framework/web/parts";
import { dockActionOf, useActionScope } from "@sincpro/web-framework/web/record/action";
import {
  type ConversationSetup,
  useConversationActivity,
} from "@sincpro/web-framework/web/record/conversation";
import { type DockedAction, isDocked } from "@sincpro/web-framework/web/record/dock";
import {
  LifecycleButtons,
  useRecordLifecycleActions,
} from "@sincpro/web-framework/web/record/RecordLifecycle";
import { Refused } from "@sincpro/web-framework/web/Refused";
import { type AutoReload, useAutoReload } from "@sincpro/web-framework/web/useAutoReload";
import { type RecordTag, useRecordScreen } from "@sincpro/web-framework/web/workspace/record";
import {
  Added,
  AddedActions,
  useLeftOut,
  useRecordAdditions,
} from "@sincpro/web-framework/web/workspace/recordScreen/added";
import { Aggregate } from "@sincpro/web-framework/web/workspace/recordScreen/Aggregate";
import {
  BlockActions,
  useStatus,
} from "@sincpro/web-framework/web/workspace/recordScreen/blocks";
import { Fields, Sections } from "@sincpro/web-framework/web/workspace/recordScreen/fields";
import {
  Columns,
  Disclosure,
  WhenVisible,
} from "@sincpro/web-framework/web/workspace/recordScreen/layout";
import {
  Advice,
  Notice,
  Notices,
} from "@sincpro/web-framework/web/workspace/recordScreen/notices";
import { isPageOf, Pages } from "@sincpro/web-framework/web/workspace/recordScreen/pages";
import { Problems } from "@sincpro/web-framework/web/workspace/recordScreen/problems";
import {
  Actions,
  Activity,
  Audit,
  Crumbs,
  Pager,
  Rail,
  Reload,
  Smart,
} from "@sincpro/web-framework/web/workspace/recordScreen/rail";
import { Related } from "@sincpro/web-framework/web/workspace/recordScreen/Related";
import {
  askedFields,
  NextStage,
  Stages,
  stillAskedOf,
} from "@sincpro/web-framework/web/workspace/recordScreen/stages";
import {
  activityOf,
  type ReadyRecord,
  RecordScreenContext,
  type RecordScreenState,
  type Screen,
  screenPart,
} from "@sincpro/web-framework/web/workspace/recordScreen/state";
import { Summary } from "@sincpro/web-framework/web/workspace/recordScreen/Summary";
import { useViewOf } from "@sincpro/web-framework/web/workspace/view";
import {
  type DockAction,
  type DockMoment,
  Record,
  RecordSkeleton,
  type SmartLink,
  useFormStyle,
} from "@sincpro/web-ui";
import {
  cloneElement,
  Fragment,
  type ReactElement,
  type ReactNode,
  useCallback,
  useRef,
  useState,
} from "react";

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
 * here draws nothing itself: it is a mark (`part`, `web/parts.tsx`), and the root replaces it by
 * web-ui's own slot, filled from the screen, before handing the tree to `Record`. A part that is
 * drawn inside the paper (`Fields`, `Sections`) is an ordinary component that reads the screen
 * from context. Anything else — web-ui's own slots, the application's components — passes as it
 * was written.
 */

/** The paper's default content, in the order every record screen draws it — as elements, never
 *  a component: web-ui finds `Pages` and `Audit` among the paper's own children. */
function paperContent(titled: boolean, staged: StagesProps | undefined): ReactNode {
  return (
    <>
      <Notices />
      <Problems />
      {staged === undefined ? null : <NextStage {...staged} />}
      <Fields title={titled ? frameworkCopy().record.general : undefined} />
      <Sections />
      <Advice />
      <Pages />
      <Added />
      <Audit />
    </>
  );
}

/** The paper: the record itself. Empty, it draws the default content. */
const Paper = screenPart<{
  children?: ReactNode;
  layout?: "horizontal" | "stacked";
  width?: "reading" | "full";
  /** `false`: no index of its sections beside them — two or three cards, or two columns. */
  index?: boolean;
}>("Paper", ({ children, layout, width, index }, state) => (
  <Record.Paper
    layout={layout ?? (state.phone ? "stacked" : "horizontal")}
    width={width}
    index={index}
  >
    {resolveParts(
      children ?? paperContent(state.settings && state.sections.length > 0, state.staged),
      state,
    )}
  </Record.Paper>
));

const childrenOf = (one: ReactElement) => (one.props as { children?: ReactNode }).children;

/**
 * A tree written by hand with its way (`Stages`) at the top: the bar goes in the rail, the only
 * place web-ui looks for it.
 *
 * 1. No rail written: the bar brings one.
 * 2. A rail that draws its default content already has it, and one that writes `Stages` said where.
 * Final: any other rail gets it after what it wrote.
 */
function railed(tree: ReactElement[], way: ReactElement | undefined): ReactElement[] {
  if (way === undefined) return tree;
  const rail = tree.find((one) => one.type === Rail || one.type === Record.Rail);
  if (rail === undefined) return [<Rail key="way">{way}</Rail>, ...tree];
  const inside = childrenOf(rail);
  if ((rail.type === Rail && inside === undefined) || partsIn(inside, Stages).length > 0)
    return tree;
  const withTheBar = cloneElement(rail, undefined, inside, way);
  return tree.map((one) => (one === rail ? withTheBar : one));
}

export type RecordScreenProps<T extends AnyRecord> = {
  entity: Entity<T>;
  /** The record it shows. Without it, the view's it is drawn in (`useView()`): a view's
   *  screen writes `<RecordScreen entity={…} />`, nothing handed down. */
  resource?: ViewProps["resource"] | undefined;
  /** The workspace it opens and closes in. Without it, the view's. */
  api?: ViewProps["api"] | undefined;
  /** The record and its model already read on the server that renders the screen
   *  (`readRecordOnServer`): drawn filled there, and not asked again in the browser. */
  initial?: RecordRead<T> | undefined;
  /** Its name, the screen's way — for a record whose model has no display field. */
  title?: ((record: T, standard: string | undefined) => string | null) | undefined;
  /** The line under its name, the screen's way. Without it, the record's type, if any. */
  subtitle?: ((record: T, standard: string | undefined) => string | null) | undefined;
  /** Its tag, the screen's way («Publicada»). Without it, its state in the entity's tone. */
  tag?:
    | ((record: T, standard: RecordTag | undefined) => RecordTag | null | undefined)
    | undefined;
  /** How a new one is named: «Nueva noticia». Without it, the model's name and «nuevo». */
  creating?: string | undefined;
  /** «Save and new» beside Save while it is new: this one is stored and the next takes its
   *  place, the cursor in the first field to fill. A function says what the next one starts with, from
   *  the one stored. See `RecordScreenOptions`. */
  saveAndNew?: boolean | ((stored: T) => Partial<T>) | undefined;
  /** The dock's word on its moment, the screen's way — one that depends on who looks. Without
   *  it, the entity's (`presented(entity, { moment })`). */
  moment?: ((record: T) => DockMoment | undefined) | undefined;
  /** What hangs off it, opened in the workspace — `RecordScreen.Smart`, in the rail: a list of
   *  related records declared (`RelatedLink`: counted and opened by the screen), or a link of the
   *  screen's own. Not while it is new: nothing hangs off a record that does not exist yet. */
  links?: ((record: T) => readonly (SmartLink | RelatedLink | Hole)[]) | undefined;
  /** The fields `RecordScreen.Fields` shows, in this order. Without it, the model's (`formOf`). */
  fields?: readonly string[] | undefined;
  /** The one2many `RecordScreen.Pages` shows, in this order. Without it, every one the model has. */
  pages?: readonly string[] | undefined;
  /**
   * The record's own actions, beside «save / discard» and its lifecycle («Eliminar»). As data
   * (`DockAction`s) the view style draws them with the lifecycle's: the rail's buttons in
   * `traditional`, one floating pill in `modern`. A node drawn by hand stays in the rail.
   */
  actions?:
    | ((
        record: RecordReading<T>,
      ) => ScreenActions | readonly (DockAction | DockedAction | Hole)[])
    | undefined;
  /** `false`: the screen draws its own history — it is not read. */
  history?: boolean | undefined;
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

function RecordScreenRoot<T extends AnyRecord>({
  api: ownApi,
  resource: ownResource,
  entity,
  initial,
  title,
  subtitle,
  tag,
  creating,
  saveAndNew,
  moment,
  links,
  fields,
  pages,
  actions,
  history,
  conversation,
  autoReload,
  children,
}: RecordScreenProps<T>) {
  const { api, resource } = useViewOf("RecordScreen", ownApi, ownResource);
  // The screen's other records with unsaved work (`Aggregate`).
  const [unsaved, setUnsaved] = useState<ReadonlySet<string>>(() => new Set());
  const holdUnsaved = useCallback((record: string, holds: boolean) => {
    setUnsaved((now) => {
      if (now.has(record) === holds) return now;
      const next = new Set(now);
      if (holds) next.add(record);
      else next.delete(record);
      return next;
    });
  }, []);
  // What the screen's other records offer in the dock, by record.
  const [others, setOthers] = useState<ReadonlyMap<string, readonly DockAction[]>>(
    () => new Map(),
  );
  const offerInDock = useCallback((record: string, offers: readonly DockAction[]) => {
    setOthers((now) => {
      if (offers.length === 0 && !now.has(record)) return now;
      const next = new Map(now);
      if (offers.length === 0) next.delete(record);
      else next.set(record, offers);
      return next;
    });
  }, []);
  const fresh = useRecordScreen(
    entity,
    { api, resource },
    {
      title,
      subtitle,
      tag,
      creating,
      saveAndNew,
      moment,
      initial,
      history,
      unsaved: unsaved.size > 0,
    },
  );
  // Read again and refused while another of its records is being typed into: the screen stays as
  // it was, saying so — replaced by the refusal, what was typed would go with it.
  const settled = useRef(fresh);
  if (fresh.reading.status === "ready") settled.current = fresh;
  const refused =
    fresh.reading.status === "failed" &&
    unsaved.size > 0 &&
    settled.current.reading.status === "ready" &&
    settled.current.reading.id === fresh.reading.id
      ? fresh.reading
      : undefined;
  const screen = refused === undefined ? fresh : settled.current;
  const { reading } = screen;
  const hasUnsaved = (reading.status === "ready" && reading.edit.unsaved) || unsaved.size > 0;
  const reloading = useAutoReload(autoReload, { entity, paused: hasUnsaved });
  const talk = useConversationActivity(conversation, reading.isNew ? "" : reading.id);
  // The page of the record on screen: the next one of a pile starts on its first.
  const [opened, setOpened] = useState<{ of: number; page: string } | undefined>(undefined);
  const page = opened?.of === screen.stored ? opened.page : undefined;
  const setPage = (next: string) => setOpened({ of: screen.stored, page: next });
  const cursorFor = useRef(screen.stored);
  const [restoredAway, setRestoredAway] = useState(false);
  const stored =
    reading.status === "ready" && !reading.isNew ? (reading.record as T) : undefined;
  // What other bounded contexts know about it: their blocks, their actions and their links.
  const added = useRecordAdditions(entity, stored);
  // The related lists it links to, counted together — before anything returns early: the hook
  // asks nothing while the record is not read.
  const linked =
    stored === undefined ? [] : [...filled(links?.(stored) ?? []), ...added.links];
  const related = linked.filter(isRelated);
  const counts = useCounts(related.map((one) => ({ entity: one.list, where: one.where })));
  const phone = usePhone(api);
  const formStyle = useFormStyle();
  const settings = formStyle === "settings";
  // Its own lifecycle (`Delete`, the trash): once it is out of every reading the surface closes,
  // and every list that showed it reads again by itself.
  const lifecycle = useRecordLifecycleActions(reading, (done) =>
    done === "restore" ? reading.reload() : api.close(),
  );
  // The `<Action>`s written in `RecordScreen.Actions`: on the record, once it is stored.
  const onTheRecord = {
    keyOf: () => "record",
    subjects: stored === undefined ? [] : [stored],
    meta: reading.status === "ready" ? reading.meta : null,
    entity,
    record: true,
    afterRun: () => reading.refresh(),
  };
  const recordScope = useActionScope<T>({ name: "RecordScreen.Actions", ...onTheRecord });
  // Other contexts' are a scope of their own: a name they repeat is not the screen's mistake.
  const addedScope = useActionScope<T>({ name: "RecordScreen.Added", ...onTheRecord });
  const status = useStatus(reading);
  const top = children === undefined ? [] : topOf(children);
  // What adds to the default screen instead of replacing it: actions written in `Actions`, the
  // way it goes (`Stages`), and the screen's own notices.
  const adds = (one: ReactElement) => one.type === Actions && childrenOf(one) !== undefined;
  const contributing =
    top.length > 0 &&
    top.every((one) => one.type === Notice || one.type === Stages || adds(one));
  // Its way, written at the top: the bar goes in the rail (`railed`), and a paper that draws its
  // default content opens with what the next stage asks. A paper written by hand asks only where
  // it writes `NextStage` — else its form keeps those fields.
  const way = top.find((one) => one.type === Stages) as ReactElement<StagesProps> | undefined;
  const staged = way?.props;
  const defaultPaper =
    contributing || top.some((one) => one.type === Paper && childrenOf(one) === undefined);
  const asksNext =
    (defaultPaper ? staged : undefined) ??
    // An ordinary component, found as it was written: by its type, like a part.
    (children === undefined
      ? undefined
      : partsIn<StagesProps>(children, NextStage as never)[0]);
  const addedDrawn = useLeftOut(
    entity as Entity,
    added.pieces,
    defaultPaper || children === undefined || partsIn(children, Added as never).length > 0,
  );
  const writtenActions =
    children === undefined ? [] : partsIn(children, Actions, [Aggregate, Summary, Related]);

  if (reading.status === "loading")
    return <RecordSkeleton label={frameworkCopy().record.loading} />;
  if (reading.status === "failed")
    return <Refused error={reading.error} onRetry={reading.reload} />;

  const { meta, edit } = reading;
  const layout = formOf(meta, entity.summary);
  // What the header already says — the name, the state, the type — is not said again as a
  // field, unless it can be typed in now: then the field is its control, not a repetition.
  const parts = summaryFieldsOf(meta, reading.record, entity.summary);
  const said = new Set([meta?.display, parts.state, parts.type]);
  // An action may bring its own dialog (`DockedAction`): its action goes to the dock, its dialog
  // is drawn by the screen — the screen calls its hook, never passes it.
  const asked = actions?.(reading) ?? null;
  const given = Array.isArray(asked)
    ? filled(asked as readonly (DockAction | DockedAction | Hole)[])
    : null;
  const docked = given === null ? [] : given.filter(isDocked);
  const own = actionsOf(
    given !== null
      ? given.map((one) => (isDocked(one) ? one.action : one))
      : (asked as ScreenActions),
  );
  const offeredHere =
    stored === undefined ? [] : recordScope.offered(stored).map(dockActionOf);
  // One call to action: the screen's record's; when it has none, the first another gives.
  // With another record's beside them, each says whose it is: «Más» reads by record.
  const name = others.size === 0 ? "" : nameOf(meta, reading.locale);
  const whose =
    name === ""
      ? undefined
      : {
          label: name,
          status,
        };
  const ofMine = (one: DockAction): DockAction =>
    whose === undefined || one.group !== undefined ? one : { ...one, group: whose };
  // What was added goes after the screen's own: the dock calls for the first that asks for it.
  const addedHere =
    stored === undefined
      ? []
      : addedScope
          .offered(stored)
          .map((one) => ({ ...dockActionOf(one), id: `added/${one.id}` }));
  const mine = [...own.dock, ...offeredHere, ...addedHere].map(ofMine);
  // The same record in two blocks offers its steps once.
  const theirs = [
    ...new Map([...others.values()].flat().map((one) => [one.id, one])).values(),
  ];
  const calling = mine.some((one) => one.primary === true)
    ? undefined
    : theirs.find((one) => one.primary === true);
  const besides = [
    ...(calling === undefined ? [] : [calling]),
    ...theirs
      .filter((one) => one !== calling)
      .map((one) => ({ ...one, primary: undefined, tucked: mine.length > 0 || one.tucked })),
  ];
  const byItsWay =
    asksNext === undefined
      ? undefined
      : askedFields(stillAskedOf(reading as unknown as ReadyRecord<AnyRecord>, asksNext));
  const notByItsWay = (name: string) => byItsWay?.has(name) !== true;
  const state: RecordScreenState = {
    screen: screen as unknown as Screen,
    reading: reading as unknown as ReadyRecord<AnyRecord>,
    // What its way asks for is drawn there (`NextStage`), not twice.
    fields: (
      fields ??
      layout.fields.filter(
        (name) => reading.isNew || !said.has(name) || !edit.state(name).readonly,
      )
    ).filter(notByItsWay),
    staged,
    // Chosen fields are the whole form: the embedded sections come only with the model's.
    sections: fields === undefined ? layout.sections.filter(notByItsWay) : [],
    pages: (pages ?? layout.pages).filter(
      (name) => notByItsWay(name) && isPageOf(reading, name),
    ),
    page,
    setPage,
    cursorFor,
    // On a phone a form is one column: two side by side at 400 px squeezed a text area beside
    // its word (web-ui's grid does not narrow by itself).
    columns: phone || (api.surface !== "page" && api.surface !== "modal") ? 1 : 2,
    phone,
    settings,
    sectioned: formStyle === "sections",
    hidden: false,
    docked:
      own.drawn === null
        ? [...mine, ...besides, ...lifecycle.actions.map(ofMine)]
        : // Drawn by hand, the rail holds the screen's node: the written `<Action>`s still float.
          [...[...offeredHere, ...addedHere].map(ofMine), ...besides],
    drawn:
      own.drawn === null ? null : (
        <>
          {own.drawn}
          <LifecycleButtons actions={lifecycle.actions} />
        </>
      ),
    autoReload:
      autoReload === undefined || reading.isNew
        ? undefined
        : reloadControlOf({ options: autoReload, state: reloading, unsaved: hasUnsaved }),
    hostActions: recordScope.host,
    offerInDock,
    holdUnsaved,
    restoredAway,
    putRestoredAway: () => setRestoredAway(true),
    talk: activityOf(talk),
    addedDrawn,
    links: linked.map((one) => {
      if (!isRelated(one)) return one;
      const count = counts[related.indexOf(one)];
      return {
        icon: one.icon,
        label: one.label,
        ...(count === null || count === undefined ? {} : { count }),
        onClick: () => api.open(one.list.listRef(one.where as never, one.title)),
      };
    }),
  };
  const fallback = (
    <>
      <Rail />
      <Paper />
      <Activity />
    </>
  );
  // Written alone, `RecordScreen.Actions` with actions in it and `RecordScreen.Notice`s ADD to
  // the default screen.
  const tree =
    children === undefined ? (
      fallback
    ) : contributing ? (
      <>
        {top
          .filter((one) => one.type === Notice)
          .map((one, i) => (
            <Fragment key={i}>{one}</Fragment>
          ))}
        {fallback}
      </>
    ) : (
      // A tree written with `RecordScreen.Actions` and its actions at the top: they go where the
      // rail draws its actions (`Rail`, or `Actions` inside it) — the tree keeps the rest.
      railed(
        top.filter((one) => !adds(one) && one.type !== Stages),
        way,
      )
    );

  return (
    <ReadingsBoundary readings={reloading.readings}>
      <RecordScreenContext.Provider value={state}>
        {refused === undefined ? null : (
          <Refused error={refused.error} onRetry={refused.reload} />
        )}
        {/* The next one of a pile starts clean: nothing half written in a control stays. */}
        <Record key={screen.stored} {...screen.record}>
          {resolveParts(tree, state)}
        </Record>
        {/* What a lifecycle action asks or answers — what a deletion would do, a refusal. */}
        {lifecycle.dialog}
        {docked.map((one) => (
          <Fragment key={one.action.id}>{one.dialog}</Fragment>
        ))}
        {recordScope.host(
          writtenActions.length === 0
            ? null
            : writtenActions.map((one, i) => <Fragment key={i}>{one.children}</Fragment>),
        )}
        {recordScope.window}
        {addedScope.host(<AddedActions pieces={added.pieces} />)}
        {addedScope.window}
      </RecordScreenContext.Provider>
    </ReadingsBoundary>
  );
}

/**
 * A record screen by parts: the framework's default, or any part of it replaced. See the top of
 * this file.
 */
export const RecordScreen = Object.assign(RecordScreenRoot, {
  Rail,
  Crumbs,
  Pager,
  Reload,
  Smart,
  Stages,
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
  Pages,
  Added,
  Audit,
  Activity,
});

/**
 * The record of an entity, drawn from its model — the screen `entityView` opens when the
 * application writes none: in the page, a modal, the preview or a panel, the same. It is
 * `RecordScreen` with no tree of its own.
 *
 *     entityView(invoices, { transport, name: "Facturas" })          // this screen
 *     entityView(invoices, { …, record: (props) =>
 *       <EntityRecord {...props} entity={invoices} fields={["customer_id", "due_date"]}
 *         actions={(invoice) => <CommandButton entity={invoices} command="post" … />} /> })
 */
export function EntityRecord<T extends AnyRecord>(
  props: Omit<RecordScreenProps<T>, "children" | "history">,
) {
  return <RecordScreen {...props} />;
}

/**
 * A list of records related to this one, declared — Odoo's smart button: its icon and words, the
 * entity it lists and what keeps them (`where`, from the record), and the title its list opens
 * with. The screen counts it and opens it; the application writes no hook for it.
 *
 *     links={(pago) => [
 *       { icon: Receipt, label: "Sus pagos", list: pagos, title: pago.colegiado_nombre,
 *         where: { field: "colegiado_id", operator: "=", value: pago.colegiado_id } },
 *     ]}
 */
export type RelatedLink = {
  icon: SmartLink["icon"];
  label: string;
  list: Entity;
  where: Expression;
  /** Whose the list is: «María» of «Pagos · María». */
  title?: string;
};

function isRelated(one: SmartLink | RelatedLink): one is RelatedLink {
  return "list" in one;
}
