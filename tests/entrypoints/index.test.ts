import assert from "node:assert/strict";

import * as client from "@sincpro/client-framework";
import * as react from "@sincpro/client-framework/react";
import * as entry from "@sincpro/web-framework";
import { test } from "vitest";

import manifest from "../../package.json";

test("resolvers with and without package exports reach the same code and types", () => {
  const root = manifest.exports["."];
  assert.equal(manifest.main, root.default);
  assert.equal(manifest.types, root.types);
});

// Imported statically, not with `await import()` inside the test: loading the whole package
// cold (web-ui and its stylesheets, bundled) counted against the test's timeout, and beside the
// stories in Chrome it took over 30 s now and then — on main too. Loading a file is not timed;
// what this proves is that the entries load, not how fast.

test("the package entry loads", () => {
  assert.equal(typeof entry.EntityList, "function");
  assert.equal(typeof entry.useCollection, "function");
});

test("a record, a list and the hooks over them are offered here too, and are the client's own", () => {
  // One module instance: a context of one copy is not seen by the hooks of another.
  assert.equal(entry.useRecord, react.useRecord);
  assert.equal(entry.GlobalContext, react.GlobalContext);
  assert.equal(entry.textOf, client.textOf);
  assert.equal(entry.defineEntity, client.defineEntity);
});

test("what an application runs is @sincpro/client-framework's, never re-exported here", () => {
  // One place for the transport and the entity: an application imports them from there, and a
  // second door here would let two versions meet in one screen.
  assert.equal("entity" in entry, false);
  assert.equal("records" in entry, false);
  assert.equal("restTransport" in entry, false);
  // The same for the day/instant conversions: one zone installed, in one place.
  assert.equal("installTimeZone" in entry, false);
});
