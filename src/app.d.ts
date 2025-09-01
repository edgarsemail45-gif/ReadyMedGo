// src/app.d.ts
declare module '@sveltejs/kit' {
  interface Locals {
    user?: {
      userId: number;
      username: string;
      is_admin: boolean;
      category?: string;
      role?: string;
      iat: number;
      exp: number;
      company_id: number | null;
      is_approver?: boolean;
    } | null;
  }
}
