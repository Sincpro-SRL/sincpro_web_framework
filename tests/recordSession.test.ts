import {
  defineMeta,
  field,
  metaStore,
  type OperationTransport,
  retryKeys,
} from "@sincpro/client-framework";
import type { AnyRecord } from "@sincpro/criteria";
import { RecordSession } from "@sincpro/web-framework/core/recordSession";
import { expect, test } from "vitest";

import { restEntity } from "../stories/support/entidad";

/**
 * A record's session with nobody drawing it: what a screen does — open, read, type, press — is
 * called by hand, and the server answers when the scene says.
 *
 * Context: `recordAtRandom.test.tsx` plays the same machine through `useRecord`; what is here is
 * what those sequences found, told as one scene each.
 */
type Person = { id: string; name: string; photo: string; version: number };

const personMeta = defineMeta({
  aggregate: "Person",
  identity: "id",
  fields: {
    id: field.text({ readonly: true }),
    name: field.text(),
    photo: field.text(),
    version: field.integer({ readonly: true }),
  },
});
const people = restEntity<Person>("people:session", {
  list: "/people",
  edit: "PUT /people/{id}",
  drafts: true,
});

/** A service of one record, that notes what it is sent. */
function openPerson() {
  const stored: Person = { id: "A", name: "", photo: "", version: 1 };
  const edits: AnyRecord[] = [];
  const operations = {
    call: async (called: { role: string }, input: AnyRecord) => {
      if (called.role !== "edit")
        return { person: stored, draft: { version: 3, origin_version: 1 } };
      edits.push(input);
      return { person: { ...stored, ...(input["values"] as AnyRecord) }, draft: null };
    },
  } as unknown as OperationTransport;
  const metas = metaStore();
  metas.set(people.key, personMeta);
  const source = { entity: people, operations, metas };
  const session = new RecordSession<Person>({
    source,
    given: "A",
    start: undefined,
    retries: retryKeys(),
  });
  // What `useRecord` does from its effect: each round is a reading.
  let round = -1;
  const readEachRound = () => {
    if (session.snapshot().round === round) return;
    round = session.snapshot().round;
    session.read(source);
  };
  session.subscribe(readEachRound);
  readEachRound();
  return { session, edits, savesSent: () => edits.filter((one) => one["action"] === "save") };
}

const settled = () => new Promise((done) => setTimeout(done));

test("a save pressed again while the first one waits for a file is the same save", async () => {
  const { session, savesSent } = openPerson();
  await settled();
  // The draft it came with is dropped: a write of its own, read back while the save waits.
  session.discard();
  let land = (_isThere: boolean) => {};
  session.hold(new Promise<boolean>((answer) => (land = answer)), "photo");
  session.set("name", "Ana");
  const first = session.save();
  await settled();
  expect(session.snapshot().saving, "it waits: the button is still busy").toBe(true);

  const second = session.save();
  session.set("photo", "up-1");
  land(true);
  expect(await Promise.all([first, second])).toEqual([true, true]);
  expect(savesSent()).toHaveLength(1);
  expect(savesSent()[0]?.["values"]).toEqual({ name: "Ana", photo: "up-1" });
});

test("what was asked for a record that is not on screen any more lands nowhere", async () => {
  const { session } = openPerson();
  await settled();
  session.set("name", "Ana");
  const saving = session.save();
  session.close();
  const before = session.snapshot();
  expect(await saving).toBe(true);
  session.set("name", "Eva");
  expect(session.snapshot()).toBe(before);
});

test("the snapshot is the same object until something changes", async () => {
  const { session } = openPerson();
  await settled();
  const { values } = session.snapshot();
  expect(session.snapshot()).toBe(session.snapshot());
  session.notSent("photo", false);
  expect(session.snapshot().values).toBe(values);
});
