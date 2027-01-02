"use client";

import type { CollectionDefinition } from "@sincpro/client-framework";
import { keysOf } from "@sincpro/client-framework/collections";
import { keyFieldOf, knownModelOf } from "@sincpro/client-framework/fields";
import { useGlobalContext } from "@sincpro/client-framework/react";
import { addManyOf, writtenLine } from "@sincpro/client-framework/records";
import { BATCH_LIMIT, type LatestWriter } from "@sincpro/client-framework/screens";
import type { AnyRecord } from "@sincpro/criteria";
import type { LinesLook } from "@sincpro/web-framework/domains/records/components/linesEditor/look";
import type { LinesModel } from "@sincpro/web-framework/domains/records/components/linesEditor/model";
import {
  refusalNotice,
  useRecordOpening,
} from "@sincpro/web-framework/domains/relations/entrypoints";
import { chosenFrom } from "@sincpro/web-framework/domains/relations/entrypoints/internal";
import { useToastIfAny } from "@sincpro/web-ui";

/**
 * «Agregar varios…»: the workspace's chooser of several on a many2one of the line (a product), one
 * new line per record chosen — its key set, the rest as «Agregar una línea» leaves it. `undefined`
 * when the lines are read, no many2one is the one to fill (`addManyOf`), or there is no workspace.
 *
 * The chosen are read once with a ceiling, as a many2many's are (`keysOf`, `BATCH_LIMIT`).
 */
export function useAddMany(
  { definition, declared, relationOf, chosenFromOf, isWritten }: LinesModel,
  list: LatestWriter<readonly AnyRecord[]>,
  newLine: () => AnyRecord,
  asked: LinesLook["addMany"],
): (() => void) | undefined {
  const { metas, operations } = useGlobalContext();
  const toast = useToastIfAny();
  const chooseMany = useRecordOpening()?.chooseMany;
  const field = isWritten ? addManyOf(definition, declared, asked) : undefined;
  const relation = field === undefined ? undefined : relationOf(field);
  // Their own list is what is opened to choose several: what has none is added line by line.
  const from = field === undefined ? undefined : chosenFromOf(field);
  const target = from && chosenFrom(from).target;
  if (relation === undefined || target === undefined || chooseMany === undefined)
    return undefined;
  return () =>
    chooseMany(
      target,
      (selection) => {
        void keysOf(target.collection as CollectionDefinition<AnyRecord>, selection, {
          operations,
          identity: keyFieldOf(knownModelOf(metas, target) ?? target),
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
