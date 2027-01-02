import type { RecordDefinition, Selection } from "@sincpro/client-framework";
import type {
  CatalogBox,
  CatalogPoint,
  CollectionCommands,
  FaceName,
  Measures,
  PivotAxes,
} from "@sincpro/client-framework/collections";
import type { NamedFilter } from "@sincpro/client-framework/entities";
import type { FieldName, FieldValue } from "@sincpro/client-framework/fields";
import type { Collection, ListSelection } from "@sincpro/client-framework/react";
import type { RecordCommands } from "@sincpro/client-framework/records";
import type { AnyRecord, Filter } from "@sincpro/criteria";
import type {
  AskField,
  ScreenActions,
} from "@sincpro/web-framework/domains/actions/entrypoints";
import type { PressedGroup } from "@sincpro/web-framework/domains/collections/services/pivot";
import type { RowCommand } from "@sincpro/web-framework/domains/collections/services/rowCommands";
import type { AutoReload } from "@sincpro/web-framework/domains/collections/services/useAutoReload";
import type { Hole } from "@sincpro/web-framework/domains/common/entrypoints";
import type {
  FieldControl,
  RecordLook,
} from "@sincpro/web-framework/domains/fields/entrypoints";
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

/** The columns changed from the list, by field (`CollectionList editable`). */
export type EditableColumns<T = AnyRecord> =
  | readonly FieldName<T>[]
  | {
      readonly [Name in FieldName<T>]?:
        true | ((control: FieldControl<FieldValue<T, Name>>) => ReactNode);
    };

/** The cells a screen draws its way, by the name of their column, wherever that name comes from. */
export type ListCells<T> = Readonly<Partial<Record<string, (row: T) => ReactNode>>>;

/**
 * What a screen says to a `CollectionList`: values, never regions — a region is a part
 * (`CollectionList.Bar`, `CollectionList.Table`…). `Commands` are those of one of its rows; `Many`,
 * the collection's own, which take the ones chosen.
 */
export type CollectionListProps<
  T extends object,
  Commands = RecordCommands,
  Many = CollectionCommands,
> = {
  /** What it draws, with everything that can be asked of it: `useCollection(…)`, of rows, of a
   *  source or of a collection. Its pages, its search, its order and its groups are this one's. */
  collection: Collection<T, Many>;
  /**
   * Who answers for ONE of its rows: `defineRecord(…)`. With it a cell may be changed where it is
   * read (`editable`), rows put in order by hand, one field changed on many (`changeMany`) and the
   * commands of a row offered (`commands`). Without it, a list is read.
   */
  record?: RecordDefinition<T, Commands> | undefined;
  /** How one of them looks — the columns, the colour of each state, the card of a board —: what the
   *  collection was presented with (`presented`), when it says nothing. */
  look?: RecordLook<T> | undefined;
  /** The fields shown, in order. Without it, its look's, or every scalar field. */
  columns?: readonly FieldName<T>[] | undefined;
  /** The cells that are not plain text: a link, a tag. Written inline is fine:
   *  the functions are read when a cell is drawn. */
  cells?: Readonly<Partial<Record<FieldName<T>, (row: T) => ReactNode>>> | undefined;
  /**
   * The columns a person changes from the list — a due date, a stage —, without opening the
   * record: the cell opens its field in a popover, saved as the record's own form saves it. A
   * name is drawn with the control its type asks for; as an object, `true` is that one and a
   * function is the application's. A row whose hints say the field is read only is not offered,
   * nor any when nobody stores a row (`record.save`).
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
  yesNo?: Readonly<Partial<Record<FieldName<T>, YesNoColumn<T>>>> | undefined;
  /**
   * The ways of looking at the set, in order, the first one shown. A built-in one by its name —
   * `table` (columns), `rows` (a name and its facts, what a narrow panel wants), `board` (cards),
   * `sheet` (a spreadsheet, every cell a value), `tiles` (a grid of pictures: a till's products, a
   * shop's items; asked for, never offered by itself) — or one the SCREEN draws, whole:
   *
   *     faces={["table", "board", { id: "gallery", label: "Gallery", icon: Images, render }]}
   *
   * The same set, the same search and the same page in each: one of the screen's is handed what the
   * others draw (`CollectionSet`). Without it, the ones its look says (`RecordLook.faces`), or the
   * first four on a screen and the table inside a record. In a tree, `<CollectionList.Faces />`
   * draws them where it is written.
   */
  faces?: readonly (FaceName | CollectionFace<T>)[] | undefined;
  /**
   * The set crossed — `{ rows: ["region", "product"], columns: [["sold_on", "month"]] }` —, counted and
   * worked out by whoever has the rows (`usePivot`), offered as the `pivot` face. Only while it is on
   * screen does it ask; never folded from the page. With no `columns`, each row has its figures. Its
   * `measures` are fields, or figures of one's own — measured, or made of others (`calculated`,
   * `shareOf`) —; `order` and `limit` bring the ten that sold most.
   */
  pivot?: PivotAxes<T> | undefined;
  /** What it is called. Without it, its structure's own name. */
  title?: string | undefined;
  /** What this list is, under its name. */
  description?: string | undefined;
  /** Where it hangs from: the steps before its name, each a way back. */
  crumbs?: readonly ListCrumb[] | undefined;
  /**
   * What the list starts — «Importar», «Exportar ▸» —, beside «Nuevo» (`onCreate`). As data (`DockAction`s)
   * the application's view style draws them with «Nuevo»: the bar's buttons in `traditional`,
   * one pill floating at the bottom in `modern` (web-ui's `ViewStyleProvider`). A node drawn
   * by hand stays in the bar. An action with its own window (`DockedAction`, from
   * `useServiceAction` or the application's hook) goes here too: the list draws its window, as
   * `RecordScreen` does. Or written as `<Action>`s in `CollectionList.Actions`.
   */
  actions?: ScreenActions | undefined;
  /** «Nuevo»: what starts a new one. Without it, none is offered. */
  onCreate?: (() => void) | undefined;
  /** What that button says, the business's way: «Nueva noticia». */
  createLabel?: string | undefined;
  /** A row was pressed. Without it, a press does nothing. */
  onOpen?: ((row: T) => void) | undefined;
  /** A look at a row's record without leaving the list (👁). Without it, `onOpenIn` when one may be
   *  opened as a look (`openTargets`). */
  onPeek?: ((row: T) => void) | undefined;
  /** Where a row's record may open besides a press: a look (👁), a modal, beside, a window —
   *  offered in «Abrir en…» by the row's name. */
  openTargets?: readonly OpenTarget[] | undefined;
  /** Open a row's record there: who shows the list places it. */
  onOpenIn?: ((row: T, to: OpenTarget) => void) | undefined;
  /**
   * A figure of its pivot was pressed: the group it counted, with the question that opens its records
   * and how it reads. Without it the figures are not buttons.
   *
   *     onOpenGroup={({ criteria, name }) => show({ title: name, criteria })}
   *     // and there, the same collection asked that: useCollection(sales, { criteria })
   */
  onOpenGroup?: ((group: PressedGroup<T>) => void) | undefined;
  /** How the cell that names a row is drawn — a link to its record —, handed the name it reads. */
  nameCell?: ((row: T, name: string) => ReactNode) | undefined;
  /**
   * The list is open to choose ONE: a press on a row answers it, and nothing else is done with
   * them. What a picker's «Buscar más…» draws.
   */
  onChoose?: ((row: T) => void) | undefined;
  /** The list is open to choose SEVERAL: a press ticks the row, and «Agregar (N)» answers what was
   *  chosen — the keys, or every record the list matches. */
  onChooseMany?: ((chosen: Selection<T>) => void) | undefined;
  /** Told what is chosen each time it changes, by key: whoever follows the list without knowing
   *  it — a panel beside it. Of «all that match», the ones on screen. */
  onSelect?: ((keys: readonly string[]) => void) | undefined;
  /**
   * What an empty list says. A text is its sentence; an object is web-ui's empty (2.14) — a
   * `title`, an `icon` or the application's `illustration`, an `action` — for a list that IS the
   * screen («Todavía no hay facturas» with a button to create one). What it leaves out is the
   * framework's words, and `whenFiltered` is what it says when a search emptied it.
   */
  empty?: string | CollectionEmpty | undefined;
  /**
   * `"bar"` (the default) is the full search bar with the criteria builder; `"box"` is one
   * text box over the structure's search template — a chooser, a narrow panel; `false` is none.
   * Both ask on Enter, never per keystroke: a table is searched on purpose.
   */
  search?: "bar" | "box" | false | undefined;
  /** The text it opens searched on: what was typed where it was asked for. */
  searchText?: string | undefined;
  /**
   * The bar remembers, in this browser and under this name, the last searches put on this list, and
   * offers them when it takes the focus empty («Recientes»). Off without one: what was searched may
   * name a customer, and whether a browser may keep it is the application's call.
   */
  recent?: string | undefined;
  /** Offers the person's saved views under this name, where the application stores them
   *  (`GlobalContext savedViews`). Without one, none. */
  savedViews?: string | undefined;
  /**
   * The person arranges the table's columns: their order and which ones stay at the left, in
   * the columns panel; their widths, by the edge of a header. By default, where their views are
   * stored — the arrangement is stored with the view, as the columns they chose. `true` lets them
   * anywhere, remembered while the list is on screen; `false` never.
   */
  arrangeable?: boolean | undefined;
  /** What each group works out when the list is grouped — «Total 1.204.933,00» in its header —, by
   *  whoever has the rows and over every one of it: fields, or figures of one's own by their name
   *  (`{ "Average ticket": measure.avg("amount") }`). Without it, the ones the structure says are
   *  computed (read-only exact numbers, `sumsOf`); `false` is none. */
  measures?: Measures<T> | false | undefined;
  /** The cuts this list offers by name: «sólo pagadas», «vencidas». */
  filters?: readonly NamedFilter<NoInfer<T>>[] | undefined;
  /** The fields the search bar offers to look a typed text up in. Without it, the ones of the
   *  structure's search template, else its display (`facetsOf`). */
  facets?: readonly FieldName<T>[] | undefined;
  /** The fields «Group by» offers, in this order — among those the structure lets split the set.
   *  Without it, every one it does. */
  groupable?: readonly FieldName<T>[] | undefined;
  /** Rows can be ticked — and, past the page, «Elegir los 187 que coinciden». */
  selectable?: boolean | undefined;
  /** The selection, held by the screen (`useSelection(collection)`): read and set from outside the
   *  list. Without it the list holds its own. */
  selection?: ListSelection<T> | undefined;
  /** What to do with what is chosen, while something is — handed the selection to act on it, and the
   *  list it is of: one by one (`useBatchCommand`), or all at once by a command of the collection
   *  (`collection.commands.remind`). As data, the view style draws it: in the bar in place of the
   *  search in `traditional`, a pill floating at the bottom in `modern` («3 elegidas ✕ ·
   *  Confirmar»). Giving it makes the rows choosable: `selectable` is not needed with it. */
  selectionActions?:
    | ScreenActions
    | ((selection: ListSelection<T>, collection: Collection<T, Many>) => ScreenActions)
    | undefined;
  /**
   * The fields a person changes on every record chosen — «Cambiar un dato…» beside the
   * selection's actions —, each as an action asks for it (`AskField`): by name, or with a hint
   * or the application's control. Each record is saved as its own form saves it, one outcome per
   * record. Needs who stores one (`record.save`); makes the rows choosable.
   *
   *     changeMany={["due_date", { name: "salesperson_id", hint: "Se le avisa por correo" }]}
   */
  changeMany?: readonly AskField<FieldName<T>>[] | undefined;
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
  /** Its rows are the archived ones — a trash —: each offers «Restaurar» when somebody restores one
   *  (`record.restore`). */
  trash?: boolean | undefined;
  /**
   * The commands offered on each row («Confirmar»), each the value itself, run once per gesture; the
   * list is read again when one is done (`useRowCommands`). They are of its `record`.
   *
   *     record={due} commands={[{ command: due.commands.settle, label: "Settle", icon: Check }]}
   */
  commands?: readonly RowCommand<T, Commands>[] | undefined;
  /** Any other action of a row — or the commands built by hand with `useRowCommands`. */
  rowActions?: ((row: T) => readonly (RowAction | Hole)[]) | undefined;
  /**
   * The queue: records of the page in lanes. `category` is the field that names the lane
   * (a state, a counter); without it, a grouped list uses its groups, else one lane.
   * Inside a lane the order is the list's — the first numbered record is the first of
   * the page. `true` offers the face with those defaults.
   */
  queue?: true | CollectionQueue<T> | undefined;
  /**
   * Chosen records side by side. Without `fields`, the columns on screen. Giving it makes
   * the rows choosable. `true` compares those columns.
   */
  compare?: true | CollectionCompare<T> | undefined;
  /**
   * Walk the page one record at a time. Without `fields`, the columns on screen.
   * `true` reviews those columns.
   */
  review?: true | CollectionReview<T> | undefined;
  /**
   * When each record happens. With `range`, what happens in the period on screen is asked of
   * whoever has them; without it, the calendar draws the PAGE, not the whole month. Offered only
   * when asked.
   */
  calendar?: CollectionCalendar<T> | undefined;
  /** Each record of the PAGE as a span from `start` to `end`: it draws no other. */
  gantt?: CollectionGantt<T> | undefined;
  /**
   * Records in rows across time. `row` is the field that names the row (a customer, a room). With
   * `range`, the period on screen is asked of whoever has them, as the calendar's; without it, the PAGE.
   */
  timeline?: CollectionTimeline<T> | undefined;
  /**
   * Records on a map. `lat` and `lng` name the coordinate fields, or `at` reads the place.
   * Leaflet loads only when this face is drawn, and only if it is installed.
   */
  map?: CollectionMap<T> | undefined;
  /**
   * Records on a drawing of the place. `image` is the drawing; `x` and `y` are percent
   * fields, or `boxOf` reads the box.
   */
  plan?: CollectionPlan<T> | undefined;
};

/** The queue as a screen names it: the field of the lane, and whether places are numbered. */
export type CollectionQueue<T extends object = AnyRecord> = {
  /** Anything else web-ui's `List.Queue` takes. */
  options?: Omit<ListQueue<T>, "titleOf" | "categoryOf" | "numbered">;
  /** The field that names the lane. Without it, the groups of a grouped list, else one lane. */
  category?: FieldName<T>;
  /** Each one's place in its lane — 1, 2, 3 —, said unless this is `false`. */
  numbered?: boolean;
};

/** The comparison: which fields, and which of them rank (`min` / `max`). */
export type CollectionCompare<T extends object = AnyRecord> = {
  /** Anything else web-ui's `List.Compare` takes. */
  options?: Omit<ListCompare<T, string>, "fields" | "titleOf">;
  /** The fields compared, in this order. Without them, the columns on screen. */
  fields?: readonly FieldName<T>[];
  /** Per-field overrides, including custom equality, summary and ranking. */
  widgets?: Readonly<Partial<Record<FieldName<T>, Partial<Omit<CompareField<T>, "id">>>>>;
  /** The fields of number that say how far each record is from the first. */
  delta?: readonly FieldName<T>[];
  /** The fields that rank, and which end of each is the best: `{ price: "min" }`. */
  best?: Readonly<Partial<Record<FieldName<T>, CompareBest>>>;
};

/** The review: which fields each record shows. */
export type CollectionReview<T extends object = AnyRecord> = {
  /** Anything else web-ui's `List.Review` takes. */
  options?: Omit<ListReview<T>, "fields" | "titleOf">;
  /** The fields each record shows, in this order. Without them, the columns on screen. */
  fields?: readonly FieldName<T>[];
};

/** The calendar: the field the record starts on, and optionally the one it ends on. */
export type CollectionCalendar<T extends object = AnyRecord> = {
  /** The period on screen is asked of whoever has them, under the list's search. Without it, only the
   *  page's records are drawn. */
  range?: boolean;
  /** Anything else web-ui's `List.Calendar` takes: the day it opens on, its scales. */
  options?: Omit<ListCalendar<T>, "titleOf" | "startOf" | "endOf" | "allDayOf">;
  /** The field of the day, or the instant, it starts on. */
  start: FieldName<T>;
  /** The field it ends on. Without it, it lasts what web-ui gives one with no end. */
  end?: FieldName<T>;
};

/** The Gantt: the fields the span starts and ends on. */
export type CollectionGantt<T extends object = AnyRecord> = {
  /** The field read under the task's name, unless `options.detailOf` says what goes there. */
  detail?: FieldName<T>;
  /** Anything else web-ui's `List.Gantt` takes. */
  options?: Omit<ListGantt<T>, "titleOf" | "startOf" | "endOf">;
  /** The field the span starts on. */
  start: FieldName<T>;
  /** The field it ends on; a record without one lasts its first day. */
  end: FieldName<T>;
};

/** The timeline: when it starts, optionally when it ends, and the field of the row. */
export type CollectionTimeline<T extends object = AnyRecord> = {
  /** The period on screen is asked of whoever has them, under the list's search. Without it, only the
   *  page's records are drawn. */
  range?: boolean;
  /** Anything else web-ui's `List.Timeline` takes: the day it opens on, its scale. */
  options?: Omit<ListTimeline<T>, "titleOf" | "startOf" | "endOf" | "rowOf">;
  /** The field of the day, or the instant, it starts on. */
  start: FieldName<T>;
  /** The field it ends on. Without it, it lasts its first day. */
  end?: FieldName<T>;
  /** The field that names its row: a customer, a room. The records of none have a row too. */
  row: FieldName<T>;
};

/** The map: coordinate fields, or a function; routes the application already computed. */
export type CollectionMap<T extends object = AnyRecord> = {
  /** Which records the part of the map on screen is of, as any condition: moving the map asks for
   *  the ones there. Without it, only the page's records are drawn. */
  bounds?: (bounds: MapBounds) => Filter<T>;
  /** Anything else web-ui's `RecordMap` takes. */
  options?: Omit<RecordMapViewProps<T>, "set" | "at" | "labelOf" | "onMove" | "routes">;
  /** The field of its latitude. */
  lat?: FieldName<T>;
  /** The field of its longitude. */
  lng?: FieldName<T>;
  /** Where a record is, when no two fields say it; `null` for one with no place. */
  at?: (row: T) => CatalogPoint | null;
  /** Lines over the map, already computed by the application. */
  routes?: readonly MapRoute[];
  /** A record dragged to another place. Without it, none can be. */
  onMove?: (row: T, next: CatalogPoint) => void;
};

/** The floor plan: the drawing, and the box of each record. */
export type CollectionPlan<T extends object = AnyRecord> = {
  /** Anything else web-ui's `List.Plan` takes. */
  options?: Omit<ListPlan<T>, "image" | "label" | "boxOf" | "labelOf" | "onPlace">;
  /** The address of the drawing. */
  image: string;
  /** What the drawing is of, for whoever does not see it. */
  label: string;
  /** The field of its left edge, in percent of the drawing. */
  x?: FieldName<T>;
  /** The field of its top edge, in percent. */
  y?: FieldName<T>;
  /** The field of its width, in percent. */
  width?: FieldName<T>;
  /** The field of its height, in percent. */
  height?: FieldName<T>;
  /** Its box, when no fields say it; `null` for one with no place yet. */
  boxOf?: (row: T) => CatalogBox | null;
  /** A record dragged or stretched on the drawing. Without it, none can be. */
  onPlace?: (row: T, box: CatalogBox) => void;
};

/** A face of a list written by the screen: its name and icon in the switcher, and how it draws
 *  the set. */
export type CollectionFace<T> = {
  /** What it is told apart by: in the switcher, and in a view a person saved of the list. */
  id: string;
  /** Its word in the switcher. */
  label: string;
  /** Its drawing in the switcher. */
  icon: ListPresentProps<T>["icon"];
  /** It needs width: a narrow list does not offer it. */
  wide?: boolean;
  /** Handed the set the other faces draw — and `actionsOf`, what a row offers (its Commands,
   *  the `CollectionList.RowActions` written, `rowActions`), so a face of the screen's draws the
   *  same actions as the table instead of being handed them by hand. */
  render: (set: CollectionSet<T>) => ReactNode;
};

/** The set a face of the screen's draws: web-ui's `ListSet` and what each row offers. */
export type CollectionSet<T> = ListSet<T> & {
  actionsOf: (row: T) => readonly RowAction[];
};

/** An empty list as web-ui draws it (`ListEmpty`), every sentence optional: the copy's words. */
export type CollectionEmpty = Omit<ListEmpty, "sentence" | "whenFiltered"> & {
  sentence?: string;
  whenFiltered?: Omit<NonNullable<ListEmpty["whenFiltered"]>, "sentence"> & {
    sentence?: string;
  };
};

/** web-ui's empty for this list: what the screen said, over the framework's words. */
export function emptyOf(
  asked: string | CollectionEmpty | undefined,
  words: { empty: string; emptyFiltered: string },
): ListEmpty {
  const own: CollectionEmpty =
    typeof asked === "string" ? { sentence: asked } : (asked ?? {});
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

/** What a list offers when nobody said: every face that needs no configuration. */
const DEFAULT_FACES = [
  "table",
  "rows",
  "sheet",
  "board",
] as const satisfies readonly FaceName[];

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
] as const satisfies readonly FaceName[];

/** The faces a screen asked for by saying what they show, in switcher order. */
export function configuredFaces(
  asked: Readonly<Partial<Record<(typeof CONFIGURED)[number], unknown>>>,
): readonly FaceName[] {
  return CONFIGURED.filter((face) => asked[face] !== undefined);
}

/** What `<CollectionList.Faces />` is among the faces a tree writes. */
export const EVERY_FACE = "every-face";

/** What a face is told apart by: the name of a built-in one, the id of the screen's. */
export const faceIdOf = (face: FaceName | Pick<CollectionFace<never>, "id">): string =>
  typeof face === "string" ? face : face.id;

/** The faces of a list: which ones it offers, and which of them is shown first. */
export type OfferedFaces<T> = {
  /** What each one offered is told apart by, in switcher order. */
  ids: readonly string[];
  /** The one shown as it opens. */
  first: string;
  /** The ones `<CollectionList.Faces />` draws. */
  together: readonly (FaceName | CollectionFace<T>)[];
};

/**
 * The faces a list offers.
 *
 * 1. The ones the screen asks for, else the ones its data look by (`RecordLook.faces`), else every
 *    one the columns make and the ones `configured`; inside a record, the table.
 * 2. Written as a tree, the ones it writes, in its order — and those of 1 where it says `Faces`.
 * Final: the first one shown is the first the screen asks for, of those drawn; else the first drawn.
 */
export function offeredFaces<T>({
  asked,
  written,
  looked,
  configured,
  embedded,
}: {
  asked: readonly (FaceName | CollectionFace<T>)[] | undefined;
  written: readonly string[] | undefined;
  looked: readonly FaceName[] | undefined;
  configured: readonly FaceName[];
  embedded: boolean;
}): OfferedFaces<T> {
  const said =
    asked ?? looked ?? (embedded ? (["table"] as const) : [...DEFAULT_FACES, ...configured]);
  // One the tree writes by its name is drawn there, and not twice.
  const together = said.filter((face) => written?.includes(faceIdOf(face)) !== true);
  const ids = (written ?? [EVERY_FACE]).flatMap((id) =>
    id === EVERY_FACE ? together.map(faceIdOf) : [id],
  );
  const first = asked?.map(faceIdOf).find((id) => ids.includes(id)) ?? ids[0] ?? "rows";
  return { ids, first, together };
}

/** `true` is the face with its defaults; an object is those defaults with what it says. */
export function askedOf<T extends object>(asked: true | T | undefined): T | undefined {
  if (asked === undefined) return undefined;
  return asked === true ? ({} as T) : asked;
}
