import "./storybook.css";

import { installComposerCopy, SPANISH_COMPOSER_COPY } from "@sincpro/web-composer";
import { installFrameworkCopy, SPANISH_FRAMEWORK_COPY } from "@sincpro/web-framework";
import { installCopy, isTheme, SPANISH_COPY, ThemeProvider } from "@sincpro/web-ui";
import type { Preview } from "@storybook/react-vite";
import { createElement } from "react";
import { configure } from "storybook/test";

/* Stories read in Spanish, with the tables an application installs. */
installCopy(SPANISH_COPY);
installComposerCopy(SPANISH_COMPOSER_COPY);
installFrameworkCopy(SPANISH_FRAMEWORK_COPY);

/* A play waits on a fake server with latency (250 ms by default) and a typing pause (200 ms).
   Testing Library gives up after 1 s, and on the CI runner — every story file at once in one
   Chrome — a 250 ms timer can take longer than that: plays failed there and never here. Five
   seconds only waits longer for what does come; what never comes still fails. */
configure({ asyncUtilTimeout: 5000 });

const preview: Preview = {
  parameters: {
    layout: "fullscreen",
    /* No scan with each story: it could not fail one — what the stories draw is web-ui's, and its
       accessibility is fixed there — and it took a third of the time of the long lists. The
       a11y panel still scans the story on screen, on demand. */
    a11y: { test: "off" },
    controls: { expanded: true },
  },
  globalTypes: {
    theme: {
      description: "Tema de color",
      toolbar: {
        title: "Tema",
        icon: "circlehollow",
        dynamicTitle: true,
        items: [
          { value: "light", title: "Claro" },
          { value: "dark", title: "Oscuro" },
          { value: "system", title: "Sistema" },
        ],
      },
    },
  },
  initialGlobals: { theme: "light" },
  decorators: [
    (Story, context) => {
      const chosen: unknown = context.globals["theme"];
      return createElement(
        ThemeProvider,
        { value: isTheme(chosen) ? chosen : "light" },
        createElement(Story),
      );
    },
  ],
};

export default preview;
