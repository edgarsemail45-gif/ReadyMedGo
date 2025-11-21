import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
  // This page is handled by the layout server load function
  // which treats /branding-kit as a DEFAULT_PAGE and returns default ReadyMedGo branding
  // No need to override anything here
  return {};
};

