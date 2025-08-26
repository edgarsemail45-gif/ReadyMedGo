import { error, redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
  const user = locals.user;
  
  if (!user) {
    throw redirect(302, '/login');
  }
  
  const isAdmin = user.category === 'admin' && user.is_admin;
  const isProviderAdmin = user.category === 'provider' && user.is_admin;
  
  if (!isAdmin && !isProviderAdmin) {
    throw error(403, 'Access Denied');
  }
  
  return { user };
}; 