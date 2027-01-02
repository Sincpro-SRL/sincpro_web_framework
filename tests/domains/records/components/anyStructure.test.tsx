import assert from "node:assert/strict";

import { GlobalContext, useCollection, useRecord } from "@sincpro/web-framework";
import { CollectionList, RecordField, RecordForm } from "@sincpro/web-framework/records";
import { renderToString } from "react-dom/server";
import { test } from "vitest";

/** A structure written as an interface, as most of them are. */
interface Due {
  id: string;
  concept: string;
  amount: number;
}

/** One written as a class, with what it knows how to do. */
class Visit {
  constructor(
    readonly id: string,
    public place: string,
  ) {}

  get label() {
    return `${this.id} · ${this.place}`;
  }
}

const DUES: readonly Due[] = [{ id: "d-1", concept: "June", amount: 120 }];
const VISITS = [new Visit("v-1", "Shop")];

function Dues() {
  return <CollectionList collection={useCollection(DUES)} columns={["concept", "amount"]} />;
}
function Visits() {
  const visit = useRecord(VISITS[0]!, { save: () => undefined });
  return (
    <>
      <CollectionList
        collection={useCollection(VISITS)}
        cells={{ place: (row) => <b>{row.label}</b> }}
      />
      <RecordForm record={visit}>
        <RecordField record={visit} name="place" />
      </RecordForm>
    </>
  );
}

test("a list, a form and a field draw an interface and the instances of a class", () => {
  const html = renderToString(
    <GlobalContext>
      <Dues />
      <Visits />
    </GlobalContext>,
  );
  assert.match(html, /June/);
  assert.match(html, /v-1 · Shop/);
  assert.match(html, /value="Shop"/);
});
