export const form = document.querySelector<HTMLFormElement>("#request-code")!;
export const mobile = form.querySelector<HTMLInputElement>("#mobile")!;
export const consent = form.querySelector<HTMLInputElement>("[type=checkbox]")!;
export const send = form.querySelector<HTMLButtonElement>("button")!;

mobile.addEventListener("input", () => {
  mobile.setCustomValidity("");
  consent.checked = false;
});

export function resetRequest() {
  form.reset();
  mobile.setCustomValidity("");
  form.hidden = false;
}

export function onRequest(request: (phone: string) => void) {
  form.addEventListener("submit", event => {
    event.preventDefault();
    if (send.disabled || form.hidden || !consent.checked) return;
    const digits = mobile.value.replace(/[\s().-]/g, "");
    if (!/^(?:\+?1)?[2-9]\d{2}[2-9]\d{6}$/.test(digits)) {
      mobile.setCustomValidity("Enter a 10-digit US mobile number, optionally starting with +1.");
    }
    if (!form.reportValidity()) return;
    consent.checked = false;
    request("+1" + digits.slice(-10));
  });
}
