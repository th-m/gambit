import { relative, join } from "node:path";
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
// Run only from the preview checkout. Local identities and state never leave loopback.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
const env = { ...process.env, VITE_API_URL: "http://127.0.0.1:4318", VITE_LOCAL_GAME: "true" };
function run(cmd: string[]) {
  const result = spawnSync(cmd[0], cmd.slice(1), { env, stdio: "inherit" });
  if (result.status !== 0) throw new Error(cmd[0] + " failed");
}
run(["cargo", "build", "--manifest-path", "backend/Cargo.toml", "-p", "local", "--locked"]);
run(["bun", "run", "preview:build"]);
const release = spawnSync("git", ["rev-parse", "HEAD"]);
const revision = release.status === 0 ? release.stdout.toString().trim() : "unversioned";
const hash = createHash("sha256");
const files = readdirSync("preview/dist", { recursive: true, withFileTypes: true })
  .filter(item => item.isFile()).map(item => relative("preview/dist",join(item.parentPath, item.name))).sort();
for (const name of files) {
  hash.update(name + "\0").update(readFileSync("preview/dist/" + name));
}
const manifest = { environment: "local", revision, artifact: hash.digest("hex"), files };
writeFileSync("preview/dist/version.json", JSON.stringify(manifest));
const api = spawn("backend/target/debug/local", [], { env, stdio: "inherit" });
function exited(child: ChildProcess) {
  return new Promise<number>((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", code => resolve(code ?? 1));
  });
}
const apiExit = exited(api);
let web: ChildProcess | undefined;
function stop() {
  web?.kill();
  api.kill();
}
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
try {
  for (let tries = 0; tries < 100; tries++) {
    if (api.exitCode !== null) throw Error("Local API could not start");
    if ((await fetch("http://127.0.0.1:4318/health").catch(() => null))?.ok) break;
    await sleep(100);
  }
  if (api.exitCode !== null || !(await fetch("http://127.0.0.1:4318/health")).ok) throw Error("Local API is unavailable");
  web = spawn("bun",["--bun","vite","preview","--config","preview/vite.config.ts","--host","127.0.0.1","--port","4317","--strictPort"],
    { env, stdio: "inherit" });
  process.exitCode = await Promise.race([exited(web),apiExit]);
} finally {
  stop();
}
