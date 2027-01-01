# One frontend model on Web and Mobile

A cashier looks up an installment. The list needs a search and the receipt needs a single
lookup. Both show the same concept even when the server calls it `description` and the local
store calls it `name`.

## The model and the screen

In MVC and MVVM, `Entity<Row>` describes the frontend model. An adapter maps a source row to
that shape. The backend retains its aggregate, concurrency rules and transaction. The screen
session holds selection, the draft and any conflict.

A generated client and a handwritten declaration use the same factories. Declare the model
with `entity<Row>()` and choose the operations for each use with `records()`. A generated
model may have no list at all. Its definition is still useful for a receipt or a custom view.

- An `EntityList` takes `listing={useListing(installments)}`. The listing requires a search.
- An `EntityRecord` takes `entity={installments}`. A read-only detail may use just a lookup.
- A custom view can call the same hooks or go directly through the application's use cases.

## One model with two uses

The application supplies the handlers for the two queries. The list and the detail share
identity and metadata. Giving the list a search leaves the receipt's capabilities unchanged.

```tsx runnable
import assert from "node:assert/strict";

import { entity, operation, records, type RecordOf } from "@sincpro/client-framework";
import { EntityList, useListing } from "@sincpro/web-framework";

interface Installment {
  id: string;
  concept: string;
}

const installment = entity<Installment>("payments:installment", { model: "Installment" });
const search = operation<{ criteria?: unknown }, { installments: Installment[] }>({
  identity: "payments.QueryInstallments",
  role: "search",
  query: true,
  entities: [installment.model],
  targets: {},
});
const get = operation<{ id: string }, { installment: Installment }>({
  identity: "payments.GetInstallment",
  role: "get",
  query: true,
  entities: [installment.model],
  targets: { [installment.model]: installment.identity },
});

const installments = records(installment, { search, get });
const receipt = records(installment, { get });
const row: RecordOf<typeof installment> = { id: "0", concept: "January" };
assert.equal(receipt.operations.get, installments.operations.get);
assert.deepEqual(receipt.ref(row.id), installments.ref(row.id));
assert.equal("search" in receipt.operations, false);
assert.equal("operations" in installment, false);

export function Installments() {
  const listing = useListing(installments);
  return <EntityList listing={listing} columns={["concept"]} />;
}
```

See [lists](lists.md) for loading a page, [records](records.md) for editing and
[server rendering](server-rendering.md) for opening a detail with an initial read.

## Records of your own

When no service has them — a table of the device, another company's API, rows already in hand —, the
application writes a class with what it can answer, and gives it to the entity in place of operations:

```tsx
class BankDues implements RecordRepository<Due> {
  constructor(private readonly bank: Bank) {}
  async search(criteria: Criteria<Due>) {
    return answer((await this.bank.movements()).map(dueOf), criteria, dueMeta);
  }
  async get(id: string) {
    return dueOf(await this.bank.movement(id));
  }
}
const paidAtTheBank = records(dueEntity, new BankDues(bank));

<EntityList listing={useListing(paidAtTheBank)} />
<EntityRecord entity={paidAtTheBank} resource={resource} />
```

The list, the record, the search bar, the picker and the actions are the same ones. What the class does not
have is not offered: with no `save` the record is only read, with no `create` there is no «New», and an entity
whose records nobody can search is a view of its records alone, out of «Go to» and of ⌘K. Each of its methods
is a use case of the application, with a place for a rule: the whole of it is in
[the client's page](https://github.com/Sincpro-SRL/sincpro_client_framework/blob/main/docs/records/repositories.md).
Story 143.

## Destructive actions

A built-in preview requires `dryRunnable: true` on the operation. The generated client reads
this from the contract. For handwritten actions, declare it only when the handler honors
`dry_run` without writing. A custom `rehearse` callback can use a dedicated read instead.
A failed preview must leave the command unsent.
