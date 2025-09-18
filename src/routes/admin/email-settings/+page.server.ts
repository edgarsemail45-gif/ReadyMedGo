import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { client } from '$lib/db';

export const load: PageServerLoad = async ({ locals }) => {
  const user = locals.user;

  const isPlatformAdmin = user?.category === 'admin' && user?.company_category === 'platform';
  const isProviderAdmin = user?.category === 'provider' && user.is_admin;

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
    isAdmin: user.is_admin,
    userClientId: user.company_id,
    userClientName: userClientName
  };
};
