// src/routes/admin/branding-settings/+page.server.ts – replace
import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { client } from '$lib/db';

export const load: PageServerLoad = async ({ locals, url }) => {
  const u = locals.user;
  if (!u) throw redirect(302, '/login');
  
  // Get company category from database if not in user object
  let company_category = u.company_category;
  if (!company_category && u.company_id) {
    const companyRes = await client.query('SELECT category FROM companies WHERE id = $1', [u.company_id]);
    if (companyRes.rows.length > 0) {
      company_category = companyRes.rows[0].category;
    }
  }
  
  // Platform admins and provider admins can access this page
  const isPlatformAdmin = u.category === 'admin' && u.is_admin && company_category === 'platform';
  const isProviderAdmin = u.category === 'admin' && u.is_admin && company_category === 'provider';
  
  if (!isPlatformAdmin && !isProviderAdmin) throw error(403, 'Access Denied');
  
  return { 
    canPickClient: isPlatformAdmin, // Only platform admins can pick any client
    initialClient: u.company_id 
  };
};
