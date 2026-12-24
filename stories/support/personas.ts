import {
  defineMeta,
  field,
  type MemoryTable,
  type Method,
  TransportError,
} from "@sincpro/client-framework";
import type { AnyRecord } from "@sincpro/criteria";
import { presented } from "@sincpro/web-framework";

import { restEntity } from "./entidad";

/**
 * Two bounded contexts that a person reads as one: `registro` keeps the member (who they are,
 * whether they are observed) and `cuentas` the account they sign in with. They share the key.
 * `Persona` is the read model over both — what a list that searches the two asks.
 */
export type Socio = {
  id: string;
  nombre: string;
  documento: string;
  email: string;
  telefono: string;
  situacion: "ACTIVO" | "OBSERVADO";
  motivo: string;
  version: number;
};

export type Cuenta = {
  id: string;
  /** Whose it is, as the member's context tells it (a projection). */
  nombre: string;
  usuario: string;
  estado: "HABILITADA" | "CONGELADA" | "DESACTIVADA";
  clave: "PROPIA" | "TEMPORAL";
  ultimo_acceso: string | null;
  version: number;
};

export type Persona = {
  id: string;
  nombre: string;
  documento: string;
  situacion: Socio["situacion"] | null;
  usuario: string;
  cuenta: Cuenta["estado"];
};

const SITUACION = {
  ACTIVO: { default: "Activo" },
  OBSERVADO: { default: "Observado" },
};
const ESTADO = {
  HABILITADA: { default: "Habilitada" },
  CONGELADA: { default: "Congelada" },
  DESACTIVADA: { default: "Desactivada" },
};

export const socioMeta = defineMeta({
  aggregate: "Socio",
  identity: "id",
  display: "nombre",
  name: "Socio",
  search: ["nombre", "documento"],
  fields: {
    id: field.text({ label: "Código", readonly: true }),
    nombre: field.text({ label: "Nombre" }),
    documento: field.text({ label: "Documento" }),
    email: field.text({ label: "Correo" }),
    telefono: field.text({ label: "Teléfono" }),
    situacion: {
      ...field.choice(["ACTIVO", "OBSERVADO"], { label: "Situación", readonly: true }),
      choice_labels: SITUACION,
    },
    motivo: field.text({ label: "Motivo", readonly: true }),
    version: field.integer({ label: "Versión", readonly: true }),
  },
});

export const cuentaMeta = defineMeta({
  aggregate: "Cuenta",
  identity: "id",
  display: "nombre",
  name: "Cuenta de acceso",
  search: ["nombre", "usuario"],
  fields: {
    id: field.text({ label: "Código", readonly: true }),
    nombre: field.text({ label: "Nombre", readonly: true }),
    usuario: field.text({ label: "Usuario" }),
    estado: {
      ...field.choice(["HABILITADA", "CONGELADA", "DESACTIVADA"], {
        label: "Estado",
        readonly: true,
      }),
      choice_labels: ESTADO,
    },
    clave: {
      ...field.choice(["PROPIA", "TEMPORAL"], { label: "Contraseña", readonly: true }),
      choice_labels: {
        PROPIA: { default: "La suya" },
        TEMPORAL: { default: "Temporal: debe cambiarla" },
      },
    },
    ultimo_acceso: field.date({ label: "Último acceso", readonly: true }),
    version: field.integer({ label: "Versión", readonly: true }),
  },
});

export const personaMeta = defineMeta({
  aggregate: "Persona",
  identity: "id",
  display: "nombre",
  name: "Personas",
  search: ["nombre", "documento", "usuario"],
  fields: {
    id: field.text({ label: "Código", readonly: true }),
    nombre: field.text({ label: "Nombre" }),
    documento: field.text({ label: "Documento" }),
    situacion: {
      ...field.choice(["ACTIVO", "OBSERVADO"], { label: "Situación" }),
      choice_labels: SITUACION,
    },
    usuario: field.text({ label: "Usuario" }),
    cuenta: {
      ...field.choice(["HABILITADA", "CONGELADA", "DESACTIVADA"], { label: "Cuenta" }),
      choice_labels: ESTADO,
    },
  },
});

/** Observing a member freezes their account: the Command says it changes both. */
export const socios = presented(
  restEntity<Socio, "observar" | "levantar">("registro:socio", {
    list: "/socios",
    edit: "PUT /socios/{id}/edit",
    commands: {
      observar: {
        route: "POST /socios/{id}/observar",
        changes: ["Socio", "Cuenta", "Persona"],
      },
      levantar: {
        route: "POST /socios/{id}/levantar",
        changes: ["Socio", "Cuenta", "Persona"],
      },
    },
    summary: { state: "situacion" },
  }),
  { tones: { situacion: { ACTIVO: "good", OBSERVADO: "bad" } } },
);

export const cuentas = presented(
  restEntity<Cuenta, "restablecer" | "desactivar" | "reactivar">("cuentas:cuenta", {
    list: "/cuentas",
    edit: "PUT /cuentas/{id}/edit",
    commands: {
      restablecer: "POST /cuentas/{id}/restablecer",
      desactivar: { route: "POST /cuentas/{id}/desactivar", changes: ["Cuenta", "Persona"] },
      reactivar: { route: "POST /cuentas/{id}/reactivar", changes: ["Cuenta", "Persona"] },
    },
    summary: { state: "estado" },
  }),
  { tones: { estado: { HABILITADA: "good", CONGELADA: "bad", DESACTIVADA: "warn" } } },
);

export const personas = presented(
  restEntity<Persona>("consultas:persona", { list: "/personas" }),
  {
    tones: {
      situacion: { ACTIVO: "good", OBSERVADO: "bad" },
      cuenta: { HABILITADA: "good", CONGELADA: "bad", DESACTIVADA: "warn" },
    },
  },
);

export const SOCIA = "MFAQ00123";
export const ADMINISTRADOR = "ADMIN";

const NOMBRES = [
  [SOCIA, "María Fernanda Apaza", "4821930"],
  ["JPM00145", "Juan Pérez Mamani", "5210044"],
  ["LAGF00233", "Luis Alberto Gutiérrez", "3988127"],
  ["RVC00310", "Rosa Vargas Condori", "6120958"],
] as const;

/** Both services in memory, and the read model computed from their rows on every read. */
export function servidorPersonas() {
  const deSocios: Socio[] = NOMBRES.map(([id, nombre, documento], i) => ({
    id,
    nombre,
    documento,
    email: `${id.toLowerCase()}@correo.bo`,
    telefono: `7${String(1234560 + i)}`,
    situacion: "ACTIVO",
    motivo: "",
    version: 1,
  }));
  const deCuentas: Cuenta[] = [
    ...NOMBRES.map(([id, nombre], i) => ({
      id,
      nombre,
      usuario: id,
      estado: i === 3 ? ("DESACTIVADA" as const) : ("HABILITADA" as const),
      clave: i === 1 ? ("TEMPORAL" as const) : ("PROPIA" as const),
      ultimo_acceso: i === 1 ? null : `2026-12-1${i}`,
      version: 1,
    })),
    {
      id: ADMINISTRADOR,
      nombre: "Administración",
      usuario: ADMINISTRADOR,
      estado: "HABILITADA",
      clave: "PROPIA",
      ultimo_acceso: "2026-12-20",
      version: 1,
    },
  ];
  const tables: Record<string, MemoryTable> = {
    "/socios": { meta: socioMeta, rows: deSocios as unknown as AnyRecord[] },
    "/cuentas": { meta: cuentaMeta, rows: deCuentas as unknown as AnyRecord[] },
    "/personas": {
      meta: personaMeta,
      get rows(): AnyRecord[] {
        return deCuentas.map((cuenta) => {
          const socio = deSocios.find((one) => one.id === cuenta.id);
          return {
            id: cuenta.id,
            nombre: socio?.nombre ?? "Administración",
            documento: socio?.documento ?? "",
            situacion: socio?.situacion ?? null,
            usuario: cuenta.usuario,
            cuenta: cuenta.estado,
          };
        });
      },
    },
  };

  function handle(_method: Method, route: string, body: unknown): unknown {
    const found = /^\/(socios|cuentas)\/([^/]+)\/(\w+)$/.exec(route);
    if (found === null) return undefined;
    const [, , id, gesture] = found;
    const socio = deSocios.find((one) => one.id === id);
    const cuenta = deCuentas.find((one) => one.id === id);
    const sent = (body ?? {}) as AnyRecord;
    const change = <T extends { version: number }>(row: T | undefined, next: Partial<T>) =>
      row === undefined ? undefined : Object.assign(row, next, { version: row.version + 1 });
    if (gesture === "edit") {
      const values = sent["values"] as AnyRecord;
      // An `Edit` under an id nobody has creates it: the client minted it.
      if (found[1] === "socios" && socio === undefined) {
        const nuevo = {
          id: id!,
          nombre: "",
          documento: "",
          email: "",
          telefono: "",
          situacion: "ACTIVO" as const,
          motivo: "",
          ...values,
          version: 1,
        };
        deSocios.push(nuevo);
        return { socio: { ...nuevo } };
      }
      const row = found[1] === "socios" ? socio : cuenta;
      // Written over the version it was read at, as sincpro_framework's `Edit`.
      if (sent["origin_version"] !== undefined && sent["origin_version"] !== row?.version)
        throw new TransportError(route, 409, {
          kind: "conflict",
          reason: "STALE_AGGREGATE",
          detail: "Alguien lo guardó antes.",
          errors: [],
          extensions: {},
        } as never);
      // The account's name is the member's, kept there by the server.
      if (found[1] === "socios" && cuenta !== undefined && "nombre" in values)
        cuenta.nombre = String(values["nombre"]);
      return found[1] === "socios"
        ? { socio: { ...change(socio, values) } }
        : { cuenta: { ...change(cuenta, values) } };
    }
    if (gesture === "observar") {
      change(socio, { situacion: "OBSERVADO", motivo: String(sent["motivo"] ?? "") });
      change(cuenta, { estado: "CONGELADA" });
    } else if (gesture === "levantar") {
      change(socio, { situacion: "ACTIVO", motivo: "" });
      change(cuenta, { estado: "HABILITADA" });
    } else if (gesture === "restablecer") change(cuenta, { clave: "TEMPORAL" });
    else if (gesture === "desactivar") change(cuenta, { estado: "DESACTIVADA" });
    else if (gesture === "reactivar") change(cuenta, { estado: "HABILITADA" });
    return { id };
  }
  return { tables, handle };
}
