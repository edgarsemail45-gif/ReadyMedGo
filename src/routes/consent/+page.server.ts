import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
  // Consent page is publicly accessible - no authentication required
  return {};
};
