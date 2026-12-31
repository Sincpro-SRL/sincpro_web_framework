import { existsSync } from "node:fs";
import { join, resolve } from "node:path";

/** The `node_modules` with what this package installs: the repository's, which holds one for all of
 *  its packages. A program compiled in another folder is handed it, as an application has its own. */
export const INSTALLED = resolve(
  ["node_modules", "../../node_modules"].find((one) =>
    existsSync(join(one, "@sincpro/criteria")),
  ) ?? "node_modules",
);
