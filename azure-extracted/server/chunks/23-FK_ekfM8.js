import { e as error } from './index2-DzcLzHBX.js';

const load = async ({ locals }) => {
  console.log("🔍 Dashboard load - locals.user:", locals.user);
  if (!locals.user) {
    console.log("⚠️  WARNING: No session, but allowing access for OAuth testing");
    return {
      userCategory: "provider",
      isAdmin: true,
      isApprover: true
    };
  }
  if (locals.user.category === "clinician") {
    throw error(403, "Access Denied");
  }
  const data = {
    userCategory: locals.user.category,
    isAdmin: locals.user.is_admin,
    isApprover: locals.user.is_approver ?? false
  };
  console.log("Dashboard server load data:", data);
  console.log("locals.user:", locals.user);
  return data;
};

var _page_server_ts = /*#__PURE__*/Object.freeze({
  __proto__: null,
  load: load
});

const index = 23;
let component_cache;
const component = async () => component_cache ??= (await import('./_page.svelte-BmVp59F9.js')).default;
const server_id = "src/routes/dashboard/+page.server.ts";
const imports = ["_app/immutable/nodes/23.C0EZC2MD.js","_app/immutable/chunks/DMX4G7WS.js","_app/immutable/chunks/C5MjCpCw.js","_app/immutable/chunks/DNW7UKPL.js","_app/immutable/chunks/DEPG55fU.js","_app/immutable/chunks/DOEhXTyZ.js","_app/immutable/chunks/DQaqqIbH.js","_app/immutable/chunks/iyujw_Nt.js","_app/immutable/chunks/DugEeCd2.js","_app/immutable/chunks/hX6bvmB2.js","_app/immutable/chunks/DO3bjr4R.js","_app/immutable/chunks/DVy_nCxv.js","_app/immutable/chunks/uRpG8TZR.js","_app/immutable/chunks/CCyjJk4W.js","_app/immutable/chunks/Bfc47y5P.js","_app/immutable/chunks/CQSyYS4T.js","_app/immutable/chunks/B0J8VqOv.js","_app/immutable/chunks/DeKiOCvb.js","_app/immutable/chunks/D3PnfbxM.js","_app/immutable/chunks/C-b6qnW9.js","_app/immutable/chunks/DxSeUJKt.js","_app/immutable/chunks/CvmYViMX.js"];
const stylesheets = ["_app/immutable/assets/23.i40Q1WAP.css"];
const fonts = [];

export { component, fonts, imports, index, _page_server_ts as server, server_id, stylesheets };
//# sourceMappingURL=23-FK_ekfM8.js.map
