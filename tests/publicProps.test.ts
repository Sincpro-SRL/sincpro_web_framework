import assert from "node:assert/strict";
import { join } from "node:path";

import ts from "typescript";
import { test } from "vitest";

const ROOT = join(import.meta.dirname, "..");

/**
 * Every public component that is generic, and every generic part of one (`RecordScreen.Related`),
 * with whether what it takes has a name an application can import. Read with the compiler: a part
 * is a function under another name, put on its root.
 */
function genericComponents(): { component: string; named: boolean }[] {
  const { options } = ts.getParsedCommandLineOfConfigFile(
    join(ROOT, "tsconfig.json"),
    { noEmit: true },
    { ...ts.sys, onUnRecoverableConfigFileDiagnostic: () => {} },
  )!;
  const entry = join(ROOT, "src/index.ts");
  const program = ts.createProgram([entry], options);
  const checker = program.getTypeChecker();
  const exported = checker.getExportsOfModule(
    checker.getSymbolAtLocation(program.getSourceFile(entry)!)!,
  );
  const names = new Set(exported.map((one) => one.name));
  const found: { component: string; named: boolean }[] = [];

  const read = (component: string, symbol: ts.Symbol, isPart: boolean) => {
    const at = symbol.valueDeclaration;
    if (at === undefined || !/^[A-Z][a-z]/.test(component.split(".").at(-1)!)) return;
    const type = checker.getTypeOfSymbolAtLocation(symbol, at);
    const signature = type.getCallSignatures()[0];
    const props = signature?.getParameters()[0];
    if (signature?.typeParameters !== undefined && props !== undefined) {
      // `EntityList` takes its `EntityListProps` and a tree: the name is its own, not the whole's.
      const name = checker.getTypeOfSymbolAtLocation(props, at).aliasSymbol?.name;
      found.push({
        component,
        named: names.has(`${component}Props`) || (name !== undefined && names.has(name)),
      });
    }
    if (!isPart)
      for (const part of checker.getPropertiesOfType(type))
        read(`${component}.${part.name}`, part, true);
  };
  for (const one of exported)
    read(
      one.name,
      one.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(one) : one,
      false,
    );
  return found;
}

test("what a generic component takes has a name an application can write", () => {
  // Wrapping one, an application types what it takes. `ComponentProps<typeof EntityPicker>` would
  // answer it for a component with no type parameter; of a generic one it loses the record's type.
  const components = genericComponents();
  const read = new Set(components.map((one) => one.component));
  for (const one of ["EntityPicker", "RecordScreen.Related", "EntityList.Column"])
    assert.ok(read.has(one), `${one} was read`);
  assert.deepEqual(
    components.filter((one) => !one.named).map((one) => one.component),
    [],
  );
});
