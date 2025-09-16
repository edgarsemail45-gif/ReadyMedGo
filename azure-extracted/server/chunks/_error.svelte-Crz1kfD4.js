import { Y as store_get, Z as unsubscribe_stores, t as pop, p as push } from './index-CmNEu-0B.js';
import { p as page } from './stores-D23J1_3U.js';
import { e as escape_html } from './escaping-CqgfEcN3.js';
import './client-BaQyfDST.js';
import './exports-DAjI6ZSp.js';

function _error($$payload, $$props) {
  push();
  var $$store_subs;
  let status, message, isAccessDenied, title, displayMessage;
  status = store_get($$store_subs ??= {}, "$page", page).status;
  message = store_get($$store_subs ??= {}, "$page", page).error?.message || "Something went wrong";
  isAccessDenied = status === 403 || message.toLowerCase().includes("access denied") || message.toLowerCase().includes("permission") || message.toLowerCase().includes("not logged in");
  title = isAccessDenied ? "Access Denied" : `Error ${status}`;
  displayMessage = isAccessDenied ? "You do not have permission to view this page." : message;
  $$payload.out += `<div class="form-screen"><div class="card form-card"><h2 class="typo-subtitle">${escape_html(title)}</h2> <p class="typo-body">${escape_html(displayMessage)}</p> `;
  if (isAccessDenied) {
    $$payload.out += "<!--[-->";
    $$payload.out += `<div style="margin-top: 1rem;"><a href="/" class="button">Return to Home</a></div>`;
  } else {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]--></div></div>`;
  if ($$store_subs) unsubscribe_stores($$store_subs);
  pop();
}

export { _error as default };
//# sourceMappingURL=_error.svelte-Crz1kfD4.js.map
