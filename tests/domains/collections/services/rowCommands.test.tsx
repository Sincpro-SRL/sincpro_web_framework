import { defineRecord } from "@sincpro/client-framework";
import { useCollection, useRowCommands } from "@sincpro/web-framework";
import type { RowAction } from "@sincpro/web-ui";
import { Check } from "lucide-react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";

type Due = { id: string; pending: number };
const OCTOBER: Due = { id: "c-7", pending: 120 };

test("the command of a row is sent with what is said of it, as it is or read from that row", async () => {
  const charged: unknown[] = [];
  const due = defineRecord({
    name: "Due",
    get: (): Due | undefined => undefined,
    commands: {
      charge: ({ id }: Due, { amount }: { amount: number }) => {
        charged.push([id, amount]);
      },
    },
  });
  const { charge } = due.commands;
  let actions: readonly RowAction[] = [];
  function Row() {
    const { rowActions } = useRowCommands(useCollection([OCTOBER]), due, [
      { command: charge, label: "Charge 50", icon: Check, body: { amount: 50 } },
      {
        command: charge,
        label: "Charge it all",
        icon: Check,
        body: ({ pending }) => ({ amount: pending }),
      },
    ]);
    actions = rowActions(OCTOBER);
    return null;
  }
  renderToStaticMarkup(<Row />);

  for (const { onSelect } of actions) onSelect?.();
  await vi.waitFor(() =>
    expect(charged).toEqual([
      ["c-7", 50],
      ["c-7", 120],
    ]),
  );
});
