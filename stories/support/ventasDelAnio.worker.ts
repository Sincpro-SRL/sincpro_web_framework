import { answerInWorker, cachedSource, fromLoader } from "@sincpro/client-framework/sources";

import { ventaMeta, ventasDelAnio } from "./ventasDelAnio";

/** The other thread of story 145: it has the sales, and answers what the page asks of them. An
 *  application reads them here from its file: `fromParquet("/reports/sales-2026.parquet")`. */
answerInWorker(
  self,
  cachedSource(fromLoader(() => ventasDelAnio(300_000), { meta: ventaMeta })),
);
