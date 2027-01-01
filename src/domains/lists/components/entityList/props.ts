import type { EntityOperations } from "@sincpro/client-framework";
import type { Listing, ListSelection } from "@sincpro/client-framework/react";
import type {
  CatalogBox,
  CatalogPoint,
  FieldName,
  GroupLevel,
  NamedFilter,
} from "@sincpro/client-framework/records";
import type { AnyRecord, Expression } from "@sincpro/criteria";
import type { WorkspaceApi } from "@sincpro/web-composer";
import type {
  AskField,
  ScreenActions,
} from "@sincpro/web-framework/domains/actions/entrypoints";
import type { Hole } from "@sincpro/web-framework/domains/common/entrypoints";
import type { FieldControl } from "@sincpro/web-framework/domains/fields/entrypoints";
import type { RowCommand } from "@sincpro/web-framework/domains/lists/services/rowCommands";
import type { AutoReload } from "@sincpro/web-framework/domains/lists/services/useAutoReload";
import type {
  CompareBest,
  CompareField,
  ListCalendar,
  ListCompare,
  ListCrumb,
  ListEmpty,
  ListGantt,
  ListPlan,
  ListPresentProps,
  ListQueue,
  ListReview,
  ListSet,
  ListTimeline,
  MapBounds,
  MapRoute,
  OpenTarget,
  RecordMapViewProps,
  RowAction,
  YesNoColumn,
} from "@sincpro/web-ui";
import type { ReactNode } from "react";

/** The columns changed from the list, by field (`EntityList editable`). */
export type EditableColumns<T = AnyRecord> =
  | readonly FieldName<T>[]
  | Readonly<Partial<Record<FieldName<T>, true | ((control: FieldControl) => ReactNode)>>>;

/** The cells a screen draws its way, by the name of their column, wherever that name comes from. */
export type ListCells<T> = Readonly<Partial<Record<string, (row: T) => ReactNode>>>;

/**
 * What a screen says to an `EntityList`: values, never regions — a region is a part
 * (`EntityList.Bar`, `EntityList.Table`…).
 */
export type EntityListProps<
  T extends AnyRecord,
  Operations extends EntityOperations = EntityOperations,
> = {
  /** What it draws, as it is read: `useListing(invoices)`, of an entity or of a named list. */
  listing: Listing<T, Operations>;
  /**
   * The workspace this list is a view of. With it, a row opens its record as a page, the
   * identity column is the composer's `RecordLink` (peek, side panel, window on hover) and the
   * breadcrumb is the composer's — nothing for the screen to write.
   */
  api?: WorkspaceApi | undefined;
  /** The fields shown, in order. Without it, the named list's, or every scalar field. */
  columns?: readonly FieldName<T>[] | undefined;
  /** The cells that are not plain text: a link, a tag. Written inline is fine:
   *  the functions are read when a cell is drawn. */
  cells?: Readonly<Partial<Record<FieldName<T>, (row: T) => ReactNode>>> | undefined;
  /**
   * The columns a person changes from the list — a due date, a stage —, without opening the
   * record: the cell opens its field in a popover, saved as the record's own form saves it. A
   * name is drawn with the control its type asks for; as an object, `true` is that one and a
   * function is the application's. A row whose hints say the field is read only is not offered,
   * nor any of an entity with no `edit`.
   *
   *     editable={["due_date", "payment"]}
   *     editable={{ due_date: true, stage: (control) => <StageLadder {...control} /> }}
   */
  editable?: EditableColumns<T> | undefined;
  /**
   * How a yes/no column reads, by field — web-ui's `yesNo`: `check` (the default: ✓ and
   * nothing), `icon` (a green ✓ and a quiet ✕), `word` — or a `checkbox` / `switch` that
   * changes it from the list with `onToggle` (an update, a Command). Memoise it.
   *
   *     yesNo={{ published: { look: "switch", onToggle: (course, on) => publish.run(course.id, on) } }}
   */
  yesNo?: Readonly<Partial<Record<string, YesNoColumn<T>>>> | undefined;
  /**
   * The ways to look at the set, the first one shown: `table` (columns), `rows` (a name and
   * its facts, what a narrow panel wants), `board` (cards), `sheet` (a spreadsheet, every
   * cell a value — web-ui's, windowed) and `tiles` (a grid of pictures — a till's products, a
   * shop's items; asked for, never offered by itself: a set of invoices has no picture). The
   * same set, the same search, the same page in each. Without it, a named list's; else the
   * first four on a screen, and the table (rows when narrow) inside a record. The id of one
   * of `faces` opens on that face.
   */
  views?: readonly (View | (string & {}))[] | undefined;
  /**
   * The set crossed by two fields — `{ rows: "state", columns: "payment" }` — counted and added
   * up by the server (`usePivot`), offered as the `pivot` face. Only while it is on screen does
   * it ask; never folded from the page.
   */
  pivot?:
    | {
        rows: FieldName<T> | GroupLevel<T>;
        columns: FieldName<T> | GroupLevel<T>;
        /** What each crossing adds up. Without it, the figures the model computes. */
        measures?: readonly FieldName<T>[];
      }
    | undefined;
  /** Without it, the model's own name. */
  title?: string | undefined;
  /** What this list is, under its name. */
  description?: string | undefined;
  /** Where it hangs from: the steps before its name, each a way back. */
  crumbs?: readonly ListCrumb[] | undefined;
  /**
   * What the list starts — «Importar», «Exportar ▸» —, beside «Nuevo». As data (`DockAction`s)
   * the application's view style draws them with «Nuevo»: the bar's buttons in `traditional`,
   * one pill floating at the bottom in `modern` (web-ui's `ViewStyleProvider`). A node drawn
   * by hand stays in the bar. An action with its own window (`DockedAction`, from
   * `useServiceAction` or the application's hook) goes here too: the list draws its window, as
   * `RecordScreen` does. Or written as `<Action>`s in `EntityList.Actions`.
   */
  actions?: ScreenActions | undefined;
  /** A row was pressed. Without it and with `api`, its record opens in the workspace. */
  onOpen?: ((row: T) => void) | undefined;
  /** A look at a row's record without leaving the list (👁). With `api`, the workspace's. */
  onPeek?: ((row: T) => void) | undefined;
  /**
   * Where a row's record may open besides a press (the page): a look (👁), a modal, beside, a
   * window — offered in «Abrir en…» by the row's name. With `api`, everywhere the workspace
   * allows from here (`targetsFor`: no modal from inside a modal); `[]` or a few restrict it.
   */
  openTargets?: readonly OpenTarget[] | undefined;
  /** Open a row's record there — without `api`, how a screen (a one2many) places it. */
  onOpenIn?: ((row: T, to: OpenTarget) => void) | undefined;
  /**
   * What an empty list says. A text is its sentence; an object is web-ui's empty (2.14) — a
   * `title`, an `icon` or the application's `illustration`, an `action` — for a list that IS the
   * screen («Todavía no hay facturas» with a button to create one). What it leaves out is the
   * framework's words, and `whenFiltered` is what it says when a search emptied it.
   */
  empty?: string | EntityEmpty | undefined;
  /**
   * `"bar"` (the default) is the full search bar with the criteria builder; `"box"` is one
   * text box over the entity's search template — a chooser, a narrow panel; `false` is none.
   * Both ask the server on Enter, never per keystroke: a table is searched on purpose.
   */
  search?: "bar" | "box" | false | undefined;
  /**
   * The bar remembers, in this browser, the last searches put on this list, and offers them
   * when it takes the focus empty («Recientes»). `true` keeps them under the list's key (a
   * named list's, else its entity's); a text, under that name — one per tenant, say. Off by
   * default: what was searched may name a customer, and whether a browser may keep it is the
   * application's call.
   */
  recent?: boolean | string | undefined;
  /** Whether it offers the person's saved views, where the application keeps them
   *  (`GlobalContext savedViews`). `true` by default; never inside a record or a chooser. */
  savedViews?: boolean | undefined;
  /**
   * The person arranges the table's columns: their order and which ones stay at the left, in
   * the columns panel; their widths, by the edge of a header. By default, where their views are
   * kept — the arrangement is kept with the view, as the columns they chose. `true` lets them
   * anywhere, remembered while the list is on screen; `false` never.
   */
  arrangeable?: boolean | undefined;
  /** What each group adds up when the list is grouped — «Total 1.204.933,00» in its header,
   *  summed by the server over every row of it. Without it, the figures the model computes
   *  (read-only exact numbers, `sumsOf`); `false` adds nothing up. */
  sums?: readonly FieldName<T>[] | false | undefined;
  /** The cuts this list offers by name: «sólo pagadas», «vencidas». */
  filters?: readonly NamedFilter<T>[] | undefined;
  /** The fields the search bar offers to look a typed text up in. Without it, the list
   *  definition's, else the entity's search template's, else its display (`facetsOf`). */
  facets?: readonly FieldName<T>[] | undefined;
  /** The fields «Group by» offers, in this order — among those the model lets split the set.
   *  Without it, the list definition's, else every one the model does. */
  groupable?: readonly FieldName<T>[] | undefined;
  /**
   * Rows can be ticked — and, past the page, «Elegir los 187 que coinciden». With `api`, what is
   * chosen is PUBLISHED to the workspace (`api.select`): a panel beside it follows the selection
   * without knowing this list.
   */
  selectable?: boolean | undefined;
  /** The selection, held by the screen (`useSelection(listing)`): read and set from outside the
   *  list. Without it the list holds its own. */
  selection?: ListSelection<T> | undefined;
  /** What to do with what is chosen, while something is — handed the selection to act on it
   *  (`useBatchCommand`). As data, the view style draws it: in the bar in place of the search
   *  in `traditional`, a pill floating at the bottom in `modern` («3 elegidas ✕ · Confirmar»).
   *  Giving it makes the rows choosable: `selectable` is not needed with it. */
  selectionActions?:
    ScreenActions | ((selection: ListSelection<T>) => ScreenActions) | undefined;
  /**
   * The fields a person changes on every record chosen — «Cambiar un dato…» beside the
   * selection's actions —, each as an action asks for it (`AskField`): by name, or with a hint
   * or the application's control. Each record is saved as its own form saves it, one outcome per
   * record. Needs the entity's `edit`; makes the rows choosable.
   *
   *     changeMany={["due_date", { name: "salesperson_id", hint: "Se le avisa por correo" }]}
   */
  changeMany?: readonly AskField[] | undefined;
  /**
   * A button that reads the list again.
   * Beside it, how often it does so alone: `true` lets the person choose, starting off;
   * `{ seconds: 30 }` starts on; `{ seconds: 30, choices: [] }` fixes it.
   * It waits while nobody looks at the tab (`useAutoReload`).
   */
  autoReload?: AutoReload | undefined;
  /**
   * What a record holds, opened under its row in the table by an arrow — an invoice's lines —,
   * to compare several without leaving the list. The application's component, mounted when the
   * row opens: what it reads is asked for the rows a person opened, never for the page. `null`
   * for a record that holds nothing, which gets no arrow.
   *
   *     detail={(invoice) => <InvoiceLines invoice={invoice} />}
   */
  detail?: ((row: T) => ReactNode) | undefined;
  /** The list is a FIELD of a record — its lines, its members — and not a screen. */
  embedded?: boolean | undefined;
  /**
   * With `api` and an entity that declares `create`, the bar offers «New», which opens the
   * record's form with no id (`entity.newRef()`). `false` hides it — a list of what only a
   * Command produces, or a caller who may not create. A text is its words, the business's way:
   * `create="Nueva noticia"` — and says the application creates it, even through a Command of
   * its own name (`registrar`) and a record view of its own for the new one.
   */
  create?: boolean | string | undefined;
  /**
   * The entity's Commands offered on each row («Confirmar»), sent with their idempotency key;
   * the list is read again when one is done (`useRowCommands`).
   */
  commands?: readonly RowCommand<T, Operations>[] | undefined;
  /** Any other action of a row — or the commands built by hand with `useRowCommands`. */
  rowActions?: ((row: T) => readonly (RowAction | Hole)[]) | undefined;
  /** The actions modules publish on its records (`defineAction`), on each row. On by default; never in
   *  the trash, nor while the list is open to choose. */
  publishedActions?: boolean | undefined;
  /**
   * Ways of looking at the set the SCREEN writes — a gallery, a map, a record with its lines and
   * its buttons — offered beside the built-in ones (web-ui's `List.Present`). Each is handed the
   * same set the others draw: the page, the search's grouping, the selection and what a press
   * does (`ListSet`). Offered after `views`; name one in `views` to open on it.
   */
  faces?: readonly EntityFace<T>[] | undefined;
  /**
   * The queue: records of the page in lanes. `category` is the field that names the lane
   * (a state, a counter); without it, a grouped list uses the server's piles, else one lane.
   * Inside a lane the order is the list's — the first numbered record is the first the
   * server sent. `true` offers the face with those defaults.
   */
  queue?: true | EntityQueue<T> | undefined;
  /**
   * Chosen records side by side. Without `fields`, the columns on screen. Giving it makes
   * the rows choosable. `true` compares those columns.
   */
  compare?: true | EntityCompare<T> | undefined;
  /**
   * Walk the page one record at a time. Without `fields`, the columns on screen.
   * `true` reviews those columns.
   */
  review?: true | EntityReview<T> | undefined;
  /**
   * When each record happens. With `range`, what happens in the period on screen is asked of the
   * server; without it, the calendar draws the PAGE, not the month the server holds. Offered only
   * when asked.
   */
  calendar?: EntityCalendar<T> | undefined;
  /** Each record of the PAGE as a span from `start` to `end`: it draws no other. */
  gantt?: EntityGantt<T> | undefined;
  /**
   * Records in rows across time. `row` is the field that names the row (a customer, a room). With
   * `range`, the period on screen is asked of the server, as the calendar's; without it, the PAGE.
   */
  timeline?: EntityTimeline<T> | undefined;
  /**
   * Records on a map. `lat` and `lng` name the coordinate fields, or `at` reads the place.
   * Leaflet loads only when this face is drawn, and only if it is installed.
   */
  map?: EntityMap<T> | undefined;
  /**
   * Records on a drawing of the place. `image` is the drawing; `x` and `y` are percent
   * fields, or `boxOf` reads the box.
   */
  plan?: EntityPlan<T> | undefined;
};

/** The queue as a screen names it: the field of the lane, and whether places are numbered. */
export type EntityQueue<T extends AnyRecord = AnyRecord> = {
  /** Anything else web-ui's `List.Queue` takes. */
  options?: Omit<ListQueue<T>, "titleOf" | "categoryOf" | "numbered">;
  /** The field that names the lane. Without it, the groups of a grouped list, else one lane. */
  category?: string;
  /** Each one's place in its lane — 1, 2, 3 —, said unless this is `false`. */
  numbered?: boolean;
};

/** The comparison: which fields, and which of them rank (`min` / `max`). */
export type EntityCompare<T extends AnyRecord = AnyRecord> = {
  /** Anything else web-ui's `List.Compare` takes. */
  options?: Omit<ListCompare<T, string>, "fields" | "titleOf">;
  /** The fields compared, in this order. Without them, the columns on screen. */
  fields?: readonly string[];
  /** Per-field overrides, including custom equality, summary and ranking. */
  widgets?: Readonly<Partial<Record<string, Partial<Omit<CompareField<T>, "id">>>>>;
  /** The fields of number that say how far each record is from the first. */
  delta?: readonly string[];
  /** The fields that rank, and which end of each is the best: `{ price: "min" }`. */
  best?: Readonly<Partial<Record<string, CompareBest>>>;
};

/** The review: which fields each record shows. */
export type EntityReview<T extends AnyRecord = AnyRecord> = {
  /** Anything else web-ui's `List.Review` takes. */
  options?: Omit<ListReview<T>, "fields" | "titleOf">;
  /** The fields each record shows, in this order. Without them, the columns on screen. */
  fields?: readonly string[];
};

/** The calendar: the field the record starts on, and optionally the one it ends on. */
export type EntityCalendar<T extends AnyRecord = AnyRecord> = {
  /** The period on screen is asked of the server, under the list's search. Without it, only the
   *  page's records are drawn. */
  range?: boolean;
  /** Anything else web-ui's `List.Calendar` takes: the day it opens on, its scales. */
  options?: Omit<ListCalendar<T>, "titleOf" | "startOf" | "endOf" | "allDayOf">;
  /** The field of the day, or the instant, it starts on. */
  start: string;
  /** The field it ends on. Without it, it lasts what web-ui gives one with no end. */
  end?: string;
};

/** The Gantt: the fields the span starts and ends on. */
export type EntityGantt<T extends AnyRecord = AnyRecord> = {
  /** Model text below the task name, unless options.detailOf supplies the content. */
  detail?: string;
  /** Anything else web-ui's `List.Gantt` takes. */
  options?: Omit<ListGantt<T>, "titleOf" | "startOf" | "endOf">;
  /** The field the span starts on. */
  start: string;
  /** The field it ends on; a record without one lasts its first day. */
  end: string;
};

/** The timeline: when it starts, optionally when it ends, and the field of the row. */
export type EntityTimeline<T extends AnyRecord = AnyRecord> = {
  /** The period on screen is asked of the server, under the list's search. Without it, only the
   *  page's records are drawn. */
  range?: boolean;
  /** Anything else web-ui's `List.Timeline` takes: the day it opens on, its scale. */
  options?: Omit<ListTimeline<T>, "titleOf" | "startOf" | "endOf" | "rowOf">;
  /** The field of the day, or the instant, it starts on. */
  start: string;
  /** The field it ends on. Without it, it lasts its first day. */
  end?: string;
  /** The field that names its row: a customer, a room. The records of none have a row too. */
  row: string;
};

/** The map: coordinate fields, or a function; routes the application already computed. */
export type EntityMap<T extends AnyRecord = AnyRecord> = {
  /** What the part of the map on screen means to the server: moving the map asks it for the
   *  records there. Without it, only the page's records are drawn. */
  bounds?: (bounds: MapBounds) => Expression<T>;
  /** Anything else web-ui's `RecordMap` takes. */
  options?: Omit<RecordMapViewProps<T>, "set" | "at" | "labelOf" | "onMove" | "routes">;
  /** The field of its latitude. */
  lat?: string;
  /** The field of its longitude. */
  lng?: string;
  /** Where a record is, when no two fields say it; `null` for one with no place. */
  at?: (row: T) => CatalogPoint | null;
  /** Lines over the map, already computed by the application. */
  routes?: readonly MapRoute[];
  /** A record dragged to another place. Without it, none can be. */
  onMove?: (row: T, next: CatalogPoint) => void;
};

/** The floor plan: the drawing, and the box of each record. */
export type EntityPlan<T extends AnyRecord = AnyRecord> = {
  /** Anything else web-ui's `List.Plan` takes. */
  options?: Omit<ListPlan<T>, "image" | "label" | "boxOf" | "labelOf" | "onPlace">;
  /** The address of the drawing. */
  image: string;
  /** What the drawing is of, for whoever does not see it. */
  label: string;
  /** The field of its left edge, in percent of the drawing. */
  x?: string;
  /** The field of its top edge, in percent. */
  y?: string;
  /** The field of its width, in percent. */
  width?: string;
  /** The field of its height, in percent. */
  height?: string;
  /** Its box, when no fields say it; `null` for one with no place yet. */
  boxOf?: (row: T) => CatalogBox | null;
  /** A record dragged or stretched on the drawing. Without it, none can be. */
  onPlace?: (row: T, box: CatalogBox) => void;
};

/** A face of a list written by the screen: its name and icon in the switcher, and how it draws
 *  the set. */
export type EntityFace<T> = {
  /** What `views` names it by. */
  id: string;
  /** Its word in the switcher. */
  label: string;
  /** Its drawing in the switcher. */
  icon: ListPresentProps<T>["icon"];
  /** It needs width: a narrow list does not offer it. */
  wide?: boolean;
  /** Handed the set the other faces draw — and `actionsOf`, what a row offers (its Commands,
   *  the `EntityList.RowActions` written, `rowActions`), so a face of the screen's draws the
   *  same actions as the table instead of being handed them by hand. */
  render: (set: EntityListSet<T>) => ReactNode;
};

/** The set a face of the screen's draws: web-ui's `ListSet` and what each row offers. */
export type EntityListSet<T> = ListSet<T> & {
  actionsOf: (row: T) => readonly RowAction[];
};

/** An empty list as web-ui draws it (`ListEmpty`), every sentence optional: the copy's words. */
export type EntityEmpty = Omit<ListEmpty, "sentence" | "whenFiltered"> & {
  sentence?: string;
  whenFiltered?: Omit<NonNullable<ListEmpty["whenFiltered"]>, "sentence"> & {
    sentence?: string;
  };
};

/** web-ui's empty for this list: what the screen said, over the framework's words. */
export function emptyOf(
  asked: string | EntityEmpty | undefined,
  words: { empty: string; emptyFiltered: string },
): ListEmpty {
  const own: EntityEmpty = typeof asked === "string" ? { sentence: asked } : (asked ?? {});
  return {
    ...own,
    sentence: own.sentence ?? words.empty,
    whenFiltered: {
      ...own.whenFiltered,
      sentence: own.whenFiltered?.sentence ?? words.emptyFiltered,
    },
  };
}

/** No commands: one constant, so the hook is not handed a new array on every render. */
export const NO_COMMANDS: readonly never[] = [];

/** A built-in face of a list, by the name `views` offers it. */
export type View =
  | "table"
  | "rows"
  | "board"
  | "tiles"
  | "sheet"
  | "pivot"
  | "queue"
  | "compare"
  | "review"
  | "calendar"
  | "gantt"
  | "timeline"
  | "map"
  | "plan";

/** What a list offers when nobody said: every face that needs no configuration. */
export const EVERY_VIEW: readonly View[] = ["table", "rows", "board", "sheet"];

/** The faces offered only when a screen says what they show, in switcher order. */
const CONFIGURED = [
  "pivot",
  "queue",
  "compare",
  "review",
  "calendar",
  "gantt",
  "timeline",
  "map",
  "plan",
] as const satisfies readonly View[];

/** The faces a screen asked for by saying what they show, in switcher order. */
export function configuredViews(
  asked: Readonly<Partial<Record<(typeof CONFIGURED)[number], unknown>>>,
): View[] {
  return CONFIGURED.filter((view) => asked[view] !== undefined);
}

/**
 * The faces a list offers, in switcher order: the ones the screen names, else those its tree writes,
 * else the named list's. With none said, every one the columns make and the ones `configured`; inside
 * a record, the table.
 */
export function viewsOf({
  asked,
  written,
  named,
  configured,
  embedded,
}: {
  asked: readonly string[] | undefined;
  written: readonly string[] | undefined;
  named: readonly string[] | undefined;
  configured: readonly View[];
  embedded: boolean;
}): readonly string[] {
  const said = asked ?? written ?? named;
  if (said !== undefined) return said;
  return embedded ? ["table"] : [...EVERY_VIEW, ...configured];
}

/** `true` is the face with its defaults; an object is those defaults with what it says. */
export function askedOf<T extends object>(asked: true | T | undefined): T | undefined {
  if (asked === undefined) return undefined;
  return asked === true ? ({} as T) : asked;
}
