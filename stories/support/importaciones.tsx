import {
  defineMeta,
  field,
  type MemoryTable,
  type Method,
  TransportError,
  type Uploaded,
} from "@sincpro/client-framework";
import type { AnyRecord } from "@sincpro/criteria";
import {
  needsToReach,
  NextStageTag,
  presented,
  stagesOf,
  type Uploads,
} from "@sincpro/web-framework";

import { restEntity } from "./entidad";

/**
 * Imports on their way: an order, its invoice, its packing list, the shipment, customs and the
 * warehouse. Each stage asks for its papers, and the MODEL says which (`required_when`): the
 * screens hold no list of requirements. Made up, whole.
 */
export type Archivo = { key: string; name: string; content_type: string; size: number };

export type Importacion = {
  id: string;
  code: string;
  supplier: string;
  country: string;
  value: string;
  state: "ordered" | "invoiced" | "packed" | "shipped" | "customs" | "received" | "cancelled";
  invoice_number: string;
  invoice: Archivo | null;
  packages: number | null;
  packing_list: Archivo | null;
  bill_of_lading: string;
  arrives_at: string | null;
  customs_declaration: Archivo | null;
  version: number;
};

/** The way, in order. «Anulada» is a way out: the entity leaves it apart. */
export const CAMINO = [
  "ordered",
  "invoiced",
  "packed",
  "shipped",
  "customs",
  "received",
] as const satisfies readonly Importacion["state"][];

/** Asked for from a stage on: that is what makes it a requirement to reach it. */
const desde = (state: (typeof CAMINO)[number]) =>
  ({ field: "state", operator: "in", value: CAMINO.slice(CAMINO.indexOf(state)) }) as const;

const archivoMeta = defineMeta({
  aggregate: "StoredFile",
  identity: "key",
  fields: {
    key: field.text({ label: "Clave" }),
    name: field.text({ label: "Nombre" }),
    content_type: field.text({ label: "Tipo" }),
    size: field.integer({ label: "Tamaño" }),
  },
});

const archivo = (label: string, state: (typeof CAMINO)[number]) => ({
  ...field.embedded(archivoMeta, { label, nullable: true, widget: "file" }),
  // Client's `embedded` takes `requiredWhen` and drops it: written as the server publishes it.
  required_when: desde(state),
});

export const importacionMeta = defineMeta({
  aggregate: "Importacion",
  identity: "id",
  display: "code",
  name: { default: "Importaciones" },
  search: ["code", "supplier"],
  defaultOrder: "code",
  fields: {
    id: field.text({ label: "Id", readonly: true }),
    code: field.text({ label: "Importación", readonly: true }),
    supplier: field.text({ label: "Proveedor", required: true }),
    country: field.text({ label: "Origen" }),
    value: field.number({ label: "Valor", exact: true }),
    state: field.choice([...CAMINO, "cancelled"], {
      label: "Etapa",
      readonly: true,
      labels: {
        ordered: "Pedido",
        invoiced: "Factura",
        packed: "Packing list",
        shipped: "Embarque",
        customs: "Aduana",
        received: "Recibida",
        cancelled: "Anulada",
      },
    }),
    invoice_number: field.text({ label: "N.º de factura", requiredWhen: desde("invoiced") }),
    invoice: archivo("Factura en PDF", "invoiced"),
    packages: field.integer({
      label: "Bultos",
      nullable: true,
      requiredWhen: desde("packed"),
    }),
    packing_list: archivo("Packing list en PDF", "packed"),
    bill_of_lading: field.text({
      label: "Conocimiento de embarque",
      requiredWhen: desde("shipped"),
    }),
    arrives_at: field.date({
      label: "Llega",
      nullable: true,
      requiredWhen: desde("shipped"),
    }),
    customs_declaration: archivo("Declaración de aduana", "customs"),
    version: field.integer({ label: "Versión", readonly: true }),
  },
});

const rutas = restEntity<Importacion, "avanzar" | "anular">("compras:importacion", {
  list: "/importaciones",
  edit: "PUT /importaciones/{id}",
  commands: {
    avanzar: "POST /importaciones/{id}/avanzar",
    anular: "POST /importaciones/{id}/anular",
  },
});

export const importaciones = presented(rutas, {
  stages: CAMINO,
  tones: { state: { received: "good", cancelled: "bad" } },
  columns: ["code", "supplier", "country", "state", "value"],
  card: (one) => ({
    subtitle: one.supplier,
    meta: one.country,
    tags: <NextStageTag entity={importaciones} record={one} />,
  }),
  row: (one) => ({ tags: <NextStageTag entity={importaciones} record={one} /> }),
});

const PROVEEDORES = [
  ["Shenzhen Lighting", "China"],
  ["Andes Textil", "Perú"],
  ["Nordic Tools", "Suecia"],
  ["Paraná Motores", "Brasil"],
] as const;

const pdf = (name: string): Archivo => ({
  key: `importaciones/${name}`,
  name,
  content_type: "application/pdf",
  size: 184_000,
});

/** Ten on their way and one cancelled: what each stage asked for is there, and little else. */
function sembradas(): Importacion[] {
  const states: Importacion["state"][] = [
    "ordered",
    "ordered",
    "invoiced",
    "invoiced",
    "invoiced",
    "invoiced",
    "packed",
    "packed",
    "customs",
    "received",
    "cancelled",
  ];
  return states.map((state, i) => {
    const at = state === "cancelled" ? 0 : CAMINO.indexOf(state);
    const reached = (stage: (typeof CAMINO)[number]) => at >= CAMINO.indexOf(stage);
    const code = `IMP-${String(i + 1).padStart(3, "0")}`;
    const [supplier, country] = PROVEEDORES[i % PROVEEDORES.length]!;
    return {
      id: `imp-${i + 1}`,
      code,
      supplier,
      country,
      value: (18_500 + i * 4_350).toFixed(2),
      state,
      invoice_number: reached("invoiced") ? `CI-${2040 + i}` : "",
      invoice: reached("invoiced") ? pdf(`factura-${code}.pdf`) : null,
      // One of them has its packing list already: it only waits for somebody to move it.
      packages: reached("packed") || i === 5 ? 12 + i : null,
      packing_list: reached("packed") || i === 5 ? pdf(`packing-${code}.pdf`) : null,
      bill_of_lading: reached("shipped") ? `BL-77${i}` : "",
      arrives_at: reached("shipped") ? "2027-01-18" : null,
      customs_declaration: reached("customs") ? pdf(`dim-${code}.pdf`) : null,
      version: 1,
    };
  });
}

const refuse = (route: string, status: number, problem: Record<string, unknown>) =>
  new TransportError(route, status, {
    errors: [],
    extensions: {},
    retryable: false,
    next_step: "fix_request",
    ...problem,
  } as never);

/**
 * The service in memory: `Edit` keeps what the form changed — a file named by its upload id
 * becomes the stored file, as the application's backend does —, and `avanzar` moves an import to
 * its next stage or refuses naming what is missing. The rule is the server's; the screen only
 * showed it before.
 */
export function servidorDeImportaciones() {
  const rows = sembradas();
  const subidos = new Map<string, Archivo>();
  const tables: Record<string, MemoryTable> = {
    "/importaciones": { meta: importacionMeta, rows: rows as unknown as AnyRecord[] },
  };
  function handle(method: Method, route: string, body: unknown): unknown {
    const [, , id, gesture] = route.split("/");
    const one = rows.find((row) => row.id === id);
    if (one === undefined) return undefined;
    if (gesture === "avanzar") {
      const at = CAMINO.indexOf(one.state as (typeof CAMINO)[number]);
      const next = CAMINO[at + 1];
      if (at === -1 || next === undefined) return undefined;
      const missing = needsToReach(importacionMeta, one, { state: next }).filter(
        (need) => !need.done,
      );
      if (missing.length > 0)
        throw refuse(route, 422, {
          kind: "invalid",
          reason: "VALIDATION",
          detail: `${one.code} todavía no puede pasar a la etapa siguiente.`,
          errors: missing.map(({ name }) => ({ pointer: `#/${name}`, detail: "Falta." })),
        });
      Object.assign(one, { state: next, version: one.version + 1 });
      return { id, version: one.version };
    }
    if (gesture === "anular") {
      Object.assign(one, { state: "cancelled", version: one.version + 1 });
      return { id, version: one.version };
    }
    if (method !== "PUT") return undefined;
    const sent = (body as { values?: AnyRecord }).values ?? {};
    for (const [name, value] of Object.entries(sent))
      Object.assign(one, { [name]: subidos.get(String(value)) ?? value });
    one.version += 1;
    return { id, version: one.version };
  }
  const uploads: Uploads = {
    publish: async (file) => {
      const upload = `up-${subidos.size + 1}`;
      subidos.set(upload, pdf(file.name));
      return { link: `/files/uploads/${upload}`, value: upload };
    },
  };
  const upload = (link: string, file: Blob): Uploaded => ({
    key: link,
    size: file.size,
    content_type: file.type,
  });
  return { tables, handle, uploads, upload };
}

/** The stages by their word, as the model says them. */
export const ETAPAS = stagesOf(importacionMeta, "state", { only: CAMINO }).map(
  (one) => one.label,
);
