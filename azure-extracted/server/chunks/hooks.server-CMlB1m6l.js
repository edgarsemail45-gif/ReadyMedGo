import jwt from 'jsonwebtoken';
import 'dotenv/config';
import './db-DU7OPv6l.js';
import 'pg';

const JWT_SECRET = process.env.JWT_SECRET;
console.log("🔍 JWT_SECRET in hooks:", JWT_SECRET ? "SET" : "MISSING");
function getUserFromToken(token) {
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    if (typeof decoded === "object" && "userId" in decoded && "username" in decoded && "is_admin" in decoded) {
      return decoded;
    }
    return null;
  } catch (error) {
    console.error("JWT verification failed:", error);
    return null;
  }
}
const handle = async ({ event, resolve }) => {
  console.log("🚀 HOOKS.SERVER.TS EXECUTING for:", event.url.pathname);
  const token = event.cookies.get("session");
  console.log("🔍 Session token from cookie:", token ? "EXISTS" : "MISSING");
  const decoded = token ? getUserFromToken(token) : null;
  console.log("🔍 JWT decoded result:", decoded ? "SUCCESS" : "FAILED");
  if (decoded) {
    console.log("🔍 JWT payload:", {
      userId: decoded.userId,
      username: decoded.username,
      is_admin: decoded.is_admin,
      category: decoded.category,
      client_id: decoded.client_id,
      is_approver: decoded.is_approver
    });
    const client_id = decoded.client_id ?? null;
    const is_approver = decoded.is_approver ?? false;
    event.locals.user = {
      userId: decoded.userId,
      username: decoded.username,
      is_admin: decoded.is_admin,
      category: decoded.category,
      client_id,
      is_approver,
      iat: decoded.iat,
      exp: decoded.exp
    };
  } else {
    event.locals.user = null;
  }
  console.log("🔍 Final event.locals.user:", event.locals.user ? "SET" : "NULL");
  if (event.locals.user) {
    console.log("🔍 User details:", {
      userId: event.locals.user.userId,
      username: event.locals.user.username,
      is_admin: event.locals.user.is_admin,
      category: event.locals.user.category,
      is_approver: event.locals.user.is_approver
    });
  }
  return resolve(event);
};

export { handle };
//# sourceMappingURL=hooks.server-CMlB1m6l.js.map
