import { memoryTransport, restOperations, restTransport } from "@sincpro/client-framework";
import type { SavedViews } from "@sincpro/client-framework/collections";
import type { Draft } from "@sincpro/client-framework/contracts";
import type { Uploads } from "@sincpro/client-framework/files";
import type { Method, Transport, Uploaded } from "@sincpro/client-framework/server";
import type { AnyRecord, Criteria, Meta, Problem } from "@sincpro/criteria";
import {
  type Entity,
  GlobalContext,
  type RichTextSettings,
  RichTextSettingsProvider,
} from "@sincpro/web-framework";
import { type ReactNode, useMemo, useState } from "react";

import { metasOfTables } from "./entidad";
import { type Call, restServer } from "./rest";
import { servidorVentas } from "./servidor";

const AS_IT_COMES: RichTextSettings = {};

/**
 * Where every use case runs: the in-memory server over the given tables, behind the same
 * provider an application mounts. `latency` keeps «loading» visible the way a real network
 * does; `refuse` makes the server say no.
 */
export function Escenario({
  tables,
  latency = 250,
  refuse,
  handle,
  draft,
  observe,
  metas,
  entities,
  timeZone,
  currency,
  region,
  richText = AS_IT_COMES,
  uploads,
  upload,
  savedViews,
  children,
}: {
  tables: Readonly<Record<string, { meta: Meta; rows: readonly AnyRecord[] }>>;
  latency?: number;
  refuse?: (route: string) => Problem | undefined;
  handle?: (method: Method, route: string, body: unknown) => unknown;
  draft?: (route: string) => Draft | null;
  observe?: (route: string, criteria: Criteria) => void;
  /** Definitions known before any request: the preload. */
  metas?: Readonly<Record<string, Meta>>;
  /** The application's entities: what a relation of a model resolves to. */
  entities?: readonly Entity[];
  /** Where the business is: every date and time on its wall clock. */
  timeZone?: string;
  /** The business's currency, and the region its numbers are written in. */
  currency?: string;
  region?: string;
  /** How a rich text is written and read. */
  richText?: RichTextSettings;
  /** Where a file goes: the application's Command that asks for an upload id. */
  uploads?: Uploads;
  /** How the fake service keeps a file's bytes (`PUT /files/uploads/{id}`), or refuses them. */
  upload?: (link: string, file: Blob) => Uploaded | null | Promise<Uploaded | null>;
  /** Where a person's views of a list are kept. */
  savedViews?: SavedViews;
  children: ReactNode;
}) {
  const transport = useMemo(
    () => memoryTransport(tables, { latency, refuse, handle, draft, observe, upload }),
    [tables, latency, refuse, handle, draft, observe, upload],
  );
  const operations = useMemo(() => restOperations(transport), [transport]);
  // What a contract gives an application (`metasOf`): here, the tables' own models.
  const known = useMemo(() => ({ ...metasOfTables(tables), ...metas }), [tables, metas]);
  return (
    <GlobalContext
      savedViews={savedViews}
      operations={operations}
      transport={transport}
      language="es"
      metas={known}
      entities={entities}
      timeZone={timeZone || undefined}
      currency={currency || undefined}
      region={region || undefined}
      uploads={uploads}
    >
      <RichTextSettingsProvider settings={richText}>
        <div className="min-h-dvh bg-ground p-6">
          <div className="@container overflow-clip rounded-box border border-line-strong bg-surface">
            {children}
          </div>
        </div>
      </RichTextSettingsProvider>
    </GlobalContext>
  );
}

/**
 * The same, over HTTP: `restTransport` against the sales service behind sincpro_framework's REST
 * wire (`restServer`). What an app does in production — URLs, envelopes, problem+json, drafts in
 * the record's answer — with only the far end fake. `preparar` sets the service up first;
 * `espera` holds an answer until it says, by the method it was asked with.
 */
export function EscenarioRest({
  preparar,
  espera,
  children,
}: {
  preparar?: (servidor: ReturnType<typeof servidorVentas>) => void;
  espera?: (method: string) => Promise<void>;
  children: (wire: {
    servidor: ReturnType<typeof servidorVentas>;
    transport: Transport;
    calls: readonly Call[];
  }) => ReactNode;
}) {
  const [calls, setCalls] = useState<Call[]>([]);
  const wire = useMemo(() => {
    const servidor = servidorVentas();
    preparar?.(servidor);
    // A request is made outside React's render: its record reaches the screen as state.
    const server = restServer(servidor, "/v1", (call) =>
      queueMicrotask(() => setCalls((now) => [...now, call])),
    );
    const transport = restTransport({
      base: server.base,
      fetch: async (input, init) => {
        const answer = await server.fetch(input, init);
        await espera?.(init?.method ?? "GET");
        return answer;
      },
    });
    return { servidor, transport, operations: restOperations(transport) };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- set up once per story
  }, []);
  return (
    <GlobalContext
      operations={wire.operations}
      transport={wire.transport}
      metas={metasOfTables(wire.servidor.tables)}
      language="es"
    >
      <div className="min-h-dvh bg-ground p-6">
        <div className="@container overflow-clip rounded-box border border-line-strong bg-surface">
          {children({ ...wire, calls })}
        </div>
      </div>
    </GlobalContext>
  );
}
