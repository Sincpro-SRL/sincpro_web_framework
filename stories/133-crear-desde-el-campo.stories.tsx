import {
  defineMeta,
  field,
  memoryTransport,
  restOperations,
  TransportError,
} from "@sincpro/client-framework";
import type { Method } from "@sincpro/client-framework/server";
import type { AnyRecord, Meta as ModelMeta } from "@sincpro/criteria";
import {
  EntityPicker,
  EntityTags,
  entityView,
  presented,
  screenView,
  UserWorkspace,
} from "@sincpro/web-framework";
import { Field } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo, useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { compuerta } from "./support/compuerta";
import { metasOfTables, restEntity } from "./support/entidad";
import { Escenario } from "./support/escenario";
import { servidorVentas } from "./support/servidor";
import { type Cliente, clienteMeta, facturaMeta, facturas } from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/133 · Crear desde el campo a quien no está",
  parameters: {
    docs: {
      description: {
        component:
          "Se carga una factura y el cliente todavía no existe. El campo lo dice y ofrece crearlo **sin dejar la factura**:\n\n- **«Crear «Globex Sucre»»** lo guarda con el nombre solo y lo elige. Sale cuando el nombre alcanza: lo dicen las mismas pistas que lee un formulario (`required`), y sólo después de que el servidor contestó que nadie se llama así.\n- **«Crear y editar…»** abre su ficha en una ventana con el nombre ya escrito; al guardar, queda elegido.\n\nSe ofrece con la misma regla que el «Nuevo» de su lista. Si el servidor pide algo más, lo dice y abre la ficha para completarlo. El nuevo cumple lo que acota al campo: el contacto creado debajo de un cliente es de ese cliente. Un catálogo que nadie amplía mientras carga lo dice una vez: `presented(monedas, { create: false })`.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

const FACTURA = "F-2026-0004";
/** The customers of a service that stores them by `Edit`: their list offers «Nuevo». */
const clientes = restEntity<Cliente>("ventas:cliente", {
  list: "/clientes",
  edit: "PUT /clientes/{id}/edit",
});
const offered = (options: readonly HTMLElement[]) => options.map((one) => one.textContent);

/** The invoice and the customers, each with the screen the framework gives them. */
function Ventas() {
  const transport = useMemo(() => {
    const servidor = servidorVentas();
    return memoryTransport(servidor.tables, { latency: 40, handle: servidor.handle });
  }, []);
  const operations = useMemo(() => restOperations(transport), [transport]);
  const views = useMemo(
    () => [
      entityView(facturas, { operations, name: "Facturas" }),
      entityView(clientes, { operations, name: "Clientes" }),
    ],
    [operations],
  );
  return (
    <div className="flex h-dvh min-h-0 flex-col bg-ground">
      <UserWorkspace
        operations={operations}
        transport={transport}
        views={views}
        entities={[facturas, clientes]}
        start={facturas.ref(FACTURA)}
        metas={{ [facturas.key]: facturaMeta, [clientes.key]: clienteMeta }}
      />
    </div>
  );
}

export const ElClienteDeUnaFactura: Story = {
  render: () => <Ventas />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    const campo = await canvas.findByRole("combobox", { name: /Cliente/ });
    await waitFor(() => expect(campo).toHaveValue("Globex Bolivia"));

    // Nobody is called so: from the name alone, without leaving the invoice.
    await userEvent.clear(campo);
    await userEvent.type(campo, "Globex Sucre");
    await userEvent.click(await page.findByRole("option", { name: "Crear «Globex Sucre»" }));
    await waitFor(() => expect(campo).toHaveValue("Globex Sucre"));
    await expect(page.queryByRole("dialog")).toBeNull();

    // It exists: the server finds it, and does not offer to make a twin.
    await userEvent.clear(campo);
    await userEvent.type(campo, "Globex Sucre");
    await expect(await page.findByRole("option", { name: /^Globex Sucre/ })).toBeVisible();
    await expect(page.queryByRole("option", { name: "Crear «Globex Sucre»" })).toBeNull();

    // One that needs more than its name: its form, with the name written.
    await userEvent.clear(campo);
    await userEvent.type(campo, "Globex Tarija");
    await userEvent.click(await page.findByRole("option", { name: "Crear y editar…" }));
    const ficha = within(await page.findByRole("dialog"));
    await expect(await ficha.findByRole("textbox", { name: /Nombre/ })).toHaveValue(
      "Globex Tarija",
    );
    // It can be saved as it is: nothing has to be typed for the button to be there.
    await expect(ficha.getByRole("button", { name: "Guardar" })).toBeEnabled();
    await userEvent.type(ficha.getByRole("textbox", { name: /NIT/ }), "1023456028");
    await userEvent.click(ficha.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(page.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(campo).toHaveValue("Globex Tarija"));
  },
};

/* ── What a name alone does not make ───────────────────────────────────────────────────────── */

const proveedorMeta = defineMeta({
  aggregate: "Proveedor",
  identity: "id",
  display: "name",
  name: { default: "Proveedor" },
  search: ["name"],
  defaultOrder: "name",
  fields: {
    id: field.text({ label: "Código", readonly: true }),
    name: field.text({ label: "Nombre", required: true }),
    tax_id: field.text({ label: "NIT", required: true }),
  },
});
/** The same supplier, for a backend that does not publish that the tax id is asked for. */
const proveedorCalladoMeta = {
  ...proveedorMeta,
  fields: { ...proveedorMeta.fields, tax_id: field.text({ label: "NIT" }) },
};
const proveedores = restEntity("compras:proveedor", {
  list: "/proveedores",
  edit: "PUT /proveedores/{id}/edit",
});
const contactoMeta = defineMeta({
  aggregate: "Contacto",
  identity: "id",
  display: "name",
  name: { default: "Contacto" },
  search: ["name"],
  defaultOrder: "name",
  fields: {
    id: field.text({ label: "Código", readonly: true }),
    name: field.text({ label: "Nombre", required: true }),
    supplier_id: field.text({ label: "Proveedor", required: true }),
  },
});
const contactos = restEntity("compras:contacto", {
  list: "/contactos",
  edit: "PUT /contactos/{id}/edit",
});
const monedaMeta = defineMeta({
  aggregate: "Moneda",
  identity: "id",
  display: "name",
  name: { default: "Moneda" },
  search: ["name"],
  defaultOrder: "name",
  fields: {
    id: field.text({ label: "Código", readonly: true }),
    name: field.text({ label: "Nombre", required: true }),
  },
});
/** Chosen from, and never added to while a purchase is loaded. */
const monedas = presented(
  restEntity("compras:moneda", { list: "/monedas", edit: "PUT /monedas/{id}/edit" }),
  { create: false },
);
const etiquetaMeta = {
  ...monedaMeta,
  aggregate: "Etiqueta",
  name: { default: "Etiqueta" },
};
/** The labels people invent as they go: a many2many that says it may be added to. */
const etiquetas = presented(
  restEntity("compras:etiqueta", { list: "/etiquetas", edit: "PUT /etiquetas/{id}/edit" }),
  { create: true },
);

/** A service that stores by `Edit` and asks a supplier for its tax id, whatever it published;
 *  `sinRespuesta` stores what it is sent and the answer is lost on the way. */
function servidorDeCompras(meta = proveedorMeta, sinRespuesta = false) {
  const tables: Record<string, { meta: ModelMeta; rows: AnyRecord[] }> = {
    "/proveedores": { meta, rows: [{ id: "P-1", name: "Aceros del Sur", tax_id: "10101" }] },
    "/contactos": {
      meta: contactoMeta,
      rows: [
        { id: "K-1", name: "Rosa Choque", supplier_id: "P-1" },
        { id: "K-2", name: "Iván Rojas", supplier_id: "P-9" },
      ],
    },
    "/monedas": { meta: monedaMeta, rows: [{ id: "BOB", name: "Boliviano" }] },
    "/etiquetas": { meta: etiquetaMeta, rows: [{ id: "T-1", name: "Importado" }] },
  };
  const written: AnyRecord[] = [];
  const handle = (method: Method, route: string, body: unknown): unknown => {
    const [, list = "", id = ""] = route.split("/");
    const { values } = body as { values: AnyRecord };
    if (method !== "PUT") return undefined;
    if (list === "proveedores" && !values["tax_id"])
      throw new TransportError(route, 422, {
        kind: "invalid",
        reason: "VALIDATION",
        title: "El proveedor no se guardó",
        errors: [{ pointer: "#/values/tax_id", detail: "Falta el NIT del proveedor." }],
        extensions: {},
        retryable: false,
        next_step: "fix_request",
      } as never);
    const record = { ...values, id: decodeURIComponent(id) };
    tables[`/${list}`]?.rows.push(record);
    written.push(record);
    if (sinRespuesta) throw new TransportError(route, null, null);
    return { record, draft: null };
  };
  return { tables, handle, written };
}

function Compras({
  servidor,
  children,
}: {
  servidor: ReturnType<typeof servidorDeCompras>;
  children: () => React.ReactNode;
}) {
  const transport = useMemo(
    () => memoryTransport(servidor.tables, { latency: 40, handle: servidor.handle }),
    [servidor],
  );
  const operations = useMemo(() => restOperations(transport), [transport]);
  const views = useMemo(
    () => [
      entityView(proveedores, { operations, name: "Proveedores" }),
      entityView(contactos, { operations, name: "Contactos" }),
      entityView(etiquetas, { operations, name: "Etiquetas" }),
      screenView({
        domain: "compras",
        kind: "carga",
        title: () => "Cargar una compra",
        load: async () => () => <div className="grid max-w-md gap-3 p-6">{children()}</div>,
      }),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps -- set up once per story
    [operations],
  );
  return (
    <div className="flex h-dvh min-h-0 flex-col bg-ground">
      <UserWorkspace
        operations={operations}
        transport={transport}
        views={views}
        start={{ domain: "compras", kind: "carga" }}
        metas={metasOfTables(servidor.tables)}
      />
    </div>
  );
}

function ElProveedor() {
  const [proveedor, setProveedor] = useState("");
  return (
    <>
      <Field label="Proveedor">
        <EntityPicker entity={proveedores} value={proveedor} onChange={setProveedor} />
      </Field>
      <p className="text-meta text-muted">
        {proveedor === "" ? "Sin elegir" : "Con proveedor"}
      </p>
    </>
  );
}

export const ElNombreNoAlcanza: Story = {
  render: function Render() {
    const [servidor] = useState(() => servidorDeCompras());
    return <Compras servidor={servidor}>{() => <ElProveedor />}</Compras>;
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    const campo = await canvas.findByRole("combobox", { name: /Proveedor/ });
    await userEvent.type(campo, "Maderas del Norte");
    // The model says a supplier needs its tax id: only its form is offered.
    await waitFor(() =>
      expect(offered(page.getAllByRole("option"))).toEqual([
        "Crear y editar…",
        "Buscar más…",
      ]),
    );
  },
};

export const ElServidorPideAlgoMas: Story = {
  render: function Render() {
    const [servidor] = useState(() => servidorDeCompras(proveedorCalladoMeta));
    return <Compras servidor={servidor}>{() => <ElProveedor />}</Compras>;
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    const campo = await canvas.findByRole("combobox", { name: /Proveedor/ });
    await userEvent.type(campo, "Maderas del Norte");
    await userEvent.click(
      await page.findByRole("option", { name: "Crear «Maderas del Norte»" }),
    );
    // Refused: it says why, and its form is where the rest is written.
    await expect(await page.findByText(/Falta el NIT del proveedor/)).toBeInTheDocument();
    const ficha = within(await page.findByRole("dialog"));
    await expect(await ficha.findByRole("textbox", { name: /Nombre/ })).toHaveValue(
      "Maderas del Norte",
    );
    await userEvent.type(ficha.getByRole("textbox", { name: /NIT/ }), "20202");
    await userEvent.click(ficha.getByRole("button", { name: "Guardar" }));
    await expect(await canvas.findByText("Con proveedor")).toBeInTheDocument();
    await waitFor(() => expect(campo).toHaveValue("Maderas del Norte"));
  },
};

/** The same service, which answers what it is asked to store when the story says so. */
function retenido(servidor: ReturnType<typeof servidorDeCompras>, almacen: Almacen) {
  const handle: typeof servidor.handle = async (method, route, body) => {
    if (method === "PUT") await almacen.pasar();
    return servidor.handle(method, route, body);
  };
  return { ...servidor, handle };
}
type Almacen = ReturnType<typeof compuerta>;
/** The store of the story on screen: each run starts its own, closed. */
let almacen = compuerta();
const almacenCerrado = () => {
  almacen = compuerta();
  almacen.cerrar();
  return almacen;
};

/** Asks for «Maderas» to be created, and waits until its service was asked. */
async function pideMaderas(campo: HTMLElement, page: ReturnType<typeof within>) {
  await userEvent.type(campo, "Maderas");
  await userEvent.click(await page.findByRole("option", { name: "Crear «Maderas»" }));
  await waitFor(() => expect(almacen.esperando()).toBe(1));
}

/** The refusal comes late, when another supplier was already chosen: it is told, and that choice
 *  stands. Nobody is taken away to finish one they no longer want. */
export const MientrasTantoSeEligioOtro: Story = {
  render: function Render() {
    const [servidor] = useState(() =>
      retenido(servidorDeCompras(proveedorCalladoMeta), almacenCerrado()),
    );
    return <Compras servidor={servidor}>{() => <ElProveedor />}</Compras>;
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    const campo = await canvas.findByRole("combobox", { name: /Proveedor/ });
    await pideMaderas(campo, page);
    await userEvent.clear(campo);
    await userEvent.type(campo, "Aceros");
    await userEvent.click(await page.findByRole("option", { name: /^Aceros del Sur/ }));
    await expect(await canvas.findByText("Con proveedor")).toBeInTheDocument();
    almacen.abrir();
    await expect(await page.findByText(/Falta el NIT del proveedor/)).toBeInTheDocument();
    await expect(page.queryByRole("dialog")).toBeNull();
    await expect(campo).toHaveValue("Aceros del Sur");
  },
};

/** The refusal comes while another name is being written: it is told, and the field stays with who
 *  writes in it. */
export const MientrasSeEscribeOtro: Story = {
  render: MientrasTantoSeEligioOtro.render!,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    const campo = await canvas.findByRole("combobox", { name: /Proveedor/ });
    await pideMaderas(campo, page);
    await userEvent.clear(campo);
    await userEvent.type(campo, "Ace");
    almacen.abrir();
    await expect(await page.findByText(/Falta el NIT del proveedor/)).toBeInTheDocument();
    await expect(page.queryByRole("dialog")).toBeNull();
    await expect(campo).toHaveValue("Ace");
    await userEvent.type(campo, "ros");
    await userEvent.click(await page.findByRole("option", { name: /^Aceros del Sur/ }));
    await expect(await canvas.findByText("Con proveedor")).toBeInTheDocument();
  },
};

/* ── An answer that never came ───────────────────────────────────────────────────────────────── */

let deEtiquetas = servidorDeCompras();
/** The labels as something chosen one at a time: they need nothing but their name. */
function UnaEtiqueta() {
  const [etiqueta, setEtiqueta] = useState("");
  return (
    <Field label="Etiqueta">
      <EntityPicker entity={etiquetas} value={etiqueta} onChange={setEtiqueta} />
    </Field>
  );
}

/** Nothing seems to happen, so it is asked for again: it is the same one, and one is stored. */
export const PedidoDosVeces: Story = {
  render: function Render() {
    const [servidor] = useState(() =>
      retenido((deEtiquetas = servidorDeCompras()), almacenCerrado()),
    );
    return <Compras servidor={servidor}>{() => <UnaEtiqueta />}</Compras>;
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    const campo = await canvas.findByRole("combobox", { name: /Etiqueta/ });
    for (const _time of ["once", "again"]) {
      await userEvent.clear(campo);
      await userEvent.type(campo, "Frágil");
      await userEvent.click(await page.findByRole("option", { name: "Crear «Frágil»" }));
    }
    await waitFor(() => expect(almacen.esperando()).toBe(1));
    almacen.abrir();
    await waitFor(() => expect(campo).toHaveValue("Frágil"));
    await waitFor(() => expect(deEtiquetas.written).toHaveLength(1));
  },
};

export const LaRespuestaSePerdio: Story = {
  render: function Render() {
    const [servidor] = useState(() => (deEtiquetas = servidorDeCompras(proveedorMeta, true)));
    return <Compras servidor={servidor}>{() => <UnaEtiqueta />}</Compras>;
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    const campo = await canvas.findByRole("combobox", { name: /Etiqueta/ });
    await userEvent.type(campo, "Frágil");
    await userEvent.click(await page.findByRole("option", { name: "Crear «Frágil»" }));
    // It may have been stored: nobody is handed a form that would make its twin.
    await expect(await page.findByText(/No se sabe si se hizo/)).toBeInTheDocument();
    await expect(page.queryByRole("dialog")).toBeNull();
    await expect(deEtiquetas.written).toHaveLength(1);
    // And it was: looked for again, it is there to be chosen.
    await userEvent.clear(campo);
    await userEvent.type(campo, "Frágil");
    await userEvent.click(await page.findByRole("option", { name: /^Frágil/ }));
    await waitFor(() => expect(campo).toHaveValue("Frágil"));
  },
};

/* ── What narrows the field ────────────────────────────────────────────────────────────────── */

/** The service of the story on screen: each run starts its own. */
let deAceros = servidorDeCompras();

export const LoQueAcotaAlCampo: Story = {
  render: function Render() {
    const [servidor] = useState(() => (deAceros = servidorDeCompras()));
    return (
      <Escenario tables={servidor.tables} latency={40} handle={servidor.handle}>
        <LaCompra />
      </Escenario>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    // A contact made under the chosen supplier is that supplier's, though nobody said it.
    const contacto = await canvas.findByRole("combobox", { name: /Contacto/ });
    await userEvent.type(contacto, "Ana Quispe");
    await userEvent.click(await page.findByRole("option", { name: "Crear «Ana Quispe»" }));
    await waitFor(() =>
      expect(deAceros.written).toMatchObject([{ name: "Ana Quispe", supplier_id: "P-1" }]),
    );
    await waitFor(() => expect(contacto).toHaveValue("Ana Quispe"));

    // Labels are invented as they are needed: written, Enter, and it is on.
    const etiqueta = await canvas.findByRole("combobox", { name: /Etiquetas/ });
    await userEvent.type(etiqueta, "Urgente");
    await page.findByRole("option", { name: "Crear «Urgente»" });
    await userEvent.keyboard("{Enter}");
    await expect(await canvas.findByRole("row", { name: "Urgente" })).toBeVisible();

    // The field of labels goes on offering the next one: it is left, as a person leaves it.
    await userEvent.tab();

    // A currency is chosen, never invented.
    const moneda = await canvas.findByRole("combobox", { name: /Moneda/ });
    await userEvent.type(moneda, "Guaraní");
    await waitFor(() =>
      expect(offered(page.getAllByRole("option"))).toEqual(["Buscar más…"]),
    );
  },
};

function LaCompra() {
  const [contacto, setContacto] = useState("");
  const [moneda, setMoneda] = useState("");
  const [puestas, setPuestas] = useState<readonly string[]>([]);
  return (
    <div className="grid max-w-md gap-3 p-6">
      <Field label="Contacto">
        <EntityPicker
          entity={contactos}
          criteria={["supplier_id", "=", "P-1"]}
          value={contacto}
          onChange={setContacto}
          browse={false}
        />
      </Field>
      <Field label="Etiquetas">
        <EntityTags entity={etiquetas} value={puestas} onChange={setPuestas} />
      </Field>
      <Field label="Moneda">
        <EntityPicker entity={monedas} value={moneda} onChange={setMoneda} browse={false} />
      </Field>
    </div>
  );
}
