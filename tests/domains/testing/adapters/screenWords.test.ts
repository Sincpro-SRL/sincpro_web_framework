import {
  ENGLISH_SCREEN_WORDS,
  type ScreenWords,
  SPANISH_SCREEN_WORDS,
} from "@sincpro/web-framework/domains/testing/adapters/words";
import { ENGLISH_COPY, SPANISH_COPY } from "@sincpro/web-ui";
import { expect, test } from "vitest";

/** `./testing` runs in Node and cannot read web-ui's table: its words are written there again. */
test.each([
  ["English", ENGLISH_SCREEN_WORDS, ENGLISH_COPY],
  ["Spanish", SPANISH_SCREEN_WORDS, SPANISH_COPY],
] satisfies [string, ScreenWords, typeof SPANISH_COPY][])(
  "the word of an empty field is web-ui's: %s",
  (_language, words, copy) => {
    expect(copy.field?.unset).toBe(words.unset);
  },
);
