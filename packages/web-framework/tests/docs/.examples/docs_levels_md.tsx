import assert from "node:assert/strict";
import {
  AnsweredByServer,
  apiOf,
  BoundedContext,
  boundedContextOperations,
  entity,
  operation,
  type OperationTransport,
} from "@sincpro/client-framework";
import { Block, Button } from "@sincpro/web-ui";
import {
  type ApplicationModule,
  entityView,
  RecordField,
  RecordScreen,
  useRecord,
  useScreenRecord,
  useServiceCommand,
} from "@sincpro/web-framework";
import { renderToString } from "react-dom/server";

type Due = { id: string; concept: string; pending: number; due_date: string };

// What the generator writes from the contract, and the two lines of its bounded context
const operations = {
  QueryDue: operation<{ id: string }, Due>({
    identity: "payments.QueryDue",
    role: "get",
    query: true,
    entities: ["Due"],
    targets: { Due: "id" },
  }),
  QueryDues: operation<{ criteria?: unknown } | undefined, { dues: Due[] }>({
    identity: "payments.QueryDues",
    role: "search",
    query: true,
    entities: ["Due"],
    targets: {},
  }),
  CommandEditDue: operation<{ id: string; values: Partial<Due> }, Due>({
    identity: "payments.CommandEditDue",
    role: "edit",
    query: false,
    entities: ["Due"],
    targets: { Due: "id" },
  }),
  CommandChargeDue: operation<{ due_id: string }, { receipt: string }>({
    identity: "payments.CommandChargeDue",
    role: "command",
    query: false,
    entities: ["Due"],
    targets: { Due: "due_id" },
  }),
};
const dues = entity("payments:due", {
  model: "Due",
  search: operations.QueryDues,
  get: operations.QueryDue,
  edit: operations.CommandEditDue,
  commands: { charge: operations.CommandChargeDue },
});
const server: OperationTransport = { call: async () => ({ receipt: "R-1" }) as never };
const paymentsBoundedContext = new BoundedContext<{ server: OperationTransport }>("payments")
  .addDependency("server", server)
  .extend(AnsweredByServer.of(operations));
const paymentsClient = apiOf(
  { due: { charge: operations.CommandChargeDue } },
  boundedContextOperations(paymentsBoundedContext),
);

// Level 1 · components: properties and nothing else
function DueSummary(props: {
  concept: string;
  pending: number;
  busy: boolean;
  onCharge: () => void;
}) {
  return (
    <Block title={props.concept}>
      Owes {props.pending}
      <Button disabled={props.busy} onClick={props.onCharge}>
        Charge
      </Button>
    </Block>
  );
}

// Level 2 · a use case: the button charges
function ChargeDue({ due }: { due: Due }) {
  const charge = useServiceCommand(paymentsClient.due.charge);
  return (
    <DueSummary
      concept={due.concept}
      pending={due.pending}
      busy={charge.busy}
      onCharge={() => void charge.execute({ due_id: due.id })}
    />
  );
}

// Level 3 · a record: read, edited and stored; the drawing is one's own
function DueForm({ id }: { id: string }) {
  const due = useRecord(dues, id);
  if (due.status !== "ready") return null;
  return (
    <>
      <ChargeDue due={due.record} />
      <RecordField record={due} name="due_date" />
      <Button onClick={() => void due.edit.save()}>Save</Button>
    </>
  );
}

// Level 4 · the whole view, already made, with one part of one's own
function ChargeOnScreen() {
  const { record } = useScreenRecord(dues);
  return <ChargeDue due={record} />;
}
function DueScreen() {
  return (
    <RecordScreen entity={dues}>
      <RecordScreen.Rail />
      <RecordScreen.Paper>
        <ChargeOnScreen />
        <RecordScreen.Fields />
      </RecordScreen.Paper>
    </RecordScreen>
  );
}

// Level 5 · a module: where it is found. Level 6 mounts it: <UserWorkspace modules={[payments]} />
const payments: ApplicationModule = {
  name: "payments",
  boundedContexts: [paymentsBoundedContext],
  entities: [dues],
  views: [entityView(dues, { name: "Dues", record: DueScreen })],
};

// Levels 1 and 2 need nothing around them: no provider, no workspace
const due = { id: "C-10", concept: "October", pending: 60, due_date: "2026-12-31" };
assert.match(renderToString(<ChargeDue due={due} />), /October.*Owes.*60.*Charge/s);
assert.equal(payments.views?.[0]?.kind, "due");
void DueForm;
