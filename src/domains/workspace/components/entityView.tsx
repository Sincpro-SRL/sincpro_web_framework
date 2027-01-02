"use client";

import type {
  Entity,
  ListDefinition,
  OperationTransport,
  ResourceRef,
  Selection,
} from "@sincpro/client-framework";
import { processContext } from "@sincpro/client-framework/context";
import {
  archivedOfRef,
  CHOOSE_MANY,
  isListed,
  NEW_PARAM,
  type OpenedEntity,
  scopeNameOf,
  scopeOfRef,
} from "@sincpro/client-framework/entities";
import { knownModelOf } from "@sincpro/client-framework/fields";
import { useGlobalContext } from "@sincpro/client-framework/react";
import { ListScopeProvider } from "@sincpro/client-framework/screens";
import { screensOperations } from "@sincpro/client-framework/server";
import { isEntityId } from "@sincpro/client-framework/values";
import {
  type AnyRecord,
  type Archived,
  type Expression,
  type Meta,
  nameOf,
} from "@sincpro/criteria";
import {
  type Registry,
  usePhone,
  useWorkspaceContext,
  type ViewProps,
  type ViewSpec,
  type WorkspaceApi,
} from "@sincpro/web-composer";
import { sameRef } from "@sincpro/web-composer/domain";
import {
  EntityList,
  RECORD_SIZE,
  targetsFor,
} from "@sincpro/web-framework/domains/entities/entrypoints";
import {
  findChoices,
  type RecordOpening,
  RecordOpeningProvider,
  recordsBrowser,
  RecordsBrowserProvider,
  refusalNotice,
  type RelationTarget,
  useSearchRecords,
} from "@sincpro/web-framework/domains/relations/entrypoints";
import { EntityRecord } from "@sincpro/web-framework/domains/screens/entrypoints";
import { openIn, RecordInView } from "@sincpro/web-framework/domains/views/entrypoints";
import {
  searchedByWorkspace,
  type WorkspaceAnswers,
} from "@sincpro/web-framework/domains/workspace/services/viewSearch";
import { ShortcutScope, useToastIfAny } from "@sincpro/web-ui";
import {
  type ComponentType,
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
} from "react";

/**
 * How an entity is seen in the workspace: its name, its screens, how it is searched, and what
 * it is read through.
 */
export type EntityViewOptions = {
  /** Who answers ⌘K's search. Without it, who answers the workspace it is mounted in: the bounded
   *  contexts of its modules say it once. */
  operations?: OperationTransport;
  /** How it reads in the palette, a panel's frame and the breadcrumb. */
  name: string;
  /** What ONE of its records is called — «Colegiado» —, beside each record ⌘K finds, so two
   *  «María» of different kinds say which is which. Without it, the model's own name. */
  noun?: string;
  /** Its list. Without it, `EntityList` over the entity: search bar, pages, «Nuevo». */
  list?: ComponentType<ViewProps>;
  /** Its record. Without it, `EntityRecord`: the form the model describes. */
  record?: ComponentType<ViewProps>;
  icon?: ViewSpec["icon"];
  /** Listed under «Go to» in ⌘K. On by default. */
  goto?: boolean;
  /** Known before any search: no request asks for it. */
  meta?: Meta;
  /** A record's name, the screen's way — for a model with no display field (a singleton reads
   *  as its key). Used by the default record; a record of its own passes it to
   *  `useRecordInWorkspace` / `useRecordScreen`. */
  title?: (record: AnyRecord) => string | null;
  actions?: ViewSpec["actions"];
  /** ⌘K's question: the fields of the search's input, beside the criteria, that say which
   *  records it searches. */
  search?: { input?: Readonly<Record<string, unknown>> };
  /** The screens, loaded when the view first opens — a dynamic `import()`. What it does not
   *  bring is `list` / `record`, or the defaults. */
  load?: () => Promise<{
    list?: ComponentType<ViewProps>;
    record?: ComponentType<ViewProps>;
  }>;
};

const Views = createContext<Registry | null>(null);

/**
 * The views the mounted workspace holds — given by `UserWorkspace`; an application that mounts the
 * composer itself gives its own registry here.
 *
 * Context: «Buscar más…» over a named list chooses in the list's own view (`listView`) when the
 * workspace has one, and in the entity's list when it does not — a reference to a kind nobody
 * registered opens nothing. Only the registry knows which; the views read it, nothing writes it.
 */
export function WorkspaceViewsProvider({
  value,
  children,
}: {
  value: Registry;
  children: ReactNode;
}) {
  return <Views.Provider value={value}>{children}</Views.Provider>;
}

/**
 * Where «Buscar más…» chooses: in the view of what is chosen from — a named list's own (`listView`),
 * when the workspace registered it —, else in the list of what it is a cut of: both on what was typed
 * and under the cut.
 */
function chooserRefIn(
  views: Registry | null,
  of: RelationTarget,
  query: string,
  scope: Expression | undefined,
  archived: Archived | undefined,
): ResourceRef {
  const own = of.chooserRef(query, scope, archived);
  return of.whole === undefined || views?.resolve(own) != null
    ? own
    : of.whole.chooserRef(query, scope, archived);
}

/**
 * The fields of a view open their records in the workspace: a modal over this surface by
 * default, beside it from inside a modal, «Buscar más…» as the list that answers — the named
 * list's own view when the picker chooses from one the workspace holds, else the entity's —, and
 * a one2many's «Agregar» and a picker's «Crear y editar…» as the new record's form that answers
 * once it exists.
 */
function InWorkspace({ api, children }: { api: WorkspaceApi; children: ReactNode }) {
  usePhone(api); // the places follow the mode: on a phone, no side panel and no window
  const targets = targetsFor(api);
  const views = useContext(Views);
  const { focused } = useWorkspaceContext(api);
  const opening = useMemo<RecordOpening>(() => {
    // Never a modal over a modal: from inside one, what answers docks beside it.
    const answering =
      targets[0] === "modal"
        ? { to: "modal" as const, size: RECORD_SIZE }
        : { to: "side" as const };
    return {
      open: (ref, to) => openIn(api, ref, to),
      holds: (ref) => views === null || views.resolve(ref) != null,
      targets,
      narrow: api.surface !== "page",
      choose: (of, answer, query, scope, archived) =>
        api.pick(
          chooserRefIn(views, of, query, scope, archived),
          (ref) => ref.id === undefined || answer(ref.id),
          answering,
        ),
      chooseMany: (of, answer, query, scope, archived) =>
        api.pick<Selection>(chooserRefIn(views, of, query, scope, archived), answer, {
          ...answering,
          question: CHOOSE_MANY,
        }),
      create: (of, values, created) =>
        api.pick(
          of.newRef(values),
          (ref) => ref.id === undefined || created(ref.id),
          answering,
        ),
    };
  }, [api, targets, views]);
  // «Buscar más…» in the view's search bars: the same choosers, named by the framework's book.
  const { operations, metas, names, entities } = useGlobalContext();
  const named = useSearchRecords();
  const toast = useToastIfAny();
  const browser = useMemo(
    () =>
      recordsBrowser({ operations, metas, names, entities }, opening, named, (failure) =>
        toast?.show(refusalNotice(failure)),
      ),
    [operations, metas, names, entities, opening, named, toast],
  );
  return (
    <RecordOpeningProvider value={opening}>
      <RecordsBrowserProvider value={browser}>
        {/* With two views side by side, a key is the one's it was pressed in; with the cursor
            nowhere, the one's the workspace has the focus on. */}
        <ShortcutScope current={focused !== null && sameRef(focused, api.self)}>
          {children}
        </ShortcutScope>
      </RecordsBrowserProvider>
    </RecordOpeningProvider>
  );
}

/** The entity's list when the application writes none: opened under a named cut, it says
 *  whose it is («Facturas · Globex Bolivia»). One whose records nobody can search has none. */
function listOf<T extends object>(entity: Entity<T>, name: string): ComponentType<ViewProps> {
  if (!isListed(entity))
    return function NoList(): never {
      throw new TypeError(
        `Nobody searches "${entity.key}", so it has no list: give its view one (\`list\`), or open one of its records`,
      );
    };
  return function DefaultList({ api, resource }: ViewProps) {
    const of = scopeNameOf(resource);
    return (
      <EntityList
        entity={entity}
        api={api}
        title={of === undefined ? undefined : `${name} · ${of}`}
      />
    );
  };
}

/**
 * A list view under the cut its reference carries: a chooser opened by a picker offers only what
 * the picker may choose, and a list opened under a cut (`entity.listRef`) shows only what it
 * cuts. The cut travels in the reference, and the list — the application's own too — reads under
 * it (`ListScopeProvider`).
 */
function UnderItsCut({
  entity,
  resource,
  children,
}: {
  entity: Entity;
  resource: ResourceRef;
  children: ReactNode;
}) {
  const cut = scopeOfRef(resource);
  const archived = archivedOfRef(resource);
  if (cut === undefined && archived === undefined) return children;
  return (
    <ListScopeProvider
      value={{
        key: entity.key,
        selection: cut,
        archived,
      }}
    >
      {children}
    </ListScopeProvider>
  );
}

/** The entity's record when the application writes none. */
function recordOf<T extends object>(
  entity: Entity<T>,
  title: ((record: AnyRecord) => string | null) | undefined,
): ComponentType<ViewProps> {
  if (entity.record === undefined)
    return function NoRecord(): never {
      throw new TypeError(
        `Nobody reads one of "${entity.key}", so it has no screen: give its view one (\`record\`)`,
      );
    };
  return function DefaultRecord(props: ViewProps) {
    return (
      <EntityRecord {...props} entity={entity as OpenedEntity<AnyRecord>} title={title} />
    );
  };
}

/** Inside the `GlobalContext`: hands `answers` its models and who answers it, for the searches of
 *  the views of this workspace. */
export function WorkspaceSearch({ answers }: { answers: WorkspaceAnswers }) {
  const { metas, operations } = useGlobalContext();
  useEffect(() => {
    Object.assign(answers, { metas, operations });
  }, [answers, metas, operations]);
  return null;
}

/** The language the screens speak now — the provider puts it in the process's context. */
function localeNow(): string | undefined {
  const lang = processContext.get("lang");
  return typeof lang === "string" && lang !== "" ? lang : undefined;
}

/**
 * What a reference reads as before its view names it — a crumb whose view is not mounted, a
 * record still loading: the list is the view's name (with its cut's, `entity.listRef`); a record
 * its key when the key is something a person reads (`F-2026-0004`), the view's name when it is
 * a machine's (a UUID v7, `isEntityId`).
 */
function titleOf(ref: ResourceRef, name: string): string {
  if (ref.id === undefined) {
    const of = scopeNameOf(ref);
    return of === undefined ? name : `${name} · ${of}`;
  }
  return isEntityId(ref.id) ? name : ref.id;
}

/**
 * An entity as the composer's view: one `ViewSpec` for its list (a reference without an id)
 * and its record (with one), searchable from ⌘K.
 *
 * Context: the composer opens references and never imports a domain — a domain DECLARES itself
 * with a `ViewSpec`. The entity already knows its key (`domain:kind`), its routes and how a
 * text finds one of its records (the framework's `LiteralSearch`: `meta.search` filled by
 * `matching`), so its spec is written here once instead of by hand per kind (forge wrote
 * eight). The screens stay the application's: `list` and `record` are its components.
 *
 * An entity whose records nobody can search is a view of its records alone: it is offered neither
 * in «Go to» nor in ⌘K's search.
 *
 * A reference with no id is the list — opened to choose one when it carries `pick` — and one
 * with `new` is the record's own view with no id: the form of a record that does not exist yet
 * (`entity.newRef(values)`), which `useRecord(entity, resource)` fills with the model's defaults
 * and what the reference carries.
 *
 * ⌘K asks the server with `matching` — 8 records — the same question a many2one asks. Each hit
 * says what it is (`noun`, composer's) and, beside it, what tells it apart: the entity's own
 * `option` look, else its summary's description or type — never its key, which tells a person
 * nothing a UUID long («María Fernanda Apaza Quispe 01a1ebd4…»). Its model is `meta`, else the
 * workspace's, else the one the entity carries (a generated entity always does). A search that answers a SCOPE by a field of its input (forge's projects
 * without `tenant_id` are the projects with NO tenant) is searched in the one ⌘K should see:
 * `search: { input }`.
 *
 * The screens can come in a chunk of their own (`load`): the composer asks for a view's
 * component when it first opens, so the application's bundle does not carry every screen of
 * every entity — `entityView` keeps that, where handing it the components had lost it.
 *
 *     entityView(invoices, { name: "Facturas",
 *       load: () => import("./invoice_views").then((m) => ({ list: m.Invoices, record: m.Invoice })) })
 */
export function entityView<T extends object>(
  entity: Entity<T>,
  options: EntityViewOptions,
): ViewSpec {
  let meta: Meta | null = options.meta ?? null;
  const own = options.operations === undefined ? null : screensOperations(options.operations);
  const params = options.search?.input ?? {};
  const { collection } = entity;
  const isSearched = collection !== undefined;
  const isListed = isSearched || options.list !== undefined || options.load !== undefined;

  async function screens(): Promise<ComponentType<ViewProps>> {
    const loaded = options.load === undefined ? {} : await options.load();
    const List = loaded.list ?? options.list ?? listOf(entity, options.name);
    const One = loaded.record ?? options.record ?? recordOf(entity, options.title);
    return function EntityView(props: ViewProps) {
      const record =
        props.resource.id !== undefined || props.resource.params?.[NEW_PARAM] !== undefined;
      return (
        <InWorkspace api={props.api}>
          {record ? (
            <RecordInView {...props} entity={entity} record={One} />
          ) : (
            <UnderItsCut entity={entity} resource={props.resource}>
              <List {...props} />
            </UnderItsCut>
          )}
        </InWorkspace>
      );
    };
  }
  // Built once: a second open of the view must be the same component, or it would remount. A
  // chunk that failed to arrive is asked again next time.
  let view: Promise<ComponentType<ViewProps>> | null = null;

  const spec: Omit<ViewSpec, "search"> = {
    domain: entity.boundedContext,
    kind: entity.kind,
    // Read when ⌘K draws a hit, so the model's own name is there once a search brought it.
    get noun() {
      if (options.noun !== undefined) return options.noun;
      return meta?.name === undefined ? undefined : nameOf(meta, localeNow());
    },
    title: (ref) => titleOf(ref, options.name),
    goto: options.goto ?? isListed,
    icon: options.icon,
    actions: options.actions,
    load: () => {
      view ??= screens().catch((failure: unknown) => {
        view = null;
        throw failure;
      });
      return view;
    },
  };
  return searchedByWorkspace(spec, async (query, workspace) => {
    if (query.trim() === "" || collection === undefined) return [];
    meta ??=
      (workspace.metas === null ? entity.meta : knownModelOf(workspace.metas, entity)) ??
      null;
    if (meta?.search == null) return [];
    // None is needed by a use case of the application's own: an operation of a server says whose
    // it is when nobody carries it.
    const operations = own ?? workspace.operations ?? undefined;
    // A hit reads as a choice anywhere a record is picked by name: its name and what tells it
    // apart, never its key (`findChoices`).
    const choices = await findChoices(collection, meta, query, localeNow(), {
      operations,
      params,
    });
    return choices.map((one) => ({
      ref: entity.ref(one.id),
      label: one.name,
      detail: one.detail,
    }));
  });
}

/**
 * How a named list is seen in the workspace: its screen, its icon, and whether ⌘K offers it.
 */
export type ListViewOptions = {
  /** The screen; without it, `EntityList` over the definition, as it declares. */
  list?: ComponentType<ViewProps>;
  icon?: ViewSpec["icon"];
  /** Listed under «Go to» in ⌘K. On by default. */
  goto?: boolean;
};

/**
 * A named list as a view of its own: «Por cobrar» in ⌘K's «Go to», its own breadcrumb, the
 * list the definition declares. Its rows open the ENTITY's record — the view `entityView`
 * registered — so a list view needs no record screen of its own.
 *
 *     views: [entityView(facturas, …), listView(porCobrar), listView(borradores)]
 *
 * It is also where a picker over the list chooses: `<EntityPicker entity={porCobrar}>`'s
 * «Buscar más…» opens THIS view — its columns, filters, facets and views, or the screen given
 * as `list` —, searched on what was typed and under the picker's cut. Registered with
 * `goto: false`, it chooses without being offered in ⌘K.
 */
export function listView<T extends object>(
  list: ListDefinition<T>,
  options: ListViewOptions = {},
): ViewSpec {
  const Screen = options.list ?? definedList(list);
  // Built once: a second open of the view must be the same component, or it would remount.
  function View(props: ViewProps) {
    return (
      <InWorkspace api={props.api}>
        <UnderItsCut entity={list.entity} resource={props.resource}>
          <Screen {...props} />
        </UnderItsCut>
      </InWorkspace>
    );
  }
  View.displayName = `ListView(${list.key})`;
  return {
    domain: list.entity.boundedContext,
    kind: list.ref().kind,
    title: () => list.title,
    goto: options.goto ?? true,
    icon: options.icon,
    load: async () => View,
  };
}

function definedList<T extends object>(list: ListDefinition<T>): ComponentType<ViewProps> {
  function DefinedList({ api }: ViewProps) {
    return <EntityList entity={list} api={api} />;
  }
  DefinedList.displayName = `List(${list.key})`;
  return DefinedList;
}

/**
 * A screen of one's own as a view, with what `entityView` and `listView` give theirs: a related
 * record opens in the workspace, «Buscar más…» — of a picker, of several, of a search bar — is the
 * list that answers, a one2many's «Agregar» opens the new record's form, and a key pressed in the
 * view is the view's (`ShortcutScope`).
 *
 *     export const generateDues = screenView({
 *       domain: "billing",
 *       kind: "generate_dues",
 *       title: () => "Generate dues",
 *       load: () => import("./page").then((m) => m.GenerateDues),
 *     });
 *
 * Context: an assistant, a settings page, a board is a composer `ViewSpec` written by hand. Its
 * pickers knew no workspace: `EntityPicker` chose in a window of its own, `EntityTags` offered no
 * «Buscar más…» at all, a related record did not open — and giving it by hand was copying what
 * `entityView` does inside. It is asked for, and not given to every view: what the workspace opens
 * cannot be used from inside a web-ui `Dialog` the screen draws itself, so a screen with a picker
 * in one wraps it in `OwnChooser`.
 *
 * Called at module scope, as `entityView`: the composer keeps a view's component by its spec.
 */
export function screenView(spec: ViewSpec): ViewSpec {
  return {
    ...spec,
    load: async () => {
      const Screen = await spec.load();
      return function ScreenView(props: ViewProps) {
        return (
          <InWorkspace api={props.api}>
            <Screen {...props} />
          </InWorkspace>
        );
      };
    },
  };
}
