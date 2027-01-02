# Interactions: a process several people build, on screen

`InteractionScreen` is the screen of one `Interaction` of sincpro_framework: it opens it or joins
it, says who else is here, draws the steps the server allows now, and says when somebody answered
first. `useScreenInteraction` gives the application's own blocks its state; `useInteraction` is the
hook below, for a screen drawn whole by hand.

## The problem: a process whose rules live in the buttons

Ana reviews a payment and Luis opens it on his phone. Luis approves it. Ana's screen still offers
«Approve» and «Refuse», because each screen decided by itself which buttons to draw; she refuses,
and the treasury has a payment that is both. Around that, every screen writes again the same
code: open the process, wait for it, say the refusal, beat so the others see it, find the others.

## The engineering concept

- **Virtual actor** ([Orleans grains](https://learn.microsoft.com/en-us/dotnet/orleans/grains/)): one
  addressable state, one write at a time. It is the backend's; the screen is one of its clients.
- **Hypermedia as the engine of application state**
  ([Fowler, Richardson Maturity Model](https://martinfowler.com/articles/richardsonMaturityModel.html)):
  the answer says what can be done next. `allowed` is that, and the buttons are drawn from it.
- **Optimistic concurrency control**
  ([Fowler, Optimistic Offline Lock](https://martinfowler.com/eaaCatalog/optimisticOfflineLock.html)): a
  write names the version it read.

## How the industry solves it, and the alternatives

| Approach                                    | How                                             | Trade-off                                              |
| ------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------ |
| A state machine in the client (XState)      | The transitions are written in the browser      | Clear screens; the server repeats the rules, or trusts |
| Buttons by the record's status (Odoo views) | Each button declares the states it shows in     | Simple; the rule is in the view and in the method      |
| A workflow engine's task list (Camunda)     | The engine says which task waits and its form   | The process is one model; another system to run        |
| Sincpro `InteractionScreen`                 | `transitions` in one class, `allowed` on screen | One rule; the process has to be an `Interaction`       |

## How Sincpro does it, and why

- **The rule is the server's.** A `Gesture` that `allowed` does not list is not drawn. A screen can
  be wrong about a label, never about what may be done.
- **It opens and joins with one word.** `start` with the same `id` is the same process on another
  device; the person does not choose between «new» and «continue».
- **Another `id` is another screen.** The process before leaves at once: no button of it can be
  pressed while the next one opens.
- **Its blocks never ask whether there is a state yet.** The root waits, and says the refusal.
- **Nobody is overwritten unseen.** A late write is refused, the screen is already on the new state,
  and it says so. Another refusal — a receipt used twice, a step not allowed — says its own reason,
  and nobody else is blamed for it.
- **The answer is seen from where the step was pressed.** It is written over the process; when that
  is out of sight — a step at the foot of a long one — it is brought into view, and «somebody
  answered first» is announced to a screen reader.
- **A session renewed is the same process.** With new `operations` it joins the one that was open.
  Without network at that moment, what was on screen stays, its steps wait and «Retry» joins it again: joining by an
  `id` twice is being in it once. A `start` without `id` opens another one each time, so it is not
  repeated when nobody answered.
- **It imports no composer**: the same process is a page, a modal, a kiosk.

```mermaid
sequenceDiagram
  actor ana as Ana
  participant screen as InteractionScreen
  participant server as PaymentReview
  actor luis as Luis
  screen->>server: start(id="PAY-7")
  server-->>screen: state · version 1 · allowed [add_note, approve]
  luis->>server: approve(version 1)
  server-->>screen: notice: it moved
  screen->>server: read
  server-->>screen: state approved · allowed []
  Note over screen: the buttons are gone
```

## Executable example

```ts runnable
import assert from "node:assert/strict";

import { operation, type OperationTransport } from "@sincpro/client-framework";
import { type InteractionGroup, interactionSession } from "@sincpro/client-framework/server";

const member = (name: string) =>
  operation<unknown, unknown>({
    identity: `treasury.PaymentReview.${name}`,
    role: "command",
    query: false,
    entities: [],
    targets: {},
  });
const paymentReviewInteraction: InteractionGroup = {
  start: member("start"),
  approve: member("approve"),
};

// The backend: what may be done next travels with every answer.
const server = {
  async call(called: { identity: string }) {
    const approved = called.identity.endsWith("approve");
    return {
      id: "PAY-7",
      version: approved ? 2 : 1,
      state: { status: approved ? "approved" : "open" },
      allowed: approved ? [] : ["approve"],
    };
  },
} as unknown as OperationTransport;

const review = interactionSession(server, paymentReviewInteraction);
await review.start!({ id: "PAY-7" });
assert.deepEqual(review.snapshot().allowed, ["approve"], "the button is there");
await review.approve!();
assert.deepEqual(review.snapshot().allowed, [], "and now it is not: no screen decided it");
```

On screen, the same session with its root and parts:

```tsx
<InteractionScreen interaction={api.paymentReviewInteraction} id="PAY-7" activity="reviewing">
  <InteractionScreen.Presence />
  <PaymentData />
  <InteractionScreen.At status="open">
    <ReasonField />
  </InteractionScreen.At>
  <InteractionScreen.Gesture name="approve" label="Approve" primary />
  <InteractionScreen.Gesture
    name="refuse"
    label="Refuse"
    input={{ reason }}
    blocked={reason === "" ? "Write the reason" : undefined}
  />
</InteractionScreen>
```

## Reference

| Piece                            | What it is                                                                                                                                          |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `InteractionScreen`              | the root: `interaction`, `id`, `start`, `activity`, `statusOf`                                                                                      |
| `InteractionScreen.At status`    | its children while the process stands there: one status, or several                                                                                 |
| `InteractionScreen.Gesture name` | one step as a button, `name` a member of the interaction — another one throws —: `label`, `icon`, `input`, `primary`, `danger`, `blocked`, `onDone` |
| `InteractionScreen.Presence`     | who else is here; `activityOf` puts each activity in the application's words                                                                        |
| `useScreenInteraction(group)`    | the process around, for a block of the application: its `state` is always there                                                                     |
| `useInteraction(group, options)` | the hook: the snapshot, `isRunning`, `error`, each member as a gesture                                                                              |

`statusOf` reads the status when the state does not call it `status`. Whether another device's
write arrives by itself depends on the provider's `notices` ([LIVE](LIVE.md)); without them, it is
seen on the next write.

## What it does not do

- It does not keep the record: what the process decides is written by the backend in its aggregate,
  and `RecordScreen` shows it.
- It does not walk ONE record in steps: that is `Wizard`, whose draft is the record's.
- It does not show the history of the process yet, though the backend answers it (`history`).
