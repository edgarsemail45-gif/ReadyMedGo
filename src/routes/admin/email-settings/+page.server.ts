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

  const isPlatformAdmin = user?.category === 'admin' && user?.is_admin && company_category === 'platform';
  const isProviderAdmin = user?.category === 'admin' && user?.is_admin && company_category === 'provider';

  if (!isPlatformAdmin && !isProviderAdmin) {
    throw error(403, 'Access Denied');
  }

  let userClientName = null;
  
  // If user has a company_id, fetch the actual company name from database
  if (user?.company_id) {
    try {
      const result = await client.query(
        'SELECT company_name FROM companies WHERE id = $1',
        [user.company_id]
      );
      
      if (result.rows.length > 0) {
        userClientName = result.rows[0].company_name;
      }
    } catch (err) {
      console.error('Failed to fetch company name:', err);
    }
  }

  return {
    userCategory: user.category,
    companyCategory: company_category,
    isAdmin: user.is_admin,
    userClientId: user.company_id,
    userClientName: userClientName,
    canPickClient: isPlatformAdmin // Only platform admins can pick any client
  };
};
