import { e as error } from './index2-DzcLzHBX.js';

const load = async ({ locals }) => {
  const user = locals.user;
  const isPlatformAdmin = user?.category === "platform";
  const isProviderAdmin = user?.category === "provider" && user.is_admin;
  if (!isPlatformAdmin && !isProviderAdmin) {
    throw error(403, "Access Denied");
  }
  return {
    userCategory: user.category,
    isAdmin: user.is_admin,
    userClientId: user.client_id,
    userClientName: user.client_name || user.company_name
  };
};

var _page_server_ts = /*#__PURE__*/Object.freeze({
  __proto__: null,
  load: load
});

const index = 11;
let component_cache;
const component = async () => component_cache ??= (await import('./_page.svelte-B4uCQN8k.js')).default;
const server_id = "src/routes/admin/email-settings/+page.server.ts";
const imports = ["_app/immutable/nodes/11.DpyqnksS.js","_app/immutable/chunks/DMX4G7WS.js","_app/immutable/chunks/C5MjCpCw.js","_app/immutable/chunks/DNW7UKPL.js","_app/immutable/chunks/DEPG55fU.js","_app/immutable/chunks/DOEhXTyZ.js","_app/immutable/chunks/DQaqqIbH.js","_app/immutable/chunks/iyujw_Nt.js","_app/immutable/chunks/DugEeCd2.js","_app/immutable/chunks/DO3bjr4R.js","_app/immutable/chunks/DVy_nCxv.js","_app/immutable/chunks/uRpG8TZR.js","_app/immutable/chunks/CCyjJk4W.js","_app/immutable/chunks/CQSyYS4T.js","_app/immutable/chunks/DeKiOCvb.js","_app/immutable/chunks/D3PnfbxM.js","_app/immutable/chunks/C-b6qnW9.js","_app/immutable/chunks/DxSeUJKt.js"];
const stylesheets = ["_app/immutable/assets/11.CJIRMwgl.css"];
const fonts = [];

export { component, fonts, imports, index, _page_server_ts as server, server_id, stylesheets };
//# sourceMappingURL=11-BlQApAWV.js.map
