// src/routes/dashboard-clinician/+page.server.ts
import type { PageServerLoad } from './$types';
import { redirect } from '@sveltejs/kit';

export const load: PageServerLoad = async ({ locals }) => {
  const user = locals.user;

  if (!user) {
    throw redirect(302, '/login');
  }

  const role = user.role?.toLowerCase?.();

  const isClinician = role === 'clinician';
  const isAdmin = role === 'admin' || user.is_admin === true;

  if (!isClinician && !isAdmin) {
    throw redirect(302, '/unauthorised');
  }

  return {};
};
