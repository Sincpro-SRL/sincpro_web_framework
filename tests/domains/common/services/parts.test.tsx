import assert from "node:assert/strict";

import { CollectionList, RecordScreen } from "@sincpro/web-framework";
import { resolveParts } from "@sincpro/web-framework/domains/common/services/parts";
import { isValidElement } from "react";
import { renderToString } from "react-dom/server";
import { test } from "vitest";

test("a part written where no root resolves it says so, instead of drawing nothing", () => {
  // Wrapped in an element of its own, outside a record screen: web-ui would never find it.
  assert.throws(
    () =>
      renderToString(
        <div>
          <RecordScreen.Audit />
        </div>,
      ),
    /RecordScreen\.Audit is drawn by its root/,
  );
  assert.throws(
    () => renderToString(<CollectionList.Pager />),
    /CollectionList\.Pager is drawn by its root/,
  );
});

test("what is written under a fragment never shares a key with what is beside it", () => {
  const nodes = resolveParts(
    <>
      <p>one</p>
      <>
        <p>two</p>
        <p>three</p>
      </>
    </>,
    undefined,
  );
  const keys = nodes.map((one) => (isValidElement(one) ? one.key : null));
  assert.equal(keys.length, 3);
  assert.equal(new Set(keys).size, 3);
});
