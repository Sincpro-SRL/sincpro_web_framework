import { defineMeta, field } from "@sincpro/client-framework";
import { NotChangeable, notChangeableOf } from "@sincpro/web-framework/core/edit";
import { explain } from "@sincpro/web-framework/core/explain";
import { describe, expect, it } from "vitest";

const invoice = defineMeta({
  aggregate: "Invoice",
  identity: "id",
  fields: {
    id: field.text({ readonly: true }),
    customer: field.text({ required: true }),
    payment: field.text({
      readonlyWhen: { field: "state", operator: "=", value: "paid" },
    }),
    reference: field.text({
      requiredWhen: { field: "payment", operator: "=", value: "card" },
    }),
    state: field.text({ readonly: true }),
  },
});
const draft = { id: "1", customer: "Globex", payment: "cash", reference: "", state: "draft" };

describe("what keeps a change from one record among many", () => {
  it("is nothing when its model lets it", () => {
    expect(notChangeableOf(invoice, draft, { payment: "transfer" })).toBeNull();
  });
  it("is a field read only on that record", () => {
    expect(
      notChangeableOf(invoice, { ...draft, state: "paid" }, { payment: "card" }),
    ).toEqual({
      readonly: ["payment"],
      missing: ["reference"],
    });
  });
  it("is what the change makes required", () => {
    expect(notChangeableOf(invoice, draft, { payment: "card" })?.missing).toEqual([
      "reference",
    ]);
  });
  it("is never what the record already lacked", () => {
    expect(
      notChangeableOf(invoice, { ...draft, customer: "" }, { payment: "transfer" }),
    ).toBeNull();
  });
  it("reads as its own sentence, and is not retried", () => {
    const said = explain(new NotChangeable("It cannot be changed here."));
    expect(said.sentence).toBe("It cannot be changed here.");
    expect(said.retryable).toBe(false);
  });
});
