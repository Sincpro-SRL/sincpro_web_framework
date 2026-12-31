import "../../../.storybook/storybook.css";

import { memoryTransport, restOperations } from "@sincpro/client-framework";
import {
  installComposerCopy,
  SPANISH_COMPOSER_COPY,
  useWorkspace,
} from "@sincpro/web-composer";
import {
  Action,
  entityView,
  installFrameworkCopy,
  RecordScreen,
  SPANISH_FRAMEWORK_COPY,
  UserWorkspace,
} from "@sincpro/web-framework";
import { installCopy, SPANISH_COPY } from "@sincpro/web-ui";
import { createRoot } from "react-dom/client";

import { servidorVentas } from "../../../stories/support/servidor";
import {
  clienteMeta,
  clientes,
  type Factura,
  facturaMeta,
  facturas,
} from "../../../stories/support/ventas";

/** A small whole application, its backend in memory: what the browser tests of `./testing` use. */
installCopy(SPANISH_COPY);
installComposerCopy(SPANISH_COMPOSER_COPY);
installFrameworkCopy(SPANISH_FRAMEWORK_COPY);

const servidor = servidorVentas();
const transport = memoryTransport(servidor.tables, {
  latency: 40,
  handle: servidor.handle,
  draft: servidor.draft,
});
const operations = restOperations(transport);

/** Each action says what it was given in the page's title: the backend here keeps no record of it. */
function Invoice() {
  return (
    <RecordScreen entity={facturas}>
      <RecordScreen.Actions>
        <Action<Factura>
          id="confirmar"
          label="Emitir"
          command={facturas.operations.commands.confirmar}
        />
        <Action<Factura>
          id="observar"
          label="Observar…"
          ask={[{ name: "motivo", label: "Motivo", type: "string", required: true }]}
          run={async (_invoice: Factura, answers: Record<string, unknown>) => {
            if (answers["motivo"] === "imposible") throw new Error("No se puede observar.");
            document.title = `Observada: ${String(answers["motivo"])}`;
            return null;
          }}
        />
      </RecordScreen.Actions>
    </RecordScreen>
  );
}

const views = [
  entityView(facturas, { operations, name: "Facturas", record: Invoice }),
  entityView(clientes, { operations, name: "Clientes" }),
];

function Application() {
  const workspace = useWorkspace({ hash: true });
  return (
    <div className="flex h-dvh min-h-0 flex-col bg-ground">
      <UserWorkspace
        workspace={workspace}
        operations={operations}
        transport={transport}
        views={views}
        entities={[facturas, clientes]}
        metas={{ [facturas.key]: facturaMeta, [clientes.key]: clienteMeta }}
      />
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<Application />);
