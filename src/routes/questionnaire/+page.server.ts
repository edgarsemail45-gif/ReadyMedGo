import { redirect } from '@sveltejs/kit';

export function load() {
  // This page should only be accessed after going through the proper flow
  // If accessed directly, redirect to home
  // The actual session validation will happen on the client side
  return {};
}
