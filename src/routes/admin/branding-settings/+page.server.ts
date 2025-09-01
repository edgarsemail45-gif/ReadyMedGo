// src/routes/admin/branding-settings/+page.server.ts – replace
import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
export const load: PageServerLoad = async ({ locals, url }) => {
  const u = locals.user;
  if (!u) throw redirect(302, '/login');
  const isAdmin = u.category === 'admin' && u.is_admin;
  const isProviderAdmin = u.category === 'provider' && u.is_admin;
  if (!isAdmin && !isProviderAdmin) throw error(403, 'Access Denied');
      return { canPickClient: isAdmin || isProviderAdmin, initialClient: u.company_id };

};
