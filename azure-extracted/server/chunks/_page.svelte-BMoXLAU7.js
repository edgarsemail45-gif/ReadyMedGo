import { t as pop, $ as stringify, p as push } from './index-CmNEu-0B.js';
import './client-BaQyfDST.js';
import { a as attr } from './attributes-BeaNKpgU.js';
import './exports-DAjI6ZSp.js';
import './escaping-CqgfEcN3.js';

function _page($$payload, $$props) {
  push();
  let username = "";
  let password = "";
  $$payload.out += `<div class="top-bar"><div class="top-bar-left"><button class="button">← Home</button></div> <div class="logo"><span>Ready</span>Med<span>Go</span></div> <div class="top-bar-right"></div></div> <div class="container"><div class="card-wrapper"><div${attr("class", `card login-card ${stringify([""].filter(Boolean).join(" "))}`)}>`;
  {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]--> <form><input class="input-base access-input typo-body" id="username"${attr("value", username)} placeholder="Enter username" type="text"> <input class="input-base access-input typo-body" id="password"${attr("value", password)} placeholder="Enter password" type="password"> <button class="button" type="submit">Login</button></form></div></div></div>`;
  pop();
}

export { _page as default };
//# sourceMappingURL=_page.svelte-BMoXLAU7.js.map
