// Git integrity check for the worker's two managed files. Ogentic still verifies the
// protobuf contract, publishes the checked merge and records activation separately.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const root = "harness/projects/gambit";
const managed = [root + "/graph.json", root + "/manifest.json"];
const repoId = "961238056";
const branch = process.env.GITHUB_HEAD_REF || process.env.GITHUB_REF_NAME || "";
const candidate = branch.startsWith("ogentic/components/");
const base = process.env.GAMBIT_DIFF_BASE;
const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 4 * 1024 * 1024 }).trim();
const sha = (value: unknown): value is string => typeof value === "string" && /^[a-f0-9]{40}$/.test(value);
const files = (ref: string) => git("ls-tree", "-r", "--name-only", ref, "--", root).split("\n").filter(Boolean);
const list = files("HEAD");
const changes = (ref: string) =>
  git("diff", "--name-only", "--no-renames", ref, "HEAD").split("\n").filter(Boolean);

function blob(ref: string, path: string, executable = false) {
  assert(path.length <= 400 && path.split("/").every(part =>
    /^[a-zA-Z0-9_.$-]+$/.test(part) && !/^(?:\.|\.\.|\.git)$/i.test(part)), "Invalid source path");
  const entry = git("ls-tree", ref, "--", path).match(/^(100644|100755) blob ([a-f0-9]{40})\t(.+)$/);
  assert(entry && entry[3] === path && (executable || entry[1] === "100644"), "Missing or non-regular file " + path);
  return entry[2];
}

function read(path: string) {
  const raw = readFileSync(path);
  assert(raw.length <= 1024 * 1024);
  assert.equal(blob("HEAD", path), git("hash-object", "--no-filters", "--", path), "Uncommitted export " + path);
  return raw;
}

type Item = { id: string; sourceFile?: { path: string }; componentType?: { id: string; version: string } };
type Graph = {
  gitRevision: { repositoryId: string; commitSha: string };
  nodes: (Item & { environment?: { stage: string } })[];
  componentTypes: (Item & { version: string })[];
  relationships: { sourceId: string; targetId: string; deploysTo?: object }[];
  dataSchemas: { ontologyProjection?: unknown }[];
};
function validate() {
  if (process.env.GITHUB_ACTIONS === "true") {
    assert.equal(process.env.GITHUB_REPOSITORY_ID, repoId);
    assert(sha(base) && !/^0+$/.test(base), "Set GAMBIT_DIFF_BASE to the GitHub PR base or previous main SHA");
  }
  if (base) {
    assert(sha(base) && !/^0+$/.test(base));
    git("rev-parse", "--verify", base + "^{commit}");
  }
  if (!list.length) {
    assert(!candidate && (!base || !files(base).length), "The graph export is missing or was deleted");
    return "No managed export yet";
  }
  assert.deepEqual(list, managed);
  const raw = read(managed[0]);
  const graph: Graph = JSON.parse(raw.toString("utf8"));
  const manifest = JSON.parse(read(managed[1]).toString("utf8"));
  assert.equal(manifest.format, "ogentic.harness.graph-export.v1");
  assert.equal(manifest.projectSlug, "gambit");
  assert.equal(manifest.repositoryId, repoId);
  assert(sha(manifest.baseSha));
  assert.deepEqual(graph.gitRevision, { repositoryId: repoId, commitSha: manifest.baseSha });
  const digest = createHash("sha256").update(raw).digest("hex");
  assert.equal(digest, manifest.digest, "Graph digest mismatch");
  assert.deepEqual(manifest.plannedSourceFiles, []);
  assert.deepEqual(manifest.ontologyInputs, []);
  assert(!graph.dataSchemas.some(s => s.ontologyProjection), "Ontology evidence requires a dedicated verification step");
  assert(!("revisionId" in graph), "Revision is derived from the canonical graph bytes");
  git("merge-base", "--is-ancestor", manifest.baseSha, "HEAD");
  // Future implementation PRs can move source ahead of the previous export.
  // An export PR and its merge must bind the exact implementation being published.
  const publishing = candidate || !base || changes(base).some(path => path === root || path.startsWith(root + "/"));
  if (publishing) {
    if (base) assert.equal(manifest.baseSha, base, "The implementation moved. Verify against the new base.");
    if (candidate || process.env.GITHUB_EVENT_NAME === "pull_request") {
      assert.equal(branch, "ogentic/components/gambit/" + manifest.baseSha + "-" + digest, "Unexpected export branch");
    }
    assert.deepEqual(changes(manifest.baseSha), managed, "The graph export must be the only change");
  }
  for (const env of ["preview", "production"]) {
    assert(graph.nodes.some(n => n.id === env && n.environment?.stage === "STAGE_" + env.toUpperCase()));
    assert(graph.relationships.some(r => r.sourceId === "gambit-game" && r.targetId === env && r.deploysTo));
  }
  const types = new Set(graph.componentTypes.map(t => t.id + "@" + t.version));
  assert.equal(types.size, graph.componentTypes.length);
  for (const { componentType: t } of graph.nodes) {
    if (t) assert(types.has(t.id + "@" + t.version), "Unresolved component version");
  }
  const declared = [...new Set([...graph.nodes, ...graph.componentTypes]
    .flatMap(n => n.sourceFile ? [n.sourceFile.path] : []))].sort();
  assert(declared.length > 0 && declared.length <= 256);
  const sources = declared.map(path => ({ path, blobSha: blob(manifest.baseSha, path, true) }));
  assert.deepEqual(manifest.sourceFiles, sources, "Git evidence mismatch");
  return "Verified Gambit graph " + digest + " against " + sources.length + " Git blobs";
}
console.log(validate());
