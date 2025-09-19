// src/routes/admin/branding-settings/+page.server.ts – replace
import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
export const load: PageServerLoad = async ({ locals, url }) => {
  const u = locals.user;
  if (!u) throw redirect(302, '/login');
  
  // Platform admins and provider admins can access this page
  const isPlatformAdmin = u.category === 'admin' && u.is_admin && u.company_category === 'platform';
  const isProviderAdmin = u.category === 'admin' && u.is_admin && u.company_category === 'provider';
  
  if (!isPlatformAdmin && !isProviderAdmin) throw error(403, 'Access Denied');
  
  return { canPickClient: isPlatformAdmin || isProviderAdmin, initialClient: u.company_id };
};
