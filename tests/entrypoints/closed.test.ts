import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import * as clientCollections from "@sincpro/client-framework/collections";
import * as clientEntities from "@sincpro/client-framework/entities";
import * as clientRecords from "@sincpro/client-framework/records";
import * as clientScreens from "@sincpro/client-framework/screens";
import * as entry from "@sincpro/web-framework";
import { test } from "vitest";

/**
 * What a built-in screen does, an application can do with public pieces: a name one domain gives
 * another and no application (`entrypoints/internal.ts`) says here which public one does the same, or
 * that it is a detail nobody would ask for.
 *
 * Context: a screen was «extensible» until somebody wanted one's own list with the framework's export
 * in it, and found the gesture closed. A new closed name fails here until it says why.
 */
type Reason = { by: readonly string[] } | { detail: string };

const CLOSED: Readonly<Record<string, Reason>> = {
  // actions
  ActionScope: { by: ["useActions"] },
  useActionScope: { by: ["useActions"] },
  dockActionOf: { by: ["useActions"] },
  rowActionOf: { by: ["useActions"] },
  ButtonAction: { by: ["useCommandAction", "useServiceAction"] },
  useDockedAction: { by: ["useCommandAction", "useServiceAction"] },
  AskFields: { by: ["Action", "askFormOf", "ValueControl"] },
  useAskFormOf: { by: ["askFormOf"] },
  // common
  inDocumentOrder: { detail: "the order two marks are written in" },
  kindsIn: { by: ["partsIn"] },
  topOf: { by: ["partsIn"] },
  written: { by: ["filled"] },
  useCursorOnOpen: { detail: "where the cursor starts in a window" },
  pageCopy: { by: ["frameworkCopy"] },
  stagesCopy: { by: ["frameworkCopy"] },
  windowTitle: { by: ["frameworkCopy"] },
  workspaceCopy: { by: ["frameworkCopy"] },
  // fields
  FilesShown: { by: ["FileShown"] },
  KeyName: { by: ["useNameOf"] },
  over: { by: ["presented"] },
  partLookOf: { by: ["presentationOf"] },
  RecordStateOf: { detail: "the type of what a record's state holds, by its usual names" },
  stateToneOf: { by: ["presentationOf", "choiceTagOf"] },
  tonesOf: { by: ["presentationOf", "choiceTagOf"] },
  // collections
  reloadControlOf: { by: ["AutoReloadControl", "useAutoReload"] },
  wayOf: { by: ["stagesOf"] },
  writtenFacesOf: { detail: "which faces a list's tree writes, for a list made of another" },
  // entities
  opensIn: { by: ["targetsFor"] },
  openOptions: { by: ["useOpen", "targetsFor"] },
  PlacesOfPage: { detail: "what a page answers of a workspace's places" },
  // records
  handInTyped: { by: ["dirtyOf"] },
  LifecycleButtons: { by: ["RecordLifecycle", "useRecordLifecycleActions"] },
  // relations
  chosenFrom: { by: ["RecordPicker", "RecordTags"] },
  collectionOf: { by: ["useDefinition"] },
  isSearched: { detail: "whether a target has a collection to choose from" },
  targetFor: { by: ["entityFor"] },
  useOpeningOf: { by: ["useRecordOpening"] },
  useTarget: { by: ["useEntityFor"] },
  // views
  actionsIn: { by: ["entityView"] },
  createViewActions: { detail: "what ⌘K reads of the screens of one workspace" },
  ViewActionsContext: { detail: "what ⌘K reads of the screens of one workspace" },
  useOfferedInSearch: { by: ["RecordScreen", "AggregatesScreen"] },
  inSameView: { by: ["defineView"] },
  OpensOnPage: { by: ["RecordOpeningProvider"] },
  placementIn: { by: ["useRecordPlacement"] },
  redefinedView: { detail: "a copy of a view with other members" },
  useViewApi: { by: ["useOpen", "useReplace"] },
  useViewAround: { by: ["useOpen", "useReplace", "useRecordPlacement"] },
  useViewOf: { by: ["useRecordScreen"] },
  useWindowPhone: { detail: "the width a phone begins at" },
};

const DOMAINS = join("src", "domains");

/** The names one domain gives another and no application, by the door that gives them. */
const given = readdirSync(DOMAINS)
  .map((domain) => join(DOMAINS, domain, "entrypoints", "internal.ts"))
  .filter((door) => existsSync(door))
  .flatMap((door) =>
    [...readFileSync(door, "utf8").matchAll(/export (?:type )?\{([^}]*)\}/g)].flatMap(
      (found) =>
        (found[1] ?? "")
          .split(",")
          .map((one) => one.trim().replace(/^type /, ""))
          .filter((one) => one !== ""),
    ),
  );

test("every closed name says which public one does the same, or why nobody would ask for it", () => {
  assert.deepEqual([...given].sort(), Object.keys(CLOSED).sort());
});

/** Where an application takes a public piece from: this package, or the client's doors of what it draws. */
const PUBLIC = {
  ...clientCollections,
  ...clientRecords,
  ...clientEntities,
  ...clientScreens,
  ...entry,
};

test("the public piece each one names is there", () => {
  const missing = Object.entries(CLOSED).flatMap(([name, reason]) =>
    "by" in reason
      ? reason.by.filter((one) => !(one in PUBLIC)).map((one) => `${name} -> ${one}`)
      : [],
  );
  assert.deepEqual(missing, []);
});
