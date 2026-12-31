import assert from "node:assert/strict";

import { defineMeta, entity, field, operation } from "@sincpro/client-framework";
import {
  AdditionsProvider,
  type ApplicationModule,
  extensionPoint,
  Isolated,
  recordPoint,
  useAdded,
  useScreenRecord,
} from "@sincpro/web-framework";
import type { ComponentType } from "react";
import { renderToString } from "react-dom/server";

type Member = { id: string; name: string };
const search = operation<{ criteria?: unknown }, { items: Member[] }>({
  identity: "members.list_member",
  role: "search",
  query: true,
  entities: ["Member"],
  targets: {},
});
const members = entity("members:member", { model: "Member", search });

// The portal opens a place of its own, and says what it takes.
const home = extensionPoint<{ View: ComponentType }>("portal.home");

// Billing knows members and the portal's home. Neither knows billing.
function Dues() {
  const { record } = useScreenRecord(members);
  return <p>What {record.name} owes</p>;
}
const billing: ApplicationModule = {
  name: "billing",
  metas: {
    "billing:due": defineMeta({
      aggregate: "Due",
      identity: "id",
      name: "Dues",
      fields: { id: field.text({ label: "Code" }) },
    }),
  },
  additions: [
    recordPoint(members).add({ id: "billing.dues", Block: Dues }),
    home.add({ id: "billing.balance", View: () => <li>Your balance is up to date</li> }),
  ],
};
const courses: ApplicationModule = {
  name: "courses",
  views: [],
  additions: [
    home.add({
      id: "courses.next",
      before: "billing.balance",
      View: () => <li>Your next course</li>,
    }),
  ],
};

// Whoever owns a place draws what was added to it.
function Home() {
  return useAdded(home).map(({ id, View }) => (
    <Isolated key={id} id={id}>
      <View />
    </Isolated>
  ));
}

const html = renderToString(
  <AdditionsProvider additions={[...billing.additions!, ...courses.additions!]}>
    <Home />
  </AdditionsProvider>,
);
assert.ok(html.indexOf("Your next course") < html.indexOf("Your balance is up to date"));
