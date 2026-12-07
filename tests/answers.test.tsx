import { Action, type AnswersOf, ServiceButton } from "@sincpro/web-framework";
import { expectTypeOf, test } from "vitest";

/** Typed only: what TypeScript says `run` receives, checked by `make typecheck`. */

type Colegiado = { id: string; situacion: "ACTIVO" | "SUSPENDIDO"; areas: string[] };

const BAJAS = [
  { value: "SUSPENDIDO", label: "Suspendido" },
  { value: "RETIRADO", label: "Retirado" },
] as const;

test("a choice answers its values; a field not required may be missing", () => {
  type Baja = AnswersOf<
    readonly [
      { name: "situacion"; label: "Situación"; choices: typeof BAJAS; required: true },
      { name: "motivo"; label: "Motivo"; widget: "textarea" },
    ]
  >;
  expectTypeOf<Baja>().toEqualTypeOf<{
    readonly situacion: "SUSPENDIDO" | "RETIRADO";
    readonly motivo: string | undefined;
  }>();
});

test("a list with choices answers a list of them; number and boolean as they are", () => {
  type Varios = AnswersOf<
    readonly [
      {
        name: "areas";
        type: "text[]";
        choices: readonly { value: "PAGOS"; label: "Pagos" }[];
      },
      { name: "etiquetas"; type: "text[]"; required: true },
      { name: "monto"; type: "number"; required: true },
      { name: "aviso"; type: "boolean"; required: true },
    ]
  >;
  expectTypeOf<Varios["areas"]>().toEqualTypeOf<"PAGOS"[] | undefined>();
  expectTypeOf<Varios["etiquetas"]>().toEqualTypeOf<string[]>();
  expectTypeOf<Varios["monto"]>().toEqualTypeOf<number>();
  expectTypeOf<Varios["aviso"]>().toEqualTypeOf<boolean>();
});

test("a field of the entity named by itself answers its type on the subject", () => {
  type PorNombre = AnswersOf<readonly ["areas"], Colegiado>;
  expectTypeOf<PorNombre["areas"]>().toEqualTypeOf<string[] | undefined>();
});

test("fields not written out still answer a record of unknown, as before", () => {
  expectTypeOf<AnswersOf<readonly { name: string; label: string }[]>>().toEqualTypeOf<
    Readonly<Record<string, unknown>>
  >();
});

test("<Action> and <ServiceButton> infer what run receives from their ask", () => {
  void (
    <Action
      id="baja"
      label="Dar de baja…"
      ask={[
        { name: "situacion", label: "Situación", choices: BAJAS, required: true },
        { name: "motivo", label: "Motivo", widget: "textarea" },
      ]}
      run={(colegiado: Colegiado, asked) => {
        expectTypeOf(colegiado).toEqualTypeOf<Colegiado>();
        expectTypeOf(asked.situacion).toEqualTypeOf<"SUSPENDIDO" | "RETIRADO">();
        expectTypeOf(asked.motivo).toEqualTypeOf<string | undefined>();
      }}
    />
  );
  void (
    <ServiceButton
      label="Rechazar…"
      ask={[{ name: "motivo", label: "Motivo", required: true }]}
      run={async ({ motivo }) => {
        expectTypeOf(motivo).toEqualTypeOf<string>();
      }}
    />
  );
  // Without ask, as before.
  void (
    <Action
      id="pasivo"
      label="Pasar a pasivo"
      run={(_c: Colegiado, asked) => {
        expectTypeOf(asked).toEqualTypeOf<Readonly<Record<string, unknown>>>();
      }}
    />
  );
});
