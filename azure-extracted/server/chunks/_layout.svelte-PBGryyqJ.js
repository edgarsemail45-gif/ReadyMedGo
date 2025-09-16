import { V as head, W as slot, X as bind_props, t as pop, Y as store_get, Z as unsubscribe_stores, p as push } from './index-CmNEu-0B.js';
import { B as BottomBar } from './BottomBar-6TmCgZWF.js';
import { p as page } from './stores-D23J1_3U.js';
import { e as escape_html } from './escaping-CqgfEcN3.js';
import { a as attr } from './attributes-BeaNKpgU.js';
import './client-BaQyfDST.js';
import './exports-DAjI6ZSp.js';

function UserStatusBar($$payload, $$props) {
  push();
  var $$store_subs;
  let isLoginPage;
  let userInfo = $$props["userInfo"];
  function getUserRole() {
    if (!userInfo) return "";
    if (userInfo.isAdmin) {
      if (userInfo.category === "admin") {
        return "Platform Admin";
      } else if (userInfo.category === "provider") {
        return "Provider Admin";
      } else {
        return "Admin";
      }
    } else {
      if (userInfo.category === "provider") {
        return "Provider";
      } else if (userInfo.category === "referrer") {
        return "Referrer";
      } else if (userInfo.category === "clinician") {
        return "Clinician";
      } else {
        return "User";
      }
    }
  }
  function getUserDisplayName() {
    if (!userInfo) return "";
    return `${userInfo.firstName} ${userInfo.lastName}`;
  }
  isLoginPage = store_get($$store_subs ??= {}, "$page", page).url.pathname === "/login";
  if (typeof window !== "undefined") {
    if (userInfo && !isLoginPage) {
      document.body.classList.add("has-status-bar");
    } else {
      document.body.classList.remove("has-status-bar");
    }
  }
  if (userInfo && !isLoginPage) {
    $$payload.out += "<!--[-->";
    $$payload.out += `<div class="user-status-bar svelte-1ftb67l"><span class="user-info svelte-1ftb67l">`;
    if (userInfo.isImpersonation) {
      $$payload.out += "<!--[-->";
      $$payload.out += `<span class="impersonation-indicator svelte-1ftb67l">IMPERSONATING:</span>`;
    } else {
      $$payload.out += "<!--[!-->";
    }
    $$payload.out += `<!--]--> Logged in as <strong class="svelte-1ftb67l">${escape_html(getUserDisplayName())}</strong> (${escape_html(getUserRole())}) `;
    if (userInfo.companyName) {
      $$payload.out += "<!--[-->";
      $$payload.out += `• <strong class="svelte-1ftb67l">${escape_html(userInfo.companyName)}</strong>`;
    } else {
      $$payload.out += "<!--[!-->";
    }
    $$payload.out += `<!--]--> `;
    if (userInfo.isImpersonation) {
      $$payload.out += "<!--[-->";
      $$payload.out += `• <button class="logout-link svelte-1ftb67l">logout</button>`;
    } else {
      $$payload.out += "<!--[!-->";
    }
    $$payload.out += `<!--]--></span></div>`;
  } else {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]-->`;
  if ($$store_subs) unsubscribe_stores($$store_subs);
  bind_props($$props, { userInfo });
  pop();
}
function _layout($$payload, $$props) {
  push();
  let data = $$props["data"];
  if (typeof window !== "undefined" && data.brandingCss && !window.location.pathname.includes("/admin/branding-settings/test-page")) {
    setTimeout(
      () => {
        const style = document.createElement("style");
        style.textContent = data.brandingCss;
        style.setAttribute("data-branding-forced", "true");
        document.head.appendChild(style);
      },
      100
    );
  }
  head($$payload, ($$payload2) => {
    if (data.logoUrl) {
      $$payload2.out += "<!--[-->";
      $$payload2.out += `<link rel="preload" as="image"${attr("href", data.logoUrl)} fetchpriority="high">`;
    } else {
      $$payload2.out += "<!--[!-->";
    }
    $$payload2.out += `<!--]--> `;
    if (data.brandingCss) {
      $$payload2.out += "<!--[-->";
      $$payload2.out += `<style data-branding="true">{@html data.brandingCss}</style>`;
    } else {
      $$payload2.out += "<!--[!-->";
    }
    $$payload2.out += `<!--]-->`;
  });
  UserStatusBar($$payload, { userInfo: data.userInfo });
  $$payload.out += `<!----> <!---->`;
  slot($$payload, $$props, "default", {});
  $$payload.out += `<!----> `;
  BottomBar($$payload);
  $$payload.out += `<!---->`;
  bind_props($$props, { data });
  pop();
}

export { _layout as default };
//# sourceMappingURL=_layout.svelte-PBGryyqJ.js.map
