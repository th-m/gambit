// This entry point never initializes Auth or sends a request.
import { form, mobile, onRequest, resetRequest, send } from "./sms-form";

const result = document.getElementById("result")!;
function reset() {
  resetRequest();
  result.hidden = true;
}

window.addEventListener("pageshow", reset);
window.addEventListener("pagehide", reset);
onRequest(() => {
  form.reset();
  form.hidden = true;
  result.hidden = false;
  result.focus();
});
result.querySelector("button")!.addEventListener("click", () => {
  reset();
  mobile.focus();
});
send.disabled = false;
