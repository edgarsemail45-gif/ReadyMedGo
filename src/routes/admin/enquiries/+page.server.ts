import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { client } from '$lib/db';

export const load: PageServerLoad = async ({ locals }) => {
  const user = locals.user;

  // Get company category from database if not in user object
  let company_category = user?.company_category;
  if (!company_category && user?.company_id) {
    const companyRes = await client.query('SELECT category FROM companies WHERE id = $1', [user.company_id]);
    if (companyRes.rows.length > 0) {
      company_category = companyRes.rows[0].category;
    }
  }

  // Platform admins and provider admins can access this page
  const isPlatformAdmin = user?.category === 'admin' && user?.is_admin && company_category === 'platform';
  const isProviderAdmin = user?.category === 'admin' && user?.is_admin && company_category === 'provider';
  
  if (!isPlatformAdmin && !isProviderAdmin) {
    throw error(403, 'Access Denied');
  }

  return {
    userCategory: user.category,
    companyCategory: company_category,
    isAdmin: user.is_admin
  };
};
