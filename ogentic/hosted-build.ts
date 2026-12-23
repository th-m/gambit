import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { hostedTarget, publicKey } from "./hosted-config";

const target = hostedTarget(process.env);
const { revision, environment, api, project, sms } = target;
publicKey(process.env.VITE_SUPABASE_ANON_KEY, project);
const result = spawnSync("bun", ["--no-env-file", "--bun", "vite", "build", "--config", "preview/vite.config.ts"], {
  stdio: "inherit",
});
if (result.status !== 0) process.exit(result.status ?? 1);

const signIn = readFileSync("preview/dist/sms-preview.html", "utf8");
const registration = readFileSync("preview/dist/sms.html", "utf8");
const live = sms === "enabled";
const consent = api + "/sms/consent";
const connect = live ? consent + " " + project + "/auth/v1/" : environment === "production" ? "'none'" : consent;
if (!registration.includes("connect-src 'none'; form-action 'none'") ||
    !signIn.includes("connect-src " + connect + "; form-action 'none'") ||
    signIn.includes('readonly value="(202) 555-0136"') === live ||
    signIn.includes("Delivery paused") === live ||
    (environment === "production" && !live && signIn.includes("<script"))) {
  throw Error("Unexpected SMS consent or authentication policy");
}
for (const rules of ["_redirects", "_headers"]) {
  if (!existsSync("preview/dist/" + rules)) throw Error("Missing Netlify " + rules);
}
const manifest = environment === "production" ? target : { revision, environment, sms };
writeFileSync("preview/dist/version.json", JSON.stringify(manifest) + "\n");
