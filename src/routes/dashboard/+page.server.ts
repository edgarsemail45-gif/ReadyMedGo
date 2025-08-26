import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
  console.log('🔍 Dashboard load - locals.user:', locals.user);
  
  // TEMPORARY: Allow access for testing OAuth
  if (!locals.user) {
    console.log('⚠️  WARNING: No session, but allowing access for OAuth testing');
    // Return mock data for testing
    return {
      userCategory: 'provider',
      isAdmin: true,
      isApprover: true
    };
  }

  if (locals.user.category === 'clinician') {
    throw error(403, 'Access Denied');
  }

  const data = {
    userCategory: locals.user.category,
    isAdmin: locals.user.is_admin,
    isApprover: locals.user.is_approver ?? false
  };
  
  console.log('Dashboard server load data:', data);
  console.log('locals.user:', locals.user);
  
  return data;
};
