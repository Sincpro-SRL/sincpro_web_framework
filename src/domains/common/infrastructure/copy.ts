import {
  type ClientCopy,
  ENGLISH_CLIENT_COPY,
  installClientCopy,
  SPANISH_CLIENT_COPY,
  SPANISH_CLIENT_COPY_TU,
} from "@sincpro/client-framework/records";

/**
 * Every word the framework writes on its own, in one table — the way `@sincpro/web-ui` and the
 * composer do it. English by default; an application installs its language ONCE with
 * `installFrameworkCopy`, and nothing carries a hard-coded string.
 *
 * Context: what the logic says by itself — a value that is yes or no, why a save was refused — is
 * the client's (`ClientCopy`), the same on a phone. Here is what only a screen of the web says; the
 * two are one table for whoever installs it.
 */
export type FrameworkCopy = ClientCopy & {
  list: {
    loadMore: string;
    loading: string;
    /** «12 of 120»: what is on screen against what matches. */
    shown: (shown: number, total: number, exact: boolean) => string;
    empty: string;
    emptyFiltered: string;
    search: string;
    /** The list's records, filtered and ordered as on screen, as a spreadsheet. */
    export: string;
    /** The search bar, which also takes `#` to pick a field. */
    searchBar: string;
    /** The title of the criteria builder's window. */
    builder: string;
    /** A person's saved views of a list (`GlobalContext savedViews`). */
    saveView: string;
    keepView: string;
    manageViews: string;
    viewName: string;
    viewInitial: string;
    replaceView: string;
    removeView: string;
    noViews: string;
    viewsUnread: string;
    /** `more` mode reached its ceiling: what is on screen, and what to do instead. */
    capped: (shown: number) => string;
    /** An open record of a tree holds more than its branch grows to. */
    branchCapped: string;
    /** Conditions the server could not answer: the list is WIDER than asked. */
    dropped: (fields: readonly string[]) => string;
    /** A row put in its place by hand was dropped among another group's: nothing was written. */
    reorderElsewhere: string;
    /** A group whose record the caller may not read: it is counted, and it has no name. */
    noAccess: string;
    /** More groups than shown: narrow the set instead of scrolling them.
     *  @deprecated The groups are paged («Ver N grupos más», web-ui's); nothing says this now. */
    groupsCapped: (shown: number) => string;
    /** «12 groups · 187 records»: what the grouping split. */
    groups: (groups: number, records: number) => string;
    /** The foot adds up the rows in hand, and they are not the whole set. */
    pageTotals: string;
  };
  record: {
    /** A draft this caller kept is back on screen. */
    restored: string;
    /** Someone saved it after it was read: nothing was overwritten. */
    conflict: string;
    reload: string;
    keep: string;
    loading: string;
    /** Under a relation that brought one page of its records: how many it shows, of how many — a
     *  floor when `exact` is false («at least 1000»). */
    partial: (shown: number, total: number, exact?: boolean) => string;
    /** The title of a record that does not exist yet, after the model's name. */
    creating: (name: string) => string;
    /** A new record was stored and the form is already the next one's: which it was. */
    stored: (name: string) => string;
    /** Opens the one just stored. */
    openStored: string;
    /** The strip of the ways of looking at a record (`defineView`), for who does not see it. */
    views: string;
    /** The list's button that opens the form of a new record. */
    create: string;
    /** A record's one2many: the button that opens the form of a new related record. */
    add: string;
    /** Under a record's lines: choose several records, one new line for each. */
    addMany: string;
    /** A range of a spreadsheet pasted on the lines: how many it wrote, and what of it could not
     *  be read — a few of the cells by name, and how many there are. */
    pasted: (lines: number) => string;
    undoPaste: string;
    notRead: (cells: number, some: readonly string[]) => string;
    /** Titles of the range that name no column of the lines: theirs was left out. */
    noColumnFor: (titles: readonly string[]) => string;
    /** The record's own `Delete` (its dry run is shown before it runs). */
    delete: string;
    /** Into the entity's trash (`Archive`): out of every reading, nothing lost. */
    archive: string;
    /** Out of the trash (`Restore`): read again. */
    restore: string;
    /** The record's main card in web-ui's «settings» form style, beside its other sections. */
    general: string;
    /** A record shown beside the screen's: edited, stored and let go in its own block. */
    editAggregate: string;
    /** Every record related to this one, in their own list. */
    seeAll: string;
    openRelated: string;
    noneRelated: string;
    saveAggregate: string;
    discardAggregate: string;
    /** Several records saved together: which ones a save stores, by their names. */
    savesTogether: (names: readonly string[]) => string;
    /** What a save left undone, and the ones stored before it. */
    refusedTogether: (refused: readonly string[], saved: readonly string[]) => string;
  };
  picker: {
    /** The button beside a many2one that opens the chooser over the whole set. */
    browse: string;
    /** The choice of nothing, when a field may be left empty (`EntityPicker none`). */
    none: string;
    /** A chooser of several: what puts the chosen on the field that asked — «Agregar (3)». */
    addChosen: (count: number | null) => string;
  };
  summary: {
    /** The facts of a record's summary: when it was made and last changed. */
    created: string;
    updated: string;
    /** «12 mar 2026 · Ana Rojas»: when, and who when it is known. */
    when: (at: string, by: string | null) => string;
    /** A card's last line: «Updated 12 Mar 2026 by Ana», or «Created …» if never changed. */
    updatedLine: (at: string, by: string | null) => string;
    createdLine: (at: string, by: string | null) => string;
  };
  command: {
    /** The confirmation of an action that cannot be undone, after its dry run. */
    confirm: string;
    cancel: string;
    /** While the dry run is asked. */
    rehearsing: string;
    /** Sends what an action asked for (`ask`). */
    send: string;
  };
  conversation: {
    /** The way of writing that reaches the other side, beside «Registrar una nota». */
    send: string;
  };
  /** A process on screen (`InteractionScreen`). */
  interaction: {
    opening: string;
    /** Another client wrote first; the state on screen is already the new one. */
    someoneFirst: string;
    /** Somebody else in the same process, and what they are doing. */
    here: (user: string, activity: string | undefined) => string;
  };
  batch: {
    /** The bar of a Command running once per record: its accessible name. */
    running: string;
    /** «2 de 3»: how far it is. */
    progress: (settled: number, total: number) => string;
    /** «3 hechos · 1 no», what became of them; `skipped` never ran. */
    outcome: (done: number, failed: number, skipped: number) => string;
    /** Runs it again for the records it failed for. */
    retry: string;
    /** A stopped batch may include records that never ran. */
    resume?: string;
    retryAndResume?: string;
    /** Stops it: what has not started does not. */
    stop: string;
    /** More were chosen than a Command runs on at once. */
    tooMany: (size: number | null, limit: number) => string;
    /** One field changed on every record chosen (`EntityList changeMany`). */
    change: string;
    changeField: string;
    /** «Cambiar en 3»; `null`: how many is not known. */
    changeIn: (size: number | null) => string;
    /** The field is left empty on purpose. */
    leaveEmpty: string;
    finished: string;
  };
  /** A piece of another bounded context that broke while drawing (`Isolated`). */
  piece: { broke: string; sentence: string };
  /** A screen that reads itself again. */
  autoReload: {
    /** Why it waits: something typed is not saved. */
    unsaved: string;
  };
  board: {
    /** The name of a board's period row: what every tile reads over. */
    period: string;
  };
  /**
   * A page that broke while drawing (`RouteError`). Optional, so a table an application wrote
   * before it keeps compiling; without it the English words stand in.
   */
  route?: {
    /** The heading: something went wrong showing the page. */
    broke: string;
    /** What it means, in plain words: not the person's doing; try again, say it if it repeats. */
    sentence: string;
    /** The code the server logged it with (`digest`), as the page shows it. */
    code: (digest: string) => string;
    /** Draws the page again. */
    retry: string;
    /** Leaves for the application's start. */
    home: string;
  };
  /**
   * The workspace's own keys, as «?» lists them (`WorkspaceShortcuts`). Optional, as `route`:
   * English without it.
   */
  workspace?: {
    /** What the group of keys is called. */
    title: string;
    /** ⌘K: search, and open anything. */
    palette: string;
    back: string;
    maximize: string;
    /** The panel that took the whole window goes back to its place. */
    restore: string;
    close: string;
    print: string;
  };
  /** A page of the application's own (`GlobalContext routes`). Optional, as `route`: English
   *  without it. */
  page?: {
    /** Asked before one with something not stored is left. */
    leaving: string;
  };
  /**
   * The way a record goes (`Stages`, `NextStage`, `NextStageTag`): what holds it back from the
   * next stage. Optional, as `route`: English without it.
   */
  stages?: {
    /** Heads what the next stage asks for. */
    next: (stage: string) => string;
    /** How much of it is there. */
    progress: (done: number, total: number) => string;
    /** All of it is there. */
    complete: string;
    /** On a row or a card: the fields it still lacks. */
    missing: (fields: readonly string[]) => string;
    /** On a row or a card: it lacks nothing to go on. */
    ready: (stage: string) => string;
    /** Heads what the stages after the next one will ask for, folded. */
    later: string;
  };
};

type RouteCopy = NonNullable<FrameworkCopy["route"]>;
type StagesCopy = NonNullable<FrameworkCopy["stages"]>;
type WorkspaceCopy = NonNullable<FrameworkCopy["workspace"]>;
type PageCopy = NonNullable<FrameworkCopy["page"]>;

const ENGLISH_PAGE: PageCopy = {
  leaving: "What was written here is not saved. Leave anyway?",
};

const ENGLISH_WORKSPACE: WorkspaceCopy = {
  title: "In the workspace",
  palette: "Search and open",
  back: "Back to where you were",
  maximize: "Give the panel the whole window",
  restore: "Put the panel back in its place",
  close: "Close the panel",
  print: "Print what you are working on",
};

const ENGLISH_STAGES: StagesCopy = {
  next: (stage) => `Before «${stage}»`,
  progress: (done, total) => `${done} of ${total}`,
  complete: "All in place",
  missing: (fields) => `Missing: ${fields.join(", ")}`,
  ready: (stage) => `Ready for «${stage}»`,
  later: "Further on",
};

const ENGLISH_ROUTE: RouteCopy = {
  broke: "Something went wrong showing this page",
  sentence: "It is not something you did. Try again; if it happens again, report it.",
  code: (digest) => `Code: ${digest}`,
  retry: "Try again",
  home: "Back to the start",
};

/** The framework's words in English: what it writes unless the application installs others. */
export const ENGLISH_FRAMEWORK_COPY: FrameworkCopy = {
  ...ENGLISH_CLIENT_COPY,
  list: {
    ...ENGLISH_CLIENT_COPY.list,
    loadMore: "Load more",
    loading: "Loading…",
    shown: (shown, total, exact) => `${shown} of ${total}${exact ? "" : "+"}`,
    empty: "Nothing here yet.",
    emptyFiltered: "Nothing matches.",
    search: "Search",
    export: "Export",
    searchBar: "Search, or # to pick a field…",
    builder: "Criteria builder",
    saveView: "Save this view…",
    keepView: "Save",
    manageViews: "Manage views…",
    viewName: "Name",
    viewInitial: "Open the list on this view",
    replaceView: "Replace",
    removeView: "Remove",
    noViews: "You have no saved views.",
    viewsUnread: "Your views could not be read. Retry",
    capped: (shown) => `Showing the first ${shown}. Narrow the search to see the rest.`,
    branchCapped: "One of the open rows holds more than fit here: search for the rest.",
    dropped: (fields) =>
      `The server ignored a condition on ${fields.join(", ")}: the list shows more than asked.`,
    reorderElsewhere: "A row only moves among the rows of its own group.",
    noAccess: "No access",
    groupsCapped: (shown) => `The first ${shown} groups. Narrow the search to see the rest.`,
    groups: (groups, records) =>
      `${groups} ${groups === 1 ? "group" : "groups"} · ${records} ${records === 1 ? "record" : "records"}`,
    pageTotals: "Totals of this page",
  },
  record: {
    ...ENGLISH_CLIENT_COPY.record,
    restored: "A draft you kept is back. Save it or discard it.",
    conflict:
      "Someone saved this record after you opened it. Nothing was overwritten: read it again.",
    reload: "Read it again",
    keep: "Keep draft",
    loading: "Loading the record",
    partial: (shown, total, exact = true) =>
      `Showing ${shown} of ${exact ? "" : "at least "}${total}.`,
    creating: (name) => (name ? `${name} · new` : "New"),
    stored: (name) => (name ? `Saved · ${name}` : "Saved"),
    openStored: "Open",
    views: "Ways of looking at it",
    create: "New",
    add: "Add",
    addMany: "Add several…",
    pasted: (lines) => (lines === 1 ? "1 line pasted" : `${String(lines)} lines pasted`),
    undoPaste: "Undo",
    notRead: (cells, some) =>
      `${cells === 1 ? "1 cell was" : `${String(cells)} cells were`} not understood: ${some.join(", ")}${cells > some.length ? "…" : ""}`,
    noColumnFor: (titles) => `No column here for: ${titles.join(", ")}`,
    delete: "Delete",
    archive: "Move to the trash",
    restore: "Restore",
    general: "General",
    editAggregate: "Edit",
    seeAll: "See all",
    openRelated: "Open",
    noneRelated: "None yet.",
    saveAggregate: "Save",
    discardAggregate: "Discard",
    savesTogether: (names) => `Saves ${names.join(", ")}.`,
    refusedTogether: (refused, saved) =>
      `${saved.length === 0 ? "" : `Saved: ${saved.join(", ")}. `}Not saved: ${refused.join(", ")}.`,
  },
  picker: {
    browse: "Search all",
    none: "None",
    addChosen: (count) => (count === null ? "Add them" : `Add (${count})`),
  },
  summary: {
    ...ENGLISH_CLIENT_COPY.summary,
    created: "Created",
    updated: "Updated",
    when: (at, by) => (by === null ? at : `${at} · ${by}`),
    updatedLine: (at, by) => (by === null ? `Updated ${at}` : `Updated ${at} by ${by}`),
    createdLine: (at, by) => (by === null ? `Created ${at}` : `Created ${at} by ${by}`),
  },
  command: {
    confirm: "Do it",
    cancel: "Cancel",
    rehearsing: "Checking what it would do…",
    send: "Confirm",
  },
  conversation: {
    send: "Send a message",
  },
  interaction: {
    opening: "Opening the process",
    someoneFirst:
      "Someone else answered first. Nothing was overwritten: this is how it stands now.",
    here: (user, activity) =>
      activity === undefined ? `${user} is here` : `${user} is here · ${activity}`,
  },
  batch: {
    ...ENGLISH_CLIENT_COPY.batch,
    running: "Running on each record",
    progress: (settled, total) => `${settled} of ${total}`,
    outcome: (done, failed, skipped) =>
      [
        `${done} done`,
        ...(failed > 0 ? [`${failed} failed`] : []),
        ...(skipped > 0 ? [`${skipped} not run`] : []),
      ].join(" · "),
    retry: "Retry the ones that failed",
    resume: "Run pending records",
    retryAndResume: "Retry failed and run pending records",
    stop: "Stop",
    tooMany: (size, limit) =>
      `${size === null ? "More than " + limit : size} records are chosen; at most ${limit} at once. Narrow the search.`,
    change: "Change a field…",
    changeField: "Field",
    changeIn: (size) => (size === null ? "Change in all" : `Change in ${size}`),
    leaveEmpty: "Leave it empty",
    finished: "Done",
  },
  piece: {
    broke: "This part could not be shown",
    sentence: "The rest of the screen goes on working.",
  },
  autoReload: { unsaved: "there are unsaved changes" },
  board: { period: "Period" },
  route: ENGLISH_ROUTE,
  stages: ENGLISH_STAGES,
  workspace: ENGLISH_WORKSPACE,
  page: ENGLISH_PAGE,
};

/**
 * The framework's Spanish in vos, as Argentina and Uruguay write; `SPANISH_FRAMEWORK_COPY_TU`
 * is in tú. Installed with `installFrameworkCopy`.
 */
export const SPANISH_FRAMEWORK_COPY: FrameworkCopy = {
  ...SPANISH_CLIENT_COPY,
  list: {
    ...SPANISH_CLIENT_COPY.list,
    loadMore: "Cargar más",
    loading: "Cargando…",
    shown: (shown, total, exact) => `${shown} de ${total}${exact ? "" : "+"}`,
    empty: "Todavía no hay nada.",
    emptyFiltered: "Nada coincide.",
    search: "Buscar",
    export: "Exportar",
    searchBar: "Buscar, o # para elegir el campo…",
    builder: "Constructor de criteria",
    saveView: "Guardar esta vista…",
    keepView: "Guardar",
    manageViews: "Administrar vistas…",
    viewName: "Nombre",
    viewInitial: "Abrir la lista con esta vista",
    replaceView: "Reemplazar",
    removeView: "Quitar",
    noViews: "No tienes vistas guardadas.",
    viewsUnread: "No se pudieron leer tus vistas. Reintentar",
    capped: (shown) =>
      `Se muestran los primeros ${shown}. Refiná la búsqueda para ver el resto.`,
    branchCapped:
      "Una de las filas abiertas tiene más de las que entran acá: buscá el resto.",
    dropped: (fields) =>
      `El servidor ignoró una condición sobre ${fields.join(", ")}: la lista muestra más de lo pedido.`,
    reorderElsewhere: "Una fila solo se mueve entre las de su mismo grupo.",
    noAccess: "Sin acceso",
    groupsCapped: (shown) =>
      `Los primeros ${shown} grupos. Acotá la búsqueda para ver el resto.`,
    groups: (groups, records) =>
      `${groups} ${groups === 1 ? "grupo" : "grupos"} · ${records} ${records === 1 ? "registro" : "registros"}`,
    pageTotals: "Totales de esta página",
  },
  record: {
    ...SPANISH_CLIENT_COPY.record,
    restored: "Volvió un borrador que guardaste. Guardalo o descartalo.",
    conflict:
      "Alguien guardó este registro después de que lo abriste. No se pisó nada: volvé a leerlo.",
    reload: "Volver a leer",
    keep: "Guardar borrador",
    loading: "Cargando el registro",
    partial: (shown, total, exact = true) =>
      `Se muestran ${shown} de ${exact ? "" : "al menos "}${total}.`,
    creating: (name) => (name ? `${name} · nuevo` : "Nuevo"),
    stored: (name) => (name ? `Guardado · ${name}` : "Guardado"),
    openStored: "Abrir",
    views: "Formas de verlo",
    create: "Nuevo",
    add: "Agregar",
    addMany: "Agregar varios…",
    pasted: (lines) =>
      lines === 1 ? "Se pegó 1 línea" : `Se pegaron ${String(lines)} líneas`,
    undoPaste: "Deshacer",
    notRead: (cells, some) =>
      `${cells === 1 ? "1 celda no se entendió" : `${String(cells)} celdas no se entendieron`}: ${some.join(", ")}${cells > some.length ? "…" : ""}`,
    noColumnFor: (titles) => `Acá no hay columna para: ${titles.join(", ")}`,
    delete: "Eliminar",
    archive: "Mover a la papelera",
    restore: "Restaurar",
    general: "Datos generales",
    editAggregate: "Editar",
    seeAll: "Ver todo",
    openRelated: "Abrir",
    noneRelated: "Todavía no hay.",
    saveAggregate: "Guardar",
    discardAggregate: "Descartar",
    savesTogether: (names) => `Se guarda ${names.join(", ")}.`,
    refusedTogether: (refused, saved) =>
      `${saved.length === 0 ? "" : `Se guardó: ${saved.join(", ")}. `}No se guardó: ${refused.join(", ")}.`,
  },
  picker: {
    browse: "Buscar en todos",
    none: "Ninguno",
    addChosen: (count) => (count === null ? "Agregarlos" : `Agregar (${count})`),
  },
  summary: {
    ...SPANISH_CLIENT_COPY.summary,
    created: "Creado",
    updated: "Actualizado",
    when: (at, by) => (by === null ? at : `${at} · ${by}`),
    updatedLine: (at, by) =>
      by === null ? `Actualizado el ${at}` : `Actualizado el ${at} por ${by}`,
    createdLine: (at, by) => (by === null ? `Creado el ${at}` : `Creado el ${at} por ${by}`),
  },
  command: {
    confirm: "Hacerlo",
    cancel: "Cancelar",
    rehearsing: "Revisando qué haría…",
    send: "Confirmar",
  },
  conversation: {
    send: "Enviar mensaje",
  },
  interaction: {
    opening: "Abriendo el proceso",
    someoneFirst: "Alguien contestó antes. No se pisó nada: así está ahora.",
    here: (user, activity) =>
      activity === undefined ? `${user} está acá` : `${user} está acá · ${activity}`,
  },
  batch: {
    ...SPANISH_CLIENT_COPY.batch,
    running: "Ejecutando en cada registro",
    progress: (settled, total) => `${settled} de ${total}`,
    outcome: (done, failed, skipped) =>
      [
        `${done} ${done === 1 ? "hecho" : "hechos"}`,
        ...(failed > 0 ? [`${failed} ${failed === 1 ? "falló" : "fallaron"}`] : []),
        ...(skipped > 0 ? [`${skipped} sin ejecutar`] : []),
      ].join(" · "),
    retry: "Reintentar los que fallaron",
    resume: "Ejecutar pendientes",
    retryAndResume: "Reintentar fallidos y ejecutar pendientes",
    stop: "Detener",
    tooMany: (size, limit) =>
      `${size === null ? "Son más de " + limit : "Son " + size} registros elegidos; a la vez, como mucho ${limit}. Acotá la búsqueda.`,
    change: "Cambiar un dato…",
    changeField: "Dato",
    changeIn: (size) => (size === null ? "Cambiar en todos" : `Cambiar en ${size}`),
    leaveEmpty: "Dejarlo vacío",
    finished: "Listo",
  },
  piece: {
    broke: "No se pudo mostrar esta parte",
    sentence: "El resto de la pantalla sigue funcionando.",
  },
  autoReload: { unsaved: "hay cambios sin guardar" },
  board: { period: "Período" },
  workspace: {
    title: "En el espacio de trabajo",
    palette: "Buscar y abrir",
    back: "Volver a lo anterior",
    maximize: "Darle toda la ventana al panel",
    restore: "Devolver el panel a su lugar",
    close: "Cerrar el panel",
    print: "Imprimir lo que se está mirando",
  },
  page: { leaving: "Lo que escribiste no está guardado. ¿Salir igual?" },
  stages: {
    next: (stage) => `Antes de «${stage}»`,
    progress: (done, total) => `${done} de ${total}`,
    complete: "Está todo",
    missing: (fields) => `Falta: ${fields.join(", ")}`,
    ready: (stage) => `Listo para «${stage}»`,
    later: "Más adelante",
  },
  route: {
    broke: "Algo salió mal al mostrar esta página",
    sentence:
      "No es algo que hayas hecho. Intentá de nuevo; si vuelve a pasar, avisá a soporte.",
    code: (digest) => `Código: ${digest}`,
    retry: "Intentar de nuevo",
    home: "Volver al inicio",
  },
};

let installed: FrameworkCopy = ENGLISH_FRAMEWORK_COPY;

/** A table as an application writes it: the words it says its own way, the rest in English. */
export type FrameworkWords = {
  [Section in keyof FrameworkCopy]?: Partial<FrameworkCopy[Section]>;
};

/** Install the framework's words once, where the application starts. What the table does not say
 *  — a word a newer version writes — is read in English, never as nothing. */
export function installFrameworkCopy(copy: FrameworkWords): void {
  installClientCopy(copy);
  installed = Object.fromEntries(
    Object.entries({ ...ENGLISH_FRAMEWORK_COPY, ...copy }).map(([section, words]) => [
      section,
      { ...ENGLISH_FRAMEWORK_COPY[section as keyof FrameworkCopy], ...words },
    ]),
  ) as FrameworkCopy;
}

/** The words in use. A plain read: they are installed before anything draws. */
export const frameworkCopy = (): FrameworkCopy => installed;

/** The words of a page that broke: the installed table's, or English when it has none. */
export const routeCopy = (): RouteCopy => installed.route ?? ENGLISH_ROUTE;

/** The words of a record's way: the installed table's, or English when it has none. */
export const stagesCopy = (): StagesCopy => installed.stages ?? ENGLISH_STAGES;

/** The words of the workspace's keys: the installed table's, or English when it has none. */
export const workspaceCopy = (): WorkspaceCopy => installed.workspace ?? ENGLISH_WORKSPACE;

/** The words of a page of the application's own: the installed table's, or English. */
export const pageCopy = (): PageCopy => installed.page ?? ENGLISH_PAGE;

/**
 * The framework's Spanish in tú — what most of the region writes (Bolivia, Perú, México…);
 * `SPANISH_FRAMEWORK_COPY` is in vos, as Argentina and Uruguay write. Installed with web-ui's
 * `SPANISH_COPY_TU` (`UserWorkspace voice="tú"`): two voices on one screen read as two authors.
 *
 * Only what is said TO the person changes; every other word is the vos table's, so the two never
 * drift. A new sentence that tells the person to do something goes in both
 * (`tests/voice.test.ts`).
 */
export const SPANISH_FRAMEWORK_COPY_TU: FrameworkCopy = {
  ...SPANISH_FRAMEWORK_COPY,
  failure: SPANISH_CLIENT_COPY_TU.failure,
  upload: SPANISH_CLIENT_COPY_TU.upload,
  list: {
    ...SPANISH_FRAMEWORK_COPY.list,
    capped: (shown) =>
      `Se muestran los primeros ${shown}. Refina la búsqueda para ver el resto.`,
    branchCapped:
      "Una de las filas abiertas tiene más de las que caben aquí: busca el resto.",
    groupsCapped: (shown) =>
      `Los primeros ${shown} grupos. Acota la búsqueda para ver el resto.`,
  },
  record: {
    ...SPANISH_FRAMEWORK_COPY.record,
    restored: "Volvió un borrador que guardaste. Guárdalo o descártalo.",
    conflict:
      "Alguien guardó este registro después de que lo abriste. No se pisó nada: vuelve a leerlo.",
  },
  batch: {
    ...SPANISH_FRAMEWORK_COPY.batch,
    ...SPANISH_CLIENT_COPY_TU.batch,
    tooMany: (size, limit) =>
      `${size === null ? "Son más de " + limit : "Son " + size} registros elegidos; a la vez, como mucho ${limit}. Acota la búsqueda.`,
  },
  route: {
    ...(SPANISH_FRAMEWORK_COPY.route ?? ENGLISH_ROUTE),
    sentence:
      "No es algo que hayas hecho. Intenta de nuevo; si vuelve a pasar, avisa a soporte.",
  },
};

/** A window's title: its action's label without the «…» that announces it. */
export function windowTitle(label: string): string {
  return label.replace(/…$/, "");
}
