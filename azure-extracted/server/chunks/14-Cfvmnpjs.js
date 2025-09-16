import { e as error } from './index2-DzcLzHBX.js';
import { c as client } from './db-DU7OPv6l.js';
import 'dotenv/config';
import 'pg';

const load = async ({ locals }) => {
  const user = locals.user;
  if (!user?.is_admin || user.category !== "admin") {
    throw error(403, "Access Denied");
  }
  try {
    const providersResult = await client.query(
      "SELECT id, company_name FROM clients WHERE category = $1 ORDER BY company_name",
      ["provider"]
    );
    const providers = providersResult.rows;
    const clientsResult = await client.query(
      "SELECT id, company_name FROM clients WHERE category = $1 ORDER BY company_name",
      ["client"]
    );
    const clients = clientsResult.rows;
    const relationshipsResult = await client.query(`
      SELECT 
        pc.provider_id,
        pc.client_id,
        p.company_name as provider_name,
        c.company_name as client_name,
        pc.created_at as assigned_date
      FROM provider_clients pc
      JOIN clients p ON pc.provider_id = p.id
      JOIN clients c ON pc.client_id = c.id
      ORDER BY p.company_name, c.company_name
    `);
    const providerClientRelationships = relationshipsResult.rows;
    return {
      providers,
      clients,
      providerClientRelationships
    };
  } catch (err) {
    console.error("Error loading providers page data:", err);
    throw error(500, "Failed to load data");
  }
};

var _page_server_ts = /*#__PURE__*/Object.freeze({
  __proto__: null,
  load: load
});

const index = 14;
let component_cache;
const component = async () => component_cache ??= (await import('./_page.svelte-CdwlWTcc.js')).default;
const server_id = "src/routes/admin/providers/+page.server.ts";
const imports = ["_app/immutable/nodes/14.AmImxMag.js","_app/immutable/chunks/DMX4G7WS.js","_app/immutable/chunks/C5MjCpCw.js","_app/immutable/chunks/DNW7UKPL.js","_app/immutable/chunks/DEPG55fU.js","_app/immutable/chunks/DOEhXTyZ.js","_app/immutable/chunks/DQaqqIbH.js","_app/immutable/chunks/iyujw_Nt.js","_app/immutable/chunks/DugEeCd2.js","_app/immutable/chunks/DO3bjr4R.js","_app/immutable/chunks/CCyjJk4W.js","_app/immutable/chunks/uRpG8TZR.js","_app/immutable/chunks/Bfc47y5P.js","_app/immutable/chunks/CQSyYS4T.js","_app/immutable/chunks/B0J8VqOv.js","_app/immutable/chunks/DeKiOCvb.js","_app/immutable/chunks/D3PnfbxM.js","_app/immutable/chunks/C-b6qnW9.js","_app/immutable/chunks/DxSeUJKt.js"];
const stylesheets = ["_app/immutable/assets/14.DCaC9TZ8.css"];
const fonts = [];

export { component, fonts, imports, index, _page_server_ts as server, server_id, stylesheets };
//# sourceMappingURL=14-Cfvmnpjs.js.map
