import { defineConfig } from "cf/config";

export default defineConfig({
  accountId: "a8a2efd34b4b3aad330d88788917bee2",
  worker: {
    name: "arthx",
    compatibilityDate: "2026-12-23",
    assets: {
      notFoundHandling: "single-page-application",
    },
  },
});
