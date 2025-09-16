import { Y as store_get, a0 as ensure_array_like, Z as unsubscribe_stores, t as pop, $ as stringify, p as push } from './index-CmNEu-0B.js';
import './client-BaQyfDST.js';
import { R as ReferralBranding, r as referralBrandingStore } from './ReferralBranding-9pfTHysc.js';
import { a as attr } from './attributes-BeaNKpgU.js';
import { e as escape_html } from './escaping-CqgfEcN3.js';
import './exports-DAjI6ZSp.js';
import './index3-DAW8tF1Y.js';

function _page($$payload, $$props) {
  push();
  var $$store_subs;
  const BASE_URL = "http://localhost:3000";
  let accessCode = "";
  let searchQuery = "";
  let selectedDrugs = [];
  {
    $$payload.out += "<!--[!-->";
    ReferralBranding($$payload, { accessCode, baseUrl: BASE_URL });
    $$payload.out += `<!----> <div class="container">`;
    {
      $$payload.out += "<!--[!-->";
      {
        $$payload.out += "<!--[-->";
        $$payload.out += `<button>Have an access code?</button>`;
      }
      $$payload.out += `<!--]-->`;
    }
    $$payload.out += `<!--]--> <button class="button absolute-top-left">Drug Not Found?</button> `;
    {
      $$payload.out += "<!--[!-->";
    }
    $$payload.out += `<!--]--> `;
    if (store_get($$store_subs ??= {}, "$referralBrandingStore", referralBrandingStore).branding?.logoUrl) {
      $$payload.out += "<!--[-->";
      $$payload.out += `<div class="logo"><img${attr("src", store_get($$store_subs ??= {}, "$referralBrandingStore", referralBrandingStore).branding.logoUrl)} alt="Company Logo" class="company-logo svelte-1tlsowo"></div>`;
    } else {
      $$payload.out += "<!--[!-->";
      $$payload.out += `<div class="logo"><span>Ready</span>Med<span>Go</span></div>`;
    }
    $$payload.out += `<!--]--> `;
    {
      $$payload.out += "<!--[!-->";
    }
    $$payload.out += `<!--]--> <div class="drug-tool-container"><div${attr("class", `search-container ${stringify("")}`)}><input class="input-base typo-body" type="text"${attr("value", searchQuery)} placeholder="Enter your medication..."> `;
    {
      $$payload.out += "<!--[!-->";
    }
    $$payload.out += `<!--]--></div> `;
    if (selectedDrugs.length) {
      $$payload.out += "<!--[-->";
      const each_array_1 = ensure_array_like(selectedDrugs);
      $$payload.out += `<div class="selected-drugs typo-body"><h3 class="typo-subtitle" style="color: var(--color-black)">Selected Drugs</h3> <ul><!--[-->`;
      for (let $$index_1 = 0, $$length = each_array_1.length; $$index_1 < $$length; $$index_1++) {
        let drug = each_array_1[$$index_1];
        $$payload.out += `<li><div class="drug-pill typo-body"><div class="pill-grid"><div class="cell name">${escape_html(drug.name)}</div> <div class="cell remove"><button>Remove</button></div> <div class="cell subtext">Started or changed in past 14 days?</div> <div class="cell radios"><div class="radio-group"><label><input type="radio"${attr("checked", drug.recentUse === true, true)}${attr("value", true)}>Yes</label> <label><input type="radio"${attr("checked", drug.recentUse === false, true)}${attr("value", false)}>No</label></div></div></div></div></li>`;
      }
      $$payload.out += `<!--]--></ul></div>`;
    } else {
      $$payload.out += "<!--[!-->";
    }
    $$payload.out += `<!--]--></div> <div class="buttons"><button>Clear</button> `;
    {
      $$payload.out += "<!--[!-->";
    }
    $$payload.out += `<!--]--></div> `;
    {
      $$payload.out += "<!--[!-->";
    }
    $$payload.out += `<!--]--> `;
    {
      $$payload.out += "<!--[!-->";
    }
    $$payload.out += `<!--]--></div>`;
  }
  $$payload.out += `<!--]--> `;
  {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]--> `;
  {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]--> `;
  {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]--> `;
  {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]-->`;
  if ($$store_subs) unsubscribe_stores($$store_subs);
  pop();
}

export { _page as default };
//# sourceMappingURL=_page.svelte-CK_Hh4V-.js.map
