import { execFileSync } from "node:child_process";

// Forward only the fixture's Auth calls to loopback inside the
// network-isolated test containers. No port is published on the host.
export function isolatedAuth(path: string, body: unknown, bearer: string) {
  const db = process.env.GAMBIT_OFFLINE_DB!;
  if (!/^[a-f0-9]{64}$/.test(db) || !["/otp", "/verify", "/logout", "/signup"].includes(path) ||
      execFileSync("docker", ["inspect", "--format", "{{.HostConfig.NetworkMode}}", db], { encoding: "utf8" }).trim() !== "none") {
    throw Error("Expected isolated Supabase Auth");
  }
  const result = execFileSync("docker", ["run", "--rm", "--pull=never", "-i", "--network", "container:" + db,
    "--entrypoint", "bun", process.env.GAMBIT_TEST_BUN_IMAGE || "oven/bun:1.4.3", "-e", `
      const { path, body, bearer } = await Bun.stdin.json();
      const response = await fetch("http://127.0.0.1:9999" + path, {
        method: "POST", redirect: "error", headers: { "Content-Type": "application/json", Authorization: bearer },
        body: JSON.stringify(body),
      });
      console.log(JSON.stringify({ status: response.status, body: await response.text() }));
    `], { input: JSON.stringify({ path, body, bearer }), encoding: "utf8", timeout: 15000 });
  return JSON.parse(result) as { status: number; body: string };
}
