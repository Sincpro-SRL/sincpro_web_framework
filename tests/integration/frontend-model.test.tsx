import assert from "node:assert/strict";

import {
  BoundedContext,
  boundedContextOperations,
  configureProcess,
  defineMeta,
  entity,
  Feature,
  field,
  operation,
  type RecordOf,
  records,
  type RemoteCommand,
} from "@sincpro/client-framework";
import { readRecordOnServer, type RecordRead } from "@sincpro/client-framework/records";
import { GlobalContext, RecordField, useRecord } from "@sincpro/web-framework";
import { FormStyleProvider } from "@sincpro/web-ui";
import { renderToStaticMarkup } from "react-dom/server";
import { test } from "vitest";

interface Installment {
  id: string;
  concept: string;
}

const installment = entity<Installment>("payments:installment", {
  model: "Installment",
  meta: defineMeta({
    aggregate: "Installment",
    identity: "id",
    fields: { id: field.text({ readonly: true }), concept: field.text() },
  }),
});
const installments = records(installment, {
  get: operation<{ id: string }, { installment: Installment }>({
    identity: "payments.GetInstallment",
    role: "get",
    query: true,
    entities: [installment.model],
    targets: { [installment.model]: installment.identity },
  }),
});

function Detail({ initial }: { initial: RecordRead<RecordOf<typeof installments>> }) {
  const reading = useRecord(installments, initial.id, { initial });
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
      installments.operations.get,
      class GetInstallment extends Feature<
        RemoteCommand<{ id: string }>,
        { installment: Installment }
      > {
        async execute({ id }: RemoteCommand<{ id: string }>) {
          calls++;
          return { installment: read(id) };
        }
      },
    );
    const transport = boundedContextOperations(paymentsBoundedContext);
    const initial = await readRecordOnServer(transport, installments, "0");
    assert.ok(initial);
    const html = renderToStaticMarkup(
      <GlobalContext operations={transport} entities={[installments]}>
        <FormStyleProvider value="settings">
          <Detail initial={initial} />
        </FormStyleProvider>
      </GlobalContext>,
    );
    assert.match(html, /January/);
    assert.equal(calls, 1);
  }
});
