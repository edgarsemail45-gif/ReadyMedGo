import { a0 as ensure_array_like, X as bind_props, t as pop, $ as stringify, p as push } from './index-CmNEu-0B.js';
import { a as attr } from './attributes-BeaNKpgU.js';
import { e as escape_html } from './escaping-CqgfEcN3.js';

function _page($$payload, $$props) {
  push();
  let data = $$props["data"];
  let clients = [];
  let colours = {
    primary_colour: "",
    primary_colour_hover: "",
    primary_colour_dark: "",
    primary_colour_light: "",
    brand_bg: "",
    secondary_bg: "",
    logo_primary_color: "",
    logo_secondary_color: "",
    logo_shadow_color: ""
  };
  $$payload.out += `<div class="top-bar"><div class="top-bar-left"><button class="button">← Admin</button></div> <div class="logo"><span>Ready</span>Med<span>Go</span></div> <div class="top-bar-right"><button class="button">Log Out</button></div></div> <div class="content-container svelte-p3q6l7"><h2 class="typo-subtitle pt-5 pb-5">Branding Settings</h2> `;
  if (data.canPickClient) {
    $$payload.out += "<!--[-->";
    const each_array = ensure_array_like(clients);
    $$payload.out += `<p class="typo-subtitle align-left pb-5 pt-5">Client</p> <select class="input-base input-narrow" style="color: #000000 !important; background-color: #ffffff !important; border: 1px solid #000000 !important;"><!--[-->`;
    for (let $$index = 0, $$length = each_array.length; $$index < $$length; $$index++) {
      let c = each_array[$$index];
      $$payload.out += `<option${attr("value", c.id)} style="color: #000000; background-color: #ffffff;">${escape_html(c.company_name)} (${escape_html(c.category || "unknown")})</option>`;
    }
    $$payload.out += `<!--]--></select>`;
  } else {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]--> `;
  {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]--> <p class="typo-subtitle align-left pt-5 pb-5" style="margin-top: 2rem;">Colours</p> <div class="report-pill input-narrow"><input type="color"${attr("value", colours.primary_colour)}> <span class="severity-pill"${attr("style", `background-color: ${stringify(colours.primary_colour)}; width: 24px; height: 24px; border-radius: 9999px; border: 1px solid #ccc;`)}></span> <span class="typo-body" style="margin-left: auto;">Primary</span></div> <div class="report-pill input-narrow"><input type="color"${attr("value", colours.primary_colour_hover)}> <span class="severity-pill"${attr("style", `background-color: ${stringify(colours.primary_colour_hover)}; width: 24px; height: 24px; border-radius: 9999px; border: 1px solid #ccc;`)}></span> <span class="typo-body" style="margin-left: auto;">Primary Hover</span></div> <div class="report-pill input-narrow"><input type="color"${attr("value", colours.primary_colour_dark)}> <span class="severity-pill"${attr("style", `background-color: ${stringify(colours.primary_colour_dark)}; width: 24px; height: 24px; border-radius: 9999px; border: 1px solid #ccc;`)}></span> <span class="typo-body" style="margin-left: auto;">Primary Dark</span></div> <div class="report-pill input-narrow"><input type="color"${attr("value", colours.primary_colour_light)}> <span class="severity-pill"${attr("style", `background-color: ${stringify(colours.primary_colour_light)}; width: 24px; height: 24px; border-radius: 9999px; border: 1px solid #ccc;`)}></span> <span class="typo-body" style="margin-left: auto;">Primary Light</span></div> <div class="report-pill input-narrow"><input type="color"${attr("value", colours.brand_bg)}> <span class="severity-pill"${attr("style", `background-color: ${stringify(colours.brand_bg)}; width: 24px; height: 24px; border-radius: 9999px; border: 1px solid #ccc;`)}></span> <span class="typo-body" style="margin-left: auto;">Brand Background</span></div> <div class="report-pill input-narrow"><input type="color"${attr("value", colours.secondary_bg)}> <span class="severity-pill"${attr("style", `background-color: ${stringify(colours.secondary_bg)}; width: 24px; height: 24px; border-radius: 9999px; border: 1px solid #ccc;`)}></span> <span class="typo-body" style="margin-left: auto;">Secondary Background</span></div> <p class="typo-subtitle align-left pt-5 pb-5" style="margin-top: 2rem;">Logo Colors</p> <div class="report-pill input-narrow"><input type="color"${attr("value", colours.logo_primary_color)}> <span class="severity-pill"${attr("style", `background-color: ${stringify(colours.logo_primary_color)}; width: 24px; height: 24px; border-radius: 9999px; border: 1px solid #ccc;`)}></span> <span class="typo-body" style="margin-left: auto;">Logo Primary Color</span></div> <div class="report-pill input-narrow"><input type="color"${attr("value", colours.logo_secondary_color)}> <span class="severity-pill"${attr("style", `background-color: ${stringify(colours.logo_secondary_color)}; width: 24px; height: 24px; border-radius: 9999px; border: 1px solid #ccc;`)}></span> <span class="typo-body" style="margin-left: auto;">Logo Secondary Color</span></div> <div class="report-pill input-narrow"><input type="color"${attr("value", colours.logo_shadow_color)}> <span class="severity-pill"${attr("style", `background-color: ${stringify(colours.logo_shadow_color)}; width: 24px; height: 24px; border-radius: 9999px; border: 1px solid #ccc;`)}></span> <span class="typo-body" style="margin-left: auto;">Logo Shadow Color</span></div> <div class="button-group svelte-p3q6l7" style="margin-top: 1rem; margin-bottom: 2rem;"><button class="button small">Save</button> <button class="button small">Test page</button> <button class="button small">Debug Logos</button></div> <div style="height: 100px;"></div></div> `;
  {
    $$payload.out += "<!--[!-->";
  }
  $$payload.out += `<!--]-->`;
  bind_props($$props, { data });
  pop();
}

export { _page as default };
//# sourceMappingURL=_page.svelte-CJ_cSZ2H.js.map
