import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const entry = (file: string) => fileURLToPath(new URL(file, import.meta.url));

export default defineConfig(({ mode, command }) => {
  // The active form can only be built for the intercepted Playwright origin
  // while registration is pending. No runtime or hosted environment switch.
  const sms = mode === "sms-offline";
  const auth = process.env.VITE_SUPABASE_URL;
  if (sms && (command !== "build" || auth !== "https://auth.gambit.invalid" ||
      process.env.VITE_SUPABASE_ANON_KEY !== "test-only-public-key" ||
      process.env.VITE_API_URL !== "https://gambit.invalid" || process.env.VITE_LOCAL_GAME !== "false")) {
    throw Error("SMS tests require isolated Gambit and Auth fixtures");
  }
  const api = process.env.VITE_API_URL?.replace(/\/$/, "");
  const endpoint = api && (api === "https://gambit.invalid" ||
    /^https:\/\/[a-z0-9-]+\.execute-api\.[a-z0-9-]+\.amazonaws\.com$/.test(api))
    ? api + "/sms/consent" : "";
  const allowed = sms ? endpoint + " " + auth + "/auth/v1/" : endpoint || "'none'";
  return {
    root: entry("."),
    define: {
      "import.meta.env.GAMBIT_SMS_SIGN_IN": JSON.stringify(sms),
      "import.meta.env.GAMBIT_CONSENT_URL": JSON.stringify(endpoint),
    },
    plugins: [{
      name: "gambit-sms",
      transformIndexHtml: {
        order: "pre",
        handler(html, context) {
          if (!context.filename.endsWith("/sms-preview.html")) return html;
          return html.replace("connect-src 'none'", "connect-src " + allowed);
        },
      },
    }],
    build: {
      outDir: "dist",
      emptyOutDir: true,
      // Standalone, readable HTML for reviewers, even with scripts blocked.
      rollupOptions: { input: ["index.html", "sms.html", "sms-preview.html", "privacy.html", "sms-terms.html"].map(entry) },
    },
  };
});
