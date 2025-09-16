import { e as error } from './index2-DzcLzHBX.js';

const load = async ({ locals }) => {
  const user = locals.user;
  if (!user?.is_admin || user.category !== "admin") {
    throw error(403, "Access Denied");
  }
  return {};
};

var _page_server_ts = /*#__PURE__*/Object.freeze({
  __proto__: null,
  load: load
});

const index = 10;
let component_cache;
const component = async () => component_cache ??= (await import('./_page.svelte-C1lLEFD2.js')).default;
const server_id = "src/routes/admin/drugs-not-found/+page.server.ts";
const imports = ["_app/immutable/nodes/10.gjRuyZpu.js","_app/immutable/chunks/DMX4G7WS.js","_app/immutable/chunks/C5MjCpCw.js","_app/immutable/chunks/DNW7UKPL.js","_app/immutable/chunks/DEPG55fU.js","_app/immutable/chunks/DOEhXTyZ.js","_app/immutable/chunks/DQaqqIbH.js","_app/immutable/chunks/iyujw_Nt.js","_app/immutable/chunks/DugEeCd2.js","_app/immutable/chunks/hX6bvmB2.js","_app/immutable/chunks/DO3bjr4R.js","_app/immutable/chunks/Bfc47y5P.js","_app/immutable/chunks/CQSyYS4T.js","_app/immutable/chunks/B0J8VqOv.js","_app/immutable/chunks/DxSeUJKt.js"];
const stylesheets = ["_app/immutable/assets/10.ILIIsYCV.css"];
const fonts = [];

export { component, fonts, imports, index, _page_server_ts as server, server_id, stylesheets };
//# sourceMappingURL=10-CG--9S6z.js.map
