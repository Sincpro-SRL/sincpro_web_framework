"use client";

import type { Entity, ResourceRef } from "@sincpro/client-framework";
import type { AnyRecord, Criteria, Expression } from "@sincpro/criteria";
import { labelOf, nameOf } from "@sincpro/criteria";
import { usePhone, type ViewProps } from "@sincpro/web-composer";
import { withoutEchoes } from "@sincpro/web-framework/core/conversation";
import { frameworkCopy } from "@sincpro/web-framework/core/copy";
import { formOf } from "@sincpro/web-framework/core/form";
import { filled, type Hole } from "@sincpro/web-framework/core/holes";
import type { RecordRead } from "@sincpro/web-framework/core/server";
import { summaryFieldsOf } from "@sincpro/web-framework/core/summary";
import { useCounts } from "@sincpro/web-framework/react/useCounts";
import { useListing } from "@sincpro/web-framework/react/useListing";
import { type RecordReading, useRecord } from "@sincpro/web-framework/react/useRecord";
import { useSummaryOf } from "@sincpro/web-framework/react/useSummary";
import { actionsOf, type ScreenActions } from "@sincpro/web-framework/web/list/dock";
import { EntityList } from "@sincpro/web-framework/web/list/EntityList";
import {
  presentationOf,
  presented,
  type RowLook,
} from "@sincpro/web-framework/web/list/presentation";
import {
  type NoProps,
  part,
  partsIn,
  resolveParts,
  topOf,
  written,
} from "@sincpro/web-framework/web/parts";
import { dockActionOf, useActionScope } from "@sincpro/web-framework/web/record/action";
import type { FieldControl } from "@sincpro/web-framework/web/record/control";
import {
  type ConversationActivity,
  type ConversationSetup,
  useConversationActivity,
} from "@sincpro/web-framework/web/record/conversation";
import { type DockedAction, isDocked } from "@sincpro/web-framework/web/record/dock";
import { RecordField } from "@sincpro/web-framework/web/record/edit";
import { useRecordOpening } from "@sincpro/web-framework/web/record/opening";
import { factsOf } from "@sincpro/web-framework/web/record/record";
import {
  LifecycleButtons,
  useRecordLifecycleActions,
} from "@sincpro/web-framework/web/record/RecordLifecycle";
import { Refused } from "@sincpro/web-framework/web/Refused";
import { type RecordTag, useRecordScreen } from "@sincpro/web-framework/web/workspace/record";
import { useViewOf } from "@sincpro/web-framework/web/workspace/view";
import {
  Button,
  Callout,
  Disclosure as FoldedSection,
  type DockAction,
  type DockMoment,
  FormGroup,
  FormSection,
  Record,
  RecordCard,
  RecordSkeleton,
  Skeleton,
  type SmartLink,
  Tag,
  useFormIndexEntry,
  useFormStyle,
} from "@sincpro/web-ui";
import {
  cloneElement,
  type ComponentProps,
  createContext,
  Fragment,
  type ReactElement,
  type ReactNode,
  type RefObject,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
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

/* ----------------------------------------------------------------------------------------- *
 *  The screen's state, shared with every part and every block of the application
 * ----------------------------------------------------------------------------------------- */

/** A record that is on screen: read, never loading or failed. */
export type ReadyRecord<T> = RecordReading<T> & { status: "ready"; record: T; error: null };

type Screen = ReturnType<typeof useRecordScreen<AnyRecord>>;

type RecordScreenState = {
  screen: Screen;
  reading: ReadyRecord<AnyRecord>;
  /** The fields the screen shows by default: the root's `fields`, or the model's form. */
  fields: readonly string[];
  /** The embedded values drawn as sections of their own (a payment's receipt). */
  sections: readonly string[];
  /** The one2many drawn as pages. */
  pages: readonly string[];
  page: string | undefined;
  setPage: (page: string) => void;
  /** How many columns the form takes where it is mounted. */
  columns: 1 | 2;
  phone: boolean;
  /** web-ui's «settings» form style: each section a card, so the main one needs its name. */
  settings: boolean;
  /** web-ui's «sections» form style: the pages are cards, one under the other. */
  sectioned: boolean;
  /** It is drawn in a page that is not the open one: kept, out of sight. */
  hidden: boolean;
  /** The actions the view style floats in the dock (the screen's and the lifecycle's). */
  docked: ReturnType<typeof actionsOf>["dock"];
  /** The actions the screen draws by hand, with the lifecycle's buttons beside them. */
  drawn: ReactNode | null;
  /** What hangs off the record, opened in the workspace (`links`). */
  links: readonly SmartLink[];
  /** The root record's own `<Action>`s, written in its `Aggregate`: they join the screen's. */
  hostActions: (children: ReactNode) => ReactNode;
  /** What another record of the screen offers in the dock — nothing, once it is gone. */
  offerInDock: (block: string, actions: readonly DockAction[]) => void;
  /** Another record of the screen holds unsaved work, or no longer does — by the block that
   *  edits it: the same record in two blocks is two edits. */
  holdUnsaved: (block: string, unsaved: boolean) => void;
  /** The restored draft's notice was put away: the draft stays, its notice is read. */
  restoredAway: boolean;
  putRestoredAway: () => void;
  /** Its conversation, when the screen declares one (`conversation`). */
  talk: ConversationActivity | undefined;
};

/** The conversation as the activity's props — its state stays out of them. */
function activityOf(
  talk: ReturnType<typeof useConversationActivity>,
): ConversationActivity | undefined {
  if (talk === undefined) return undefined;
  const { conversation: _state, ...props } = talk;
  return props;
}

const RecordScreenContext = createContext<RecordScreenState | null>(null);

function useScreenState(part: string): RecordScreenState {
  const state = useContext(RecordScreenContext);
  if (state === null) throw new Error(`RecordScreen.${part} is drawn inside a RecordScreen.`);
  return state;
}

/**
 * The record on the screen around it, for a block the application writes inside a
 * `RecordScreen`. It is always read: the screen draws its children only then.
 *
 *     function InvoiceTotals() {
 *       const invoice = useScreenRecord(invoices);
 *       return <Money value={invoice.record.total} />;
 *     }
 *
 * The entity is only its type: the record is the screen's.
 */
export function useScreenRecord<T extends AnyRecord>(_entity?: Entity<T>): ReadyRecord<T> {
  return useScreenState("useScreenRecord").reading as unknown as ReadyRecord<T>;
}

/**
 * How many columns the record's form takes where the screen is mounted — two on a page or in a
 * modal, one in a panel, a peek or a phone —, for a block of the application that lays itself out
 * the same way («three figures side by side when wide»). The screen decided it; a block never
 * asks the workspace where it opened.
 */
export function useScreenColumns(): 1 | 2 {
  return useScreenState("useScreenColumns").columns;
}

/* ----------------------------------------------------------------------------------------- *
 *  Parts that become web-ui slots
 * ----------------------------------------------------------------------------------------- */

/** A part of the record screen, resolved against its state. */
function screenPart<P>(
  name: string,
  resolve: (props: P, state: RecordScreenState) => ReactNode,
) {
  return part<P, RecordScreenState>(`RecordScreen.${name}`, resolve);
}

/** The crumbs that lead back, when the workspace opened it from somewhere. */
const Crumbs = screenPart<NoProps>("Crumbs", (_props, { screen }) =>
  screen.crumbs.length === 0 ? null : <Record.Crumbs crumbs={screen.crumbs} />,
);

/** «3 / 64» and the neighbours, when it was opened from a list and nothing is typed. */
const Pager = screenPart<NoProps>("Pager", (_props, { screen }) =>
  screen.pager === undefined ? null : <Record.Pager {...screen.pager} />,
);

/**
 * The screen's actions and the record's lifecycle — floating in the dock, or in the rail when
 * the screen draws them by hand. The application's word on the record's moment goes with them.
 *
 * The `<Action>`s written inside it act on the record — offered once it is stored —, beside the
 * `actions` prop's and before the lifecycle's. Written alone in the screen, it keeps the
 * default screen:
 *
 *     <RecordScreen entity={colegiados} {...props}>
 *       <RecordScreen.Actions>
 *         <AccionesDeSituacion />
 *       </RecordScreen.Actions>
 *     </RecordScreen>
 */
const Actions = screenPart<{ visible?: number | undefined; children?: ReactNode }>(
  "Actions",
  ({ visible }, state) => {
    const { docked, drawn, screen } = state;
    const moment = screen.moment;
    return [
      drawn === null ? null : <Record.Actions key="actions">{drawn}</Record.Actions>,
      docked.length === 0 && moment === undefined ? null : (
        <Record.Dock key="dock" actions={docked} moment={moment} visible={visible} />
      ),
    ];
  },
);

/** What hangs off the record — its payments, its members —, as web-ui's smart buttons. */
const Smart = screenPart<NoProps>("Smart", (_props, { links }) =>
  links.length === 0 ? null : <Record.Smart links={links} />,
);

/** The band in front of the record. Empty, it draws crumbs, pager, links and actions — and no band at
 *  all when none of them has anything to say (an empty one is a blank strip in a modal). */
const Rail = screenPart<{ children?: ReactNode }>("Rail", ({ children }, state) => {
  const inside = written(
    resolveParts(
      children ?? [
        <Crumbs key="crumbs" />,
        <Pager key="pager" />,
        <Smart key="smart" />,
        <Actions key="actions" />,
      ],
      state,
    ),
  );
  return inside.length === 0 ? null : <Record.Rail>{inside}</Record.Rail>;
});

/** Who made it and who changed it last, when the record says so. */
const Audit = screenPart<NoProps>("Audit", (_props, { screen }) =>
  screen.audit === undefined ? null : <Record.Audit {...screen.audit} />,
);

/** The record's history beside the paper, and its conversation when the screen declares one —
 *  one column, by time. A fact that IS a message is drawn once, as the message. */
const Activity = screenPart<NoProps>("Activity", (_props, { screen, talk }) =>
  screen.history === undefined && talk === undefined ? null : (
    <Record.Activity {...talk} events={withoutEchoes(screen.history, talk?.messages)} />
  ),
);

/**
 * The one2many as pages of a notebook — `names` chooses and orders them. Not on a new record:
 * it has no lines on the server yet.
 *
 * Or the application's own pages, web-ui's `Record.Page`s written in it: each is drawn when it is
 * first opened, so what it reads is asked for then, and kept from there on — what was typed in
 * one survives a look at another.
 *
 *     <RecordScreen.Pages>
 *       <Record.Page id="account" label="Account"><AccountBlock /></Record.Page>
 *       <Record.Page id="payments" label="Payments"><Payments /></Record.Page>
 *     </RecordScreen.Pages>
 */
const Pages = screenPart<{ names?: readonly string[]; children?: ReactNode }>(
  "Pages",
  (props, state) => {
    const { names, children } = props;
    const { reading, page, setPage } = state;
    if (children !== undefined) {
      const written = topOf(children) as ReactElement<WrittenPage>[];
      const current = page ?? written[0]?.props.id ?? "";
      return (
        <Record.Pages current={current} onChange={setPage}>
          {state.sectioned
            ? children
            : written.map((one) =>
                // web-ui draws the open page's children: the same element in every page, so that
                // React keeps it when another one opens.
                cloneElement(
                  one,
                  { key: one.props.id },
                  <OpenedPages pages={written} current={current} />,
                ),
              )}
        </Record.Pages>
      );
    }
    const tabs = names ?? state.pages;
    if (tabs.length === 0 || reading.isNew) return null;
    return (
      <Record.Pages current={page ?? tabs[0]} onChange={setPage}>
        {tabs.map((name) => (
          <Record.Page
            key={name}
            id={name}
            label={labelOf(reading.meta, name, reading.locale)}
          >
            <RecordField record={reading} name={name} bare />
          </Record.Page>
        ))}
      </Record.Pages>
    );
  },
);

type WrittenPage = { id: string; children?: ReactNode };

/** The pages opened so far, the current one in sight. */
function OpenedPages({
  pages,
  current,
}: {
  pages: readonly ReactElement<WrittenPage>[];
  current: string;
}) {
  const state = useScreenState("Pages");
  const [opened, setOpened] = useState<ReadonlySet<string>>(() => new Set([current]));
  if (!opened.has(current)) setOpened(new Set([...opened, current]));
  return pages
    .filter(({ props }) => opened.has(props.id))
    .map(({ props }) => (
      <div
        key={props.id}
        hidden={props.id !== current}
        className="flex min-w-0 flex-col gap-5"
      >
        <RecordScreenContext.Provider
          value={{ ...state, hidden: state.hidden || props.id !== current }}
        >
          {props.children}
        </RecordScreenContext.Provider>
      </div>
    ));
}

/**
 * What happened to the edit itself, as web-ui's notices of the record — never among the fields:
 * someone else saved first (`bad`: it blocks, so it stays in view between the rail and the
 * paper, with «Read it again»), or a kept draft came back (`info`: into the rail's indicator,
 * and it can be put away). Elements of web-ui's slot, written straight into `Record` or its paper.
 */
function noticesOf(
  reading: RecordReading<AnyRecord>,
  restoredAway: boolean,
  putRestoredAway: () => void,
): ReactNode[] {
  const copy = frameworkCopy().record;
  const { conflict, restored } = reading.edit;
  return [
    conflict ? (
      <Record.Notice
        key="conflict"
        tone="bad"
        action={
          <Button size="sm" role="secondary" onClick={reading.reload}>
            {copy.reload}
          </Button>
        }
      >
        {copy.conflict}
      </Record.Notice>
    ) : null,
    restored && !restoredAway ? (
      <Record.Notice key="restored" tone="info" onDismiss={putRestoredAway}>
        {copy.restored}
      </Record.Notice>
    ) : null,
  ];
}

/**
 * What the server advised about the record or one of its fields, as notices of the record: one
 * the save will refuse while it holds is a warning. A line's warning goes on its line.
 */
function adviceOf(reading: RecordReading<AnyRecord>): ReactNode[] {
  return reading.edit.advice
    .filter((one) => (one.path?.length ?? 0) <= 1)
    .map((one) => (
      <Record.Notice key={one.message} tone={one.blocks_save === true ? "warn" : "info"}>
        {one.message}
      </Record.Notice>
    ));
}

/** The edit's notices, at the top of the screen or inside the paper (`noticesOf`). */
const Notices = screenPart<NoProps>("Notices", (_props, state) =>
  noticesOf(state.reading, state.restoredAway, state.putRestoredAway),
);

/**
 * A notice of the screen's own about the record — «Cuenta desactivada» —, written once in the
 * tree and shown while `when` holds on the record read. web-ui's `Record.Notice` is a slot read
 * as data, so a component of the application cannot decide it; this part does, with the record.
 *
 *     <RecordScreen.Notice tone="warn" title="Cuenta desactivada" when={(c: Cuenta) => !c.activo}>
 *       No puede ingresar al portal.
 *     </RecordScreen.Notice>
 */
const NoticePart = screenPart<
  ComponentProps<typeof Record.Notice> & { when?: ((record: never) => boolean) | undefined }
>("Notice", ({ when, ...notice }, { reading }) =>
  when === undefined || when(reading.record as never) ? <Record.Notice {...notice} /> : null,
);
const Notice = NoticePart as unknown as (<T>(
  props: ComponentProps<typeof Record.Notice> & {
    when?: ((record: T) => boolean) | undefined;
  },
) => null) & { displayName: string };

/** The server's advice, as notices of the record (`adviceOf`). */
const Advice = screenPart<NoProps>("Advice", (_props, { reading }) => adviceOf(reading));

/**
 * The record's notices for a screen that writes web-ui's `Record` itself (`useRecordScreen`):
 * the edit's and the server's advice, as `RecordScreen.Notices` and `.Advice` draw them —
 * elements of web-ui's slot, written straight among `Record`'s children. Nothing while the record
 * is not read.
 *
 *     const notices = useRecordNotices(screen.reading);
 *     <Record {...screen.record}>{notices}<Record.Rail>…</Record.Rail>…</Record>
 *
 * Context: a screen at the hooks level copied the framework's notices — as `Callout`s among the
 * fields, which web-ui says not to do (#112).
 */
export function useRecordNotices<T extends AnyRecord>(
  reading: RecordReading<T>,
): ReactNode[] {
  const [restoredAway, setRestoredAway] = useState(false);
  if (reading.status !== "ready") return [];
  const read = reading as unknown as RecordReading<AnyRecord>;
  return [...noticesOf(read, restoredAway, () => setRestoredAway(true)), ...adviceOf(read)];
}

/* ----------------------------------------------------------------------------------------- *
 *  Parts drawn inside the paper
 * ----------------------------------------------------------------------------------------- */

/** A field drawn the screen's way inside `RecordScreen.Fields`: its control, and the record. */
export type FieldDrawn = (control: FieldControl, record: ReadyRecord<AnyRecord>) => ReactNode;

/**
 * The record's fields in web-ui's form grid: two columns on a page and in a modal, one in a
 * panel, a peek or a phone. `names` chooses and orders them; `title` heads the section and
 * `hint` says what it is for. A field the model cannot draw as the screen wants — a body with
 * pictures, a year — is drawn by `controls`, with the field's control and the record. A section
 * of one field that bears its name («Sesiones», the sessions) does not name it twice: the field
 * is drawn bare under the section's title.
 */
function Fields({
  names,
  title,
  hint,
  controls,
}: {
  names?: readonly string[] | undefined;
  title?: string | undefined;
  hint?: string | undefined;
  controls?: Readonly<Partial<Record<string, FieldDrawn>>> | undefined;
}) {
  const state = useScreenState("Fields");
  const shown = names ?? state.fields;
  const { meta, locale } = state.reading;
  const named =
    title !== undefined && shown.length === 1 && labelOf(meta, shown[0]!, locale) === title;
  return (
    <FormSection columns={state.columns} title={title} hint={hint}>
      {shown.map((name) => {
        const own = controls?.[name];
        return (
          <RecordField
            key={name}
            record={state.reading}
            name={name}
            bare={named ? true : undefined}
            as={own === undefined ? undefined : (control) => own(control, state.reading)}
          />
        );
      })}
    </FormSection>
  );
}

/**
 * Two things read together, side by side: what a payment covers and its proof, a member and the
 * account they sign in with.
 *
 *     <RecordScreen.Columns side={<ProofOfThePayment />}>
 *       <DuesOfThePayment />
 *     </RecordScreen.Columns>
 *
 * The side is a third of the width, its fields in one column; one that draws nothing — a proof not
 * sent yet — leaves the whole width to the main one. How they are placed follows the room there
 * really is, not the kind of surface: with the activity open the main one's fields go one per
 * line, and where two columns would be two strips — a phone, a panel — the side follows below.
 */
function Columns({ side, children }: { side: ReactNode; children: ReactNode }) {
  const state = useScreenState("Columns");
  const [place, width] = useOwnWidth();
  // The same tree in all three: a window made narrower moves the side, never starts over what is
  // being typed in it.
  const beside = state.columns > 1 && width >= SIDE_BY_SIDE;
  const main = beside && width < TWO_AND_A_SIDE ? 1 : state.columns;
  return (
    <div
      ref={place}
      className={
        beside
          ? "grid grid-cols-3 items-start gap-8 has-[>aside:empty]:grid-cols-1"
          : "flex min-w-0 flex-col gap-5"
      }
    >
      <div
        className={`flex min-w-0 flex-col gap-5 ${beside ? "col-span-2 has-[+aside:empty]:col-span-1" : ""}`}
      >
        <RecordScreenContext.Provider value={{ ...state, columns: main }}>
          {children}
        </RecordScreenContext.Provider>
      </div>
      <aside
        className={`flex min-w-0 flex-col gap-5 empty:hidden ${beside && !state.settings && !state.sectioned ? "border-l border-line pl-8" : ""}`}
      >
        <RecordScreenContext.Provider
          value={{ ...state, columns: beside ? 1 : state.columns }}
        >
          {side}
        </RecordScreenContext.Provider>
      </aside>
    </div>
  );
}

/** The narrowest a side column is read beside the main one, and the narrowest that leaves the main
 *  one two fields per line with their labels whole — in pixels of what the two share, which the
 *  activity beside the paper takes from. */
const SIDE_BY_SIDE = 760;
const TWO_AND_A_SIDE = 1240;

/** The width an element really has, followed as it changes. Wide until it is measured: what a
 *  server draws. */
function useOwnWidth(): [RefObject<HTMLDivElement | null>, number] {
  const place = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(Number.POSITIVE_INFINITY);
  useLayoutEffect(() => {
    const element = place.current;
    if (element === null) return;
    const measure = () => setWidth(element.getBoundingClientRect().width);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [place, width];
}

/**
 * What a record has and few people need every day: a section folded to its name.
 *
 *     <RecordScreen.Disclosure id="education" title="Education" names={["diploma", "degree"]}
 *       detail={(member) => member.degree ?? "No degree yet"} />
 *     <RecordScreen.Disclosure id="payments" title="Payments">   // asked for when it is opened
 *       <PaymentsOfTheMember />
 *     </RecordScreen.Disclosure>
 *
 * It is the simple and the advanced mode of a screen without a switch: the day's fields in
 * sight, the rest one press away — and each person finds open what they left open, on every
 * record of that entity in this browser (only the section's id is kept, no data).
 *
 *   - **It never hides a problem.** A field of `names` the server refused, or one still required
 *     while something is typed, opens it.
 *   - **It costs nothing closed.** `children` are drawn when it is first opened, so what they
 *     read — a list, another record, a chart — is asked for then. Fields are the record's, in
 *     hand: they are always there, and the browser's find reaches them.
 *
 * Context: a screen-wide «advanced mode» was the alternative. It makes two screens to learn,
 * nobody knows which one a colleague is looking at, and what it hides stays unsaid.
 */
function Disclosure<T extends AnyRecord = AnyRecord>({
  id,
  title,
  names,
  detail,
  children,
}: {
  /** Its name in this browser's memory: the same on every record of the entity. */
  id: string;
  title: string;
  /** Its fields. */
  names?: readonly string[] | undefined;
  /** What it says closed: a count, a date, «Nothing yet». */
  detail?: ReactNode | ((record: T) => ReactNode);
  /** Its blocks, drawn when it is first opened. */
  children?: ReactNode;
}) {
  const { reading } = useScreenState("Disclosure");
  const { edit, entity } = reading;
  const kept = `sincpro/record/${entity.key}/${id}`;
  const [open, setOpen] = useState(false);
  const [asked, setAsked] = useState(false);
  // After the first drawing: a server draws it closed, and so must the browser's first.
  useEffect(() => {
    if (recalled(kept)) setOpen(true);
  }, [kept]);
  const calls = (field: string) =>
    (names ?? []).some((name) => {
      // An embedded field is written `receipt.number`, and refused at `receipt/number`.
      const at = name.replaceAll(".", "/");
      const said = field.replaceAll(".", "/");
      return said === at || said.startsWith(`${at}/`);
    });
  const needed =
    Object.keys(edit.errors).some(calls) ||
    ((edit.dirty || reading.isNew) && edit.missing.some(calls));
  const expanded = open || needed;
  const place = useFormIndexEntry(title);
  useEffect(() => {
    if (expanded) setAsked(true);
  }, [expanded]);
  return (
    <div id={place} className="min-w-0 scroll-mt-3">
      <FoldedSection
        title={title}
        detail={typeof detail === "function" ? detail(reading.record as T) : detail}
        expanded={expanded}
        onExpandedChange={(next) => {
          setOpen(next);
          recall(kept, next);
        }}
      >
        {names === undefined ? null : <Fields names={names} />}
        {asked || expanded ? children : null}
      </FoldedSection>
    </div>
  );
}

/**
 * Another record, summed up in a card: what it is, its state, two to four facts, and a press
 * opens it.
 *
 *     <RecordScreen.Summary entity={accounts} id={(member) => member.id} title="Account"
 *       facts={["username", "last_access"]} />
 *
 * It is `Aggregate`'s light sibling, between a smart button (a name and a count) and the whole
 * record: for a screen that holds five or six, where each answers one question and is worked on
 * somewhere else. A card, with its state's colour on the edge, so that it reads as a record of
 * its own and never as more fields of this one. It is not edited here. What is done to it from
 * here — «Reset the password» — goes written in it, as buttons of the card:
 *
 *     <RecordScreen.Summary entity={accounts} id={…}>
 *       <RecordScreen.Actions><ResetPassword /></RecordScreen.Actions>
 *     </RecordScreen.Summary>
 */
function Summary<T extends AnyRecord>({
  id: which,
  absent,
  ...card
}: {
  entity: Entity<T>;
  /** Which one: its key, or the key read off the screen's record. `null`: there is none. */
  id: string | null | ((record: never) => string | null | undefined);
  /** What it is to this record: «Account», «Last payment». Without it, its model's name. */
  title?: string | undefined;
  /** The fields that answer the usual question about it. More than four is the record. */
  facts?: readonly (keyof T & string)[] | undefined;
  /** What a press opens, when it is not the record itself: a variant has no page, its product
   *  does. `null`: nothing opens. */
  opens?: ((record: T) => ResourceRef | null) | undefined;
  /** What is drawn when there is none; without it, nothing. */
  absent?: ReactNode;
  /** `RecordScreen.Actions`: the buttons of the card, on the record it sums up. */
  children?: ReactNode;
}) {
  const { reading } = useScreenState("Summary");
  const id = typeof which === "function" ? which(reading.record as never) : which;
  if (reading.isNew || id === null || id === undefined || id === "") return absent ?? null;
  return <SummaryCard key={id} {...card} id={id} />;
}

function SummaryCard<T extends AnyRecord>({
  entity,
  id,
  title,
  facts = [],
  opens,
  children,
}: {
  entity: Entity<T>;
  id: string;
  title?: string | undefined;
  facts?: readonly (keyof T & string)[] | undefined;
  opens?: ((record: T) => ResourceRef | null) | undefined;
  children?: ReactNode;
}) {
  const reading = useRecord(entity, id);
  const own = useBlockActions(reading);
  const summarize = useSummaryOf(entity);
  const opening = useRecordOpening();
  if (reading.status === "loading")
    return <Skeleton rows={2} label={frameworkCopy().record.loading} />;
  if (reading.status === "failed")
    return <Refused error={reading.error} onRetry={reading.reload} />;
  const { record, meta, locale } = reading;
  const summary = summarize(record, meta);
  const field = summaryFieldsOf(meta, record, entity.summary).state;
  const tone =
    field === undefined
      ? undefined
      : presentationOf(entity).tones?.[field as keyof T & string]?.[String(record[field])];
  const target = opens === undefined ? entity.ref(id) : opens(record);
  return (
    <>
      {own.scope.host(aggregateParts(children).actions)}
      {own.scope.window}
      <RecordCard
        title={title ?? nameOf(meta, locale)}
        subtitle={summary.name}
        tags={summary.state == null ? undefined : <Tag tone={tone}>{summary.state}</Tag>}
        tone={tone}
        fields={factsOf(record, meta, facts, { locale }).map((fact) => ({
          label: fact.label,
          value: fact.value,
        }))}
        onOpen={
          opening === null || target === null || opening.holds?.(target) === false
            ? undefined
            : () => opening.open(target, opening.targets[0] ?? "page")
        }
        footer={own.buttons.length === 0 ? undefined : <>{own.buttons}</>}
      />
    </>
  );
}

/**
 * The records related to this one, summed up in a card: how many there are, the latest, and what is
 * done about them.
 *
 *     <RecordScreen.Related entity={dues} title="Dues"
 *       where={(member) => ({ field: "member_id", operator: "=", value: member.id })}>
 *       <RecordScreen.Actions><RegisterPayment /></RecordScreen.Actions>
 *     </RecordScreen.Related>
 *
 * It is `Summary`'s sibling for many, between a smart button (a name and a count) and the whole list
 * in the form: a record is not the place to search four hundred payments, and a count does not say
 * that the last one was rejected. A press on a row opens it; «See all» opens their list, already cut
 * to this record. Its actions are the screen's record's, in the card they are about.
 */
function Related<T extends AnyRecord>({
  entity,
  where,
  title,
  latest = 3,
  row,
  empty,
  children,
}: {
  entity: Entity<T>;
  /** Which ones: read off the screen's record. */
  where: Expression | ((record: never) => Expression);
  /** What they are to this record. Without it, their model's name. */
  title?: string | undefined;
  /** How many are shown, the first ones of their own order. */
  latest?: number | undefined;
  /** How each one reads HERE, over its entity's row: under a member, a due need not say whose. */
  row?: ((record: T) => RowLook) | undefined;
  /** What it says when there are none. */
  empty?: string | undefined;
  /** `RecordScreen.Actions`: the buttons of the card. */
  children?: ReactNode;
}) {
  const { reading } = useScreenState("Related");
  const selection = typeof where === "function" ? where(reading.record as never) : where;
  const asked = JSON.stringify(selection);
  const criteria = useMemo(
    () => ({ selection: JSON.parse(asked), count: "exact" }) as Criteria<T>,
    [asked],
  );
  // The latest `row`, read when a row is drawn: a function written inline must not make another
  // entity on every render, which would read the list again.
  const written = useRef(row);
  written.current = row;
  const drawn = useMemo(() => {
    const look = presentationOf(entity);
    return presented(entity, {
      ...look,
      row: (record: T) => ({ ...look.row?.(record), ...written.current?.(record) }),
    });
  }, [entity]);
  const listing = useListing<T>(drawn, { criteria, pageSize: latest });
  const opening = useRecordOpening();
  const own = useBlockActions(reading);
  if (reading.isNew) return null;
  const named = title ?? nameOf(listing.meta, listing.locale);
  const total = listing.count?.value;
  const opens = opening !== null && opening.holds?.(entity.ref("")) !== false;
  return (
    <FormSection
      title={named}
      columns={1}
      status={total === undefined ? undefined : { label: String(total) }}
      actions={
        <>
          {own.buttons}
          {opens && total !== 0 ? (
            <Button
              size="sm"
              role="ghost"
              onClick={() =>
                opening.open(
                  entity.listRef(selection as never, nameOfRecord(reading)),
                  opening.targets[0] ?? "page",
                )
              }
            >
              {frameworkCopy().record.seeAll}
            </Button>
          ) : null}
        </>
      }
    >
      {own.scope.host(aggregateParts(children).actions)}
      {own.scope.window}
      {total === 0 ? (
        <p className="text-meta text-muted">{empty ?? frameworkCopy().record.noneRelated}</p>
      ) : (
        <EntityList
          listing={listing}
          embedded
          search={false}
          onOpen={
            opens
              ? (row) =>
                  opening.open(
                    entity.ref(
                      String(row[listing.meta?.get_id || listing.meta?.identity || "id"]),
                    ),
                    opening.targets[0] ?? "page",
                  )
              : undefined
          }
        >
          <EntityList.Rows />
        </EntityList>
      )}
    </FormSection>
  );
}

/** The record's own name, for the list opened from it. */
function nameOfRecord({ meta, record }: ReadyRecord<AnyRecord>): string | undefined {
  const named = meta?.display ? record[meta.display] : undefined;
  return typeof named === "string" && named !== "" ? named : undefined;
}

/**
 * Blocks drawn when they are scrolled to — so what they read is asked for then, once.
 *
 *     <RecordScreen.WhenVisible>
 *       <SalesOfTheYear />
 *     </RecordScreen.WhenVisible>
 *
 * For a screen read from top to bottom, where nothing is folded and the last blocks are heavy.
 * Its place is held by a skeleton; a browser that cannot tell draws them at once.
 */
function WhenVisible({ children }: { children: ReactNode }) {
  const [seen, setSeen] = useState(false);
  const place = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (seen || place.current === null) return;
    if (typeof IntersectionObserver === "undefined") {
      setSeen(true);
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((one) => one.isIntersecting)) setSeen(true);
    });
    observer.observe(place.current);
    return () => observer.disconnect();
  }, [seen]);
  if (seen) return <>{children}</>;
  return (
    <div ref={place}>
      <Skeleton rows={4} label={frameworkCopy().record.loading} />
    </div>
  );
}

/** A browser that keeps nothing (a private window, a full store) starts each one closed. */
function recalled(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === "open";
  } catch {
    return false;
  }
}

function recall(key: string, open: boolean): void {
  try {
    if (open) window.localStorage.setItem(key, "open");
    else window.localStorage.removeItem(key);
  } catch {
    // Not kept: the section still opens and closes.
  }
}

/** Each value the record embeds (a payment's receipt) as a section of its own fields. */
function Sections() {
  const { reading, sections, columns } = useScreenState("Sections");
  const { meta, locale } = reading;
  return (
    <>
      {sections.map((name) => (
        <FormSection key={name} title={labelOf(meta, name, locale)} columns={columns}>
          {Object.keys(meta?.fields[name]?.definition?.fields ?? {}).map((one) => (
            <RecordField key={one} record={reading} name={`${name}.${one}`} />
          ))}
        </FormSection>
      ))}
    </>
  );
}

/**
 * What is done to a record beside its workflow — «reset the password», «copy from the last one» —
 * drawn as quiet buttons in its `Aggregate`'s heading, never in the dock:
 *
 *     <RecordScreen.Aggregate entity={accounts}>
 *       <RecordScreen.Actions><Deactivate /></RecordScreen.Actions>               ← workflow: the dock
 *       <RecordScreen.BlockActions><ResetPassword /></RecordScreen.BlockActions>  ← here
 *       <AccountData />
 *     </RecordScreen.Aggregate>
 */
const BlockActions = part<{ children?: ReactNode }, RecordScreenState>(
  "RecordScreen.BlockActions",
  () => {
    throw new Error(
      "RecordScreen.BlockActions goes directly inside a RecordScreen.Aggregate.",
    );
  },
);

/** The words, the state and the ways in of a record that is not the screen's: what the screen's
 *  own says in its heading. */
type AggregateProps<T extends AnyRecord> = {
  /** Whose record it is. The screen's own entity: the screen's record, nothing read again. */
  entity: Entity<T>;
  /** Which one: its key, or the key read off the screen's record. `null`: there is none. */
  id?: string | null | ((record: never) => string | null | undefined) | undefined;
  /** What heads its block. Without it, its model's name. */
  title?: string | undefined;
  hint?: string | undefined;
  /** Its blocks are sections with names of their own («Personal data», «Contact»): they go under
   *  its name — one more level in the index —, not together in one card. */
  grouped?: boolean | undefined;
  /** What is drawn when there is none; without it, nothing. */
  absent?: ReactNode;
  /** Its blocks — each reads it with `useScreenRecord(entity)`, `RecordScreen.Fields` included —
   *  and its `RecordScreen.Actions`. Without blocks, the fields its model shows. */
  children?: ReactNode;
};

/**
 * One of the records a screen shows together: an invoice's customer, a member's account.
 *
 *     function PersonRecord({ entity }) {                    // one template, two ways in
 *       return (
 *         <RecordScreen entity={entity}>
 *           <RecordScreen.Rail />
 *           <RecordScreen.Paper>
 *             <RecordScreen.Aggregate entity={members} id={(one) => one.id}>
 *               <RecordScreen.Actions><MemberActions /></RecordScreen.Actions>
 *               <MemberData />
 *             </RecordScreen.Aggregate>
 *             <RecordScreen.Aggregate entity={accounts} id={(one) => one.id}>
 *               <RecordScreen.Actions><AccountActions /></RecordScreen.Actions>
 *               <AccountData />
 *             </RecordScreen.Aggregate>
 *           </RecordScreen.Paper>
 *         </RecordScreen>
 *       );
 *     }
 *
 * The same tree whichever record was opened. What changes is which one is the screen's:
 *
 *   - **the screen's** — its name, its state and its save are the screen's; its actions come
 *     first in the dock.
 *   - **another** — read by itself, as whoever looks: its state is in its block's heading, with
 *     «Edit» when it can be stored. Edited, it saves by itself there: a record is one version and
 *     one transaction, so one press never pretends to save two. Refused, or still being read,
 *     only its block says so.
 *
 * The workflow has ONE place, whoever's step it is: every record's `Actions` go to the dock, with
 * one call to action. The screen's record gives it; when it has none to give, another's takes it
 * (a due opened while its payment waits for review: «Approve»). The rest of another's are in
 * «More», each saying whose it is — in sight when the opened record has no step of its own. A button in the form is for what is beside the workflow
 * (`BlockActions`).
 *
 * Each reads again when a write names its entity (`Change.entities`): a Command that changes two
 * aggregates declares both on the server (sincpro_framework's `entity_tags`), and every screen
 * that shows either hears it.
 *
 * Context: two aggregates that a person reads as one — a member and the account they sign in
 * with — were two screens joined by a smart button, each with half of the answer.
 */
function Aggregate<T extends AnyRecord>(props: AggregateProps<T>) {
  const state = useScreenState("Aggregate");
  const { entity } = props;
  const [typedIn, setTypedIn] = useState<string | null>(null);
  if (entity.key === state.reading.entity.key) return <OwnAggregate {...props} />;
  const id =
    typeof props.id === "function" ? props.id(state.reading.record as never) : props.id;
  // A new record has no other yet; and another one opened starts its block over — once what is
  // typed in this one is saved or discarded: a refresh that points elsewhere never drops it.
  const asked = state.reading.isNew ? null : id;
  const shown = typedIn ?? asked;
  if (shown === null || shown === undefined || shown === "") return props.absent ?? null;
  return <OtherAggregate key={shown} {...props} id={shown} onTyped={setTypedIn} />;
}

/** Reads the record again after a gesture — never over what is being typed: that one reads
 *  again when it is saved or discarded. */
function useReloadUntyped<T extends AnyRecord>(reading: RecordReading<T>): () => void {
  const latest = useRef(reading);
  latest.current = reading;
  return useCallback(() => {
    if (!latest.current.edit.dirty) latest.current.reload();
  }, []);
}

/** What is written in an aggregate: its workflow, what is done beside it, and its blocks. */
function aggregateParts(children: ReactNode): {
  actions: ReactNode;
  beside: ReactNode;
  blocks: ReactNode[];
} {
  const top = topOf(children);
  const inside = (kind: unknown) => {
    const found = top.filter((one) => one.type === kind);
    return found.length === 0
      ? null
      : found.map((one, i) => (
          <Fragment key={i}>{(one.props as { children?: ReactNode }).children}</Fragment>
        ));
  };
  return {
    actions: inside(Actions),
    beside: inside(BlockActions),
    blocks: top
      .filter((one) => one.type !== Actions && one.type !== BlockActions)
      .map((one, i) => <Fragment key={one.key ?? i}>{one}</Fragment>),
  };
}

/** The scope of a record's `BlockActions`, and their buttons. */
function useBlockActions<T extends AnyRecord>(reading: RecordReading<T>) {
  const { entity } = reading;
  const subject = reading.status === "ready" && !reading.isNew ? reading.record : undefined;
  const scope = useActionScope<T>({
    name: `RecordScreen.BlockActions(${entity.key})`,
    keyOf: () => "record",
    subjects: subject === undefined ? [] : [subject],
    meta: reading.meta,
    entity,
    record: true,
    afterRun: useReloadUntyped(reading),
  });
  // Typed into, its save comes first.
  const busy = reading.edit.dirty || reading.edit.saving;
  return {
    scope,
    buttons: (subject === undefined ? [] : scope.offered(subject)).map((one) => (
      <Button
        key={one.id}
        size="sm"
        role={one.danger ? "danger" : "ghost"}
        icon={one.icon}
        disabled={one.disabled || busy}
        onClick={one.start}
      >
        {one.label}
      </Button>
    )),
  };
}

/** What heads an aggregate's blocks: a group of sections, or one section. */
function AggregateFrame({
  grouped,
  title,
  ...frame
}: Pick<ComponentProps<typeof FormSection>, "status" | "actions" | "hint" | "children"> & {
  grouped: boolean | undefined;
  title: string | undefined;
}) {
  return grouped === true && title !== undefined ? (
    <FormGroup title={title} {...frame} />
  ) : (
    <FormSection title={title} columns={1} {...frame} />
  );
}

function OwnAggregate<T extends AnyRecord>({
  title,
  hint,
  grouped,
  children,
}: AggregateProps<T>) {
  const state = useScreenState("Aggregate");
  const { actions, beside, blocks } = aggregateParts(children);
  const { scope, buttons } = useBlockActions(state.reading);
  const drawn = blocks.length === 0 ? <Fields /> : blocks;
  // Nothing to head them with: its blocks are the screen's own, not one more section.
  const headed = title !== undefined || hint !== undefined || buttons.length > 0;
  return (
    <>
      {state.hostActions(actions)}
      {scope.host(beside)}
      {scope.window}
      {headed ? (
        <AggregateFrame
          grouped={grouped}
          title={title}
          hint={hint}
          actions={buttons.length === 0 ? undefined : <>{buttons}</>}
        >
          {drawn}
        </AggregateFrame>
      ) : (
        drawn
      )}
    </>
  );
}

/** Whether the dock would draw both alike: everything an action says but what it runs. */
function drawnAlike(before: readonly DockAction[], now: readonly DockAction[]): boolean {
  const said = ({ onSelect: _run, ...rest }: DockAction) => rest as Record<string, unknown>;
  return (
    before.length === now.length &&
    now.every((one, at) => {
      const [a, b] = [said(before[at]!), said(one)];
      return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((key) =>
        Object.is(a[key], b[key]),
      );
    })
  );
}

function OtherAggregate<T extends AnyRecord>({
  entity,
  id,
  title,
  hint,
  grouped,
  children,
  onTyped,
}: AggregateProps<T> & {
  id: string;
  /** This record holds what was typed (its key), or no longer does (`null`). */
  onTyped: (id: string | null) => void;
}) {
  const state = useScreenState("Aggregate");
  const read = useRecord(entity, id);
  const [editing, setEditing] = useState(false);
  const reading = editing ? read : readOnly(read);
  const { edit } = read;
  // Leaving the screen asks for this record's unsaved work as it does for the screen's own.
  const { holdUnsaved } = state;
  const block = useId();
  useEffect(() => {
    holdUnsaved(block, edit.dirty);
    onTyped(edit.dirty ? id : null);
    return () => holdUnsaved(block, false);
  }, [holdUnsaved, onTyped, block, id, edit.dirty]);
  const summarize = useSummaryOf(entity);
  const ready = reading.status === "ready";
  const scope = useActionScope<T>({
    name: `RecordScreen.Aggregate(${entity.key})`,
    keyOf: () => id,
    subjects: ready ? [reading.record] : [],
    meta: reading.meta,
    entity,
    record: true,
    afterRun: useReloadUntyped(reading),
  });
  const blockActions = useBlockActions(reading);
  const copy = frameworkCopy().record;
  const named = title ?? (nameOf(reading.meta, reading.locale) || undefined);
  // Its workflow goes to the dock, saying whose it is — not while it is being typed into: its
  // save comes first. The dock is told when what it draws changes; a press runs the latest.
  const offered: DockAction[] =
    !ready || editing || state.hidden
      ? []
      : scope.offered(reading.record).map((one) => {
          const action = dockActionOf(one);
          return {
            ...action,
            id: `${entity.key}/${id}/${one.id}`,
            group: named,
          };
        });
  const latest = useRef(offered);
  latest.current = offered;
  const told = useRef<readonly DockAction[]>([]);
  const { offerInDock } = state;
  useEffect(() => {
    if (drawnAlike(told.current, latest.current)) return;
    told.current = latest.current;
    offerInDock(
      block,
      latest.current.map((one) => ({
        ...one,
        onSelect: () => latest.current.find((now) => now.id === one.id)?.onSelect?.(),
      })),
    );
  });
  useEffect(
    () => () => {
      told.current = [];
      offerInDock(block, []);
    },
    [offerInDock, block],
  );
  if (reading.status === "loading")
    return (
      <FormSection title={named} hint={hint} columns={1}>
        <Skeleton rows={3} label={copy.loading} />
      </FormSection>
    );
  if (reading.status === "failed")
    return (
      <FormSection title={named} hint={hint} columns={1}>
        <Refused error={reading.error} onRetry={reading.reload} />
      </FormSection>
    );
  const { record, meta } = reading;
  const summary = summarize(record, meta);
  const field = summaryFieldsOf(meta, record, entity.summary).state;
  const tone =
    field === undefined
      ? undefined
      : presentationOf(entity).tones?.[field as keyof T & string]?.[String(record[field])];
  const { actions, beside, blocks } = aggregateParts(children);
  const layout = formOf(meta, entity.summary);
  const inside: RecordScreenState = {
    ...state,
    reading: reading as unknown as ReadyRecord<AnyRecord>,
    fields: layout.fields.filter((name) => name !== field),
    sections: layout.sections,
    pages: [],
  };
  const save = () => void edit.save().then((stored) => stored && setEditing(false));
  const discard = () => {
    edit.discard();
    setEditing(false);
  };
  return (
    <AggregateFrame
      grouped={grouped}
      title={named}
      hint={hint}
      status={summary.state == null ? undefined : { label: summary.state, tone }}
      actions={
        editing ? (
          <>
            <Button size="sm" role="secondary" onClick={discard} disabled={edit.saving}>
              {copy.discardAggregate}
            </Button>
            <Button
              size="sm"
              role="primary"
              onClick={save}
              busy={edit.saving}
              disabled={!edit.dirty || edit.missing.length > 0}
            >
              {copy.saveAggregate}
            </Button>
          </>
        ) : (
          <>
            {blockActions.buttons}
            {edit.writable ? (
              <Button size="sm" role="ghost" onClick={() => setEditing(true)}>
                {copy.editAggregate}
              </Button>
            ) : null}
          </>
        )
      }
    >
      {/* Under its own record: an action's component reads it as its blocks do. */}
      <RecordScreenContext.Provider value={inside}>
        {scope.host(actions)}
        {scope.window}
        {blockActions.scope.host(beside)}
        {blockActions.scope.window}
      </RecordScreenContext.Provider>
      {edit.conflict ? (
        <Callout tone="bad" title={copy.conflict}>
          <Button size="sm" role="secondary" onClick={read.reload}>
            {copy.reload}
          </Button>
        </Callout>
      ) : null}
      {edit.failure == null ? null : <Refused error={edit.failure} />}
      <RecordScreenContext.Provider value={inside}>
        {blocks.length === 0 ? <Fields /> : blocks}
      </RecordScreenContext.Provider>
    </AggregateFrame>
  );
}

/** A record shown beside the screen's, until it is edited: read, never typed into. */
function readOnly<T extends AnyRecord>(reading: RecordReading<T>): RecordReading<T> {
  const { edit } = reading;
  return {
    ...reading,
    edit: {
      ...edit,
      writable: false,
      state: (name) => ({ ...edit.state(name), readonly: true }),
      cell: (name, index, field) => ({ ...edit.cell(name, index, field), readonly: true }),
    },
  };
}

/** The paper's default content, in the order every record screen draws it — as elements, never
 *  a component: web-ui finds `Pages` and `Audit` among the paper's own children. */
function paperContent(titled: boolean): ReactNode {
  return (
    <>
      <Notices />
      <Fields title={titled ? frameworkCopy().record.general : undefined} />
      <Sections />
      <Advice />
      <Pages />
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
      children ?? paperContent(state.settings && state.sections.length > 0),
      state,
    )}
  </Record.Paper>
));

/* ----------------------------------------------------------------------------------------- *
 *  The root
 * ----------------------------------------------------------------------------------------- */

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
  moment,
  links,
  fields,
  pages,
  actions,
  history,
  conversation,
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
  const talk = useConversationActivity(conversation, reading.isNew ? "" : reading.id);
  const [page, setPage] = useState<string | undefined>(undefined);
  const [restoredAway, setRestoredAway] = useState(false);
  // The related lists it links to, counted together — before anything returns early: the hook
  // asks nothing while the record is not read.
  const linked =
    reading.status === "ready" && !reading.isNew
      ? filled(links?.(reading.record as T) ?? [])
      : [];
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
  const stored =
    reading.status === "ready" && !reading.isNew ? (reading.record as T) : undefined;
  const recordScope = useActionScope<T>({
    name: "RecordScreen.Actions",
    keyOf: () => "record",
    subjects: stored === undefined ? [] : [stored],
    meta: reading.status === "ready" ? reading.meta : null,
    entity,
    record: true,
    afterRun: reading.reload,
  });
  const top = children === undefined ? [] : topOf(children);
  // What adds to the default screen instead of replacing it: actions written in `Actions`, and
  // the screen's own notices.
  const adds = (one: ReactElement) =>
    one.type === Actions && (one.props as { children?: ReactNode }).children !== undefined;
  const contributing =
    top.length > 0 && top.every((one) => one.type === NoticePart || adds(one));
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
  const whose = others.size === 0 ? undefined : nameOf(meta, reading.locale) || undefined;
  const mine = [...own.dock, ...offeredHere].map((one) =>
    whose === undefined || one.group !== undefined ? one : { ...one, group: whose },
  );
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
  const state: RecordScreenState = {
    screen: screen as unknown as Screen,
    reading: reading as unknown as ReadyRecord<AnyRecord>,
    fields:
      fields ??
      layout.fields.filter(
        (name) => reading.isNew || !said.has(name) || !edit.state(name).readonly,
      ),
    // Chosen fields are the whole form: the embedded sections come only with the model's.
    sections: fields === undefined ? layout.sections : [],
    pages: pages ?? layout.pages,
    page,
    setPage,
    // On a phone a form is one column: two side by side at 400 px squeezed a text area beside
    // its word (web-ui's grid does not narrow by itself).
    columns: phone || (api.surface !== "page" && api.surface !== "modal") ? 1 : 2,
    phone,
    settings,
    sectioned: formStyle === "sections",
    hidden: false,
    docked:
      own.drawn === null
        ? [...mine, ...besides, ...lifecycle.actions]
        : // Drawn by hand, the rail holds the screen's node: the written `<Action>`s still float.
          [...offeredHere, ...besides],
    drawn:
      own.drawn === null ? null : (
        <>
          {own.drawn}
          <LifecycleButtons actions={lifecycle.actions} />
        </>
      ),
    hostActions: recordScope.host,
    offerInDock,
    holdUnsaved,
    restoredAway,
    putRestoredAway: () => setRestoredAway(true),
    talk: activityOf(talk),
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
          .filter((one) => one.type === NoticePart)
          .map((one, i) => (
            <Fragment key={i}>{one}</Fragment>
          ))}
        {fallback}
      </>
    ) : (
      // A tree written with `RecordScreen.Actions` and its actions at the top: they go where the
      // rail draws its actions (`Rail`, or `Actions` inside it) — the tree keeps the rest.
      top.filter((one) => !adds(one))
    );

  return (
    <RecordScreenContext.Provider value={state}>
      {refused === undefined ? null : (
        <Refused error={refused.error} onRetry={refused.reload} />
      )}
      <Record {...screen.record}>{resolveParts(tree, state)}</Record>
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
    </RecordScreenContext.Provider>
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
  Smart,
  Actions,
  Paper,
  Notice,
  Notices,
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
