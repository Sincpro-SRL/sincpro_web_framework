import { type Operation, operation, type SummaryFields } from "@sincpro/client-framework";
import {
  type CollectionDefinition,
  defineEntity,
  type Entity,
  type RecordDefinition,
} from "@sincpro/client-framework/records";
import type { AnyRecord, Meta } from "@sincpro/criteria";

/**
 * An entity of the stories' services in memory, declared by its REST routes: what a generated
 * entity would say of it, written short.
 *
 *     restEntity<Factura>("ventas:factura", {
 *       list: "/facturas",
 *       edit: "PUT /facturas/{id}",
 *       commands: { confirmar: "POST /facturas/{id}/confirm" },
 *     })
 *
 * Context: an application never writes this — its entities come from the contract
 * (`sincpro-client generate`), or say which use case of its own answers each thing. The stories and
 * tests run over tables in memory (`memoryTransport`), with no contract behind them, so this builds
 * the operations a contract would publish for them — each with its REST binding, read by
 * `restOperations` — and hands them to `defineEntity` as a generated one does. `{id}` in a path names
 * the record (`targets`); a command's other key is said with `{ route, target }`.
 */
export type Route =
  | string
  | {
      route: string;
      dryRunnable?: boolean;
      target?: string;
      /** Every entity it changes. */ changes?: string[];
    };

export type Routes<C extends string> = {
  /** `"/facturas"`: its search (`GET`). */
  list: string;
  /** Its record; `<list>/{id}` by default. */
  one?: string;
  /** sincpro_framework's `Edit` (`PUT /facturas/{id}`): save, keep a draft, discard. */
  edit?: string;
  /** Its record is read with the caller's draft: it is edited through `Edit`. */
  drafts?: boolean;
  /** A Command that creates one, the server naming its key (`POST /facturas`). */
  create?: string;
  preview?: string;
  delete?: Route;
  archive?: string;
  restore?: string;
  purge?: string;
  /** Its history (`/facturas/{id}/events`). */
  history?: string;
  /** Its records as a file (`/facturas/export`). */
  export?: string;
  commands?: Readonly<Record<C, Route>>;
  summary?: SummaryFields;
  aggregate?: string;
};

/** What the server answers of each one, with its operation. */
type Published<Answered extends string> = { readonly [One in Answered]: Operation };
type OfMany = Published<"search" | "export">;
type OfOne = Published<
  "get" | "save" | "create" | "preview" | "remove" | "archive" | "restore" | "history"
>;

/** An entity of a service in memory: listed and opened, its commands by their names. */
export type RestEntity<T extends AnyRecord, C extends string = string> = Entity<
  T,
  CollectionDefinition<T> & OfMany,
  RecordDefinition<T, Readonly<Record<C | "create", Operation>>> & OfOne
>;

const PLACEHOLDER = /\{([^}]+)\}/g;

/** Each entity declared here, by the route of its list: whose definition a table holds. */
const LISTED = new Map<string, string>();

/**
 * The definitions a contract would give the screens (`metasOf(contract)`), out of the tables of
 * the service in memory: each table's model, by the key of the entity listed at its route. A
 * server's answer never carries its model; the screens read it from here.
 */
export function metasOfTables(
  tables: Readonly<Record<string, { meta: Meta }>>,
): Record<string, Meta> {
  return Object.fromEntries(
    Object.entries(tables).flatMap(([route, table]) => {
      const key = LISTED.get(route);
      return key === undefined ? [] : [[key, table.meta]];
    }),
  );
}

function bound(written: string): { method: string; path: string } {
  const [first, second] = written.trim().split(/\s+/);
  return second === undefined
    ? { method: "GET", path: first! }
    : { method: first!.toUpperCase(), path: second };
}

/** `ventas:orden_de_compra` → `OrdenDeCompra`. */
function nameOf(key: string): string {
  const kind = key.slice(key.indexOf(":") + 1);
  return kind
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");
}

export function restEntity<T extends AnyRecord, C extends string = string>(
  key: string,
  routes: Routes<C>,
): RestEntity<T, C> {
  const domain = key.slice(0, key.indexOf(":"));
  LISTED.set(routes.list, key);
  const model = nameOf(key);
  const of = (role: string, name: string, written: Route): Operation => {
    const { route, target, changes, dryRunnable } =
      typeof written === "string" ? { route: written } : { ...written };
    const rest = bound(route);
    const keys = [...rest.path.matchAll(PLACEHOLDER)].map((one) => one[1]!);
    // `{id}` — or the target said — is the record; any other key is the input's own, and a
    // search under another record (`/clientes/{cliente_id}/contactos`) is searched under it.
    const own = target ?? (keys.includes("id") ? "id" : undefined);
    const others = keys.filter((one) => one !== own);
    const targets: Record<string, string> = {
      ...(own === undefined ? {} : { [model]: own }),
      ...(role === "search" ? Object.fromEntries(others.map((one) => [one, one])) : {}),
    };
    return operation({
      identity: `${domain}.${name}`,
      role,
      query: rest.method === "GET",
      entities: changes ?? [model],
      ...(dryRunnable === undefined ? {} : { dryRunnable }),
      targets,
      ...(role === "export" ? { streamed: true } : {}),
      rest,
    });
  };
  const answering = (role: string, written: Route | undefined) =>
    written === undefined ? undefined : of(role, `${role}${model}`, written);
  const commands = Object.fromEntries([
    ...Object.entries<Route>(routes.commands ?? ({} as Record<string, Route>)).map(
      ([name, written]) => [name, of("command", `Command${name}${model}`, written)],
    ),
    ...(routes.create === undefined
      ? []
      : [["create", of("command", `CommandCreate${model}`, routes.create)]]),
  ]) as Record<C | "create", Operation>;
  const purge = answering("purge", routes.purge);
  const made = defineEntity<T>({
    name: model,
    boundedContext: domain,
    summary: routes.summary,
    aggregate: routes.aggregate,
    collection: {
      search: of("search", `Query${model}s`, routes.list),
      export: answering("export", routes.export),
      commands: purge === undefined ? {} : { purge },
    },
    record: {
      get: answering("get", routes.one ?? `${routes.list}/{id}`),
      save: answering("edit", routes.edit),
      create: routes.create === undefined ? undefined : commands.create,
      preview: answering("preview", routes.preview),
      remove: answering("delete", routes.delete),
      archive: answering("archive", routes.archive),
      restore: answering("restore", routes.restore),
      history: answering("events", routes.history),
      drafts: routes.drafts,
      commands,
    },
  });
  if (made.key !== key) throw new Error(`"${key}" is written "${made.key}"`);
  return made as unknown as RestEntity<T, C>;
}

/** Every operation of some entities, by name — what the generator writes as `operations` —: what a
 *  bounded context lets its server answer (`AnsweredByServer.of`). */
export function operacionesDe(...entidades: readonly Entity[]): Record<string, Operation> {
  const isOperation = (one: unknown): one is Operation =>
    typeof one === "object" && one !== null && "identity" in one && "role" in one;
  return Object.fromEntries(
    entidades
      .flatMap(({ collection, record }) =>
        [collection, record].flatMap((answering) => [
          ...Object.values(answering ?? {}),
          ...Object.values(answering?.commands ?? {}),
        ]),
      )
      .filter(isOperation)
      .map((una) => [una.identity.replace(/\W+/g, "_"), una]),
  );
}
