import { defineList, EntityList, useListing } from "@sincpro/web-framework";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo } from "react";
import { expect, within } from "storybook/test";

import { miembros, organos, servidorColegio } from "./support/colegio";
import { Escenario } from "./support/escenario";

const meta: Meta = {
  title: "Casos de uso/83 · Un directorio es una agrupación",
  parameters: {
    docs: {
      description: {
        component:
          "Un directorio — órganos y sus miembros — no es una cara propia: es la lista de miembros **agrupada por órgano**. `defineList({ groupBy, open, groupOrder })`: los primeros `open` grupos empiezan abiertos (cada uno lee UNA página: el techo sigue), `groupOrder` dice en qué orden vienen los grupos, y la cabeza de un grupo por una clave sola (`EntityID[Organo]`) dice el nombre del órgano, no su código — pedido una vez por entidad, como una columna.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

const directorio = defineList(miembros, {
  id: "directorio",
  title: "Miembros del colegio",
  views: ["rows"],
  groupBy: [{ field: "organo" }],
  // The bodies in the directory's order, not the alphabet's.
  groupOrder: [{ field: "organo", descending: true }],
  open: 2,
});

function Directorio() {
  return <EntityList listing={useListing(directorio)} />;
}

export const LosOrganosAbiertosConSusMiembros: Story = {
  render: function Render() {
    const servidor = useMemo(() => servidorColegio(), []);
    return (
      <Escenario tables={servidor.tables} latency={40} entities={[organos, miembros]}>
        <Directorio />
      </Escenario>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // Each body named by its record, never by its code.
    const directorio = await canvas.findByText("Directorio");
    const consejo = await canvas.findByText("Consejo Técnico");
    await expect(canvas.queryByText("CONSEJO_TECNICO")).toBeNull();
    // In the order the list asked for.
    await expect(
      directorio.compareDocumentPosition(consejo) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    // Open from the start: every member is there without opening a group.
    await expect(await canvas.findByText("Ana Rojas")).toBeVisible();
    await expect(await canvas.findByText("Raúl Vargas")).toBeVisible();
  },
};
