import {artwork} from "./artwork";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const entry = (file: string) => fileURLToPath(new URL(file, import.meta.url));

export default defineConfig(({ mode, command }) => {
  const offline = mode === "sms-offline";
  const live = process.env.GAMBIT_SMS_DELIVERY === "enabled";
  const sms = offline || live;
  const auth = process.env.VITE_SUPABASE_URL;
  if (offline && (command !== "build" || auth !== "https://auth.gambit.invalid" ||
      process.env.VITE_SUPABASE_ANON_KEY !== "test-only-public-key" ||
      process.env.VITE_API_URL !== "https://gambit.invalid" || process.env.VITE_LOCAL_GAME !== "false")) {
    throw Error("SMS tests require isolated Gambit and Auth fixtures");
  }
  const api = process.env.VITE_API_URL?.replace(/\/$/, "");
  if (live && (offline || command !== "build" || mode !== "production" ||
      process.env.VITE_LOCAL_GAME === "true" || auth !== "https://uhirywrobyjwnwcivocm.supabase.co" ||
      api !== "https://3hi60jiv99.execute-api.us-west-2.amazonaws.com")) {
    throw Error("Live SMS requires the approved Gambit preview origins");
  }
  const endpoint = api && (api === "https://gambit.invalid" ||
    /^https:\/\/[a-z0-9-]+\.execute-api\.[a-z0-9-]+\.amazonaws\.com$/.test(api))
    ? api + "/sms/consent" : "";
  const allowed = sms ? endpoint + " " + auth + "/auth/v1/" : endpoint || "'none'";
  return {
    root: entry("."),
    define: {
      "import.meta.env.GAMBIT_SMS_LIVE": JSON.stringify(live),
      "import.meta.env.GAMBIT_SMS_SIGN_IN": JSON.stringify(sms),
      "import.meta.env.GAMBIT_CONSENT_URL": JSON.stringify(endpoint),
    },
    plugins: [artwork(), {
      name: "gambit-sms",
      transformIndexHtml: {
        order: "pre",
        handler(html, context) {
          if (!context.filename.endsWith("/sms-preview.html")) return html;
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
