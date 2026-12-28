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
        id: "65c510ab-0731-4be7-8153-197a3f6e304c",
        name: "rijidij-db",
      }),
      PHOTOS: bindings.r2({
        name: "rijidij-photos",
      }),
      // Tier 1 AI: Cloudflare Workers AI (free tier voice transcription & fast org/routing)
      AI: bindings.ai(),
      // Optional: Cloudflare AI Gateway base URL for Gemini (e.g. https://gateway.ai.cloudflare.com/v1/<acct>/<gw>/google-ai-studio)
      AI_GATEWAY_URL: bindings.text(""),
      // Optional: Gemini model override (defaults to gemini-3.5-flash-lite)
      GEMINI_MODEL: bindings.text("gemini-3.5-flash-lite"),
      SESSION_SECRET: bindings.secret(),
      // Tier 2 AI: Gemini API key for specialist farm agents & deep vision OCR on quotes/manuals
      GEMINI_API_KEY: bindings.secret(),
    },
  }),
});
