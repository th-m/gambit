import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
const chrome="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const cwd=resolve(__dirname,"..");
export default defineConfig({
  testDir:".", testMatch:["**/game.spec.ts", "**/hosted-auth.spec.ts", "**/sms-auth.spec.ts"], timeout:90000, workers:1,
  outputDir:resolve(cwd,"test-results"),
  use:{baseURL:"http://127.0.0.1:4317",trace:"retain-on-failure",screenshot:"only-on-failure",
    launchOptions:existsSync(chrome)?{executablePath:chrome}:{}},
  webServer: {
    command: "bun run preview:local", cwd,
    url: "http://127.0.0.1:4317/version.json", timeout: 240000, reuseExistingServer: false,
  }
});
