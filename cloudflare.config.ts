import { bindings, defineConfig, defineWorker } from "cf/config";

export default defineConfig({
  worker: defineWorker({
    name: "rijidij",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-12-26",
    observability: {
      enabled: true,
      logs: {
        enabled: true,
      },
      traces: {
        enabled: true,
      },
    },
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ASSETS: bindings.assets(),
      DB: bindings.d1({
        // 🔧 Replace id with the UUID returned by: npx cf d1 create --name <property>-db
        id: "11111111-1111-4111-8111-111111111111",
        name: "rijidij-db",
      }),
      PHOTOS: bindings.r2({
        name: "rijidij-photos",
      }),
      SESSION_SECRET: bindings.secret(),
    },
  }),
});
