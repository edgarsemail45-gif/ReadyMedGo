import { r as redirect } from './index2-DzcLzHBX.js';

const load = async ({ locals }) => {
  const user = locals.user;
  if (!user) {
    throw redirect(302, "/login");
  }
  const category = user.category?.toLowerCase?.();
  const isClinician = category === "clinician";
  const isAdmin = category === "admin" || user.is_admin === true;
  if (!isClinician && !isAdmin) {
    throw redirect(302, "/unauthorised");
  }
  return {};
};

var _page_server_ts = /*#__PURE__*/Object.freeze({
  __proto__: null,
  load: load
});

const index = 24;
let component_cache;
const component = async () => component_cache ??= (await import('./_page.svelte-ufEBaBvI.js')).default;
const server_id = "src/routes/dashboard-clinician/+page.server.ts";
const imports = ["_app/immutable/nodes/24.Dw_Ngaj7.js","_app/immutable/chunks/DMX4G7WS.js","_app/immutable/chunks/C5MjCpCw.js","_app/immutable/chunks/DNW7UKPL.js","_app/immutable/chunks/DEPG55fU.js","_app/immutable/chunks/DOEhXTyZ.js","_app/immutable/chunks/iyujw_Nt.js","_app/immutable/chunks/DugEeCd2.js","_app/immutable/chunks/DVy_nCxv.js","_app/immutable/chunks/uRpG8TZR.js","_app/immutable/chunks/CQSyYS4T.js","_app/immutable/chunks/DxSeUJKt.js"];
const stylesheets = [];
const fonts = [];

export { component, fonts, imports, index, _page_server_ts as server, server_id, stylesheets };
//# sourceMappingURL=24-Cbxd6t6c.js.map
