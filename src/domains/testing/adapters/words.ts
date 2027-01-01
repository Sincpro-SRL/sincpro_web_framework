import {
  ENGLISH_FRAMEWORK_COPY,
  type FrameworkCopy,
  SPANISH_FRAMEWORK_COPY,
} from "@sincpro/web-framework/domains/common/infrastructure/copy";

/**
 * The words of the buttons the stack draws by itself — not the application's —, which a browser
 * test presses: a window's confirmation, a record's «Save».
 *
 * Context: `confirm` and `proceed` are this package's (`FrameworkCopy.command`). `save`, `discard`,
 * `close` and `unset` are web-ui's, whose table cannot be read here: its module loads stylesheets, which
 * Node — where Playwright runs — refuses.
 */
export type ScreenWords = {
  /** Sends what an action asked. */
  confirm: string;
  /** Does what an action that destroys said it would do. */
  proceed: string;
  save: string;
  discard: string;
  close: string;
  /** What a field only read says when it has no value. */
  unset: string;
};

const wordsOf = (
  { command }: FrameworkCopy,
  drawn: Pick<ScreenWords, "save" | "discard" | "close" | "unset">,
): ScreenWords => ({ confirm: command.send, proceed: command.confirm, ...drawn });

/**
 * The words of the stack's buttons in English: what a test presses unless it says otherwise.
 */
export const ENGLISH_SCREEN_WORDS: ScreenWords = wordsOf(ENGLISH_FRAMEWORK_COPY, {
  save: "Save",
  discard: "Discard",
  close: "Close",
  unset: "not set",
});

/** The same in Spanish, for an application that installs the Spanish copy. */
export const SPANISH_SCREEN_WORDS: ScreenWords = wordsOf(SPANISH_FRAMEWORK_COPY, {
  save: "Guardar",
  discard: "Descartar",
  close: "Cerrar",
  unset: "sin definir",
});
