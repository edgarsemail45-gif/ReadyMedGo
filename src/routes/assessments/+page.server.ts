import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
  console.log('🔍 Assessments load - locals.user:', locals.user);
  
  if (!locals.user) {
    throw error(401, 'Unauthorized');
  }

  if (locals.user.category === 'clinician') {
    throw error(403, 'Access Denied');
  }

  const data = {
    userCategory: locals.user.category,
    isAdmin: locals.user.is_admin
  };
  
  console.log('🔍 Assessments data:', data);
  return data;
};
