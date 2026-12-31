"use client";

import { keysOf } from "@sincpro/client-framework";
import type { AnyRecord } from "@sincpro/criteria";
import { keyFieldOf } from "@sincpro/web-framework/core/identity";
import { addManyOf, writtenLine } from "@sincpro/web-framework/core/lines";
import { knownModelOf } from "@sincpro/web-framework/core/models";
import { useEntityFor, useGlobalContext } from "@sincpro/web-framework/react/globalContext";
import { BATCH_LIMIT } from "@sincpro/web-framework/react/useBatch";
import type { LatestWriter } from "@sincpro/web-framework/react/useLatestWriter";
import { useRecordOpening } from "@sincpro/web-framework/web/entity/opening";
import { refusalNotice } from "@sincpro/web-framework/web/entity/records";
import type { LinesLook } from "@sincpro/web-framework/web/record/linesEditor/look";
import type { LinesModel } from "@sincpro/web-framework/web/record/linesEditor/model";
import { useToastIfAny } from "@sincpro/web-ui";

/**
 * «Agregar varios…»: the workspace's chooser of several on a many2one of the line (a product), one
 * new line per record chosen — its key set, the rest as «Agregar una línea» leaves it. `undefined`
 * when the lines are read, no many2one is the one to fill (`addManyOf`), or there is no workspace.
 *
 * The chosen are read once with a ceiling, as a many2many's are (`keysOf`, `BATCH_LIMIT`).
 */
export function useAddMany(
  { definition, declared, relationOf, isWritten }: LinesModel,
  list: LatestWriter<readonly AnyRecord[]>,
  newLine: () => AnyRecord,
  asked: LinesLook["addMany"],
): (() => void) | undefined {
  const { metas, operations } = useGlobalContext();
  const toast = useToastIfAny();
  const chooseMany = useRecordOpening()?.chooseMany;
  const field = isWritten ? addManyOf(definition, declared, asked) : undefined;
  const relation = field === undefined ? undefined : relationOf(field);
  const target = useEntityFor(relation?.target);
  if (relation === undefined || target === undefined || chooseMany === undefined)
    return undefined;
  return () =>
    chooseMany(
      target,
      (selection) => {
        void keysOf(selection, {
          transport: operations,
          entity: target,
          identity: keyFieldOf(knownModelOf(metas, target)),
          limit: BATCH_LIMIT,
        }).then(
          (keys) =>
            list.write((all) => [
              ...all,
              ...keys.map((key) =>
                writtenLine(definition, newLine(), { [relation.key]: key }),
              ),
            ]),
          (failure: unknown) => toast?.show(refusalNotice(failure)),
        );
      },
      "",
    );
}
