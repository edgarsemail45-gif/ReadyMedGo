// src/hooks.server.ts
import type { Handle } from '@sveltejs/kit';
import jwt from 'jsonwebtoken';
import 'dotenv/config';
const JWT_SECRET = process.env.JWT_SECRET;
console.log('🔍 JWT_SECRET in hooks:', JWT_SECRET ? 'SET' : 'MISSING');
// @ts-ignore
import { client } from '$lib/db'; // ✅ correct and matches your project structure

type UserPayload = {
  userId: number;
  username: string;
  is_admin: boolean;
  category?: string;
  company_id?: number;
  company_category?: string;
  is_approver?: boolean;
  isImpersonation?: boolean;
  originalAdminId?: number;
  iat: number;
  exp: number;
};

function getUserFromToken(token: string): UserPayload | null {
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    if (
      typeof decoded === 'object' &&
      'userId' in decoded &&
      'username' in decoded &&
      'is_admin' in decoded
    ) {
      return decoded as UserPayload;
    }
    return null;
  } catch (error) {
    console.error('JWT verification failed:', error);
    return null;
  }
}

export const handle: Handle = async ({ event, resolve }) => {
  console.log('🚀 HOOKS.SERVER.TS EXECUTING for:', event.url.pathname);
  const token = event.cookies.get('session');
  console.log('🔍 Session token from cookie:', token ? 'EXISTS' : 'MISSING');
  
  const decoded = token ? getUserFromToken(token) : null;
  console.log('🔍 JWT decoded result:', decoded ? 'SUCCESS' : 'FAILED');

  if (decoded) {
    console.log('🔍 JWT payload:', {
      userId: decoded.userId,
      username: decoded.username,
      is_admin: decoded.is_admin,
      category: decoded.category,
      company_id: decoded.company_id,
      is_approver: decoded.is_approver,
      company_category: decoded.company_category,
      isImpersonation: decoded.isImpersonation,
      originalAdminId: decoded.originalAdminId
    });
    
    // Use company_id and is_approver directly from the JWT token
    const company_id = decoded.company_id ?? null;
    const is_approver = decoded.is_approver ?? false;
    const company_category = decoded.company_category ?? null;
    const isImpersonation = decoded.isImpersonation ?? false;
    const originalAdminId = decoded.originalAdminId ?? undefined;

    event.locals.user = {
      userId: decoded.userId,
      username: decoded.username,
      is_admin: decoded.is_admin,
      category: decoded.category,
      company_id,
      company_category,
      is_approver,
      isImpersonation,
      originalAdminId,
      iat: decoded.iat,
      exp: decoded.exp
    };
  } else {
    event.locals.user = null;
  }

  console.log('🔍 Final event.locals.user:', event.locals.user ? 'SET' : 'NULL');
  if (event.locals.user) {
    console.log('🔍 User details:', {
      userId: event.locals.user.userId,
      username: event.locals.user.username,
      is_admin: event.locals.user.is_admin,
      category: event.locals.user.category,
      company_category: event.locals.user.company_category,
      is_approver: event.locals.user.is_approver,
      isImpersonation: event.locals.user.isImpersonation,
      originalAdminId: event.locals.user.originalAdminId
    });
  }

  return resolve(event);
};
