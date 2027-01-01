import { memoryTransport, restOperations } from "@sincpro/client-framework";
import type { Criteria, Problem } from "@sincpro/criteria";
import {
  Action,
  defineList,
  EntityList,
  EntityPicker,
  GlobalContext,
  type ListScope,
  ListScopeProvider,
  useCollection,
  useCount,
} from "@sincpro/web-framework";
import { Button } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Ban, SlidersHorizontal } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { type Cuenta, cuentas, servidorCuentas } from "./support/cuentas";
import { metasOfTables } from "./support/entidad";
import { Escenario } from "./support/escenario";

const meta: Meta = {
  title: "Casos de uso/123 · Un plan de cuentas que se abre",
  parameters: {
    docs: {
      description: {
        component:
          "Las cuentas cuelgan unas de otras, igual que las ubicaciones de un almacén, las categorías de un catálogo o las partes de un ensamble. Una lista plana no dice dónde está cada una, y leer el árbol entero para dibujarlo es justo lo que no se hace con cincuenta mil filas. Con **`tree`** la lista muestra el primer nivel —contado, ordenado y paginado como cualquier lista— y **cada rama se le pide al servidor cuando se abre**, de a una página. **Buscar o filtrar la lee plana**, porque lo que se busca puede colgar de cualquier lado, y al limpiar vuelve como estaba. Agrupada o en otra cara se ve el conjunto entero, nunca el primer nivel como si fuera todo. Las filas de adentro son filas: se eligen, se abren y tienen sus acciones. Se declara en `useCollection(cuentas.collection, { tree })` o en la lista con nombre; `holds` es el campo del servidor que dice cuáles tienen algo debajo, y sin él todas ofrecen abrirse.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

const plan = defineList(cuentas, {
  id: "plan",
  title: "Plan de cuentas",
  columns: ["codigo", "nombre", "estado", "saldo"],
  tree: { parent: "padre_id", holds: "debajo" },
  groupable: ["estado"],
  views: ["table", "rows"],
});

/** Lo que se le preguntó al servidor, y si ahora contesta. */
const servicio = { preguntas: [] as string[], caido: false };
const NO_RESPONDE: Problem = {
  kind: "unavailable",
  reason: "SERVICE_UNAVAILABLE",
  detail: "El servicio de cuentas no contesta.",
  next_step: "retry_later",
  retryable: true,
  errors: [],
  extensions: {},
};

function Plan({ porPagina }: { porPagina?: number }) {
  const collection = useCollection(
    plan,
    porPagina === undefined ? {} : { pageSize: porPagina },
  );
  return (
    <EntityList entity={plan} collection={collection} selectable>
      <EntityList.RowActions>
        <Action
          id="desactivar"
          label="Desactivar"
          icon={Ban}
          command={cuentas.record.commands.desactivar}
          when={{ field: "estado", operator: "=", value: "activa" }}
        />
      </EntityList.RowActions>
    </EntityList>
  );
}

function Escena({ porPagina, children }: { porPagina?: number; children?: ReactNode }) {
  const servidor = useMemo(servidorCuentas, []);
  return (
    <Escenario
      tables={servidor.tables}
      handle={servidor.handle}
      entities={[cuentas]}
      latency={20}
      refuse={() => (servicio.caido ? NO_RESPONDE : undefined)}
      observe={(_route: string, criteria: Criteria) =>
        servicio.preguntas.push(JSON.stringify(criteria.selection ?? null))
      }
    >
      {children ?? <Plan porPagina={porPagina} />}
    </Escenario>
  );
}

const empezar = () => {
  servicio.preguntas.length = 0;
  servicio.caido = false;
};

/** Las filas de la tabla con su código, en el orden en que se ven. */
const filas = (canvasElement: HTMLElement) =>
  [...canvasElement.querySelectorAll<HTMLElement>("tbody tr")].flatMap((una) => {
    const codigo = /\d[\d.]*$/.exec(
      una.querySelectorAll("td")[1]?.innerText.trim() ?? "",
    )?.[0];
    return codigo === undefined ? [] : [{ codigo, una }];
  });
const codigos = (canvasElement: HTMLElement) =>
  filas(canvasElement).map(({ codigo }) => codigo);
const fila = (canvasElement: HTMLElement, codigo: string) =>
  filas(canvasElement).find((una) => una.codigo === codigo)?.una ?? null;
const flecha = (canvasElement: HTMLElement, codigo: string) =>
  fila(canvasElement, codigo)?.querySelector<HTMLElement>("[aria-expanded]") ?? null;
const veCodigos = (canvasElement: HTMLElement, esperados: string[]) =>
  waitFor(() => expect(codigos(canvasElement)).toEqual(esperados));

export const SeAbreEnSuLugar: Story = {
  beforeEach: empezar,
  render: () => <Escena />,
  play: async ({ canvasElement }) => {
    // El primer nivel, y nada más: una sola pregunta.
    await veCodigos(canvasElement, ["1", "2", "3"]);
    await expect(servicio.preguntas).toHaveLength(1);
    // Lo que no tiene nada debajo no ofrece abrirse.
    await expect(flecha(canvasElement, "3")).toBeNull();

    await userEvent.click(flecha(canvasElement, "1")!);
    await veCodigos(canvasElement, ["1", "1.1", "1.2", "2", "3"]);
    await userEvent.click(flecha(canvasElement, "1.1")!);
    await veCodigos(canvasElement, [
      "1",
      "1.1",
      "1.1.01",
      "1.1.02",
      "1.1.03",
      "1.2",
      "2",
      "3",
    ]);
    await expect(servicio.preguntas).toHaveLength(3);

    // Cerrar y volver a abrir no pregunta otra vez: está en la mano.
    await userEvent.click(flecha(canvasElement, "1")!);
    await veCodigos(canvasElement, ["1", "2", "3"]);
    await userEvent.click(flecha(canvasElement, "1")!);
    await veCodigos(canvasElement, [
      "1",
      "1.1",
      "1.1.01",
      "1.1.02",
      "1.1.03",
      "1.2",
      "2",
      "3",
    ]);
    await expect(servicio.preguntas).toHaveLength(3);
  },
};

export const UnaRamaLarga: Story = {
  beforeEach: empezar,
  render: () => <Escena />,
  play: async ({ canvasElement }) => {
    await veCodigos(canvasElement, ["1", "2", "3"]);
    for (const una of ["1", "1.1", "1.1.03"]) {
      await waitFor(() => expect(flecha(canvasElement, una)).not.toBeNull());
      await userEvent.click(flecha(canvasElement, una)!);
    }
    // Ciento veinte clientes: una página, y el resto cuando se pide.
    const mas = await within(canvasElement).findByRole("button", { name: /70/ });
    await expect(fila(canvasElement, "1.1.03.050")).not.toBeNull();
    await expect(fila(canvasElement, "1.1.03.051")).toBeNull();
    await userEvent.click(mas);
    await waitFor(() => expect(fila(canvasElement, "1.1.03.100")).not.toBeNull());
  },
};

export const BuscarLaLeePlana: Story = {
  beforeEach: empezar,
  render: () => <Escena />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await veCodigos(canvasElement, ["1", "2", "3"]);
    await userEvent.click(flecha(canvasElement, "1")!);
    await veCodigos(canvasElement, ["1", "1.1", "1.2", "2", "3"]);

    // «Muebles» cuelga dos niveles más abajo, y nadie abrió esa rama.
    const buscar = canvas.getByRole("combobox", { name: "Buscar" });
    await userEvent.type(buscar, "muebles");
    await userEvent.click(await canvas.findByRole("option", { name: /Cuenta.*muebles/i }));
    await veCodigos(canvasElement, ["1.2.01"]);
    await expect(flecha(canvasElement, "1.2.01")).toBeNull();

    // Sin la búsqueda vuelve el árbol, con lo que estaba abierto, sin preguntarlo de nuevo.
    const antes = servicio.preguntas.length;
    await userEvent.type(buscar, "{Backspace}{Backspace}");
    await veCodigos(canvasElement, ["1", "1.1", "1.2", "2", "3"]);
    await expect(servicio.preguntas.length - antes).toBeLessThanOrEqual(1);
  },
};

export const LoDeAdentroEsUnaFila: Story = {
  beforeEach: empezar,
  render: () => <Escena />,
  play: async ({ canvasElement }) => {
    await veCodigos(canvasElement, ["1", "2", "3"]);
    await userEvent.click(flecha(canvasElement, "2")!);
    await veCodigos(canvasElement, ["1", "2", "2.1", "3"]);
    // Su acción, sobre ella; y lo que cambió se lee en su lugar, con la rama abierta.
    const proveedores = () => within(fila(canvasElement, "2.1")!);
    await userEvent.click(proveedores().getByRole("button", { name: /Desactivar/ }));
    await waitFor(() => expect(proveedores().getByText("Inactiva")).toBeVisible());
    await expect(proveedores().queryByRole("button", { name: /Desactivar/ })).toBeNull();
    await expect(codigos(canvasElement)).toEqual(["1", "2", "2.1", "3"]);
    // Se elige como cualquiera, y nadie ofrece «los que coinciden»: serían los del primer nivel.
    await userEvent.click(proveedores().getByRole("checkbox"));
    const canvas = within(canvasElement);
    await expect(await canvas.findByText("elegido")).toBeVisible();
    await expect(canvas.queryByRole("button", { name: /coinciden/ })).toBeNull();
  },
};

/** Una acción que depende de algo de la pantalla: con la gestión cerrada, las cuentas de adentro
 *  no se ajustan. */
function PlanConGestion() {
  const [cerrada, setCerrada] = useState(false);
  const collection = useCollection(plan);
  return (
    <>
      <Button size="sm" role="ghost" onClick={() => setCerrada(true)}>
        Cerrar la gestión
      </Button>
      <EntityList entity={plan} collection={collection} selectable>
        <EntityList.RowActions>
          <Action
            id="ajustar"
            label="Ajustar"
            icon={SlidersHorizontal}
            run={() => undefined}
            when={(cuenta: Cuenta) => !(cerrada && cuenta.padre_id !== null)}
          />
        </EntityList.RowActions>
      </EntityList>
    </>
  );
}

export const SusAccionesSiguenALaPantalla: Story = {
  beforeEach: empezar,
  render: () => (
    <Escena>
      <PlanConGestion />
    </Escena>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await veCodigos(canvasElement, ["1", "2", "3"]);
    await userEvent.click(flecha(canvasElement, "2")!);
    await veCodigos(canvasElement, ["1", "2", "2.1", "3"]);
    await expect(canvas.getAllByRole("button", { name: /Ajustar/ })).toHaveLength(4);
    await userEvent.click(canvas.getByRole("button", { name: "Cerrar la gestión" }));
    await waitFor(() =>
      expect(canvas.getAllByRole("button", { name: /Ajustar/ })).toHaveLength(3),
    );
  },
};

export const LoAbiertoEnOtraPagina: Story = {
  beforeEach: empezar,
  render: () => <Escena porPagina={2} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await veCodigos(canvasElement, ["1", "2"]);
    await userEvent.click(flecha(canvasElement, "2")!);
    await veCodigos(canvasElement, ["1", "2", "2.1"]);
    await userEvent.click(canvas.getByRole("button", { name: "Página siguiente" }));
    await veCodigos(canvasElement, ["3"]);
    // Algo cambió mientras tanto: de vuelta, la rama no quedó esperando una respuesta de nadie.
    await userEvent.click(
      within(fila(canvasElement, "3")!).getByRole("button", { name: /Desactivar/ }),
    );
    await canvas.findByText("Inactiva");
    await userEvent.click(canvas.getByRole("button", { name: "Página anterior" }));
    await veCodigos(canvasElement, ["1", "2"]);
    await expect(flecha(canvasElement, "2")).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(flecha(canvasElement, "2")!);
    await veCodigos(canvasElement, ["1", "2", "2.1"]);
  },
};

export const LaRamaQueNoSePudoLeer: Story = {
  beforeEach: empezar,
  render: () => <Escena />,
  play: async ({ canvasElement }) => {
    await veCodigos(canvasElement, ["1", "2", "3"]);
    servicio.caido = true;
    await userEvent.click(flecha(canvasElement, "2")!);
    // Se dice por qué, y la rama queda cerrada: abrirla de nuevo es volver a pedirla.
    const canvas = within(canvasElement);
    await expect(await canvas.findByText(/no contesta/)).toBeVisible();
    await expect(flecha(canvasElement, "2")).toHaveAttribute("aria-expanded", "false");
    servicio.caido = false;
    await userEvent.click(flecha(canvasElement, "2")!);
    await veCodigos(canvasElement, ["1", "2", "2.1", "3"]);
    await expect(canvas.queryByText(/no contesta/)).toBeNull();
  },
};

export const EnOtraCaraEstaTodo: Story = {
  beforeEach: empezar,
  render: () => <Escena />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await veCodigos(canvasElement, ["1", "2", "3"]);
    // Como filas no hay árbol: están todas, no las tres de arriba.
    await userEvent.click(canvas.getByLabelText("Filas"));
    await expect(await canvas.findByText("Caja")).toBeVisible();
    await expect(canvas.getByText(/130/)).toBeVisible();
    await userEvent.click(canvas.getByLabelText("Tabla"));
    await veCodigos(canvasElement, ["1", "2", "3"]);
  },
};

/** Lo que se eligió y lo que estaba abierto, después de mirar otra cosa. */
export const VuelveComoEstaba: Story = {
  beforeEach: empezar,
  render: () => <Escena />,
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);
    await veCodigos(canvasElement, ["1", "2", "3"]);
    await userEvent.click(flecha(canvasElement, "1")!);
    await veCodigos(canvasElement, ["1", "1.1", "1.2", "2", "3"]);
    await step("lo elegido, en otra cara", async () => {
      await userEvent.click(
        within(fila(canvasElement, "1.2")!).getByRole("checkbox", { name: /1\.2|Elegir/ }),
      );
      await canvas.findByText("elegido");
      await userEvent.click(canvas.getByLabelText("Filas"));
      await expect(await canvas.findByText("Caja")).toBeVisible();
      await expect(canvas.getByText("elegido")).toBeVisible();
      await userEvent.click(canvas.getByLabelText("Tabla"));
      await veCodigos(canvasElement, ["1", "1.1", "1.2", "2", "3"]);
      const elegida = within(fila(canvasElement, "1.2")!).getByRole("checkbox");
      await expect(elegida).toBeChecked();
      await userEvent.click(elegida);
      await waitFor(() => expect(canvas.queryByText("elegido")).toBeNull());
    });
    await step("lo abierto, aunque se haya escrito mientras se buscaba", async () => {
      const buscar = canvas.getByRole("combobox", { name: "Buscar" });
      await userEvent.type(buscar, "muebles");
      await userEvent.click(await canvas.findByRole("option", { name: /Cuenta.*muebles/i }));
      await veCodigos(canvasElement, ["1.2.01"]);
      await userEvent.click(
        within(fila(canvasElement, "1.2.01")!).getByRole("button", { name: /Desactivar/ }),
      );
      await canvas.findByText("Inactiva");
      await userEvent.type(buscar, "{Backspace}{Backspace}");
      await veCodigos(canvasElement, ["1", "1.1", "1.2", "2", "3"]);
    });
  },
};

/** En otra cara, agrupar y desagrupar: sigue estando el conjunto entero. */
export const DesagruparEnOtraCara: Story = {
  beforeEach: empezar,
  render: () => <Escena />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const pagina = within(canvasElement.ownerDocument.body);
    await veCodigos(canvasElement, ["1", "2", "3"]);
    await userEvent.click(canvas.getByLabelText("Filas"));
    await expect(await canvas.findByText("Caja")).toBeVisible();
    await userEvent.click(
      canvas.getByRole("button", { name: /^Filtrar, agrupar y favoritos/ }),
    );
    await userEvent.click(await pagina.findByRole("button", { name: /^Estado/ }));
    await userEvent.keyboard("{Escape}");
    await expect(await canvas.findByText("1 grupo · 130 registros")).toBeVisible();
    const buscar = canvas.getByRole("combobox", { name: "Buscar" });
    await userEvent.type(buscar, "{Backspace}{Backspace}");
    await expect(await canvas.findByText("Caja")).toBeVisible();
    await expect(canvas.getByText(/130/)).toBeVisible();
  },
};

/** Lo que la pantalla deja ver, cuántas hay en total, y cuál se elige: nada de eso es «el primer
 *  nivel». */
function RecorteContarYElegir() {
  const [plana, setPlana] = useState(false);
  const todas = useCount(plan);
  const [elegida, setElegida] = useState("");
  const collection = useCollection(plan, plana ? { tree: false } : {});
  return (
    <div className="flex flex-col gap-4">
      <p>Hay {todas?.value ?? "…"} cuentas en total</p>
      <EntityPicker
        entity={plan}
        value={elegida}
        onChange={(id) => setElegida(id ?? "")}
        aria-label="Cuenta"
      />
      <Button size="sm" onClick={() => setPlana(true)}>
        Verla plana
      </Button>
      <EntityList entity={plan} collection={collection} selectable />
    </div>
  );
}

export const ContarYElegir: Story = {
  beforeEach: empezar,
  render: () => (
    <Escena>
      <RecorteContarYElegir />
    </Escena>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByText("Hay 130 cuentas en total")).toBeVisible();
    await veCodigos(canvasElement, ["1", "2", "3"]);
    // Se elige una que cuelga de otras dos.
    await userEvent.click(canvas.getByRole("combobox", { name: "Cuenta" }));
    const pagina = within(canvasElement.ownerDocument.body);
    await expect(await pagina.findByRole("option", { name: /Caja/ })).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    await userEvent.click(canvas.getByRole("button", { name: "Verla plana" }));
    await waitFor(() => expect(codigos(canvasElement)).toHaveLength(50));
  },
};

const SOLO_DOS: ListScope = {
  key: cuentas.key,
  selection: { field: "nombre", operator: "in", value: ["Muebles", "Bancos"] },
};

/** Un selector abre esta lista con su recorte. Lo que deja puede colgar de una que no deja: se
 *  lee plana, o nadie lo encontraría. */
export const BajoElRecorteDeUnSelector: Story = {
  beforeEach: empezar,
  render: () => (
    <Escena>
      <ListScopeProvider value={SOLO_DOS}>
        <Plan />
      </ListScopeProvider>
    </Escena>
  ),
  play: async ({ canvasElement }) => {
    await veCodigos(canvasElement, ["1.1.02", "1.2.01"]);
  },
};

/** Una acción de la aplicación que escribe por su cuenta, sin que nadie lo avise. */
function PlanConRenombrar({ filas: rows }: { filas: Cuenta[] }) {
  const collection = useCollection(plan);
  return (
    <EntityList entity={plan} collection={collection} selectable>
      <EntityList.RowActions>
        <Action
          id="cerrar"
          label="Cerrar"
          icon={Ban}
          run={(cuenta: Cuenta) => {
            const una = rows.find((row) => row.id === cuenta.id);
            if (una !== undefined) una.estado = "inactiva";
          }}
        />
      </EntityList.RowActions>
    </EntityList>
  );
}

function EscenaConRenombrar() {
  const servidor = useMemo(servidorCuentas, []);
  return (
    <Escenario tables={servidor.tables} handle={servidor.handle} entities={[cuentas]}>
      <PlanConRenombrar filas={servidor.tables["/cuentas"].rows as Cuenta[]} />
    </Escenario>
  );
}

export const DespuesDeSuAccionSeLeeLaRama: Story = {
  beforeEach: empezar,
  render: () => <EscenaConRenombrar />,
  play: async ({ canvasElement }) => {
    await veCodigos(canvasElement, ["1", "2", "3"]);
    await userEvent.click(flecha(canvasElement, "2")!);
    await veCodigos(canvasElement, ["1", "2", "2.1", "3"]);
    const proveedores = () => within(fila(canvasElement, "2.1")!);
    await userEvent.click(proveedores().getByRole("button", { name: /Cerrar/ }));
    await waitFor(() => expect(proveedores().getByText("Inactiva")).toBeVisible());
  },
};

/** Lo que se le pidió exportar al servicio. */
const exportado: string[] = [];
function PlanQueSeExporta() {
  const { operations, metas } = useMemo(() => {
    const { tables } = servidorCuentas();
    const base = memoryTransport(tables, { latency: 20 });
    const transport = Object.assign(Object.create(Object.getPrototypeOf(base)), base, {
      download: (route: string) => {
        exportado.push(decodeURIComponent(route));
        return Promise.reject(new Error("Hasta acá llega la prueba."));
      },
    }) as typeof base;
    return { operations: restOperations(transport), metas: metasOfTables(tables) };
  }, []);
  return (
    <GlobalContext operations={operations} metas={metas} entities={[cuentas]}>
      <Plan />
    </GlobalContext>
  );
}

/** Se exporta el plan entero, no las tres cuentas con que se abre. */
export const SeExportaEntero: Story = {
  beforeEach: () => {
    exportado.length = 0;
  },
  render: () => <PlanQueSeExporta />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await veCodigos(canvasElement, ["1", "2", "3"]);
    await userEvent.click(await canvas.findByRole("button", { name: /más/i }));
    await userEvent.click(
      await within(canvasElement.ownerDocument.body).findByRole("menuitem", {
        name: "Exportar",
      }),
    );
    await waitFor(() => expect(exportado).toHaveLength(1));
    await expect(exportado[0]).not.toContain("padre_id");
  },
};
