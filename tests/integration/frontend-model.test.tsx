import assert from "node:assert/strict";

import {
  BoundedContext,
  configureProcess,
  defineMeta,
  defineRecord,
  Feature,
  field,
  operation,
  type RecordOf,
} from "@sincpro/client-framework";
import { boundedContextOperations, type RemoteCommand } from "@sincpro/client-framework/core";
import { readRecordOnServer, type RecordRead } from "@sincpro/client-framework/records";
import { GlobalContext, RecordField, useRecord } from "@sincpro/web-framework";
import { FormStyleProvider } from "@sincpro/web-ui";
import { renderToStaticMarkup } from "react-dom/server";
import { test } from "vitest";

const installmentMeta = defineMeta({
  aggregate: "Installment",
  identity: "id",
  fields: { id: field.text({ readonly: true }), concept: field.text() },
});
type Installment = RecordOf<typeof installmentMeta>;

const GetInstallment = operation<{ id: string }, { installment: Installment }>({
  identity: "payments.GetInstallment",
  role: "get",
  query: true,
  entities: ["Installment"],
  targets: { Installment: "id" },
});
/** One of them, and nothing else: nobody lists them, and they have no name. */
const installment = defineRecord({ meta: installmentMeta, get: GetInstallment });

function Detail({ initial }: { initial: RecordRead<Installment> }) {
  const reading = useRecord(installment, initial.id, { initial });
  return <RecordField record={reading} name="concept" />;
}

test("a detail without a list renders one frontend model over independent data sources", async () => {
  configureProcess({ logger: { engine: false } });
  const stored = { number: 0, name: "January" };
  const dto = { id: "0", description: "January" };
  const sources = [
    (id: string) => {
      assert.equal(Number(id), stored.number);
      return { id: String(stored.number), concept: stored.name };
    },
    (id: string) => {
      assert.equal(id, dto.id);
      return { id: dto.id, concept: dto.description };
    },
  ];
  for (const read of sources) {
    const paymentsBoundedContext = new BoundedContext("payments");
    let calls = 0;
    paymentsBoundedContext.feature(
      GetInstallment,
      class ReadInstallment extends Feature<
        RemoteCommand<{ id: string }>,
        { installment: Installment }
      > {
        async execute({ id }: RemoteCommand<{ id: string }>) {
          calls++;
          return { installment: read(id) };
        }
      },
    );
    const operations = boundedContextOperations(paymentsBoundedContext);
    const initial = await readRecordOnServer(installment, "0", { operations });
    assert.ok(initial);
    const html = renderToStaticMarkup(
      <GlobalContext operations={operations}>
        <FormStyleProvider value="settings">
          <Detail initial={initial} />
        </FormStyleProvider>
      </GlobalContext>,
    );
    assert.match(html, /January/);
    assert.equal(calls, 1);
  }
});
