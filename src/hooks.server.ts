import type { Handle } from '@sveltejs/kit';
import jwt from 'jsonwebtoken';
import { JWT_SECRET } from '$env/static/private';

function getUserFromToken(token: string) {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch {
    return null;
  }
}

export const handle: Handle = async ({ event, resolve }) => {
  const token = event.cookies.get('session');
  const user = token ? getUserFromToken(token) : null;

  console.log('Resolved user from session token:', user);

  event.locals.user = user;
  return resolve(event);
};
