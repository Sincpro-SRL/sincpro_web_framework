import { EntityList, useCollection } from "@sincpro/web-framework";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { Escenario } from "./support/escenario";
import { hitos, servidorHistoria } from "./support/historia";

const meta: Meta = {
  title: "Casos de uso/77 · Ordenar a mano",
  parameters: {
    docs: {
      description: {
        component:
          'Los registros que una persona pone en su orden — los hitos de una historia, las fotos de un álbum. El modelo marca su posición con el widget `handle` (`presentation(widgets=lambda h: {h.orden: "handle"})`) y se ordena por ella: `EntityList` dibuja el asa en cada fila, se arrastra o se mueve con Alt + ↑ / ↓, y al soltar se manda **un `Edit`** del registro movido con su nueva posición, entre la de sus vecinos. No hay un Command de reordenar (sincpro_framework#390).\n\nSólo cuando el orden de la lista es el de la posición: ordenada por otra columna, no hay asa.',
      },
    },
  },
};

export default meta;
type Story = StoryObj;

function Historia() {
  const collection = useCollection(hitos.collection, { pageSize: 20 });
  return <EntityList entity={hitos} collection={collection} columns={["titulo", "anio"]} />;
}

const titulos = (root: HTMLElement) =>
  [...root.querySelectorAll("tbody tr")].map((tr) => tr.textContent ?? "");
const asas = (root: HTMLElement) => [
  ...root.querySelectorAll<HTMLButtonElement>("tbody [aria-keyshortcuts]"),
];

function conServidor() {
  const servidor = servidorHistoria();
  return {
    servidor,
    decorators: [
      (Story: () => React.JSX.Element) => (
        <Escenario tables={servidor.tables} handle={servidor.handle}>
          <Story />
        </Escenario>
      ),
    ],
  };
}

const enSuOrden = conServidor();

export const SeMueveUnaFila: Story = {
  name: "Se mueve una fila: un Edit con su nueva posición",
  decorators: enSuOrden.decorators,
  render: () => <Historia />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("Tribunal de Honor");
    await waitFor(() => expect(asas(canvasElement)).toHaveLength(4));

    // The fourth goes up one: between «Primera Asamblea» (2000) and «Sede propia» (3000).
    const cuarta = asas(canvasElement)[3]!;
    cuarta.focus();
    await userEvent.keyboard("{Alt>}{ArrowUp}{/Alt}");

    await waitFor(() =>
      expect(enSuOrden.servidor.escritos).toEqual([
        { id: "H-4", values: { orden: 2500 }, changed: ["orden"] },
      ]),
    );
    await waitFor(() => expect(titulos(canvasElement)[2]).toContain("Tribunal de Honor"));
  },
};

const ordenada = conServidor();

export const OrdenadaPorOtraColumna: Story = {
  name: "Ordenada por otra columna: no hay asa",
  decorators: ordenada.decorators,
  render: () => <Historia />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("Tribunal de Honor");
    await waitFor(() => expect(asas(canvasElement)).toHaveLength(4));

    const encabezado = canvasElement.querySelector("thead") as HTMLElement;
    await userEvent.click(within(encabezado).getByRole("button", { name: /Año/ }));

    await waitFor(() => expect(asas(canvasElement)).toHaveLength(0));
    expect(ordenada.servidor.escritos).toEqual([]);
  },
};
