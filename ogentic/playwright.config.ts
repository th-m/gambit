import { ports } from "./ports";
const {web,origin}=ports(4417);
import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
const chrome="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const shared = process.env.GAMBIT_TABLE_TEST === "2";
const cwd=resolve(__dirname,"..");
export default defineConfig({
  testDir:".", testMatch:shared?["**/table.spec.ts", "**/comeback.spec.ts", "**/score.spec.ts"]:["**/variants.spec.ts", "**/lobby.spec.ts", "**/game.spec.ts", "**/hosted-auth.spec.ts", "**/sms-auth.spec.ts", "**/worlds.spec.ts", "**/ten.spec.ts", "**/busy.spec.ts", "**/live.spec.ts", "**/rejoin.spec.ts"], timeout:90000, workers:1,
  outputDir:resolve(cwd,shared?"test-results/table":"test-results/legacy"),
  use:{baseURL:origin,trace:"retain-on-failure",screenshot:"only-on-failure",
    launchOptions:existsSync(chrome)?{executablePath:chrome}:{}},
  webServer: {
    command: "bun run preview:local", cwd,
    url: origin+"/version.json", env:{GAMBIT_LOCAL_PORT:String(web),VITE_SOUNDSCULPT_KEY:"test-key",...(shared?{}:{GAMBIT_LEGACY_ROOMS:"1"})}, timeout: 240000, reuseExistingServer: false,
  }
});
