import assert from "node:assert/strict";

import {
  ENGLISH_FRAMEWORK_COPY,
  frameworkCopy,
  installFrameworkCopy,
  SPANISH_FRAMEWORK_COPY,
} from "@sincpro/web-framework/core/copy";
import { afterEach, test } from "vitest";

afterEach(() => installFrameworkCopy(ENGLISH_FRAMEWORK_COPY));

test("a word the installed table does not say is read in English, never as nothing", () => {
  // The table of an application written before the version that added a word, or a section.
  const { interaction: _interaction, ...older } = SPANISH_FRAMEWORK_COPY;
  installFrameworkCopy({ ...older, list: { trash: "Archivo" } });
  assert.equal(frameworkCopy().list.trash, "Archivo");
  assert.equal(frameworkCopy().list.search, ENGLISH_FRAMEWORK_COPY.list.search);
  assert.equal(
    frameworkCopy().interaction.someoneFirst,
    ENGLISH_FRAMEWORK_COPY.interaction.someoneFirst,
  );
  assert.equal(frameworkCopy().value.yes, SPANISH_FRAMEWORK_COPY.value.yes);
});
