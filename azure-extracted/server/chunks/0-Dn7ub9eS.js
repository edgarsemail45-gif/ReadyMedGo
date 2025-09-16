import { c as client } from './db-DU7OPv6l.js';
import { g as getBranding } from './branding-CU0ZyRPM.js';
import 'dotenv/config';
import 'pg';

const DEFAULT_PAGES = /* @__PURE__ */ new Set([
  "/login",
  "/terms",
  "/thankyou",
  "/unauthorised",
  "/who-are-we",
  "/"
]);
const load = async ({ url, locals }) => {
  let userInfo = null;
  if (locals.user) {
    const userRes = await client.query(
      "SELECT first_name, last_name, category, is_admin, client_id FROM users WHERE id = $1",
      [locals.user.userId]
    );
    if (userRes.rows.length > 0) {
      const user = userRes.rows[0];
      let companyName = null;
      if (user.client_id) {
        const companyRes = await client.query(
          "SELECT company_name FROM clients WHERE id = $1",
          [user.client_id]
        );
        if (companyRes.rows.length > 0) {
          companyName = companyRes.rows[0].company_name;
        }
      }
      userInfo = {
        username: locals.user.username,
        firstName: user.first_name,
        lastName: user.last_name,
        category: user.category,
        isAdmin: user.is_admin,
        clientId: user.client_id,
        companyName,
        isImpersonation: locals.user.isImpersonation || false,
        originalAdminId: locals.user.originalAdminId
      };
    }
  }
  if (DEFAULT_PAGES.has(url.pathname) || !locals.user) {
    const brandingData2 = await getBranding(null, client);
    return {
      branding: brandingData2?.branding ?? null,
      brandingCss: brandingData2?.css ?? null,
      logoUrl: brandingData2?.logoUrl ?? null,
      userInfo
    };
  }
  if (url.pathname === "/admin/branding-settings/test-page") {
    const clientIdParam = url.searchParams.get("client_id");
    if (clientIdParam) {
      const clientId = Number(clientIdParam);
      if (!isNaN(clientId)) {
        const brandingData2 = await getBranding(clientId, client);
        return {
          branding: brandingData2?.branding ?? null,
          brandingCss: brandingData2?.css ?? null,
          logoUrl: brandingData2?.logoUrl ?? null,
          userInfo
        };
      }
    }
    const defaultBrandingData = await getBranding(null, client);
    return {
      branding: defaultBrandingData?.branding ?? null,
      brandingCss: defaultBrandingData?.css ?? null,
      logoUrl: defaultBrandingData?.logoUrl ?? null,
      userInfo
    };
  }
  const brandingData = await getBranding(locals.user?.client_id ?? null, client);
  if (!brandingData) {
    return { branding: null, brandingCss: null, logoUrl: null, userInfo };
  }
  return {
    branding: brandingData.branding,
    brandingCss: brandingData.css,
    logoUrl: brandingData.logoUrl,
    userInfo
  };
};

var _layout_server_ts = /*#__PURE__*/Object.freeze({
  __proto__: null,
  load: load
});

const index = 0;
let component_cache;
const component = async () => component_cache ??= (await import('./_layout.svelte-PBGryyqJ.js')).default;
const server_id = "src/routes/+layout.server.ts";
const imports = ["_app/immutable/nodes/0.D-ZDAg_4.js","_app/immutable/chunks/DMX4G7WS.js","_app/immutable/chunks/C5MjCpCw.js","_app/immutable/chunks/DNW7UKPL.js","_app/immutable/chunks/DEPG55fU.js","_app/immutable/chunks/DOEhXTyZ.js","_app/immutable/chunks/DQaqqIbH.js","_app/immutable/chunks/DugEeCd2.js","_app/immutable/chunks/CQSyYS4T.js","_app/immutable/chunks/DeKiOCvb.js","_app/immutable/chunks/uRpG8TZR.js","_app/immutable/chunks/D3PnfbxM.js","_app/immutable/chunks/C-b6qnW9.js","_app/immutable/chunks/CuWC-1rT.js","_app/immutable/chunks/Cr0dhY3v.js","_app/immutable/chunks/DM6c-vwf.js","_app/immutable/chunks/DxSeUJKt.js"];
const stylesheets = ["_app/immutable/assets/0.DzzVguD8.css"];
const fonts = [];

export { component, fonts, imports, index, _layout_server_ts as server, server_id, stylesheets };
//# sourceMappingURL=0-Dn7ub9eS.js.map
