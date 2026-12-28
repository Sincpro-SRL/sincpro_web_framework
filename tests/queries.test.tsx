import assert from "node:assert/strict";

import {
  BoundedContext,
  Command,
  configureProcess,
  memoryTransport,
  restOperations,
  servicesWith,
  TransportError,
} from "@sincpro/client-framework";
import { memoryLogger } from "@sincpro/client-framework/testing";
import {
  FrameworkProvider,
  HydrationBoundary,
  useServiceQuery,
} from "@sincpro/web-framework";
import {
  getQueryData,
  prefetchQueries,
  QueryCache,
  queryKeyOf,
} from "@sincpro/web-framework/core";
import { renderToString } from "react-dom/server";
import { afterEach, test } from "vitest";

afterEach(() => configureProcess());

/** What a use case returns as it is: a class instance, a date, a function beside its data. */
class Course {
  constructor(
    readonly id: string,
    readonly starts: Date,
  ) {}
  late = () => false;
}

type Courses = { city: string; next: Course[] };

class CommandReadCourses extends Command<Courses> {
  constructor(readonly city: string) {
    super();
  }
}

class CommandReadCourse extends Command<string> {
  constructor(readonly id: string) {
    super();
  }
}

const { Feature } = servicesWith<Record<never, never>>();

/** A bounded context whose use cases count what they were asked, and fail as told. */
function coursesContext(fail?: unknown) {
  const asked: string[] = [];
  const coursesBoundedContext = new BoundedContext("courses");
  coursesBoundedContext.feature(CommandReadCourses)(
    class ReadCourses extends Feature<CommandReadCourses, Courses> {
      async execute(command: CommandReadCourses) {
        asked.push(command.city);
        if (fail !== undefined) throw fail;
        return {
          city: command.city,
          next: [new Course("C-1", new Date("2026-12-01T13:00:00.000Z"))],
        };
      }
    },
  );
  coursesBoundedContext.feature(CommandReadCourse)(
    class ReadCourse extends Feature<CommandReadCourse, string> {
      async execute(command: CommandReadCourse) {
        asked.push(command.id);
        return command.id === "none"
          ? (undefined as unknown as string)
          : `course ${command.id}`;
      }
    },
  );
  return { coursesBoundedContext, asked };
}

test("a query's key is its bounded context, its Command's registered identity and its values", () => {
  const { coursesBoundedContext } = coursesContext();
  const other = new BoundedContext("shop");

  assert.equal(
    queryKeyOf(coursesBoundedContext, new CommandReadCourses("Oruro")),
    'courses|courses.CommandReadCourses|{"city":"Oruro"}',
  );
  assert.notEqual(
    queryKeyOf(coursesBoundedContext, new CommandReadCourses("La Paz")),
    queryKeyOf(coursesBoundedContext, new CommandReadCourses("Oruro")),
  );
  assert.notEqual(
    queryKeyOf(other, new CommandReadCourses("Oruro")),
    queryKeyOf(coursesBoundedContext, new CommandReadCourses("Oruro")),
  );
});

test("the cache fetches a query once for everyone who asks at the same time", async () => {
  const cache = new QueryCache();
  let fetched = 0;
  const run = () => {
    fetched += 1;
    return Promise.resolve("ready");
  };

  cache.fetch("k", run);
  cache.fetch("k", run);
  await new Promise((done) => setTimeout(done, 0));
  cache.fetch("k", run);

  assert.equal(fetched, 1);
  assert.deepEqual(cache.getState("k"), {
    status: "ready",
    response: "ready",
    error: null,
    stale: false,
  });
});

test("an invalidated query keeps its Response on screen until the new one lands", async () => {
  const cache = new QueryCache();
  let n = 0;
  const run = () => Promise.resolve(`response ${++n}`);
  cache.fetch("k", run);
  await new Promise((done) => setTimeout(done, 0));
  const seen: string[] = [];
  cache.subscribe("k", () => seen.push(String(cache.getState("k")?.response)));

  cache.invalidate("k");
  assert.equal(cache.getState("k")?.status, "ready");
  assert.equal(cache.getState("k")?.stale, true);
  cache.fetch("k", run);
  await new Promise((done) => setTimeout(done, 0));

  assert.equal(cache.getState("k")?.response, "response 2");
  assert.deepEqual(seen, ["response 1", "response 2"]);
});

test("a write to what a query follows marks it stale even while no screen shows it", async () => {
  const cache = new QueryCache();
  let n = 0;
  const run = () => Promise.resolve(`pending ${++n}`);
  // The panel read it and left — the list where the order is approved is on screen now.
  cache.fetch("panel", run);
  cache.follow("panel", ["Order"]);
  await new Promise((done) => setTimeout(done, 0));
  assert.equal(cache.getState("panel")?.stale, false);

  cache.changed({ operation: "shop.ApproveOrder", entities: ["Payment"], keys: {} });
  assert.equal(cache.getState("panel")?.stale, false);
  cache.changed({ operation: "shop.ApproveOrder", entities: ["Order"], keys: {} });
  assert.equal(cache.getState("panel")?.stale, true);

  // Back on the panel: the old Response is drawn at once, and fetched again because it is stale.
  cache.fetch("panel", run);
  await new Promise((done) => setTimeout(done, 0));
  assert.equal(cache.getState("panel")?.response, "pending 2");
  assert.equal(cache.getState("panel")?.stale, false);
});

test("invalidated while it was fetched, a query is fetched again: it may predate the write", async () => {
  const cache = new QueryCache();
  let n = 0;
  cache.fetch("k", () => Promise.resolve(++n));
  cache.invalidate("k");
  await new Promise((done) => setTimeout(done, 0));

  assert.equal(cache.getState("k")?.stale, true);
  cache.fetch("k", () => Promise.resolve(++n));
  await new Promise((done) => setTimeout(done, 0));
  assert.deepEqual(cache.getState("k"), {
    status: "ready",
    response: 2,
    error: null,
    stale: false,
  });
});

test("a failure leaves no Response, and a use case that throws before it returns is one", async () => {
  const cache = new QueryCache();
  const boom = new Error("boom");
  cache.fetch("k", () => {
    throw boom;
  });
  await new Promise((done) => setTimeout(done, 0));

  assert.deepEqual(cache.getState("k"), {
    status: "failed",
    response: undefined,
    error: boom,
    stale: false,
  });
});

test("cleared, nothing of the last session is shown — not even a Response on its way", async () => {
  const cache = new QueryCache();
  cache.fetch("mine", () => Promise.resolve("Ana's orders"));
  await new Promise((done) => setTimeout(done, 0));
  cache.subscribe("mine", () => undefined);
  let answer: (value: string) => void = () => undefined;
  cache.invalidate("mine");
  cache.fetch("mine", () => new Promise<string>((done) => (answer = done)));
  await new Promise((done) => setTimeout(done, 0));

  cache.clear();
  assert.equal(cache.getState("mine")?.status, "loading");
  answer("Ana's orders, again");
  await new Promise((done) => setTimeout(done, 0));

  assert.equal(cache.getState("mine")?.response, undefined);
  cache.fetch("mine", () => Promise.resolve("Beto's orders"));
  await new Promise((done) => setTimeout(done, 0));
  assert.equal(cache.getState("mine")?.response, "Beto's orders");
});

test("cleared, a query nobody shows is forgotten", async () => {
  const cache = new QueryCache();
  cache.fetch("k", () => Promise.resolve(1));
  await new Promise((done) => setTimeout(done, 0));
  cache.clear();
  assert.equal(cache.getState("k"), undefined);
});

test("of the Responses nobody shows, the last hundred left are kept; one on screen always is", async () => {
  const cache = new QueryCache();
  const show = async (key: string) => {
    const leave = cache.subscribe(key, () => {});
    cache.fetch(key, () => Promise.resolve(key));
    await new Promise((done) => setTimeout(done, 0));
    return leave;
  };
  const isKept = (key: string) => cache.getState(key) !== undefined;
  await show("the one on screen");
  (await show("course 0"))();
  (await show("course 1"))();
  for (let course = 2; course < 100; course += 1) (await show(`course ${course}`))();
  assert.equal(isKept("course 0"), true);

  // Seen again, it is the last one left; the next in line goes.
  (await show("course 0"))();
  (await show("course 100"))();
  assert.equal(isKept("course 0"), true);
  assert.equal(isKept("course 1"), false);
  assert.equal(isKept("the one on screen"), true);
});

test("a hydrated Response is kept unless the cache already has the query", () => {
  const cache = new QueryCache();
  cache.hydrate("k", "from the server");
  cache.hydrate("k", "another");
  assert.equal(cache.getState("k")?.response, "from the server");
  cache.setResponse("k", "prefetched again");
  assert.equal(cache.getState("k")?.response, "prefetched again");
});

test("prefetched Responses cross as plain JSON, by query key: data, never instances", async () => {
  const { coursesBoundedContext } = coursesContext();

  const state = await prefetchQueries([
    [coursesBoundedContext, new CommandReadCourses("Oruro")],
  ]);

  const key = queryKeyOf(coursesBoundedContext, new CommandReadCourses("Oruro"));
  assert.deepEqual(state, {
    [key]: { city: "Oruro", next: [{ id: "C-1", starts: "2026-12-01T13:00:00.000Z" }] },
  });
  const course = (state[key] as { next: object[] }).next[0];
  assert.equal(Object.getPrototypeOf(course), Object.prototype);
});

test("a page reads a prefetched Response by its query — its title, its description", async () => {
  const { coursesBoundedContext } = coursesContext();
  const state = await prefetchQueries([
    [coursesBoundedContext, new CommandReadCourses("Oruro")],
  ]);

  const read = getQueryData(state, coursesBoundedContext, new CommandReadCourses("Oruro"));
  assert.equal(read?.city, "Oruro");
  assert.equal(
    getQueryData(state, coursesBoundedContext, new CommandReadCourses("Sucre")),
    undefined,
  );
});

test("a query that fails is left out, with one line naming its Command", async () => {
  const logs = memoryLogger();
  configureProcess({ logger: { engine: logs } });
  const { coursesBoundedContext } = coursesContext(new TypeError("x is undefined"));

  const state = await prefetchQueries([
    [coursesBoundedContext, new CommandReadCourses("Oruro")],
  ]);

  assert.deepEqual(state, {});
  const lines = logs.records.filter((line) => /read on the server failed/.test(line.message));
  assert.equal(lines.length, 1);
  assert.equal(lines[0]?.level, "warn");
  assert.deepEqual(lines[0]?.attributes, {
    what: "courses.CommandReadCourses",
    "error.type": "TypeError",
    "error.kind": "internal",
    "error.message": "x is undefined",
  });
});

test("a refusal says its kind, never its message", async () => {
  const logs = memoryLogger();
  configureProcess({ logger: { engine: logs } });
  const { coursesBoundedContext } = coursesContext(
    new TransportError("/courses/Oruro", 404, null),
  );

  await prefetchQueries([[coursesBoundedContext, new CommandReadCourses("Oruro")]]);

  const line = logs.records.find((one) => /read on the server failed/.test(one.message));
  assert.deepEqual(line?.attributes, {
    what: "courses.CommandReadCourses",
    "error.type": "TransportError",
    "error.kind": "not_found",
  });
});

test("a Command that returns nothing is left out, without a line", async () => {
  const logs = memoryLogger();
  configureProcess({ logger: { engine: logs } });
  const { coursesBoundedContext } = coursesContext();

  assert.deepEqual(
    await prefetchQueries([[coursesBoundedContext, new CommandReadCourse("none")]]),
    {},
  );
  assert.equal(
    logs.records.filter((line) => /read on the server failed/.test(line.message)).length,
    0,
  );
});

test("hydrated, the screen renders on the server what was prefetched there, once — only for that query", async () => {
  const { coursesBoundedContext, asked } = coursesContext();
  function Next({ city }: { city: string }) {
    const courses = useServiceQuery(coursesBoundedContext, new CommandReadCourses(city));
    return <p>{`${courses.status}:${courses.response?.next[0]?.id ?? "-"}`}</p>;
  }

  const state = await prefetchQueries([
    [coursesBoundedContext, new CommandReadCourses("Oruro")],
  ]);
  const html = renderToString(
    <FrameworkProvider operations={restOperations(memoryTransport({}))} locale="es">
      <HydrationBoundary state={state}>
        <Next city="Oruro" />
        <Next city="La Paz" />
      </HydrationBoundary>
    </FrameworkProvider>,
  );

  assert.equal(html, "<p>ready:C-1</p><p>loading:-</p>");
  assert.deepEqual(asked, ["Oruro"], "only the server's prefetch: rendering fetched nothing");
});
