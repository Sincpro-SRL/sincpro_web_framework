import { memoryTransport, restOperations } from "@sincpro/client-framework";
import {
  Action,
  type DockedAction,
  EntityList,
  entityView,
  type ListSelection,
  RecordScreen,
  useActions,
  useActionSubject,
  useActionWindow,
  useCollection,
  UserWorkspace,
} from "@sincpro/web-framework";
import { Button, RowActions } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
  Check,
  Eye,
  LayoutGrid,
  ListEnd,
  ListStart,
  StickyNote,
  Upload,
  XCircle,
} from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { Escenario } from "./support/escenario";
import { servidorVentas } from "./support/servidor";
import { clienteMeta, clientes, type Factura, facturaMeta, facturas } from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/92 · Una acción es un componente",
  parameters: {
    docs: {
      description: {
        component:
          "Una acción se escribe como **componente** donde se ofrece: `<Action>` dentro de `EntityList.RowActions` (actúa sobre la fila), `EntityList.SelectionActions` (sobre lo elegido), `EntityList.Actions` (desde la barra) o `RecordScreen.Actions` (sobre el registro). El mismo componente en todos lados: el lugar dice qué recibe `run`, `when` y `disabled`.\n\nComo es un componente, se envuelve en uno de la aplicación — con sus hooks —, se escribe bajo una condición y toma el lugar en que se escribió. La pantalla lo junta como datos para web-ui (dos a la vista y el resto en «⋯», el dock, la píldora), lo corre con un solo ejecutor — ocupado y rechazado **por acción y por fila** — y dibuja su única ventana: lo que pregunta, lo que haría, un rechazo, o la ventana propia de la aplicación (`useActionSubject`, `useActionWindow`).\n\nEscrito solo, suma a la pantalla por defecto en lugar de reemplazarla. `EntityList.Metrics` pone las cifras de la lista, contadas por el servidor sobre su búsqueda y, al tocarlas, la acotan; `EntityList.Column` dibuja una celda con un componente.",
      },
    },
  },
};

export default meta;
type Story = StoryObj;

const BORRADOR = { field: "state", operator: "=", value: "draft" } as const;

const filas = (root: HTMLElement) => [...root.querySelectorAll("tbody tr")] as HTMLElement[];
const filaDe = (root: HTMLElement, number: string) =>
  filas(root).find((tr) => tr.textContent?.includes(number));
const numeroDe = (fila: HTMLElement) => fila.textContent!.match(/F-2026-\d{4}/)![0];

function conServidor(preparar?: (servidor: ReturnType<typeof servidorVentas>) => void) {
  const servidor = servidorVentas();
  preparar?.(servidor);
  return {
    servidor,
    decorators: [
      (Story: () => React.JSX.Element) => (
        <Escenario tables={servidor.tables} handle={servidor.handle} latency={40}>
          <Story />
        </Escenario>
      ),
    ],
  };
}

/** The application's own action: a component with its own state, wrapping `<Action>`. */
function Anotar() {
  const [veces, setVeces] = useState(0);
  return (
    <Action<Factura>
      id="anotar"
      label={`Anotar (${veces})`}
      icon={StickyNote}
      run={async () => {
        setVeces((antes) => antes + 1);
        return null;
      }}
    />
  );
}

function FacturasConAcciones() {
  const collection = useCollection(facturas.collection, { pageSize: 20 });
  return (
    <EntityList
      entity={facturas}
      collection={collection}
      columns={["number", "customer", "state", "amount_total"]}
    >
      <EntityList.RowActions>
        <Action<Factura>
          id="confirmar"
          label="Confirmar"
          icon={Check}
          command={facturas.record.commands.confirmar}
          when={BORRADOR}
        />
        <Anotar />
      </EntityList.RowActions>
    </EntityList>
  );
}

const confirmar = conServidor();

export const AccionesDeFilaComoComponentes: Story = {
  render: () => <FacturasConAcciones />,
  decorators: confirmar.decorators,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("1–20");
    // Written alone, the row's actions ADD to the default list: the bar is still there.
    await expect(canvas.getByRole("combobox", { name: "Buscar" })).toBeInTheDocument();
    const borrador = await waitFor(() => {
      const fila = filas(canvasElement).find((tr) => tr.textContent?.includes("Borrador"));
      expect(fila).toBeDefined();
      expect(within(fila!).getByRole("button", { name: "Confirmar" })).toBeInTheDocument();
      return fila!;
    });
    const publicada = filas(canvasElement).find((tr) =>
      tr.textContent?.includes("Publicada"),
    )!;
    // `when` over the row, read with the model: «Confirmar» on drafts only.
    await expect(within(publicada).queryByRole("button", { name: "Confirmar" })).toBeNull();
    // The application's own component, with its state: its words follow it on every row.
    await userEvent.click(within(publicada).getByRole("button", { name: "Anotar (0)" }));
    await waitFor(() =>
      expect(
        within(borrador).getByRole("button", { name: "Anotar (1)" }),
      ).toBeInTheDocument(),
    );
    // The entity's Command, on the row, with its idempotency key; the list reads again.
    const number = numeroDe(borrador);
    await userEvent.click(within(borrador).getByRole("button", { name: "Confirmar" }));
    await waitFor(() =>
      expect(filaDe(canvasElement, number)?.textContent).toContain("Publicada"),
    );
    await expect(
      within(filaDe(canvasElement, number)!).queryByRole("button", { name: "Confirmar" }),
    ).toBeNull();
  },
};

/** A list written with rows alone — a narrow panel: the row's actions at each row's end. */
function FacturasEnFilas() {
  const collection = useCollection(facturas.collection, { pageSize: 20 });
  return (
    <EntityList
      entity={facturas}
      collection={collection}
      columns={["number", "customer", "state"]}
    >
      <EntityList.Bar />
      <EntityList.Rows />
      <EntityList.RowActions>
        <Action<Factura>
          id="confirmar"
          label="Confirmar"
          icon={Check}
          command={facturas.record.commands.confirmar}
          when={BORRADOR}
        />
      </EntityList.RowActions>
    </EntityList>
  );
}

const enFilas = conServidor();

/** **En filas, las mismas acciones.** Las de la fila son del conjunto, no de la tabla: una lista
 *  escrita sólo con filas — un panel angosto, el teléfono — las dibuja al final de cada una. */
export const EnFilasLasMismasAcciones: Story = {
  render: () => <FacturasEnFilas />,
  decorators: enFilas.decorators,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("1–20");
    const deFilas = () => [
      ...canvasElement.querySelectorAll<HTMLElement>('[data-slot="row"]'),
    ];
    const borrador = await waitFor(() => {
      const fila = deFilas().find((f) => f.textContent?.includes("Borrador"));
      expect(fila).toBeDefined();
      expect(within(fila!).getByRole("button", { name: "Confirmar" })).toBeInTheDocument();
      return fila!;
    });
    const number = numeroDe(borrador);
    // `when` still reads the row: none on a posted one.
    const publicada = deFilas().find((f) => f.textContent?.includes("Publicada"))!;
    await expect(within(publicada).queryByRole("button", { name: "Confirmar" })).toBeNull();
    // A press runs the Command — it does not open the row — and the list reads again.
    await userEvent.click(within(borrador).getByRole("button", { name: "Confirmar" }));
    await waitFor(() => {
      const fila = deFilas().find((f) => f.textContent?.includes(number));
      expect(fila?.textContent).toContain("Publicada");
    });
  },
};

/** Someone confirms every draft right after the list was read. */
let antes: (() => void) | undefined;
const alguienConfirma = conServidor((servidor) => {
  antes = () =>
    servidor.tables["/facturas"].rows
      .filter((f) => f.state === "draft")
      .forEach((f) => Object.assign(f, { state: "posted" }));
});

export const UnRechazoSeLeeEnSuVentana: Story = {
  render: () => <FacturasConAcciones />,
  decorators: alguienConfirma.decorators,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("1–20");
    const borrador = await waitFor(() => {
      const fila = filas(canvasElement).find((tr) => tr.textContent?.includes("Borrador"));
      expect(within(fila!).getByRole("button", { name: "Confirmar" })).toBeInTheDocument();
      return fila!;
    });
    antes?.();
    await userEvent.click(within(borrador).getByRole("button", { name: "Confirmar" }));
    // Refused: the window says why, in the server's words — never a silent row.
    const ventana = await within(document.body).findByRole("dialog");
    // A window animates in: wait for it to be seen, never ask once.
    await waitFor(() =>
      expect(within(ventana).getByText("La operación fue rechazada")).toBeVisible(),
    );
    await expect(within(ventana).getByText(/^Ya está confirmada/)).toBeVisible();
  },
};

/** A window of the application's own: it reads the row it was opened on, and ends as done. */
function Nota() {
  const factura = useActionSubject<Factura>();
  const ventana = useActionWindow();
  return (
    <div className="flex flex-col gap-3">
      <p className="text-ink">Nota para {factura.number}</p>
      <Button role="primary" size="sm" onClick={() => ventana.done("guardada")}>
        Guardar nota
      </Button>
    </div>
  );
}

function FacturasConNota({ alTerminar }: { alTerminar: (n: string) => void }) {
  const collection = useCollection(facturas.collection, { pageSize: 20 });
  return (
    <EntityList
      entity={facturas}
      collection={collection}
      columns={["number", "customer", "state"]}
    >
      <EntityList.RowActions>
        <Action<Factura>
          id="nota"
          label="Nota…"
          icon={StickyNote}
          onDone={(_respuesta, factura) => alTerminar(factura.number)}
        >
          <Nota />
        </Action>
      </EntityList.RowActions>
    </EntityList>
  );
}

function ConNota() {
  const [hecha, setHecha] = useState("");
  return (
    <div className="flex flex-col gap-2">
      <p className="text-meta">Última nota: {hecha || "ninguna"}</p>
      <FacturasConNota alTerminar={setHecha} />
    </div>
  );
}

export const UnaAccionConSuVentanaPropia: Story = {
  render: () => <ConNota />,
  decorators: conServidor().decorators,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("1–20");
    const fila = await waitFor(() => {
      const primera = filas(canvasElement)[0];
      expect(within(primera!).getByRole("button", { name: "Nota…" })).toBeInTheDocument();
      return primera!;
    });
    const number = numeroDe(fila);
    await userEvent.click(within(fila).getByRole("button", { name: "Nota…" }));
    // Titled by the label without its «…»; inside, the row it was opened on.
    const ventana = await within(document.body).findByRole("dialog", { name: "Nota" });
    await waitFor(() =>
      expect(within(ventana).getByText(`Nota para ${number}`)).toBeVisible(),
    );
    await userEvent.click(within(ventana).getByRole("button", { name: "Guardar nota" }));
    await waitFor(() => expect(within(document.body).queryByRole("dialog")).toBeNull());
    await expect(canvas.getByText(`Última nota: ${number}`)).toBeVisible();
  },
};

/** A condition is React's: the action written under it takes its written place. */
function Ordenadas() {
  const [revisar, setRevisar] = useState(false);
  const collection = useCollection(facturas.collection, { pageSize: 20 });
  return (
    <div className="flex flex-col gap-2">
      <Button role="secondary" size="sm" onClick={() => setRevisar((antes) => !antes)}>
        Ofrecer «Revisar»
      </Button>
      <EntityList entity={facturas} collection={collection} columns={["number", "state"]}>
        <EntityList.RowActions>
          <Action<Factura>
            id="primera"
            label="Primera"
            icon={ListStart}
            run={async () => null}
          />
          {revisar ? (
            <Action<Factura> id="revisar" label="Revisar" icon={Eye} run={async () => null} />
          ) : null}
          <Action<Factura> id="ultima" label="Última" icon={ListEnd} run={async () => null} />
        </EntityList.RowActions>
      </EntityList>
    </div>
  );
}

/** The row's actions found by name, in the order the document has them. */
const nombresEn = (fila: HTMLElement) =>
  ["Primera", "Revisar", "Última"]
    .flatMap((nombre) => {
      const boton = within(fila).queryByRole("button", { name: nombre });
      return boton === null ? [] : [{ nombre, boton }];
    })
    .sort((uno, otro) =>
      uno.boton.compareDocumentPosition(otro.boton) & Node.DOCUMENT_POSITION_FOLLOWING
        ? -1
        : 1,
    )
    .map((uno) => uno.nombre);

/** What a figure of the list says: its count and its label, read together. */
const figura = (root: HTMLElement, etiqueta: string) =>
  within(root)
    .getAllByText(etiqueta)
    .map((el) => el.parentElement?.textContent ?? "")
    .find((texto) => texto !== etiqueta && texto.endsWith(etiqueta));

export const UnaAccionCondicionalTomaSuLugar: Story = {
  render: () => <Ordenadas />,
  decorators: conServidor().decorators,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("1–20");
    await waitFor(() =>
      expect(nombresEn(filas(canvasElement)[0]!)).toEqual(["Primera", "Última"]),
    );
    await userEvent.click(canvas.getByRole("button", { name: "Ofrecer «Revisar»" }));
    // Mounted later, drawn where it was written — between the two, not at the end.
    await waitFor(() =>
      expect(nombresEn(filas(canvasElement)[0]!)).toEqual(["Primera", "Revisar", "Última"]),
    );
  },
};

const cifras = conServidor();

function FacturasConCifras() {
  const collection = useCollection(facturas.collection, { pageSize: 20 });
  return (
    <EntityList
      entity={facturas}
      collection={collection}
      columns={["number", "customer", "state"]}
    >
      <EntityList.Metrics>
        <EntityList.Metric label="Facturas" />
        <EntityList.Metric label="Borradores" tone="info" where={BORRADOR} />
      </EntityList.Metrics>
    </EntityList>
  );
}

export const CifrasQueAcotanLaLista: Story = {
  render: () => <FacturasConCifras />,
  decorators: cifras.decorators,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const borradores = cifras.servidor.tables["/facturas"].rows.filter(
      (f) => f.state === "draft",
    ).length;
    const todas = cifras.servidor.tables["/facturas"].rows.length;
    await canvas.findByText("1–20");
    // Counted by the server over the list's question.
    await waitFor(() =>
      expect(figura(canvasElement, "Borradores")).toBe(`${borradores}Borradores`),
    );
    await waitFor(() => expect(figura(canvasElement, "Facturas")).toBe(`${todas}Facturas`));
    const boton = canvas.getByRole("button", { name: /Borradores/ });
    // Pressed, it narrows the list to what it counts; the other figure still says the whole.
    await userEvent.click(boton);
    await waitFor(() => {
      const leidas = filas(canvasElement);
      expect(leidas.length).toBe(Math.min(borradores, 20));
      expect(leidas.every((tr) => tr.textContent?.includes("Borrador"))).toBe(true);
    });
    await expect(figura(canvasElement, "Facturas")).toBe(`${todas}Facturas`);
    // Again, it lets go.
    await userEvent.click(boton);
    await waitFor(() =>
      expect(filas(canvasElement).some((tr) => !tr.textContent?.includes("Borrador"))).toBe(
        true,
      ),
    );
  },
};

/** A cell drawn by a component written once: no memo. */
function CeldaCliente({ row }: { row: Factura }) {
  return <span className="text-ink">Cliente: {row.customer_name}</span>;
}

export const UnaCeldaEsUnComponente: Story = {
  render: () => {
    function Lista() {
      const collection = useCollection(facturas.collection, { pageSize: 20 });
      return (
        <EntityList
          entity={facturas}
          collection={collection}
          columns={["number", "customer_name", "state"]}
        >
          <EntityList.Column name="customer_name" cell={CeldaCliente} />
        </EntityList>
      );
    }
    return <Lista />;
  },
  decorators: conServidor().decorators,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("1–20");
    await waitFor(async () =>
      expect((await canvas.findAllByText(/^Cliente: /)).length).toBeGreaterThan(0),
    );
  },
};

function Tarjetas() {
  const collection = useCollection(facturas.collection, { pageSize: 20 });
  return (
    <EntityList
      entity={facturas}
      collection={collection}
      views={["tarjetas"]}
      faces={[
        {
          id: "tarjetas",
          label: "Tarjetas",
          icon: LayoutGrid,
          render: (set) => (
            <ul className="flex flex-col gap-2 p-4">
              {set.items.map((factura) => (
                <li key={factura.number} data-factura={factura.number} className="flex gap-2">
                  <span>
                    {factura.number} · {factura.state}
                  </span>
                  {set.actionsOf(factura).map((accion) => (
                    <Button
                      key={accion.id}
                      size="sm"
                      role="secondary"
                      disabled={accion.disabled === true}
                      onClick={accion.onSelect}
                    >
                      {accion.label}
                    </Button>
                  ))}
                </li>
              ))}
            </ul>
          ),
        },
      ]}
    >
      <EntityList.RowActions>
        <Action<Factura>
          id="confirmar"
          label="Confirmar"
          icon={Check}
          command={facturas.record.commands.confirmar}
          when={BORRADOR}
        />
      </EntityList.RowActions>
    </EntityList>
  );
}

export const UnaCaraPropiaRecibeLasAcciones: Story = {
  render: () => <Tarjetas />,
  decorators: conServidor().decorators,
  play: async ({ canvasElement }) => {
    const tarjetas = () =>
      [...canvasElement.querySelectorAll("li[data-factura]")] as HTMLElement[];
    await waitFor(() => expect(tarjetas().length).toBeGreaterThan(0));
    const borrador = await waitFor(() => {
      const una = tarjetas().find((li) => li.textContent?.includes("draft"));
      expect(within(una!).getByRole("button", { name: "Confirmar" })).toBeInTheDocument();
      return una!;
    });
    const publicada = tarjetas().find((li) => li.textContent?.includes("posted"))!;
    await expect(within(publicada).queryByRole("button", { name: "Confirmar" })).toBeNull();
    const number = borrador.getAttribute("data-factura")!;
    await userEvent.click(within(borrador).getByRole("button", { name: "Confirmar" }));
    await waitFor(() =>
      expect(
        canvasElement.querySelector(`li[data-factura="${number}"]`)?.textContent,
      ).toContain("posted"),
    );
  },
};

function Elegidas() {
  const [anuladas, setAnuladas] = useState<number | null>(null);
  const collection = useCollection(facturas.collection, { pageSize: 20 });
  return (
    <div className="flex flex-col gap-2">
      <p className="text-meta">Anuladas: {anuladas ?? "ninguna"}</p>
      <EntityList entity={facturas} collection={collection} columns={["number", "state"]}>
        <EntityList.SelectionActions>
          <Action<ListSelection<Factura>>
            id="anular"
            label={(elegidas) => `Anular (${elegidas.size ?? "todas"})`}
            icon={XCircle}
            run={async (elegidas) => {
              setAnuladas(elegidas.size);
              return null;
            }}
          />
        </EntityList.SelectionActions>
      </EntityList>
    </div>
  );
}

export const AccionesSobreLasElegidas: Story = {
  render: () => <Elegidas />,
  decorators: conServidor().decorators,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("1–20");
    // Writing one makes the rows choosable.
    const boxes = await canvas.findAllByRole("checkbox");
    await userEvent.click(boxes[1]!);
    await userEvent.click(boxes[2]!);
    // Its words are of what is chosen; it runs on the selection.
    await userEvent.click(await canvas.findByRole("button", { name: "Anular (2)" }));
    await expect(await canvas.findByText("Anuladas: 2")).toBeVisible();
  },
};

/** The bar's actions: one with a window of its own, and one given as data with its window. */
function Importar() {
  const ventana = useActionWindow();
  return (
    <Button role="primary" size="sm" onClick={() => ventana.close()}>
      Listo
    </Button>
  );
}

function ConBarra() {
  const collection = useCollection(facturas.collection, { pageSize: 20 });
  const [abierta, setAbierta] = useState(false);
  // What `useServiceAction` returns: an action and its window — the list draws the window now.
  const exportar: DockedAction = {
    action: { id: "exportar", label: "Exportar a mano", onSelect: () => setAbierta(true) },
    dialog: abierta ? <p className="text-ink">Ventana de exportar</p> : null,
  };
  return (
    <EntityList
      entity={facturas}
      collection={collection}
      columns={["number", "state"]}
      actions={[exportar]}
    >
      <EntityList.Actions>
        <Action id="importar" label="Importar…" icon={Upload}>
          <Importar />
        </Action>
      </EntityList.Actions>
    </EntityList>
  );
}

export const AccionesDeLaBarra: Story = {
  render: () => <ConBarra />,
  decorators: conServidor().decorators,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("1–20");
    // Written alone, `EntityList.Actions` keeps the default list.
    await expect(canvas.getByRole("combobox", { name: "Buscar" })).toBeInTheDocument();
    await userEvent.click(await canvas.findByRole("button", { name: "Importar…" }));
    const ventana = await within(document.body).findByRole("dialog", { name: "Importar" });
    await userEvent.click(within(ventana).getByRole("button", { name: "Listo" }));
    await waitFor(() => expect(within(document.body).queryByRole("dialog")).toBeNull());
    await userEvent.click(canvas.getByRole("button", { name: "Exportar a mano" }));
    await expect(await canvas.findByText("Ventana de exportar")).toBeVisible();
  },
};

/** What the chosen rows start may bring its own window too: the list draws it. */
function ConVentanaSobreLoElegido() {
  const collection = useCollection(facturas.collection, { pageSize: 20 });
  const [abierta, setAbierta] = useState(false);
  return (
    <EntityList
      entity={facturas}
      collection={collection}
      columns={["number", "state"]}
      selectionActions={(elegidas): DockedAction[] => [
        {
          action: {
            id: "archivar",
            label: `Archivar (${elegidas.size})`,
            onSelect: () => setAbierta(true),
          },
          dialog: abierta ? <p className="text-ink">Se archivan {elegidas.size}</p> : null,
        },
      ]}
    />
  );
}

export const LoElegidoConSuVentana: Story = {
  render: () => <ConVentanaSobreLoElegido />,
  decorators: conServidor().decorators,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("1–20");
    const boxes = await canvas.findAllByRole("checkbox");
    await userEvent.click(boxes[1]!);
    await userEvent.click(boxes[2]!);
    await userEvent.click(await canvas.findByRole("button", { name: "Archivar (2)" }));
    await expect(await canvas.findByText("Se archivan 2")).toBeVisible();
  },
};

/** The record's actions: on the record, beside the default screen. */
function FacturaConAcciones() {
  return (
    <RecordScreen entity={facturas}>
      <RecordScreen.Actions>
        <Action<Factura>
          id="confirmar"
          label="Confirmar"
          icon={Check}
          primary
          command={facturas.record.commands.confirmar}
          when={(factura) => factura.state === "draft"}
        />
      </RecordScreen.Actions>
    </RecordScreen>
  );
}

function App() {
  const transport = useMemo(() => {
    const servidor = servidorVentas();
    return memoryTransport(servidor.tables, { latency: 40, handle: servidor.handle });
  }, []);
  const operations = useMemo(() => restOperations(transport), [transport]);
  const views = useMemo(
    () => [
      entityView(facturas, {
        operations,
        name: "Facturas",
        record: FacturaConAcciones,
      }),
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
        start={facturas.ref()}
        metas={{ [facturas.key]: facturaMeta, [clientes.key]: clienteMeta }}
      />
    </div>
  );
}

export const AccionesDelRegistro: Story = {
  render: () => <App />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("1–50");
    const borrador = filas(canvasElement).find((tr) => tr.textContent?.includes("Borrador"))!;
    await userEvent.click(within(borrador).getByText(numeroDe(borrador)));
    // The default screen is there — its fields — and the written action beside it.
    await expect(await canvas.findByRole("textbox", { name: "Nota" })).toBeVisible();
    await userEvent.click(await canvas.findByRole("button", { name: "Confirmar" }));
    // The record is read again: posted, and nothing to confirm any more.
    await waitFor(() =>
      expect(canvas.queryByRole("button", { name: "Confirmar" })).toBeNull(),
    );
  },
};

/** A list of the application's own — not an `EntityList` — that offers `<Action>`s. */
function BorradoresPropios({
  children,
  alCorrer,
}: {
  children?: ReactNode;
  alCorrer?: () => void;
}) {
  const collection = useCollection(facturas.collection, {
    pageSize: 5,
    criteria: { selection: BORRADOR },
  });
  const acciones = useActions<Factura>({
    name: "BorradoresPropios",
    children,
    subjects: collection.rows,
    keyOf: (f) => f.number,
    definition: facturas.record,
    afterRun: () => {
      collection.reload();
      alCorrer?.();
    },
  });
  return (
    <>
      <ul aria-label="Borradores">
        {collection.rows.map((f) => (
          <li key={f.number} className="flex items-center gap-3">
            <span>{f.number}</span>
            <RowActions actions={acciones.rowActionsOf(f)} />
          </li>
        ))}
      </ul>
      {acciones.drawn}
    </>
  );
}

export const UnaListaPropiaOfreceAcciones: Story = {
  render: () => (
    <BorradoresPropios>
      <Action<Factura>
        id="confirmar"
        label="Confirmar"
        icon={Check}
        command={facturas.record.commands.confirmar}
      />
    </BorradoresPropios>
  ),
  decorators: conServidor().decorators,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const lista = await canvas.findByRole("list", { name: "Borradores" });
    const primero = await waitFor(() => {
      const li = within(lista).getAllByRole("listitem")[0];
      expect(li).toBeDefined();
      return li!;
    });
    const numero = primero.textContent!.match(/F-2026-\d{4}/)![0];
    // The entity's Command, run by the framework on the line: the list reads again without it.
    await userEvent.click(within(primero).getByRole("button", { name: "Confirmar" }));
    await waitFor(() => expect(within(lista).queryByText(numero)).toBeNull());
  },
};

/** **Corre una vez, avisa una vez.** Lo que la lista propia hace después de una acción —leer de
 *  nuevo, avisar— ocurre una sola vez, también cuando la acción pidió algo en su ventana. */
export const LoQuePreguntaAvisaUnaVez: Story = {
  render: () => {
    function Pantalla() {
      const [veces, setVeces] = useState(0);
      return (
        <>
          <p>Avisos: {veces}</p>
          <BorradoresPropios alCorrer={() => setVeces((antes) => antes + 1)}>
            <Action<Factura>
              id="observar"
              label="Observar…"
              icon={StickyNote}
              ask={[{ name: "motivo", label: "Motivo", required: true }]}
              run={async () => null}
            />
          </BorradoresPropios>
        </>
      );
    }
    return <Pantalla />;
  },
  decorators: conServidor().decorators,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const [observar] = await canvas.findAllByRole("button", { name: "Observar…" });
    await userEvent.click(observar!);
    const ventana = await within(document.body).findByRole("dialog", { name: "Observar" });
    await userEvent.type(
      within(ventana).getByRole("textbox", { name: /Motivo/ }),
      "Falta el NIT",
    );
    await userEvent.click(within(ventana).getByRole("button", { name: "Confirmar" }));
    await waitFor(() => expect(within(document.body).queryByRole("dialog")).toBeNull());
    await expect(canvas.getByText("Avisos: 1")).toBeVisible();
  },
};
