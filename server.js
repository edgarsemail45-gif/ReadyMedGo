/**************************************************************************************************************************************************************************
 * server.js – Express + SvelteKit + PostgreSQL + Sessions
 **************************************************************************************************************************************************************************/

// ─── Imports ─────────────────────────────────────────────────────────────────
import 'dotenv/config';                  // Load environment variables
import express from 'express';
import cors from 'cors';
import session from 'express-session';
import cookieParser from 'cookie-parser';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import nodemailer from 'nodemailer';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { readdir } from 'fs/promises';

import { handler } from './build/handler.js';
import { pickReportTemplate } from './src/lib/severityLogic.js';
import PizZip from 'pizzip';
import Docxtemplater from 'docxtemplater';
import { DOMParser } from '@xmldom/xmldom';
import { Parser } from 'json2csv';
import dayjs from 'dayjs';
import { getSmtpTransporter } from './utils/email.js';
import pkg from 'pg';
import mime from 'mime-types';
import { logAudit } from './utils/auditLogger.js';
import imageModulePkg from 'docxtemplater-image-module-free';
import { ConfidentialClientApplication } from '@azure/msal-node';
import { OAuth2Client as GoogleClient } from 'google-auth-library';
import { encrypt, decrypt } from './utils/crypto.js';
import libre from 'libreoffice-convert';
import { promisify } from 'util';
const { ImageModule } = imageModulePkg;



// ... other requires (PizZip, Docxtemplater, nodemailer, etc.)

// ─── App Setup ───────────────────────────────────────────────────────────────
const app = express();
const port = process.env.PORT || 3000;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const { Pool, Client } = pkg;

// ─── JWT ─────────────────────────────────────────────────────────────────────
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  console.warn('⚠️  WARNING: JWT_SECRET is not set in your .env → jwt.verify will fail');
}

// ─── Constants ───────────────────────────────────────────────────────────────

const CONSULT_REPORTS = [1, 4, 7, 10, 13]; // Reports requiring consultation
const RETEST_REPORTS = [1, 3, 4, 6, 7, 9, 10, 11, 12, 13]; // Reports requiring retest

const VALID_TABLES = new Set([
    'brands', 'drugs', 'drugs_not_found', 'generics',
    'history', 'interactions', 'referrals', 'users', 'smtp_settings', 'password_resets', 'provider_clients', 'provider_logos', 'branding_settings', 'auth_type'
]);

// ─── Path Helpers ────────────────────────────────────────────────────────────


// ─── Database Setup ──────────────────────────────────────────────────────────
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  // ssl: { rejectUnauthorized: false }, // Uncomment if needed
});

const client = new Client({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL?.includes('.postgres.database.azure.com')
    ? { rejectUnauthorized: false }
    : false
});
client.connect();

// ─── Middleware ──────────────────────────────────────────────────────────────
app.use(cookieParser());

app.use(session({
  secret: process.env.SESSION_SECRET || 'keyboard cat',
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: false,         // true in production w/ HTTPS
    maxAge: 1000 * 60 * 60 // 1 hour
  }
}));

app.use(cors({
  origin: ['http://localhost:5173', /^https:\/\/.*\.ngrok-free\.app$/],
  credentials: true
}));

app.use(express.json());  // Body parser
app.use('/uploads', express.static('uploads'));



async function resolveAppConfig(client_id, provider) {
  const row = (await client.query(
    'SELECT oauth_client_id, oauth_client_secret, redirect_uri FROM oauth_app_config WHERE client_id=$1 AND provider=$2 LIMIT 1',
    [client_id, provider]
  )).rows[0];
  if (row) return { id: row.oauth_client_id, secret: decrypt(row.oauth_client_secret), redirect: row.redirect_uri };
  return provider === 'google'
    ? { id: process.env.GOOGLE_CLIENT_ID, secret: process.env.GOOGLE_CLIENT_SECRET, redirect: process.env.GOOGLE_REDIRECT }
    : { id: process.env.MS365_CLIENT_ID, secret: process.env.MS365_CLIENT_SECRET, redirect: process.env.MS365_REDIRECT };
}

// ─── Token for OAuth2 ────────────────────────────────────────────────────────
export async function getOrRefreshToken(client_id, provider, pg) {
  const row = (await pg.query(
    'SELECT * FROM oauth_credentials WHERE client_id=$1 AND provider=$2 LIMIT 1',
    [client_id, provider]
  )).rows[0];
  if (!row) throw new Error('No OAuth credentials');
  const now = Date.now();
  if (row.expires_at && now < new Date(row.expires_at).getTime() - 300000) return row; // still valid
  if (provider === 'microsoft') {
    const cca = new ConfidentialClientApplication({
      auth: { clientId: process.env.MS365_CLIENT_ID, clientSecret: process.env.MS365_CLIENT_SECRET, authority: 'https://login.microsoftonline.com/common' }
    });
    const result = await cca.acquireTokenByRefreshToken({
      refreshToken: decrypt(row.refresh_token),
      scopes: ['https://outlook.office.com/.default']
    });
    await pg.query(
      'UPDATE oauth_credentials SET access_token=$1, refresh_token=$2, expires_at=$3, updated_at=NOW() WHERE id=$4',
      [encrypt(result.accessToken), encrypt(result.refreshToken), new Date(result.expiresOn), row.id]
    );
    row.access_token = encrypt(result.accessToken);            // keep interface consistent
    row.refresh_token = encrypt(result.refreshToken);
    row.expires_at = result.expiresOn;
  } else {
    const g = new GoogleClient(process.env.GOOGLE_CLIENT_ID, process.env.GOOGLE_CLIENT_SECRET, process.env.GOOGLE_REDIRECT);
    g.setCredentials({ refresh_token: decrypt(row.refresh_token) });
    const { credentials } = await g.refreshAccessToken();
    await pg.query(
      'UPDATE oauth_credentials SET access_token=$1, refresh_token=$2, expires_at=$3, updated_at=NOW() WHERE id=$4',
      [encrypt(credentials.access_token), encrypt(credentials.refresh_token ?? decrypt(row.refresh_token)), new Date(credentials.expiry_date), row.id]
    );
    row.access_token = encrypt(credentials.access_token);
    row.refresh_token = encrypt(credentials.refresh_token ?? decrypt(row.refresh_token));
    row.expires_at = credentials.expiry_date;
  }
  return row;
}


// ─── JWT Token Helper ────────────────────────────────────────────────────────
function verifyToken(req, res) {
  const token = req.cookies.session || req.cookies.token;
  if (!token) {
    res.status(401).json({ error: 'No token. Unauthorized.' });
    return null;
  }

  try {
    return jwt.verify(token, JWT_SECRET);
  } catch {
    res.status(401).json({ error: 'Invalid token' });
    return null;
  }
}


function authenticateAdmin(req, res, next) {
  const token = req.cookies.session;
  if (!token) return res.status(401).json({ error: 'Not authenticated' });

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    pool.query(
      `SELECT id, username, is_admin, category, client_id FROM users WHERE id = $1`,
      [decoded.userId]
    ).then(result => {
      if (!result.rows.length) {
        return res.status(403).json({ error: 'User not found' });
      }

      const user = result.rows[0];

      if (!user.is_admin) {
        return res.status(403).json({ error: 'Admins only' });
      }

      req.user = user;
      next();
    }).catch(err => {
      console.error('DB error in authenticateAdmin:', err);
      res.status(500).json({ error: 'Server error' });
    });

  } catch (err) {
    res.status(401).json({ error: 'Invalid session' });
  }
}


function buildBrandingCss(b) {
  return `
    :root {
      --color-primary: ${b.primary_colour};
      --color-primary-hover: ${b.primary_colour_hover ?? b.primary_colour};
      --color-primary-dark: ${b.primary_colour_dark ?? b.primary_colour};
      --color-primary-light: ${b.primary_colour_light ?? b.primary_colour};
      --color-primary-rgb: ${b.primary_colour_rgb ?? '0,0,0'};
      --color-brand-bg: ${b.brand_bg ?? '#ffffff'};
      --color-secondary-bg: ${b.secondary_bg ?? '#f8f8f8'};
    }
  `.trim();
}




// ⬇️ Your routes go here below this point...

console.log('✅ server.js is running');

// Test endpoint to verify routing is working
app.get('/api/test', (req, res) => {
  res.json({ message: 'Test endpoint working - updated', timestamp: new Date().toISOString() });
});

// Test endpoint to decode JWT token
app.get('/api/decode-token', (req, res) => {
  const token = req.cookies.session;
  if (!token) {
    return res.json({ error: 'No session token found' });
  }
  
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    res.json({ 
      decoded,
      hasIsApprover: 'is_approver' in decoded,
      isApproverValue: decoded.is_approver
    });
  } catch (err) {
    res.json({ error: 'Invalid token', details: err.message });
  }
});

// Admin endpoint to force refresh user's JWT token (for testing)
app.post('/api/admin/force-refresh-token', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded || !decoded.is_admin) {
    return res.status(403).json({ error: 'Admin access required' });
  }

  const { username } = req.body;
  if (!username) {
    return res.status(400).json({ error: 'Username required' });
  }

  try {
    // Get current user data
    const userRes = await client.query(
      'SELECT id, username, is_approver FROM users WHERE username = $1',
      [username]
    );

    if (userRes.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const user = userRes.rows[0];
    
    res.json({ 
      message: 'User found',
      userId: user.id,
      username: user.username,
      is_approver: user.is_approver,
      note: 'User needs to log out and log back in to get new JWT token with is_approver field'
    });
  } catch (err) {
    console.error('Force refresh token error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/api/oauth/refresh', authenticateAdmin, async (req, res) => {
  const { client_id } = req.body;
  try {
    const row = await getOrRefreshToken(client_id, 'microsoft', client).catch(() => getOrRefreshToken(client_id, 'google', client));
    res.json({ ok: true, expires_at: row.expires_at });
  } catch (err) {
    console.error('/api/oauth/refresh', err);
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/oauth/status', authenticateAdmin, async (req, res) => {
  try {
    const { client_id } = req.query;
    const row = (await client.query(
      'SELECT provider, user_email, expires_at FROM oauth_credentials WHERE client_id=$1 LIMIT 1',
      [client_id]
    )).rows[0];
    if (!row) return res.json({ connected: false });
    res.json({ connected: true, provider: row.provider, user_email: row.user_email, expires_at: row.expires_at });
  } catch (err) {
    console.error('/api/oauth/status error', err);
    res.status(500).json({ error: 'server' });
  }
});

app.get('/api/oauth/ms365/initiate', authenticateAdmin, (req, res) => {
  const state = crypto.randomBytes(12).toString('hex');
  req.session.oauthState = state;
  req.session.oauthClientId = req.user.client_id;

  const params = new URLSearchParams({
    client_id: process.env.MS365_CLIENT_ID,
    response_type: 'code',
    redirect_uri: process.env.MS365_REDIRECT,
    response_mode: 'query',
    scope: 'offline_access https://outlook.office.com/SMTP.Send',
    state
  });

  res.redirect(`https://login.microsoftonline.com/common/oauth2/v2.0/authorize?${params.toString()}`);
});


app.get('/api/oauth/ms365/callback', async (req, res) => {
  const { code, state } = req.query;
  if (!state || !req.session || state !== req.session.oauthState) {
    return res.status(400).send('State mismatch or no session');
  }

  const clientId = req.session.oauthClientId;
  if (!clientId) return res.status(400).send('Missing client context');

  const cca = new ConfidentialClientApplication({
    auth: {
      clientId: process.env.MS365_CLIENT_ID,
      clientSecret: process.env.MS365_CLIENT_SECRET,
      authority: 'https://login.microsoftonline.com/common'
    }
  });

  try {
    const result = await cca.acquireTokenByCode({
      code,
      redirectUri: process.env.MS365_REDIRECT,
      scopes: ['https://outlook.office.com/SMTP.Send', 'offline_access']
    });

    await client.query(`
      INSERT INTO oauth_credentials (client_id, provider, user_email, access_token, refresh_token, scope, expires_at)
      VALUES ($1, 'microsoft', $2, $3, $4, $5, $6)
      ON CONFLICT (client_id, provider)
      DO UPDATE SET access_token = EXCLUDED.access_token,
                    refresh_token = EXCLUDED.refresh_token,
                    scope = EXCLUDED.scope,
                    expires_at = EXCLUDED.expires_at,
                    updated_at = NOW()
    `, [
      clientId,
      result.account.username,
      encrypt(result.accessToken),
      encrypt(result.refreshToken),
      'SMTP.Send',
      result.expiresOn
    ]);

    res.redirect('/admin/email-settings?oauth=success');
  } catch (err) {
    console.error('/api/oauth/ms365/callback error:', err);
    res.status(500).send('OAuth error');
  }
});


/* Google OAuth2 flow */
app.get('/api/oauth/google/initiate', authenticateAdmin, (req, res) => {
  const gClient = new GoogleClient(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT
  );

  req.session.oauthClientId = req.user.client_id;
  const url = gClient.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: ['https://mail.google.com/']
  });

  res.redirect(url);
});


app.get('/api/oauth/google/callback', async (req, res) => {
  const { code } = req.query;
  if (!code || !req.session?.oauthClientId) return res.status(400).send('Missing session context');

  const gClient = new GoogleClient(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT
  );

  try {
    const { tokens } = await gClient.getToken(code);
    gClient.setCredentials(tokens);

    await client.query(`
      INSERT INTO oauth_credentials (client_id, provider, user_email, access_token, refresh_token, scope, expires_at)
      VALUES ($1, 'google', $2, $3, $4, $5, $6)
      ON CONFLICT (client_id, provider)
      DO UPDATE SET access_token = EXCLUDED.access_token,
                    refresh_token = EXCLUDED.refresh_token,
                    scope = EXCLUDED.scope,
                    expires_at = EXCLUDED.expires_at,
                    updated_at = NOW()
    `, [
      req.session.oauthClientId,
      tokens.email || req.session.email,
      encrypt(tokens.access_token),
      encrypt(tokens.refresh_token),
      tokens.scope,
      new Date(tokens.expiry_date)
    ]);

    res.redirect('/admin/email-settings?oauth=success');
  } catch (err) {
    console.error('/api/oauth/google/callback error:', err);
    res.status(500).send('OAuth error');
  }
});


/**************************************************************************************************************************************************************************
 Delete a row in /dashboard-admin/tables
 **************************************************************************************************************************************************************************/
app.delete('/api/tables/:table/:id', async (req, res) => {
  const { table, id } = req.params;
  if (!VALID_TABLES.has(table)) {
    return res.status(400).json({ error: 'Invalid table' });
  }

  try {
    await pool.query(
      `DELETE FROM ${table} WHERE id = $1`,
      [id]
    );
    return res.sendStatus(204);
  } catch (err) {
    console.error('DELETE error', err);
    return res.status(500).json({ error: 'Delete failed' });
  }
});










/**************************************************************************************************************************************************************************
 Create a New Row in /dashboard-admin/tables
 **************************************************************************************************************************************************************************/
app.post('/api/tables/:table', express.json(), async (req, res) => {
  const { table } = req.params;
  let data = req.body;

  if (!VALID_TABLES.has(table)) {
    return res.status(400).json({ error: 'Invalid table' });
  }

  // 1) normalize empty strings → null
  for (const k of Object.keys(data)) {
    if (data[k] === '') data[k] = null;
  }

  // 2) build dynamic INSERT
  const keys = Object.keys(data);
  const vals = Object.values(data);
  const cols = keys.map((k) => `"${k}"`).join(', ');
  const placeholders = keys.map((_, i) => `$${i+1}`).join(', ');
  const sql = `
    INSERT INTO ${table} (${cols})
    VALUES (${placeholders})
    RETURNING *;
  `;

  try {
    const result = await pool.query(sql, vals);
    return res.status(201).json(result.rows[0]);
  } catch (err) {
    if (err.code === '23503') {
      // foreign key violation
      return res
        .status(400)
        .json({ error: `Foreign key violation: ${err.detail}` });
    }
    console.error('INSERT error', err);
    return res.status(500).json({ error: 'Insert failed' });
  }
});









/**************************************************************************************************************************************************************************
 * Setup Nodemailer Transport
 **************************************************************************************************************************************************************************/
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST, 
  port: Number(process.env.SMTP_PORT) || 587,
  secure: false, // use true for port 465
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS
  }
});
transporter.verify()
  .then(() => console.log('SMTP Ready'))
  .catch(e => console.error('SMTP Error:', e));










/**************************************************************************************************************************************************************************
 * CREATE ACCOUNT (REGISTER)
 **************************************************************************************************************************************************************************/
app.post('/api/register', async (req, res) => {
  const {
    username,
    password,
    isEmployee,
    company,
    role,
    site,
    email,
    dateOfBirth,
    firstName,
    lastName,
    category,
    timezone,
    is_approver,
    notify_of_approvals
  } = req.body;

  if (!username || !password || !company) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  try {
    // Check for duplicate username
    const existingUser = await client.query(
      'SELECT id FROM users WHERE username = $1',
      [username]
    );
    if (existingUser.rows.length > 0) {
      return res.status(400).json({ error: 'Username already taken' });
    }

    let client_id = null;

    // Only non-provider users need a client_id
    if (role !== 'provider') {
      const clientRes = await client.query(
        'SELECT id FROM clients WHERE company_name = $1',
        [company.trim()]
      );

      if (clientRes.rows.length > 0) {
        client_id = clientRes.rows[0].id;
      } else {
        const access_code = `${company.trim().toUpperCase().replace(/\s/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;
        const insertClient = await client.query(
          'INSERT INTO clients (company_name, access_code) VALUES ($1, $2) RETURNING id',
          [company.trim(), access_code]
        );
        client_id = insertClient.rows[0].id;
      }
    }

    const passwordHash = await bcrypt.hash(password, 10);

    await client.query(
      `INSERT INTO users (
         username,
         password_hash,
         client_id,
         company,
         role,
         site,
         email,
         date_of_birth,
         first_name,
         last_name,
         category,
         timezone,
         is_approver,
         notify_of_approvals
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
      [
        username,
        passwordHash,
        !!isEmployee,
        client_id,
        company.trim(),
        role || null,
        site || null,
        email || null,
        dateOfBirth || null,
        firstName || null,
        lastName || null,
        category || null,
        timezone || 'UTC',
        is_approver || false,
        notify_of_approvals || false
      ]
    );

    res.json({ message: 'Account created successfully' });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'Server error registering user' });
  }
});










/**************************************************************************************************************************************************************************
 * LOGIN
 **************************************************************************************************************************************************************************/
import send2faCode from './utils/send2facode.js';

app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: 'Missing username or password' });
  }

  try {
    const userResult = await client.query(
      `SELECT id, username, category, password_hash, client_id, is_admin, two_factor_enabled, is_approver
       FROM users WHERE username = $1`,
      [username]
    );

    if (userResult.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    const {
      id,
      username: dbUsername,
      category,
      password_hash,
      is_admin,
      client_id,
      two_factor_enabled,
      is_approver
    } = userResult.rows[0];

    const match = await bcrypt.compare(password, password_hash);
    if (!match) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    if (two_factor_enabled) {
      // Generate short-lived cookie for 2FA session
      const tempToken = jwt.sign({ userId: id }, JWT_SECRET, { expiresIn: '10m' });

      res.cookie('session2fa', tempToken, {
        httpOnly: true,
        secure: false, // set to true in production
        sameSite: 'lax',
        maxAge: 10 * 60 * 1000
      });

      // Send code
      await send2faCode(client, id, client_id);

      return res.json({ requires2fa: true });
    }

    const fullToken = jwt.sign(
      {
        userId: id,
        username: dbUsername,
        category,
        is_admin,
        client_id,
        is_approver
      },
      JWT_SECRET,
      { expiresIn: '1h' }
    );

    res.cookie('session', fullToken, {
      httpOnly: true,
      secure: true, // set to true for Azure HTTPS
      sameSite: 'lax', // Changed back to 'lax' for production
      maxAge: 60 * 60 * 1000
    });

    console.log('Set cookie: session =', fullToken);

    await logAudit(client, {
      userId: id,
      action: 'login',
      targetTable: 'users',
      targetId: id,
      metadata: {
        username: dbUsername,
        category,
        client_id,
        is_admin
      }
    });

    const branding = await client.query(
    'SELECT * FROM branding_settings WHERE client_id = $1 LIMIT 1',
    [client_id]
  );

  if (branding.rows.length) {
    const brandingCss = buildBrandingCss(branding.rows[0]);
    res.cookie('branding_css', encodeURIComponent(brandingCss), {
      httpOnly: false,
      sameSite: 'lax',
      maxAge: 60 * 60 * 1000
    });
  }


    res.json({ message: 'Login successful', is_admin, category, username: dbUsername });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error logging in' });
  }
});

/* 2FA ROUTES */
app.post('/api/resend2fa', async (req,res)=>{ const tmp=req.cookies.session2fa; if(!tmp) return res.status(403).json({error:'No pending 2FA'}); const {userId}=jwt.verify(tmp,JWT_SECRET); await send2faCode(client,userId); res.json({sent:true}); });
app.post('/api/verify2fa', async (req,res)=>{ const {code}=req.body; const tmp=req.cookies.session2fa; if(!tmp) return res.status(403).json({error:'No pending 2FA'}); let p; try{p=jwt.verify(tmp,JWT_SECRET);}catch{ return res.status(403).json({error:'Expired'});} const {userId}=p; const match=await client.query('SELECT u.id,u.username,u.category,u.is_admin,u.client_id,u.is_approver FROM users u JOIN two_factor_codes c ON c.user_id=u.id WHERE u.id=$1 AND c.code=$2 AND c.expires_at>NOW()',[userId,code]); if(match.rows.length===0) return res.status(401).json({error:'Invalid or expired'}); await client.query('DELETE FROM two_factor_codes WHERE user_id=$1',[userId]); const {username,category,is_admin,client_id,is_approver}=match.rows[0]; const full=jwt.sign({userId,username,category,is_admin,client_id,is_approver},JWT_SECRET,{expiresIn:'1h'}); res.cookie('session',full,{httpOnly:true,sameSite:'lax',maxAge:3600000}); res.clearCookie('session2fa'); await logAudit(client,{userId,action:'2fa_verified',targetTable:'users',targetId:userId}); res.json({category,is_admin}); });




/**************************************************************************************************************************************************************************
 * SUBMIT ENQUIRY
 **************************************************************************************************************************************************************************/
app.post('/api/submitEnquiry', async (req, res) => {
  const { firstName, lastName, email, role, company, reason, message } = req.body;

  if (!email) {
    return res.status(400).json({ error: 'Email is required.' });
  }

  try {
    await client.query(
      `INSERT INTO enquiries 
        (first_name, last_name, email, role, company, reason, message)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [firstName, lastName, email, role, company, reason, message]
    );

    res.status(200).json({ message: 'Enquiry submitted successfully.' });
  } catch (err) {
    console.error('Error saving enquiry:', err);
    res.status(500).json({ error: 'Server error saving enquiry' });
  }
});










/**************************************************************************************************************************************************************************
 * GET ALL ENQUIRIES
 **************************************************************************************************************************************************************************/
app.get('/api/enquiries/all', async (req, res) => {
  try {
    const result = await client.query(
      `SELECT id, first_name, last_name, email, role, company, reason, message, submitted_at
       FROM enquiries
       ORDER BY submitted_at DESC`
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Error fetching enquiries:', err);
    res.status(500).json({ error: 'Error fetching enquiries' });
  }
});











/**************************************************************************************************************************************************************************
 * /api/search
 **************************************************************************************************************************************************************************/
app.get('/api/search', async (req, res) => {
  const searchQuery = req.query.query;
  try {
    const result = await client.query(
      `
      SELECT
        d.id,
        d.name,
        d.generic_id,
        g.appears_on_standard_panel
      FROM drugs d
      LEFT JOIN generics g ON d.generic_id = g.id
      WHERE d.name ILIKE $1
      `,
      [`%${searchQuery}%`]
    );

    const drugs = result.rows.map(row => ({
      id: row.id,
      name: row.name,
      generic_id: row.generic_id,
      appears_on_standard_panel: row.appears_on_standard_panel === true
    }));

    res.json(drugs);
  } catch (err) {
    console.error(err);
    res.status(500).send('Error searching drugs');
  }
});










/**************************************************************************************************************************************************************************
 * /api/interactions
 **************************************************************************************************************************************************************************/
app.get('/api/interactions', async (req, res) => {
  const { drug_a, drug_b } = req.query;
  try {
    const result = await client.query(
      `SELECT * FROM interactions
       WHERE (drug_a_id = (SELECT id FROM drugs WHERE name ILIKE $1)
       AND drug_b_id = (SELECT id FROM drugs WHERE name ILIKE $2))
       OR (drug_a_id = (SELECT id FROM drugs WHERE name ILIKE $2)
       AND drug_b_id = (SELECT id FROM drugs WHERE name ILIKE $1))`,
      [drug_a, drug_b]
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).send('Error fetching interactions');
  }
});










/**************************************************************************************************************************************************************************
 * /api/history (POST => save, GET => fetch)
 **************************************************************************************************************************************************************************/
app.post('/api/history', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;

  const { selectedDrugs } = req.body;
  if (!Array.isArray(selectedDrugs) || selectedDrugs.length === 0) {
    return res.status(400).json({ error: 'No selectedDrugs array provided' });
  }
  try {
    const selectedString = selectedDrugs.join(',');
    await client.query(
      'INSERT INTO history (user_id, selected_drugs) VALUES ($1, $2)',
      [decoded.userId, selectedString]
    );
    res.json({ message: 'History saved' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error saving history' });
  }
});

app.get('/api/history', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;
  
  try {
    // Get all history records for the user's referrals
    let query;
    let params;
    
    if (decoded.category === 'admin' && decoded.is_admin) {
      // Admin can see all history records
      query = `
        SELECT 
          h.id, 
          h.selected_drugs, 
          convert_to_user_timezone(h.timestamp, get_user_timezone($1)) AS timestamp, 
          h.severity,
          h.user_id,
          h.case_status,
          h.is_active,
          h.previous_history_id,
          COALESCE(h.referral_id, 
            CASE WHEN h.user_id < 0 THEN ABS(h.user_id) ELSE NULL END
          ) as referral_id,
          r.first_name || ' ' || r.last_name as referral_name,
          u.company as company,
          r.role as role,
          s.name as site,
          r.email as email,
          r.date_of_birth as date_of_birth,
          h.case_status AS phase_status,
          h.case_type,
          h.retest_date
      FROM history h
        LEFT JOIN referrals r ON r.id = COALESCE(h.referral_id, ABS(h.user_id))
        LEFT JOIN users u ON u.id = r.employer_id
        LEFT JOIN sites s ON s.id = r.site_id
        WHERE (r.id IS NULL OR r.is_archived = false)
        ORDER BY h.timestamp DESC
      `;
      params = [decoded.userId];
    } else if (decoded.category === 'referrer') {
      // Referrer can see history for their referrals
      query = `
        SELECT 
          h.id, 
          h.selected_drugs, 
          convert_to_user_timezone(h.timestamp, get_user_timezone($2)) AS timestamp, 
          h.severity,
          h.user_id,
          h.case_status,
          h.is_active,
          h.previous_history_id,
          COALESCE(h.referral_id, 
            CASE WHEN h.user_id < 0 THEN ABS(h.user_id) ELSE NULL END
          ) as referral_id,
          r.first_name || ' ' || r.last_name as referral_name,
          u.company as company,
          r.role as role,
          s.name as site,
          r.email as email,
          r.date_of_birth as date_of_birth,
          h.case_status AS phase_status,
          h.case_type,
          h.retest_date
        FROM history h
        LEFT JOIN referrals r ON r.id = COALESCE(h.referral_id, ABS(h.user_id))
        LEFT JOIN users u ON u.id = r.employer_id
        LEFT JOIN sites s ON s.id = r.site_id
        WHERE r.employer_id = $1 AND (r.id IS NULL OR r.is_archived = false)
        ORDER BY h.timestamp DESC
      `;
      params = [decoded.userId, decoded.userId];
    } else if (decoded.category === 'provider') {
      // Provider can see history for their clients' referrals
      query = `
        SELECT 
          h.id, 
          h.selected_drugs, 
          convert_to_user_timezone(h.timestamp, get_user_timezone($2)) AS timestamp, 
          h.severity,
          h.user_id,
          h.case_status,
          h.is_active,
          h.previous_history_id,
          COALESCE(h.referral_id, 
            CASE WHEN h.user_id < 0 THEN ABS(h.user_id) ELSE NULL END
          ) as referral_id,
          r.first_name || ' ' || r.last_name as referral_name,
          u.company as company,
          r.role as role,
          s.name as site,
          r.email as email,
          r.date_of_birth as date_of_birth,
          h.case_status AS phase_status,
          h.case_type,
          h.retest_date
        FROM history h
        LEFT JOIN referrals r ON r.id = COALESCE(h.referral_id, ABS(h.user_id))
        LEFT JOIN users u ON u.id = r.employer_id
        LEFT JOIN sites s ON s.id = r.site_id
        WHERE r.employer_id IN (
          SELECT client_id FROM provider_clients WHERE provider_id = $1
        ) AND (r.id IS NULL OR r.is_archived = false)
        ORDER BY h.timestamp DESC
      `;
      params = [decoded.client_id, decoded.userId];
    } else {
      // Default case - user can only see their own history
      query = `
        SELECT 
          h.id, 
          h.selected_drugs, 
          convert_to_user_timezone(h.timestamp, get_user_timezone($2)) AS timestamp, 
          h.severity,
          h.user_id,
          h.case_status,
          h.is_active,
          h.previous_history_id,
          NULL as referral_id,
          NULL as referral_name,
          NULL as company,
          NULL as role,
          NULL as site,
          NULL as email,
          NULL as date_of_birth,
          h.case_status as phase_status,
          h.case_type,
          h.retest_date
        FROM history h
      WHERE h.user_id = $1
      ORDER BY h.timestamp DESC
      `;
      params = [decoded.userId, decoded.userId];
    }
    
    const result = await client.query(query, params);
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error fetching history' });
  }
});










/**************************************************************************************************************************************************************************
 * /api/history/batch
 * Insert multiple history rows in a single request
 **************************************************************************************************************************************************************************/
app.post('/api/history/batch', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;

  const interactions = req.body;
  if (!Array.isArray(interactions)) {
    return res.status(400).json({ error: 'Expected an array of interactions' });
  }
  try {
    for (const item of interactions) {
      const { selectedDrugs, severity } = item;
      await client.query(
        `INSERT INTO history (user_id, selected_drugs, severity) VALUES ($1, $2, $3)`,
        [decoded.userId, selectedDrugs, severity || 'unknown']
      );
    }
    res.json({ message: 'Batch insert completed' });
  } catch (err) {
    console.error('Error inserting batch history:', err);
    res.status(500).json({ error: 'Failed to insert batch history' });
  }
});










/**************************************************************************************************************************************************************************
 * /api/user (checks if user is employer or employee)
 **************************************************************************************************************************************************************************/
app.get('/api/user', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;
  try {
    const userResult = await client.query(
      `SELECT username, company, role, email, date_of_birth, category, is_admin 
       FROM users 
       WHERE id = $1`,
      [decoded.userId]
    );
    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }
    const user = userResult.rows[0];
    res.json({
      username: user.username,
      company: user.company,
      role: user.role,
      email: user.email,
      date_of_birth: user.date_of_birth,
      category: user.category,
      is_admin: user.is_admin
    });
  } catch (err) {
    console.error('/api/user error:', err);
    res.status(500).json({ error: 'Server error fetching user' });
  }
});










/**************************************************************************************************************************************************************************
 * /api/employeeInteractions
 * Return list of history rows for a referral
 * (dummyUserId = -referralId)
 **************************************************************************************************************************************************************************/
app.get('/api/employeeInteractions', async (req, res) => {
  const user = verifyToken(req, res);
  if (!user) return;

  const empId = req.query.empId;
  if (!empId) {
    return res.status(400).json({ error: 'Missing employee (referral) ID (empId)' });
  }

  try {
    const referralRes = await pool.query(
      'SELECT employer_id FROM referrals WHERE id = $1',
      [empId]
    );

    if (referralRes.rows.length === 0) {
      return res.status(404).json({ error: 'Referral not found' });
    }

    const employerId = referralRes.rows[0].employer_id;

    // Allow admins to bypass all checks
    if (user.category === 'admin' && user.is_admin) {
      // proceed
    } else if (user.category === 'referrer') {
      if (employerId !== user.userId) {
        return res.status(403).json({ error: 'Not authorised for this referral' });
      }
    } else if (user.category === 'provider') {
      const clientsResult = await pool.query(
        'SELECT client_id FROM provider_clients WHERE provider_id = $1',
        [user.client_id]
      );
      const clientIds = clientsResult.rows.map(r => r.client_id);

      const referrerResult = await pool.query(
        'SELECT client_id FROM users WHERE id = $1',
        [employerId]
      );
      const referralClientId = referrerResult.rows[0]?.client_id;

      if (!clientIds.includes(referralClientId)) {
        return res.status(403).json({ error: 'Not authorised for this referral' });
      }
    } else {
      return res.status(403).json({ error: 'Access Denied' });
    }


    const dummyUserId = -Number(empId);
    const result = await pool.query(
      `SELECT
        id,
        selected_drugs,
        COALESCE(
          NULLIF(severity, 'Questionnaire'),
          CASE (extra_json->>'reportType')::int
            WHEN 2 THEN 'Minor'      WHEN 3 THEN 'Minor'
            WHEN 4 THEN 'Moderate'   WHEN 5 THEN 'Moderate'
            WHEN 6 THEN 'Major'      WHEN 7 THEN 'Major'
            ELSE 'None'
          END
        ) AS level,
        timestamp
      FROM history
      WHERE user_id = $1
      ORDER BY timestamp DESC`,
      [dummyUserId]
    );

    res.json(result.rows);
  } catch (err) {
    console.error('/api/employeeInteractions error:', err);
    res.status(500).json({ error: 'Server error fetching referral interactions' });
  }
});










/**************************************************************************************************************************************************************************
 * New Referral Endpoints
 **************************************************************************************************************************************************************************/
app.post('/api/createReferral', async (req, res) => {
  console.log('✅ /api/createReferral called');
  const decoded = verifyToken(req, res);
  if (!decoded) return;

  const {
    firstName,
    lastName,
    email,
    role,
    site,
    dateOfBirth,
    emailReferral,
    companyName
  } = req.body;

  if (!email) return res.status(400).json({ error: 'Missing email' });

  const normalizedDOB = dateOfBirth ? new Date(dateOfBirth).toISOString().slice(0, 10) : null;

  try {
    let employerId = decoded.userId;
    let clientId;

    if (decoded.is_admin && companyName) {
      const clientResult = await client.query(
        'SELECT id FROM clients WHERE company_name ILIKE $1 AND is_archived = false LIMIT 1',
        [companyName]
      );
      if (clientResult.rows.length > 0) {
        clientId = clientResult.rows[0].id;
      } else {
        const insertResult = await client.query(
          'INSERT INTO clients (company_name) VALUES ($1) RETURNING id',
          [companyName]
        );
        clientId = insertResult.rows[0].id;
      }
    } else {
      const userResult = await client.query(
        'SELECT client_id FROM users WHERE id = $1',
        [decoded.userId]
      );
      if (userResult.rows.length === 0) {
        return res.status(404).json({ error: 'User not found' });
      }
      clientId = userResult.rows[0].client_id;
    }

    // Look up site_id if site name is provided
    let siteId = null;
    if (site) {
      const siteResult = await client.query(
        'SELECT id FROM sites WHERE name ILIKE $1 AND client_id = $2 LIMIT 1',
        [site, clientId]
      );
      if (siteResult.rows.length > 0) {
        siteId = siteResult.rows[0].id;
      }
    }

    const existing = await client.query(
      `SELECT id, token FROM referrals
       WHERE employer_id = $1 AND email ILIKE $2
         AND first_name ILIKE $3 AND last_name ILIKE $4
         AND role ILIKE $5 AND site_id = $6
         AND date_of_birth = $7 AND can_submit = true
       ORDER BY created_at DESC
       LIMIT 1`,
      [
        employerId,
        email,
        firstName || '',
        lastName || '',
        role || '',
        siteId,
        normalizedDOB
      ]
    );

    let token;
    let accessCode;
    let referralId;

    if (existing.rows.length > 0) {
      token = existing.rows[0].token;
      accessCode = Math.floor(100000 + Math.random() * 900000).toString();
      referralId = existing.rows[0].id;

      await client.query(
        'UPDATE referrals SET access_code = $1, can_submit = true WHERE token = $2',
        [accessCode, token]
      );

      await logAudit(client, {
        userId: employerId,
        action: 'resend_referral',
        targetTable: 'referrals',
        targetId: existing.rows[0].id,
        metadata: { email, accessCode, firstName, lastName, role, site, dateOfBirth: normalizedDOB }
      });
    } else {
      token = crypto.randomUUID();
      accessCode = Math.floor(100000 + Math.random() * 900000).toString();

      const result = await client.query(
        `INSERT INTO referrals
         (employer_id, token, access_code, first_name, last_name,
          email, role, site_id, date_of_birth, client_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
         RETURNING id`,
        [
          employerId,
          token,
          accessCode,
          firstName || null,
          lastName || null,
          email,
          role || null,
          siteId,
          normalizedDOB,
          clientId
        ]
      );

      referralId = result.rows[0].id;

      await logAudit(client, {
        userId: employerId,
        action: 'create_referral',
        targetTable: 'referrals',
        targetId: result.rows[0].id,
        metadata: { email, accessCode, firstName, lastName, role, site, dateOfBirth: normalizedDOB }
      });
    }

    if (!emailReferral) {
      return res.json({ 
        message: 'Referral created (no email sent)', 
        token, 
        accessCode
      });
    }

    const FRONTEND = process.env.FRONTEND_URL || 'http://localhost:5173';
    const link = `${FRONTEND}/consent?ref=${token}`;

    // 🔍 Determine the provider of the client
    let providerId = 1;
    let providerName = 'ReadyMedGo';

    const providerRes = await client.query(
      `SELECT pc.provider_id, c.company_name AS provider_name
       FROM provider_clients pc
       JOIN clients c ON pc.provider_id = c.id
       WHERE pc.client_id = $1
       LIMIT 1`,
      [clientId]
    );

    if (providerRes.rows.length) {
      providerId = providerRes.rows[0].provider_id;
      providerName = providerRes.rows[0].provider_name;
    }

    // 🔐 Load email config
    const transporter = await getSmtpTransporter(providerId);
    if (!transporter) {
      return res.status(500).json({ error: 'Email not configured for this provider' });
    }

    const fromAddress =
      transporter.options?.auth?.user ||
      process.env.SMTP_FROM ||
      'noreply@readymedgo.com';

    await transporter.sendMail({
      from: fromAddress,
      to: email,
      subject: 'Your Medication Assessment Tool Link',
      html: `
        <p>Hello ${firstName || ''},</p>
        <p>You've been invited to use a medication assessment tool.</p>
        <p>You can start by clicking this link: <a href="${link}">${link}</a></p>
        ${accessCode ? `<p>Alternatively, visit the homepage and enter this code:</p>
        <p style="font-size: 1.5em; font-weight: bold;">${accessCode}</p>` : ''}
        <p>Thanks,</p>
        <p>The ${providerName} Team</p>
      `
    });

    res.json({ 
      message: 'Referral email sent', 
      token, 
      accessCode
    });
  } catch (err) {
    console.error('/api/createReferral error:', err);
    res.status(500).json({ error: 'Server error creating/refetching referral' });
  }
});









/**************************************************************************************************************************************************************************
 * resendReferralLink
 **************************************************************************************************************************************************************************/
app.post('/api/resendReferralLink', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;

  const { referralId } = req.body;
  if (!referralId) return res.status(400).json({ error: 'Missing referral ID' });

  try {
    let referral;

    if (decoded.category === 'admin' && decoded.is_admin) {
      // Admins can resend any referral
      const result = await client.query(`
        SELECT r.*, u.client_id
        FROM referrals r
        JOIN users u ON r.employer_id = u.id
        WHERE r.id = $1
      `, [referralId]);

      if (!result.rows.length) return res.status(404).json({ error: 'Referral not found' });
      referral = result.rows[0];

    } else if (decoded.category === 'provider' && decoded.is_admin) {
      // Provider admins can resend referrals from any company they're linked to
      const result = await client.query(`
        SELECT r.*, u.client_id
        FROM referrals r
        JOIN users u ON r.employer_id = u.id
        JOIN provider_clients pc ON pc.client_id = r.client_id
        WHERE r.id = $1 AND pc.provider_id = (
          SELECT client_id FROM users WHERE id = $2
        )
      `, [referralId, decoded.userId]);

      if (!result.rows.length) return res.status(404).json({ error: 'Referral not found or not under your clients' });
      referral = result.rows[0];

    } else {
      // Regular referrers can resend referrals they created OR referrals from their company
      const result = await client.query(`
        SELECT r.*, u.client_id
        FROM referrals r
        JOIN users u ON r.employer_id = u.id
        WHERE r.id = $1 AND (
          r.employer_id = $2 OR 
          u.client_id = (SELECT client_id FROM users WHERE id = $2)
        )
      `, [referralId, decoded.userId]);

      if (!result.rows.length) return res.status(404).json({ error: 'Referral not found' });
      referral = result.rows[0];
    }

    const accessCode = Math.floor(100000 + Math.random() * 900000).toString();

    await client.query(`
      UPDATE referrals SET access_code = $1, can_submit = true WHERE id = $2
    `, [accessCode, referralId]);

    const FRONTEND = process.env.FRONTEND_URL || 'http://localhost:5173';
    const link = `${FRONTEND}/consent?ref=${referral.token}`;

    // Lookup provider_id via provider_clients (or fallback to ReadyMedGo)
    let providerId = 1;
    let providerName = 'ReadyMedGo';

    const providerRes = await client.query(`
      SELECT pc.provider_id, c.company_name AS provider_name
      FROM provider_clients pc
      JOIN clients c ON pc.provider_id = c.id
      WHERE pc.client_id = $1
      LIMIT 1
    `, [referral.client_id]);

    if (providerRes.rows.length) {
      providerId = providerRes.rows[0].provider_id;
      providerName = providerRes.rows[0].provider_name;
    }

    // Use unified transporter logic
    const transporter = await getSmtpTransporter(providerId);
    if (!transporter) return res.status(500).json({ error: 'Email not configured for this provider' });

    const fromAddress =
      transporter.options?.auth?.user ||
      process.env.SMTP_FROM ||
      'noreply@readymedgo.com';

    await transporter.sendMail({
      from: fromAddress,
      to: referral.email,
      subject: 'Your ReadyMedGo Tool Link',
      html: `
        <p>Hello ${referral.first_name || ''},</p>
        <p>You've been invited to use a medication assessment tool.</p>
        <p>You can start by clicking this link: <a href="${link}">${link}</a></p>
        <p>Alternatively, visit the homepage and enter this code:</p>
        <p style="font-size: 1.5em; font-weight: bold;">${accessCode}</p>
        <p>Thanks,</p>
        <p>The ${providerName} Team</p>
      `
    });

    await logAudit(client, {
      userId: decoded.userId,
      action: 'resend_referral_link',
      targetTable: 'referrals',
      targetId: referralId,
      metadata: {
        email: referral.email,
        accessCode,
        firstName: referral.first_name,
        lastName: referral.last_name,
        role: referral.role
      }
    });

    res.json({ message: 'Referral link resent', accessCode });

  } catch (err) {
    console.error('/api/resendReferralLink error:', err);
    res.status(500).json({ error: 'Server error resending referral link' });
  }
});












/**************************************************************************************************************************************************************************
 * /api/referrerralSubmit
 ***************************************************
   – Called by the Tool page's "Submit" button when a referral link is in use
   – We now get ONE "submission" object that already contains the
     final severity level (None/Minor/Moderate/Major).  No more array.
*/
app.post('/api/referralSubmit', async (req, res) => {
  const { token, submission } = req.body;
  if (!token || !submission) {
    return res.status(400).json({ error: 'Missing token or submission' });
  }

  try {
    const { rows } = await client.query(
      `SELECT id, can_submit FROM referrals WHERE token = $1`,
      [token]
    );
    if (!rows.length) return res.status(404).json({ error: 'Invalid referral token' });

    const referral = rows[0];
    if (!referral.can_submit) {
      return res.status(403).json({ error: 'This referral has already been used' });
    }

    // Get the current active history record for this referral
    const historyResult = await client.query(
      `SELECT id FROM history WHERE referral_id = $1 AND is_active = true`,
      [referral.id]
    );

    if (historyResult.rows.length === 0) {
      return res.status(400).json({ error: 'No active case found for this referral' });
    }

    const historyId = historyResult.rows[0].id;

    // Use the new complete_case function to update the case and referral
    await client.query(
      `SELECT complete_case($1, $2, $3)`,
      [historyId, submission.severity, JSON.stringify(submission)]
    );

    // Check if an approval was created and send notifications
    try {
      const approvalResult = await client.query(
        `SELECT a.id, a.referral_id 
         FROM approvals a 
         WHERE a.referral_id = $1 
         AND a.created_date >= NOW() - INTERVAL '1 minute'
         ORDER BY a.created_date DESC 
         LIMIT 1`,
        [referral.id]
      );

      if (approvalResult.rows.length > 0) {
        const approval = approvalResult.rows[0];
        // Send email notifications to users with notify_of_approvals = true
        await notify_approval_users(approval.referral_id, approval.id);
      }
    } catch (notificationErr) {
      console.error('Error sending approval notifications:', notificationErr);
      // Don't fail the main request if notifications fail
    }

    res.json({ message: 'Referral submission accepted' });
  } catch (err) {
    console.error('/api/referralSubmit error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});










/**************************************************************************************************************************************************************************
 * /api/referrers
 **************************************************************************************************************************************************************************/
app.get('/api/referrers', async (req, res) => {
  try {
    const result = await client.query(`
      SELECT id, first_name, last_name, site, role, email, company
      FROM users
      WHERE is_admin = false
    `);
    res.json(result.rows);
  } catch (err) {
    console.error('Error fetching referrers:', err);
    res.status(500).json({ error: 'Server error fetching referrers' });
  }
});










/**************************************************************************************************************************************************************************
 * /api/companies
 **************************************************************************************************************************************************************************/
app.get('/api/companies', async (req, res) => {
  console.log('🔍 /api/companies endpoint hit');

  try {
    const result = await client.query(`
      SELECT
        c.id,
        c.company_name AS company,
        c.created_at,
        c.parent_company_id,
        c.access_code,
        c.category,
        parent.company_name AS parent_company_name,
        c.approval_required_for_retest,
        c.approval_required_for_consult,
        COUNT(DISTINCT h.id)::int AS usage,
        COUNT(DISTINCT u.id)::int AS user_count,
        COUNT(DISTINCT r.id)::int AS referral_count
      FROM clients c
      LEFT JOIN clients parent ON c.parent_company_id = parent.id
      LEFT JOIN users u ON u.client_id = c.id AND u.is_admin = false
      LEFT JOIN referrals r ON r.employer_id = u.id
      LEFT JOIN history h ON h.user_id = -r.id
      WHERE c.is_archived IS NOT TRUE
      GROUP BY c.id, c.company_name, c.created_at, c.parent_company_id, c.access_code, c.category, parent.company_name, c.approval_required_for_retest, c.approval_required_for_consult
      ORDER BY c.company_name;
    `);

    res.json(result.rows);

  } catch (err) {
    console.error('❌ Query error in /api/companies:', err);
    res.status(500).json({ error: 'Server error fetching companies' });
  }
});

/**************************************************************************************************************************************************************************
 * /api/updateCompany
 **************************************************************************************************************************************************************************/
app.post('/api/updateCompany', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;
  if (!decoded.is_admin) return res.status(403).json({ error: 'Admins only' });

  const { oldName, newName, parentCompanyId, approvalRequiredForRetest, approvalRequiredForConsult } = req.body;
  if (!oldName || !newName) return res.status(400).json({ error: 'Missing fields' });

  try {
    // Update clients table company_name, parent_company_id, approval_required_for_retest, and approval_required_for_consult
    await client.query(
      'UPDATE clients SET company_name = $1, parent_company_id = $2, approval_required_for_retest = $3, approval_required_for_consult = $4 WHERE company_name = $5', 
      [newName, parentCompanyId || null, approvalRequiredForRetest || false, approvalRequiredForConsult || false, oldName]
    );

    await logAudit(client, {
      userId: decoded.userId,
      action: 'update_company',
      targetTable: 'clients',
      targetId: null
    });

    res.json({ ok: true });
  } catch (err) {
    console.error('❌ /api/updateCompany error:', err);
    res.status(500).json({ error: 'Server error updating company' });
  }
});












/**************************************************************************************************************************************************************************
 * /api/companyUsers
 * Returns all non-admin users for the specified company.
 **************************************************************************************************************************************************************************/
app.get('/api/companyUsers', async (req, res) => {
  const user = verifyToken(req, res);
  if (!user || user.category !== 'provider') {
    return res.status(403).json({ error: 'Access Denied' });
  }

  const companyParam = req.query.company;
  if (!companyParam) {
    return res.status(400).json({ error: 'Missing company parameter' });
  }

  try {
    const clientRes = await pool.query(
      'SELECT id FROM clients WHERE company_name = $1',
      [companyParam]
    );
    if (clientRes.rows.length === 0) {
      return res.status(404).json({ error: 'Company not found' });
    }
    const targetClientId = clientRes.rows[0].id;

    const accessCheck = await pool.query(
      'SELECT 1 FROM provider_clients WHERE provider_id = $1 AND client_id = $2',
      [user.client_id, targetClientId]
    );
    if (accessCheck.rows.length === 0) {
      return res.status(403).json({ error: 'Not authorized to access this company' });
    }

    const usersRes = await pool.query(
      `SELECT id, first_name, last_name, role, email, category, created_at
       FROM users
       WHERE is_admin = false AND client_id = $1
       ORDER BY last_name, first_name`,
      [targetClientId]
    );

    res.json(usersRes.rows);
  } catch (err) {
    console.error('Error fetching users for company:', err);
    res.status(500).json({ error: 'Server error fetching users for company' });
  }
});











/**************************************************************************************************************************************************************************
 * '/api/drugsNotFound'
 * Drugs Not Found Route
 **************************************************************************************************************************************************************************/

app.post('/api/drugsNotFound', async (req, res) => {
  const { name, submitted_by } = req.body;
  if (!name) {
    return res.status(400).json({ error: 'Missing drug name' });
  }

  try {
    const result = await client.query(
      'INSERT INTO drugs_not_found (name, submitted_by) VALUES ($1, $2) RETURNING id, date_submitted',
      [name, submitted_by || null]
    );

    const adminEmail = process.env.ALERT_EMAIL || 'admin@example.com';

    // 🔍 Look up client_id from user if provided
    let clientId = null;
    if (submitted_by) {
      const userRes = await client.query(
        'SELECT client_id FROM users WHERE id = $1',
        [submitted_by]
      );
      if (userRes.rows.length) {
        clientId = userRes.rows[0].client_id;
      }
    }



    // ✉️ Use SMTP override if applicable
    let transporter;
    try {
      if (clientId) {
        const smtpResult = await client.query(
          `SELECT smtp_host, smtp_port, smtp_user, smtp_pass, smtp_from
           FROM smtp_settings WHERE client_id = $1 LIMIT 1`,
          [clientId]
        );

        if (smtpResult.rows.length > 0) {
          const smtp = smtpResult.rows[0];
          transporter = nodemailer.createTransport({
            host: smtp.host,
            port: smtp.port,
            secure: smtp.secure ?? false,
            auth: {
              user: smtp.username,
              pass: smtp.password
            }
          });
        }
      }

      // fallback to default if not set or missing fields
      if (!transporter) {
        transporter = nodemailer.createTransport({
          host: process.env.SMTP_HOST,
          port: parseInt(process.env.SMTP_PORT || '587'),
          secure: process.env.SMTP_SECURE === 'true',
          auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS
          }
        });
      }
    } catch (smtpErr) {
      console.error('SMTP config error:', smtpErr);
      return res.status(500).json({ error: 'Failed to configure email delivery' });
    }

    await transporter.sendMail({
      from: process.env.SMTP_FROM || 'noreply@yourapp.com',
      to: adminEmail,
      subject: 'New Drug Not Found Submission',
      text: `A new drug was submitted:\n\nName: ${name}\nSubmitted by ID: ${submitted_by ?? 'N/A'}\nDate: ${result.rows[0].date_submitted}`
    });

    res.json({ message: 'Submission recorded', record: result.rows[0] });
  } catch (err) {
    console.error('/api/drugsNotFound error:', err);
    res.status(500).json({ error: 'Server error inserting record' });
  }
});











/**************************************************************************************************************************************************************************
 * '/api/drugsNotFound/all'
 * Returns all drugs not found
 **************************************************************************************************************************************************************************/

app.get('/api/drugsNotFound/all', async (req, res) => {
  try {
    const result = await client.query(`
      SELECT id, name, date_submitted, submitted_by
      FROM drugs_not_found
      ORDER BY date_submitted DESC
    `);
    res.json(result.rows);
  } catch (err) {
    console.error('Error fetching drugs not found:', err);
    res.status(500).json({ error: 'Server error fetching drugs not found' });
  }
});











/**************************************************************************************************************************************************************************
 * /api/drugLevel — returns level_value for drug IDs
 **************************************************************************************************************************************************************************/
app.post('/api/drugLevel', async (req, res) => {
  const { drugIds } = req.body;
  if (!Array.isArray(drugIds) || drugIds.length === 0) {
    return res.status(400).json({ error: 'Missing or invalid drugIds array' });
  }

  try {
    const query = `
      SELECT d.id AS drug_id, g.level_value
      FROM drugs d
      JOIN generics g ON d.generic_id = g.id
      WHERE d.id = ANY($1::int[])
    `;
    const result = await client.query(query, [drugIds]);
    res.json(result.rows); // [{ drug_id, level_value }]
  } catch (err) {
    console.error('/api/drugLevel error:', err);
    res.status(500).json({ error: 'Error retrieving drug levels' });
  }
});









/**************************************************************************************************************************************************************************
 * Miscellaneous Routes
 **************************************************************************************************************************************************************************/
app.get('/robots933456.txt', (req, res) => {
  res.type('text/plain').send('User-agent: *\nDisallow: ');
});

app.get('/api/protected', (req, res) => {
  const token = req.cookies.session || req.cookies.token;
  if (!token) {
    return res.status(401).json({ error: 'No token. Unauthorized.' });
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    res.json({ message: `Hello user ${decoded.username}` });
  } catch (err) {
    res.status(401).json({ error: 'Invalid token' });
  }
});















/**************************************************************************************************************************************************************************
 * /api/sendReport  (docx merge + email + history)
 **************************************************************************************************************************************************************************/

function registerSendReportRoute(app) {
  console.log('🧩 Registering /api/sendReport');

  app.post('/api/sendReport', async (req, res) => {
    console.log('✅ /api/sendReport route HIT');

    const token = req.cookies.session || req.cookies.token;
    const {
      responses = {},
      pickedDrugs = [],
      referralToken,
      referralId: rawReferralId
    } = req.body;

    const levelValues = pickedDrugs && pickedDrugs.length > 0 ? pickedDrugs.map(d => Number(d.level_value)).filter(n => !isNaN(n)) : [];
    const hadSymptoms = responses && Object.values(responses).includes('Yes');
    const anyRecent = pickedDrugs && pickedDrugs.length > 0 ? pickedDrugs.some(d => d.recentUse) : false;
    const reportType = pickReportTemplate(levelValues, hadSymptoms, anyRecent);
    
    console.log('🔍 Report generation debug:', {
      pickedDrugs: pickedDrugs || [],
      levelValues,
      hadSymptoms,
      anyRecent,
      reportType,
      responses: responses || {}
    });
    
    if (reportType < 0 || reportType > 15) {
      return res.status(400).json({ error: 'Invalid reportType' });
    }

    let email, first_name, last_name, date_of_birth, role, site, company = '', referrer = '';
    let referralId = null, userId = null, clientId = null, providerId = 1, providerName = 'ReadyMedGo';
    let employerEmail = null;

    try {
      if (token) {
        const d = jwt.verify(token, JWT_SECRET);
        userId = d.userId;
        const u = await client.query(
          `SELECT email, first_name, last_name, date_of_birth, role, site_id, company, client_id
           FROM users WHERE id = $1`, [userId]
        );
        if (!u.rows.length) return res.status(404).json({ error: 'User not found' });
        ({ email, first_name, last_name, date_of_birth, role, site_id: site, company, client_id: clientId } = u.rows[0]);
      }

      if (referralToken) {
        const r = await client.query(
          `SELECT id, first_name, last_name, date_of_birth, role, site_id, employer_id, email as referral_email
           FROM referrals WHERE token = $1`, [referralToken]
        );
        if (!r.rows.length) return res.status(404).json({ error: 'Referral not found' });

        referralId = r.rows[0].id;
        
        // Debug: log what we got from the database
        console.log('🔍 Referral data from DB:', r.rows[0]);
        
        // Destructure with fallbacks to prevent errors
        first_name = r.rows[0].first_name;
        last_name = r.rows[0].last_name;
        date_of_birth = r.rows[0].date_of_birth;
        role = r.rows[0].role;
        site = r.rows[0].site_id;
        const referral_email = r.rows[0].email; // Get email directly
        
        console.log('🔍 Extracted referral_email:', referral_email);

        // Use referral's email if available, otherwise try to get from employer
        email = referral_email;
        
        const emp = await client.query(
          `SELECT email, company, client_id, first_name, last_name
           FROM users WHERE id = $1`, [r.rows[0].employer_id]
        );
        if (emp.rows.length) {
          // Only use employer email if referral doesn't have one
          if (!email) {
            ({ email } = emp.rows[0]);
          }
          ({ company, client_id: clientId } = emp.rows[0]);
          referrer = `${emp.rows[0].first_name} ${emp.rows[0].last_name}`.trim();
          
          // Store employer email for later use in sending referrer copy
          employerEmail = emp.rows[0].email;
        }
      }

      if (!referralId && rawReferralId) referralId = rawReferralId;
      if (!email || (!token && !referralToken && !referralId)) {
        return res.status(401).json({ error: 'Unauthorized' });
      }

      const providerRes = await client.query(`
        SELECT pc.provider_id, c.company_name AS provider_name
        FROM provider_clients pc
        JOIN clients c ON pc.provider_id = c.id
        WHERE pc.client_id = $1 LIMIT 1
      `, [clientId]);

      if (providerRes.rows.length) {
        providerId = providerRes.rows[0].provider_id;
        providerName = providerRes.rows[0].provider_name;
      }

      const templatePath = path.join(__dirname, 'reports', `report_type_${reportType}.docx`);
      if (!fs.existsSync(templatePath)) return res.status(500).json({ error: 'Template missing' });
      
      // Read and validate template
      const templateBuffer = fs.readFileSync(templatePath, 'binary');
      if (!templateBuffer || templateBuffer.length === 0) {
        return res.status(500).json({ error: 'Template file is empty or corrupted' });
      }
      
      const zip = new PizZip(templateBuffer);

      // Try to find logo - first by providerId, then by clientId if no provider relationship
      let logoPath = null;
      let logoRes = null;
      
      if (providerId) {
        // Try to find logo by provider ID first
        logoRes = await client.query(
          `SELECT logo_url FROM provider_logos WHERE client_id = $1 LIMIT 1`, [providerId]
        );
        if (logoRes.rows[0]?.logo_url) {
          logoPath = path.join(__dirname, logoRes.rows[0].logo_url);
        }
      }
      
      // If no logo found by providerId, try by clientId
      if (!logoPath) {
        logoRes = await client.query(
          `SELECT logo_url FROM provider_logos WHERE client_id = $1 LIMIT 1`, [clientId]
        );
        if (logoRes.rows[0]?.logo_url) {
          logoPath = path.join(__dirname, logoRes.rows[0].logo_url);
        }
      }

      console.log('🔎 clientId:', clientId, 'providerId:', providerId);
      console.log('🔍 Looking for logo at:', logoPath);
      console.log('⛳ Exists on disk?', logoPath ? fs.existsSync(logoPath) : 'No logo path');
      console.log('⛳ logoPath value:', JSON.stringify(logoPath));

      // If no logo found, continue without logo instead of throwing error
      if (!logoPath || !fs.existsSync(logoPath)) {
        console.log('⚠️ No logo found - continuing without logo');
        logoPath = null;
      }

      // Only create image module if we have a valid logo
      let imageModule = null;
      if (logoPath && fs.existsSync(logoPath)) {
        const imageOpts = {
          centered: false,
          getImage: () => fs.readFileSync(logoPath),
          getSize: () => [113, 38],
          fileType: mime.lookup(logoPath) || 'image/png'
        };
        const ImageModule = imageModulePkg.default || imageModulePkg;
        imageModule = new ImageModule(imageOpts);
      }

      const doc = new Docxtemplater(zip, {
        paragraphLoop: true,
        linebreaks: true,
        modules: imageModule ? [imageModule] : [],
        xmlParser: DOMParser,
        delimiters: {
          start: '[[',
          end: ']]'
        }
      });

      // Determine if any drugs appear on standard panel
      const hasStandardPanelDrugs = pickedDrugs && pickedDrugs.length > 0 && pickedDrugs.some(d => d.appears_on_standard_panel === true);
      
      // Ensure all required fields have fallback values to prevent template errors
      const reportData = {
        first_name: first_name || 'Unknown',
        last_name: last_name || 'Unknown',
        date_of_birth: date_of_birth ? new Date(date_of_birth).toLocaleDateString('en-AU') : 'Unknown',
        role: role || 'Unknown',
        site: site || 'Unknown',
        company: company || 'Unknown',
        referrer: referrer || 'Unknown',
        date: new Date().toLocaleDateString('en-AU'),
        responses: responses || {},
        reportType: reportType || 0,
        // Ensure responses are properly formatted for templates
        ...Object.fromEntries(
          Object.entries(responses || {}).map(([key, value]) => [
            key.replace(/[^a-zA-Z0-9_]/g, '_'),
            value
          ])
        ),
        drug_test_snippet: hasStandardPanelDrugs 
          ? 'One or more of these medications may be detected on a standard workplace drug test.'
          : 'None of these medications are typically detected on a standard workplace drug test.',
        image: 'ignored',
        // Add drug-specific merge fields
        picked_drugs: pickedDrugs && pickedDrugs.length > 0 ? pickedDrugs : [],
        drug_names: pickedDrugs && pickedDrugs.length > 0 ? pickedDrugs.map(d => d.name).join(', ') : 'No medications selected',
        drug_count: pickedDrugs ? pickedDrugs.length : 0,
        has_drugs: pickedDrugs && pickedDrugs.length > 0 ? 'Yes' : 'No'
      };

      // Also try alternative field names in case template uses different syntax
      const alternativeData = {
        ...reportData,
        // Alternative field names that might be used in templates
        drugTestSnippet: reportData.drug_test_snippet,
        drug_test_snippet_text: reportData.drug_test_snippet,
        drug_test_info: reportData.drug_test_snippet,
        // Alternative drug field names
        pickedDrugs: reportData.picked_drugs,
        drugNames: reportData.drug_names,
        drugCount: reportData.drug_count,
        hasDrugs: reportData.has_drugs,
        // Handle responses as individual fields if needed
        ...Object.fromEntries(
          Object.entries(responses || {}).map(([key, value]) => [
            key.replace(/[^a-zA-Z0-9_]/g, '_'),
            value
          ])
        )
      };

                    // Debug logging to see what data is being sent to the template
      console.log('🔍 Report data being sent to template:', {
        first_name,
        last_name,
        date_of_birth: new Date(date_of_birth).toLocaleDateString('en-AU'),
        role,
        site,
        company,
        referrer,
        date: new Date().toLocaleDateString('en-AU'),
        reportType,
        hasStandardPanelDrugs,
        drug_test_snippet: reportData.drug_test_snippet,
        pickedDrugsCount: pickedDrugs ? pickedDrugs.length : 0,
        samplePickedDrug: pickedDrugs && pickedDrugs.length > 0 ? {
          name: pickedDrugs[0].name,
          appears_on_standard_panel: pickedDrugs[0].appears_on_standard_panel
        } : null,
        // New drug merge fields
        drug_names: reportData.drug_names,
        drug_count: reportData.drug_count,
        has_drugs: reportData.has_drugs,
        picked_drugs: reportData.picked_drugs
      });

      // Add detailed merge field debugging
      console.log('🔍 FINAL MERGE FIELD DATA:', JSON.stringify(reportData, null, 2));
      console.log('🔍 TEMPLATE PATH:', templatePath);
      
      // Check if template file exists and log its size
      if (fs.existsSync(templatePath)) {
        const templateStats = fs.statSync(templatePath);
        console.log('🔍 Template file exists, size:', templateStats.size, 'bytes');
        console.log('🔍 Template file path:', templatePath);
        
        // Try to extract merge field names from template for debugging
        try {
          const templateContent = fs.readFileSync(templatePath, 'binary');
          const templateZip = new PizZip(templateContent);
          const templateDoc = new Docxtemplater(templateZip);
          
          // Get all tags from the template - using the correct delimiter format
          const templateTags = templateDoc.getFullText().match(/\[\[[^\]]+\]\]/g) || [];
          console.log('🔍 Template merge fields found:', templateTags);
          console.log('🔍 Total merge fields in template:', templateTags.length);
        } catch (templateError) {
          console.log('⚠️ Could not extract template merge fields:', templateError.message);
        }
      } else {
        console.error('❌ Template file not found at:', templatePath);
      }

      try {
        // Try with main data first
        console.log('🔄 Attempting to render template with main data...');
        doc.render(reportData);
        console.log('✅ Template rendered successfully with main data');
        console.log('📄 Template rendered, checking for merge field population...');
      } catch (renderError) {
        console.log('⚠️ Main data render failed, trying with alternative field names...');
        console.error('🔍 Main data render error:', renderError.message);
        try {
          console.log('🔄 Attempting to render template with alternative data...');
          doc.render(alternativeData);
          console.log('✅ Template rendered successfully with alternative data');
          console.log('📄 Template rendered with alternative data, checking for merge field population...');
        } catch (altRenderError) {
          console.error('❌ Both template rendering attempts failed');
          console.error('🔍 Main data error:', renderError.message);
          console.error('🔍 Alternative data error:', altRenderError.message);
          console.error('🔍 Template data that caused errors:', { reportData, alternativeData });
          throw new Error(`Template rendering failed with both data sets: ${renderError.message}, ${altRenderError.message}`);
        }
      }

      const ts = new Date().toISOString().replace(/[:.]/g, '-');
      const genDir = path.join(__dirname, 'reports', 'generated');
      if (!fs.existsSync(genDir)) fs.mkdirSync(genDir);

      const filename = `report_${referralId || first_name}_${reportType}_${ts}.docx`;
      const docPath = path.join(genDir, filename);
      const tmpDocx = doc.getZip().generate({ type: 'nodebuffer' });
      const tempPath = path.join(genDir, `temp_${Date.now()}.docx`);
      
      console.log('📄 Generated DOCX buffer size:', tmpDocx.length, 'bytes');
      console.log('📄 Saving DOCX to:', tempPath);
      fs.writeFileSync(tempPath, tmpDocx);
      
      // Verify the file was written and has content
      if (fs.existsSync(tempPath)) {
        const stats = fs.statSync(tempPath);
        console.log('📄 DOCX file saved successfully, size:', stats.size, 'bytes');
        if (stats.size === 0) {
          console.error('❌ DOCX file is empty after rendering!');
        } else {
          console.log('✅ DOCX file has content and is ready for delivery');
        }
      }

      // PDF conversion temporarily disabled for speed and merge field testing
      let attachmentPath = tempPath;
      console.log('📄 PDF conversion disabled - using DOCX output for merge field testing');
      console.log('📄 DOCX file saved at:', tempPath);


      const transporter = await getSmtpTransporter(providerId);
      const fromAddress = transporter.options?.auth?.user || process.env.SMTP_FROM || 'noreply@readymedgo.com';

      // Send report to the referral (person who took the test)
      await transporter.sendMail({
        from: fromAddress,
        to: email,
        subject: `Medication Assessment – Report ${reportType}`,
        text: `Hi,\n\nPlease find attached your medication assessment report.\n\nRegards,\n${providerName}`,
        attachments: [{ filename: path.basename(attachmentPath), path: attachmentPath }]
      });

      // Also send a copy to the referrer (person who created the referral)
      if (referralId && referrer && employerEmail) {
        await transporter.sendMail({
          from: fromAddress,
          to: employerEmail,
          subject: `Medication Assessment Report Copy – ${first_name} ${last_name}`,
          text: `Hi,\n\nPlease find attached a copy of ${first_name} ${last_name}'s medication assessment report.\n\nRegards,\n${providerName}`,
          attachments: [{ filename: path.basename(attachmentPath), path: attachmentPath }]
        });
      }

      if (referralId) {
        // Update the referral table
        await client.query(
          `UPDATE referrals SET submission_count = submission_count + 1, can_submit = false, used_at = NOW() WHERE id = $1`,
          [referralId]
        );
        
        // Get company settings for approval requirements
        const companySettingsRes = await client.query(
          `SELECT c.approval_required_for_retest, c.approval_required_for_consult 
           FROM referrals r 
           JOIN users u ON r.employer_id = u.id 
           JOIN clients c ON u.client_id = c.id 
           WHERE r.id = $1`,
          [referralId]
        );
        
        const companySettings = companySettingsRes.rows[0] || {};
        const approvalRequiredForRetest = companySettings.approval_required_for_retest || false;
        const approvalRequiredForConsult = companySettings.approval_required_for_consult || false;
        
        // Determine the appropriate status based on report type
        let newStatus = 'report-sent';
        let isActive = false;
        let shouldCreateRetestRecord = false;
        let shouldCreateConsultRecord = false;
        
        // Green cases (0, 2, 5, 8): straight submissions
        if ([0, 2, 5, 8].includes(reportType)) {
          newStatus = 'report-sent';
          isActive = false;
        }
        // Red cases (1, 4, 7, 10, 13): consult required
        else if ([1, 4, 7, 10, 13].includes(reportType)) {
          if (approvalRequiredForConsult) {
            newStatus = 'awaiting-employer-ok';
            isActive = true;
          } else {
            newStatus = 'consult-approved';
            isActive = false;
            shouldCreateConsultRecord = true;
          }
        }
        // Yellow cases (3, 6, 9, 11, 12): retest required
        else if ([3, 6, 9, 11, 12].includes(reportType)) {
          if (approvalRequiredForRetest) {
            newStatus = 'awaiting-employer-ok';
            isActive = true;
          } else {
            newStatus = 'retest-approved';
            isActive = false;
            shouldCreateRetestRecord = true;
          }
        }
        
        // Update the history record with submitted data and appropriate status
        await client.query(
          `UPDATE history SET 
            selected_drugs = $1, 
            severity = $2, 
            case_status = $3,
            is_active = $4,
            extra_json = $5
           WHERE referral_id = $6 AND case_status = 'awaiting-submission'`,
          [
            JSON.stringify(pickedDrugs || []),
            Math.max(...(levelValues || [0])),
            newStatus,
            isActive,
            JSON.stringify({
              responses,
              reportType,
              drug_test_snippet: hasStandardPanelDrugs 
                ? 'One or more of these medications may be detected on a standard workplace drug test.'
                : 'None of these medications are typically detected on a standard workplace drug test.'
            }),
            referralId
          ]
        );
        
        // If retest is approved (no approval needed or already approved), create new retest record
        if (shouldCreateRetestRecord) {
          const retestDate = new Date();
          retestDate.setDate(retestDate.getDate() + 14); // 14 days from now
          
          await client.query(
            `INSERT INTO history (
              user_id, referral_id, selected_drugs, timestamp, is_active, case_status, case_type, retest_date
            ) VALUES ($1, $2, $3, NOW(), true, 'awaiting-submission', 'retest', $4)`,
            [
              null, // user_id is null for referrals
              referralId,
              '[]', // Empty drug data for new retest
              retestDate
            ]
          );
        }
        
        // If consult is approved (no approval needed), NO new history record created
        // Consult cases just update the existing record status
        
        // Create approval records when approval is required
        if (newStatus === 'awaiting-employer-ok') {
          // Get the history record ID that was just updated
          const historyRes = await client.query(
            `SELECT id FROM history WHERE referral_id = $1 AND case_status = 'awaiting-employer-ok' ORDER BY timestamp DESC LIMIT 1`,
            [referralId]
          );
          
          if (historyRes.rows.length > 0) {
            const historyId = historyRes.rows[0].id;
            const approvalType = CONSULT_REPORTS.includes(reportType) ? 'consult' : 'retest';
            
            await client.query(
              `INSERT INTO approvals (
                referral_id, history_id, approval_type, status, created_date
              ) VALUES ($1, $2, $3, 'open', NOW())`,
              [referralId, historyId, approvalType]
            );
          }
        }
        
        await logAudit(client, {
          userId: userId ?? null,
          action: 'send_report',
          targetTable: 'referrals',
          targetId: referralId,
          metadata: { reportType, filename, providerId }
        });
      }

      res.json({
        message: `Report ${reportType} emailed and saved as ${path.basename(attachmentPath)}`
      });

    } catch (err) {
      console.error('/api/sendReport error:', err);
      res.status(500).json({ error: 'Server error while sending report' });
    }
  });
}


registerSendReportRoute(app);






/**************************************************************************************************************************************************************************
 * /api/generateTestReport
 * Generates a test report using the uploaded logo for branding testing
 **************************************************************************************************************************************************************************/
app.post('/api/generateTestReport', async (req, res) => {
  console.log('✅ /api/generateTestReport route HIT');

  const token = req.cookies.session || req.cookies.token;
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const d = jwt.verify(token, JWT_SECRET);
    const userId = d.userId;
    
    // Get user info
    const userRes = await client.query(
      `SELECT client_id FROM users WHERE id = $1`, [userId]
    );
    if (!userRes.rows.length) {
      return res.status(404).json({ error: 'User not found' });
    }
    
    // Use targetClientId from request body if provided, otherwise use user's client_id
    const targetClientId = req.body.targetClientId ? parseInt(req.body.targetClientId, 10) : null;
    const clientId = targetClientId || userRes.rows[0].client_id;
    
    // Get provider info and determine logo lookup strategy
    console.log('🔍 Looking up provider for clientId:', clientId);
    const providerRes = await client.query(`
      SELECT pc.provider_id, c.company_name AS provider_name
      FROM provider_clients pc
      JOIN clients c ON pc.provider_id = c.id
      WHERE pc.client_id = $1 LIMIT 1
    `, [clientId]);

    console.log('📊 Provider query result:', providerRes.rows);

    let providerId = 1;
    let providerName = 'ReadyMedGo';
    let logoLookupId = clientId; // Default to looking up logo by client ID
    
    if (providerRes.rows.length) {
      // This client is linked to a provider, so look for logo by provider ID
      providerId = providerRes.rows[0].provider_id;
      providerName = providerRes.rows[0].provider_name;
      logoLookupId = providerId;
      console.log('✅ Found provider:', providerName, 'with ID:', providerId, '- will look for logo by provider ID');
    } else {
      // This client has no provider relationship, so it's likely a provider itself
      // Look for logo by the client ID directly
      logoLookupId = clientId;
      console.log('⚠️ No provider found - client ID', clientId, 'is likely a provider, looking for logo by client ID');
    }

    // Get logo for the provider/client
    console.log('🔍 Searching for logo with logoLookupId:', logoLookupId);
    const logoRes = await client.query(
      `SELECT logo_url FROM provider_logos WHERE client_id = $1 LIMIT 1`, [logoLookupId]
    );
    
    console.log('📊 Logo query result:', logoRes.rows);
    
    let logoPath = null;
    if (logoRes.rows[0]?.logo_url) {
      const logoUrl = logoRes.rows[0].logo_url;
      console.log('🎨 Found logo URL:', logoUrl);
      
      // Always treat the logo URL as relative to the project root
      // Remove leading slash if present and join with __dirname
      const cleanUrl = logoUrl.startsWith('/') ? logoUrl.slice(1) : logoUrl;
      logoPath = path.join(__dirname, cleanUrl);
      
      console.log('🛤️ Resolved logo path:', logoPath);
      console.log('📁 Directory exists?', path.dirname(logoPath), fs.existsSync(path.dirname(logoPath)));
      console.log('📄 File exists?', fs.existsSync(logoPath));
    } else {
      console.log('❌ No logo found for logoLookupId:', logoLookupId);
    }

    console.log('🔎 clientId:', clientId, 'providerId:', providerId, 'logoLookupId:', logoLookupId);
    console.log('🔍 Looking for logo at:', logoPath);
    console.log('⛳ Exists on disk?', logoPath ? fs.existsSync(logoPath) : false);
    console.log('📊 Logo query result:', logoRes.rows);
    console.log('🎯 Logo lookup ID being searched:', logoLookupId);

    // If no logo found, continue without logo instead of throwing error
    if (!logoPath || !fs.existsSync(logoPath)) {
      console.log('⚠️ No logo found - continuing without logo');
      logoPath = null;
    }

    // Use test-report.docx template
    const templatePath = path.join(__dirname, 'reports', 'test-report.docx');
    if (!fs.existsSync(templatePath)) {
      return res.status(500).json({ error: 'Test report template missing' });
    }

    const zip = new PizZip(fs.readFileSync(templatePath, 'binary'));

    // Only create image module if we have a valid logo
    let imageModule = null;
    if (logoPath && fs.existsSync(logoPath)) {
      const imageOpts = {
        centered: false,
        getImage: () => fs.readFileSync(logoPath),
        getSize: () => [113, 38],
        fileType: mime.lookup(logoPath) || 'image/png'
      };
      
      const ImageModule = imageModulePkg.default || imageModulePkg;
      imageModule = new ImageModule(imageOpts);
    }

    const doc = new Docxtemplater(zip, {
      paragraphLoop: true,
      linebreaks: true,
      modules: imageModule ? [imageModule] : [],
      xmlParser: DOMParser,
      delimiters: {
        start: '[[',
        end: ']]'
      }
    });

    // Test data for the report
    const testData = {
      first_name: 'Test',
      last_name: 'User',
      date_of_birth: new Date().toLocaleDateString('en-AU'),
      role: 'Test Role',
      site: 'Test Site',
      company: 'Test Company',
      referrer: 'Test Referrer',
      date: new Date().toLocaleDateString('en-AU'),
      provider_name: providerName,
      image: 'ignored'
    };

    doc.render(testData);

    const ts = new Date().toISOString().replace(/[:.]/g, '-');
    const genDir = path.join(__dirname, 'reports', 'generated');
    if (!fs.existsSync(genDir)) fs.mkdirSync(genDir);

    const filename = `test_report_${providerId}_${ts}.docx`;
    const docPath = path.join(genDir, filename);
    const tmpDocx = doc.getZip().generate({ type: 'nodebuffer' });
    const tempPath = path.join(genDir, `temp_${Date.now()}.docx`);
    
    console.log('📄 Test report DOCX buffer size:', tmpDocx.length, 'bytes');
    console.log('📄 Saving test DOCX to:', tempPath);
    fs.writeFileSync(tempPath, tmpDocx);
    
    // Verify the test file was written and has content
    if (fs.existsSync(tempPath)) {
      const stats = fs.statSync(tempPath);
      console.log('📄 Test DOCX file saved successfully, size:', stats.size, 'bytes');
      if (stats.size === 0) {
        console.error('❌ Test DOCX file is empty after rendering!');
      } else {
        console.log('✅ Test DOCX file has content and is ready for delivery');
      }
    }

    // PDF conversion temporarily disabled for speed and merge field testing
    let attachmentPath = tempPath;
    let isPdf = false;
    console.log('📄 Test report PDF conversion disabled - using DOCX output for merge field testing');
    console.log('📄 Test DOCX file saved at:', tempPath);

    // Return the file for download
    res.download(attachmentPath, path.basename(attachmentPath), (err) => {
      if (err) {
        console.error('Error sending file:', err);
        res.status(500).json({ error: 'Error sending file' });
      }
      // Clean up the file after sending with longer delay and better error handling
      setTimeout(() => {
        try {
          if (fs.existsSync(attachmentPath)) {
            fs.unlinkSync(attachmentPath);
            console.log('✅ Cleaned up test report file:', attachmentPath);
          }
        } catch (cleanupErr) {
          console.warn('⚠️ Error cleaning up test report file:', cleanupErr);
          // Try again after a longer delay
          setTimeout(() => {
            try {
              if (fs.existsSync(attachmentPath)) {
                fs.unlinkSync(attachmentPath);
                console.log('✅ Cleaned up test report file on retry:', attachmentPath);
              }
            } catch (retryErr) {
              console.warn('❌ Failed to clean up test report file after retry:', retryErr);
            }
          }, 15000); // 15 more seconds
        }
      }, 15000); // Increased to 15 seconds for better cleanup
    });

  } catch (err) {
    console.error('/api/generateTestReport error:', err);
    res.status(500).json({ error: 'Server error while generating test report' });
  }
});

















/**************************************************************************************************************************************************************************
 * /api/referralReports
 * Returns list of generated report files for a given referral
 **************************************************************************************************************************************************************************/
app.get('/api/referralReports', async (req, res) => {
  const referralId = req.query.referralId;
  if (!referralId) {
    return res.status(400).json({ error: 'Missing referralId parameter' });
  }

  try {
    const reportsDir = path.join(__dirname, 'reports', 'generated');
    const allFiles = await readdir(reportsDir);

    const matchingFiles = allFiles.filter((filename) =>
      filename.startsWith(`report_${referralId}_`)
    );

    // Fetch history record(s) for that referral
    const histResult = await client.query(
      `SELECT timestamp, severity, extra_json
       FROM history
       WHERE referral_id = $1
       ORDER BY timestamp DESC`,
      [referralId]
    );

    const latest = histResult.rows[0]; // most recent submission
    const created_at = latest?.timestamp ?? null;
    const reportType = latest?.extra_json?.reportType;
    let severity = 'Unknown';

    // Map reportType to severity based on fitness for duty outcomes
    if (reportType === 0 || reportType === 2 || reportType === 5 || reportType === 8) {
      severity = 'Minor'; // Fit to work, no retake
    } else if (reportType === 3 || reportType === 6 || reportType === 9 || reportType === 11 || reportType === 12) {
      severity = 'Moderate'; // Fit to work with precaution, retake
    } else if (reportType === 1 || reportType === 4 || reportType === 7 || reportType === 10 || reportType === 13) {
      severity = 'Major'; // Not fit to work, consult
    }

    const output = matchingFiles.map((file) => ({
      file_name: file,
      created_at,
      severity
    }));

    res.json(output);
  } catch (err) {
    console.error('/api/referralReports error:', err);
    res.status(500).json({ error: 'Error listing report files' });
  }
});










/**************************************************************************************************************************************************************************
 * /api/clinicianCases
 **************************************************************************************************************************************************************************/
app.get('/api/clinicianCases', async (req, res) => {
  try {
    const { rows: history } = await client.query(`
      SELECT h.id,
             h.timestamp,
             h.selected_drugs,
             h.severity,
             h.extra_json,
             h.user_id,
             r.first_name,
             r.last_name,
             r.date_of_birth,
             r.role,
             r.email,
             r.status,
             u.company
        FROM history h
        LEFT JOIN referrals r ON r.id = -h.user_id
        LEFT JOIN users u ON r.employer_id = u.id
        ORDER BY h.timestamp DESC
    `);

    const cases = history.map(h => {
      const extra =
        typeof h.extra_json === 'string'
          ? JSON.parse(h.extra_json)
          : (h.extra_json ?? {});

      const picked = extra.pickedDrugs || [];
      const recent = picked.filter(d => d.recentUse).map(d => d.name);
      const interactions = extra.interactions || [];

      // Compute fitness using ±1s matching severity
      let fitness_status = 'Unknown';
      if (Array.isArray(interactions) && h.timestamp) {
        const hTime = new Date(h.timestamp).getTime();
        let maxLevel = 'Minor';
        let maxPriority = 0;

        for (const itx of interactions) {
          if (!itx.timestamp || !itx.level) continue;
          const itxTime = new Date(itx.timestamp).getTime();
          if (Math.abs(itxTime - hTime) <= 1000) {
            const priority = { Minor: 1, Moderate: 2, Major: 3 }[itx.level] || 0;
            if (priority > maxPriority) {
              maxPriority = priority;
              maxLevel = itx.level;
            }
          }
        }

        if (maxLevel === 'Major') {
          fitness_status = 'Unfit for Duty';
        } else if (maxLevel === 'Moderate') {
          fitness_status = 'No Safety Critical';
        } else {
          fitness_status = 'Fit for Duty';
        }
      }

      return {
        id: h.id,
        test_date: h.timestamp,
        drugs_entered: h.selected_drugs ? h.selected_drugs.split(',').map(s => s.trim()) : [],
        recent_drugs: recent,
        fitness_status,
        full_name: `${h.first_name || ''} ${h.last_name || ''}`.trim(),
        date_of_birth: h.date_of_birth,
        role: h.role,
        email: h.email,
        status: h.status,
        company: h.company || ''
      };
    });

    res.json(cases);
  } catch (err) {
    console.error('/api/clinicianCases error:', err);
    res.status(500).json({ error: 'Error loading clinician cases' });
  }
});









/**************************************************************************************************************************************************************************
 * GET /api/employees – list all referrals (employees)
 **************************************************************************************************************************************************************************/
app.get('/api/employees', async (req, res) => {
  const token = req.cookies.session;
  if (!token) {
    return res.status(401).json({ error: 'No token provided' });
  }
  
  const user = verifyToken(req, res);
  if (!user) return;

  console.log('📥 /api/employees was called');
  let filterQuery = 'WHERE r.is_archived = false';
  let filterParams = [];

  if (user.category === 'referrer') {
    filterQuery += ' AND r.employer_id = $1';
    filterParams = [user.userId];
  } else if (user.category === 'provider') {
    // For providers, they should see referrals from:
    // 1. Referrer users in their linked companies
    // 2. Referrals they created themselves (if they're also an employer)
    
    const clientIdsResult = await client.query(
      'SELECT client_id FROM provider_clients WHERE provider_id = $1',
      [user.client_id]
    );
    const clientIds = clientIdsResult.rows.map(r => r.client_id);
    
    if (clientIds.length === 0) return res.json([]);

    // Get referrer users from linked companies
    const referrersResult = await client.query(
      'SELECT id FROM users WHERE client_id = ANY($1) AND category = \'referrer\'',
      [clientIds]
    );
    const referrerIds = referrersResult.rows.map(r => r.id);
    
    // Also include referrals created by the provider user themselves
    const allEmployerIds = [...referrerIds, user.userId];
    
    if (allEmployerIds.length === 0) return res.json([]);

    filterQuery += ' AND r.employer_id = ANY($1)';
    filterParams = [allEmployerIds];
  } else if (!(user.category === 'admin' && user.is_admin)) {
    return res.status(403).json({ error: 'Access Denied' });
  }
  
  // Add user ID for timezone conversion
  filterParams.push(user.userId);

  try {
    const result = await client.query(
      `
      SELECT 
        r.id,
        r.first_name,
        r.last_name,
        r.role,
        r.email,
        r.date_of_birth,
        r.can_submit,
        r.token,
        r.access_code,
        convert_to_user_timezone(r.created_at, get_user_timezone($${filterParams.length})) AS created_at,
        r.status,
        COALESCE(
          (SELECT h.severity 
           FROM history h 
           WHERE h.referral_id = r.id 
           AND h.is_active = true 
           AND h.case_status = 'completed'
           LIMIT 1), 
          r.status
        ) as phase_status,
        convert_to_user_timezone(r.used_at, get_user_timezone($${filterParams.length})) AS last_use_date,
        c.company_name as company,
        s.name as site
      FROM referrals r
      LEFT JOIN users u ON u.id = r.employer_id
      LEFT JOIN clients c ON c.id = r.client_id
      LEFT JOIN sites s ON s.id = r.site_id
      ${filterQuery}
      ORDER BY r.created_at DESC
      `,
      filterParams
    );

    console.log(`📊 /api/employees returned ${result.rows.length} rows`);
    
    // Debug: Log can_submit values for specific referrals
    const testUser = result.rows.find(row => row.id === 37);
    if (testUser) {
      console.log('🔍 Debug: Test User (ID 37) data:', {
        id: testUser.id,
        first_name: testUser.first_name,
        last_name: testUser.last_name,
        can_submit: testUser.can_submit,
        can_submit_type: typeof testUser.can_submit,
        can_submit_boolean: Boolean(testUser.can_submit)
      });
    }

    res.json(result.rows);
  } catch (err) {
    console.error('Error fetching employees:', err);
    res.status(500).json({ error: 'Failed to fetch employees' });
  }
});















/**************************************************************************************************************************************************************************
 * /api/employeeStatus – return the referral's phase status
 **************************************************************************************************************************************************************************/
app.get('/api/employeeStatus', async (req, res) => {
  const { empId } = req.query;
  if (!empId) {
    return res.status(400).json({ error: 'Missing empId query param' });
  }

  try {
    // Get the active completed case's severity as the phase status
    // This represents the current fitness for duty status from the active case
    const { rows } = await client.query(
      `SELECT h.severity 
       FROM history h 
       WHERE h.referral_id = $1 
       AND h.is_active = true 
       AND h.case_status = 'completed'
       LIMIT 1`,
      [empId]
    );
    
    let phaseStatus = null;
    if (rows.length > 0) {
      phaseStatus = rows[0].severity;
    } else {
      // Fallback: if no history records, get the referral's basic status
      const referralRows = await client.query(
      `SELECT status FROM referrals WHERE id = $1 LIMIT 1`,
      [empId]
    );
      phaseStatus = referralRows.rows.length ? referralRows.rows[0].status : null;
    }
    
    res.json({ phase_status: phaseStatus });
  } catch (err) {
    console.error('Error fetching phase status:', err);
    res.status(500).json({ error: 'Server error while fetching phase status' });
  }
});










/**************************************************************************************************************************************************************************
 * /api/reactivateReferral – allow another submission by reactivating the referral
 **************************************************************************************************************************************************************************/
app.post('/api/reactivateReferral', async (req, res) => {
  console.log('Reactivating referral:', req.body.token);

  const { token } = req.body;
  if (!token) return res.status(400).json({ error: 'Missing referral token' });

  console.log(`Reactivating referral: ${token}`);

  try {
    // Get referral details first
    const referralResult = await client.query(
      `SELECT id, can_submit, used_at FROM referrals WHERE token = $1`,
      [token]
    );

    if (!referralResult.rowCount) return res.status(404).json({ error: 'Referral not found' });

    const referral = referralResult.rows[0];
    const referralId = referral.id;

    // Check if user is already available - if so, return early
    if (referral.can_submit && !referral.used_at) {
      return res.status(400).json({ 
        error: 'User is already available for submission. No reset needed.' 
      });
    }

    // Reset button SHOULD create new history records for new cases
    // This only happens when can_submit = false (red button state)
    let newHistoryResult = null;
    if (!referral.can_submit || referral.used_at) {
      console.log('🔄 Creating new history record for reset referral case');
      
      // Create new history record for this new case
      newHistoryResult = await client.query(
        `INSERT INTO history (
          user_id, referral_id, selected_drugs, timestamp, is_active, case_status, case_type
        ) VALUES ($1, $2, $3, NOW(), true, 'awaiting-submission', 'retest')`,
        [
          -referralId, // Negative user_id indicates this is a referral
          referralId,
          '[]' // Empty drug data - will be populated on submission
        ]
      );

      console.log('✅ New history record created for reset case:', newHistoryResult.rows[0]);
    } else {
      console.log('🔄 Referral already active - no new history record needed');
    }

    // Reset the referral to allow new submissions
    await client.query(
      `UPDATE referrals 
       SET can_submit = true, used_at = NULL, submission_count = 0 
       WHERE id = $1`,
      [referralId]
    );

    // ✅ Audit log
    await logAudit(client, {
      userId: null, // unauthenticated action — self-service
      action: 'reactivate_referral',
      targetTable: 'referrals',
      targetId: referralId,
      metadata: { 
        token, 
        createdNewHistory: (!referral.can_submit || referral.used_at),
        historyRecordId: newHistoryResult?.rows?.[0]?.id || null
      }
    });

    const message = (!referral.can_submit || referral.used_at) 
      ? 'Referral reactivated and new case created' 
      : 'Referral status reset successfully';
      
    res.json({ message });
  } catch (err) {
    console.error('/api/reactivateReferral error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});










/**************************************************************************************************************************************************************************
 * /api/referralLoginByCode – login using a referral access code
 **************************************************************************************************************************************************************************/
app.post('/api/referralLoginByCode', async (req, res) => {
  const { code } = req.body;
  if (!code) return res.status(400).json({ error: 'Access code required' });

  try {
    const result = await client.query(
      `SELECT id, token, can_submit, used_at, submission_count FROM referrals WHERE access_code = $1`,
      [code]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Access code not found' });
    }

    const referral = result.rows[0];
    if (!referral.can_submit) {
      return res.status(403).json({ error: 'Access code is not available for submission' });
    }

    // ✅ Audit
    await logAudit(client, {
      userId: null,
      action: 'referral_login_by_code',
      targetTable: 'referrals',
      targetId: referral.id,
      metadata: { accessCode: code }
    });

    // Create history record for this referral case (if it doesn't exist)
    const existingHistoryResult = await client.query(
      `SELECT id FROM history WHERE referral_id = $1 AND is_active = true`,
      [referral.id]
    );

    if (existingHistoryResult.rowCount === 0) {
      // Create new history record with referral data
      // Use ON CONFLICT to prevent duplicates if this referral already has a history record
      await client.query(
        `INSERT INTO history (
          user_id, referral_id, selected_drugs, timestamp, is_active, case_status, case_type
        ) VALUES ($1, $2, $3, NOW(), true, 'awaiting-submission', 'initial')
        ON CONFLICT (referral_id, case_status, case_type) DO NOTHING`,
        [
          -referral.id, // Negative user_id indicates this is a referral
          referral.id,
          '[]' // Empty drug data - will be populated on submission
        ]
      );
    }

    res.json({ token: referral.token });
  } catch (err) {
    console.error('referralLoginByCode error:', err);
    res.status(500).json({ error: 'Server error verifying access code' });
  }
});











/**************************************************************************************************************************************************************************
 * /api/referralAuth
 **************************************************************************************************************************************************************************/
app.get('/api/referralAuth', async (req, res) => {
  const { token } = req.query;
  if (!token) {
    return res.status(400).json({ error: 'Missing referral token' });
  }

  try {
    const refResult = await client.query(
      `SELECT id, employer_id, first_name, last_name, email, role, site_id, date_of_birth, used_at, can_submit, submission_count
       FROM referrals
       WHERE token = $1`,
      [token]
    );
    if (refResult.rows.length === 0) {
      return res.status(404).json({ error: 'Referral not found' });
    }

    const refRow = refResult.rows[0];
    
    // Check if referral is available for submission
    if (!refRow.can_submit) {
      return res.status(403).json({ error: 'This referral link is not available for submission' });
    }
    
    res.json({
      referralId: refRow.id,
      firstName: refRow.first_name,
      lastName: refRow.last_name,
      email: refRow.email,
      role: refRow.role,
      siteId: refRow.site_id,
      dateOfBirth: refRow.date_of_birth,
      canSubmit: refRow.can_submit
    });
  } catch (err) {
    console.error('/api/referralAuth error:', err);
    res.status(500).json({ error: 'Server error validating referral token' });
  }
});

/**************************************************************************************************************************************************************************
 * /api/referralCompany - Get company context for a referral by access code
 **************************************************************************************************************************************************************************/
app.get('/api/referralCompany', async (req, res) => {
  const { accessCode } = req.query;
  if (!accessCode) {
    return res.status(400).json({ error: 'Missing access code' });
  }

  try {
    const result = await client.query(
      `SELECT 
        r.id as referral_id,
        r.employer_id,
        r.client_id,
        c.company_name,
        c.category as company_category
       FROM referrals r
       JOIN clients c ON r.client_id = c.id
       WHERE r.access_code = $1`,
      [accessCode]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Referral company not found' });
    }

    const row = result.rows[0];
    res.json({
      referralId: row.referral_id,
      employerId: row.employer_id,
      clientId: row.client_id,
      companyName: row.company_name,
      companyCategory: row.company_category
    });
  } catch (err) {
    console.error('/api/referralCompany error:', err);
    res.status(500).json({ error: 'Server error fetching referral company' });
  }
});

/**************************************************************************************************************************************************************************
 * /api/referralBranding - Get branding for a referral's company
 **************************************************************************************************************************************************************************/
app.get('/api/referralBranding', async (req, res) => {
  const { clientId } = req.query;
  if (!clientId) {
    return res.status(400).json({ error: 'Missing client ID' });
  }

  try {
    // Get branding settings for the client
    const brandingRes = await client.query(
      'SELECT * FROM branding_settings WHERE client_id = $1 LIMIT 1',
      [clientId]
    );

    // Get provider info to determine logo lookup
    const providerRes = await client.query(
      'SELECT provider_id FROM provider_clients WHERE client_id = $1 LIMIT 1',
      [clientId]
    );

    const providerId = providerRes.rows[0]?.provider_id ?? clientId;

    // Get logo for the provider
    const logoRes = await client.query(
      'SELECT logo_url, updated_at FROM provider_logos WHERE client_id = $1 LIMIT 1',
      [providerId]
    );

    const branding = brandingRes.rows[0];
    const logo = logoRes.rows[0];

    const logoUrl = logo?.logo_url
      ? `${logo.logo_url}?v=${new Date(logo.updated_at).getTime()}`
      : null;

    // If no custom branding found, return default
    if (!branding) {
      const defaultBrandingRes = await client.query(
        'SELECT * FROM branding_settings WHERE client_id = 1 LIMIT 1'
      );
      
      if (defaultBrandingRes.rows.length) {
        const defaultBranding = defaultBrandingRes.rows[0];
        return res.json({
          branding: defaultBranding,
          css: buildBrandingCss(defaultBranding),
          logoUrl: null
        });
      }
      
      return res.json({ branding: null, css: null, logoUrl: null });
    }

    // Build CSS for custom branding
    const css = buildBrandingCss(branding);

    res.json({
      branding,
      css,
      logoUrl
    });
  } catch (err) {
    console.error('/api/referralBranding error:', err);
    res.status(500).json({ error: 'Server error fetching referral branding' });
  }
});










/**************************************************************************************************************************************************************************
 * Xero Integration
 **************************************************************************************************************************************************************************/

// Xero API URL
const XERO_API_URL = 'https://api.xero.com/api.xro/2.0';

// Get Xero config for a specific provider
async function getXeroConfig(clientId) {
  try {
    const result = await client.query(
      'SELECT * FROM xero_config WHERE client_id = $1 AND is_active = true',
      [clientId]
    );
    return result.rows[0] || null;
  } catch (error) {
    console.error('Error getting Xero config:', error);
    return null;
  }
}

// Xero OAuth endpoints
app.get('/api/xero/auth', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;

  // For platform admins, allow connecting other providers
  let targetClientId = decoded.client_id;
  if (decoded.category === 'admin' && decoded.is_admin && req.query.providerId) {
    targetClientId = parseInt(req.query.providerId);
  }

  // Get provider's Xero config
  const config = await getXeroConfig(targetClientId);
  if (!config || !config.xero_client_id || !config.xero_client_secret) {
    return res.status(400).json({ error: 'Xero app not configured. Please configure your Xero app settings first.' });
  }

  const authUrl = `https://login.xero.com/identity/connect/authorize?` +
    `response_type=code&` +
    `client_id=${config.xero_client_id}&` +
    `redirect_uri=${encodeURIComponent(config.xero_redirect_uri)}&` +
    `scope=offline_access accounting.transactions accounting.contacts&` +
    `state=${targetClientId}`;

  res.json({ authUrl });
});

app.get('/api/xero/callback', async (req, res) => {
  const { code, state } = req.query;
  
  if (!code || !state) {
    return res.redirect('/admin/xero-settings?error=missing_params');
  }

  try {
    // Get provider's Xero config
    const config = await getXeroConfig(state);
    if (!config) {
      return res.redirect('/admin/xero-settings?error=config_not_found');
    }

    // Exchange code for tokens
    const tokenResponse = await fetch('https://identity.xero.com/connect/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: config.xero_client_id,
        client_secret: config.xero_client_secret,
        code: code,
        redirect_uri: config.xero_redirect_uri
      })
    });

    const tokenData = await tokenResponse.json();
    
    if (!tokenData.access_token) {
      throw new Error('Failed to get access token');
    }

    // Get tenant ID
    const tenantResponse = await fetch('https://api.xero.com/connections', {
      headers: {
        'Authorization': `Bearer ${tokenData.access_token}`,
        'Content-Type': 'application/json'
      }
    });

    const tenants = await tenantResponse.json();
    const tenantId = tenants[0]?.tenantId;

    if (!tenantId) {
      throw new Error('No Xero tenant found');
    }

    // Update database with tokens
    await client.query(`
      UPDATE xero_config 
      SET xero_tenant_id = $2,
          xero_refresh_token = $3,
          xero_access_token = $4,
          token_expiry = $5,
          is_active = true
      WHERE client_id = $1
    `, [
      state,
      tenantId,
      tokenData.refresh_token,
      tokenData.access_token,
      new Date(Date.now() + tokenData.expires_in * 1000)
    ]);

    res.redirect('/admin/xero-settings?success=connected');
  } catch (error) {
    console.error('Xero callback error:', error);
    res.redirect('/admin/xero-settings?error=auth_failed');
  }
});

// Get Xero config
app.get('/api/xero/config', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;

  // For platform admins, allow viewing other providers' configs
  let targetClientId = decoded.client_id;
  if (decoded.category === 'admin' && decoded.is_admin && req.query.providerId) {
    targetClientId = parseInt(req.query.providerId);
  }

  try {
    const result = await client.query(
      'SELECT * FROM xero_config WHERE client_id = $1 AND is_active = true',
      [targetClientId]
    );

    if (result.rows.length > 0) {
      const config = result.rows[0];
      res.json({
        isConnected: !!config.xero_access_token,
        tenantId: config.xero_tenant_id,
        appName: config.xero_app_name,
        clientId: config.xero_client_id,
        clientSecret: config.xero_client_secret,
        redirectUri: config.xero_redirect_uri,
        created_at: config.created_at
      });
    } else {
      res.json({ isConnected: false });
    }
  } catch (error) {
    console.error('Error getting Xero config:', error);
    res.status(500).json({ error: 'Failed to get Xero config' });
  }
});

// Save Xero config
app.post('/api/xero/config', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;

  const { appName, clientId, clientSecret, redirectUri } = req.body;

  // For platform admins, allow saving configs for other providers
  let targetClientId = decoded.client_id;
  if (decoded.category === 'admin' && decoded.is_admin && req.query.providerId) {
    targetClientId = parseInt(req.query.providerId);
  }

  try {
    await client.query(`
      INSERT INTO xero_config (client_id, xero_app_name, xero_client_id, xero_client_secret, xero_redirect_uri, is_active)
      VALUES ($1, $2, $3, $4, $5, true)
      ON CONFLICT (client_id) 
      DO UPDATE SET 
        xero_app_name = $2,
        xero_client_id = $3,
        xero_client_secret = $4,
        xero_redirect_uri = $5,
        is_active = true
    `, [targetClientId, appName, clientId, clientSecret, redirectUri]);

    res.json({ success: true });
  } catch (error) {
    console.error('Error saving Xero config:', error);
    res.status(500).json({ error: 'Failed to save Xero config' });
  }
});

// Disconnect from Xero
app.post('/api/xero/disconnect', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;

  // For platform admins, allow disconnecting other providers
  let targetClientId = decoded.client_id;
  if (decoded.category === 'admin' && decoded.is_admin && req.query.providerId) {
    targetClientId = parseInt(req.query.providerId);
  }

  try {
    await client.query(
      'UPDATE xero_config SET is_active = false WHERE client_id = $1',
      [targetClientId]
    );
    res.json({ success: true });
  } catch (error) {
    console.error('Error disconnecting from Xero:', error);
    res.status(500).json({ error: 'Failed to disconnect from Xero' });
  }
});

// Get clients for mapping
app.get('/api/xero/clients', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;

  try {
    const result = await client.query(`
      SELECT DISTINCT company_name as company
      FROM clients 
      WHERE is_archived = false
      ORDER BY company_name
    `);
    res.json(result.rows);
  } catch (error) {
    console.error('Error getting clients:', error);
    res.status(500).json({ error: 'Failed to get clients' });
  }
});

// Contact mappings CRUD
app.get('/api/xero/contact-mappings', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;

  // For platform admins, allow viewing other providers' mappings
  let targetClientId = decoded.client_id;
  if (decoded.category === 'admin' && decoded.is_admin && req.query.providerId) {
    targetClientId = parseInt(req.query.providerId);
  }

  try {
    const result = await client.query(
      'SELECT * FROM xero_contact_mapping WHERE client_id = $1 ORDER BY client_company',
      [targetClientId]
    );
    res.json(result.rows);
  } catch (error) {
    console.error('Error getting contact mappings:', error);
    res.status(500).json({ error: 'Failed to get contact mappings' });
  }
});

app.post('/api/xero/contact-mappings', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;

  const { clientCompany, xeroContactName, billingRate } = req.body;

  // For platform admins, allow adding mappings for other providers
  let targetClientId = decoded.client_id;
  if (decoded.category === 'admin' && decoded.is_admin && req.query.providerId) {
    targetClientId = parseInt(req.query.providerId);
  }

  try {
    await client.query(`
      INSERT INTO xero_contact_mapping (client_id, client_company, xero_contact_name, billing_rate)
      VALUES ($1, $2, $3, $4)
    `, [targetClientId, clientCompany, xeroContactName, billingRate]);

    res.json({ success: true });
  } catch (error) {
    console.error('Error adding contact mapping:', error);
    res.status(500).json({ error: 'Failed to add contact mapping' });
  }
});

app.delete('/api/xero/contact-mappings/:id', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;

  const mappingId = parseInt(req.params.id);

  // For platform admins, allow deleting mappings for other providers
  let targetClientId = decoded.client_id;
  if (decoded.category === 'admin' && decoded.is_admin && req.query.providerId) {
    targetClientId = parseInt(req.query.providerId);
  }

  try {
    await client.query(
      'DELETE FROM xero_contact_mapping WHERE id = $1 AND client_id = $2',
      [mappingId, targetClientId]
    );
    res.json({ success: true });
  } catch (error) {
    console.error('Error deleting contact mapping:', error);
    res.status(500).json({ error: 'Failed to delete contact mapping' });
  }
});

// This endpoint is no longer used - providers are now fetched from /api/clients?category=provider

// Invoice history
app.get('/api/xero/invoice-history', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;

  try {
    const result = await client.query(
      'SELECT * FROM invoice_generation_history WHERE provider_id = $1 ORDER BY created_at DESC LIMIT 50',
      [decoded.userId]
    );
    res.json(result.rows);
  } catch (error) {
    console.error('Error getting invoice history:', error);
    res.status(500).json({ error: 'Failed to get invoice history' });
  }
});

// Preview invoice
app.post('/api/xero/preview-invoice', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;

  const { company, startDate, endDate, clients, invoiceType = 'bulk' } = req.body;

  try {
    // Get invoice data
    const result = await client.query(`
      SELECT 
        h.id,
        COALESCE(r.first_name, u.first_name) AS first_name,
        COALESCE(r.last_name, u.last_name) AS last_name,
        h.timestamp,
        COALESCE(u.company, employer.company, c.company_name) as client_company
      FROM history h
      LEFT JOIN users u ON h.user_id = u.id
      LEFT JOIN referrals r ON h.referral_id = r.id
      LEFT JOIN users employer ON r.employer_id = employer.id
      LEFT JOIN clients c ON employer.client_id = c.id
      WHERE COALESCE(u.company, employer.company, c.company_name) = $1
        AND h.timestamp >= $2
        AND h.timestamp <= $3
      ORDER BY h.timestamp DESC
    `, [company, startDate, endDate]);

    // Get billing rates
    const ratesResult = await client.query(
      'SELECT client_company, billing_rate FROM xero_contact_mapping WHERE provider_id = $1',
      [decoded.userId]
    );

    const rates = {};
    ratesResult.rows.forEach(row => {
      rates[row.client_company] = row.billing_rate;
    });

    // Calculate totals
    const totalAssessments = result.rows.length;
    const totalAmount = result.rows.reduce((sum, row) => {
      const rate = rates[row.client_company] || 0;
      return sum + rate;
    }, 0);

    // Group by client
    const clientBreakdown = {};
    result.rows.forEach(row => {
      const clientName = row.client_company || 'Unknown';
      if (!clientBreakdown[clientName]) {
        clientBreakdown[clientName] = {
          name: clientName,
          assessments: 0,
          rate: rates[clientName] || 0,
          amount: 0
        };
      }
      clientBreakdown[clientName].assessments++;
      clientBreakdown[clientName].amount += rates[clientName] || 0;
    });

    res.json({
      company,
      startDate,
      endDate,
      invoiceType,
      totalAssessments,
      totalAmount,
      clients: Object.values(clientBreakdown)
    });
  } catch (error) {
    console.error('Error previewing invoice:', error);
    res.status(500).json({ error: 'Failed to preview invoice' });
  }
});

// Generate Xero invoice
app.post('/api/xero/generate-invoice', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;

  const { company, startDate, endDate, clients, invoiceType = 'bulk' } = req.body;

  try {
    // Get Xero config
    const config = await getXeroConfig(decoded.userId);
    if (!config || !config.xero_access_token) {
      return res.status(400).json({ error: 'Xero not connected' });
    }

    // Get invoice data (same as preview)
    const result = await client.query(`
      SELECT 
        h.id,
        COALESCE(r.first_name, u.first_name) AS first_name,
        COALESCE(r.last_name, u.last_name) AS last_name,
        h.timestamp,
        COALESCE(u.company, employer.company, c.company_name) as client_company
      FROM history h
      LEFT JOIN users u ON h.user_id = u.id
      LEFT JOIN referrals r ON h.referral_id = r.id
      LEFT JOIN users employer ON r.employer_id = employer.id
      LEFT JOIN clients c ON employer.client_id = c.id
      WHERE COALESCE(u.company, employer.company, c.company_name) = $1
        AND h.timestamp >= $2
        AND h.timestamp <= $3
      ORDER BY h.timestamp DESC
    `, [company, startDate, endDate]);

    // Get billing rates
    const ratesResult = await client.query(
      'SELECT client_company, billing_rate FROM xero_contact_mapping WHERE provider_id = $1',
      [decoded.userId]
    );

    const rates = {};
    ratesResult.rows.forEach(row => {
      rates[row.client_company] = row.billing_rate;
    });

    // Calculate total
    const totalAmount = result.rows.reduce((sum, row) => {
      const rate = rates[row.client_company] || 0;
      return sum + rate;
    }, 0);

    // Create Xero invoice based on type
    let lineItems = [];
    
    if (invoiceType === 'bulk') {
      // Single line item for bulk invoice
      lineItems = [{
        Description: `Drug Interaction Assessments (${startDate} to ${endDate})`,
        Quantity: result.rows.length,
        UnitAmount: totalAmount / result.rows.length,
        AccountCode: '200' // Revenue account code
      }];
    } else {
      // Multiple line items for itemised invoice
      const clientBreakdown = {};
      result.rows.forEach(row => {
        const clientName = row.client_company || 'Unknown';
        if (!clientBreakdown[clientName]) {
          clientBreakdown[clientName] = {
            assessments: 0,
            rate: rates[clientName] || 0
          };
        }
        clientBreakdown[clientName].assessments++;
      });

      // Create line items for each client
      Object.entries(clientBreakdown).forEach(([clientName, data]) => {
        if (data.assessments > 0) {
          lineItems.push({
            Description: `Drug Interaction Assessments - ${clientName} (${startDate} to ${endDate})`,
            Quantity: data.assessments,
            UnitAmount: data.rate,
            AccountCode: '200' // Revenue account code
          });
        }
      });
    }

    const invoiceData = {
      Type: 'ACCREC',
      Contact: {
        Name: company
      },
      LineItems: lineItems,
      Date: new Date().toISOString().split('T')[0],
      DueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      Reference: `INV-${company}-${Date.now()}`,
      Status: 'DRAFT'
    };

    // Call Xero API to create invoice
    const xeroResponse = await fetch(`${XERO_API_URL}/Invoices`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${config.xero_access_token}`,
        'Xero-tenant-id': config.xero_tenant_id,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ Invoices: [invoiceData] })
    });

    if (!xeroResponse.ok) {
      throw new Error('Failed to create Xero invoice');
    }

    const xeroResult = await xeroResponse.json();
    const xeroInvoiceId = xeroResult.Invoices[0].InvoiceID;

    // Save to invoice_generation_history first
    const invoiceHistoryResult = await client.query(`
      INSERT INTO invoice_generation_history 
      (provider_id, client_company, start_date, end_date, total_amount, xero_invoice_id, status, invoice_type)
      VALUES ($1, $2, $3, $4, $5, $6, 'sent', $7)
      RETURNING id
    `, [decoded.userId, company, startDate, endDate, totalAmount, xeroInvoiceId, invoiceType]);

    const invoiceGenerationId = invoiceHistoryResult.rows[0].id;

    // Update individual history records
    await client.query(`
      UPDATE history 
      SET invoice_id = $1, 
          invoiced_at = NOW(),
          billing_rate = $2,
          invoice_batch_id = $3
      WHERE id = ANY($4)
    `, [xeroInvoiceId, totalAmount / result.rows.length, invoiceGenerationId, result.rows.map(r => r.id)]);

    // Create invoice details records for granular tracking
    for (const row of result.rows) {
      await client.query(`
        INSERT INTO invoice_details (invoice_generation_id, history_id, billing_rate)
        VALUES ($1, $2, $3)
      `, [invoiceGenerationId, row.id, rates[row.client_company] || 0]);
    }

    res.json({
      success: true,
      xeroInvoiceId,
      totalAmount,
      assessmentsIncluded: result.rows.length
    });
  } catch (error) {
    console.error('Error generating Xero invoice:', error);
    res.status(500).json({ error: 'Failed to generate Xero invoice' });
  }
});

// Get invoice history with detailed breakdown
app.get('/api/xero/invoice-history-detailed', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;

  try {
    const result = await client.query(`
      SELECT 
        igh.id,
        igh.client_company,
        igh.start_date,
        igh.end_date,
        igh.total_amount,
        igh.xero_invoice_id,
        igh.status,
        igh.created_at,
        igh.invoice_type,
        COUNT(id.history_id) as assessments_included,
        STRING_AGG(DISTINCT h.invoice_id, ', ') as invoice_ids
      FROM invoice_generation_history igh
      LEFT JOIN invoice_details id ON igh.id = id.invoice_generation_id
      LEFT JOIN history h ON id.history_id = h.id
      WHERE igh.provider_id = $1
      GROUP BY igh.id, igh.client_company, igh.start_date, igh.end_date, 
               igh.total_amount, igh.xero_invoice_id, igh.status, igh.created_at
      ORDER BY igh.created_at DESC
    `, [decoded.userId]);

    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching detailed invoice history:', error);
    res.status(500).json({ error: 'Failed to fetch invoice history' });
  }
});

// Check for already invoiced assessments
app.post('/api/xero/check-invoiced', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;

  const { company, startDate, endDate } = req.body;

  try {
    // Check for already invoiced assessments in the date range
    const result = await client.query(`
      SELECT 
        COUNT(*) as total_assessments,
        COUNT(CASE WHEN h.invoice_id IS NOT NULL THEN 1 END) as invoiced_count,
        COUNT(CASE WHEN h.invoice_id IS NULL THEN 1 END) as not_invoiced_count
      FROM history h
      LEFT JOIN users u ON h.user_id = u.id
      LEFT JOIN referrals r ON h.referral_id = r.id
      LEFT JOIN users employer ON r.employer_id = employer.id
      LEFT JOIN clients c ON employer.client_id = c.id
      WHERE COALESCE(u.company, employer.company, c.company_name) = $1
        AND h.timestamp >= $2
        AND h.timestamp <= $3
    `, [company, startDate, endDate]);

    const stats = result.rows[0];
    
    res.json({
      totalAssessments: parseInt(stats.total_assessments),
      invoicedCount: parseInt(stats.invoiced_count),
      notInvoicedCount: parseInt(stats.not_invoiced_count),
      alreadyInvoiced: parseInt(stats.invoiced_count) > 0
    });
  } catch (error) {
    console.error('Error checking invoiced status:', error);
    res.status(500).json({ error: 'Failed to check invoiced status' });
  }
});

/**************************************************************************************************************************************************************************
 * /api/GenerateInvoice (Legacy - keep for backward compatibility)
 **************************************************************************************************************************************************************************/
app.post('/api/generateInvoice', async (req, res) => {
  const { company } = req.body;
  if (!company) return res.status(400).json({ error: 'Missing company' });

  try {
const result = await client.query(`
  SELECT 
    h.id, 
    COALESCE(r.first_name, u.first_name) AS first_name,
    COALESCE(r.last_name, u.last_name) AS last_name,
    COALESCE(r.date_of_birth, u.date_of_birth) AS date_of_birth,
    h.timestamp,
    $2::text AS rate
  FROM history h
  LEFT JOIN users u ON h.user_id = u.id
  LEFT JOIN referrals r ON h.referral_id = r.id
  LEFT JOIN users employer ON r.employer_id = employer.id
  WHERE COALESCE(u.company, employer.company) = $1
  ORDER BY h.timestamp DESC
`, [company, process.env.INVOICE_RATE]);


    const parser = new Parser({
      fields: ['id', 'first_name', 'last_name', 'date_of_birth', 'timestamp', 'rate']
    });
    const csv = parser.parse(result.rows);

    const invoicesDir = path.join(__dirname, 'invoices');
    if (!fs.existsSync(invoicesDir)) {
      fs.mkdirSync(invoicesDir, { recursive: true });
    }

    const filename = `invoice_${company.replace(/\s+/g, '_')}_${Date.now()}.csv`;
    const filepath = path.join(invoicesDir, filename);

    fs.writeFileSync(filepath, csv);

    res.download(filepath, filename, () => {
      fs.unlinkSync(filepath);
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error generating invoice' });
  }
});










/**************************************************************************************************************************************************************************
 * /api/tables/:table (GET + PUT for admin tablae editing)
 **************************************************************************************************************************************************************************/
app.get('/api/tables/:table', async (req, res) => {
  const { table } = req.params;
  const SAFE_TABLES = [
    'brands', 'drugs', 'drugs_not_found', 'generics',
    'history', 'interactions', 'referrals', 'users', 'smtp_settings', 'password_resets', 'provider_clients', 'provider_logos', 'branding_settings', 'auth_type'
  ];
  if (!SAFE_TABLES.includes(table)) {
    return res.status(403).json({ error: 'Table access not allowed' });
  }

  try {
    const result = await client.query(`SELECT * FROM ${table} ORDER BY id`);
    res.json(result.rows);
  } catch (err) {
    console.error(`/api/tables/${table} error:`, err);
    res.status(500).json({ error: 'Error retrieving table rows' });
  }
});

app.put('/api/tables/:table', async (req, res) => {
  const { table } = req.params;
  const { id, field, value } = req.body;

  const SAFE_TABLES = [
    'brands', 'drugs', 'drugs_not_found', 'generics',
    'history', 'interactions', 'referrals', 'users'
  ];
  if (!SAFE_TABLES.includes(table)) {
    return res.status(403).json({ error: 'Table access not allowed' });
  }

  if (!id || !field) {
    return res.status(400).json({ error: 'Missing id or field' });
  }

  try {
    const query = `UPDATE ${table} SET ${field} = $1 WHERE id = $2`;
    await client.query(query, [value, id]);
    res.json({ success: true });
  } catch (err) {
    console.error(`/api/tables/${table} update error:`, err);
    res.status(500).json({ error: 'Error updating field' });
  }
});










/**************************************************************************************************************************************************************************
 * /api/accessCodeLogin
 **************************************************************************************************************************************************************************/
app.post('/api/accessCodeLogin', async (req, res) => {
  const {
    accessCode,
    first_name,
    last_name,
    email,
    role,
    site,
    date_of_birth
  } = req.body;

  if (!accessCode || !email || !first_name || !last_name) {
    return res.status(400).json({ error: 'Missing required fields.' });
  }

  try {
    const clientRes = await client.query(
      `SELECT id FROM clients WHERE access_code = $1`,
      [accessCode.trim()]
    );

    if (!clientRes.rows.length) {
      return res.status(401).json({ error: 'Invalid access code.' });
    }

    const client_id = clientRes.rows[0].id;

    const employerRes = await client.query(
      `SELECT id, email FROM users
       WHERE client_id = $1
         AND is_admin = false
         AND (category IS NULL OR category NOT IN ('Clinician'))
       LIMIT 1`,
      [client_id]
    );

    if (!employerRes.rows.length) {
      return res.status(404).json({ error: 'No referrer available for this company.' });
    }

    const employer_id = employerRes.rows[0].id;

    // Look up site_id if site name is provided
    let siteId = null;
    if (site) {
      const siteResult = await client.query(
        'SELECT id FROM sites WHERE name ILIKE $1 AND client_id = $2 LIMIT 1',
        [site, client_id]
      );
      if (siteResult.rows.length > 0) {
        siteId = siteResult.rows[0].id;
      }
    }

    // Generate a unique 6-digit access code for this referral
    let accessCodeGenerated = false;
    let referralAccessCode = '';
    let referralId = null;
    let token = '';

    // Try to generate a unique access code (max 10 attempts to avoid infinite loop)
    for (let attempt = 0; attempt < 10; attempt++) {
      referralAccessCode = Math.floor(100000 + Math.random() * 900000).toString();
      
      // Check if this access code already exists
      const existingCode = await client.query(
        'SELECT id FROM referrals WHERE access_code = $1',
        [referralAccessCode]
      );
      
      if (existingCode.rows.length === 0) {
        // Access code is unique, create the referral
        const { rows: refRows } = await client.query(
          `INSERT INTO referrals (
             employer_id, first_name, last_name, email, role, site_id, date_of_birth, token, can_submit, client_id, access_code
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, gen_random_uuid()::text, true, $8, $9)
           RETURNING id, token`,
          [
            employer_id,
            first_name.trim(),
            last_name.trim(),
            email.trim().toLowerCase(),
            role || null,
            siteId,
            date_of_birth || null,
            client_id,
            referralAccessCode
          ]
        );
        
        referralId = refRows[0].id;
        token = refRows[0].token;
        accessCodeGenerated = true;
        break;
      }
    }

    if (!accessCodeGenerated) {
      throw new Error('Failed to generate unique access code after 10 attempts');
    }

    // ✅ Audit
    await logAudit(client, {
      userId: null,
      action: 'access_code_login',
      targetTable: 'referrals',
      targetId: referralId,
      metadata: {
        accessCode,
        first_name,
        last_name,
        email,
        role,
        site: site || null,
        date_of_birth
      }
    });

    // Create history record for this referral case immediately
    // Use ON CONFLICT to prevent duplicates if this referral already has a history record
    await client.query(
      `INSERT INTO history (
        user_id, referral_id, selected_drugs, timestamp, is_active, case_status, case_type
      ) VALUES ($1, $2, $3, NOW(), true, 'awaiting-submission', 'initial')
      ON CONFLICT (referral_id, case_status, case_type) DO NOTHING`,
      [
        -referralId, // Negative user_id indicates this is a referral
        referralId,
        '[]' // Empty drug data - will be populated on submission
      ]
    );


    // Get company information for the access code
    const companyRes = await client.query(
      `SELECT id, company_name FROM clients WHERE access_code = $1`,
      [accessCode.trim()]
    );
    const companyInfo = companyRes.rows[0];

    res.json({ 
      token, 
      access_code: referralAccessCode,
      company_id: companyInfo.id,
      company_name: companyInfo.company_name 
    });
  } catch (err) {
    console.error('/api/accessCodeLogin error:', err);
    res.status(500).json({ error: 'Server error during access code login.' });
  }
});










/**************************************************************************************************************************************************************************
 * /api/checkClientcode
 **************************************************************************************************************************************************************************/
app.post('/api/checkClientCode', async (req, res) => {
  const { code } = req.body;

  if (!code) {
    return res.status(400).json({ error: 'Missing code.' });
  }

  try {
    const result = await client.query(
      `SELECT id, company_name FROM clients WHERE access_code = $1`,
      [code.trim()]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Access code not found.' });
    }

    const clientData = result.rows[0];
    res.status(200).json({ 
      valid: true, 
      company_id: clientData.id,
      company_name: clientData.company_name
    });
  } catch (err) {
    console.error('/api/checkClientCode error:', err);
    res.status(500).json({ error: 'Server error validating code.' });
  }
});










/**************************************************************************************************************************************************************************
 * /api/me
 **************************************************************************************************************************************************************************/
app.get('/api/me', async (req, res) => {
  const token = req.cookies.session;
  if (!token) {
    return res.status(401).json({ error: 'No token provided' });
  }
  
  const user = verifyToken(req, res);
  if (!user) return;

  try {
    const result = await client.query(
      `SELECT 
        u.id, 
        u.username, 
        u.category, 
        u.client_id, 
        u.company, 
        u.is_admin,
        u.timezone,
        u.is_approver,
        c.access_code AS client_access_code,
        c.timezone AS company_timezone
      FROM users u
      LEFT JOIN clients c ON u.client_id = c.id
      WHERE u.id = $1`,
      [user.userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json(result.rows[0]);
  } catch (err) {
    console.error('/api/me error:', err);
    res.status(500).json({ error: 'Failed to fetch user info' });
  }
});

/**************************************************************************************************************************************************************************
 * /api/timezone - Get available timezones
 **************************************************************************************************************************************************************************/
app.get('/api/timezone', async (req, res) => {
  try {
    // Return a curated list of common timezones
    const timezones = [
      { value: 'America/Los_Angeles', label: 'UTC -8 (Los Angeles)' },
      { value: 'America/Denver', label: 'UTC -7 (Denver)' },
      { value: 'America/Chicago', label: 'UTC -6 (Chicago)' },
      { value: 'America/New_York', label: 'UTC -5 (New York)' },
      { value: 'UTC', label: 'UTC +0 (UTC)' },
      { value: 'Europe/London', label: 'UTC +0 (London)' },
      { value: 'Europe/Paris', label: 'UTC +1 (Paris)' },
      { value: 'Europe/Berlin', label: 'UTC +1 (Berlin)' },
      { value: 'Asia/Shanghai', label: 'UTC +8 (Shanghai)' },
      { value: 'Australia/Perth', label: 'UTC +8 (Perth)' },
      { value: 'Asia/Tokyo', label: 'UTC +9 (Tokyo)' },
      { value: 'Australia/Sydney', label: 'UTC +10 (Sydney)' },
      { value: 'Pacific/Auckland', label: 'UTC +12 (Auckland)' }
    ];
    
    res.json(timezones);
  } catch (err) {
    console.error('/api/timezone error:', err);
    res.status(500).json({ error: 'Failed to fetch timezones' });
  }
});

/**************************************************************************************************************************************************************************
 * /api/timezone/update - Update user timezone
 **************************************************************************************************************************************************************************/
app.post('/api/timezone/update', async (req, res) => {
  const user = verifyToken(req, res);
  if (!user) return;

  const { timezone } = req.body;
  if (!timezone) {
    return res.status(400).json({ error: 'Timezone is required' });
  }

  try {
    // Validate timezone format
    const validTimezones = [
      'UTC', 'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles',
      'Europe/London', 'Europe/Paris', 'Europe/Berlin', 'Asia/Tokyo', 'Asia/Shanghai',
      'Australia/Sydney', 'Australia/Perth', 'Pacific/Auckland'
    ];
    
    if (!validTimezones.includes(timezone)) {
      return res.status(400).json({ error: 'Invalid timezone' });
    }

    const result = await client.query(
      `UPDATE users SET timezone = $1 WHERE id = $2 RETURNING timezone`,
      [timezone, user.userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    // ✅ Audit log
    await logAudit(client, {
      userId: user.userId,
      action: 'update_timezone',
      targetTable: 'users',
      targetId: user.userId,
      metadata: { timezone }
    });

    res.json({ timezone: result.rows[0].timezone });
  } catch (err) {
    console.error('/api/timezone/update error:', err);
    res.status(500).json({ error: 'Failed to update timezone' });
  }
});

/**************************************************************************************************************************************************************************
 * /api/timezone/company - Update company timezone (admin only)
 **************************************************************************************************************************************************************************/
app.post('/api/timezone/company', async (req, res) => {
  const user = verifyToken(req, res);
  if (!user || !user.is_admin) {
    return res.status(403).json({ error: 'Admin access required' });
  }

  const { timezone, client_id } = req.body;
  if (!timezone || !client_id) {
    return res.status(400).json({ error: 'Timezone and client_id are required' });
  }

  try {
    // Validate timezone format
    const validTimezones = [
      'UTC', 'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles',
      'Europe/London', 'Europe/Paris', 'Europe/Berlin', 'Asia/Tokyo', 'Asia/Shanghai',
      'Australia/Sydney', 'Australia/Perth', 'Pacific/Auckland'
    ];
    
    if (!validTimezones.includes(timezone)) {
      return res.status(400).json({ error: 'Invalid timezone' });
    }

    // Check if user has access to this client
    const accessCheck = await client.query(
      `SELECT 1 FROM users WHERE id = $1 AND (client_id = $2 OR is_admin = true)`,
      [user.userId, client_id]
    );

    if (accessCheck.rows.length === 0) {
      return res.status(403).json({ error: 'Access denied to this client' });
    }

    const result = await client.query(
      `UPDATE clients SET timezone = $1 WHERE id = $2 RETURNING timezone`,
      [timezone, client_id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Client not found' });
    }

    // ✅ Audit log
    await logAudit(client, {
      userId: user.userId,
      action: 'update_company_timezone',
      targetTable: 'clients',
      targetId: client_id,
      metadata: { timezone }
    });

    res.json({ timezone: result.rows[0].timezone });
  } catch (err) {
    console.error('/api/timezone/company error:', err);
    res.status(500).json({ error: 'Failed to update company timezone' });
  }
});










/**************************************************************************************************************************************************************************
 * '/api/assignClientToProvider' used on Providers page in under admin dashboard folder
 **************************************************************************************************************************************************************************/
app.post('/api/assignClientToProvider', async (req, res) => {
  const user = verifyToken(req, res);
  if (!user || !user.is_admin) return res.status(403).send('Access Denied');

  const { provider_id, client_id } = req.body;
  if (!provider_id || !client_id) return res.status(400).send('Missing fields');

  try {
    await pool.query(`
      INSERT INTO provider_clients (provider_id, client_id, created_at)
      VALUES ($1, $2, CURRENT_TIMESTAMP)
      ON CONFLICT DO NOTHING
    `, [provider_id, client_id]);

    res.send('Client assigned successfully');
  } catch (err) {
    console.error('Assignment error:', err);
    res.status(500).send('Error assigning client');
  }
});

/**************************************************************************************************************************************************************************
 * '/api/removeClientFromProvider' used on Providers page in under admin dashboard folder
 **************************************************************************************************************************************************************************/
app.delete('/api/removeClientFromProvider', async (req, res) => {
  const user = verifyToken(req, res);
  if (!user || !user.is_admin) return res.status(403).send('Access Denied');

  const { provider_id, client_id } = req.body;
  if (!provider_id || !client_id) return res.status(400).send('Missing fields');

  try {
    const result = await pool.query(`
      DELETE FROM provider_clients 
      WHERE provider_id = $1 AND client_id = $2
    `, [provider_id, client_id]);

    if (result.rowCount === 0) {
      return res.status(404).send('Relationship not found');
    }

    res.send('Client removed from provider successfully');
  } catch (err) {
    console.error('Removal error:', err);
    res.status(500).send('Error removing client from provider');
  }
});

/**************************************************************************************************************************************************************************
 * '/api/updateDrugsNotFoundStatus' used on Drugs Not Found page in under admin dashboard folder
 **************************************************************************************************************************************************************************/
app.post('/api/updateDrugsNotFoundStatus', async (req, res) => {
  const user = verifyToken(req, res);
  if (!user || !user.is_admin) return res.status(403).send('Access Denied');

  const { recordIds, completed } = req.body;
  if (!recordIds || !Array.isArray(recordIds) || typeof completed !== 'boolean') {
    return res.status(400).send('Missing or invalid fields');
  }

  try {
    const result = await pool.query(`
      UPDATE drugs_not_found
      SET completed = $1
      WHERE id = ANY($2)
    `, [completed, recordIds]);

    res.json({
      message: `${result.rowCount} record(s) updated successfully`,
      updatedCount: result.rowCount
    });
  } catch (err) {
    console.error('Update error:', err);
    res.status(500).send('Error updating records');
  }
});

app.post('/api/updateEnquiriesStatus', async (req, res) => {
  const user = verifyToken(req, res);
  if (!user || !user.is_admin) return res.status(403).send('Access Denied');

  const { recordIds, completed } = req.body;
  if (!recordIds || !Array.isArray(recordIds) || typeof completed !== 'boolean') {
    return res.status(400).send('Missing or invalid fields');
  }

  try {
    const result = await pool.query(`
      UPDATE enquiries
      SET completed = $1
      WHERE id = ANY($2)
    `, [completed, recordIds]);

    res.json({
      message: `${result.rowCount} record(s) updated successfully`,
      updatedCount: result.rowCount
    });
  } catch (err) {
    console.error('Update error:', err);
    res.status(500).send('Error updating records');
  }
});








/**************************************************************************************************************************************************************************
 * '/api/providerClients
 **************************************************************************************************************************************************************************/
app.get('/api/providerClients', async (req, res) => {
  const user = verifyToken(req, res);
  if (!user || user.category !== 'provider') {
    return res.status(403).json({ error: 'Access denied' });
  }

  try {
    const userResult = await pool.query(
      'SELECT client_id FROM users WHERE id = $1',
      [user.userId]
    );
    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const providerClientId = userResult.rows[0].client_id;

    const clientIdsResult = await pool.query(
      'SELECT client_id FROM provider_clients WHERE provider_id = $1',
      [providerClientId]
    );

    const clientIds = clientIdsResult.rows.map(r => r.client_id);
    if (clientIds.length === 0) return res.json([]);

    const companyResult = await pool.query(`
      SELECT
        c.id,
        c.company_name AS company,
        c.created_at,
        c.parent_company_id,
        parent.company_name AS parent_company_name,
        COUNT(DISTINCT r.id)::int AS usage,
        COUNT(DISTINCT u.id)::int AS user_count,
        COUNT(DISTINCT ref.id)::int AS referral_count
      FROM clients c
      LEFT JOIN clients parent ON c.parent_company_id = parent.id
      LEFT JOIN users u ON u.client_id = c.id AND u.is_admin = false
      LEFT JOIN referrals ref ON ref.employer_id = u.id
      LEFT JOIN history r ON r.user_id = -ref.id
      WHERE c.id = ANY($1) AND c.is_archived = false
      GROUP BY c.id, c.company_name, c.created_at, c.parent_company_id, parent.company_name
      ORDER BY c.company_name
    `, [clientIds]);

    res.json(companyResult.rows);
  } catch (err) {
    console.error('Error fetching provider clients:', err.stack);
    res.status(500).json({ error: 'Failed to load client companies' });
  }
});









/**************************************************************************************************************************************************************************
 * '/api/audittrail
 **************************************************************************************************************************************************************************/
app.get('/api/auditTrail', async (req, res) => {
  try {
    const token = req.cookies?.session;
    if (!token) {
      return res.status(401).json({ error: 'Unauthenticated' });
    }

    const decoded = jwt.verify(token, JWT_SECRET);
    if (
      !decoded ||
      (decoded.category !== 'admin' && !(decoded.category === 'provider' && decoded.is_admin))
    ) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const result = await client.query(`
      SELECT
        at.*,
        u.username,
        u.category AS user_category,
        c.company_name AS user_company
      FROM audit_trail at
      LEFT JOIN users u ON u.id = at.user_id
      LEFT JOIN clients c ON u.client_id = c.id
      ORDER BY at.timestamp DESC
      LIMIT 200
    `);

    res.json(result.rows);
  } catch (err) {
    console.error('/api/auditTrail error:', err);
    res.status(500).json({ error: 'Server error fetching audit logs' });
  }
});




















/**************************************************************************************************************************************************************************
 * /api/resetPassword
 **************************************************************************************************************************************************************************/

app.post('/api/resetPassword', async (req, res) => {
  console.log('✅ /api/resetPassword called');
  const decoded = verifyToken(req, res);
  if (!decoded || !decoded.is_admin) {
    return res.status(403).json({ error: 'Access denied' });
  }

  const { email } = req.body;
  if (!email) return res.status(400).json({ error: 'Missing email' });

  try {
    // Step 1: Find user by email
    const userRes = await client.query(
      `SELECT id, first_name, client_id FROM users WHERE email ILIKE $1 LIMIT 1`,
      [email]
    );
    if (userRes.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const user = userRes.rows[0];
    const token = crypto.randomUUID();
    const expiresAt = dayjs().add(1, 'hour').toISOString();

    // Step 2: Insert token into password_resets
    await client.query(
      `INSERT INTO password_resets (user_id, token, expires_at)
       VALUES ($1, $2, $3)`,
      [user.id, token, expiresAt]
    );

    // Step 3: Fetch SMTP settings
    let transporter;
    try {
      const smtpResult = await client.query(
        `SELECT smtp_host, smtp_port, smtp_user, smtp_pass, smtp_from
         FROM smtp_settings
         WHERE client_id = $1 LIMIT 1`,
        [user.client_id]
      );

      if (smtpResult.rows.length > 0) {
        const smtp = smtpResult.rows[0];
        transporter = nodemailer.createTransport({
          host: smtp.host,
          port: smtp.port,
          secure: smtp.secure ?? false,
          auth: {
            user: smtp.username,
            pass: smtp.password
          }
        });
      } else {
        // Fallback to default
        transporter = nodemailer.createTransport({
          host: process.env.SMTP_HOST,
          port: parseInt(process.env.SMTP_PORT || '587'),
          secure: process.env.SMTP_SECURE === 'true',
          auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS
          }
        });
      }
    } catch (smtpErr) {
      console.error('SMTP setup error:', smtpErr);
      return res.status(500).json({ error: 'Failed to configure email delivery' });
    }

    // Step 4: Send email
    const FRONTEND = process.env.FRONTEND_URL || 'http://localhost:5173';
    const link = `${FRONTEND}/reset-password?token=${token}`;

    await transporter.sendMail({
      from: process.env.SMTP_FROM || 'noreply@yourapp.com',
      to: email,
      subject: 'Reset Your Password',
      html: `
        <p>Hello ${user.first_name || ''},</p>
        <p>An admin has requested a password reset for your account.</p>
        <p>You can reset your password by clicking the link below:</p>
        <p><a href="${link}">${link}</a></p>
        <p>This link will expire in 1 hour.</p>
        <p>If you did not request this, you can ignore this email.</p>
        <p>— The ReadyMedGo Team</p>
      `
    });

    // Audit log
    await logAudit(client, {
      userId: decoded.userId,
      action: 'trigger_password_reset',
      targetTable: 'users',
      targetId: user.id,
      metadata: { email }
    });

    res.json({ message: 'Password reset email sent' });
  } catch (err) {
    console.error('/api/resetPassword error:', err);
    res.status(500).json({ error: 'Server error triggering password reset' });
  }
});












/**************************************************************************************************************************************************************************
 * /api/allUsers
 **************************************************************************************************************************************************************************/
app.get('/api/allUsers', async (req, res) => {
  const user = verifyToken(req, res);
  if (!user || !user.is_admin) {
    return res.status(403).json({ error: 'Access denied' });
  }

  try {
    let query;
    let params;

    if (user.category === 'admin') {
      // Full admin: return all users
      query = `
        SELECT 
          u.id, u.first_name, u.last_name, u.role, u.category, u.email, u.date_of_birth, u.two_factor_enabled, u.username,
          u.created_at, c.company_name AS company, u.timezone, u.is_approver, u.notify_of_approvals
        FROM users u
        JOIN clients c ON u.client_id = c.id
        ORDER BY c.company_name, u.last_name, u.first_name
      `;
      params = [];
    } else if (user.category === 'provider') {
      // Provider admin: return only users from linked companies
      query = `
        SELECT 
          u.id, u.first_name, u.last_name, u.role, u.category, u.email, u.date_of_birth, u.two_factor_enabled, u.username,
          u.created_at, c.company_name AS company, u.timezone, u.is_approver, u.notify_of_approvals
        FROM users u
        JOIN clients c ON u.client_id = c.id
        JOIN provider_clients pc ON pc.client_id = c.id
        WHERE pc.provider_id = $1
        ORDER BY c.company_name, u.last_name, u.first_name
      `;
      params = [user.client_id];
    } else {
      return res.status(403).json({ error: 'Unauthorized category' });
    }

    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (err) {
    console.error('/api/allUsers error:', err);
    res.status(500).json({ error: 'Failed to fetch users' });
  }
});












/**************************************************************************************************************************************************************************
 * /api/asubmitReset
 **************************************************************************************************************************************************************************/
app.post('/api/submitReset', async (req, res) => {
  const { token, password } = req.body;
  if (!token || !password) {
    return res.status(400).json({ error: 'Missing token or password' });
  }

  try {
    const resetRes = await client.query(
      `SELECT user_id, expires_at FROM password_resets WHERE token = $1 LIMIT 1`,
      [token]
    );

    if (resetRes.rows.length === 0) {
      return res.status(400).json({ error: 'Invalid or expired token' });
    }

    const { user_id, expires_at } = resetRes.rows[0];
    if (new Date(expires_at) < new Date()) {
      return res.status(400).json({ error: 'Token has expired' });
    }

    const hashed = await bcrypt.hash(password, 10);
    await client.query(`UPDATE users SET password = $1 WHERE id = $2`, [hashed, user_id]);
    await client.query(`DELETE FROM password_resets WHERE token = $1`, [token]);

    res.json({ message: 'Password updated' });
  } catch (err) {
    console.error('/api/submitReset error:', err);
    res.status(500).json({ error: 'Server error updating password' });
  }
});










/**************************************************************************************************************************************************************************
 /api/clients for conditional lookup field on referral page
 **************************************************************************************************************************************************************************/
app.get('/api/clients', async (req, res) => {
  const user = verifyToken(req, res);
  if (!user) return;
  
  // Allow non-admin users to query their own company
  if (!user.is_admin) {
    const { query } = req.query;
    if (query) {
      try {
        // Allow non-admin users to look up their own company by name or ID
        const result = await pool.query(
          'SELECT id, company_name FROM clients WHERE id = $1 AND is_archived = false AND (LOWER(company_name) LIKE $2 OR id = $1)',
          [user.client_id, `%${query.toLowerCase()}%`]
        );
        return res.json(result.rows);
      } catch (err) {
        console.error('/api/clients lookup error for non-admin:', err);
        return res.status(500).json({ error: 'Failed to fetch company info' });
      }
    }
    return res.status(403).json({ error: 'Access denied' });
  }

  const q = req.query.query?.toString().toLowerCase() ?? '';
  const category = req.query.category?.toString().toLowerCase();

  const isAdminAdmin = user.category === 'admin';
  const isProviderAdmin = user.category === 'provider';

  try {
    let result;

    if (isAdminAdmin) {
      // unrestricted lookup for platform admins
      const values = [`%${q}%`];
      let sql = `
        SELECT id, company_name FROM clients
        WHERE is_archived = false AND LOWER(company_name) LIKE $1
      `;
      if (category) {
        sql += ` AND category = $2`;
        values.push(category);
      }
      sql += ` ORDER BY company_name LIMIT 10`;
      result = await pool.query(sql, values);

    } else if (isProviderAdmin) {
      // restrict provider admin to non-platform clients either linked or created by their own users
      const values = [user.client_id, `%${q}%`];
      let sql = `
        SELECT DISTINCT c.id, c.company_name
        FROM clients c
        LEFT JOIN provider_clients pc ON pc.client_id = c.id AND pc.provider_id = $1
        LEFT JOIN users u ON u.id = c.created_by
        WHERE c.is_archived = false
          AND c.category <> 'platform'
          AND LOWER(c.company_name) LIKE $2
          AND (
            pc.provider_id IS NOT NULL
            OR u.client_id = $1
          )
      `;
      if (category) {
        sql += ` AND c.category = $3`;
        values.push(category);
      }
      sql += ` ORDER BY c.company_name LIMIT 10`;
      result = await pool.query(sql, values);

    } else {
      return res.status(403).json({ error: 'Invalid admin category' });
    }

    res.json(result.rows);
  } catch (err) {
    console.error('/api/clients lookup error:', err);
    res.status(500).json({ error: 'Failed to search clients' });
  }
});

/**************************************************************************************************************************************************************************
 * /api/sites - Sites management endpoints
 **************************************************************************************************************************************************************************/



// GET /api/sites - Get all sites (optionally filtered by company_id)
app.get('/api/sites', async (req, res) => {
  const { company_id } = req.query;
  
  let user = null;
  
  // Special case: Allow access without authentication when company_id is provided (for access code flow)
  if (!company_id) {
    user = verifyToken(req, res);
    if (!user) return;
  }

  try {
    let query = `
      SELECT s.*, c.company_name as client_name
      FROM sites s
      LEFT JOIN clients c ON s.client_id = c.id
      WHERE s.is_active = true
    `;
    
    const params = [];
    
    if (company_id) {
      query += ` AND s.client_id = $1`;
      params.push(company_id);
      
      // If user is authenticated, apply additional restrictions
      if (user && !user.is_admin) {
        query += ` AND s.client_id = $2`;
        params.push(user.client_id);
      }
    } else if (user && !user.is_admin) {
      // Non-admin users can only see sites for their own company
      query += ` AND s.client_id = $1`;
      params.push(user.client_id);
    } else if (user && user.category === 'provider') {
      // Provider admins can only see sites for companies linked to their provider
      query += ` AND s.client_id IN (
        SELECT client_id FROM provider_clients WHERE provider_id = $1
      )`;
      params.push(user.client_id);
    }
    
    query += ` ORDER BY c.company_name, s.name`;
    
    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (err) {
    console.error('/api/sites GET error:', err);
    res.status(500).json({ error: 'Failed to fetch sites' });
  }
});

// POST /api/sites - Create new site
app.post('/api/sites', async (req, res) => {
  const user = verifyToken(req, res);
  if (!user || !user.is_admin) {
    return res.status(403).json({ error: 'Only admins can create sites' });
  }

  const { name, client_id, address, city, state, postal_code, country } = req.body;
  
  if (!name || !client_id) {
    return res.status(400).json({ error: 'Site name and company are required' });
  }

  try {
    const result = await pool.query(`
      INSERT INTO sites (name, client_id, address, city, state, postal_code, country, created_by)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *
    `, [name, client_id, address || null, city || null, state || null, postal_code || null, country || 'Australia', user.userId]);
    
    res.json(result.rows[0]);
  } catch (err) {
    console.error('/api/sites POST error:', err);
    res.status(500).json({ error: 'Failed to create site' });
  }
});

// PUT /api/sites/:id - Update site
app.put('/api/sites/:id', async (req, res) => {
  const user = verifyToken(req, res);
  if (!user || !user.is_admin) {
    return res.status(403).json({ error: 'Only admins can update sites' });
  }

  const siteId = req.params.id;
  const { name, client_id, address, city, state, postal_code, country } = req.body;
  
  if (!name || !client_id) {
    return res.status(400).json({ error: 'Site name and company are required' });
  }

  try {
    const result = await pool.query(`
      UPDATE sites 
      SET name = $1, client_id = $2, address = $3, city = $4, state = $5, postal_code = $6, country = $7
      WHERE id = $8
      RETURNING *
    `, [name, client_id, address || null, city || null, state || null, postal_code || null, country || 'Australia', siteId]);
    
    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Site not found' });
    }
    
    res.json(result.rows[0]);
  } catch (err) {
    console.error('/api/sites PUT error:', err);
    res.status(500).json({ error: 'Failed to update site' });
  }
});

// DELETE /api/sites/:id - Delete site (soft delete)
app.delete('/api/sites/:id', async (req, res) => {
  const user = verifyToken(req, res);
  if (!user || !user.is_admin) {
    return res.status(403).json({ error: 'Only admins can delete sites' });
  }

  const siteId = req.params.id;

  try {
    const result = await pool.query(`
      UPDATE sites 
      SET is_active = false
      WHERE id = $1
      RETURNING *
    `, [siteId]);
    
    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Site not found' });
    }
    
    res.json({ success: true });
  } catch (err) {
    console.error('/api/sites DELETE error:', err);
    res.status(500).json({ error: 'Failed to delete site' });
  }
});













/**************************************************************************************************************************************************************************
 // /api/archiveReferral.js
 **************************************************************************************************************************************************************************/
app.post('/api/archiveReferral', async (req, res) => {
  const { token } = req.body;
  if (!token) return res.status(400).json({ error: 'Missing token' });

  try {
    const result = await pool.query(
      `UPDATE referrals SET is_archived = TRUE WHERE token = $1`,
      [token]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Referral not found' });
    }

    res.json({ success: true });
  } catch (err) {
    console.error('Error archiving referral:', err);
    res.status(500).json({ error: 'Server error' });
  }
});


/**************************************************************************************************************************************************************************
 // /api/archiveCompany - Archive (soft delete) a company
 **************************************************************************************************************************************************************************/
app.post('/api/archiveCompany', authenticateAdmin, async (req, res) => {
  const { company } = req.body;
  if (!company) return res.status(400).json({ error: 'Missing company name' });

  try {
    // Check if company exists and get its ID
    const companyResult = await client.query(
      `SELECT id, company_name FROM clients WHERE company_name = $1 AND is_archived = false`,
      [company]
    );
    
    if (companyResult.rows.length === 0) {
      return res.status(404).json({ error: 'Company not found' });
    }

    const companyId = companyResult.rows[0].id;

    // Archive the company (soft delete)
    const result = await client.query(
      `UPDATE clients SET is_archived = true WHERE id = $1`,
      [companyId]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Company not found' });
    }

    res.json({ success: true, message: `Company "${company}" archived successfully` });
  } catch (err) {
    console.error('Error archiving company:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

/**************************************************************************************************************************************************************************
 // /api/archiveUser - Archive (soft delete) a user
 **************************************************************************************************************************************************************************/
app.post('/api/archiveUser', authenticateAdmin, async (req, res) => {
  const { userId } = req.body;
  if (!userId) return res.status(400).json({ error: 'Missing user ID' });

  try {
    // Check if user exists and get their details
    const userResult = await client.query(
      `SELECT id, username, first_name, last_name FROM users WHERE id = $1`,
      [userId]
    );
    
    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const user = userResult.rows[0];

    // Archive the user (soft delete)
    const result = await client.query(
      `UPDATE users SET is_archived = true WHERE id = $1`,
      [userId]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({ success: true, message: `User "${user.first_name} ${user.last_name}" archived successfully` });
  } catch (err) {
    console.error('Error archiving user:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

/**************************************************************************************************************************************************************************
 // /api/email setting endpoints
 **************************************************************************************************************************************************************************/
app.get('/api/tables/smtp_settings', authenticateAdmin, async (req, res) => {
  try {
    const userId = req.user.id;
    console.log('Resolved user from token:', req.user);

    const clientResult = await client.query(
      `SELECT c.id, c.category FROM clients c
       JOIN users u ON u.client_id = c.id
       WHERE u.id = $1`,
      [userId]
    );

    if (!clientResult.rows.length) return res.status(403).json({ error: 'Client not found' });

    const { id: clientId, category } = clientResult.rows[0];
    let rows;

    if (category === 'platform') {
      rows = (await client.query(`SELECT * FROM smtp_settings ORDER BY client_id`)).rows;
    } else if (category === 'provider') {
      rows = (await client.query(`SELECT * FROM smtp_settings WHERE client_id = $1`, [clientId])).rows;
    } else {
      console.log('Access blocked for client category:', category);
      return res.status(403).json({ error: 'Forbidden' });
    }

    res.json(rows);
  } catch (err) {
    console.error('/api/tables/smtp_settings GET error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});




app.put('/api/tables/smtp_settings', authenticateAdmin, async (req, res) => {
  try {
    const user = req.user;
    const { id, field, value } = req.body;

    const allowed = ['smtp_host', 'smtp_port', 'smtp_user', 'smtp_pass', 'smtp_from', 'auth_type'];
    if (!allowed.includes(field)) {
      return res.status(400).json({ error: 'Invalid field' });
    }

    const result = await client.query(
      `SELECT category FROM clients WHERE id = $1`,
      [user.client_id]
    );
    const clientCategory = result.rows[0]?.category;

    if (clientCategory !== 'platform' && clientCategory !== 'provider') {
      return res.status(403).json({ error: 'Forbidden' });
    }

    // Provider can only update their own row
    if (clientCategory === 'provider') {
      const check = await client.query(
        `SELECT client_id FROM smtp_settings WHERE id = $1`,
        [id]
      );
      if (!check.rows.length || check.rows[0].client_id !== user.client_id) {
        return res.status(403).json({ error: 'Not allowed to edit this row' });
      }
    }

    await client.query(`UPDATE smtp_settings SET ${field} = $1 WHERE id = $2`, [value, id]);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error' });
  }
});



app.post('/api/tables/smtp_settings', authenticateAdmin, async (req, res) => {
  try {
    const user = req.user;
    console.log('Incoming POST to smtp_settings with body:', req.body);

    const result = await client.query(
      `SELECT category FROM clients WHERE id = $1`,
      [user.client_id]
    );
    const clientCategory = result.rows[0]?.category;

    if (clientCategory !== 'platform' && clientCategory !== 'provider') {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const {
      client_id,
      smtp_host,
      smtp_port,
      smtp_user,
      smtp_pass,
      smtp_from,
      auth_type = 'basic'
    } = req.body;

    if (!client_id || !smtp_host || smtp_port === null || smtp_port === '' || isNaN(parseInt(smtp_port))) {
      return res.status(400).json({ error: 'Missing or invalid host or port' });
    }

    // For basic auth, enforce full credential fields
    if (
      auth_type === 'basic' &&
      (!smtp_user || !smtp_pass || !smtp_from)
    ) {
      return res.status(400).json({ error: 'Missing SMTP credentials for basic auth' });
    }

    const numericClientId = parseInt(client_id);
    const numericPort = parseInt(smtp_port);

    const insert = await client.query(
      `INSERT INTO smtp_settings
       (client_id, smtp_host, smtp_port, smtp_user, smtp_pass, smtp_from, auth_type, company_name)
       VALUES ($1, $2, $3, $4, $5, $6, $7, (SELECT company_name FROM clients WHERE id = $1))
       RETURNING *`,
      [numericClientId, smtp_host, numericPort, smtp_user, smtp_pass, smtp_from, auth_type]
    );

    res.json(insert.rows[0]);

  } catch (err) {
    console.error('/api/tables/smtp_settings POST error:', err);

    if (err.code === '23505') {
      return res.status(400).json({ error: 'This client already has an SMTP configuration.' });
    }

    res.status(500).json({ error: 'Insert failed' });
  }
});






app.delete('/api/tables/smtp_settings/:id', authenticateAdmin, async (req, res) => {
  try {
    const user = req.user;

    const result = await client.query(
      `SELECT category FROM clients WHERE id = $1`,
      [user.client_id]
    );
    const clientCategory = result.rows[0]?.category;

    if (clientCategory !== 'platform' && clientCategory !== 'provider') {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const id = req.params.id;

    // Provider can only delete their own row
    if (clientCategory === 'provider') {
      const check = await client.query(
        `SELECT client_id FROM smtp_settings WHERE id = $1`,
        [id]
      );
      if (!check.rows.length || check.rows[0].client_id !== user.client_id) {
        return res.status(403).json({ error: 'Not allowed to delete this row' });
      }
    }

    await client.query(`DELETE FROM smtp_settings WHERE id = $1`, [id]);
    res.json({ success: true });
  } catch (err) {
    console.error('/api/tables/smtp_settings DELETE error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});


app.post('/api/testEmail', authenticateAdmin, async (req, res) => {
  const {
    to,
    client_id,
    smtp_host,
    smtp_port,
    smtp_user,
    smtp_pass,
    smtp_from,
    auth_type = 'basic'
  } = req.body;

  if (!to) return res.status(400).json({ error: 'No recipient email specified.' });

  try {
    let transporter;

    // If full SMTP config provided, use it directly
    if (smtp_host && smtp_port && smtp_user && smtp_pass && smtp_from) {
      transporter = nodemailer.createTransport({
        host: smtp_host,
        port: smtp_port,
        auth: {
          user: smtp_user,
          pass: smtp_pass
        },
        secure: false,
        tls: { rejectUnauthorized: false }
      });
    } else {
      // Fallback to stored config
      const resolvedClientId = client_id || req.user.client_id;
      transporter = await getSmtpTransporter(resolvedClientId, client)
    }

    await transporter.sendMail({
      from: smtp_from || process.env.SMTP_FROM || 'noreply@readymedgo.com',
      to,
      subject: 'SMTP Test – ReadyMedGo',
      text: 'This is a test email sent using your configured SMTP/OAuth2 settings.'
    });

    res.json({ message: `Test email sent to ${to}` });
  } catch (err) {
    console.error('/api/testEmail error:', err);
    res.status(500).json({ error: 'Failed to send test email' });
  }
});







/**************************************************************************************************************************************************************************
 // /api/branding setting endpoints
 **************************************************************************************************************************************************************************/
app.get('/api/branding-settings', async (req, res) => {
  try {
    const token = req.cookies.session || req.cookies.token;
    if (!token) return res.status(401).json({ error: 'Not authenticated' });

    const { client_id: override } = req.query;
    const { userId } = jwt.verify(token, JWT_SECRET);

    const u = await client.query(
      'SELECT id, is_admin, category, client_id FROM users WHERE id = $1',
      [userId]
    );
    if (!u.rows.length) return res.status(404).json({ error: 'User not found' });

    const me = u.rows[0];
    let target = me.client_id;

    if (override) {
      const overrideStr = String(override);
      
      // Handle default branding case
      if (overrideStr === 'default' || overrideStr === 'null') {
        if (me.category === 'admin' && me.is_admin) {
          target = 1; // Use 1 (ReadyMedGo) for default branding
        } else {
          return res.status(403).json({ error: 'Unauthorised' });
        }
      } else {
        const isSelf = overrideStr === String(me.client_id);

        if (me.category === 'admin' && me.is_admin) {
          // Admin users can access any client's branding settings
          target = overrideStr;
        } else if (me.category === 'provider' && me.is_admin) {
          if (isSelf) {
            target = overrideStr;
          } else {
            const link = await client.query(
              'SELECT 1 FROM provider_clients WHERE provider_id = $1 AND client_id = $2 LIMIT 1',
              [me.client_id, overrideStr]
            );
            if (!link.rows.length) return res.status(403).json({ error: 'Unauthorised client' });
            target = overrideStr;
          }
        } else {
          return res.status(403).json({ error: 'Unauthorised' });
        }
      }
    }

    // Get branding for the selected client (or default if target is null)
    const b = await client.query(
      'SELECT * FROM branding_settings WHERE client_id = $1',
      [target]
    );

    // For default branding, we don't need provider-specific logo
    let logoUrl = '';
    if (target !== 1) {
      // Get the provider_id for the client (or fallback to the client itself)
      const providerRes = await client.query(
        'SELECT provider_id FROM provider_clients WHERE client_id = $1 LIMIT 1',
        [target]
      );
      const providerId = providerRes.rows[0]?.provider_id ?? target;

      // Get logo for the provider
      const l = await client.query(
        'SELECT logo_url, updated_at FROM provider_logos WHERE client_id = $1 LIMIT 1',
        [providerId]
      );

      logoUrl = l.rows[0]?.logo_url || '';
    }

    if (!b.rows.length) {
      return res.json({ logo_url: logoUrl });
    }

    res.json({ ...b.rows[0], logo_url: logoUrl });
  } catch (err) {
    console.error('branding-settings', err);
    res.status(500).json({ error: 'Server error' });
  }
});




app.post('/api/saveBranding', async (req, res) => {
  try {
    const token = req.cookies.session || req.cookies.token;
    if (!token) return res.status(401).json({ error: 'Not authenticated' });

    const { userId } = jwt.verify(token, JWT_SECRET);
    const u = await client.query(
      'SELECT is_admin, category, client_id FROM users WHERE id = $1',
      [userId]
    );
    if (!u.rows.length) return res.status(404).json({ error: 'User not found' });

    const me = u.rows[0];
    const { targetClientId, ...colours } = req.body;

    let target = me.client_id;

    if (targetClientId !== undefined && targetClientId !== null) {
      const targetStr = String(targetClientId);
      
      // Handle default branding case
      if (targetStr === 'default' || targetStr === 'null') {
        if (me.category === 'admin' && me.is_admin) {
          target = 1; // Use 1 (ReadyMedGo) for default branding
        } else {
          return res.status(403).json({ error: 'Unauthorised' });
        }
      } else {
        const isSelf = targetStr === String(me.client_id);

        if (me.category === 'admin' && me.is_admin) {
          // Admin users can save branding for any client
          target = targetStr;
        } else if (me.category === 'provider' && me.is_admin) {
          if (isSelf) {
            target = targetStr;
          } else {
            const ok = await client.query(
              'SELECT 1 FROM provider_clients WHERE provider_id = $1 AND client_id = $2 LIMIT 1',
              [me.client_id, targetStr]
            );
            if (!ok.rows.length) return res.status(403).json({ error: 'Unauthorised client' });
            target = targetStr;
          }
        } else {
          return res.status(403).json({ error: 'Unauthorised' });
        }
      }
    }

    const keys = [
      'primary_colour',
      'primary_colour_hover',
      'primary_colour_dark',
      'primary_colour_light',
      'primary_colour_rgb',
      'brand_bg',
      'secondary_bg',
      'logo_primary_color',
      'logo_secondary_color',
      'logo_shadow_color'
    ];
    const vals = keys.map(k => colours[k] ?? null);

    await client.query(
      `
      INSERT INTO branding_settings (client_id, ${keys.join(',')})
      VALUES ($1, ${keys.map((_, i) => '$' + (i + 2)).join(',')})
      ON CONFLICT (client_id) DO UPDATE SET ${keys.map(k => `${k} = EXCLUDED.${k}`).join(',')}
    `,
      [target, ...vals]
    );

    res.json({ message: 'Branding saved' });
  } catch (err) {
    console.error('saveBranding', err);
    res.status(500).json({ error: 'Server error' });
  }
});



import multer from 'multer';
const upload = multer({ dest: 'uploads/' });

app.post('/api/uploadLogo', upload.single('logo'), async (req, res) => {
  try {
    const token = req.cookies.session || req.cookies.token;
    if (!token) return res.status(401).json({ error: 'Not authenticated' });

    const decoded = jwt.verify(token, JWT_SECRET);
    const userId = decoded.userId;

    const userRes = await client.query(`SELECT client_id, category, is_admin FROM users WHERE id = $1`, [userId]);
    const { category, is_admin } = userRes.rows[0];
    if ((category !== 'provider' && category !== 'admin') || !is_admin) {
      return res.status(403).json({ error: 'Only provider admins or platform admins can upload logos' });
    }

    // Read targetClientId from form
    const targetClientId = parseInt(req.body.targetClientId, 10);
    if (isNaN(targetClientId)) return res.status(400).json({ error: 'Invalid client ID' });

    // Resolve provider_id for this client
    console.log('🔍 Logo upload - targetClientId:', targetClientId);
    const providerRes = await client.query(
      `SELECT provider_id FROM provider_clients WHERE client_id = $1 LIMIT 1`,
      [targetClientId]
    );
    console.log('📊 Provider lookup result:', providerRes.rows);
    
    const providerClientId = providerRes.rows[0]?.provider_id ?? targetClientId;
    console.log('🎯 Logo will be stored with client_id:', providerClientId);

    const filename = `provider-logo-${providerClientId}${path.extname(req.file.originalname)}`;
    const destPath = path.join('uploads', filename);
    fs.renameSync(req.file.path, destPath);

    const logoUrl = `/uploads/${filename}`;
    console.log('💾 Storing logo with URL:', logoUrl, 'for client_id:', providerClientId);

    await client.query(
      `INSERT INTO provider_logos (client_id, logo_url, updated_at)
       VALUES ($1, $2, NOW())
       ON CONFLICT (client_id) DO UPDATE SET logo_url = EXCLUDED.logo_url, updated_at = NOW()`,
      [providerClientId, logoUrl]
    );

    res.json({ message: 'Logo uploaded', logo_url: logoUrl });
  } catch (err) {
    console.error('Error in /api/uploadLogo:', err);
    res.status(500).json({ error: 'Upload failed' });
  }
});



app.get('/api/linked-clients', async (req, res) => {
  try {
    const token = req.cookies.session || req.cookies.token;
    if (!token) return res.status(401).json({ error: 'Not authenticated' });

    const { userId } = jwt.verify(token, JWT_SECRET);
    const result = await client.query('SELECT client_id, category, is_admin FROM users WHERE id = $1', [userId]);
    const { client_id, category, is_admin } = result.rows[0];

    if (category === 'admin' && is_admin) {
      const all = await client.query(`SELECT id, company_name, category FROM clients WHERE is_archived = false`);
      return res.json({ rows: all.rows });
    }

    if (category === 'provider' && is_admin) {
      // Get the provider's own company
      const providerCompany = await client.query(`
        SELECT id, company_name, category
        FROM clients
        WHERE id = $1 AND is_archived = false
      `, [client_id]);
      
      // Get linked clients
      const linked = await client.query(`
        SELECT c.id, c.company_name, c.category
        FROM clients c
        JOIN provider_clients pc ON pc.client_id = c.id
        WHERE pc.provider_id = $1 AND c.is_archived = false AND c.category = 'client'
      `, [client_id]);
      
      // Combine provider company with linked clients
      const allRows = [...providerCompany.rows, ...linked.rows];
      return res.json({ rows: allRows });
    }

    return res.status(403).json({ error: 'Forbidden' });
  } catch (err) {
    console.error('/api/linked-clients error', err);
    res.status(500).json({ error: 'Server error' });
  }
});


app.get('/api/debug-test', (req, res) => {
  res.json({ status: 'ok' });
});

app.get('/api/debug-logos', async (req, res) => {
  try {
    const token = req.cookies.session || req.cookies.token;
    if (!token) return res.status(401).json({ error: 'Not authenticated' });

    const { userId } = jwt.verify(token, JWT_SECRET);
    
    // Get all logos
    const logosRes = await client.query('SELECT * FROM provider_logos ORDER BY client_id');
    
    // Get all clients
    const clientsRes = await client.query('SELECT id, company_name, category FROM clients WHERE is_archived = false ORDER BY id');
    
    // Get provider-client relationships
    const providerClientsRes = await client.query('SELECT * FROM provider_clients ORDER BY client_id');
    
    res.json({
      logos: logosRes.rows,
      clients: clientsRes.rows,
      providerClients: providerClientsRes.rows
    });
  } catch (err) {
    console.error('/api/debug-logos error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/api/loginAs', async (req, res) => {
  try {
    const token = req.cookies.session || req.cookies.token;
    if (!token) return res.status(401).json({ error: 'Not authenticated' });

    const { userId } = jwt.verify(token, JWT_SECRET);
    const { targetUserId } = req.body;

    if (!targetUserId) {
      return res.status(400).json({ error: 'Target user ID required' });
    }

    // Get the admin user's details
    const adminRes = await client.query(
      'SELECT id, is_admin, category, client_id FROM users WHERE id = $1',
      [userId]
    );

    if (!adminRes.rows.length) {
      return res.status(404).json({ error: 'Admin user not found' });
    }

    const admin = adminRes.rows[0];

    // Check if admin has permission to impersonate
    if (!admin.is_admin) {
      return res.status(403).json({ error: 'Only admins can impersonate users' });
    }

    // Get the target user's details
    const targetRes = await client.query(
      'SELECT id, username, first_name, last_name, category, client_id, is_approver FROM users WHERE id = $1',
      [targetUserId]
    );

    if (!targetRes.rows.length) {
      return res.status(404).json({ error: 'Target user not found' });
    }

    const targetUser = targetRes.rows[0];

    // Check permissions based on admin type
    if (admin.category === 'admin') {
      // Platform admin can impersonate anyone
    } else if (admin.category === 'provider') {
      // Provider admin can only impersonate users from their provider or linked clients
      if (targetUser.category === 'admin') {
        return res.status(403).json({ error: 'Provider admins cannot impersonate platform admins' });
      }

      // Check if target user belongs to the provider's company or linked clients
      if (targetUser.category === 'provider' && targetUser.client_id !== admin.client_id) {
        return res.status(403).json({ error: 'Cannot impersonate users from other providers' });
      }

      if (targetUser.category === 'referrer' || targetUser.category === 'clinician') {
        // Check if target user's company is linked to this provider
        const linkRes = await client.query(
          'SELECT 1 FROM provider_clients WHERE provider_id = $1 AND client_id = $2 LIMIT 1',
          [admin.client_id, targetUser.client_id]
        );

        if (!linkRes.rows.length) {
          return res.status(403).json({ error: 'Cannot impersonate users from unlinked companies' });
        }
      }
    } else {
      return res.status(403).json({ error: 'Only admins can impersonate users' });
    }

    // Create impersonation session
    const impersonationToken = jwt.sign(
      {
        userId: targetUser.id,
        username: targetUser.username,
        is_admin: false, // Always false for impersonation
        category: targetUser.category,
        originalAdminId: admin.id,
        isImpersonation: true,
        is_approver: targetUser.is_approver
      },
      JWT_SECRET,
      { expiresIn: '1h' } // Short expiration for security
    );

    // Set the impersonation cookie
    res.cookie('session', impersonationToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 60 * 60 * 1000 // 1 hour
    });

    res.json({ success: true, message: 'Impersonation started' });
  } catch (err) {
    console.error('/api/loginAs error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/api/stopImpersonation', async (req, res) => {
  try {
    const token = req.cookies.session || req.cookies.token;
    if (!token) return res.status(401).json({ error: 'Not authenticated' });

    const decoded = jwt.verify(token, JWT_SECRET);
    
    if (!decoded.isImpersonation || !decoded.originalAdminId) {
      return res.status(400).json({ error: 'Not in impersonation mode' });
    }

    // Get the original admin user
    const adminRes = await client.query(
      'SELECT id, username, is_admin, category FROM users WHERE id = $1',
      [decoded.originalAdminId]
    );

    if (!adminRes.rows.length) {
      return res.status(404).json({ error: 'Original admin not found' });
    }

    const admin = adminRes.rows[0];

    // Create new session for the original admin
    const adminToken = jwt.sign(
      {
        userId: admin.id,
        username: admin.username,
        is_admin: admin.is_admin,
        category: admin.category
      },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    // Set the admin cookie
    res.cookie('session', adminToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 24 * 60 * 60 * 1000 // 24 hours
    });

    res.json({ success: true, message: 'Impersonation stopped' });
  } catch (err) {
    console.error('/api/stopImpersonation error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

app.post('/api/logout', async (req, res) => {
  try {
    // Clear the session cookie
    res.clearCookie('session', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax'
    });
    
    res.clearCookie('token', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax'
    });

    res.json({ success: true, message: 'Logged out successfully' });
  } catch (err) {
    console.error('/api/logout error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});








/**************************************************************************************************************************************************************************
 // oauth setting endpoints
 **************************************************************************************************************************************************************************/
/* GET /api/oauth/app */
app.get('/api/oauth/app', authenticateAdmin, async (req, res) => {
  const { client_id, provider } = req.query;
  const providerKey = provider === 'ms365' ? 'microsoft' : provider;

  const row = (await client.query(
    `SELECT oauth_client_id, oauth_client_secret, redirect_uri
     FROM oauth_app_config
     WHERE client_id = $1 AND provider = $2
     LIMIT 1`,
    [client_id, providerKey]
  )).rows[0];

  if (!row) return res.json({});

  res.json({
    provider: providerKey,
    oauth_client_id: row.oauth_client_id,
    oauth_client_secret: decrypt(row.oauth_client_secret),
    redirect_uri: row.redirect_uri
  });
});





/* upsert the provider‑supplied app credentials */
/* POST /api/oauth/app */
app.post('/api/oauth/app', authenticateAdmin, async (req, res) => {
  let { client_id, provider, oauth_client_id, oauth_client_secret, redirect_uri } = req.body;
  provider = provider === 'ms365' ? 'microsoft' : provider;      // normalise

  if (!client_id || !provider || !oauth_client_id || !redirect_uri)
    return res.status(400).json({ error: 'Missing fields' });

  // If secret omitted, look up existing one
  if (!oauth_client_secret) {
    const prev = await client.query(
      'SELECT oauth_client_secret FROM oauth_app_config WHERE client_id=$1 AND provider=$2 LIMIT 1',
      [client_id, provider]
    );
    oauth_client_secret = prev.rows[0]?.oauth_client_secret || '';  // still NOT NULL
  } else {
    oauth_client_secret = encrypt(oauth_client_secret);
  }

  await client.query(`
    INSERT INTO oauth_app_config (client_id, provider, oauth_client_id, oauth_client_secret, redirect_uri)
    VALUES ($1,$2,$3,$4,$5)
    ON CONFLICT (client_id, provider)
    DO UPDATE SET oauth_client_id     = EXCLUDED.oauth_client_id,
                  oauth_client_secret = EXCLUDED.oauth_client_secret,
                  redirect_uri        = EXCLUDED.redirect_uri,
                  updated_at          = NOW()
  `, [client_id, provider, oauth_client_id, oauth_client_secret, redirect_uri]);

  res.json({ ok: true });
});












/**************************************************************************************************************************************************************************
 * /api/clients (used to retrieve provider clients for email settings admin page)
 **************************************************************************************************************************************************************************/
app.get('/api/clients', async (req, res) => {
  const category = req.query.category;

  try {
    let result;
    if (category) {
      result = await client.query(
        `SELECT id, name FROM clients WHERE category = $1 ORDER BY name ASC`,
        [category]
      );
    } else {
      result = await client.query(`SELECT id, name FROM clients ORDER BY name ASC`);
    }

    res.json(result.rows);
  } catch (err) {
    console.error('/api/clients error:', err);
    res.status(500).json({ error: 'Failed to fetch clients' });
  }
});










/**************************************************************************************************************************************************************************
 * /api/updateUser (used to edit User records on the admin page
 **************************************************************************************************************************************************************************/
app.post('/api/updateUser', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;

  const {
    id,
    first_name,
    last_name,
    username,
    date_of_birth,
    company,
    email,
    two_factor_enabled,
    timezone,
    is_approver,
    notify_of_approvals
  } = req.body;

  console.log('Received updateUser request:', { id, first_name, last_name, username, date_of_birth, company, email, two_factor_enabled, timezone });

  try {
    const { rows } = await client.query(
      'SELECT category, client_id, two_factor_enabled FROM users WHERE id = $1',
      [id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'User not found' });

    const target = rows[0];

    if (decoded.category === 'provider') {
      if (target.category !== 'referrer' && company !== target.company)
        return res.status(403).json({ error: 'Cannot change company for this user' });

      const allowed = await client.query(
        `SELECT 1 FROM provider_clients pc
         JOIN clients c ON c.id = pc.client_id
         WHERE pc.provider_id = $1 AND c.company_name = $2`,
        [decoded.client_id, company]
      );

      if (allowed.rowCount === 0 && company !== target.company)
        return res.status(403).json({ error: 'Invalid company selection' });
    }

    console.log('Executing UPDATE query with params:', [first_name, last_name, username, date_of_birth, company, two_factor_enabled, timezone || 'UTC', is_approver || false, notify_of_approvals || false, id]);

    await client.query(
      `UPDATE users
       SET first_name = $1,
           last_name = $2,
           username = $3,
           date_of_birth = $4,
           company = $5,
           email = $6,
           two_factor_enabled = $7,
           timezone = $8,
           is_approver = $9,
           notify_of_approvals = $10
       WHERE id = $11`,
      [first_name, last_name, username, date_of_birth, company, email, two_factor_enabled, timezone || 'UTC', is_approver || false, notify_of_approvals || false, id]
    );

    if (!target.two_factor_enabled && two_factor_enabled) {
      await send2faCode(client, id, decoded.client_id);
    }

    await logAudit(client, {
      userId: decoded.userId,
      action: 'update_user',
      targetTable: 'users',
      targetId: id
    });

    res.json({ ok: true });
  } catch (err) {
    console.error('❌ /api/updateUser error:', err);
    res.status(500).json({ error: 'Server error updating user' });
  }
});

/**************************************************************************************************************************************************************************
 * /api/updateReferral (used to edit referral records on the dashboard page)
 **************************************************************************************************************************************************************************/
app.post('/api/updateReferral', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;

  const {
    referralId,
    first_name,
    last_name,
    role,
    site,
    email,
    date_of_birth,
    company
  } = req.body;

  try {
    // Check if referral exists and get current data
    const { rows } = await client.query(
      'SELECT * FROM referrals WHERE id = $1',
      [referralId]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Referral not found' });

    const referral = rows[0];

    // Check permissions based on user category
    if (decoded.category === 'provider') {
      // Provider admins can only edit referrals from their company or linked clients
      const allowed = await client.query(
        `SELECT 1 FROM provider_clients pc
         JOIN clients c ON c.id = pc.client_id
         WHERE pc.provider_id = $1 AND c.company_name = $2`,
        [decoded.client_id, company]
      );

      if (allowed.rowCount === 0) {
        return res.status(403).json({ error: 'Cannot edit referral from this company' });
      }
    } else if (decoded.category === 'referrer') {
      // Referrers can only edit their own referrals
      if (referral.created_by !== decoded.userId)
        return res.status(403).json({ error: 'Cannot edit referral created by another user' });
    }
    // Platform admins can edit any referral

    // Look up site_id if site name is provided
    let siteId = null;
    if (site && company) {
      const siteResult = await client.query(
        `SELECT s.id FROM sites s 
         JOIN clients c ON s.client_id = c.id 
         WHERE s.name = $1 AND c.company_name = $2`,
        [site, company]
      );
      if (siteResult.rows.length > 0) {
        siteId = siteResult.rows[0].id;
      }
    }

    // Get the client_id for the new company
    let newClientId = null;
    if (company) {
      const companyResult = await client.query(
        'SELECT id FROM clients WHERE company_name = $1',
        [company]
      );
      if (companyResult.rows.length > 0) {
        newClientId = companyResult.rows[0].id;
      }
    }

    // Update the referral - now including client_id
    await client.query(
      `UPDATE referrals
       SET first_name = $1,
           last_name = $2,
           role = $3,
           site_id = $4,
           email = $5,
           date_of_birth = $6,
           client_id = $7
       WHERE id = $8`,
      [first_name, last_name, role, siteId, email, date_of_birth, newClientId, referralId]
    );

    // Log the audit trail
    await logAudit(client, {
      userId: decoded.userId,
      action: 'update_referral',
      targetTable: 'referrals',
      targetId: referralId
    });

    res.json({ ok: true });
  } catch (err) {
    console.error('❌ /api/updateReferral error:', err);
    res.status(500).json({ error: 'Server error updating referral' });
  }
});

/**************************************************************************************************************************************************************************
 * /api/createCompany
 **************************************************************************************************************************************************************************/
app.post('/api/checkCompanyDuplicates', async (req, res) => {
  const { companyName } = req.body;
  if (!companyName) return res.status(400).json({ error: 'companyName required' });
  const u = req.user;
  if (!(u?.is_admin && (u.category === 'admin' || u.category === 'provider')))
    return res.status(403).json({ error: 'forbidden' });

  try {
    let query;
    let params;

    if (u.category === 'provider') {
      // For provider admins, check companies created by users from their company OR linked via provider_clients
      query = `
        SELECT DISTINCT c.*, 
               creator.company_name as created_by_company
        FROM clients c
        LEFT JOIN users creator ON c.created_by = creator.id
        WHERE c.company_name ILIKE $1 
        AND (
          creator.client_id = $2 
          OR c.id IN (
            SELECT client_id 
            FROM provider_clients 
            WHERE provider_id = $2
          )
        )`;
      params = [companyName.trim(), u.client_id];
    } else {
      // For admin users, check all companies with the same name
      query = `
        SELECT c.*, 
               creator.company_name as created_by_company
        FROM clients c
        LEFT JOIN users creator ON c.created_by = creator.id
        WHERE c.company_name ILIKE $1`;
      params = [companyName.trim()];
    }

    const { rows } = await client.query(query, params);
    
    if (rows.length > 0) {
      res.json({
        hasDuplicates: true,
        duplicates: rows
      });
    } else {
      res.json({
        hasDuplicates: false,
        duplicates: []
      });
    }
  } catch (err) {
    console.error('❌ /api/checkCompanyDuplicates error:', err);
    res.status(500).json({ error: 'Server error checking duplicates' });
  }
});

app.post('/api/createCompany', async (req, res) => {
  const { companyName, parentCompanyId, category = 'client' } = req.body;
  if (!companyName) return res.status(400).json({ error: 'companyName required' });
  const u = req.user;
  if (!(u?.is_admin && (u.category === 'admin' || u.category === 'provider')))
    return res.status(403).json({ error: 'forbidden' });

  // Validate category for provider admins
  if (u.category === 'provider' && category !== 'client') {
    return res.status(403).json({ error: 'Provider admins can only create client companies' });
  }

  // Validate that providers don't have parent companies
  if (category === 'provider' && parentCompanyId) {
    return res.status(400).json({ error: 'Providers should not have parent companies' });
  }

  try {
    const text = `
      INSERT INTO clients (company_name, access_code, category, is_provider, created_by, parent_company_id, approval_required_for_retest)
      VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`;
    const code = `${companyName.toUpperCase().replace(/\s+/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;
    const isProvider = category === 'provider';
    
    const { rows } = await client.query(text, [
      companyName.trim(), 
      code, 
      category, 
      isProvider, 
      u.id, 
      category === 'provider' ? null : parentCompanyId,
      false // Default to no approval required
    ]);

    if (u.category === 'provider') {
      // link new client to provider
      await client.query('INSERT INTO provider_clients (provider_id, client_id) VALUES ($1,$2)',
        [u.client_id, rows[0].id]);
    }

    res.json({ id: rows[0].id });
  } catch (err) {
    console.error('❌ /api/createCompany error:', err);
    res.status(500).json({ error: 'Server error creating company' });
  }
});







/**************************************************************************************************************************************************************************
 * /api/approvals – get all approvals for the user
 **************************************************************************************************************************************************************************/
app.get('/api/approvals', async (req, res) => {
  const user = verifyToken(req, res);
  if (!user) return;

  try {
    let query;
    let params;

    if (user.category === 'admin') {
      // Admin can see all approvals
      query = `
        SELECT 
          a.id,
          a.referral_id,
          r.first_name || ' ' || r.last_name as referral_name,
          a.approval_type,
          a.created_date,
          a.approved,
          a.approval_date,
          u.first_name || ' ' || u.last_name as approver_name,
          a.status,
          c.company_name as company
        FROM approvals a
        JOIN referrals r ON r.id = a.referral_id
        JOIN users r_user ON r_user.id = r.employer_id
        JOIN clients c ON c.id = r_user.client_id
        LEFT JOIN users u ON u.id = a.approver_id
        ORDER BY a.created_date DESC
      `;
      params = [];
    } else if (user.category === 'referrer') {
      // Referrer can see approvals for their referrals
      query = `
        SELECT 
          a.id,
          a.referral_id,
          r.first_name || ' ' || r.last_name as referral_name,
          a.approval_type,
          a.created_date,
          a.approved,
          a.approval_date,
          u.first_name || ' ' || u.last_name as approver_name,
          a.status,
          c.company_name as company
        FROM approvals a
        JOIN referrals r ON r.id = a.referral_id
        JOIN users r_user ON r_user.id = r.employer_id
        JOIN clients c ON c.id = r_user.client_id
        LEFT JOIN users u ON u.id = a.approver_id
        WHERE r.employer_id = $1
        ORDER BY a.created_date DESC
      `;
      params = [user.userId];
    } else if (user.category === 'provider') {
      // Provider can see approvals for their clients' referrals
      query = `
        SELECT 
          a.id,
          a.referral_id,
          r.first_name || ' ' || r.last_name as referral_name,
          a.approval_type,
          a.created_date,
          a.approved,
          a.approval_date,
          u.first_name || ' ' || u.last_name as approver_name,
          a.status,
          c.company_name as company
        FROM approvals a
        JOIN referrals r ON r.id = a.referral_id
        JOIN users r_user ON r_user.id = r.employer_id
        JOIN clients c ON c.id = r_user.client_id
        LEFT JOIN users u ON u.id = a.approver_id
        WHERE r_user.client_id IN (
          SELECT client_id FROM provider_clients WHERE provider_id = $1
        )
        ORDER BY a.created_date DESC
      `;
      params = [user.client_id];
    } else {
      return res.status(403).json({ error: 'Access denied' });
    }

    const result = await client.query(query, params);
    
    // Separate open and past approvals
    const openApprovals = result.rows.filter(a => a.status === 'open');
    const pastApprovals = result.rows.filter(a => a.status === 'closed');

    res.json({
      open: openApprovals,
      past: pastApprovals
    });
  } catch (err) {
    console.error('/api/approvals error:', err);
    res.status(500).json({ error: 'Server error fetching approvals' });
  }
});

/**************************************************************************************************************************************************************************
 * /api/approve – process approval decision
 **************************************************************************************************************************************************************************/
app.post('/api/approve', async (req, res) => {
  const user = verifyToken(req, res);
  if (!user) return;

  const { approvalId, approved, action } = req.body;
  if (!approvalId || approved === undefined) {
    return res.status(400).json({ error: 'Missing approvalId or approved status' });
  }

  try {
    // Check if user is an approver
    if (!user.is_approver) {
      return res.status(403).json({ error: 'User is not designated as an approver' });
    }

    // Get approval details to update history record
    const approvalRes = await client.query(
      `SELECT a.history_id, a.approval_type, a.referral_id, h.extra_json->>'reportType' as report_type
       FROM approvals a
       JOIN history h ON h.id = a.history_id
       WHERE a.id = $1`,
      [approvalId]
    );

    if (approvalRes.rows.length === 0) {
      return res.status(404).json({ error: 'Approval not found' });
    }

    const approval = approvalRes.rows[0];
    const historyId = approval.history_id;
    const referralId = approval.referral_id;
    const approvalType = approval.approval_type;
    const reportType = parseInt(approval.report_type || '0');

    // Process the approval using database function
    await client.query(
      'SELECT process_approval($1, $2, $3)',
      [approvalId, user.userId, approved]
    );

    if (approved) {
      // Update history record based on approval type
      if (approvalType === 'consult') {
        // Consult case approved - mark as consult-approved (NO new history record created)
        await client.query(
          `UPDATE history SET 
            case_status = 'consult-approved',
            is_active = false
           WHERE id = $1`,
          [historyId]
        );
      } else {
        // Retest case approved - mark as retest-approved and create new retest record
        await client.query(
          `UPDATE history SET 
            case_status = 'retest-approved',
            is_active = false
           WHERE id = $1`,
          [historyId]
        );

        // Create new retest record with 14-day retest date
        const retestDate = new Date();
        retestDate.setDate(retestDate.getDate() + 14);
        
        await client.query(
          `INSERT INTO history (
            user_id, referral_id, selected_drugs, timestamp, is_active, case_status, case_type, retest_date
          ) VALUES ($1, $2, $3, NOW(), true, 'awaiting-submission', 'retest', $4)`,
          [
            null, // user_id is null for referrals
            referralId,
            '[]', // Empty drug data for new retest
            retestDate
          ]
        );

        // Update referral to allow new submission
        await client.query(
          `UPDATE referrals SET 
            can_submit = true, 
            used_at = NULL 
           WHERE id = $1`,
          [referralId]
        );
      }
    } else {
      // Request rejected - mark as report-sent and inactive
      await client.query(
        `UPDATE history SET 
          case_status = 'report-sent',
          is_active = false
         WHERE id = $1`,
        [historyId]
      );
    }

    res.json({ 
      message: `Approval ${action} successfully`,
      approved: approved
    });
  } catch (err) {
    console.error('/api/approve error:', err);
    res.status(500).json({ error: 'Server error processing approval' });
  }
});

/**************************************************************************************************************************************************************************
 * SvelteKit Build "handler" (serves your Svelte app)
 **************************************************************************************************************************************************************************/
app.use(handler);

/**************************************************************************************************************************************************************************
 * START SERVER
 **************************************************************************************************************************************************************************/
app.listen(port, () => {
  console.log(`Server is running on port ${port}`);
});

/**************************************************************************************************************************************************************************
 * notify_approval_users - Send email notifications to users with notify_of_approvals = true
 **************************************************************************************************************************************************************************/
async function notify_approval_users(referral_id, approval_id) {
  try {
    // Get approval details
    const approvalResult = await client.query(
      `SELECT a.approval_type, a.created_date, r.first_name, r.last_name, r.role, r.email,
              u.company, c.company_name
       FROM approvals a
       JOIN referrals r ON r.id = a.referral_id
       JOIN users u ON u.id = r.employer_id
       JOIN clients c ON c.id = u.client_id
       WHERE a.id = $1`,
      [approval_id]
    );

    if (approvalResult.rows.length === 0) {
      console.log('Approval not found for notification:', approval_id);
      return;
    }

    const approval = approvalResult.rows[0];
    const companyId = approval.company;

    // Get all users in the company with notify_of_approvals = true
    const usersResult = await client.query(
      `SELECT id, email, first_name, last_name, username
       FROM users
       WHERE client_id = $1 AND notify_of_approvals = true AND email IS NOT NULL`,
      [companyId]
    );

    if (usersResult.rows.length === 0) {
      console.log('No users to notify for company:', companyId);
      return;
    }

    // Get provider info for SMTP configuration
    let providerId = 1;
    let providerName = 'ReadyMedGo';

    const providerRes = await client.query(
      `SELECT pc.provider_id, c.company_name AS provider_name
       FROM provider_clients pc
       JOIN clients c ON pc.provider_id = c.id
       WHERE pc.client_id = $1 LIMIT 1`,
      [companyId]
    );

    if (providerRes.rows.length) {
      providerId = providerRes.rows[0].provider_id;
      providerName = providerRes.rows[0].provider_name;
    }

    // Get SMTP transporter
    const transporter = await getSmtpTransporter(providerId);
    if (!transporter) {
      console.error('Failed to get SMTP transporter for provider:', providerId);
      return;
    }

    const fromAddress = transporter.options?.auth?.user || process.env.SMTP_FROM || 'noreply@readymedgo.com';

    // Send notifications to each user
    for (const user of usersResult.rows) {
      try {
        const approvalTypeText = approval.approval_type === 'retest' ? 'Retest Approval' : 'Clinical Case Approval';
        const subject = `New ${approvalTypeText} Required - ${approval.company_name}`;
        
        const emailContent = `
          <p>Hello ${user.first_name || user.username},</p>
          
          <p>A new approval request has been created for your company:</p>
          
          <div style="background: #f8f9fa; padding: 15px; border-radius: 5px; margin: 15px 0;">
            <strong>Employee:</strong> ${approval.first_name} ${approval.last_name}<br>
            <strong>Role:</strong> ${approval.role || 'N/A'}<br>
            <strong>Approval Type:</strong> ${approvalTypeText}<br>
            <strong>Date:</strong> ${new Date(approval.created_date).toLocaleDateString()}
          </div>
          
          <p>Please log into your ReadyMedGo dashboard to review and process this approval request.</p>
          
          <p>Best regards,<br>The ${providerName} Team</p>
        `;

        await transporter.sendMail({
          from: fromAddress,
          to: user.email,
          subject: subject,
          html: emailContent
        });

        console.log(`Approval notification sent to ${user.email} for approval ${approval_id}`);
      } catch (emailErr) {
        console.error(`Failed to send approval notification to ${user.email}:`, emailErr);
      }
    }
  } catch (err) {
    console.error('Error in notify_approval_users:', err);
  }
}

/**************************************************************************************************************************************************************************
 * /api/testReferralValidation - Test endpoint to verify referral validation logic
 **************************************************************************************************************************************************************************/
app.get('/api/testReferralValidation', async (req, res) => {
  try {
    const result = await client.query(
      `SELECT id, token, access_code, first_name, last_name, can_submit, used_at, submission_count FROM referrals WHERE access_code = '843837'`
    );
    
    if (result.rows.length === 0) {
      return res.json({ error: 'Referral not found' });
    }
    
    const referral = result.rows[0];
    const validationResult = {
      referral: referral,
      canSubmit: referral.can_submit,
      usedAt: referral.used_at,
      submissionCount: referral.submission_count,
      wouldPassValidation: referral.can_submit === true
    };
    
    res.json(validationResult);
  } catch (err) {
    console.error('testReferralValidation error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

