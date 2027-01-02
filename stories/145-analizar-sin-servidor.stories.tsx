import {
  defineCollection,
  defineMeta,
  field,
  type RecordOf,
} from "@sincpro/client-framework";
import {
  calculated,
  growthOf,
  readEveryRow,
  shareOf,
} from "@sincpro/client-framework/collections";
import { cachedSource, fromLoader, fromWorker } from "@sincpro/client-framework/sources";
import { measure } from "@sincpro/criteria";
import {
  CollectionList,
  Dashboard,
  GlobalContext,
  type PressedGroup,
  useCollection,
} from "@sincpro/web-framework";
import { Dialog } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useMemo, useRef, useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { COSTOS, type Venta, ventaMeta, ventasDelAnio } from "./support/ventasDelAnio";

const meta: Meta = {
  title: "Casos de uso/145 · Analizar sin servidor",
  parameters: {
    docs: {
      description: {
        component:
          'Un informe de un año cerrado es un **archivo**, y no hace falta un servidor para preguntarle. Una colección no sabe de dónde salen sus filas: la misma lista, los mismos grupos y el mismo pivote funcionan sobre un archivo Parquet (`fromParquet`), sobre **otro hilo** del navegador (`fromWorker`) o sobre filas **hechas de otras** (`fromLoader`), con otra estructura.\n\n```ts\n// ventas.worker.ts — otro hilo: tiene las filas y contesta\nanswerInWorker(self, cachedSource(fromParquet("/informes/ventas-2026.parquet")));\n\n// la página: una colección como cualquiera\nconst ventas = defineCollection({ meta: ventaMeta, source: fromWorker(hilo) });\n<CollectionList collection={useCollection(ventas)} pivot={{ rows: "region", columns: [["fecha", "month"]] }} />\n```\n\nCon un millón de filas (un Parquet de 12 MB), la primera página tarda 1 s, agrupar 0,2 s y cruzar región por mes 0,75 s; y mientras tanto la pantalla sigue viva.',
      },
    },
  },
};
export default meta;
type Story = StoryObj;

const descripcion = (story: string) => ({ docs: { description: { story } } });

/* ── Trescientas mil ventas, en otro hilo ──────────────────────────────────────────────────── */

/** How long the page was held the worst time, while another thread worked. */
function MientrasTanto() {
  const [peor, setPeor] = useState(0);
  const antes = useRef(0);
  useEffect(() => {
    let sigue = true;
    const latir = (ahora: number) => {
      if (!sigue) return;
      if (antes.current > 0) setPeor((mas) => Math.max(mas, ahora - antes.current));
      antes.current = ahora;
      requestAnimationFrame(latir);
    };
    requestAnimationFrame(latir);
    return () => void (sigue = false);
  }, []);
  return (
    <p role="status">{`Lo más que se detuvo la pantalla: ${String(Math.round(peor))} ms`}</p>
  );
}

function DelOtroHilo() {
  const [ventas] = useState(() => {
    const hilo = new Worker(new URL("./support/ventasDelAnio.worker.ts", import.meta.url), {
      type: "module",
    });
    return defineCollection({ meta: ventaMeta, source: fromWorker<Venta>(hilo) });
  });
  const collection = useCollection(ventas, { pageSize: 8 });
  return (
    <div className="flex flex-col gap-3 p-6">
      <MientrasTanto />
      <CollectionList
        collection={collection}
        columns={["fecha", "region", "producto", "unidades", "monto"]}
        faces={["table", "pivot"]}
        pivot={{
          rows: "region",
          columns: [["fecha", "quarter"]],
          measures: ["monto"],
        }}
      />
    </div>
  );
}

export const TrescientasMilEnOtroHilo: Story = {
  parameters: descripcion(
    "Trescientas mil ventas que **nunca llegan a la página**: cruzan la pregunta y su respuesta. Se buscan, se ordenan y se cruzan región por trimestre como cualquier lista; volver a una pregunta ya hecha no cuesta nada (`cachedSource`).",
  ),
  render: () => <DelOtroHilo />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(() => expect(canvas.getByText(/300[.,]000/)).toBeVisible(), {
      timeout: 15_000,
    });
    await userEvent.click(canvas.getByLabelText("Pivote"));
    await waitFor(
      () => expect(within(canvas.getByRole("table")).getByText("Santa Cruz")).toBeVisible(),
      { timeout: 15_000 },
    );
    await userEvent.click(canvas.getByLabelText("Tabla"));
    await userEvent.type(canvas.getByRole("combobox"), "oruro{Enter}");
    await waitFor(() => expect(canvas.getByText(/75[.,]000/)).toBeVisible(), {
      timeout: 15_000,
    });
  },
};

/* ── Otra estructura, hecha de dos ─────────────────────────────────────────────────────────── */

const margenMeta = defineMeta({
  identity: "id",
  display: "producto",
  name: "Margen de cada venta",
  search: ["producto"],
  defaultOrder: "-margen",
  fields: {
    id: field.integer({ label: "Nº", readonly: true }),
    fecha: field.date({ label: "Fecha" }),
    region: field.text({ label: "Región" }),
    producto: field.text({ label: "Producto" }),
    margen: field.number({ label: "Margen", total: "sum" }),
  },
});
type Margen = RecordOf<typeof margenMeta>;

/** Two collections that know nothing of each other, and a third made of them: what each sale left. */
function losMargenes() {
  const ventas = defineCollection({ meta: ventaMeta, rows: ventasDelAnio(5_000) });
  const costos = defineCollection({ identity: "producto", rows: COSTOS });
  return defineCollection({
    meta: margenMeta,
    source: cachedSource(
      fromLoader<Margen>(
        async () => {
          const costoDe = new Map<string, number>(
            (await readEveryRow(costos)).map(({ producto, costo }) => [producto, costo]),
          );
          return (await readEveryRow(ventas)).map(
            ({ id, fecha, region, producto, unidades, monto }) => ({
              id,
              fecha,
              region,
              producto,
              margen: monto - unidades * (costoDe.get(producto) ?? 0),
            }),
          );
        },
        { meta: margenMeta },
      ),
    ),
  });
}

export const OtraEstructuraHechaDeDos: Story = {
  parameters: descripcion(
    "El margen no está guardado en ningún lado: es cada venta con lo que costó su producto. Se junta con **código de todos los días** (`fromLoader` y `readEveryRow`), y lo que sale es una colección: se ordena, se agrupa y va a un tablero, sin que ninguna pieza sepa que es calculada.",
  ),
  render: function Render() {
    const margenes = useMemo(losMargenes, []);
    const collection = useCollection(margenes, { pageSize: 6 });
    return (
      <div className="flex flex-col gap-4 p-6">
        <Dashboard title="Margen del año">
          <Dashboard.Chart
            from={margenes}
            over="fecha"
            title="Margen por trimestre"
            rows={[["fecha", "quarter"]]}
            columns="producto"
            measure="margen"
          />
        </Dashboard>
        <CollectionList
          collection={collection}
          columns={["fecha", "region", "producto", "margen"]}
        />
      </div>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // Nine of paint, at 120 that cost 88: the best of them all.
    await waitFor(() => expect(canvas.getAllByText("288")[0]).toBeVisible());
    await expect(
      await canvas.findByRole("heading", { name: "Margen por trimestre" }),
    ).toBeVisible();
  },
};

/* ── Cifras propias, y la parte de una fecha ───────────────────────────────────────────────── */

const DEL_ANIO = defineCollection({ meta: ventaMeta, rows: ventasDelAnio(5_000) });

function PorDiaDeLaSemana() {
  const collection = useCollection(DEL_ANIO, { pageSize: 6 });
  return (
    <div className="flex flex-col gap-4 p-6">
      <CollectionList
        collection={collection}
        faces={["pivot", "table"]}
        pivot={{
          rows: { field: "fecha", part: "day_of_week" },
          columns: "region",
          measures: {
            Vendido: measure.sum("monto"),
            "Venta promedio": measure.avg("monto"),
            Productos: measure.countDistinct("producto"),
          },
        }}
      />
      <Dashboard title="De a cuánto">
        <Dashboard.Chart
          from={DEL_ANIO}
          over="fecha"
          title="Venta promedio por trimestre"
          rows={[["fecha", "quarter"]]}
          columns="region"
          measure={measure.avg("monto")}
        />
      </Dashboard>
    </div>
  );
}

export const CifrasPropiasPorDiaDeLaSemana: Story = {
  name: "Cifras propias, por día de la semana",
  parameters: descripcion(
    '¿Qué día se vende más, y de a cuánto? Un eje puede ser **la parte de una fecha** (`part: "day_of_week"`: todos los lunes, todos los martes…), y lo que se calcula no es solo sumar: un promedio, una mediana, cuántos distintos. Cada cifra **se llama como se la escribe** y sale en el formato de su campo.\n\n```ts\nmeasures: {\n  Vendido: measure.sum("monto"),\n  "Venta promedio": measure.avg("monto"),\n  Productos: measure.countDistinct("producto"),\n}\n```',
  ),
  render: () => (
    <GlobalContext language="es" region="es-BO">
      <PorDiaDeLaSemana />
    </GlobalContext>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const tabla = await canvas.findByRole("table");
    await waitFor(() => expect(within(tabla).getByText("Lunes")).toBeVisible());
    await expect(within(tabla).getByText("Domingo")).toBeVisible();
    await expect(
      await canvas.findByRole("heading", { name: "Venta promedio por trimestre" }),
    ).toBeVisible();
  },
};

/* ── Lo que se pregunta de verdad ──────────────────────────────────────────────────────────── */

const Vendido = measure.sum("monto");

/** The records a figure counted: the same collection, asked the question of its group. */
function LoQueSeConto({ criteria, name }: PressedGroup<Venta>) {
  const ventas = useCollection(DEL_ANIO, { criteria, pageSize: 5 });
  return (
    <CollectionList
      collection={ventas}
      title={name}
      columns={["fecha", "producto", "unidades", "monto"]}
      search={false}
      faces={["table"]}
    />
  );
}

function LoQueMasSeVendio() {
  const collection = useCollection(DEL_ANIO, { pageSize: 6 });
  const [tocado, setTocado] = useState<PressedGroup<Venta> | null>(null);
  return (
    <div className="flex flex-col gap-4 p-6">
      <Dialog open={tocado !== null} title="Lo que se contó" onClose={() => setTocado(null)}>
        {tocado === null ? null : <LoQueSeConto {...tocado} />}
      </Dialog>
      <CollectionList
        collection={collection}
        title="Las dos regiones que más vendieron"
        onOpenGroup={setTocado}
        faces={["pivot", "table"]}
        pivot={{
          rows: ["region", "producto"],
          measures: {
            Vendido,
            Unidades: measure.sum("unidades"),
            "Precio medio": calculated(
              ["Vendido", "Unidades"],
              (vendido, unidades) => vendido / unidades,
            ),
            Parte: shareOf("Vendido"),
          },
          order: "-Vendido",
          limit: 2,
          subtotals: true,
        }}
      />
      <Dashboard title="Cómo fue el año">
        <Dashboard.Chart
          from={DEL_ANIO}
          over="fecha"
          title="Lo que más se vendió"
          rows="producto"
          measures={{ Vendido }}
          order="-Vendido"
          limit={3}
          onOpenGroup={setTocado}
        />
        <Dashboard.Chart
          from={DEL_ANIO}
          over="fecha"
          title="Cuánto creció cada trimestre"
          rows={[["fecha", "quarter"]]}
          measures={{ Vendido, Creció: growthOf("Vendido") }}
          measure="Creció"
        />
      </Dashboard>
    </div>
  );
}

export const LoQueMasSeVendioYAQuePrecio: Story = {
  name: "Lo que más se vendió, y a qué precio",
  parameters: descripcion(
    'Un lado del cruce puede tener **los niveles que hagan falta** —el producto dentro de su región—, y las columnas pueden no estar: cada fila con sus cifras. `order` y `limit` traen las que más vendieron, y con `subtotals` cada región dice cuánto vendió en total, antes de sus productos. Una cifra puede **estar hecha de otras**, una vez contestadas: el precio medio es lo vendido entre las unidades de todo el grupo, nunca un promedio de promedios.\n\n```ts\npivot={{\n  rows: ["region", "producto"],\n  measures: {\n    Vendido: measure.sum("monto"),\n    Unidades: measure.sum("unidades"),\n    "Precio medio": calculated(["Vendido", "Unidades"], (vendido, unidades) => vendido / unidades),\n    Parte: shareOf("Vendido"),\n  },\n  order: "-Vendido",\n  limit: 2,\n  subtotals: true,\n}}\n```\n\nEscribir mal una cifra, u ordenar por una que nadie calcula, no compila.',
  ),
  render: () => (
    <GlobalContext language="es" region="es-BO">
      <LoQueMasSeVendio />
    </GlobalContext>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const tabla = await canvas.findByRole("table");
    await waitFor(() => expect(within(tabla).getByText("Precio medio")).toBeVisible());
    const ventas = ventasDelAnio(5_000);
    const vendidoPor = (region: string) =>
      ventas
        .filter((venta) => venta.region === region)
        .reduce((total, { monto }) => total + monto, 0);
    const regiones = [...new Set(ventas.map(({ region }) => region))];
    const productos = new Set(ventas.map(({ producto }) => producto));
    const mejores = regiones
      .toSorted((una, otra) => vendidoPor(otra) - vendidoPor(una))
      .slice(0, 2);
    await expect(regiones.length).toBeGreaterThan(2);
    await expect(canvas.getByText(`2 de ${String(regiones.length)}`)).toBeVisible();
    // Each region with what it sold in all, every product inside it, and the two together at the foot.
    const filas = within(tabla)
      .getAllByRole("row")
      .filter((fila) => /%/.test(fila.textContent));
    await expect(filas).toHaveLength(2 * (productos.size + 1) + 1);
    const escrito = (monto: number) => new Intl.NumberFormat("es-BO").format(monto);
    for (const region of mejores) {
      const fila = within(tabla)
        .getAllByRole("row")
        .find(({ textContent }) => textContent.startsWith(`${region}Total`));
      await expect(fila).toHaveTextContent(escrito(vendidoPor(region)));
    }
    const total = mejores.reduce((suma, region) => suma + vendidoPor(region), 0);
    await expect(filas.at(-1)).toHaveTextContent(escrito(total));
    await expect(
      await canvas.findByRole("heading", { name: "Cuánto creció cada trimestre" }),
    ).toBeVisible();
    // Pressed, a figure is the records it counted: the same collection, asked its question.
    const [mejor] = mejores;
    await userEvent.click(
      within(tabla).getByRole("button", { name: new RegExp(`${mejor!} · Total.*Vendido`) }),
    );
    const contado = await within(canvasElement.ownerDocument.body).findByRole("dialog");
    const titulo = await within(contado).findByRole("heading", { name: mejor! });
    await waitFor(() => expect(titulo, "the window fades in").toBeVisible());
    const cuantas = ventas.filter(({ region }) => region === mejor).length;
    await waitFor(() => expect(contado).toHaveTextContent(`/${escrito(cuantas)}`));
  },
};
