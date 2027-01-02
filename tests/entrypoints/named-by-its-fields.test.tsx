import { calculated } from "@sincpro/client-framework/collections";
import { measure } from "@sincpro/criteria";
import {
  CollectionList,
  Dashboard,
  defineCollection,
  defineEntity,
  defineRecord,
  EntityList,
  EntityPicker,
  type FieldControl,
  RecordField,
  RecordPicker,
  type RecordReading,
  RecordTags,
  useCollection,
} from "@sincpro/web-framework";
import { test } from "vitest";

/**
 * What a screen writes of some rows names their fields, whichever way their structure is written: held
 * by the compiler, never run.
 *
 * Context: a piece is handed whose rows they are and what is asked of them in ONE object, its props.
 * There a field misspelt could be taken for one of another structure, and a class or an interface be
 * refused though it was well written.
 */
interface Sale {
  id: string;
  product: string;
  amount: number;
}
type SaleRow = { id: string; product: string; amount: number };
class SaleModel {
  id = "";
  product = "";
  amount = 0;
  get net() {
    return this.amount * 0.87;
  }
}
const sales = defineCollection<Sale>({ rows: [] });
const rows = defineCollection<SaleRow>({ rows: [] });
const models = defineCollection<SaleModel>({ rows: [] });
const record = defineRecord<Sale>({ get: () => undefined });
const saleEntity = defineEntity({
  boundedContext: "shop",
  name: "Sale",
  collection: sales,
  record,
});
const { Chart, Count } = Dashboard;
const dear = ["amount", ">", 100] as const;
const lost = ["amuont", ">", 100] as const;
const nothing = () => undefined;

export function Board() {
  return (
    <>
      <Count from={sales} label="" criteria={dear} />
      <Count from={sales} label="" criteria={{ any: [dear, ["product", "=", "Bread"]] }} />
      <Count from={sales} label="" criteria={{ archived: "only" }} />
      {/* @ts-expect-error — no sale has it */}
      <Count from={sales} label="" criteria={lost} />
      {/* @ts-expect-error — no sale has it */}
      <Count from={sales} label="" criteria={{ any: [lost] }} />
      <Chart from={sales} title="" rows="product" measure="amount" />
      {/* @ts-expect-error — no sale has it */}
      <Chart from={sales} title="" rows="product" measure="amuont" />
      {/* @ts-expect-error — no sale has it */}
      <Chart from={sales} title="" rows="prodcut" />
      <Chart from={sales} title="" rows="product" measure={measure.sum("amount")} />
      <Chart from={rows} title="" rows="product" measure={measure.sum("amount")} />
      <Chart from={models} title="" rows="product" measure={measure.sum("amount")} />
      {/* @ts-expect-error — no sale has it */}
      <Chart from={sales} title="" rows="product" measure={measure.sum("amuont")} />
      {/* @ts-expect-error — nor one written as a type */}
      <Chart from={rows} title="" rows="product" measure={measure.sum("amuont")} />
      {/* @ts-expect-error — nor one written as a class */}
      <Chart from={models} title="" rows="product" measure={measure.sum("amuont")} />
      <Chart
        from={models}
        title=""
        rows="product"
        measures={{
          Sold: measure.sum("amount"),
          Ticket: calculated(["Sold", "count"], (sold, count) => sold / count),
        }}
        measure="Ticket"
        order="-Sold"
      />
      <Chart
        from={sales}
        title=""
        rows="product"
        measures={{ Sold: measure.sum("amount") }}
        // @ts-expect-error — no figure of it
        measure="Solt"
        // @ts-expect-error — no figure of it
        order="-Solt"
      />
    </>
  );
}

/** A control written for a text, and one that draws any field. */
const ForText = ({ value, set }: FieldControl<string>) => (
  <input value={value ?? ""} onChange={(event) => set(event.target.value)} />
);
const ForAnything = ({ label }: FieldControl) => <p>{label}</p>;

export function Controls({ sale }: { sale: RecordReading<Sale> }) {
  const sold = useCollection(sales);
  return (
    <>
      <RecordField record={sale} name="product" as={ForText} />
      <RecordField record={sale} name="amount" as={ForAnything} />
      <RecordField
        record={sale}
        name="amount"
        as={({ value, set }) => (
          <button onClick={() => set((value ?? 0) + 1)}>One more</button>
        )}
      />
      {/* @ts-expect-error — it is for a text, and an amount is a number */}
      <RecordField record={sale} name="amount" as={ForText} />
      <CollectionList collection={sold} record={record} editable={{ product: ForText }} />
      {/* @ts-expect-error — it is for a text, and an amount is a number */}
      <CollectionList collection={sold} record={record} editable={{ amount: ForText }} />
    </>
  );
}

export function Lists() {
  const sold = useCollection(sales);
  const typed = useCollection(rows);
  const modelled = useCollection(models);
  const Sold = measure.sum("amount");
  const Lost = measure.sum("amuont");
  return (
    <>
      <CollectionList collection={sold} measures={{ Sold: measure.sum("amount") }} />
      <CollectionList collection={typed} measures={{ Sold: measure.sum("amount") }} />
      <CollectionList collection={modelled} measures={{ Sold: measure.sum("amount") }} />
      {/* @ts-expect-error — no sale has it */}
      <CollectionList collection={sold} measures={{ Sold: measure.sum("amuont") }} />
      {/* @ts-expect-error — nor one written as a type */}
      <CollectionList collection={typed} measures={{ Sold: measure.sum("amuont") }} />
      {/* @ts-expect-error — nor one written as a class */}
      <CollectionList collection={modelled} measures={{ Sold: measure.sum("amuont") }} />
      <CollectionList collection={sold} pivot={{ rows: "product", measures: { Sold } }} />
      {/* @ts-expect-error — no sale has it */}
      <CollectionList collection={sold} pivot={{ rows: "product", measures: { Lost } }} />
      {/* @ts-expect-error — no sale has it */}
      <CollectionList collection={sold} columns={["amuont"]} />
      <EntityList entity={saleEntity} measures={{ Sold: measure.sum("amount") }} />
      {/* @ts-expect-error — no sale has it */}
      <EntityList entity={saleEntity} measures={{ Sold: measure.sum("amuont") }} />
      <EntityList entity={saleEntity} criteria={dear} />
      {/* @ts-expect-error — no sale has it */}
      <EntityList entity={saleEntity} criteria={lost} />
    </>
  );
}

export function Choices() {
  return (
    <>
      <RecordPicker from={sales} onChange={nothing} criteria={dear} />
      {/* @ts-expect-error — no sale has it */}
      <RecordPicker from={sales} onChange={nothing} criteria={lost} />
      <RecordTags from={sales} value={[]} onChange={nothing} criteria={dear} />
      {/* @ts-expect-error — no sale has it */}
      <RecordTags from={sales} value={[]} onChange={nothing} criteria={lost} />
      <EntityPicker entity={saleEntity} onChange={nothing} criteria={dear} />
      {/* @ts-expect-error — no sale has it */}
      <EntityPicker entity={saleEntity} onChange={nothing} criteria={lost} />
    </>
  );
}

test("what a screen writes of some rows names their fields, and a control what it is for", () =>
  undefined);
