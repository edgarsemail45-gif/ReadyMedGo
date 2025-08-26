import { redirect } from '@sveltejs/kit';

export function load() {
  // This page should only be accessed with proper session data
  // Server-side validation will happen in the client component
  return {};
}
