import { memoryTransport, restOperations } from "@sincpro/client-framework";
import {
  entityView,
  ListScreen,
  periodFace,
  useListing,
  UserWorkspace,
} from "@sincpro/web-framework";
import { Button, Tag } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { type Factura, facturaMeta, facturas, VENTAS } from "./support/ventas";

export default { title: "Casos de uso/103 · Registros por periodo" } satisfies Meta;
const transport = memoryTransport(VENTAS, { latency: 40 });
const operations = restOperations(transport);
const periods = Array.from({ length: 12 }, (_, month) => ({
  id: String(month + 1).padStart(2, "0"),
  label: new Intl.DateTimeFormat("es", { month: "short" }).format(new Date(2026, month, 1)),
}));
const byMonth = periodFace<Factura>({
  label: "Cobros",
  rowHeader: "Factura",
  periods,
  titleOf: (item) => item.number,
  detailOf: (item) => item.customer_name,
  valueOf: (item, period) =>
    item.invoice_date.slice(5, 7) === period.id
      ? { value: item.amount_total, detail: item.invoice_date }
      : null,
  preview: ({ item }, set) => (
    <div className="flex flex-col gap-2 p-3">
      <Tag>{item.customer_name}</Tag>
      <Button onClick={() => set.press?.(item)}>Abrir factura</Button>
    </div>
  ),
});
function Invoices() {
  return (
    <ListScreen
      listing={useListing(facturas, { pageSize: 8 })}
      views={[byMonth.id, "table"]}
      faces={[byMonth]}
    />
  );
}
const views = [
  entityView(facturas, { operations, name: "Facturas", meta: facturaMeta, list: Invoices }),
];
export const DesdeElMes: StoryObj = {
  render: () => (
    <UserWorkspace
      operations={operations}
      transport={transport}
      views={views}
      start={facturas.ref()}
      metas={{ [facturas.key]: facturaMeta }}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const cell = await canvas.findByRole("button", { name: /F-2026-0064.*oct/ });
    await userEvent.hover(cell);
    const preview = await within(document.body).findByRole("dialog", {
      name: /F-2026-0064.*oct/,
    });
    await waitFor(() => expect(preview).toBeVisible());
    await userEvent.click(within(preview).getByRole("button", { name: "Abrir factura" }));
    await waitFor(() =>
      expect(canvas.getByRole("heading", { name: "F-2026-0064" })).toBeVisible(),
    );
  },
};
