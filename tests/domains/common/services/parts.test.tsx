import assert from "node:assert/strict";

import { CollectionList, RecordScreen } from "@sincpro/web-framework";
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
