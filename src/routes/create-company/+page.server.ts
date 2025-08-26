import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
  if (!locals.user) throw error(403, 'Access Denied');
  const { category, is_admin } = locals.user;
  const ok = (category === 'admin' && is_admin) || (category === 'provider' && is_admin);
  if (!ok) throw error(403, 'Access Denied');
  return {};
};
