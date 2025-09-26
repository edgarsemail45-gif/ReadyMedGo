import type { PageServerLoad } from './$types';
import { redirect } from '@sveltejs/kit';
import { getBranding } from '$lib/server/branding';

export const load: PageServerLoad = async ({ locals, url }) => {
  const user = locals.user;
  if (!user) {
    throw redirect(302, '/login');
  }

  // Get referral ID from URL params
  const referralId = url.searchParams.get('referralId');
  if (!referralId) {
    throw redirect(302, '/dashboard');
  }

  // Get branding for the user's company
  let branding = null;
  try {
    branding = await getBranding(user.company_id, locals.db);
  } catch (error) {
    console.error('Error loading branding:', error);
  }

  return {
    user,
    referralId,
    branding
  };
};
