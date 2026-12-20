import {artwork} from "./artwork";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { hostedTarget, preview, publicKey } from "../ogentic/hosted-config";

const entry = (file: string) => fileURLToPath(new URL(file, import.meta.url));

export default defineConfig(({ mode, command }) => {
  const production = process.env.GAMBIT_ENVIRONMENT === "production";
  const target = production ? hostedTarget(process.env) : undefined;
  if (production && (command !== "build" || mode !== "production")) {
    throw Error("A production target requires a hosted release build");
  }
  const offline = mode === "sms-offline";
  const live = process.env.GAMBIT_SMS_DELIVERY === "enabled";
  const sms = offline || live;
  const auth = process.env.VITE_SUPABASE_URL?.replace(/\/$/, "");
  if (offline && (command !== "build" || auth !== "https://auth.gambit.invalid" ||
      process.env.VITE_SUPABASE_ANON_KEY !== "test-only-public-key" ||
      process.env.VITE_API_URL !== "https://gambit.invalid" || process.env.VITE_LOCAL_GAME !== "false")) {
    throw Error("SMS tests require isolated Gambit and Auth fixtures");
  }
  const api = process.env.VITE_API_URL?.replace(/\/$/, "");
  if (!production && live && (offline || command !== "build" || mode !== "production" ||
      process.env.VITE_LOCAL_GAME === "true" || auth !== preview.project || api !== preview.api)) {
    throw Error("Live SMS requires the approved Gambit preview origins");
  }
  const paused = production && !live;
  const endpoint = !paused && api && (api === "https://gambit.invalid" ||
    /^https:\/\/[a-z0-9-]+\.execute-api\.[a-z0-9-]+\.amazonaws\.com$/.test(api))
    ? api + "/sms/consent" : "";
  const allowed = sms ? endpoint + " " + auth + "/auth/v1/" : endpoint || "'none'";
  return {
    root: entry("."),
    // Do not pick up local seats or extra VITE_* credentials in a production build.
    ...(target ? { envDir: false as const, envPrefix: [] } : {}),
    define: {
      ...(target ? {
        "import.meta.env.VITE_LOCAL_GAME": JSON.stringify("false"),
        "import.meta.env.VITE_API_URL": JSON.stringify(target.api),
        "import.meta.env.VITE_SUPABASE_URL": JSON.stringify(target.project),
        "import.meta.env.VITE_SUPABASE_ANON_KEY": JSON.stringify(publicKey(process.env.VITE_SUPABASE_ANON_KEY, target.project)),
      } : {}),
      "import.meta.env.GAMBIT_PRODUCTION_ORIGIN": JSON.stringify(target?.origin ?? ""),
      "import.meta.env.GAMBIT_EMAIL_SIGN_IN": JSON.stringify(!production || process.env.GAMBIT_EMAIL_SIGN_IN === "enabled"),
      "import.meta.env.GAMBIT_SMS_LIVE": JSON.stringify(live),
      "import.meta.env.GAMBIT_SMS_SIGN_IN": JSON.stringify(sms),
      "import.meta.env.GAMBIT_CONSENT_URL": JSON.stringify(endpoint),
    },
    plugins: [artwork(), {
      name: "gambit-sms",
      transformIndexHtml: {
        order: "pre",
        handler(html, context) {
          if (production && context.filename.endsWith("/sms.html")) {
            return html.replace("Gambit · Preview", "Gambit · Registration example")
              .replace("Request preview complete", "Example complete")
              .replace("Open text sign-in", live ? "Open text sign-in" : "Text sign-in is paused");
          }
          if (!context.filename.endsWith("/sms-preview.html")) return html;
          // Keep the disclosure public without accepting data or test receipts.
          if (paused) return html
            .replace('<script type="module" src="/sms-auth.ts"></script>', "")
            .replace("Try the sign-in steps with the example number. No text will be sent now or later.", "Text sign-in is currently paused. Sign in with Google or join as a guest.")
            .replace(/We record the test request[^<]+/, "This example cannot send a text or record consent.")
            .replace('type="checkbox"', 'type="checkbox" disabled')
            .replace("Try sending a code", "Text sign-in paused")
            .replace(/<noscript>[^<]+<\/noscript>/, "");
          if (sms) html = html.replace("Gambit · Delivery paused", "Gambit · Account access")
            .replace("Try the sign-in steps with the example number. No text will be sent now or later.", "Enter your US mobile number to request a sign-in code.")
            .replace(/We record the test request[^<]+/, "One text per request. Each request requires your consent.")
            .replace('readonly value="(202) 555-0136"', 'readonly value=""')
            .replace("Try sending a code", "Send code")
            .replace("Enable JavaScript to try the form. Text delivery is currently off.", "Enable JavaScript to sign in.")
            .replace("Code verification will be available when text delivery opens.", "Never share your code.");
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
