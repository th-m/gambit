// Vite's production mode also builds previews. Only GAMBIT_ENVIRONMENT selects production.
export const preview = {
  api: "https://3hi60jiv99.execute-api.us-west-2.amazonaws.com",
  project: "https://uhirywrobyjwnwcivocm.supabase.co",
};

export function hostedTarget(env: Record<string, string | undefined>) {
  const environment = env.GAMBIT_ENVIRONMENT ?? "preview";
  if (environment !== "preview" && environment !== "production") throw Error("Unknown Gambit environment");
  const production = environment === "production";
  const revision = env.GAMBIT_RELEASE ?? (production ? undefined : env.AWS_COMMIT_ID);
  if (!revision || !/^[a-f0-9]{40}$/.test(revision)) throw Error("Expected the verified Gambit commit");
  if (production && env.AWS_COMMIT_ID && env.AWS_COMMIT_ID !== revision) throw Error("Production commit mismatch");
  if (env.VITE_LOCAL_GAME && env.VITE_LOCAL_GAME !== "false") throw Error("Local seats cannot be deployed");

  const api = env.VITE_API_URL?.replace(/\/$/, "") ?? "";
  const project = env.VITE_SUPABASE_URL?.replace(/\/$/, "") ?? "";
  if (!/^https:\/\/[a-z0-9-]+\.execute-api\.[a-z0-9-]+\.amazonaws\.com$/.test(api)) {
    throw Error("Expected the API Gateway endpoint");
  }
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(project)) throw Error("Expected a Supabase origin");

  const sms = env.GAMBIT_SMS_DELIVERY ?? "paused";
  if (sms !== "paused" && sms !== "enabled") throw Error("Unknown SMS delivery mode");
  if (!production) {
    if (env.GAMBIT_ORIGIN || env.GAMBIT_SMS_PRODUCTION_ORIGIN) throw Error("Set GAMBIT_ENVIRONMENT=production for a production origin");
    return { revision, environment, api, project, sms };
  }
  const origin = env.GAMBIT_ORIGIN?.replace(/\/$/, "") ?? "";
  if (!/^https:\/\/(?:[a-z0-9][a-z0-9-]*\.)+[a-z]{2,}$/.test(origin) ||
      /^https:\/\/preview[.-]/.test(origin) || origin.endsWith(".localhost") ||
      origin === api || origin === project || api === preview.api || project === preview.project ||
      !/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(project)) {
    throw Error("Expected isolated production web, API and Supabase origins");
  }
  if (sms === "enabled" && env.GAMBIT_SMS_PRODUCTION_ORIGIN?.replace(/\/$/, "") !== origin) {
    throw Error("Live SMS requires explicit approval of the production origin");
  }
  return { revision, environment, origin, api, project, sms };
}

export function publicKey(key: string | undefined, project: string) {
  if (key && /^sb_publishable_[a-zA-Z0-9_-]+$/.test(key)) return key;
  const parts = key?.split(".");
  if (key && parts?.length === 3 && parts.every(Boolean)) {
    try {
      const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString());
      if (payload.role === "anon" && new URL(project).hostname === payload.ref + ".supabase.co") return key;
    } catch {
      // Never print the supplied credential.
    }
  }
  throw Error("Expected a Supabase publishable key or project anon key");
}
