import type { PageServerLoad } from './$types';
import { error } from '@sveltejs/kit';
import { client } from '$lib/db';
import { getBranding } from '$lib/server/branding';

export const load: PageServerLoad = async ({ locals, url }) => {
  const u = locals.user;
  if (!u) throw error(401, 'login');

  const idParam = url.searchParams.get('client_id');
  const clientId = idParam ? Number(idParam) : u.client_id;
  
  if (!clientId || isNaN(clientId)) throw error(400, 'Missing or invalid client_id');

  const result = await getBranding(clientId, client);
  
  return {
    branding: result?.branding ?? {},
    // CSS is now handled by the layout
    css: null
  };
};
