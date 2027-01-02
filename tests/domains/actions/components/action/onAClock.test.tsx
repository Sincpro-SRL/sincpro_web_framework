import {
  defineMeta,
  field,
  memoryTransport,
  restOperations,
} from "@sincpro/client-framework";
import { installTimeZone } from "@sincpro/client-framework/values";
import { type AnyRecord, dynamic, type Expression, filtered } from "@sincpro/criteria";
import {
  type Collection,
  GlobalContext,
  periodCut,
  useRowCommands,
} from "@sincpro/web-framework";
import { offeredOn } from "@sincpro/web-framework/domains/actions/components/action/offer";
import { Check } from "lucide-react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { restEntity } from "../../../../../stories/support/entidad";

/**
 * What a screen judges by the day, on the clock where the business is.
 *
 * Context: it is ten at night of the 9th in La Paz, and the 10th already began in Greenwich. For
 * those four hours of each evening, «today» read on Greenwich's clock is tomorrow.
 */
const EVENING = new Date("2026-03-10T02:00:00Z");
const TIME_ZONE = "America/La_Paz";

beforeEach(() => {
  installTimeZone(TIME_ZONE);
  vi.useFakeTimers({ now: EVENING });
});
afterEach(() => {
  vi.useRealTimers();
  installTimeZone(undefined);
});

const visitMeta = defineMeta({
  aggregate: "Visit",
  identity: "id",
  fields: { id: field.text(), day: field.date(), at: field.datetime() },
});
const visits = restEntity("visits:clock", {
  list: "/visits",
  commands: { cancel: "POST /visits/{id}/cancel" },
});

test("an action over what is due today is offered on what is due today", () => {
  const isToday: Expression = { field: "day", operator: "=", value: dynamic.today() };
  const offered = ["2026-03-09", "2026-03-10"].map((day) =>
    offeredOn({ id: "visit", label: "Visitar", when: isToday }, { id: "v1", day }, visitMeta),
  );
  expect(offered).toEqual([true, false]);

  const said: unknown[] = [];
  function RowOf({ day }: { day: string }) {
    const collection = {
      definition: visits.collection,
      meta: visitMeta,
    } as unknown as Collection<AnyRecord>;
    const commands = useRowCommands(collection, visits.record, [
      {
        command: visits.record.commands.cancel,
        label: "Cancelar",
        icon: Check,
        when: isToday,
      },
    ]);
    said.push(commands.rowActions({ id: "v1", day }).map((one) => one.label));
    return null;
  }
  renderToStaticMarkup(
    <GlobalContext operations={restOperations(memoryTransport({}))} timeZone={TIME_ZONE}>
      <RowOf day="2026-03-09" />
      <RowOf day="2026-03-10" />
    </GlobalContext>,
  );
  expect(said).toEqual([["Cancelar"], []]);
});

test("a board's two days are read whole, the last one too", () => {
  const rows = [
    { id: "the eve", day: "2026-02-28", at: "2026-03-01T03:59:59Z" },
    { id: "the first midnight", day: "2026-03-01", at: "2026-03-01T04:00:00Z" },
    { id: "the last evening", day: "2026-03-09", at: "2026-03-10T03:59:59Z" },
    { id: "the day after", day: "2026-03-10", at: "2026-03-10T04:00:00Z" },
  ];
  const week = {
    id: "march",
    label: "Marzo",
    range: ["2026-03-01", "2026-03-09"],
  } as const;
  for (const over of ["day", "at"]) {
    const read = filtered(rows, periodCut<AnyRecord>(week, over), visitMeta, {
      timeZone: TIME_ZONE,
    });
    expect(read.map(({ id }) => id)).toEqual(["the first midnight", "the last evening"]);
  }
  // Across the end of a month, and of a year.
  const year = { id: "y", label: "2026", range: ["2026-01-01", "2026-12-31"] } as const;
  expect(periodCut(year, "at")).toEqual({
    all: [
      { field: "at", operator: ">=", value: "2026-01-01" },
      { field: "at", operator: "<", value: "2027-01-01" },
    ],
  });
});

test("a period the server names, and two moments, are asked as they are", () => {
  const named = dynamic.period("this_month");
  expect(periodCut({ id: "m", label: "Este mes", range: named }, "at")).toEqual({
    field: "at",
    operator: "between",
    value: named,
  });
  const shift = ["2026-03-09T12:00:00Z", "2026-03-09T20:00:00Z"] as const;
  expect(periodCut({ id: "s", label: "El turno", range: shift }, "at")).toEqual({
    field: "at",
    operator: "between",
    value: shift,
  });
});
