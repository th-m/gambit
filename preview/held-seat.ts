import type { Session } from "@supabase/supabase-js";
import { activeRoom, sessionKey, supabase } from "./game";

/**
 * The seat this browser signed out of. An account gets its seat back by signing in
 * again. A guest's identity exists only in its session, so the seat keeps the
 * refresh token. Without it, the same person would come back as a stranger.
 */
export type HeldSeat = { code: string; guest?: string };
const key = "gambit-held-seat";

export function heldSeat(): HeldSeat | undefined {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? "null");
    if (/^(?:[A-Z2-9]{6}|[A-Z2-9]{8})$/.test(value?.code) && (value.guest === undefined || typeof value.guest === "string")) return value;
  } catch { /* Treat a damaged entry as absent. */ }
}

export function forgetSeat() {
  try { localStorage.removeItem(key); } catch { /* Nothing was stored. */ }
}

function hold(seat: HeldSeat) {
  try {
    localStorage.setItem(key, JSON.stringify(seat));
    return true;
  } catch { return false; }
}

/** `open` is the room on screen, used only when the server can't be asked. */
export async function signOut(session: Session, open?: string) {
  if (!supabase) return;
  const membership = await activeRoom(session.access_token, AbortSignal.timeout(5000)).catch(() => undefined);
  const code = membership ? membership.code ?? membership.rejoin : open;
  if (code && session.user.is_anonymous) {
    // Supabase's own sign-out revokes the token, and an anonymous user can never
    // sign in again. Set the session aside instead. Stop refreshing first so the
    // token kept here is the latest one.
    await supabase.auth.stopAutoRefresh();
    const { data } = await supabase.auth.getSession();
    if (data.session && hold({ code, guest: data.session.refresh_token })) {
      localStorage.removeItem(sessionKey);
      // Reload to drop the old identity from memory and from open connections.
      location.replace("/");
      return;
    }
  }
  // Record the seat first, because the signed-out page renders before this returns.
  const account = !!code && !session.user.is_anonymous && hold({ code });
  const { error } = await supabase.auth.signOut();
  if (error) {
    if (account) forgetSeat();
    throw error;
  }
}

export class SeatLostError extends Error {
  constructor() { super("Your earlier seat can’t be restored on this browser. Enter the room code and choose “Return to my seat”."); }
}

/** Sign back in as the guest who held the seat. */
export async function resumeGuest(token: string) {
  if (!supabase) return;
  const { error } = await supabase.auth.refreshSession({ refresh_token: token });
  if (error) {
    // Only a refusal is final. Keep the seat through outages and rate limits.
    if (![400, 401, 403, 404].includes(error.status ?? 0)) throw new Error("Could not return to your seat. Check your connection and try again.");
    forgetSeat();
    throw new SeatLostError();
  }
  forgetSeat();
}
