import {
  numberOfSystems,
  testSystem,
} from "@sincpro/web-framework/domains/testing/adapters/system";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const TWO = JSON.stringify([
  {
    SINCPRO_TEST_ADDRESS__WEB: "http://first",
    SINCPRO_TEST_SERVICE__SHOP: "http://first-shop",
  },
  {
    SINCPRO_TEST_ADDRESS__WEB: "http://second",
    SINCPRO_TEST_SERVICE__SHOP: "http://second-shop",
  },
]);

beforeEach(() => {
  vi.stubEnv("SINCPRO_TEST_SYSTEMS", undefined);
  vi.stubEnv("TEST_PARALLEL_INDEX", undefined);
});
afterEach(() => vi.unstubAllEnvs());

it("each worker takes the system of its number", () => {
  vi.stubEnv("SINCPRO_TEST_SYSTEMS", TWO);
  expect(numberOfSystems()).toBe(2);
  expect(testSystem().address("web")).toBe("http://first");
  vi.stubEnv("TEST_PARALLEL_INDEX", "1");
  expect(testSystem().address("web")).toBe("http://second");
  expect(testSystem().testEnvironment("shop")).toBe("http://second-shop");
});

it("one system declared alone is read the same way", () => {
  vi.stubEnv("SINCPRO_TEST_ADDRESS__WEB", "http://alone");
  expect(numberOfSystems()).toBe(1);
  expect(testSystem().address("web")).toBe("http://alone");
});

it("a worker without a system, and a process nobody declared, are said", () => {
  vi.stubEnv("SINCPRO_TEST_SYSTEMS", TWO);
  expect(() => testSystem().address("mail")).toThrow(/SINCPRO_TEST_ADDRESS__MAIL/);
  vi.stubEnv("TEST_PARALLEL_INDEX", "2");
  expect(() => testSystem().address("web")).toThrow(/workers: numberOfSystems\(\)/);
});
