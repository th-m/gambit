import { consent, form, mobile, onRequest, resetRequest, send } from "./sms-form";

// The live server requests the code after recording consent. Only the isolated
// fixture calls /otp from the client. Both verify a real Supabase session.
const live = import.meta.env.GAMBIT_SMS_LIVE;
const active = import.meta.env.GAMBIT_SMS_SIGN_IN;
const endpoint = import.meta.env.GAMBIT_CONSENT_URL;
let supabase: typeof import("./game").supabase = null;

async function recordConsent(phone: string) {
  const requestId = crypto.randomUUID();
  const response = await fetch(endpoint, {
    method: "POST", credentials: "omit", cache: "no-store", redirect: "error",
    signal: AbortSignal.timeout(15_000),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ requestId, accepted: true, disclosureVersion: live ? "gambit-sms-2026-12-18-v2" : "gambit-sms-2026-12-17-v1", phone }),
  });
  if (!response.ok) throw response;
  const receipt = await response.json();
  if (receipt?.requestId !== requestId || receipt.delivery !== (live ? "requested" : active ? "offline" : "paused")) {
    throw Error("Invalid consent receipt");
  }
}

const verifyForm = document.querySelector<HTMLFormElement>("#verify-code")!;
const code = verifyForm.querySelector<HTMLInputElement>("#otp")!;
const verify = verifyForm.querySelector<HTMLButtonElement>("button")!;
const change = verifyForm.querySelector<HTMLButtonElement>("#change-number")!;
const destination = document.getElementById("destination")!;
const instructions = document.getElementById("instructions")!;
const hint = document.getElementById("preview")!;
const error = document.getElementById("sms-error")!;
const cooldownKey = "gambit-sms-next-request";
let requestAt = 0;
let verifyAt = 0;
let recipient = "";
let busy = false;
let generation = 0;
let timer: number | undefined;

function message(text = "") {
  error.textContent = text;
  error.hidden = !text;
}

// Only a timestamp survives a reload. Supabase also enforces its own rate limits.
function render() {
  window.clearTimeout(timer);
  const confirming = !!recipient;
  const seconds = Math.ceil(((confirming ? verifyAt : requestAt) - Date.now()) / 1000);
  form.hidden = instructions.hidden = hint.hidden = confirming;
  verifyForm.hidden = !confirming;
  mobile.disabled = consent.disabled = busy;
  send.disabled = busy || !endpoint || seconds > 0;
  send.textContent = busy && !confirming ? "Requesting code…" : seconds > 0 ? "Send code in " + seconds + "s" : active ? "Send code" : "Try sending a code";
  change.disabled = busy;
  verify.disabled = code.disabled = !active || busy || seconds > 0;
  verify.textContent = busy && confirming ? "Verifying…" : seconds > 0 ? "Try again in " + seconds + "s" : "Verify and sign in";
  if (seconds > 0) timer = window.setTimeout(render, 1000);
}

function cooldown() {
  requestAt = Date.now() + 60_000;
  try {
    sessionStorage.setItem(cooldownKey, String(requestAt));
  } catch {
    // The request succeeded even if the browser cannot persist the timer.
  }
}

function clear() {
  generation++;
  window.clearTimeout(timer);
  recipient = "";
  destination.textContent = "";
  resetRequest();
  verifyForm.reset();
  message();
  send.disabled = true;
}

function start() {
  clear();
  busy = false;
  if (!endpoint) return message("The SMS test is unavailable. Return to the game to sign in another way.");
  if (active) {
    if (!supabase) return message("Text sign-in is unavailable.");
    instructions.textContent = "Request a one-time sign-in code for your US mobile number.";
    hint.textContent = "We’ll create your account if this is your first time signing in with this number.";
    document.getElementById("code-help")!.textContent = "Use your latest code. Never share it with anyone.";
    change.textContent = "Change number or request another code";
    mobile.readOnly = false;
    mobile.defaultValue = "";
    mobile.value = "";
  }
  try {
    // Auth needs local storage to carry the session back to the game.
    const probe = "gambit-auth-storage-probe";
    if (active) {
      localStorage.setItem(probe, "1");
      localStorage.removeItem(probe);
    }
  } catch {
    return message("Enable browser storage to stay signed in, or return to the game to join as a guest.");
  }
  try {
    requestAt = Math.max(requestAt, Number(sessionStorage.getItem(cooldownKey)) || 0);
  } catch {
    // Keep the in-memory timer when tab storage is unavailable.
  }
  render();
}

// Check again before each operation in case a different tab joined a game.
async function submit(phone: string, token?: string) {
  if (busy || !endpoint || (!active && (token !== undefined || phone !== "+12025550136"))) return;
  const attempt = generation;
  busy = true;
  message();
  render();
  try {
    if (active) {
      const current = await supabase!.auth.getSession();
      if (generation !== attempt) return;
      if (current.error) throw current.error;
      if (current.data.session) {
        location.replace("/");
        return;
      }
    }
    if (token === undefined) {
      if (live && /55501\d\d$/.test(phone)) {
        message("Enter your own US mobile number. The example number cannot receive texts.");
        return;
      }
      await recordConsent(phone);
      if (generation !== attempt) return;
      if (active && !live) {
        const { error } = await supabase!.auth.signInWithOtp({
          phone, options: { channel: "sms", shouldCreateUser: true },
        });
        if (generation !== attempt) return;
        if (error) throw error;
      }
      cooldown();
      recipient = phone;
      form.reset();
      destination.textContent = active ? "Enter the code sent to the number ending in " + phone.slice(-4) + "."
        : "Test request recorded. Text delivery is paused. No code was sent or queued.";
    } else {
      const { data, error } = await supabase!.auth.verifyOtp({ phone, token, type: "sms" });
      if (generation !== attempt) return;
      if (error) throw error;
      if (!data.session?.access_token || data.session.user.is_anonymous || (live && data.session.user.phone?.replace(/^\+/, "") !== phone.slice(1))) throw Error();
      clear();
      location.replace("/");
    }
  } catch (failure) {
    if (generation !== attempt) return;
    const status = (failure as { status?: number })?.status;
    if (status === 429) {
      cooldown();
      if (token) verifyAt = requestAt;
      message("Too many attempts. Wait a minute before trying again.");
    } else if (!active) {
      message("We couldn’t confirm the test request. No text was sent. Please try again.");
    } else if (token && (status === 400 || status === 403 || status === 422)) {
      message("That code is incorrect or expired. Try your latest code or request another.");
    } else {
      message(token ? "We couldn’t verify that code. Try again." :
        "We couldn’t send a code. Check your number and try again, or return to the game for other sign-in options.");
    }
  } finally {
    if (generation === attempt) {
      busy = false;
      render();
      if (recipient) (active ? code : destination).focus();
    }
  }
}

onRequest(phone => void submit(phone));
verifyForm.addEventListener("submit", event => {
  event.preventDefault();
  if (!active || verify.disabled || !recipient || !verifyForm.reportValidity()) return;
  const token = code.value;
  code.value = "";
  void submit(recipient, token);
});
change.addEventListener("click", () => {
  const phone = recipient;
  start();
  if (active) mobile.value = phone;
  mobile.focus();
});
mobile.addEventListener("input", () => message());
code.addEventListener("input", () => message());
window.addEventListener("pagehide", clear);
window.addEventListener("pageshow", event => { if (event.persisted) start(); });
if (active) {
  void import("./game").then(game => {
    supabase = game.supabase;
    supabase?.auth.onAuthStateChange((_event, session) => {
      if (session && !busy) location.replace("/");
    });
    start();
  });
} else {
  start();
}
