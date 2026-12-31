import assert from "node:assert/strict";

import { tracerResource } from "@sincpro/web-framework/telemetry";

assert.deepEqual(
  tracerResource({
    endpoint: "https://otlp.example.com/v1/traces",
    release: "billing-web:1.4.0",
    environment: "production",
  }),
  {
    "service.name": "billing-web",
    "service.version": "1.4.0",
    release: "billing-web:1.4.0",
    "deployment.environment.name": "production",
  },
);
