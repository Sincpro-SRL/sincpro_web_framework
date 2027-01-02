import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

import { configureProcess } from "@sincpro/client-framework";
import { reportError } from "@sincpro/client-framework/observability";
import { glitchtipReporter } from "@sincpro/web-framework/errors";
import { afterAll, beforeAll, test } from "vitest";

/** A GlitchTip: it keeps the tags of every event an envelope carries. */
let server: Server;
let dsn = "";
const events: { tags?: Record<string, string> }[] = [];

beforeAll(async () => {
  server = createServer((request, response) => {
    let body = "";
    request.on("data", (chunk: Buffer) => (body += chunk.toString()));
    request.on("end", () => {
      const lines = body.split("\n").filter((line) => line.trim() !== "");
      for (let at = 1; at + 1 < lines.length; at += 2) {
        const item = JSON.parse(lines[at] ?? "{}") as { type?: string };
        if (item.type === "event") events.push(JSON.parse(lines[at + 1] ?? "{}"));
      }
      response.writeHead(200, { "content-type": "application/json" }).end("{}");
    });
  });
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  dsn = `http://public@127.0.0.1:${(server.address() as AddressInfo).port}/1`;
});

afterAll(async () => {
  configureProcess();
  await new Promise((closed) => server.close(closed));
});

async function arrived(count: number): Promise<void> {
  for (let tries = 0; tries < 100 && events.length < count; tries += 1)
    await new Promise((later) => setTimeout(later, 20));
}

test("the browser's report of a page that broke on the server carries its digest", async () => {
  configureProcess({ reporter: glitchtipReporter({ dsn }) });
  // What Next hands a route's error boundary: the server's message is gone, its digest stays.
  const broke = Object.assign(
    new Error("An error occurred in the Server Components render."),
    {
      digest: "2338475",
    },
  );
  reportError(broke, "portal");
  reportError(new Error("a click handler broke"), "portal");
  await arrived(2);
  const [page, click] = events;
  // The same tag the server's report has (`./errors/server`): the two are one failure.
  assert.equal(page?.tags?.["digest"], "2338475");
  assert.equal(page?.tags?.["sincpro.use_case"], "portal");
  // A failure with no digest is not tagged with an empty one.
  assert.equal(click?.tags?.["digest"], undefined);
});
