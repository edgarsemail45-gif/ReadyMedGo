import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
  if (!locals.user) {
    throw error(403, 'Access Denied');
  }

  if (locals.user.category === 'clinician') {
    throw error(403, 'Access Denied');
  }

  return {
    userCategory: locals.user.category,
    isAdmin: locals.user.is_admin
  };
};
