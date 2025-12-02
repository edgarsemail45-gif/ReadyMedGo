/**************************************************************************************************************************************************************************
 * server.js – Express + SvelteKit + PostgreSQL + Sessions
 **************************************************************************************************************************************************************************/

// ─── Imports ─────────────────────────────────────────────────────────────────
import 'dotenv/config';                  // Load environment variables
process.env.TZ = 'UTC';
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
import XLSX from 'xlsx';

import { handler } from './build/handler.js';
import { pickReportTemplate } from './src/lib/severityLogic.js';
import PizZip from 'pizzip';
import Docxtemplater from 'docxtemplater';
import { DOMParser } from '@xmldom/xmldom';
import { Parser } from 'json2csv';
import dayjs from 'dayjs';
import { getSmtpTransporter } from './utils/email.js';
import { getSmsConfig, sendSms, validatePhoneNumber, formatPhoneNumber, createWorkerSmsMessage } from './utils/sms.js';
import pkg from 'pg';
import mime from 'mime-types';
import { logAudit } from './utils/auditLogger.js';
import ImageModule from 'docxtemplater-image-module';
import { ConfidentialClientApplication } from '@azure/msal-node';
import { OAuth2Client as GoogleClient } from 'google-auth-library';
import { encrypt, decrypt } from './utils/crypto.js';
import crypto from 'crypto';
import libre from 'libreoffice-convert';
import { promisify } from 'util';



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
    'approvals', 'assessments', 'audit_trail', 'branding_settings', 'brands',
    'companies', 'company_hierarchy', 'drugs', 'drugs_not_found', 'enquiries',
    'generics', 'interactions', 'invoice_details', 'invoice_generation_history',
    'oauth_app_config', 'oauth_credentials', 'password_resets', 'provider_clients',
    'provider_logos', 'referrals', 'sites', 'sms_settings', 'smtp_settings',
    'users', 'xero_config', 'xero_contact_mapping'
]);

// ─── Path Helpers ────────────────────────────────────────────────────────────


// ─── Database Setup ──────────────────────────────────────────────────────────
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL?.includes('.postgres.database.azure.com')
    ? { rejectUnauthorized: false }
    : false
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
    secure: process.env.NODE_ENV === 'production', // true in production (Azure)
    httpOnly: true,        // Prevent XSS attacks
    sameSite: 'lax',       // More permissive for OAuth flows
    maxAge: 1000 * 60 * 60 // 1 hour
  }
}));

app.use(cors({
  origin: ['http://localhost:5173', /^https:\/\/.*\.ngrok-free\.app$/],
  credentials: true
}));

app.use(express.json());  // Body parser
app.use('/uploads', express.static('uploads'));



async function resolveAppConfig(company_id, provider) {
  const row = (await client.query(
    'SELECT oauth_client_id, oauth_client_secret, redirect_uri FROM oauth_app_config WHERE company_id=$1 AND provider=$2 LIMIT 1',
    [company_id, provider]
  )).rows[0];
  if (row) return { id: row.oauth_client_id, secret: (row.oauth_client_secret && row.oauth_client_secret !== '' && row.oauth_client_secret !== null) ? decrypt(row.oauth_client_secret) : '', redirect: row.redirect_uri };
  return provider === 'google'
    ? { id: process.env.GOOGLE_CLIENT_ID, secret: process.env.GOOGLE_CLIENT_SECRET, redirect: process.env.GOOGLE_REDIRECT }
    : { id: process.env.MS365_CLIENT_ID, secret: process.env.MS365_CLIENT_SECRET, redirect: process.env.MS365_REDIRECT };
}

// ─── Helper function to get from email address ──────────────────────────────
async function getFromEmailAddress(company_id, pg) {
  try {
    // Get the active email configuration
    const smtpResult = await pg.query(
      'SELECT smtp_from, auth_type FROM smtp_settings WHERE company_id = $1 AND is_active = true',
      [company_id]
    );
    
    if (!smtpResult.rows.length) {
      // No company configuration - fallback to system SMTP
      console.log(`📧 [getFromEmailAddress] No company config for ${company_id}, using system SMTP fallback`);
      return process.env.SMTP_FROM || 'noreply@readymedgo.com';
    }
    
    const config = smtpResult.rows[0];
    
    // For OAuth configurations, prefer smtp_from (for shared mailboxes), fallback to OAuth user email
    if (config.auth_type === 'gmail' || config.auth_type === 'ms365') {
      // If smtp_from is set, use it (allows sending from shared mailbox)
      if (config.smtp_from) {
        console.log(`📧 [getFromEmailAddress] Using SMTP from (shared mailbox): ${config.smtp_from}`);
        return config.smtp_from;
      }
      
      // Otherwise, fallback to the OAuth user's email
      const oauthResult = await pg.query(
        'SELECT user_email FROM oauth_credentials WHERE company_id = $1 LIMIT 1',
        [company_id]
      );
      
      if (oauthResult.rows.length) {
        console.log(`📧 [getFromEmailAddress] Using OAuth user email: ${oauthResult.rows[0].user_email}`);
        return oauthResult.rows[0].user_email;
      }
    }
    
    // For basic SMTP, use smtp_from
    if (config.smtp_from) {
      console.log(`📧 [getFromEmailAddress] Using SMTP from: ${config.smtp_from}`);
      return config.smtp_from;
    }
    
    // Fallback to environment variable
    console.log(`📧 [getFromEmailAddress] Using system SMTP fallback: ${process.env.SMTP_FROM || 'noreply@readymedgo.com'}`);
    return process.env.SMTP_FROM || 'noreply@readymedgo.com';
  } catch (err) {
    console.error('Error getting from email address:', err);
    return process.env.SMTP_FROM || 'noreply@readymedgo.com';
  }
}

// ─── Token for OAuth2 ────────────────────────────────────────────────────────
export async function getOrRefreshToken(company_id, provider, pg) {
  console.log(`🔍 [getOrRefreshToken] Getting OAuth tokens for company_id: ${company_id}, provider: ${provider}`);
  
  // Step 1: Get OAuth credentials
  const credsRow = (await pg.query(
    'SELECT * FROM oauth_credentials WHERE company_id=$1 AND provider=$2 LIMIT 1',
    [company_id, provider]
  )).rows[0];
  
  if (!credsRow) {
    throw new Error(`No OAuth credentials found for company_id: ${company_id}, provider: ${provider}`);
  }

  // Step 2: Check if token is still valid (5 minute buffer)
  const now = Date.now();
  const expiresAt = credsRow.expires_at ? new Date(credsRow.expires_at).getTime() : 0;
  const isValid = expiresAt && now < expiresAt - 300000;
  
  // If token is valid and we have no refresh token, use the existing access token
  if (isValid && (!credsRow.refresh_token || credsRow.refresh_token === '' || credsRow.refresh_token === null)) {
    console.log(`✅ [getOrRefreshToken] Token is valid and no refresh token available - using existing access token`);
    return credsRow;
  }
  
  if (isValid) {
    console.log(`✅ [getOrRefreshToken] Token appears valid for ${provider}, but will refresh to ensure it works`);
  }

  console.log(`🔄 [getOrRefreshToken] Refreshing token for ${provider} to ensure validity`);

  // Step 3: Get company-specific OAuth app config
  const appConfig = (await pg.query(
    'SELECT * FROM oauth_app_config WHERE company_id=$1 AND provider=$2 LIMIT 1',
    [company_id, provider]
  )).rows[0];

  if (!appConfig) {
    throw new Error(`No OAuth app config found for company_id: ${company_id}, provider: ${provider}`);
  }

  // Step 4: Refresh token based on provider
  if (provider === 'microsoft') {
    console.log(`🔄 [getOrRefreshToken] Refreshing Microsoft 365 token`);
    const cca = new ConfidentialClientApplication({
      auth: { 
        clientId: appConfig.oauth_client_id, 
        clientSecret: (appConfig.oauth_client_secret && appConfig.oauth_client_secret !== '' && appConfig.oauth_client_secret !== null) ? decrypt(appConfig.oauth_client_secret) : null, 
        authority: 'https://login.microsoftonline.com/common' 
      }
    });
    
    // Decrypt refresh token
    const decryptedRefreshToken = (credsRow.refresh_token && credsRow.refresh_token !== '' && credsRow.refresh_token !== null) ? decrypt(credsRow.refresh_token) : null;
    
    if (!decryptedRefreshToken) {
      throw new Error('No refresh token available. Please reconnect OAuth.');
    }
    
    console.log(`🔍 [getOrRefreshToken] Attempting to refresh token with scopes: https://outlook.office.com/SMTP.Send, offline_access, https://graph.microsoft.com/User.Read`);
    console.log(`🔍 [getOrRefreshToken] Refresh token length: ${decryptedRefreshToken?.length || 0}`);
    
    try {
      const result = await cca.acquireTokenByRefreshToken({
        refreshToken: decryptedRefreshToken,
        scopes: ['https://outlook.office.com/SMTP.Send', 'offline_access', 'https://graph.microsoft.com/User.Read'] // Use same scopes as initial request
      });
      
      if (!result || !result.accessToken) {
        throw new Error('Token refresh returned no access token');
      }
      
      // Update credentials in database
      await pg.query(
        'UPDATE oauth_credentials SET access_token=$1, refresh_token=$2, expires_at=$3, updated_at=NOW() AT TIME ZONE \'UTC\' WHERE id=$4',
        [encrypt(result.accessToken), encrypt(result.refreshToken || decryptedRefreshToken), new Date(result.expiresOn), credsRow.id]
      );
      
      // Update local row for return
      credsRow.access_token = encrypt(result.accessToken);
      credsRow.refresh_token = encrypt(result.refreshToken || decryptedRefreshToken);
      credsRow.expires_at = result.expiresOn;
      
      console.log(`✅ [getOrRefreshToken] Microsoft 365 token refreshed successfully`);
    } catch (refreshError) {
      console.error('❌ [getOrRefreshToken] Token refresh failed:', {
        error: refreshError.message,
        errorCode: refreshError.errorCode,
        errorStack: refreshError.stack,
        hasRefreshToken: !!decryptedRefreshToken,
        refreshTokenLength: decryptedRefreshToken?.length || 0,
        clientId: appConfig.oauth_client_id
      });
      
      // If refresh token is invalid, the user needs to reconnect OAuth
      if (refreshError.errorCode === 'invalid_grant' || refreshError.message?.includes('AADSTS9002313')) {
        throw new Error('Refresh token is invalid or expired. Please reconnect OAuth by clicking "Connect OAuth" again.');
      }
      
      throw refreshError;
    }
    
  } else if (provider === 'google') {
    console.log(`🔄 [getOrRefreshToken] Refreshing Google token`);
    const g = new GoogleClient(appConfig.oauth_client_id, (appConfig.oauth_client_secret && appConfig.oauth_client_secret !== '' && appConfig.oauth_client_secret !== null) ? decrypt(appConfig.oauth_client_secret) : null, appConfig.redirect_uri);
    g.setCredentials({ refresh_token: (credsRow.refresh_token && credsRow.refresh_token !== '' && credsRow.refresh_token !== null) ? decrypt(credsRow.refresh_token) : null });
    
    const { credentials } = await g.refreshAccessToken();
    
    // Update credentials in database
    await pg.query(
      'UPDATE oauth_credentials SET access_token=$1, refresh_token=$2, expires_at=$3, updated_at=NOW() AT TIME ZONE \'UTC\' WHERE id=$4',
      [encrypt(credentials.access_token), encrypt(credentials.refresh_token ?? ((credsRow.refresh_token && credsRow.refresh_token !== '' && credsRow.refresh_token !== null) ? decrypt(credsRow.refresh_token) : null)), new Date(credentials.expiry_date), credsRow.id]
    );
    
    // Update local row for return
    credsRow.access_token = encrypt(credentials.access_token);
    credsRow.refresh_token = encrypt(credentials.refresh_token ?? ((credsRow.refresh_token && credsRow.refresh_token !== '' && credsRow.refresh_token !== null) ? decrypt(credsRow.refresh_token) : null));
    credsRow.expires_at = credentials.expiry_date;
    
    console.log(`✅ [getOrRefreshToken] Google token refreshed successfully`);
  }

  return credsRow;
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
      `SELECT id, username, is_admin, category, company_id FROM users WHERE id = $1`,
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
  const { company_id } = req.body;
  try {
    const row = await getOrRefreshToken(company_id, 'microsoft', client).catch(() => getOrRefreshToken(company_id, 'google', client));
    res.json({ ok: true, expires_at: row.expires_at });
  } catch (err) {
    console.error('/api/oauth/refresh', err);
    res.status(400).json({ error: err.message });
  }
});

// Track last log time per company to reduce verbosity
const oauthStatusLogTimes = new Map();

app.get('/api/oauth/status', authenticateAdmin, async (req, res) => {
  try {
    const { company_id } = req.query;
    const now = Date.now();
    const lastLogTime = oauthStatusLogTimes.get(company_id) || 0;
    // Only log every 20 seconds per company to reduce verbosity during polling
    const shouldLog = (now - lastLogTime) > 20000;
    
    if (shouldLog) {
      console.log('🔵 [OAuth Status] Checking OAuth status for company_id:', company_id);
      oauthStatusLogTimes.set(company_id, now);
    }
    
    const row = (await client.query(
      'SELECT provider, user_email, expires_at, refresh_token FROM oauth_credentials WHERE company_id=$1 LIMIT 1',
      [company_id]
    )).rows[0];
    
    if (shouldLog) {
      console.log('🔵 [OAuth Status] Query result:', {
        hasRow: !!row,
        provider: row?.provider,
        userEmail: row?.user_email,
        expiresAt: row?.expires_at,
        hasRefreshToken: !!(row?.refresh_token && row.refresh_token !== '')
      });
    }
    
    if (!row) {
      if (shouldLog) {
        console.log('🔵 [OAuth Status] No OAuth credentials found');
      }
      return res.json({ connected: false });
    }
    
    // Check if refresh token exists - OAuth is only "connected" if refresh token is available
    const hasRefreshToken = row.refresh_token && row.refresh_token !== '';
    const connected = hasRefreshToken;
    
    if (shouldLog) {
      if (connected) {
        console.log('✅ [OAuth Status] OAuth credentials found with refresh token, returning connected: true');
      } else {
        console.log('⚠️ [OAuth Status] OAuth credentials found but no refresh token - returning connected: false');
      }
    }
    res.json({ 
      connected, 
      provider: row.provider, 
      user_email: row.user_email, 
      expires_at: row.expires_at,
      hasRefreshToken 
    });
  } catch (err) {
    console.error('❌ [OAuth Status] Error:', err);
    console.error('❌ [OAuth Status] Error stack:', err.stack);
    res.status(500).json({ error: 'server' });
  }
});

app.get('/api/oauth/ms365/initiate', authenticateAdmin, async (req, res) => {
  try {
    console.log('🔵 [MS365 OAuth Initiate] Starting OAuth initiation');
    const companyId = req.user.company_id;
    console.log('🔵 [MS365 OAuth Initiate] Company ID:', companyId);
    console.log('🔵 [MS365 OAuth Initiate] User:', {
      id: req.user.id,
      username: req.user.username,
      company_id: req.user.company_id
    });
    
    // Get OAuth app config from database for this company
    console.log('🔵 [MS365 OAuth Initiate] Querying oauth_app_config for company_id:', companyId, 'provider: microsoft');
    const oauthConfig = await client.query(
      'SELECT oauth_client_id, oauth_client_secret, redirect_uri FROM oauth_app_config WHERE company_id = $1 AND provider = $2',
      [companyId, 'microsoft']
    );

    console.log('🔵 [MS365 OAuth Initiate] OAuth config query result:', {
      rowCount: oauthConfig.rows.length,
      hasClientId: oauthConfig.rows[0]?.oauth_client_id ? 'yes' : 'no',
      hasClientSecret: oauthConfig.rows[0]?.oauth_client_secret ? 'yes' : 'no',
      redirectUri: oauthConfig.rows[0]?.redirect_uri
    });

    if (!oauthConfig.rows.length) {
      console.error('❌ [MS365 OAuth Initiate] No OAuth app config found for company_id:', companyId);
      return res.status(400).json({ error: 'Microsoft 365 OAuth not configured for this company' });
    }

    const config = oauthConfig.rows[0];
    // Embed company_id in state to avoid session dependency
    const randomState = crypto.randomBytes(12).toString('hex');
    const state = `${companyId}:${randomState}`;
    req.session.oauthState = state;
    req.session.oauthClientId = companyId;

    console.log('🔵 [MS365 OAuth Initiate] Session state set:', {
      oauthState: state,
      oauthClientId: companyId,
      clientId: config.oauth_client_id,
      redirectUri: config.redirect_uri
    });

    const params = new URLSearchParams({
      client_id: config.oauth_client_id,
      response_type: 'code',
      redirect_uri: config.redirect_uri,
      response_mode: 'query',
      scope: 'offline_access https://outlook.office.com/SMTP.Send https://graph.microsoft.com/User.Read',
      prompt: 'select_account', // Changed from 'consent' - if admin consent is granted, this should work without forcing consent
      state
    });
    
    console.log('🔵 [MS365 OAuth Initiate] OAuth parameters:', {
      client_id: config.oauth_client_id,
      scope: 'offline_access https://outlook.office.com/SMTP.Send https://graph.microsoft.com/User.Read',
      prompt: 'consent',
      redirect_uri: config.redirect_uri
    });

    const authUrl = `https://login.microsoftonline.com/common/oauth2/v2.0/authorize?${params.toString()}`;
    console.log('✅ [MS365 OAuth Initiate] Redirecting to Microsoft OAuth URL');
    console.log('🔵 [MS365 OAuth Initiate] Full Auth URL:', authUrl);
    console.log('🔵 [MS365 OAuth Initiate] Auth URL (first 200 chars):', authUrl.substring(0, 200));
    
    // Log admin consent information for troubleshooting
    console.log('🔵 [MS365 OAuth Initiate] Admin Consent Info:', {
      clientId: config.oauth_client_id,
      scope: 'offline_access https://outlook.office.com/SMTP.Send https://graph.microsoft.com/User.Read',
      note: 'If admin consent request is not appearing, check Azure AD app registration settings',
      adminConsentUrl: `https://login.microsoftonline.com/common/adminconsent?client_id=${config.oauth_client_id}&redirect_uri=${encodeURIComponent(config.redirect_uri)}`
    });
    
    res.redirect(authUrl);
  } catch (error) {
    console.error('❌ [MS365 OAuth Initiate] Error:', error);
    console.error('❌ [MS365 OAuth Initiate] Error stack:', error.stack);
    res.status(500).json({ error: 'Failed to initiate Microsoft 365 OAuth' });
  }
});

// Admin consent endpoint - direct link for IT admins to grant consent
app.get('/api/oauth/ms365/adminconsent', authenticateAdmin, async (req, res) => {
  try {
    console.log('🔵 [MS365 Admin Consent] Admin consent request initiated');
    const companyId = req.user.company_id;
    console.log('🔵 [MS365 Admin Consent] Company ID:', companyId);
    
    // Get OAuth app config from database for this company
    const oauthConfig = await client.query(
      'SELECT oauth_client_id, redirect_uri FROM oauth_app_config WHERE company_id = $1 AND provider = $2',
      [companyId, 'microsoft']
    );

    if (!oauthConfig.rows.length) {
      console.error('❌ [MS365 Admin Consent] No OAuth app config found for company_id:', companyId);
      return res.status(400).json({ error: 'Microsoft 365 OAuth not configured for this company' });
    }

    const config = oauthConfig.rows[0];
    
    // Use admin consent endpoint - this directly requests admin consent
    const adminConsentUrl = `https://login.microsoftonline.com/common/adminconsent?client_id=${config.oauth_client_id}&redirect_uri=${encodeURIComponent(config.redirect_uri)}`;
    
    console.log('✅ [MS365 Admin Consent] Redirecting to admin consent URL');
    console.log('🔵 [MS365 Admin Consent] Admin Consent URL:', adminConsentUrl);
    
    res.redirect(adminConsentUrl);
  } catch (error) {
    console.error('❌ [MS365 Admin Consent] Error:', error);
    console.error('❌ [MS365 Admin Consent] Error stack:', error.stack);
    res.status(500).json({ error: 'Failed to initiate admin consent' });
  }
});

app.get('/api/oauth/ms365/callback', async (req, res) => {
  console.log('🔵 [MS365 OAuth Callback] Callback received');
  const { code, state, error: oauthError, error_description, admin_consent, tenant } = req.query;
  
  console.log('🔵 [MS365 OAuth Callback] Query params:', {
    hasCode: !!code,
    hasState: !!state,
    oauthError,
    error_description,
    admin_consent,
    tenant,
    hasSession: !!req.session
  });

  // Handle admin consent callback (from /adminconsent endpoint)
  if (admin_consent === 'True' || admin_consent === 'true') {
    console.log('✅ [MS365 OAuth Callback] Admin consent granted!', {
      tenant,
      admin_consent,
      note: 'User can now proceed with normal OAuth flow'
    });
    // Redirect to email settings page with success message
    return res.redirect('/admin/email-settings?admin_consent=success');
  }

  // Check for OAuth errors from Microsoft
  if (oauthError) {
    console.error('❌ [MS365 OAuth Callback] OAuth error from Microsoft:', {
      error: oauthError,
      error_description
    });
    
    // Provide user-friendly error messages
    if (oauthError === 'access_denied' && error_description?.includes('AADSTS65004')) {
      // User clicked "back to app" before completing consent or admin approval
      return res.status(400).send(`
        <html>
          <head><title>OAuth Request Submitted</title></head>
          <body style="font-family: Arial, sans-serif; padding: 40px; text-align: center;">
            <h2>Request Submitted Successfully</h2>
            <p>Your admin approval request has been submitted to your IT administrator.</p>
            <p><strong>Next steps:</strong></p>
            <ol style="text-align: left; max-width: 500px; margin: 20px auto;">
              <li>Wait for your IT administrator to approve the request in Azure AD</li>
              <li>Once approved, click "Connect OAuth" again</li>
              <li>Complete the Microsoft login and consent flow</li>
            </ol>
            <p><a href="/admin/email-settings" style="color: #0066cc;">Return to Email Settings</a></p>
          </body>
        </html>
      `);
    }
    
    return res.status(400).send(`OAuth error: ${oauthError} - ${error_description || 'Unknown error'}`);
  }

  // Extract company_id from state (format: companyId:randomState)
  let clientId = null;
  if (state && state.includes(':')) {
    const [extractedCompanyId] = state.split(':');
    clientId = parseInt(extractedCompanyId, 10);
    console.log('🔵 [MS365 OAuth Callback] Extracted company_id from state:', clientId);
  }

  // Fallback to session if state doesn't contain company_id (backward compatibility)
  if (!clientId && req.session?.oauthClientId) {
    clientId = req.session.oauthClientId;
    console.log('🔵 [MS365 OAuth Callback] Using company_id from session:', clientId);
  }

  // Validate state if session exists (for security)
  if (req.session && req.session.oauthState && state !== req.session.oauthState) {
    console.error('❌ [MS365 OAuth Callback] State mismatch', {
      receivedState: state,
      sessionState: req.session.oauthState
    });
    // Still proceed if we can extract company_id from state
    if (!clientId) {
      return res.status(400).send('State mismatch');
    }
  }

  if (!clientId) {
    console.error('❌ [MS365 OAuth Callback] Missing client context - could not extract from state or session');
    return res.status(400).send('Missing client context');
  }

  console.log('🔵 [MS365 OAuth Callback] Processing callback for company_id:', clientId);

  try {
    // Get OAuth app config from database for this company
    console.log('🔵 [MS365 OAuth Callback] Querying oauth_app_config...');
    const oauthConfig = await client.query(
      'SELECT oauth_client_id, oauth_client_secret, redirect_uri FROM oauth_app_config WHERE company_id = $1 AND provider = $2',
      [clientId, 'microsoft']
    );

    console.log('🔵 [MS365 OAuth Callback] OAuth config query result:', {
      rowCount: oauthConfig.rows.length,
      hasClientId: oauthConfig.rows[0]?.oauth_client_id ? 'yes' : 'no',
      hasClientSecret: oauthConfig.rows[0]?.oauth_client_secret ? 'yes' : 'no',
      redirectUri: oauthConfig.rows[0]?.redirect_uri
    });

    if (!oauthConfig.rows.length) {
      console.error('❌ [MS365 OAuth Callback] No OAuth app config found');
      return res.status(400).send('Microsoft 365 OAuth not configured for this company');
    }

    const config = oauthConfig.rows[0];
    
    // Decrypt client secret
    console.log('🔵 [MS365 OAuth Callback] Decrypting client secret...');
    const decryptedSecret = (config.oauth_client_secret && config.oauth_client_secret !== '' && config.oauth_client_secret !== null) 
      ? decrypt(config.oauth_client_secret) 
      : null;
    
    console.log('🔵 [MS365 OAuth Callback] Client secret status:', {
      hasEncryptedSecret: !!config.oauth_client_secret,
      hasDecryptedSecret: !!decryptedSecret,
      decryptedSecretLength: decryptedSecret?.length || 0
    });

    if (!decryptedSecret) {
      console.error('❌ [MS365 OAuth Callback] Failed to decrypt client secret or secret is empty');
      return res.status(500).send('OAuth configuration error: Invalid client secret');
    }

    console.log('🔵 [MS365 OAuth Callback] Creating ConfidentialClientApplication...');
    const cca = new ConfidentialClientApplication({
      auth: {
        clientId: config.oauth_client_id,
        clientSecret: decryptedSecret,
        authority: 'https://login.microsoftonline.com/common'
      }
    });

    console.log('🔵 [MS365 OAuth Callback] Acquiring token by code...', {
      redirectUri: config.redirect_uri,
      codeLength: code?.length || 0
    });

    const result = await cca.acquireTokenByCode({
      code,
      redirectUri: config.redirect_uri,
      scopes: ['https://outlook.office.com/SMTP.Send', 'offline_access', 'https://graph.microsoft.com/User.Read']
    });

    console.log('✅ [MS365 OAuth Callback] Token acquired successfully', {
      username: result.account?.username,
      hasAccessToken: !!result.accessToken,
      hasRefreshToken: !!result.refreshToken,
      expiresOn: result.expiresOn,
      resultKeys: Object.keys(result || {})
    });

    // Log full result structure for debugging (without sensitive data)
    console.log('🔵 [MS365 OAuth Callback] Full result structure:', {
      account: result.account ? {
        username: result.account.username,
        homeAccountId: result.account.homeAccountId,
        environment: result.account.environment
      } : null,
      scopes: result.scopes,
      expiresOn: result.expiresOn,
      extExpiresOn: result.extExpiresOn,
      tenantId: result.tenantId,
      hasAccessToken: !!result.accessToken,
      hasRefreshToken: !!result.refreshToken,
      hasIdToken: !!result.idToken,
      tokenType: result.tokenType
    });

    // Validate that we have the required tokens
    if (!result.accessToken) {
      console.error('❌ [MS365 OAuth Callback] Missing accessToken in result:', {
        resultKeys: Object.keys(result || {}),
        result: JSON.stringify(result, null, 2)
      });
      return res.status(500).send('OAuth error: Failed to obtain access token from Microsoft');
    }

    // Check if offline_access was granted
    const hasOfflineAccess = result.scopes && result.scopes.includes('offline_access');
    console.log('🔵 [MS365 OAuth Callback] Scope analysis:', {
      grantedScopes: result.scopes,
      hasOfflineAccess: hasOfflineAccess,
      requestedScopes: ['https://outlook.office.com/SMTP.Send', 'offline_access'],
      hasRefreshTokenInResult: !!result.refreshToken,
      resultKeys: Object.keys(result || {})
    });
    
    // Log ALL properties of result to help debug
    console.log('🔵 [MS365 OAuth Callback] Complete result object keys:', Object.keys(result || {}));
    if (result && typeof result === 'object') {
      for (const key of Object.keys(result)) {
        if (key !== 'accessToken' && key !== 'refreshToken' && key !== 'idToken') {
          console.log(`🔵 [MS365 OAuth Callback] result.${key}:`, typeof result[key] === 'object' ? JSON.stringify(result[key]) : result[key]);
        }
      }
    }

    // Try to get refresh token from result, or from token cache
    let refreshToken = result.refreshToken;
    
    if (!refreshToken) {
      console.log('🟡 [MS365 OAuth Callback] Refresh token not in result, attempting to get from token cache...');
      try {
        // Try to get refresh token from token cache
        const tokenCache = cca.getTokenCache();
        const accounts = await tokenCache.getAllAccounts();
        
        if (accounts && accounts.length > 0) {
          const account = accounts.find(acc => 
            acc.username === result.account?.username || 
            acc.homeAccountId === result.account?.homeAccountId
          ) || accounts[0];
          
          console.log('🔵 [MS365 OAuth Callback] Found account in cache:', {
            username: account.username,
            homeAccountId: account.homeAccountId
          });
          
          // Try to serialize the token cache to access refresh token
          try {
            const cacheSerialization = await tokenCache.serialize();
            console.log('🔵 [MS365 OAuth Callback] Token cache serialized, length:', cacheSerialization?.length || 0);
            
            // Try to get silent token which should include refresh token info
            const silentResult = await cca.acquireTokenSilent({
              scopes: ['https://outlook.office.com/SMTP.Send', 'offline_access'],
              account: account
            });
            
            if (silentResult.refreshToken) {
              refreshToken = silentResult.refreshToken;
              console.log('✅ [MS365 OAuth Callback] Retrieved refresh token from silent acquisition');
            } else {
              console.log('🟡 [MS365 OAuth Callback] Silent acquisition succeeded but no refresh token in result');
            }
          } catch (silentError) {
            console.log('🟡 [MS365 OAuth Callback] Silent token acquisition failed:', silentError.message);
          }
        } else {
          console.log('🟡 [MS365 OAuth Callback] No accounts found in token cache');
        }
      } catch (cacheError) {
        console.error('❌ [MS365 OAuth Callback] Error accessing token cache:', cacheError);
      }
    }

    if (!refreshToken) {
      // Log detailed information about what Microsoft returned
      console.warn('⚠️ [MS365 OAuth Callback] Missing refreshToken - offline_access was not granted:', {
        grantedScopes: result.scopes,
        hasOfflineAccess: hasOfflineAccess,
        accountInfo: result.account ? {
          username: result.account.username,
          homeAccountId: result.account.homeAccountId
        } : null
      });
      
      // Continue without refresh token - access token will work but will expire and need re-authorization
      // This allows the connection to complete even if offline_access wasn't granted
      console.log('⚠️ [MS365 OAuth Callback] Proceeding without refresh token - access token will expire and require re-authorization');
    }

    if (!result.account?.username) {
      console.error('❌ [MS365 OAuth Callback] Missing account username in result');
      return res.status(500).send('OAuth error: Failed to obtain user email from Microsoft');
    }

    console.log('🔵 [MS365 OAuth Callback] Saving OAuth credentials to database...');
    
    // Encrypt tokens with error handling
    let encryptedAccessToken, encryptedRefreshToken;
    try {
      encryptedAccessToken = encrypt(result.accessToken);
    } catch (err) {
      console.error('❌ [MS365 OAuth Callback] Failed to encrypt access token:', err);
      return res.status(500).send(`OAuth error: Failed to encrypt access token - ${err.message}`);
    }
    
    // Encrypt refresh token if available, otherwise use null
    if (refreshToken) {
      try {
        encryptedRefreshToken = encrypt(refreshToken);
      } catch (err) {
        console.error('❌ [MS365 OAuth Callback] Failed to encrypt refresh token:', err);
        return res.status(500).send(`OAuth error: Failed to encrypt refresh token - ${err.message}`);
      }
    } else {
      console.log('⚠️ [MS365 OAuth Callback] No refresh token available - saving without it');
      console.log('⚠️ [MS365 OAuth Callback] NOTE: Access token will expire and require re-authorization. To get refresh token, ensure "offline_access" scope is granted.');
      encryptedRefreshToken = null;
    }
    
    await client.query(`
      INSERT INTO oauth_credentials (company_id, provider, user_email, access_token, refresh_token, scope, expires_at)
      VALUES ($1, 'microsoft', $2, $3, $4, $5, $6)
      ON CONFLICT (company_id, provider)
      DO UPDATE SET access_token = EXCLUDED.access_token,
                    refresh_token = COALESCE(EXCLUDED.refresh_token, oauth_credentials.refresh_token),
                    scope = EXCLUDED.scope,
                    expires_at = EXCLUDED.expires_at,
                    updated_at = NOW() AT TIME ZONE \'UTC\'
    `, [
      clientId,
      result.account.username,
      encryptedAccessToken,
      encryptedRefreshToken,
      'SMTP.Send',
      result.expiresOn
    ]);

    console.log('✅ [MS365 OAuth Callback] OAuth credentials saved successfully');
    console.log('🔵 [MS365 OAuth Callback] Redirecting to email-settings page...');
    
    // Include warning in redirect if no refresh token
    const redirectUrl = refreshToken 
      ? '/admin/email-settings?oauth=success'
      : '/admin/email-settings?oauth=success&warning=no_refresh_token';
    res.redirect(redirectUrl);
  } catch (err) {
    console.error('❌ [MS365 OAuth Callback] Error:', err);
    console.error('❌ [MS365 OAuth Callback] Error message:', err.message);
    console.error('❌ [MS365 OAuth Callback] Error stack:', err.stack);
    res.status(500).send(`OAuth error: ${err.message || 'Unknown error'}`);
  }
});


/* Google OAuth2 flow */
app.get('/api/oauth/google/initiate', authenticateAdmin, async (req, res) => {
  try {
    console.log('🔵 [Google OAuth Initiate] Starting OAuth initiation');
    const companyId = req.user.company_id;
    console.log('🔵 [Google OAuth Initiate] Company ID:', companyId);
    console.log('🔵 [Google OAuth Initiate] User:', {
      id: req.user.id,
      username: req.user.username,
      company_id: req.user.company_id
    });
    
    // Get OAuth app config from database for this company
    console.log('🔵 [Google OAuth Initiate] Querying oauth_app_config for company_id:', companyId, 'provider: google');
    const oauthConfig = await client.query(
      'SELECT oauth_client_id, oauth_client_secret, redirect_uri FROM oauth_app_config WHERE company_id = $1 AND provider = $2',
      [companyId, 'google']
    );

    console.log('🔵 [Google OAuth Initiate] OAuth config query result:', {
      rowCount: oauthConfig.rows.length,
      hasClientId: oauthConfig.rows[0]?.oauth_client_id ? 'yes' : 'no',
      hasClientSecret: oauthConfig.rows[0]?.oauth_client_secret ? 'yes' : 'no',
      redirectUri: oauthConfig.rows[0]?.redirect_uri
    });

    if (!oauthConfig.rows.length) {
      console.error('❌ [Google OAuth Initiate] No OAuth app config found for company_id:', companyId);
      return res.status(400).json({ error: 'Google OAuth not configured for this company' });
    }

    const config = oauthConfig.rows[0];
    
    // Decrypt client secret
    console.log('🔵 [Google OAuth Initiate] Decrypting client secret...');
    const decryptedSecret = (config.oauth_client_secret && config.oauth_client_secret !== '' && config.oauth_client_secret !== null) 
      ? decrypt(config.oauth_client_secret) 
      : null;
    
    console.log('🔵 [Google OAuth Initiate] Client secret status:', {
      hasEncryptedSecret: !!config.oauth_client_secret,
      hasDecryptedSecret: !!decryptedSecret,
      decryptedSecretLength: decryptedSecret?.length || 0
    });

    const gClient = new GoogleClient(
      config.oauth_client_id,
      decryptedSecret,
      config.redirect_uri
    );

    req.session.oauthClientId = companyId;
    console.log('🔵 [Google OAuth Initiate] Session oauthClientId set:', companyId);
    
    // Embed company_id in state to avoid session dependency
    const randomState = crypto.randomBytes(12).toString('hex');
    const stateWithCompanyId = `${companyId}:${randomState}`;
    
    const url = gClient.generateAuthUrl({
      access_type: 'offline',
      prompt: 'consent',
      scope: ['https://mail.google.com/', 'https://www.googleapis.com/auth/userinfo.email'],
      state: stateWithCompanyId
    });
    
    // Store state in session for validation
    req.session.oauthState = stateWithCompanyId;

    console.log('✅ [Google OAuth Initiate] Redirecting to Google OAuth URL');
    console.log('🔵 [Google OAuth Initiate] Auth URL (first 200 chars):', url.substring(0, 200));
    res.redirect(url);
  } catch (error) {
    console.error('❌ [Google OAuth Initiate] Error:', error);
    console.error('❌ [Google OAuth Initiate] Error stack:', error.stack);
    res.status(500).json({ error: 'Failed to initiate Google OAuth' });
  }
});


app.get('/api/oauth/google/callback', async (req, res) => {
  console.log('🔵 [Google OAuth Callback] Callback received');
  const { code, error: oauthError, error_description } = req.query;
  
  console.log('🔵 [Google OAuth Callback] Query params:', {
    hasCode: !!code,
    oauthError,
    error_description,
    hasSession: !!req.session,
    oauthClientId: req.session?.oauthClientId
  });

  // Check for OAuth errors from Google
  if (oauthError) {
    console.error('❌ [Google OAuth Callback] OAuth error from Google:', {
      error: oauthError,
      error_description
    });
    return res.status(400).send(`OAuth error: ${oauthError} - ${error_description || 'Unknown error'}`);
  }

  if (!code || !req.session?.oauthClientId) {
    console.error('❌ [Google OAuth Callback] Missing session context', {
      hasCode: !!code,
      hasSession: !!req.session,
      oauthClientId: req.session?.oauthClientId
    });
    return res.status(400).send('Missing session context');
  }

  const companyId = req.session.oauthClientId;
  console.log('🔵 [Google OAuth Callback] Processing callback for company_id:', companyId);

  try {
    // Get OAuth app config from database for this company
    console.log('🔵 [Google OAuth Callback] Querying oauth_app_config...');
    const oauthConfig = await client.query(
      'SELECT oauth_client_id, oauth_client_secret, redirect_uri FROM oauth_app_config WHERE company_id = $1 AND provider = $2',
      [companyId, 'google']
    );

    console.log('🔵 [Google OAuth Callback] OAuth config query result:', {
      rowCount: oauthConfig.rows.length,
      hasClientId: oauthConfig.rows[0]?.oauth_client_id ? 'yes' : 'no',
      hasClientSecret: oauthConfig.rows[0]?.oauth_client_secret ? 'yes' : 'no',
      redirectUri: oauthConfig.rows[0]?.redirect_uri
    });

    if (!oauthConfig.rows.length) {
      console.error('❌ [Google OAuth Callback] No OAuth app config found');
      return res.status(400).send('Google OAuth not configured for this company');
    }

    const config = oauthConfig.rows[0];
    
    // Decrypt client secret
    console.log('🔵 [Google OAuth Callback] Decrypting client secret...');
    const decryptedSecret = (config.oauth_client_secret && config.oauth_client_secret !== '' && config.oauth_client_secret !== null) 
      ? decrypt(config.oauth_client_secret) 
      : null;
    
    console.log('🔵 [Google OAuth Callback] Client secret status:', {
      hasEncryptedSecret: !!config.oauth_client_secret,
      hasDecryptedSecret: !!decryptedSecret,
      decryptedSecretLength: decryptedSecret?.length || 0
    });

    if (!decryptedSecret) {
      console.error('❌ [Google OAuth Callback] Failed to decrypt client secret or secret is empty');
      return res.status(500).send('OAuth configuration error: Invalid client secret');
    }

    console.log('🔵 [Google OAuth Callback] Creating GoogleClient...');
    const gClient = new GoogleClient(
      config.oauth_client_id,
      decryptedSecret,
      config.redirect_uri
    );

    console.log('🔵 [Google OAuth Callback] Getting token from Google...', {
      codeLength: code?.length || 0
    });
    const { tokens } = await gClient.getToken(code);
    gClient.setCredentials(tokens);

    console.log('✅ [Google OAuth Callback] Token acquired successfully', {
      hasAccessToken: !!tokens.access_token,
      hasRefreshToken: !!tokens.refresh_token,
      expiryDate: tokens.expiry_date
    });

    // Get user email from Google API
    console.log('🔵 [Google OAuth Callback] Fetching user info from Google...');
    const { data: userInfo } = await gClient.request({
      url: 'https://www.googleapis.com/oauth2/v2/userinfo'
    });

    console.log('✅ [Google OAuth Callback] User info retrieved:', {
      email: userInfo.email
    });

    console.log('🔵 [Google OAuth Callback] Saving OAuth credentials to database...');
    
    // Encrypt tokens with error handling
    let encryptedAccessToken, encryptedRefreshToken;
    try {
      encryptedAccessToken = encrypt(tokens.access_token);
    } catch (err) {
      console.error('❌ [Google OAuth Callback] Failed to encrypt access token:', err);
      return res.status(500).send(`OAuth error: Failed to encrypt access token - ${err.message}`);
    }
    
    // Encrypt refresh token if available, otherwise use null
    if (tokens.refresh_token) {
      try {
        encryptedRefreshToken = encrypt(tokens.refresh_token);
      } catch (err) {
        console.error('❌ [Google OAuth Callback] Failed to encrypt refresh token:', err);
        return res.status(500).send(`OAuth error: Failed to encrypt refresh token - ${err.message}`);
      }
    } else {
      console.log('⚠️ [Google OAuth Callback] No refresh token available - saving without it');
      encryptedRefreshToken = null;
    }
    
    await client.query(`
      INSERT INTO oauth_credentials (company_id, provider, user_email, access_token, refresh_token, scope, expires_at)
      VALUES ($1, 'google', $2, $3, $4, $5, $6)
      ON CONFLICT (company_id, provider)
      DO UPDATE SET access_token = EXCLUDED.access_token,
                    refresh_token = COALESCE(EXCLUDED.refresh_token, oauth_credentials.refresh_token),
                    scope = EXCLUDED.scope,
                    expires_at = EXCLUDED.expires_at,
                    updated_at = NOW() AT TIME ZONE \'UTC\'
    `, [
      companyId,
      userInfo.email || 'unknown@google.com',
      encryptedAccessToken,
      encryptedRefreshToken,
      tokens.scope,
      new Date(tokens.expiry_date)
    ]);

    console.log('✅ [Google OAuth Callback] OAuth credentials saved successfully');
    console.log('🔵 [Google OAuth Callback] Redirecting to email-settings page...');
    res.redirect('/admin/email-settings?oauth=success');
  } catch (err) {
    console.error('❌ [Google OAuth Callback] Error:', err);
    console.error('❌ [Google OAuth Callback] Error message:', err.message);
    console.error('❌ [Google OAuth Callback] Error stack:', err.stack);
    res.status(500).send(`OAuth error: ${err.message || 'Unknown error'}`);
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
 * SMTP Configuration Note
 **************************************************************************************************************************************************************************/
// All email endpoints now use company-specific SMTP settings via getSmtpTransporter()
// or direct database queries with is_active = true filter
// System fallback uses environment variables when no company-specific config exists










/**************************************************************************************************************************************************************************
 * CREATE ACCOUNT (REGISTER)
 **************************************************************************************************************************************************************************/
app.post('/api/register', async (req, res) => {
  const {
    username,
    password,
    company,
    role,
    site,
    email,
    dateOfBirth,
    firstName,
    lastName,
    category,
    timezone,
    twoFactorEnabled,
    loginNotifications,
    is_approver,
    notify_of_approvals,
    sendWelcomeEmail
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

    // Check if company has branding settings (only for client companies)
    if (category === 'referrer' || category === 'employee') {
      const companyRes = await client.query(
        'SELECT id FROM companies WHERE company_name = $1 AND is_archived = false',
        [company.trim()]
      );
      
      if (companyRes.rows.length > 0) {
        const companyId = companyRes.rows[0].id;
        const brandingRes = await client.query(
          'SELECT company_id FROM branding_settings WHERE company_id = $1',
          [companyId]
        );
        
        if (brandingRes.rows.length === 0) {
          return res.status(400).json({ 
            error: 'BRANDING_REQUIRED',
            message: `The company "${company}" does not have custom branding configured yet. Please set up branding first or contact an administrator.`
          });
        }
      }
    }

    let company_id = null;

    // All users need a company_id, but only client companies get access codes
    const clientRes = await client.query(
      'SELECT id FROM companies WHERE company_name = $1 AND is_archived = false',
      [company.trim()]
    );

    if (clientRes.rows.length > 0) {
      company_id = clientRes.rows[0].id;
    } else {
      // Only generate access codes for client companies, not for provider or platform companies
      const isClientCompany = category === 'referrer' || category === 'employee';
      let access_code = null;
      if (isClientCompany) {
        access_code = `${company.trim().toUpperCase().replace(/\s/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;
      }
      
      const insertClient = await client.query(
        'INSERT INTO companies (company_name, access_code) VALUES ($1, $2) RETURNING id',
        [company.trim(), access_code]
      );
      company_id = insertClient.rows[0].id;
    }

    const passwordHash = await bcrypt.hash(password, 10);

    // Handle site_id - convert site name to site_id if provided
    let site_id = null;
    if (site && company_id) {
      try {
        const siteRes = await client.query(
          'SELECT id FROM sites WHERE name = $1 AND company_id = $2 AND is_archived = false',
          [site.trim(), company_id]
        );
        if (siteRes.rows.length > 0) {
          site_id = siteRes.rows[0].id;
        } else {
          // Create the site if it doesn't exist
          const insertSite = await client.query(
            'INSERT INTO sites (name, company_id) VALUES ($1, $2) RETURNING id',
            [site.trim(), company_id]
          );
          site_id = insertSite.rows[0].id;
        }
      } catch (siteErr) {
        console.error('Failed to handle site:', siteErr);
        // Continue without site_id if there's an error
      }
    }

    const userResult = await client.query(
      `INSERT INTO users (
         username,
         password_hash,
         company_id,
         company,
         role,
         site_id,
         email,
         date_of_birth,
         first_name,
         last_name,
         category,
         timezone,
         two_factor_enabled,
         login_notifications,
         is_approver,
         notify_of_approvals,
         is_admin
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
       RETURNING id`,
      [
        username,
        passwordHash,
        company_id,
        company.trim(),
        role || null,
        site_id,
        email || null,
        dateOfBirth || null,
        firstName || null,
        lastName || null,
        category || null,
        timezone || 'UTC',
        twoFactorEnabled || false,
        loginNotifications || false,
        is_approver || false,
        notify_of_approvals || false,
        category === 'admin' || false
      ]
    );
    
    const userId = userResult.rows[0].id;

    // Send welcome email if requested
    if (sendWelcomeEmail && email) {
      try {
        const transporter = await getSmtpTransporter(company_id, client, true);
        
        // Get company branding for dynamic email content
        let companyBranding = 'ReadyMedGo';
        if (company_id) {
          try {
            console.log(`🔍 [Welcome Email] Getting branding for company_id: ${company_id}`);
            
            // Check if this is a client company and get their provider
            const providerRes = await client.query(
              `SELECT pc.provider_id, c.company_name as provider_name 
               FROM provider_clients pc 
               JOIN companies c ON pc.provider_id = c.id AND c.is_archived = false
               WHERE pc.company_id = $1 LIMIT 1`,
              [company_id]
            );
            
            console.log(`🔍 [Welcome Email] Provider query result:`, providerRes.rows);
            
            if (providerRes.rows.length > 0) {
              // This is a client company, use the provider name
              companyBranding = providerRes.rows[0].provider_name;
              console.log(`✅ [Welcome Email] Using provider branding: ${companyBranding}`);
            } else {
              // Check if this is a provider company itself
              const brandingRes = await client.query(
                'SELECT c.company_name, c.category FROM companies c WHERE c.id = $1 AND c.is_archived = false',
                [company_id]
              );
              console.log(`🔍 [Welcome Email] Company query result:`, brandingRes.rows);
              
              if (brandingRes.rows.length > 0) {
                const company = brandingRes.rows[0];
                if (company.category === 'provider') {
                  companyBranding = company.company_name;
                  console.log(`✅ [Welcome Email] Using company branding: ${companyBranding}`);
                }
                // If it's a platform company or client company without provider, keep ReadyMedGo
              }
            }
            
            console.log(`🎯 [Welcome Email] Final branding: ${companyBranding}`);
          } catch (brandingErr) {
            console.error('Failed to get company branding:', brandingErr);
            // Fall back to default branding
          }
        }
        
        console.log(`📧 [Welcome Email] Sending welcome email with branding: "${companyBranding}"`);
        console.log(`📧 [Welcome Email] Email HTML signature: "The ${companyBranding} Team"`);
        
        // Get the from address using the helper function
        const fromAddress = await getFromEmailAddress(company_id, client);
        console.log(`📧 [welcomeEmail] Using from address: ${fromAddress}`);
        
        await transporter.sendMail({
          from: fromAddress,
          to: email,
          subject: `Welcome to ${companyBranding}`,
          html: `
            <h2>Welcome to ${companyBranding}!</h2>
            <p>Hello ${firstName || 'there'},</p>
            <p>Your account has been successfully created.</p>
            <p><strong>Username:</strong> ${username}</p>
            <p><strong>Company:</strong> ${company}</p>
            <p><strong>Role:</strong> ${category}</p>
            <p>You can now log in to your account using your username and password.</p>
            <p>If you have any questions, please contact your administrator.</p>
            <br>
            <p>Best regards,<br>The ${companyBranding} Team</p>
          `
        });
      } catch (emailErr) {
        console.error('Failed to send welcome email:', emailErr);
        // Don't fail the registration if email fails
      }
    }

    // Send password reset email if requested
    if (loginNotifications && email) {
      try {
        const transporter = await getSmtpTransporter(company_id, client, true);
        
        // Get company branding for dynamic email content
        let companyBranding = 'ReadyMedGo';
        if (company_id) {
          try {
            console.log(`🔍 [User Creation Password Reset] Getting branding for company_id: ${company_id}`);
            
            // Check if this is a client company and get their provider
            const providerRes = await client.query(
              `SELECT pc.provider_id, c.company_name as provider_name 
               FROM provider_clients pc 
               JOIN companies c ON pc.provider_id = c.id AND c.is_archived = false
               WHERE pc.company_id = $1 LIMIT 1`,
              [company_id]
            );
            
            console.log(`🔍 [User Creation Password Reset] Provider query result:`, providerRes.rows);
            
            if (providerRes.rows.length > 0) {
              // This is a client company, use the provider name
              companyBranding = providerRes.rows[0].provider_name;
              console.log(`✅ [User Creation Password Reset] Using provider branding: ${companyBranding}`);
            } else {
              // Check if this is a provider company itself
              const brandingRes = await client.query(
                'SELECT c.company_name, c.category FROM companies c WHERE c.id = $1 AND c.is_archived = false',
                [company_id]
              );
              console.log(`🔍 [User Creation Password Reset] Company query result:`, brandingRes.rows);
              
              if (brandingRes.rows.length > 0) {
                const company = brandingRes.rows[0];
                if (company.category === 'provider') {
                  companyBranding = company.company_name;
                  console.log(`✅ [User Creation Password Reset] Using company branding: ${companyBranding}`);
                }
                // If it's a platform company or client company without provider, keep ReadyMedGo
              }
            }
            
            console.log(`🎯 [User Creation Password Reset] Final branding: ${companyBranding}`);
          } catch (brandingErr) {
            console.error('Failed to get company branding:', brandingErr);
            // Fall back to default branding
          }
        }
        
        // Generate a password reset token
        const resetToken = crypto.randomUUID();
        const expiresAt = dayjs().add(1, 'hour').toISOString();
        
        // Store the reset token
        await client.query(
          `INSERT INTO password_resets (user_id, token, expires_at)
           VALUES ($1, $2, $3)`,
          [userId, resetToken, expiresAt]
        );
        
        const FRONTEND = process.env.FRONTEND_URL || 'http://localhost:5173';
        const resetLink = `${FRONTEND}/reset-password?token=${resetToken}`;
        
        console.log(`📧 [User Creation] Sending password reset email with branding: "${companyBranding}"`);
        console.log(`📧 [User Creation] Email HTML signature: "The ${companyBranding} Team"`);
        
        // Get the from address using the helper function
        const fromAddress = await getFromEmailAddress(company_id, client);
        console.log(`📧 [userCreationPasswordReset] Using from address: ${fromAddress}`);
        
        await transporter.sendMail({
          from: fromAddress,
          to: email,
          subject: `Password Reset Link - ${companyBranding}`,
          html: `
            <h2>Password Reset Link</h2>
            <p>Hello ${firstName || 'there'},</p>
            <p>As requested during account creation, here is your password reset link:</p>
            <div style="text-align: left; margin: 30px 0;">
              <a href="${resetLink}" style="display: inline-block; background-color: #007bff; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; font-weight: bold;">Reset Password</a>
            </div>
            <p>This link will expire in 1 hour.</p>
            <p>If you did not request this, you can ignore this email.</p>
            <br>
            <p>Best regards,<br>The ${companyBranding} Team</p>
          `
        });
      } catch (resetErr) {
        console.error('Failed to send password reset email:', resetErr);
        // Don't fail the registration if password reset email fails
      }
    }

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
      `SELECT u.id, u.username, u.category, u.password_hash, u.company_id, u.is_admin, u.two_factor_enabled, u.is_approver, c.category AS company_category
       FROM users u
       LEFT JOIN companies c ON u.company_id = c.id
       WHERE u.username = $1`,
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
      company_id,
      two_factor_enabled,
      is_approver,
      company_category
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
      await send2faCode(client, id, company_id);

      return res.json({ requires2fa: true });
    }

    const fullToken = jwt.sign(
      {
        userId: id,
        username: dbUsername,
        category,
        is_admin,
        company_id,
        is_approver,
        company_category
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
        company_id,
        is_admin
      }
    });

    const branding = await client.query(
    'SELECT * FROM branding_settings WHERE company_id = $1 LIMIT 1',
    [company_id]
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
app.post('/api/verify2fa', async (req,res)=>{ const {code}=req.body; const tmp=req.cookies.session2fa; if(!tmp) return res.status(403).json({error:'No pending 2FA'}); let p; try{p=jwt.verify(tmp,JWT_SECRET);}catch{ return res.status(403).json({error:'Expired'});} const {userId}=p; const match=await client.query('SELECT u.id,u.username,u.category,u.is_admin,u.company_id,u.is_approver,c.category AS company_category FROM users u LEFT JOIN companies c ON u.company_id = c.id JOIN two_factor_codes tc ON tc.user_id=u.id WHERE u.id=$1 AND tc.code=$2 AND tc.expires_at>NOW() AT TIME ZONE \'UTC\'',[userId,code]); if(match.rows.length===0) return res.status(401).json({error:'Invalid or expired'}); await client.query('DELETE FROM two_factor_codes WHERE user_id=$1',[userId]); const {username,category,is_admin,company_id,is_approver,company_category}=match.rows[0]; const full=jwt.sign({userId,username,category,is_admin,company_id,is_approver,company_category},JWT_SECRET,{expiresIn:'1h'}); res.cookie('session',full,{httpOnly:true,sameSite:'lax',maxAge:3600000}); res.clearCookie('session2fa'); await logAudit(client,{userId,action:'2fa_verified',targetTable:'users',targetId:userId}); res.json({category,is_admin}); });




/**************************************************************************************************************************************************************************
 * SUBMIT ENQUIRY
 **************************************************************************************************************************************************************************/
app.post('/api/submitEnquiry', async (req, res) => {
  const { firstName, lastName, email, role, company, reason, message, isSecureSubmission } = req.body;

  if (!email) {
    return res.status(400).json({ error: 'Email is required.' });
  }

  try {
    let providerId = null;
    let companyId = null;
    
    // If this is a secure submission from a logged-in user, get their provider and company info
    if (isSecureSubmission) {
      const token = req.cookies.session || req.cookies.token;
      if (token) {
        try {
          const decoded = jwt.verify(token, JWT_SECRET);
          
          // Set company_id from the user's company
          companyId = decoded.company_id;
          
          // Check if user is a provider admin (either category='provider' OR category='admin' with provider company)
          let isProviderAdmin = false;
          if (decoded.category === 'provider' && decoded.is_admin) {
            isProviderAdmin = true;
          } else if (decoded.category === 'admin' && decoded.is_admin && decoded.company_category === 'provider') {
            isProviderAdmin = true;
          }
          
          if (isProviderAdmin) {
            // Get the provider's company ID
            const providerResult = await client.query(
              'SELECT id FROM companies WHERE id = $1 AND category = $2',
              [decoded.company_id, 'provider']
            );
            if (providerResult.rows.length > 0) {
              providerId = decoded.company_id;
            }
          }
        } catch (jwtErr) {
          console.log('JWT verification failed for secure enquiry submission:', jwtErr.message);
        }
      }
    } else {
      // For external submissions (from public contact form), try to lookup company_id by company name
      if (company) {
        const companyResult = await client.query(
          'SELECT id FROM companies WHERE company_name = $1 AND is_archived = false LIMIT 1',
          [company]
        );
        if (companyResult.rows.length > 0) {
          companyId = companyResult.rows[0].id;
        }
      }
    }

    await client.query(
      `INSERT INTO enquiries 
        (first_name, last_name, email, role, company, reason, message, provider_id, company_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [firstName, lastName, email, role, company, reason, message, providerId, companyId]
    );
    
    console.log('📝 Enquiry submitted:', { firstName, lastName, company, providerId, companyId });

    res.status(200).json({ message: 'Enquiry submitted successfully.' });
  } catch (err) {
    console.error('Error saving enquiry:', err);
    res.status(500).json({ error: 'Server error saving enquiry' });
  }
});










/**************************************************************************************************************************************************************************
 * GET ALL ENQUIRIES (with security filtering)
 **************************************************************************************************************************************************************************/
app.get('/api/enquiries/all', async (req, res) => {
  const token = req.cookies.session || req.cookies.token;
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const userId = decoded.userId;
    const userCategory = decoded.category;
    const isAdmin = decoded.is_admin;

    let query;
    let params = [];

    if (userCategory === 'admin' && isAdmin && decoded.company_category === 'platform') {
      // Platform admins can see all enquiries
      query = `
        SELECT id, first_name, last_name, email, role, company, reason, message, submitted_at, completed
        FROM enquiries
        ORDER BY submitted_at DESC
      `;
    } else if ((userCategory === 'provider' && isAdmin) || (userCategory === 'admin' && isAdmin && decoded.company_category === 'provider')) {
      // Provider admins can see enquiries from linked client companies only (using company_id)
      console.log('🔍 Provider admin enquiry query for company_id:', decoded.company_id);
      query = `
        SELECT e.id, e.first_name, e.last_name, e.email, e.role, e.company, e.reason, e.message, e.submitted_at, e.completed
        FROM enquiries e
        WHERE e.company_id IN (
          SELECT pc.company_id 
          FROM provider_clients pc 
          WHERE pc.provider_id = $1
        )
        ORDER BY e.submitted_at DESC
      `;
      params = [decoded.company_id];
      console.log('📋 Query params:', params);
    } else {
      // Other users cannot access enquiries
      return res.status(403).json({ error: 'Access denied' });
    }

    const result = await client.query(query, params);
    console.log(`📊 Provider admin ${decoded.company_id} sees ${result.rows.length} enquiries`);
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
 * /api/assessments (POST => save, GET => fetch)
 **************************************************************************************************************************************************************************/
app.post('/api/assessments', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;

  const { selectedDrugs } = req.body;
  if (!Array.isArray(selectedDrugs) || selectedDrugs.length === 0) {
    return res.status(400).json({ error: 'No selectedDrugs array provided' });
  }
  try {
    const selectedString = selectedDrugs.join(',');
    await client.query(
      'INSERT INTO assessments (selected_drugs, created_date) VALUES ($1, NOW() AT TIME ZONE \'UTC\')',
      [selectedString]
    );
    res.json({ message: 'Assessment saved' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error saving assessment' });
  }
});

app.get('/api/assessments', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;
  
  try {
    // Get all assessment records for the user's referrals
    let query;
    let params;
    
    if (decoded.category === 'admin' && decoded.is_admin && decoded.company_category === 'platform') {
      // Platform admin can see all assessment records
      query = `
                SELECT 
          h.id, 
          h.selected_drugs, 
          h.created_date AS timestamp, 
          h.submitted_date AS submitted_date,
          h.stage,
          h.is_active,
          h.previous_assessment_id,
          h.referral_id,
          r.first_name || ' ' || r.last_name as referral_name,
          u.company as company,
          r.role as role,
          s.name as site,
          r.email as email,
          r.date_of_birth as date_of_birth,
          h.stage AS phase_status,
          h.case_type,
          h.retest_date,
          h.extra_json,
          h.status
        FROM assessments h
        LEFT JOIN referrals r ON r.id = h.referral_id
        LEFT JOIN users u ON u.id = r.referrer_id
        LEFT JOIN sites s ON s.id = r.site_id
        WHERE (r.id IS NULL OR r.is_archived = false)
        ORDER BY h.created_date DESC
      `;
      params = [];
    } else if (decoded.category === 'admin' && decoded.is_admin && (decoded.company_category === 'provider' || !decoded.company_category)) {
      // Provider admin can see assessments for referrals belonging to their client companies
      // If company_category is not in JWT token, we'll determine it from the database
      
      // Always check company category from database to ensure accuracy
      let company_category = decoded.company_category;
      if (!company_category && decoded.company_id) {
        const companyResult = await client.query(
          'SELECT category FROM companies WHERE id = $1',
          [decoded.company_id]
        );
        if (companyResult.rows.length > 0) {
          company_category = companyResult.rows[0].category;
        }
      }
      
      if (company_category !== 'provider') {
        return res.status(403).json({ error: 'Access Denied' });
      }
      
      query = `
        SELECT 
          h.id, 
          h.selected_drugs, 
          h.created_date AS timestamp, 
          h.submitted_date AS submitted_date,
          h.stage,
          h.is_active,
          h.previous_assessment_id,
          h.referral_id,
          r.first_name || ' ' || r.last_name as referral_name,
          u.company as company,
          r.role as role,
          s.name as site,
          r.email as email,
          r.date_of_birth as date_of_birth,
          h.stage AS phase_status,
          h.case_type,
          h.retest_date,
          h.extra_json,
          h.status
        FROM assessments h
        LEFT JOIN referrals r ON r.id = h.referral_id
        LEFT JOIN users u ON u.id = r.referrer_id
        LEFT JOIN sites s ON s.id = r.site_id
        WHERE (r.company_id IN (
          SELECT company_id FROM provider_clients WHERE provider_id = $1
        ) OR r.company_id = $1) AND (r.id IS NULL OR r.is_archived = false)
        ORDER BY h.created_date DESC
      `;
      params = [decoded.company_id];
    } else if (decoded.category === 'referrer') {
      // Referrer can see assessments for referrals belonging to their company
      query = `
        SELECT 
          h.id, 
          h.selected_drugs, 
          h.created_date AS timestamp, 
          h.submitted_date AS submitted_date,
          h.stage,
          h.is_active,
          h.previous_assessment_id,
          h.referral_id,
          r.first_name || ' ' || r.last_name as referral_name,
          u.company as company,
          r.role as role,
          s.name as site,
          r.email as email,
          r.date_of_birth as date_of_birth,
          h.stage AS phase_status,
          h.case_type,
          h.retest_date,
          h.extra_json,
          h.status
        FROM assessments h
        LEFT JOIN referrals r ON r.id = h.referral_id
        LEFT JOIN users u ON u.id = r.referrer_id
        LEFT JOIN sites s ON s.id = r.site_id
        WHERE r.company_id = $1 AND (r.id IS NULL OR r.is_archived = false)
        ORDER BY h.created_date DESC
      `;
      params = [decoded.company_id];
    } else if (decoded.category === 'provider') {
      // Provider can see assessments for referrals belonging to their client companies
      query = `
        SELECT 
          h.id, 
          h.selected_drugs, 
          h.created_date AS timestamp, 
          h.submitted_date AS submitted_date,
          h.stage,
          h.is_active,
          h.previous_assessment_id,
          h.referral_id,
          r.first_name || ' ' || r.last_name as referral_name,
          u.company as company,
          r.role as role,
          s.name as site,
          r.email as email,
          r.date_of_birth as date_of_birth,
          h.stage AS phase_status,
          h.case_type,
          h.retest_date,
          h.extra_json,
          h.status
        FROM assessments h
        LEFT JOIN referrals r ON r.id = h.referral_id
        LEFT JOIN users u ON u.id = r.referrer_id
        LEFT JOIN sites s ON s.id = r.site_id
        WHERE (r.company_id IN (
          SELECT company_id FROM provider_clients WHERE provider_id = $1
        ) OR r.company_id = $1) AND (r.id IS NULL OR r.is_archived = false)
        ORDER BY h.created_date DESC
      `;
      params = [decoded.company_id];
    } else {
      // Default case - user can only see their own assessments
      query = `
        SELECT 
          h.id, 
          h.selected_drugs, 
          h.created_date AS timestamp, 
          h.submitted_date AS submitted_date,
          h.stage,
          h.is_active,
          h.previous_assessment_id,
          NULL as referral_id,
          NULL as referral_name,
          NULL as company,
          NULL as role,
          NULL as site,
          NULL as email,
          NULL as date_of_birth,
          h.stage as phase_status,
          h.case_type,
          h.retest_date,
          h.extra_json,
          h.status
        FROM assessments h
      WHERE h.referral_id IN (SELECT id FROM referrals WHERE referrer_id = $1)
      ORDER BY h.created_date DESC
      `;
      params = [decoded.userId];
    }
    
    const result = await client.query(query, params);
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error fetching assessments' });
  }
});










/**************************************************************************************************************************************************************************
 * /api/assessments/batch
 * Insert multiple assessment rows in a single request
 **************************************************************************************************************************************************************************/
app.post('/api/assessments/batch', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;

  const interactions = req.body;
  if (!Array.isArray(interactions)) {
    return res.status(400).json({ error: 'Expected an array of interactions' });
  }
  try {
    for (const item of interactions) {
      const { selectedDrugs } = item;
      await client.query(
        `INSERT INTO assessments (selected_drugs, created_date) VALUES ($1, NOW() AT TIME ZONE \'UTC\')`,
        [selectedDrugs]
      );
    }
    res.json({ message: 'Batch insert completed' });
  } catch (err) {
    console.error('Error inserting batch assessments:', err);
    res.status(500).json({ error: 'Failed to insert batch assessments' });
  }
});










/**************************************************************************************************************************************************************************
 * /api/user (checks if user is referrer or referral)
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
 * /api/workerAssessments
 * Return list of assessment rows for a worker
 * (dummyUserId = -referralId)
 **************************************************************************************************************************************************************************/
app.get('/api/workerAssessments', async (req, res) => {
  const user = verifyToken(req, res);
  if (!user) return;

  const empId = req.query.empId;
  if (!empId) {
    return res.status(400).json({ error: 'Missing employee (worker) ID (empId)' });
  }

  try {
    const referralRes = await pool.query(
      'SELECT referrer_id FROM referrals WHERE id = $1',
      [empId]
    );

    if (referralRes.rows.length === 0) {
      return res.status(404).json({ error: 'Worker not found' });
    }

    const referrerId = referralRes.rows[0].referrer_id;

    // Allow admins to bypass all checks
    if (user.category === 'admin' && user.is_admin) {
      // proceed
    } else if (user.category === 'referrer') {
      if (employerId !== user.userId) {
        return res.status(403).json({ error: 'Not authorised for this worker' });
      }
    } else if (user.category === 'provider') {
      const clientsResult = await pool.query(
        'SELECT company_id FROM provider_clients WHERE provider_id = $1',
        [user.company_id]
      );
      const clientIds = clientsResult.rows.map(r => r.company_id);

      const referrerResult = await pool.query(
        'SELECT company_id FROM users WHERE id = $1',
        [employerId]
      );
      const referralClientId = referrerResult.rows[0]?.company_id;

      if (!clientIds.includes(referralClientId)) {
        return res.status(403).json({ error: 'Not authorised for this worker' });
      }
    } else {
      return res.status(403).json({ error: 'Access Denied' });
    }


    const referralId = Number(empId);
    const result = await pool.query(
      `SELECT
        id,
        selected_drugs,
        submitted_date as timestamp,
        extra_json,
        status
      FROM assessments
      WHERE referral_id = $1
      ORDER BY submitted_date DESC`,
      [referralId]
    );



    res.json(result.rows);
  } catch (err) {
    console.error('/api/workerAssessments error:', err);
    res.status(500).json({ error: 'Server error fetching worker assessments' });
  }
});










/**************************************************************************************************************************************************************************
 * New Referral Endpoints
 **************************************************************************************************************************************************************************/
app.post('/api/createWorker', async (req, res) => {
  console.log('✅ /api/createWorker called');
  const decoded = verifyToken(req, res);
  if (!decoded) return;

  const {
    firstName,
    lastName,
    email,
    phoneNumber,
    role,
    site,
    dateOfBirth,
    emailWorker,
    smsWorker,
    communicationMethod,
    companyName,
    clientName,
    referrerId,
    ignoreDuplicate
  } = req.body;

  if (!email) return res.status(400).json({ error: 'Missing email' });
  
  // Validate communication method
  const validMethods = ['email', 'sms', 'both'];
  const method = communicationMethod || (emailWorker && smsWorker ? 'both' : (emailWorker ? 'email' : 'sms'));
  if (!validMethods.includes(method)) {
    return res.status(400).json({ error: 'Invalid communication method' });
  }
  
  // Validate phone number if SMS is requested
  if (method === 'sms' || method === 'both') {
    if (!phoneNumber) {
      return res.status(400).json({ error: 'Phone number required for SMS' });
    }
    
    const formattedPhone = formatPhoneNumber(phoneNumber);
    if (!formattedPhone || !validatePhoneNumber(formattedPhone)) {
      return res.status(400).json({ error: 'Invalid phone number format' });
    }
  }

  const normalizedDOB = dateOfBirth ? new Date(dateOfBirth).toISOString().slice(0, 10) : null;

  try {
    let employerId = null; // Will be set based on referrer selection
    let clientId;
    
    // Check for duplicate workers (same first name, last name, and date of birth)
    if (firstName && lastName && normalizedDOB && !ignoreDuplicate) {
      const duplicateCheck = await client.query(`
        SELECT id, first_name, last_name, date_of_birth, email, created_at
        FROM referrals 
        WHERE LOWER(TRIM(first_name)) = LOWER(TRIM($1)) 
        AND LOWER(TRIM(last_name)) = LOWER(TRIM($2)) 
        AND date_of_birth = $3
        AND is_archived IS NOT TRUE
        ORDER BY created_at DESC
        LIMIT 5
      `, [firstName, lastName, normalizedDOB]);
      
      if (duplicateCheck.rows.length > 0) {
        return res.status(409).json({ 
          error: 'DUPLICATE_WORKER_FOUND',
          message: 'A worker with the same name and date of birth already exists.',
          duplicates: duplicateCheck.rows.map(row => ({
            id: row.id,
            name: `${row.first_name} ${row.last_name}`,
            email: row.email,
            dateOfBirth: row.date_of_birth,
            createdAt: row.created_at
          }))
        });
      }
    }
    let referrerCompanyName = null; // Store referrer's company name for email signature

    // Handle referrer selection for non-client users
    if (referrerId && (decoded.category === 'admin' || decoded.category === 'provider')) {
      // Validate that the referrer is accessible to this user
      let referrerQuery;
      let referrerParams;

      if (decoded.category === 'admin' && decoded.is_admin) {
        // Platform admins can select any client referrer
        referrerQuery = `
          SELECT u.id, u.company_id, c.company_name
          FROM users u
          JOIN companies c ON u.company_id = c.id
          WHERE u.id = $1 AND u.category = 'referrer' 
          AND u.is_archived = false AND c.is_archived = false
          AND c.category = 'client'
        `;
        referrerParams = [referrerId];
      } else if (decoded.category === 'provider') {
        // Provider users can only select referrers from their client companies
        referrerQuery = `
          SELECT u.id, u.company_id, c.company_name
          FROM users u
          JOIN companies c ON u.company_id = c.id
          JOIN provider_clients pc ON c.id = pc.company_id
          WHERE u.id = $1 AND u.category = 'referrer' 
          AND u.is_archived = false AND c.is_archived = false
          AND c.category = 'client' AND pc.provider_id = $2
        `;
        referrerParams = [referrerId, decoded.company_id];
      }

      if (referrerQuery) {
        const referrerResult = await client.query(referrerQuery, referrerParams);
        if (referrerResult.rows.length === 0) {
          return res.status(403).json({ error: 'Selected referrer is not accessible' });
        }
        employerId = referrerId;
        clientId = referrerResult.rows[0].company_id;
        referrerCompanyName = referrerResult.rows[0].company_name; // Capture referrer's company name
        console.log(`🔍 [createWorker] Using selected referrer: ${referrerResult.rows[0].company_name} (ID: ${referrerId})`);
        console.log(`🔍 [createWorker] Set clientId to: ${clientId} for company: ${referrerResult.rows[0].company_name}`);
      }
    }

    // Only set clientId if it wasn't already set by referrer selection logic above
    if (!clientId) {
      if (decoded.is_admin && (clientName || companyName)) {
        const companyToUse = clientName || companyName;
        console.log(`🔍 [createWorker] Admin user creating worker for company: ${companyToUse}`);
        const clientResult = await client.query(
          'SELECT id FROM companies WHERE company_name ILIKE $1 AND is_archived = false LIMIT 1',
          [companyToUse]
        );
        if (clientResult.rows.length > 0) {
          clientId = clientResult.rows[0].id;
        } else {
          const insertResult = await client.query(
            'INSERT INTO companies (company_name) VALUES ($1) RETURNING id',
            [companyToUse]
          );
          clientId = insertResult.rows[0].id;
        }
      } else {
        const userResult = await client.query(
          'SELECT company_id FROM users WHERE id = $1',
          [decoded.userId]
        );
        if (userResult.rows.length === 0) {
          return res.status(404).json({ error: 'User not found' });
        }
        clientId = userResult.rows[0].company_id;
      }
    }

    // If no referrer was selected and user is not a client, set referrer to null
    if (!employerId && (decoded.category === 'admin' || decoded.category === 'provider')) {
      employerId = null;
    } else if (!employerId && decoded.category === 'referrer') {
      // For client users, use their own ID as referrer
      employerId = decoded.userId;
    }

    console.log(`🔍 [createReferral] Final values - employerId: ${employerId}, clientId: ${clientId}`);
    
    // Look up site_id if site name is provided
    let siteId = null;
    if (site) {
      const siteResult = await client.query(
        'SELECT id FROM sites WHERE name ILIKE $1 AND company_id = $2 LIMIT 1',
        [site, clientId]
      );
      if (siteResult.rows.length > 0) {
        siteId = siteResult.rows[0].id;
      }
    }

    const existing = await client.query(
      `SELECT id, token FROM referrals
       WHERE referrer_id = $1 AND email ILIKE $2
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
         (referrer_id, token, access_code, first_name, last_name,
          email, phone_number, role, site_id, date_of_birth, company_id, communication_method)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
         RETURNING id`,
        [
          employerId,
          token,
          accessCode,
          firstName || null,
          lastName || null,
          email,
          method === 'sms' || method === 'both' ? formatPhoneNumber(phoneNumber) : null,
          role || null,
          siteId,
          normalizedDOB,
          clientId,
          method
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

    if (method === 'email' && !emailWorker) {
      return res.json({ 
        message: 'Worker created (no communication sent)', 
        token, 
        accessCode
      });
    }

    const FRONTEND = process.env.FRONTEND_URL || 'http://localhost:5173';
    const link = `${FRONTEND}/consent?ref=${token}`;

    // 🔍 Determine the provider of the client
    let providerId = 1;
    let providerName = 'ReadyMedGo';
    console.log(`🔍 [createReferral] Looking up provider for client_id: ${clientId}`);

    const providerRes = await client.query(
      `SELECT pc.provider_id, c.company_name AS provider_name
       FROM provider_clients pc
       JOIN companies c ON pc.provider_id = c.id AND c.is_archived = false
       WHERE pc.company_id = $1
       LIMIT 1`,
      [clientId]
    );

    if (providerRes.rows.length) {
      providerId = providerRes.rows[0].provider_id;
      providerName = providerRes.rows[0].provider_name;
      console.log(`🔍 [createReferral] Found provider: ${providerName} (id: ${providerId})`);
    } else {
      console.log(`⚠️ [createReferral] No provider found for client_id: ${clientId}, using default`);
    }

    // Handle email sending
    let emailSent = false;
    if (method === 'email' || method === 'both') {
      try {
        const transporter = await getSmtpTransporter(providerId, client, true);
        if (transporter) {
          const fromAddress = await getFromEmailAddress(providerId, client);
          console.log(`📧 [createReferral] Using from address: ${fromAddress}`);

          await transporter.sendMail({
            from: fromAddress,
            to: email,
            subject: 'Your Medication Assessment Tool Link',
            html: `
              <p>Hello ${firstName || ''},</p>
              <p>You've been invited to use a medication assessment tool.</p>
              <div style="text-align: left; margin: 30px 0;">
                <a href="${link}" style="display: inline-block; background-color: #007bff; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; font-weight: bold;">Click Here to Start Assessment</a>
              </div>
              ${accessCode ? `<p>Alternatively, visit the homepage and enter this code:</p>
              <p style="font-size: 1.5em; font-weight: bold;">${accessCode}</p>` : ''}
              <p>Thanks,</p>
              <p>The ${referrerCompanyName || providerName} Team</p>
            `
          });
          emailSent = true;
          console.log(`✅ [createWorker] Email sent successfully`);
        } else {
          console.log(`⚠️ [createWorker] Email not configured for this provider`);
        }
      } catch (emailError) {
        console.error(`❌ [createWorker] Email sending failed:`, emailError.message);
      }
    }

    // Handle SMS sending
    let smsSent = false;
    if (method === 'sms' || method === 'both') {
      try {
        const smsConfig = await getSmsConfig(clientId, client);
        if (smsConfig) {
          const smsMessage = createWorkerSmsMessage(
            firstName, 
            link, 
            accessCode, 
            referrerCompanyName || providerName
          );
          
          const smsResult = await sendSms(formatPhoneNumber(phoneNumber), smsMessage, smsConfig);
          if (smsResult.success) {
            smsSent = true;
            console.log(`✅ [createWorker] SMS sent successfully: ${smsResult.messageId}`);
          } else {
            console.error(`❌ [createWorker] SMS sending failed:`, smsResult.error);
          }
        } else {
          console.log(`⚠️ [createWorker] SMS not configured for this company`);
        }
      } catch (smsError) {
        console.error(`❌ [createWorker] SMS sending failed:`, smsError.message);
      }
    }

    // Determine response message based on what was sent
    let responseMessage = 'Worker created';
    if (emailSent && smsSent) {
      responseMessage = 'Worker created and sent via email and SMS';
    } else if (emailSent) {
      responseMessage = 'Worker created and sent via email';
    } else if (smsSent) {
      responseMessage = 'Worker created and sent via SMS';
    } else {
      responseMessage = 'Worker created (communication not sent - check configuration)';
    }

    res.json({ 
      message: responseMessage, 
      token, 
      accessCode,
      emailSent,
      smsSent
    });
  } catch (err) {
    console.error('/api/createWorker error:', err);
    res.status(500).json({ error: 'Server error creating/refetching worker' });
  }
});









/**************************************************************************************************************************************************************************
 * resendWorkerLink
 **************************************************************************************************************************************************************************/
app.post('/api/resendWorkerLink', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;

  const { 
    workerId, 
    emailWorker = true, 
    smsWorker = false, 
    phoneNumber 
  } = req.body;
  
  if (!workerId) return res.status(400).json({ error: 'Missing worker ID' });

  // Validate communication method
  const validMethods = ['email', 'sms', 'both'];
  const method = emailWorker && smsWorker ? 'both' : (emailWorker ? 'email' : 'sms');
  if (!validMethods.includes(method)) {
    return res.status(400).json({ error: 'Invalid communication method' });
  }
  
  // Validate phone number if SMS is requested
  if (method === 'sms' || method === 'both') {
    if (!phoneNumber) {
      return res.status(400).json({ error: 'Phone number required for SMS' });
    }
    
    const formattedPhone = formatPhoneNumber(phoneNumber);
    if (!formattedPhone || !validatePhoneNumber(formattedPhone)) {
      return res.status(400).json({ error: 'Invalid phone number format' });
    }
  }

  try {
    let referral;

    if (decoded.is_admin && decoded.company_category === 'platform') {
      // Platform admins can resend any referral
      const result = await client.query(`
        SELECT r.*, u.company_id
        FROM referrals r
        LEFT JOIN users u ON r.referrer_id = u.id
        WHERE r.id = $1
      `, [workerId]);

      if (!result.rows.length) return res.status(404).json({ error: 'Worker not found' });
      referral = result.rows[0];

    } else if (decoded.is_admin && decoded.company_category === 'provider') {
      // Provider admins can resend workers from any company they're linked to
      const result = await client.query(`
        SELECT r.*, u.company_id
        FROM referrals r
        LEFT JOIN users u ON r.referrer_id = u.id
        JOIN provider_clients pc ON pc.company_id = r.company_id
        WHERE r.id = $1 AND pc.provider_id = $2
      `, [workerId, decoded.company_id]);

      if (!result.rows.length) return res.status(404).json({ error: 'Worker not found or not under your clients' });
      referral = result.rows[0];

    } else {
      // Regular referrers can resend workers they created OR workers from their company
      const result = await client.query(`
        SELECT r.*, u.company_id
        FROM referrals r
        LEFT JOIN users u ON r.referrer_id = u.id
        WHERE r.id = $1 AND (
          r.referrer_id = $2 OR 
          r.company_id = $3
        )
      `, [workerId, decoded.userId, decoded.company_id]);

      if (!result.rows.length) return res.status(404).json({ error: 'Worker not found' });
      referral = result.rows[0];
    }

    const accessCode = Math.floor(100000 + Math.random() * 900000).toString();

    await client.query(`
      UPDATE referrals SET access_code = $1, can_submit = true WHERE id = $2
    `, [accessCode, workerId]);

    const FRONTEND = process.env.FRONTEND_URL || 'http://localhost:5173';
    const link = `${FRONTEND}/consent?ref=${referral.token}`;

    // Lookup provider_id via provider_clients (or fallback to ReadyMedGo)
    let providerId = 1;
    let providerName = 'ReadyMedGo';

    const providerRes = await client.query(`
      SELECT pc.provider_id, c.company_name AS provider_name
      FROM provider_clients pc
      JOIN companies c ON pc.provider_id = c.id AND c.is_archived = false
      WHERE pc.company_id = $1
      LIMIT 1
    `, [referral.company_id]);

    if (providerRes.rows.length) {
      providerId = providerRes.rows[0].provider_id;
      providerName = providerRes.rows[0].provider_name;
    }

    // Handle email sending
    let emailSent = false;
    if (method === 'email' || method === 'both') {
      try {
        const transporter = await getSmtpTransporter(providerId, client, true);
        if (transporter) {
          const fromAddress = await getFromEmailAddress(providerId, client);
          console.log(`📧 [resendWorkerLink] Using from address: ${fromAddress}`);

          await transporter.sendMail({
            from: fromAddress,
            to: referral.email,
            subject: 'Your ReadyMedGo Tool Link',
            html: `
              <p>Hello ${referral.first_name || ''},</p>
              <p>You've been invited to use a medication assessment tool.</p>
              <div style="text-align: left; margin: 30px 0;">
                <a href="${link}" style="display: inline-block; background-color: #007bff; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; font-weight: bold;">Click Here to Start Assessment</a>
              </div>
              <p>Alternatively, visit the homepage and enter this code:</p>
              <p style="font-size: 1.5em; font-weight: bold;">${accessCode}</p>
              <p>Thanks,</p>
              <p>The ${providerName} Team</p>
            `
          });
          emailSent = true;
          console.log(`✅ [resendWorkerLink] Email sent successfully`);
        } else {
          console.log(`⚠️ [resendWorkerLink] Email not configured for this provider`);
        }
      } catch (emailError) {
        console.error(`❌ [resendWorkerLink] Email sending failed:`, emailError.message);
      }
    }

    // Handle SMS sending
    let smsSent = false;
    if (method === 'sms' || method === 'both') {
      try {
        const smsConfig = await getSmsConfig(referral.company_id, client);
        if (smsConfig) {
          const smsMessage = createWorkerSmsMessage(
            referral.first_name, 
            link, 
            accessCode, 
            providerName
          );
          
          const smsResult = await sendSms(formatPhoneNumber(phoneNumber), smsMessage, smsConfig);
          if (smsResult.success) {
            smsSent = true;
            console.log(`✅ [resendWorkerLink] SMS sent successfully: ${smsResult.messageId}`);
          } else {
            console.error(`❌ [resendWorkerLink] SMS sending failed:`, smsResult.error);
          }
        } else {
          console.log(`⚠️ [resendWorkerLink] SMS not configured for this company`);
        }
      } catch (smsError) {
        console.error(`❌ [resendWorkerLink] SMS sending failed:`, smsError.message);
      }
    }

    await logAudit(client, {
      userId: decoded.userId,
      action: 'resend_worker_link',
      targetTable: 'referrals',
      targetId: workerId,
      metadata: {
        email: referral.email,
        phoneNumber: method === 'sms' || method === 'both' ? formatPhoneNumber(phoneNumber) : null,
        accessCode,
        firstName: referral.first_name,
        lastName: referral.last_name,
        role: referral.role,
        method,
        emailSent,
        smsSent
      }
    });

    // Determine response message based on what was sent
    let responseMessage = 'Worker link resent';
    if (emailSent && smsSent) {
      responseMessage = 'Worker link resent via email and SMS';
    } else if (emailSent) {
      responseMessage = 'Worker link resent via email';
    } else if (smsSent) {
      responseMessage = 'Worker link resent via SMS';
    } else {
      responseMessage = 'Worker link resent (communication not sent - check configuration)';
    }

    res.json({ 
      message: responseMessage, 
      accessCode,
      emailSent,
      smsSent
    });

  } catch (err) {
    console.error('/api/resendWorkerLink error:', err);
    res.status(500).json({ error: 'Server error resending worker link' });
  }
});












/**************************************************************************************************************************************************************************
 * /api/workerSubmit
 ***************************************************
   – Called by the Tool page's "Submit" button when a worker link is in use
   – We now get ONE "submission" object that already contains the
     final severity level (None/Minor/Moderate/Major).  No more array.
*/
app.post('/api/workerSubmit', async (req, res) => {
  const { token, submission } = req.body;
  if (!token || !submission) {
    return res.status(400).json({ error: 'Missing token or submission' });
  }

  try {
    const { rows } = await client.query(
      `SELECT id, can_submit FROM referrals WHERE token = $1`,
      [token]
    );
    if (!rows.length) return res.status(404).json({ error: 'Invalid worker token' });

    const referral = rows[0];
    if (!referral.can_submit) {
      return res.status(403).json({ error: 'This worker has already been used' });
    }

    // Get the current active assessment record for this referral
    const assessmentResult = await client.query(
      `SELECT id FROM assessments WHERE referral_id = $1 AND is_active = true`,
      [referral.id]
    );

    if (assessmentResult.rows.length === 0) {
      return res.status(400).json({ error: 'No active case found for this worker' });
    }

    const assessmentId = assessmentResult.rows[0].id;

    // Use the new complete_case function to update the case and referral
    await client.query(
      `SELECT complete_case($1, $2, $3)`,
      [assessmentId, submission.severity, JSON.stringify(submission)]
    );

    // Check if an approval was created and send notifications
    try {
      const approvalResult = await client.query(
        `SELECT a.id, a.referral_id 
         FROM approvals a 
         WHERE a.referral_id = $1 
         AND a.created_date >= NOW() AT TIME ZONE \'UTC\' - INTERVAL '1 minute'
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
    console.error('/api/workerSubmit error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});










/**************************************************************************************************************************************************************************
 * /api/referrers - Get available referrers based on user type
 **************************************************************************************************************************************************************************/
app.get('/api/referrers', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;

  try {
    let query;
    let params;
    const companyFilter = req.query.company;

    if (decoded.category === 'admin' && decoded.is_admin && decoded.company_category === 'platform') {
      // Platform admins can see all client referrers, optionally filtered by company
      if (companyFilter) {
        query = `
          SELECT u.id, u.first_name, u.last_name, u.email, c.company_name
          FROM users u
          JOIN companies c ON u.company_id = c.id
          WHERE u.category = 'referrer' 
          AND u.is_archived = false 
          AND c.is_archived = false
          AND c.category = 'client'
          AND c.company_name ILIKE $1
          ORDER BY c.company_name, u.first_name, u.last_name
        `;
        params = [`%${companyFilter}%`];
      } else {
        query = `
          SELECT u.id, u.first_name, u.last_name, u.email, c.company_name
          FROM users u
          JOIN companies c ON u.company_id = c.id
          WHERE u.category = 'referrer' 
          AND u.is_archived = false 
          AND c.is_archived = false
          AND c.category = 'client'
          ORDER BY c.company_name, u.first_name, u.last_name
        `;
        params = [];
      }
    } else if (decoded.category === 'admin' && decoded.is_admin && decoded.company_category === 'provider') {
      // Provider admins can see referrers from their client companies, optionally filtered by company
      if (companyFilter) {
        query = `
          SELECT u.id, u.first_name, u.last_name, u.email, c.company_name
          FROM users u
          JOIN companies c ON u.company_id = c.id
          JOIN provider_clients pc ON c.id = pc.company_id
          WHERE u.category = 'referrer' 
          AND u.is_archived = false 
          AND c.is_archived = false
          AND c.category = 'client'
          AND pc.provider_id = $1
          AND c.company_name ILIKE $2
          ORDER BY c.company_name, u.first_name, u.last_name
        `;
        params = [decoded.company_id, `%${companyFilter}%`];
      } else {
        query = `
          SELECT u.id, u.first_name, u.last_name, u.email, c.company_name
          FROM users u
          JOIN companies c ON u.company_id = c.id
          JOIN provider_clients pc ON c.id = pc.company_id
          WHERE u.category = 'referrer' 
          AND u.is_archived = false 
          AND c.is_archived = false
          AND c.category = 'client'
          AND pc.provider_id = $1
          ORDER BY c.company_name, u.first_name, u.last_name
        `;
        params = [decoded.company_id];
      }
    } else if (decoded.category === 'provider') {
      // Provider users can only see referrers from their client companies, optionally filtered by company
      if (companyFilter) {
        query = `
          SELECT u.id, u.first_name, u.last_name, u.email, c.company_name
          FROM users u
          JOIN companies c ON u.company_id = c.id
          JOIN provider_clients pc ON c.id = pc.company_id
          WHERE u.category = 'referrer' 
          AND u.is_archived = false 
          AND c.is_archived = false
          AND c.category = 'client'
          AND pc.provider_id = $1
          AND c.company_name ILIKE $2
          ORDER BY c.company_name, u.first_name, u.last_name
        `;
        params = [decoded.company_id, `%${companyFilter}%`];
      } else {
        query = `
          SELECT u.id, u.first_name, u.last_name, u.email, c.company_name
          FROM users u
          JOIN companies c ON u.company_id = c.id
          JOIN provider_clients pc ON c.id = pc.company_id
          WHERE u.category = 'referrer' 
          AND u.is_archived = false 
          AND c.is_archived = false
          AND c.category = 'client'
          AND pc.provider_id = $1
          ORDER BY c.company_name, u.first_name, u.last_name
        `;
        params = [decoded.company_id];
      }
    } else {
      // Client users cannot select referrers - they are the referrer
      return res.json([]);
    }

    const result = await client.query(query, params);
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
  
  const user = verifyToken(req, res);
  if (!user) return;

  // Fallback: If company_category is missing from JWT, get it from database
  let company_category = user.company_category;
  if (!company_category && user.company_id) {
    try {
      const companyRes = await client.query(
        'SELECT category FROM companies WHERE id = $1',
        [user.company_id]
      );
      if (companyRes.rows.length > 0) {
        company_category = companyRes.rows[0].category;
      }
    } catch (err) {
      console.error('Error fetching company category:', err);
    }
  }

  try {
    let whereClause = 'WHERE c.is_archived IS NOT TRUE';
    let queryParams = [];

    // Apply user-based filtering
    if (user.category === 'referrer') {
      // Referrers can only see their own company
      whereClause += ' AND c.id = $1';
      queryParams.push(user.company_id);
    } else if (user.category === 'provider') {
      // Providers can see their own company + client companies linked through provider_clients
      const clientIdsResult = await client.query(
        'SELECT company_id FROM provider_clients WHERE provider_id = $1',
        [user.company_id]
      );
      const clientIds = clientIdsResult.rows.map(r => r.company_id);
      const allCompanyIds = [...clientIds, user.company_id];
      
      whereClause += ' AND c.id = ANY($1)';
      queryParams.push(allCompanyIds);
    } else if (user.category === 'admin' && user.is_admin && company_category === 'provider') {
      // Provider admins can see their own company + client companies linked through provider_clients
      const clientIdsResult = await client.query(
        'SELECT company_id FROM provider_clients WHERE provider_id = $1',
        [user.company_id]
      );
      const clientIds = clientIdsResult.rows.map(r => r.company_id);
      const allCompanyIds = [...clientIds, user.company_id];
      
      whereClause += ' AND c.id = ANY($1)';
      queryParams.push(allCompanyIds);
    } else if (user.category === 'admin' && user.is_admin && company_category === 'platform') {
      // Platform admins can see all companies - no additional filtering needed
    } else {
      return res.status(403).json({ error: 'Access Denied' });
    }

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
        c.send_report_to_referral AS send_report_to_worker,
        COALESCE(usage_stats.usage, 0)::int AS usage,
        COALESCE(user_stats.user_count, 0)::int AS user_count,
        COALESCE(referral_stats.referral_count, 0)::int AS referral_count
      FROM companies c
      LEFT JOIN companies parent ON c.parent_company_id = parent.id
      LEFT JOIN (
        SELECT 
          u.company_id,
          COUNT(DISTINCT u.id) AS user_count
        FROM users u 
        WHERE u.is_archived IS NOT TRUE
        GROUP BY u.company_id
      ) user_stats ON user_stats.company_id = c.id
      LEFT JOIN (
        SELECT 
          r.company_id,
          COUNT(DISTINCT r.id) AS referral_count
        FROM referrals r 
        WHERE r.is_archived IS NOT TRUE
        GROUP BY r.company_id
      ) referral_stats ON referral_stats.company_id = c.id
      LEFT JOIN (
        SELECT 
          r.company_id,
          COUNT(DISTINCT h.id) AS usage
        FROM referrals r
        LEFT JOIN assessments h ON h.referral_id = r.id
        WHERE r.is_archived IS NOT TRUE
          AND h.submitted_date IS NOT NULL
        GROUP BY r.company_id
      ) usage_stats ON usage_stats.company_id = c.id
      ${whereClause}
      ORDER BY c.company_name;
    `, queryParams);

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

  const { oldName, newName, parentCompanyId, approvalRequiredForRetest, approvalRequiredForConsult, sendReportToReferral, sendReportToWorker, accessCodePrefix } = req.body;
  // Support both sendReportToReferral and sendReportToWorker (same thing, just different naming)
  const finalSendReport = sendReportToWorker !== undefined ? sendReportToWorker : sendReportToReferral;
  if (!oldName || !newName) return res.status(400).json({ error: 'Missing fields' });

  try {
    // Get the company being updated
    const companyResult = await client.query(
      'SELECT id, category FROM companies WHERE company_name = $1',
      [oldName]
    );
    
    if (companyResult.rows.length === 0) {
      return res.status(404).json({ error: 'Company not found' });
    }
    
    const company = companyResult.rows[0];
    
    // Validate parent company if provided
    if (parentCompanyId) {
      // Platform and provider companies cannot have parent companies
      if (company.category === 'platform' || company.category === 'provider') {
        return res.status(400).json({ error: 'Platform and provider companies cannot have parent companies' });
      }
      
      // Check if parent company exists and is a client company
      const parentResult = await client.query(
        'SELECT id, category, company_name FROM companies WHERE id = $1',
        [parentCompanyId]
      );
      
      if (parentResult.rows.length === 0) {
        return res.status(400).json({ error: 'Parent company not found' });
      }
      
      const parentCompany = parentResult.rows[0];
      
      // Only client companies can be parent companies
      if (parentCompany.category !== 'client') {
        return res.status(400).json({ error: 'Only client companies can be set as parent companies' });
      }
      
      // Prevent circular reference - company cannot be its own parent
      if (parentCompany.id === company.id) {
        return res.status(400).json({ error: 'A company cannot be its own parent' });
      }
      
      // Simple check: prevent direct circular reference (child becomes parent)
      // Skip expensive recursive check that can timeout in Azure
      if (parentCompany.parent_company_id === company.id) {
        return res.status(400).json({ error: 'Cannot set parent company: would create circular reference' });
      }
    }

    // Generate access code if prefix is provided
    let finalAccessCode = undefined; // Use undefined to indicate no change
    if (accessCodePrefix !== undefined && accessCodePrefix !== null) {
      // Only client companies can have access codes
      if (company.category !== 'client') {
        return res.status(400).json({ error: 'Only client companies can have access codes' });
      }
      
      // Generate unique access code with prefix
      if (accessCodePrefix.trim()) {
        // Use a larger random number range to reduce collision probability
        const accessCode = `${accessCodePrefix.trim().toUpperCase().replace(/\s/g, '')}-${Math.floor(10000 + Math.random() * 90000)}`;
        
        // Single check for existing code (much faster than loop)
        const existingCode = await client.query(
          'SELECT id FROM companies WHERE access_code = $1 AND id != $2',
          [accessCode, company.id]
        );
        
        if (existingCode.rows.length > 0) {
          // Very rare collision - just append timestamp
          finalAccessCode = `${accessCode}-${Date.now() % 10000}`;
        } else {
          finalAccessCode = accessCode;
        }
      } else {
        // If prefix is empty string, set access code to null (remove it)
        finalAccessCode = null;
      }
    }

    // Update companies table - conditionally update access_code
    console.log('📝 [updateCompany] Updating company:', { oldName, newName, parentCompanyId, finalSendReport, finalAccessCode });
    
    if (finalAccessCode !== undefined) {
      const updateResult = await client.query(
        'UPDATE companies SET company_name = $1, parent_company_id = $2, approval_required_for_retest = $3, approval_required_for_consult = $4, send_report_to_referral = $5, access_code = $6 WHERE company_name = $7 RETURNING id', 
        [newName, parentCompanyId || null, approvalRequiredForRetest || false, approvalRequiredForConsult || false, finalSendReport === true, finalAccessCode, oldName]
      );
      console.log('✅ [updateCompany] Update completed, rows affected:', updateResult.rowCount);
    } else {
      const updateResult = await client.query(
        'UPDATE companies SET company_name = $1, parent_company_id = $2, approval_required_for_retest = $3, approval_required_for_consult = $4, send_report_to_referral = $5 WHERE company_name = $6 RETURNING id', 
        [newName, parentCompanyId || null, approvalRequiredForRetest || false, approvalRequiredForConsult || false, finalSendReport === true, oldName]
      );
      console.log('✅ [updateCompany] Update completed, rows affected:', updateResult.rowCount);
    }

    try {
      await logAudit(client, {
        userId: decoded.userId,
        action: 'update_company',
        targetTable: 'companies',
        targetId: company.id
      });
    } catch (auditErr) {
      console.error('⚠️ [updateCompany] Audit logging failed (non-critical):', auditErr);
      // Don't fail the request if audit logging fails
    }

    const response = { 
      ok: true, 
      message: 'Company updated successfully'
    };
    
    // Only include access_code in response if it was updated
    if (finalAccessCode !== undefined) {
      response.access_code = finalAccessCode;
    }
    
    res.json(response);
  } catch (err) {
    console.error('❌ /api/updateCompany error:', err);
    console.error('❌ Error details:', {
      message: err.message,
      stack: err.stack,
      code: err.code,
      detail: err.detail
    });
    res.status(500).json({ error: 'Server error updating company: ' + err.message });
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
      'SELECT id FROM companies WHERE company_name = $1 AND is_archived = false',
      [companyParam]
    );
    if (clientRes.rows.length === 0) {
      return res.status(404).json({ error: 'Company not found' });
    }
    const targetClientId = clientRes.rows[0].id;

    const accessCheck = await pool.query(
      'SELECT 1 FROM provider_clients WHERE provider_id = $1 AND company_id = $2',
      [user.company_id, targetClientId]
    );
    if (accessCheck.rows.length === 0) {
      return res.status(403).json({ error: 'Not authorized to access this company' });
    }

    const usersRes = await pool.query(
      `SELECT id, first_name, last_name, role, email, category, created_at
       FROM users
       WHERE is_admin = false AND company_id = $1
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

    // 🔍 Look up company_id from user if provided
    let clientId = null;
    if (submitted_by) {
      const userRes = await client.query(
        'SELECT company_id FROM users WHERE id = $1',
        [submitted_by]
      );
      if (userRes.rows.length) {
        clientId = userRes.rows[0].company_id;
      }
    }



    // ✉️ Use unified SMTP configuration with fallback
    let transporter;
    try {
      if (clientId) {
        // Use the unified getSmtpTransporter function with fallback enabled
        transporter = await getSmtpTransporter(clientId, client, true);
      } else {
        // Fallback to default if no clientId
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

    // Get the from address using the helper function
    const fromAddress = await getFromEmailAddress(clientId, client);
    console.log(`📧 [adminAlert] Using from address: ${fromAddress}`);
    
    await transporter.sendMail({
      from: fromAddress,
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
 * /api/sendReport  (docx merge + email + assessments)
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
      workerToken,
      referralId: rawReferralId
    } = req.body;
    
    console.log('🔍 sendReport authentication debug:', {
      hasToken: !!token,
      hasReferralToken: !!referralToken,
      hasWorkerToken: !!workerToken,
      hasRawReferralId: !!rawReferralId
    });

    const levelValues = pickedDrugs && pickedDrugs.length > 0 ? pickedDrugs.map(d => Number(d.level_value)).filter(n => !isNaN(n)) : [];
    const hadSymptoms = responses && Object.values(responses).includes('Yes');
    // Only consider recent use for drugs with level_value > 0
    const anyRecent = pickedDrugs && pickedDrugs.length > 0 ? pickedDrugs.some(d => Number(d.level_value) > 0 && d.recentUse) : false;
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
    let referrerEmail = null;

    try {
      if (token) {
        const d = jwt.verify(token, JWT_SECRET);
        userId = d.userId;
        const u = await client.query(
          `SELECT u.email, u.first_name, u.last_name, u.date_of_birth, u.role, u.site_id, u.company, u.company_id, s.name as site_name
           FROM users u
           LEFT JOIN sites s ON u.site_id = s.id
           WHERE u.id = $1`, [userId]
        );
        if (!u.rows.length) return res.status(404).json({ error: 'User not found' });
        ({ email, first_name, last_name, date_of_birth, role, site_id, company, company_id: clientId, site_name } = u.rows[0]);
        site = site_name || site_id; // Use site name if available, otherwise fallback to site_id
      }

      if (referralToken) {
        const r = await client.query(
          `SELECT r.id, r.first_name, r.last_name, r.date_of_birth, r.role, r.site_id, r.referrer_id, r.email as referral_email, s.name as site_name
           FROM referrals r 
           LEFT JOIN sites s ON r.site_id = s.id 
           WHERE r.token = $1`, [referralToken]
        );
        if (!r.rows.length) return res.status(404).json({ error: 'Worker not found' });

        referralId = r.rows[0].id;
        
        // Debug: log what we got from the database
        console.log('🔍 Worker data from DB:', r.rows[0]);
        
        // Destructure with fallbacks to prevent errors
        first_name = r.rows[0].first_name;
        last_name = r.rows[0].last_name;
        date_of_birth = r.rows[0].date_of_birth;
        role = r.rows[0].role;
        site = r.rows[0].site_name || r.rows[0].site_id; // Use site name if available, otherwise fallback to site_id
        const referral_email = r.rows[0].referral_email; // Get email directly
        
        console.log('🔍 Extracted worker_email:', referral_email);

        // Store worker's email separately - this is who should receive the report
        const referralEmail = referral_email;
        console.log('🔍 Stored referralEmail for report sending:', referralEmail);
        
        const emp = await client.query(
          `SELECT email as referrer_email_from_users, company, company_id, first_name, last_name
           FROM users WHERE id = $1`, [r.rows[0].referrer_id]
        );
        if (emp.rows.length) {
          ({ company, company_id: clientId } = emp.rows[0]);
          referrer = `${emp.rows[0].first_name} ${emp.rows[0].last_name}`.trim();
          
          // Store referrer's email for later use in sending referrer copy
          referrerEmail = emp.rows[0].referrer_email_from_users;
          console.log('🔍 Stored referrerEmail for referrer copy:', referrerEmail);
        }
        
        // Set email to worker's email for the main email send
        // CRITICAL FIX: Always use referral's email, do NOT fallback to referrer's email
        email = referralEmail;  // This should be the worker's email from referrals.email field
        console.log('🔍 Final email variable set to worker email:', email);
        console.log('🔍 Referrer email (for copy only):', referrerEmail);
        
        if (!referralEmail) {
          console.warn('⚠️ WARNING: Worker has no email address in referrals table! Referral ID:', referralId);
          console.warn('⚠️ Report will only be sent to referrer, not to worker');
        }
      }

      if (workerToken) {
        const r = await client.query(
          `SELECT r.id, r.first_name, r.last_name, r.date_of_birth, r.role, r.site_id, r.referrer_id, r.email as referral_email, s.name as site_name
           FROM referrals r 
           LEFT JOIN sites s ON r.site_id = s.id 
           WHERE r.token = $1`, [workerToken]
        );
        if (!r.rows.length) return res.status(404).json({ error: 'Worker not found' });

        referralId = r.rows[0].id;
        
        // Debug: log what we got from the database
        console.log('🔍 Worker data from DB:', r.rows[0]);
        
        // Destructure with fallbacks to prevent errors
        first_name = r.rows[0].first_name;
        last_name = r.rows[0].last_name;
        date_of_birth = r.rows[0].date_of_birth;
        role = r.rows[0].role;
        site = r.rows[0].site_name || r.rows[0].site_id; // Use site name if available, otherwise fallback to site_id
        const referral_email = r.rows[0].referral_email; // Get email directly
        
        console.log('🔍 Extracted worker_email:', referral_email);

        // Store worker's email separately - this is who should receive the report
        const referralEmail = referral_email;
        console.log('🔍 Stored referralEmail for report sending:', referralEmail);
        
        const emp = await client.query(
          `SELECT email as referrer_email_from_users, company, company_id, first_name, last_name
           FROM users WHERE id = $1`, [r.rows[0].referrer_id]
        );
        if (emp.rows.length) {
          ({ company, company_id: clientId } = emp.rows[0]);
          referrer = `${emp.rows[0].first_name} ${emp.rows[0].last_name}`.trim();
          
          // Store referrer's email for later use in sending referrer copy
          referrerEmail = emp.rows[0].referrer_email_from_users;
          console.log('🔍 Stored referrerEmail for referrer copy:', referrerEmail);
        }
        
        // Set email to worker's email for the main email send
        // CRITICAL FIX: Always use referral's email, do NOT fallback to referrer's email
        email = referralEmail;  // This should be the worker's email from referrals.email field
        console.log('🔍 Final email variable set to worker email:', email);
        console.log('🔍 Referrer email (for copy only):', referrerEmail);
        
        if (!referralEmail) {
          console.warn('⚠️ WARNING: Worker has no email address in referrals table! Referral ID:', referralId);
          console.warn('⚠️ Report will only be sent to referrer, not to worker');
        }
      }

      // Handle rawReferralId case - fetch referral data if not already fetched
      if (!referralId && rawReferralId) {
        referralId = rawReferralId;
        
        // Fetch referral data if email is not yet set
        if (!email) {
          const r = await client.query(
            `SELECT r.id, r.first_name, r.last_name, r.date_of_birth, r.role, r.site_id, r.referrer_id, r.email as referral_email, r.company_id, s.name as site_name
             FROM referrals r 
             LEFT JOIN sites s ON r.site_id = s.id 
             WHERE r.id = $1`, [rawReferralId]
          );
          
          if (r.rows.length) {
            referralId = r.rows[0].id;
            first_name = r.rows[0].first_name;
            last_name = r.rows[0].last_name;
            date_of_birth = r.rows[0].date_of_birth;
            role = r.rows[0].role;
            site = r.rows[0].site_name || r.rows[0].site_id;
            clientId = r.rows[0].company_id;
            const referral_email = r.rows[0].referral_email;
            
            console.log('🔍 [rawReferralId] Extracted worker_email:', referral_email);
            
            // Get referrer info
            const emp = await client.query(
              `SELECT email as referrer_email_from_users, company, company_id, first_name, last_name
               FROM users WHERE id = $1`, [r.rows[0].referrer_id]
            );
            if (emp.rows.length) {
              ({ company, company_id: clientId } = emp.rows[0]);
              referrer = `${emp.rows[0].first_name} ${emp.rows[0].last_name}`.trim();
              referrerEmail = emp.rows[0].referrer_email_from_users;
              console.log('🔍 [rawReferralId] Stored referrerEmail for referrer copy:', referrerEmail);
            }
            
            // Set email to worker's email
            email = referral_email;
            console.log('🔍 [rawReferralId] Final email variable set to worker email:', email);
            console.log('🔍 [rawReferralId] Referrer email (for copy only):', referrerEmail);
            
            if (!referral_email) {
              console.warn('⚠️ WARNING: Worker has no email address in referrals table! Referral ID:', referralId);
              console.warn('⚠️ Report will only be sent to referrer, not to worker');
            }
          }
        }
      }
      
      // Allow submission to proceed even if worker has no email - will skip worker email send
      if (!email && !token && !referralToken && !workerToken && !referralId) {
        return res.status(401).json({ error: 'Unauthorized' });
      }

      const providerRes = await client.query(`
        SELECT pc.provider_id, c.company_name AS provider_name
        FROM provider_clients pc
        JOIN companies c ON pc.provider_id = c.id AND c.is_archived = false
        WHERE pc.company_id = $1 LIMIT 1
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
          `SELECT logo_url FROM provider_logos WHERE company_id = $1 LIMIT 1`, [providerId]
        );
        if (logoRes.rows[0]?.logo_url) {
          const logoUrl = logoRes.rows[0].logo_url;
          // Handle both absolute and relative paths
          if (logoUrl.startsWith('/')) {
            logoPath = path.join(__dirname, logoUrl.slice(1));
          } else {
            logoPath = path.join(__dirname, logoUrl);
          }
        }
      }
      
      // If no logo found by providerId, try by clientId
      if (!logoPath) {
        logoRes = await client.query(
          `SELECT logo_url FROM provider_logos WHERE company_id = $1 LIMIT 1`, [clientId]
        );
        if (logoRes.rows[0]?.logo_url) {
          const logoUrl = logoRes.rows[0].logo_url;
          // Handle both absolute and relative paths
          if (logoUrl.startsWith('/')) {
            logoPath = path.join(__dirname, logoUrl.slice(1));
          } else {
            logoPath = path.join(__dirname, logoUrl);
          }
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
          getImage: (tagValue, tagName) => {
            console.log('🔍 Image module getImage called with tagValue:', tagValue, 'tagName:', tagName);
            // Return the image buffer for any image-related tag
            if (tagName === 'image' || tagName === 'logo' || tagValue === 'image' || tagValue === 'logo') {
              console.log('✅ Returning image for tag:', tagName, 'value:', tagValue);
              // tagValue should be the logo path, but we'll use the stored logoPath for safety
              const imageBuffer = fs.readFileSync(logoPath);
              console.log('📊 Image buffer size:', imageBuffer.length, 'bytes');
              return imageBuffer;
            }
            console.log('❌ No image returned for tag:', tagName, 'value:', tagValue);
            return null;
          },
          getSize: (img, tagValue, tagName) => {
            console.log('🔍 Image module getSize called with tagValue:', tagValue, 'tagName:', tagName);
            // Return size for any image-related tag
            if (tagName === 'image' || tagName === 'logo' || tagValue === 'image' || tagValue === 'logo') {
              console.log('✅ Returning size for tag:', tagName, 'value:', tagValue);
              return [113, 38];
            }
            console.log('❌ No size returned for tag:', tagName, 'value:', tagValue);
            return null;
          },
          fileType: mime.lookup(logoPath) || 'image/png'
        };
        
        console.log('🔍 Image module configuration:', {
          centered: imageOpts.centered,
          fileType: imageOpts.fileType,
          logoPath: logoPath,
          logoExists: fs.existsSync(logoPath)
        });
        
        console.log('🔍 Image module options:', {
          centered: imageOpts.centered,
          fileType: imageOpts.fileType,
          logoPath: logoPath,
          logoExists: fs.existsSync(logoPath)
        });
        console.log('🔍 ImageModule constructor:', ImageModule);
        
        try {
          imageModule = new ImageModule(imageOpts);
          console.log('✅ Image module created with logo:', logoPath);
          console.log('✅ Image module instance:', imageModule);
          
          // Test if the image module methods exist
          console.log('🔍 Image module has getImage method:', typeof imageModule.getImage === 'function');
          console.log('🔍 Image module has getSize method:', typeof imageModule.getSize === 'function');
          
        } catch (imageModuleError) {
          console.error('❌ Error creating image module:', imageModuleError);
          imageModule = null;
        }
      } else {
        console.log('⚠️ No valid logo found - image module not created');
      }

      // Determine which delimiters the template actually uses
      let templateDelimiters = { start: '{%', end: '%}' };
      
      // Check if template contains the delimiters we expect
      try {
        const tempDoc = new Docxtemplater(zip, {
          paragraphLoop: true,
          linebreaks: true,
          xmlParser: DOMParser,
          delimiters: { start: '{%', end: '%}' }
        });
        const templateText = tempDoc.getFullText();
        if (templateText.includes('{%')) {
          console.log('✅ Template uses {% %} delimiters');
          templateDelimiters = { start: '{%', end: '%}' };
        } else if (templateText.includes('[[')) {
          console.log('✅ Template uses [[ ]] delimiters');
          templateDelimiters = { start: '[[', end: ']]' };
        } else {
          console.log('⚠️ Template uses unknown delimiters, defaulting to {% %}');
        }
      } catch (delimiterError) {
        console.log('⚠️ Could not determine template delimiters, defaulting to {% %}');
      }
      
      const doc = new Docxtemplater(zip, {
        paragraphLoop: true,
        linebreaks: true,
        modules: imageModule ? [imageModule] : [],
        xmlParser: DOMParser,
        delimiters: templateDelimiters
      });
      
      // Debug: Check if image module is properly attached
      console.log('🔍 Docxtemplater modules:', doc.modules);
      console.log('🔍 Image module attached:', doc.modules && doc.modules.length > 0 ? 'Yes' : 'No');

      // Determine if any drugs appear on standard panel
      const hasStandardPanelDrugs = pickedDrugs && pickedDrugs.length > 0 && pickedDrugs.some(d => d.appears_on_standard_panel === true);
      
      // Ensure all required fields have fallback values to prevent template errors
      const reportData = {
        first_name: first_name || 'N/A',
        last_name: last_name || 'N/A',
        date_of_birth: date_of_birth ? new Date(date_of_birth).toLocaleDateString('en-AU') : 'N/A',
        role: role || 'N/A',
        site: site || 'N/A',
        company: company || 'N/A',
        referrer: referrer || 'N/A',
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
        // Image field for logo insertion - will be replaced by image module if logo is available
        image: logoPath && fs.existsSync(logoPath) ? logoPath : '',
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
        // Alternative image field names
        logo: logoPath && fs.existsSync(logoPath) ? logoPath : '',
        company_logo: logoPath && fs.existsSync(logoPath) ? logoPath : '',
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
      console.log('🔍 IMAGE FIELD VALUE:', reportData.image);
      console.log('🔍 LOGO PATH:', logoPath);
      console.log('🔍 LOGO EXISTS:', logoPath ? fs.existsSync(logoPath) : 'No logo path');
      console.log('🔍 TEMPLATE PATH:', templatePath);
      
      // Check if template has image merge field
      const templateTags = doc.getFullText().match(/{%[^}]+%}/g) || [];
      const hasImageField = templateTags.some(tag => tag.includes('image') || tag.includes('logo'));
      console.log('🔍 Template merge fields:', templateTags);
      console.log('🔍 Has image field:', hasImageField);
      
      if (!hasImageField && logoPath && fs.existsSync(logoPath)) {
        console.log('⚠️ WARNING: Template does not have an image merge field, but logo is available');
        console.log('💡 To add logo to reports, add {%image%} or {%logo%} merge field to the template');
      }
      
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
          const templateTags = templateDoc.getFullText().match(/{%[^}]+%}/g) || [];
          // Also check for alternative delimiter format
          const alternativeTags = templateDoc.getFullText().match(/\[\[[^\]]+\]\]/g) || [];
          console.log('🔍 Template merge fields found ({%%}):', templateTags);
          console.log('🔍 Template merge fields found ([[...]]):', alternativeTags);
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
        console.log('🔍 Data being sent to template:', JSON.stringify(reportData, null, 2));
        console.log('🔍 About to render template with image module:', imageModule ? 'Yes' : 'No');
        console.log('🔍 Image field value in data:', reportData.image);
        console.log('🔍 Logo path available:', logoPath && fs.existsSync(logoPath));
        
        console.log('🔍 About to render template...');
        console.log('🔍 Template modules before render:', doc.modules);
        console.log('🔍 Template delimiters:', doc.delimiters);
        console.log('🔍 Template data for rendering:', {
          image: reportData.image,
          logo: reportData.logo,
          company_logo: reportData.company_logo
        });
        
        doc.render(reportData);
        
        console.log('✅ Template rendered successfully with main data');
        console.log('📄 Template rendered, checking for merge field population...');
        
        // Check if any merge fields were processed
        try {
          const renderedText = doc.getFullText();
          console.log('🔍 Rendered template text length:', renderedText.length);
          console.log('🔍 Rendered template contains "image":', renderedText.includes('image'));
          console.log('🔍 Rendered template contains logo path:', renderedText.includes('provider-logo-3.png'));
        } catch (textError) {
          console.log('⚠️ Could not get rendered template text:', textError.message);
        }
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

      // Create a clean, readable filename with referral name and ID for lookup
      const cleanFirstName = (first_name || 'N/A').replace(/[^a-zA-Z0-9]/g, '');
      const cleanLastName = (last_name || 'N/A').replace(/[^a-zA-Z0-9]/g, '');
      const filename = `report_${referralId || 'unknown'}_${cleanFirstName}_${cleanLastName}_${reportType}_${ts}.docx`;
      const docPath = path.join(genDir, filename);
      const tmpDocx = doc.getZip().generate({ type: 'nodebuffer' });
      
      console.log('📄 Generated DOCX buffer size:', tmpDocx.length, 'bytes');
      console.log('📄 Saving DOCX to:', docPath);
      fs.writeFileSync(docPath, tmpDocx);
      
      // Verify the file was written and has content
      if (fs.existsSync(docPath)) {
        const stats = fs.statSync(docPath);
        console.log('📄 DOCX file saved successfully, size:', stats.size, 'bytes');
        if (stats.size === 0) {
          console.error('❌ DOCX file is empty after rendering!');
        } else {
          console.log('✅ DOCX file has content and is ready for delivery');
        }
      }

      // PDF conversion temporarily disabled for speed and merge field testing
      let attachmentPath = docPath;
      console.log('📄 PDF conversion disabled - using DOCX output for merge field testing');
      console.log('📄 DOCX file saved at:', docPath);


      // Get company settings for approval requirements and report sending preferences
      let sendReportToReferral = false; // Default to false
      if (referralId) {
        const companySettingsRes = await client.query(
          `SELECT c.approval_required_for_retest, c.approval_required_for_consult, c.send_report_to_referral 
           FROM referrals r 
           JOIN users u ON r.referrer_id = u.id 
           JOIN companies c ON u.company_id = c.id AND c.is_archived = false
           WHERE r.id = $1`,
          [referralId]
        );
        
        const companySettings = companySettingsRes.rows[0] || {};
        sendReportToReferral = companySettings.send_report_to_referral === true; // Default to false if not set
        console.log('🔍 Company settings for sendReportToReferral:', {
          companySettings: companySettings,
          sendReportToReferral: sendReportToReferral
        });
      }

      const transporter = await getSmtpTransporter(providerId, client, true);
      
      // Get the from address using the helper function
      const fromAddress = await getFromEmailAddress(providerId, client);
      console.log(`📧 [sendReport] Using from address: ${fromAddress}`);

      // Send report to the referral (person who took the test) - only if company setting allows it AND worker has email
      if (sendReportToReferral && email) {
        console.log('📧 Sending report to referral (worker) at email:', email);
        await transporter.sendMail({
          from: fromAddress,
          to: email,
          subject: `Medication Assessment – Report ${reportType}`,
          text: `Hi,\n\nPlease find attached your medication assessment report.\n\nThanks,\n\nThe ${providerName} Team`,
          attachments: [{ filename: path.basename(attachmentPath), path: attachmentPath }]
        });
        console.log('✅ Report sent to worker successfully');
      } else if (sendReportToReferral && !email) {
        console.warn('⚠️ sendReportToReferral is enabled but worker has no email address - skipping worker email');
      } else {
        console.log('⚠️ sendReportToReferral is false, skipping referral email');
      }

      // Also send a copy to the referrer (person who created the worker)
      if (referralId && referrer && referrerEmail) {
        console.log('📧 Sending report copy to referrer at email:', referrerEmail);
        await transporter.sendMail({
          from: fromAddress,
          to: referrerEmail,
          subject: `Medication Assessment Report Copy – ${first_name} ${last_name}`,
          text: `Hi,\n\nPlease find attached a copy of ${first_name} ${last_name}'s medication assessment report.\n\nThanks,\n\nThe ${providerName} Team`,
          attachments: [{ filename: path.basename(attachmentPath), path: attachmentPath }]
        });
        console.log('✅ Report copy sent to referrer successfully');
      } else {
        console.log('⚠️ Skipping referrer email - referralId:', referralId, 'referrer:', referrer, 'referrerEmail:', referrerEmail);
      }

      if (referralId) {
        // Update the referral table
        await client.query(
          `UPDATE referrals SET submission_count = submission_count + 1, can_submit = false WHERE id = $1`,
          [referralId]
        );
        
        // Get company settings for approval requirements
        const companySettingsRes = await client.query(
          `SELECT c.approval_required_for_retest, c.approval_required_for_consult, c.company_name
           FROM referrals r 
           JOIN users u ON r.referrer_id = u.id 
           JOIN companies c ON u.company_id = c.id AND c.is_archived = false
           WHERE r.id = $1`,
          [referralId]
        );
        
        const companySettings = companySettingsRes.rows[0] || {};
        const approvalRequiredForRetest = companySettings.approval_required_for_retest || false;
        const approvalRequiredForConsult = companySettings.approval_required_for_consult || false;
        
        console.log(`Company settings for referral ${referralId}:`, {
          companyName: companySettings.company_name,
          approvalRequiredForRetest,
          approvalRequiredForConsult,
          reportType,
          rawSettings: companySettings
        });
        
        if (companySettingsRes.rows.length === 0) {
          console.error(`No company settings found for worker ${referralId}`);
        }
        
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
        
        // Determine the fitness status based on report type
        let fitnessStatus = 'Fit for Duty'; // Default
        if ([1, 4, 7, 10, 13].includes(reportType)) {
          fitnessStatus = 'Unfit for Duty';
        } else if ([3, 6, 9, 11, 12].includes(reportType)) {
          fitnessStatus = 'Fit with Precautions';
        } else if ([0, 2, 5, 8].includes(reportType)) {
          fitnessStatus = 'Fit for Duty';
        }

        // Update the assessment record with submitted data and appropriate status
        // If this is a retest case that will create a new record, mark the current one as 'initial'
        let caseType = 'initial'; // Default case type
        if (shouldCreateRetestRecord) {
          caseType = 'initial'; // Mark the original assessment as 'initial'
        } else if (shouldCreateConsultRecord) {
          caseType = 'consult'; // Mark consult cases appropriately
        }
        
        // Update the most recent assessment record for this referral that is awaiting submission
        // and get its ID so we can link the retest to it
        const updateResult = await client.query(
          `UPDATE assessments SET 
            selected_drugs = $1, 
            stage = $2,
            status = $3,
            is_active = $4,
            case_type = $5,
            extra_json = $6,
            submitted_date = NOW() AT TIME ZONE \'UTC\'
           WHERE id = (
             SELECT id FROM assessments 
             WHERE referral_id = $7 AND is_active = true
             ORDER BY created_date DESC LIMIT 1
           )
           RETURNING id`,
          [
            JSON.stringify(pickedDrugs || []),
            newStatus,
            fitnessStatus,
            isActive,
            caseType,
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
        
        const currentAssessmentId = updateResult.rows.length > 0 ? updateResult.rows[0].id : null;
        
        // If retest is approved (no approval needed or already approved), create new retest record
        if (shouldCreateRetestRecord) {
          // Deactivate any existing retest records for this referral
          await client.query(
            `UPDATE assessments SET is_active = false 
             WHERE referral_id = $1 AND case_type = 'retest' AND is_active = true`,
            [referralId]
          );

          const retestDate = new Date();
          retestDate.setDate(retestDate.getDate() + 14); // 14 days from now
          
          await client.query(
            `INSERT INTO assessments (
              referral_id, selected_drugs, created_date, submitted_date, is_active, stage, 
              case_type, retest_date, status, previous_assessment_id
            ) VALUES ($1, $2, NOW() AT TIME ZONE \'UTC\', NULL, true, 'awaiting-submission', 'retest', $3, $4, $5)`,
            [
              referralId,
              '[]', // Empty drug data for new retest
              retestDate,
              null, // New retest has no status until submitted
              currentAssessmentId // Link to the previous assessment
            ]
          );
          
          // Reset submission limit for retest cases that are automatically approved
          await client.query(
            `UPDATE referrals SET can_submit = true WHERE id = $1`,
            [referralId]
          );
        }
        
        // If consult is approved (no approval needed), NO new assessment record created
        // Consult cases just update the existing record status
        
        // Create approval records when approval is required
        if (newStatus === 'awaiting-employer-ok') {
          // Get the assessment record ID that was just updated - use a more reliable query
          const assessmentRes = await client.query(
            `SELECT id FROM assessments 
             WHERE referral_id = $1 AND stage = 'awaiting-employer-ok' 
             ORDER BY submitted_date DESC, created_date DESC LIMIT 1`,
            [referralId]
          );
          
          if (assessmentRes.rows.length > 0) {
            const assessmentId = assessmentRes.rows[0].id;
            const approvalType = CONSULT_REPORTS.includes(reportType) ? 'consult' : 'retest';
            
            console.log(`Creating approval for referral ${referralId}, assessment ${assessmentId}, type: ${approvalType}`);
            
            const approvalInsert = await client.query(
              `INSERT INTO approvals (
                referral_id, assessment_id, approval_type, status, created_date
              ) VALUES ($1, $2, $3, 'open', NOW() AT TIME ZONE \'UTC\') RETURNING id`,
              [referralId, assessmentId, approvalType]
            );
            const newApprovalId = approvalInsert.rows[0]?.id;
            console.log(`Approval created successfully for worker ${referralId} (approval_id=${newApprovalId})`);

            // Immediately notify approver users if we have the new approval id
            try {
              if (newApprovalId) {
                await notify_approval_users(referralId, newApprovalId);
              }
            } catch (notificationErr) {
              console.error('Error sending approval notifications (post-insert):', notificationErr);
            }
          } else {
            console.error(`No assessment record found for referral ${referralId} with stage 'awaiting-employer-ok'`);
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
      `SELECT company_id FROM users WHERE id = $1`, [userId]
    );
    if (!userRes.rows.length) {
      return res.status(404).json({ error: 'User not found' });
    }
    
    // Use targetClientId from request body if provided, otherwise use user's company_id
    const targetClientId = req.body.targetClientId ? parseInt(req.body.targetClientId, 10) : null;
    const clientId = targetClientId || userRes.rows[0].company_id;
    
    // Get provider info and determine logo lookup strategy
    console.log('🔍 Looking up provider for clientId:', clientId);
    const providerRes = await client.query(`
      SELECT pc.provider_id, c.company_name AS provider_name
      FROM provider_clients pc
      JOIN companies c ON pc.provider_id = c.id AND c.is_archived = false
      WHERE pc.company_id = $1 LIMIT 1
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
      `SELECT logo_url FROM provider_logos WHERE company_id = $1 LIMIT 1`, [logoLookupId]
    );
    
    console.log('📊 Logo query result:', logoRes.rows);
    
    let logoPath = null;
    if (logoRes.rows[0]?.logo_url) {
      const logoUrl = logoRes.rows[0].logo_url;
      console.log('🎨 Found logo URL:', logoUrl);
      
      // Handle both absolute and relative paths
      if (logoUrl.startsWith('/')) {
        logoPath = path.join(__dirname, logoUrl.slice(1));
      } else {
        logoPath = path.join(__dirname, logoUrl);
      }
      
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
    
    // Validate template file
    const templateStats = fs.statSync(templatePath);
    if (templateStats.size === 0) {
      return res.status(500).json({ error: 'Test report template is empty' });
    }
    
    console.log('🔍 Template validation passed');
    console.log('🔍 Template path:', templatePath);
    console.log('🔍 Template size:', templateStats.size, 'bytes');

    const zip = new PizZip(fs.readFileSync(templatePath, 'binary'));

    // Create image module if logo is available
    let imageModule = null;
    if (logoPath && fs.existsSync(logoPath)) {
      const imageOpts = {
        centered: false,
        getImage: (tagValue, tagName) => {
          return fs.readFileSync(logoPath);
        },
        getSize: (img, tagValue, tagName) => {
          return [113, 38];
        },
        fileType: mime.lookup(logoPath) || 'image/png'
      };
      
      imageModule = new ImageModule(imageOpts);
    }

    // Create Docxtemplater with image module
    const doc = new Docxtemplater(zip, {
      paragraphLoop: true,
      linebreaks: true,
      modules: imageModule ? [imageModule] : [],
      xmlParser: DOMParser,
      delimiters: {
        start: '{%',
        end: '%}'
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
      image: logoPath && fs.existsSync(logoPath) ? logoPath : ''
    };
    
    // Check if template has image merge field
    try {
      const templateTags = doc.getFullText().match(/{%[^}]+%}/g) || [];
      const hasImageField = templateTags.some(tag => tag.includes('image') || tag.includes('logo'));
      console.log('🔍 Test template merge fields:', templateTags);
      console.log('🔍 Test template has image field:', hasImageField);
      
      if (!hasImageField && logoPath && fs.existsSync(logoPath)) {
        console.log('⚠️ WARNING: Test template does not have an image merge field, but logo is available');
        console.log('💡 To add logo to test reports, add {%image%} or {%logo%} merge field to test-report.docx');
      }
    } catch (templateError) {
      console.log('⚠️ Could not check template merge fields:', templateError.message);
    }

    doc.render(testData);

    const ts = new Date().toISOString().replace(/[:.]/g, '-');
    const genDir = path.join(__dirname, 'reports', 'generated');
    if (!fs.existsSync(genDir)) fs.mkdirSync(genDir);

    const filename = `test_report_${providerName.replace(/[^a-zA-Z0-9]/g, '')}_${ts}.docx`;
    const docPath = path.join(genDir, filename);
    const tmpDocx = doc.getZip().generate({ type: 'nodebuffer' });
    
    console.log('📄 Test report DOCX buffer size:', tmpDocx.length, 'bytes');
    console.log('📄 Saving test DOCX to:', docPath);
    fs.writeFileSync(docPath, tmpDocx);
    
    // Verify the test file was written and has content
    if (fs.existsSync(docPath)) {
      const stats = fs.statSync(docPath);
      console.log('📄 Test DOCX file saved successfully, size:', stats.size, 'bytes');
      if (stats.size === 0) {
        console.error('❌ Test DOCX file is empty after rendering!');
      } else {
        console.log('✅ Test DOCX file has content and is ready for delivery');
      }
    }

    // Return the DOCX file for download
    console.log('📄 Returning DOCX file for download:', docPath);
    
    // Set proper headers for DOCX download
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', `attachment; filename="${path.basename(docPath)}"`);
    
    // Return the file for download
    res.download(docPath, path.basename(docPath), (err) => {
      if (err) {
        console.error('Error sending file:', err);
        res.status(500).json({ error: 'Error sending file' });
      }
      // Clean up the file after sending with longer delay and better error handling
      setTimeout(() => {
        try {
          if (fs.existsSync(docPath)) {
            fs.unlinkSync(docPath);
            console.log('✅ Cleaned up test report file:', docPath);
          }
        } catch (cleanupErr) {
          console.warn('⚠️ Error cleaning up test report file:', cleanupErr);
          // Try again after a longer delay
          setTimeout(() => {
            try {
              if (fs.existsSync(docPath)) {
                fs.unlinkSync(docPath);
                console.log('✅ Cleaned up test report file on retry:', docPath);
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
 * /api/generateTestReport
 * Generates a test report for a given client
 **************************************************************************************************************************************************************************/
app.post('/api/generateTestReport', async (req, res) => {
  const token = req.cookies.session || req.cookies.token;
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const d = jwt.verify(token, JWT_SECRET);
    const userId = d.userId;

    const userRes = await client.query(
      `SELECT company_id FROM users WHERE id = $1`, [userId]
    );
    if (!userRes.rows.length) {
      return res.status(404).json({ error: 'User not found' });
    }

    const targetClientId = req.body.targetClientId ? parseInt(req.body.targetClientId, 10) : null;
    const clientId = targetClientId || userRes.rows[0].company_id;

    const providerRes = await client.query(`
      SELECT pc.provider_id, c.company_name AS provider_name
      FROM provider_clients pc
      JOIN companies c ON pc.provider_id = c.id AND c.is_archived = false
      WHERE pc.company_id = $1 LIMIT 1
    `, [clientId]);

    let providerId = 1;
    let providerName = 'ReadyMedGo';
    let logoLookupId = clientId;

    if (providerRes.rows.length) {
      providerId = providerRes.rows[0].provider_id;
      providerName = providerRes.rows[0].provider_name;
      logoLookupId = providerId;
    }

    const logoRes = await client.query(
      `SELECT logo_url FROM provider_logos WHERE company_id = $1 LIMIT 1`, [logoLookupId]
    );

    let logoPath = null;
    if (logoRes.rows[0]?.logo_url) {
      const logoUrl = logoRes.rows[0].logo_url;
      logoPath = logoUrl.startsWith('/')
        ? path.join(__dirname, logoUrl.slice(1))
        : path.join(__dirname, logoUrl);
      if (!fs.existsSync(logoPath)) {
        logoPath = null;
      }
    }

    const templatePath = path.join(__dirname, 'reports', 'test-report.docx');
    if (!fs.existsSync(templatePath)) {
      return res.status(500).json({ error: 'Test report template missing' });
    }

    const templateStats = fs.statSync(templatePath);
    if (templateStats.size === 0) {
      return res.status(500).json({ error: 'Test report template is empty' });
    }

    const zip = new PizZip(fs.readFileSync(templatePath, 'binary'));

    let imageModule = null;
    if (logoPath && fs.existsSync(logoPath)) {
      console.log('🔍 Creating image module for logo:', logoPath);
      const imageOpts = {
        getImage(tagValue, tagName) {
          console.log('🔍 getImage called with:', { tagValue, tagName });
          // Return the image file as a Buffer
          const imageBuffer = fs.readFileSync(logoPath);
          console.log('🔍 Image buffer size:', imageBuffer.length, 'bytes');
          console.log('🔍 Image buffer type:', typeof imageBuffer);
          console.log('🔍 Image buffer is Buffer:', Buffer.isBuffer(imageBuffer));
          return imageBuffer;
        },
        getSize(img, tagValue, tagName) {
          console.log('🔍 getSize called with:', { imgLength: img?.length, tagValue, tagName });
          // Return the size in pixels [width, height]
          // You can adjust these dimensions as needed
          const size = [150, 150];
          console.log('🔍 Returning image size:', size);
          return size;
        }
      };
      
      try {
        imageModule = new ImageModule(imageOpts);
        console.log('✅ Image module created successfully');
        console.log('🔍 Image module methods:', {
          getImage: typeof imageModule.getImage,
          getSize: typeof imageModule.getSize
        });
      } catch (error) {
        console.error('❌ Error creating image module:', error);
        imageModule = null;
      }
    } else {
      console.log('⚠️ No logo path or logo file does not exist');
      console.log('🔍 Logo path:', logoPath);
      console.log('🔍 Logo exists:', logoPath && fs.existsSync(logoPath));
    }

    const doc = new Docxtemplater(zip, {
      paragraphLoop: true,
      linebreaks: true,
      modules: imageModule ? [imageModule] : []
    });

    console.log('🔍 Docxtemplater created with modules:', {
      moduleCount: doc.modules?.length || 0,
      hasImageModule: imageModule ? 'Yes' : 'No'
    });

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
      image: logoPath && fs.existsSync(logoPath) ? logoPath : ''
    };

    // Debug: Check if template has image merge field (check all document parts)
    try {
      const templateTags = doc.getFullText().match(/{%[^}]+%}/g) || [];
      const hasImageField = templateTags.some(tag => tag.includes('image') || tag.includes('logo'));
      console.log('🔍 Test template merge fields (main body):', templateTags);
      console.log('🔍 Test template has image field (main body):', hasImageField);
      
      // Also check headers and footers for image tags
      let headerFooterTags = [];
      try {
        const zip = doc.getZip();
        const headerFiles = ['word/header1.xml', 'word/header2.xml', 'word/header3.xml'];
        const footerFiles = ['word/footer1.xml', 'word/footer2.xml', 'word/footer3.xml'];
        
        [...headerFiles, ...footerFiles].forEach(file => {
          if (zip.file(file)) {
            const content = zip.file(file).asText();
            const tags = content.match(/{%[^}]+%}/g) || [];
            if (tags.length > 0) {
              headerFooterTags.push(...tags);
              console.log(`🔍 Found tags in ${file}:`, tags);
            }
          }
        });
        
        const hasImageFieldInHeaders = headerFooterTags.some(tag => tag.includes('image') || tag.includes('logo'));
        console.log('🔍 Test template has image field (headers/footers):', hasImageFieldInHeaders);
        console.log('🔍 All image-related tags found:', headerFooterTags.filter(tag => tag.includes('image') || tag.includes('logo')));
      } catch (headerError) {
        console.log('⚠️ Could not check headers/footers:', headerError.message);
      }
      
      console.log('🔍 Logo path:', logoPath);
      console.log('🔍 Logo exists:', logoPath && fs.existsSync(logoPath));
      console.log('🔍 Image module created:', imageModule ? 'Yes' : 'No');
      
      if (!hasImageField && headerFooterTags.length === 0 && logoPath && fs.existsSync(logoPath)) {
        console.log('⚠️ WARNING: Test template does not have an image merge field, but logo is available');
        console.log('💡 To add logo to test reports, add {%image%} or {%logo%} merge field to test-report.docx');
      }
    } catch (templateError) {
      console.log('⚠️ Could not check template merge fields:', templateError.message);
    }

    // TEST REPORT FUNCTION: Render the template with test data
    try {
      console.log('🔍 About to render template with data:', {
        hasImage: !!testData.image,
        imagePath: testData.image,
        moduleCount: doc.modules?.length || 0
      });
      
      doc.render(testData);
      console.log('✅ Template rendered successfully');
    } catch (renderError) {
      console.error('❌ Error rendering template:', renderError);
      return res.status(500).json({ error: 'Error rendering template: ' + renderError.message });
    }

    const ts = new Date().toISOString().replace(/[:.]/g, '-');
    const genDir = path.join(__dirname, 'reports', 'generated');
    if (!fs.existsSync(genDir)) fs.mkdirSync(genDir);

    const filename = `test_report_${providerName.replace(/[^a-zA-Z0-9]/g, '')}_${ts}.docx`;
    const docPath = path.join(genDir, filename);
    const tmpDocx = doc.getZip().generate({ type: 'nodebuffer' });
    fs.writeFileSync(docPath, tmpDocx);

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', `attachment; filename="${path.basename(docPath)}"`);

    res.download(docPath, path.basename(docPath), (err) => {
      if (err) {
        res.status(500).json({ error: 'Error sending file' });
      }
      setTimeout(() => {
        try {
          if (fs.existsSync(docPath)) fs.unlinkSync(docPath);
        } catch {
          setTimeout(() => {
            if (fs.existsSync(docPath)) fs.unlinkSync(docPath);
          }, 15000);
        }
      }, 15000);
    });

  } catch (err) {
    res.status(500).json({ error: 'Server error while generating test report' });
  }
});

/**************************************************************************************************************************************************************************
 * /api/workerReports
 * Returns list of generated report files for a given worker
 **************************************************************************************************************************************************************************/
app.get('/api/workerReports', async (req, res) => {
  const { workerId } = req.query;
  
  if (!workerId) {
    return res.status(400).json({ error: 'Missing workerId parameter' });
  }

  try {
    // Get the worker details and check if they have any submitted assessments
    const workerRes = await client.query(
      `SELECT 
        r.id, 
        r.first_name, 
        r.last_name, 
        r.company_id,
        COUNT(a.id) as submitted_assessments_count
      FROM referrals r 
      LEFT JOIN assessments a ON r.id = a.referral_id AND a.submitted_date IS NOT NULL
      WHERE r.id = $1
      GROUP BY r.id, r.first_name, r.last_name, r.company_id`,
      [workerId]
    );

    if (workerRes.rows.length === 0) {
      return res.status(404).json({ error: 'Worker not found' });
    }

    const referral = workerRes.rows[0];
    
    // If worker has no submitted assessments, return empty array
    if (referral.submitted_assessments_count === '0') {
      console.log(`Worker ${workerId} (${referral.first_name} ${referral.last_name}) has no submitted assessments - returning empty reports list`);
      return res.json([]);
    }
    
    // Get generated reports directory
    const reportsDir = path.join(__dirname, 'reports', 'generated');
    
    if (!fs.existsSync(reportsDir)) {
      return res.json([]);
    }

    // Look for report files related to this referral
    // Only use referral ID pattern to avoid false matches with similar names
    const files = fs.readdirSync(reportsDir);
    const referralReports = files
      .filter(file => file.includes(`report_${workerId}_`))
      .map((file, index) => {
        const filePath = path.join(reportsDir, file);
        const stats = fs.statSync(filePath);
        
        // Extract report type from filename (e.g., report_126_ReportType_0_13_...)
        let severity = 'Minor'; // Default
        const reportTypeMatch = file.match(/_(\d+)_\d{4}-\d{2}-\d{2}/);
        if (reportTypeMatch) {
          const reportType = parseInt(reportTypeMatch[1]);
          // Map report types to severity based on color coding
          if ([1, 4, 7, 10, 13].includes(reportType)) {
            // RED reports (Consult)
            severity = 'Major';
          } else if ([3, 6, 9, 11, 12].includes(reportType)) {
            // YELLOW reports (Retest)
            severity = 'Moderate';
          } else if ([0, 2, 5, 8].includes(reportType)) {
            // GREEN reports (Fit)
            severity = 'Minor';
          }
        }
        
        return {
          id: index + 1, // Simple ID based on index
          severity: severity,
          created_at: stats.mtime.toISOString(),
          file_name: file,
          download_url: `/api/downloadReport?file=${encodeURIComponent(file)}&referralId=${workerId}`
        };
      })
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

    res.json(referralReports);

  } catch (err) {
    console.error('Error fetching referral reports:', err);
    res.status(500).json({ error: 'Server error fetching worker reports' });
  }
});

/**************************************************************************************************************************************************************************
 * /api/downloadReport
 * Downloads a specific report file for a given referral
 **************************************************************************************************************************************************************************/
app.get('/api/downloadReport', async (req, res) => {
  const { file, referralId } = req.query;
  
  if (!file || !referralId) {
    return res.status(400).json({ error: 'Missing file or referralId parameter' });
  }

  try {
    // Verify the referral exists and user has access
    const referralRes = await client.query(
      'SELECT id, first_name, last_name, company_id FROM referrals WHERE id = $1',
      [referralId]
    );

    if (referralRes.rows.length === 0) {
      return res.status(404).json({ error: 'Worker not found' });
    }

    const referral = referralRes.rows[0];
    
    // Get generated reports directory
    const reportsDir = path.join(__dirname, 'reports', 'generated');
    const filePath = path.join(reportsDir, file);
    
    // Security check: ensure the file exists and is in the reports directory
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Report file not found' });
    }

    // Additional security: verify the file is related to this referral
    // Only use referral ID pattern to avoid false matches with similar names
    if (!file.includes(`report_${referralId}_`)) {
      return res.status(403).json({ error: 'Access denied to this report file' });
    }

    // Set appropriate headers for file download
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${file}"`);
    
    // Stream the file
    const fileStream = fs.createReadStream(filePath);
    fileStream.pipe(res);

  } catch (err) {
    console.error('Error downloading report:', err);
    res.status(500).json({ error: 'Server error downloading report' });
  }
});









/**************************************************************************************************************************************************************************
 * /api/clinicianCases
 **************************************************************************************************************************************************************************/
app.get('/api/clinicianCases', async (req, res) => {
  try {
    const { rows: assessments } = await client.query(`
      SELECT h.id,
             h.submitted_date as timestamp,
             h.selected_drugs,
             h.extra_json,
             r.first_name,
             r.last_name,
             r.date_of_birth,
             r.role,
             r.email,
             h.stage as status,
             u.company
        FROM assessments h
        LEFT JOIN referrals r ON r.id = h.referral_id
        LEFT JOIN users u ON r.referrer_id = u.id
        ORDER BY h.submitted_date DESC
    `);

    const cases = assessments.map(h => {
      const extra =
        typeof h.extra_json === 'string'
          ? JSON.parse(h.extra_json)
          : (h.extra_json ?? {});

      const picked = extra.pickedDrugs || [];
      const recent = picked.filter(d => d.recentUse).map(d => d.name);
      const interactions = extra.interactions || [];

      // Use the status field directly from the assessment record
      let fitness_status = 'Unknown';
      if (h.status) {
        fitness_status = h.status;
      } else if (Array.isArray(interactions) && h.timestamp) {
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
 * GET /api/worker/:workerId – get specific worker by ID
 **************************************************************************************************************************************************************************/
app.get('/api/worker/:workerId', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;

  const { workerId } = req.params;

  try {
    // Get basic referral information
    const referralResult = await client.query(`
      SELECT 
        r.id,
        r.first_name,
        r.last_name,
        r.role,
        r.email,
        r.date_of_birth,
        r.token,
        r.access_code,
        r.created_at,
        r.referrer_id,
        r.used_at as last_use_date,
        r.phone_number,
        COALESCE(c.company_name, u.company) as company,
        s.name as site,
        ref.first_name || ' ' || ref.last_name as referrer
      FROM referrals r
      LEFT JOIN users u ON r.referrer_id = u.id
      LEFT JOIN companies c ON u.company_id = c.id AND c.is_archived = false
      LEFT JOIN sites s ON r.site_id = s.id
      LEFT JOIN users ref ON r.referrer_id = ref.id
      WHERE r.id = $1 AND r.is_archived = false
    `, [workerId]);

    if (referralResult.rows.length === 0) {
      return res.status(404).json({ error: 'Worker not found' });
    }

    const referral = referralResult.rows[0];

    // Get the most recent assessment for status information
    const assessmentResult = await client.query(`
      SELECT 
        stage,
        status,
        submitted_date
      FROM assessments 
      WHERE referral_id = $1 
      ORDER BY submitted_date DESC 
      LIMIT 1
    `, [workerId]);

    // Merge the assessment data with referral data
    if (assessmentResult.rows.length > 0) {
      const assessment = assessmentResult.rows[0];
      referral.fitness_status = assessment.status; // Map status to fitness_status for compatibility
      referral.stage = assessment.stage;
      referral.status = assessment.status;
      referral.last_use_date = assessment.submitted_date;
    }

    res.json(referral);
  } catch (error) {
    console.error('Error fetching referral:', error);
    res.status(500).json({ error: 'Failed to fetch referral' });
  }
});

/**************************************************************************************************************************************************************************
 * GET /api/worker/:workerId/journey – get complete assessment chain for worker's current journey
 **************************************************************************************************************************************************************************/
app.get('/api/worker/:workerId/journey', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;

  const { workerId } = req.params;

  try {
    // Get the most recent active assessment for this worker
    const latestAssessmentResult = await client.query(`
      SELECT id, previous_assessment_id, stage, case_type, status, submitted_date, created_date, extra_json
      FROM assessments
      WHERE referral_id = $1
      ORDER BY created_date DESC
      LIMIT 1
    `, [workerId]);

    if (latestAssessmentResult.rows.length === 0) {
      // No assessments yet - return empty journey
      return res.json([]);
    }

    const latestAssessment = latestAssessmentResult.rows[0];
    
    // Build the complete chain by following previous_assessment_id backwards
    const assessmentChain = [latestAssessment];
    let currentAssessment = latestAssessment;
    
    // Follow the chain backwards until we reach the initial assessment (previous_assessment_id = null)
    while (currentAssessment.previous_assessment_id) {
      const previousResult = await client.query(`
        SELECT id, previous_assessment_id, stage, case_type, status, submitted_date, created_date, extra_json
        FROM assessments
        WHERE id = $1
      `, [currentAssessment.previous_assessment_id]);
      
      if (previousResult.rows.length === 0) break;
      
      const previousAssessment = previousResult.rows[0];
      assessmentChain.unshift(previousAssessment); // Add to beginning of array
      currentAssessment = previousAssessment;
    }
    
    // Also fetch approval data for each assessment in the chain
    const assessmentIds = assessmentChain.map(a => a.id);
    const approvalsResult = await client.query(`
      SELECT assessment_id, approval_type, approved, approval_date, status
      FROM approvals
      WHERE assessment_id = ANY($1)
      ORDER BY created_date ASC
    `, [assessmentIds]);
    
    // Map approvals to assessments
    const approvalsByAssessment = {};
    approvalsResult.rows.forEach(approval => {
      if (!approvalsByAssessment[approval.assessment_id]) {
        approvalsByAssessment[approval.assessment_id] = [];
      }
      approvalsByAssessment[approval.assessment_id].push(approval);
    });
    
    // Add approval data to each assessment
    const enrichedChain = assessmentChain.map(assessment => ({
      ...assessment,
      approvals: approvalsByAssessment[assessment.id] || []
    }));
    
    res.json(enrichedChain);
  } catch (error) {
    console.error('Error fetching worker journey:', error);
    res.status(500).json({ error: 'Failed to fetch worker journey' });
  }
});

/**************************************************************************************************************************************************************************
 * GET /api/workers – list all workers (employees)
 **************************************************************************************************************************************************************************/
app.get('/api/workers', async (req, res) => {
  const token = req.cookies.session;
  if (!token) {
    return res.status(401).json({ error: 'No token provided' });
  }
  
  const user = verifyToken(req, res);
  if (!user) return;

  console.log('📥 /api/workers was called');
  
  // Fallback: If company_category is missing from JWT, get it from database
  let company_category = user.company_category;
  if (!company_category && user.company_id) {
    try {
      const companyRes = await client.query(
        'SELECT category FROM companies WHERE id = $1',
        [user.company_id]
      );
      if (companyRes.rows.length > 0) {
        company_category = companyRes.rows[0].category;
      }
    } catch (err) {
      console.error('Error fetching company category:', err);
    }
  }
  
  let filterQuery = 'WHERE r.is_archived = false';
  let filterParams = [];

  if (user.category === 'referrer') {
    filterQuery += ' AND r.company_id = $1';
    filterParams = [user.company_id];
  } else if (user.category === 'provider') {
    // For providers, they should see referrals belonging to their client companies
    const clientIdsResult = await client.query(
      'SELECT company_id FROM provider_clients WHERE provider_id = $1',
      [user.company_id]
    );
    const clientIds = clientIdsResult.rows.map(r => r.company_id);
    
    if (clientIds.length === 0) return res.json([]);

    // Also include referrals belonging to the provider's own company
    const allCompanyIds = [...clientIds, user.company_id];
    
    filterQuery += ' AND r.company_id = ANY($1)';
    filterParams = [allCompanyIds];
  } else if (user.category === 'admin' && user.is_admin && company_category === 'platform') {
    // Platform admin can see all referrals - no additional filtering needed
  } else if (user.category === 'admin' && user.is_admin && company_category === 'provider') {
    // Provider admin can see referrals for their client companies
    const clientIdsResult = await client.query(
      'SELECT company_id FROM provider_clients WHERE provider_id = $1',
      [user.company_id]
    );
    const clientIds = clientIdsResult.rows.map(r => r.company_id);
    
    if (clientIds.length === 0) return res.json([]);

    // Also include referrals belonging to the provider's own company
    const allCompanyIds = [...clientIds, user.company_id];
    
    filterQuery += ' AND r.company_id = ANY($1)';
    filterParams = [allCompanyIds];
  } else {
    return res.status(403).json({ error: 'Access Denied' });
  }
  
  // Note: No longer need user ID parameter since we removed timezone conversion from backend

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
        r.created_at AS created_at,
        r.phone_number,
        COALESCE(
          (SELECT h.stage 
           FROM assessments h 
           WHERE h.referral_id = r.id 
           AND h.is_active = true
           ORDER BY h.created_date DESC
           LIMIT 1), 
          'awaiting-submission'
        ) as status,
        COALESCE(
          (SELECT h.stage 
           FROM assessments h 
           WHERE h.referral_id = r.id 
           ORDER BY h.created_date DESC
           LIMIT 1), 
          'awaiting-submission'
        ) as stage,
        COALESCE(
          (SELECT h.case_type 
           FROM assessments h 
           WHERE h.referral_id = r.id 
           AND h.is_active = true
           ORDER BY h.created_date DESC
           LIMIT 1), 
          'initial'
        ) as case_type,
        (SELECT h.status 
         FROM assessments h 
         WHERE h.referral_id = r.id 
         AND h.submitted_date IS NOT NULL
         ORDER BY h.submitted_date DESC NULLS LAST
         LIMIT 1) as fitness_status,

        (SELECT h.submitted_date FROM assessments h WHERE h.referral_id = r.id AND h.submitted_date IS NOT NULL ORDER BY h.created_date DESC LIMIT 1) AS last_use_date,
        c.company_name as company,
        s.name as site,
        CONCAT(u.first_name, ' ', u.last_name) as referrer
      FROM referrals r
      LEFT JOIN users u ON u.id = r.referrer_id
      LEFT JOIN companies c ON c.id = r.company_id AND c.is_archived = false
      LEFT JOIN sites s ON s.id = r.site_id
      ${filterQuery}
      ORDER BY r.created_at DESC
      `,
      filterParams
    );

    console.log(`📊 /api/workers returned ${result.rows.length} rows`);
    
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
    
    // Debug: Log Dave Dubin data
    const daveDubin = result.rows.find(row => row.id === 100);
    if (daveDubin) {
      console.log('🔍 Debug: Dave Dubin data:', {
        id: daveDubin.id,
        first_name: daveDubin.first_name,
        last_name: daveDubin.last_name,
        status: daveDubin.status,
        phase_status: daveDubin.phase_status,
        case_type: daveDubin.case_type,
        last_use_date: daveDubin.last_use_date
      });
    }

    res.json(result.rows);
  } catch (err) {
    console.error('Error fetching employees:', err);
    res.status(500).json({ error: 'Failed to fetch employees' });
  }
});






















/**************************************************************************************************************************************************************************
 * /api/reactivateWorker – allow another submission by reactivating the worker
 **************************************************************************************************************************************************************************/
app.post('/api/reactivateWorker', async (req, res) => {
  const { token } = req.body;
  if (!token) {
    return res.status(400).json({ error: 'Missing worker token' });
  }

  try {
    const referralResult = await client.query(
      `SELECT id, can_submit, used_at FROM referrals WHERE token = $1`,
      [token]
    );

    if (!referralResult.rowCount) {
      return res.status(404).json({ error: 'Worker not found' });
    }

    const referral = referralResult.rows[0];
    const referralId = referral.id;

    if (referral.can_submit && !referral.used_at) {
      return res.status(400).json({ 
        error: 'User is already available for submission. No reset needed.' 
      });
    }

    let newAssessmentResult = null;
    if (!referral.can_submit || referral.used_at) {
      // Deactivate ALL active assessments (not just retests - could be consults too)
      await client.query(
        `UPDATE assessments SET is_active = false 
         WHERE referral_id = $1 AND is_active = true`,
        [referralId]
      );

      // Create a new INITIAL assessment (reset gives worker a fresh start)
      newAssessmentResult = await client.query(
        `INSERT INTO assessments (
          referral_id, selected_drugs, created_date, submitted_date, is_active, stage, case_type
        ) VALUES ($1, $2, NOW() AT TIME ZONE \'UTC\', NULL, true, 'awaiting-submission', 'initial')
        RETURNING id`,
        [
          referralId,
          '[]'
        ]
      );
    }

    await client.query(
      `UPDATE referrals 
       SET can_submit = true, used_at = NULL, submission_count = 0 
       WHERE id = $1`,
      [referralId]
    );

    await logAudit(client, {
      userId: null,
      action: 'reactivate_referral',
      targetTable: 'referrals',
      targetId: referralId,
      metadata: { 
        token, 
        createdNewAssessment: (!referral.can_submit || referral.used_at),
        assessmentRecordId: newAssessmentResult?.rows?.[0]?.id || null
      }
    });

    const message = (!referral.can_submit || referral.used_at) 
      ? 'Worker reactivated and new case created' 
      : 'Worker status reset successfully';

    res.json({ message });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});











/**************************************************************************************************************************************************************************
 * /api/workerLoginByCode – login using a worker access code
 **************************************************************************************************************************************************************************/
app.post('/api/workerLoginByCode', async (req, res) => {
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

    // Create assessment record for this referral case (if it doesn't exist)
    const existingAssessmentResult = await client.query(
      `SELECT id FROM assessments WHERE referral_id = $1 AND is_active = true`,
      [referral.id]
    );

    if (existingAssessmentResult.rowCount === 0) {
      // Create new assessment record with referral data
      // Use ON CONFLICT to prevent duplicates if this referral already has an assessment record
      await client.query(
        `INSERT INTO assessments (
          referral_id, selected_drugs, created_date, submitted_date, is_active, stage, case_type
        ) VALUES ($1, $2, NOW() AT TIME ZONE \'UTC\', NOW() AT TIME ZONE \'UTC\', true, 'awaiting-submission', 'initial')
        ON CONFLICT (referral_id, stage, case_type) DO NOTHING`,
        [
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
 * /api/workerAuth
 **************************************************************************************************************************************************************************/
app.get('/api/workerAuth', async (req, res) => {
  const { token } = req.query;
  if (!token) {
    return res.status(400).json({ error: 'Missing worker token' });
  }

  try {
    const refResult = await client.query(
      `SELECT id, referrer_id, first_name, last_name, email, role, site_id, date_of_birth, used_at, can_submit, submission_count
       FROM referrals
       WHERE token = $1`,
      [token]
    );
    if (refResult.rows.length === 0) {
      return res.status(404).json({ error: 'Worker not found' });
    }

    const refRow = refResult.rows[0];
    
    // Check if referral is available for submission
    if (!refRow.can_submit) {
      return res.status(403).json({ error: 'This worker link is not available for submission' });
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
    console.error('/api/workerAuth error:', err);
    res.status(500).json({ error: 'Server error validating worker token' });
  }
});

/**************************************************************************************************************************************************************************
 * /api/workerCompany - Get company context for a worker by access code
 **************************************************************************************************************************************************************************/
app.get('/api/workerCompany', async (req, res) => {
  const { accessCode, ref } = req.query;
  if (!accessCode && !ref) {
    return res.status(400).json({ error: 'Missing access code or worker token' });
  }

  try {
    let result;
    if (accessCode) {
      // Handle access code (existing logic)
      result = await client.query(
        `SELECT 
          r.id as referral_id,
          r.referrer_id,
          r.company_id,
          c.company_name,
          c.category as company_category
         FROM referrals r
         JOIN companies c ON r.company_id = c.id AND c.is_archived = false
         WHERE r.access_code = $1`,
        [accessCode]
      );
    } else if (ref) {
      // Handle referral token (new logic)
      result = await client.query(
        `SELECT 
          r.id as referral_id,
          r.referrer_id,
          r.company_id,
          c.company_name,
          c.category as company_category
         FROM referrals r
         JOIN companies c ON r.company_id = c.id AND c.is_archived = false
         WHERE r.token = $1`,
        [ref]
      );
    }
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Referral company not found' });
    }

    const row = result.rows[0];
    
            // Get provider information for this client
        let providerInfo = null;
        try {
          const providerRes = await client.query(
            'SELECT pc.provider_id, c.company_name as provider_name FROM provider_clients pc JOIN companies c ON pc.provider_id = c.id WHERE pc.company_id = $1 AND c.is_archived = false LIMIT 1',
            [row.company_id]
          );
          
          if (providerRes.rows.length > 0) {
            providerInfo = {
              providerId: providerRes.rows[0].provider_id,
              providerName: providerRes.rows[0].provider_name
            };
          }
        } catch (providerErr) {
          // No provider relationship found for this client
        }

    res.json({
      referralId: row.referral_id,
      referrerId: row.referrer_id,
      clientId: row.company_id,
      companyName: row.company_name,
      companyCategory: row.company_category,
      providerInfo
    });
  } catch (err) {
    console.error('/api/workerCompany error:', err);
    res.status(500).json({ error: 'Server error fetching worker company' });
  }
});

/**************************************************************************************************************************************************************************
 * /api/workerBranding - Get branding for a worker's company
 **************************************************************************************************************************************************************************/
app.get('/api/workerBranding', async (req, res) => {
  const { clientId } = req.query;
  if (!clientId) {
    return res.status(400).json({ error: 'Missing client ID' });
  }

  try {
    // Get branding settings for the client
    const brandingRes = await client.query(
      'SELECT * FROM branding_settings WHERE company_id = $1 LIMIT 1',
      [clientId]
    );

    // Get provider info to determine logo lookup
    const providerRes = await client.query(
      'SELECT provider_id FROM provider_clients WHERE company_id = $1 LIMIT 1',
      [clientId]
    );

    const providerId = providerRes.rows[0]?.provider_id ?? clientId;

    // Get logo for the provider
    const logoRes = await client.query(
      'SELECT logo_url, updated_at FROM provider_logos WHERE company_id = $1 LIMIT 1',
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
        'SELECT * FROM branding_settings WHERE company_id = 1 LIMIT 1'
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
    console.error('/api/workerBranding error:', err);
    res.status(500).json({ error: 'Server error fetching worker branding' });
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
      'SELECT * FROM xero_config WHERE company_id = $1 AND is_active = true',
      [clientId]
    );
    return result.rows[0] || null;
  } catch (error) {
    console.error('Error getting Xero config:', error);
    return null;
  }
}

// Refresh Xero access token using refresh token
async function refreshXeroToken(config) {
  try {
    console.log('🔄 Refreshing Xero access token...');
    
    const tokenResponse = await fetch('https://identity.xero.com/connect/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: config.xero_refresh_token,
        client_id: config.xero_client_id,
        client_secret: config.xero_client_secret
      })
    });

    if (!tokenResponse.ok) {
      const errorText = await tokenResponse.text();
      console.error('Xero token refresh failed:', errorText);
      throw new Error(`Token refresh failed: ${tokenResponse.status}`);
    }

    const tokenData = await tokenResponse.json();
    
    // Update database with new tokens
    await client.query(`
      UPDATE xero_config 
      SET xero_access_token = $2,
          xero_refresh_token = $3,
          token_expiry = $4
      WHERE company_id = $1
    `, [
      config.company_id,
      tokenData.access_token,
      tokenData.refresh_token,
      new Date(Date.now() + tokenData.expires_in * 1000)
    ]);

    console.log('✅ Xero access token refreshed successfully');
    
    // Return updated config
    return {
      ...config,
      xero_access_token: tokenData.access_token,
      xero_refresh_token: tokenData.refresh_token,
      token_expiry: new Date(Date.now() + tokenData.expires_in * 1000)
    };
    
  } catch (error) {
    console.error('Error refreshing Xero token:', error);
    throw error;
  }
}

// Xero OAuth endpoints
app.get('/api/xero/auth', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;

  // For platform admins, allow connecting other providers
  let targetClientId = decoded.company_id;
  if (decoded.category === 'admin' && decoded.is_admin && decoded.company_category === 'platform' && req.query.providerId) {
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
    return res.redirect('/admin/invoice-settings?error=missing_params');
  }

  try {
    // Get provider's Xero config
    const config = await getXeroConfig(state);
    if (!config) {
      return res.redirect('/admin/invoice-settings?error=config_not_found');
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
      WHERE company_id = $1
    `, [
      state,
      tenantId,
      tokenData.refresh_token,
      tokenData.access_token,
      new Date(Date.now() + tokenData.expires_in * 1000)
    ]);

    res.redirect('/admin/invoice-settings?success=connected');
  } catch (error) {
    console.error('Xero callback error:', error);
    res.redirect('/admin/invoice-settings?error=auth_failed');
  }
});

// Get Xero config
app.get('/api/xero/config', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;

  // For platform admins, allow viewing other providers' configs
  let targetClientId = decoded.company_id;
  if (decoded.category === 'admin' && decoded.is_admin && decoded.company_category === 'platform' && req.query.providerId) {
    targetClientId = parseInt(req.query.providerId);
  }

  try {
    const result = await client.query(
      'SELECT * FROM xero_config WHERE company_id = $1 AND is_active = true',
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
  let targetClientId = decoded.company_id;
  if (decoded.category === 'admin' && decoded.is_admin && decoded.company_category === 'platform' && req.query.providerId) {
    targetClientId = parseInt(req.query.providerId);
  }

  try {
    await client.query(`
      INSERT INTO xero_config (company_id, xero_app_name, xero_client_id, xero_client_secret, xero_redirect_uri, is_active)
      VALUES ($1, $2, $3, $4, $5, true)
      ON CONFLICT (company_id) 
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
  let targetClientId = decoded.company_id;
  if (decoded.category === 'admin' && decoded.is_admin && decoded.company_category === 'platform' && req.query.providerId) {
    targetClientId = parseInt(req.query.providerId);
  }

  try {
    await client.query(
      'UPDATE xero_config SET is_active = false WHERE company_id = $1',
      [targetClientId]
    );
    res.json({ success: true });
  } catch (error) {
    console.error('Error disconnecting from Xero:', error);
    res.status(500).json({ error: 'Failed to disconnect from Xero' });
  }
});

// Get companies for mapping
app.get('/api/xero/companies', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;

  try {
    const result = await client.query(`
      SELECT DISTINCT company_name as company, category
      FROM companies 
      WHERE is_archived = false
      ORDER BY company_name
    `);
    res.json(result.rows);
  } catch (error) {
    console.error('Error getting companies:', error);
    res.status(500).json({ error: 'Failed to get companies' });
  }
});

// Contact mappings CRUD
app.get('/api/xero/contact-mappings', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;

  // For platform admins, allow viewing other providers' mappings
  let targetClientId = decoded.company_id;
  if (decoded.category === 'admin' && decoded.is_admin && decoded.company_category === 'platform' && req.query.providerId) {
    targetClientId = parseInt(req.query.providerId);
  }

  try {
    const result = await client.query(
      'SELECT * FROM xero_contact_mapping WHERE company_id = $1 ORDER BY client_company',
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
  let targetClientId = decoded.company_id;
  if (decoded.category === 'admin' && decoded.is_admin && decoded.company_category === 'platform' && req.query.providerId) {
    targetClientId = parseInt(req.query.providerId);
  }

  try {
    await client.query(`
      INSERT INTO xero_contact_mapping (company_id, client_company, xero_contact_name, billing_rate)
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
  let targetClientId = decoded.company_id;
  if (decoded.category === 'admin' && decoded.is_admin && decoded.company_category === 'platform' && req.query.providerId) {
    targetClientId = parseInt(req.query.providerId);
  }

  try {
    await client.query(
      'DELETE FROM xero_contact_mapping WHERE id = $1 AND company_id = $2',
      [mappingId, targetClientId]
    );
    res.json({ success: true });
  } catch (error) {
    console.error('Error deleting contact mapping:', error);
    res.status(500).json({ error: 'Failed to delete contact mapping' });
  }
});

// This endpoint is no longer used - providers are now fetched from /api/companies?category=provider

// Invoice generation history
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
    console.error('Error getting invoice generation history:', error);
    res.status(500).json({ error: 'Failed to get invoice generation history' });
  }
});

// Preview invoice
app.post('/api/xero/preview-invoice', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;

  const { company, startDate, endDate, clients, invoiceType = 'bulk' } = req.body;

  console.log('🔍 Invoice Preview Request:', {
    company,
    startDate,
    endDate,
    clients,
    invoiceType
  });

  try {
    // Get invoice data
    let query = `
      SELECT 
        h.id,
        COALESCE(r.first_name, referrer.first_name) AS first_name,
        COALESCE(r.last_name, referrer.last_name) AS last_name,
        h.submitted_date as timestamp,
        COALESCE(referrer.company, c.company_name) as client_company
      FROM assessments h
      LEFT JOIN referrals r ON h.referral_id = r.id
      LEFT JOIN users referrer ON r.referrer_id = referrer.id
      LEFT JOIN companies c ON referrer.company_id = c.id AND c.is_archived = false
      WHERE COALESCE(referrer.company, c.company_name) = $1
        AND h.submitted_date >= $2
        AND h.submitted_date <= $3
    `;
    
    let params = [company, startDate, endDate];
    
    // Add client filtering if specific clients are selected
    if (clients && clients.length > 0) {
      query += ` AND COALESCE(referrer.company, c.company_name) = ANY($4)`;
      params.push(clients);
    }
    
    query += ` ORDER BY h.submitted_date DESC`;

    console.log('🔍 Final Query:', query);
    console.log('🔍 Query Params:', params);

    const result = await client.query(query, params);
    
    console.log('🔍 Query Result:', {
      rowCount: result.rows.length,
      sampleRows: result.rows.slice(0, 3)
    });

    // Get provider company ID for the client
    const providerResult = await client.query(
      `SELECT pc.provider_id
       FROM provider_clients pc
       JOIN companies c ON pc.company_id = c.id AND c.is_archived = false
       WHERE c.company_name = $1
       LIMIT 1`,
      [company]
    );

    let providerCompanyId = decoded.company_id; // fallback
    if (providerResult.rows.length > 0) {
      providerCompanyId = providerResult.rows[0].provider_id;
    }

    // Get billing rates using the provider company ID
    const ratesResult = await client.query(
      'SELECT client_company, billing_rate FROM xero_contact_mapping WHERE company_id = $1',
      [providerCompanyId]
    );

    const rates = {};
    ratesResult.rows.forEach(row => {
      rates[row.client_company] = parseFloat(row.billing_rate) || 0;
    });

    // Calculate totals
    const totalAssessments = result.rows.length;
    const totalAmount = result.rows.reduce((sum, row) => {
      const rate = rates[row.client_company] || 0;
      return sum + rate;
    }, 0);

    // Debug logging
    console.log('💰 Invoice Preview Debug:', {
      company,
      providerCompanyId,
      totalAssessments,
      totalAmount,
      rates,
      sampleRow: result.rows[0]
    });

    // Ensure totalAmount is never NaN
    const finalTotalAmount = isNaN(totalAmount) ? 0 : totalAmount;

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
      
      // Debug logging for client breakdown
      console.log(`Client breakdown for ${clientName}: rate=${rates[clientName]}, amount=${clientBreakdown[clientName].amount}`);
    });

    res.json({
      company,
      startDate,
      endDate,
      invoiceType,
      totalAssessments,
      totalAmount: finalTotalAmount,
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
    let config = await getXeroConfig(decoded.company_id);
    if (!config) {
      return res.status(400).json({ error: 'Xero not configured' });
    }

    // Check if access token is expired and refresh if needed
    const now = new Date();
    const tokenExpiry = new Date(config.token_expiry);
    
    if (!config.xero_access_token || now >= tokenExpiry) {
      console.log('🔄 Xero access token expired or missing, refreshing...');
      try {
        config = await refreshXeroToken(config);
      } catch (refreshError) {
        console.error('Failed to refresh Xero token:', refreshError);
        return res.status(400).json({ error: 'Xero token expired and refresh failed. Please reconnect to Xero.' });
      }
    }

    // Get invoice data (same as preview)
    const result = await client.query(`
      SELECT 
        h.id,
        COALESCE(r.first_name, referrer.first_name) AS first_name,
        COALESCE(r.last_name, referrer.last_name) AS last_name,
        h.submitted_date as timestamp,
        COALESCE(referrer.company, c.company_name) as client_company,
        referrer.company_id,
        c.company_name as referrer_company_name,
        s.name as site,
        s.id as site_id
      FROM assessments h
      LEFT JOIN referrals r ON h.referral_id = r.id
      LEFT JOIN users referrer ON r.referrer_id = referrer.id
      LEFT JOIN companies c ON referrer.company_id = c.id AND c.is_archived = false
      LEFT JOIN sites s ON r.site_id = s.id
      WHERE COALESCE(referrer.company, c.company_name) = $1
        AND h.submitted_date >= $2
        AND h.submitted_date <= $3
      ORDER BY h.submitted_date DESC
    `, [company, startDate, endDate]);

    // Get provider company ID for the client
    const providerResult = await client.query(
      `SELECT pc.provider_id
       FROM provider_clients pc
       JOIN companies c ON pc.company_id = c.id AND c.is_archived = false
       WHERE c.company_name = $1
       LIMIT 1`,
      [company]
    );

    let providerCompanyId = decoded.company_id; // fallback
    if (providerResult.rows.length > 0) {
      providerCompanyId = providerResult.rows[0].provider_id;
    }

    // Get billing rates and xero contact names using the provider company ID
    const ratesResult = await client.query(
      'SELECT client_company, xero_contact_name, billing_rate FROM xero_contact_mapping WHERE company_id = $1',
      [providerCompanyId]
    );

    const rates = {};
    const contactNames = {};
    ratesResult.rows.forEach(row => {
      rates[row.client_company] = parseFloat(row.billing_rate) || 0;
      contactNames[row.client_company] = row.xero_contact_name;
    });
    
    console.log('💰 Billing rates found:', rates);
    console.log('📇 Contact names found:', contactNames);
    console.log('🏢 Company being invoiced:', company);

    // Calculate total
    const totalAmount = result.rows.reduce((sum, row) => {
      const rate = rates[row.client_company] || 0;
      return sum + rate;
    }, 0);
    
    console.log('💵 Total amount calculated:', totalAmount);
    
    // Warn if no billing rate found
    if (totalAmount === 0) {
      console.warn('⚠️ No billing rate found for company:', company);
      console.warn('⚠️ Available rates:', Object.keys(rates));
    }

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
      // Multiple line items for itemised invoice - one per assessment
      result.rows.forEach(row => {
        const clientCompany = row.client_company || 'Unknown';
        const rate = rates[clientCompany] || 0;
        const patientName = `${row.first_name || ''} ${row.last_name || ''}`.trim() || 'Unknown Patient';
        const site = row.site || 'No Site';
        const date = new Date(row.timestamp).toLocaleDateString();
        
        lineItems.push({
          Description: `Drug Interaction Assessment - ${patientName} - ${site} (${date})`,
          Quantity: 1,
          UnitAmount: rate,
          AccountCode: '200' // Revenue account code
        });
      });

      console.log(`📊 Created ${lineItems.length} line items for itemised invoice`);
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

    // Debug logging
    console.log('📋 Invoice data being sent to Xero:', JSON.stringify(invoiceData, null, 2));
    console.log('🔑 Using Xero tenant ID:', config.xero_tenant_id);
    console.log('🌐 Xero API URL:', `${XERO_API_URL}/Invoices`);
    
    // Validate that we have line items
    if (!lineItems || lineItems.length === 0) {
      throw new Error('No line items to invoice - check that assessments exist for the selected date range and company');
    }

    // Call Xero API to create invoice
    const xeroResponse = await fetch(`${XERO_API_URL}/Invoices`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${config.xero_access_token}`,
        'Xero-tenant-id': config.xero_tenant_id,
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify({ Invoices: [invoiceData] })
    });

    if (!xeroResponse.ok) {
      const errorText = await xeroResponse.text();
      console.error('Xero API error:', errorText);
      console.error('Response status:', xeroResponse.status);
      console.error('Response headers:', Object.fromEntries(xeroResponse.headers.entries()));
      throw new Error(`Failed to create Xero invoice: ${xeroResponse.status} - ${errorText}`);
    }

    // Check response content type and parse accordingly
    const contentType = xeroResponse.headers.get('content-type');
    let xeroResult;
    
    if (contentType && contentType.includes('application/json')) {
      xeroResult = await xeroResponse.json();
    } else if (contentType && contentType.includes('xml')) {
      // Parse XML response (Xero sometimes returns XML even when requesting JSON)
      const responseText = await xeroResponse.text();
      console.log('Xero returned XML, parsing for invoice ID...');
      
      // Extract invoice ID from XML using regex
      const invoiceIdMatch = responseText.match(/<InvoiceID>([^<]+)<\/InvoiceID>/);
      const invoiceNumberMatch = responseText.match(/<InvoiceNumber>([^<]+)<\/InvoiceNumber>/);
      
      if (invoiceIdMatch) {
        xeroResult = {
          Invoices: [{
            InvoiceID: invoiceIdMatch[1],
            InvoiceNumber: invoiceNumberMatch ? invoiceNumberMatch[1] : null
          }]
        };
        console.log('✅ Successfully parsed XML response, Invoice ID:', invoiceIdMatch[1]);
      } else {
        throw new Error('Failed to extract Invoice ID from XML response');
      }
    } else {
      const responseText = await xeroResponse.text();
      console.error('Xero API returned unexpected response format:', contentType);
      console.error('Response content:', responseText);
      throw new Error(`Xero API returned invalid response format. Expected JSON or XML, got: ${contentType}`);
    }
    const xeroInvoiceId = xeroResult.Invoices[0].InvoiceID;

    // Save to invoice generation history first
    const invoiceGenerationResult = await client.query(`
      INSERT INTO invoice_generation_history 
      (provider_id, client_company, start_date, end_date, total_amount, xero_invoice_id, status, invoice_type)
      VALUES ($1, $2, $3, $4, $5, $6, 'sent', $7)
      RETURNING id
    `, [decoded.userId, company, startDate, endDate, totalAmount, xeroInvoiceId, invoiceType]);

    const invoiceGenerationId = invoiceGenerationResult.rows[0].id;

    // Update individual assessment records
    await client.query(`
      UPDATE assessments 
      SET invoice_id = $1, 
          invoiced_at = NOW() AT TIME ZONE \'UTC\',
          billing_rate = $2,
          invoice_batch_id = $3
      WHERE id = ANY($4)
    `, [xeroInvoiceId, totalAmount / result.rows.length, invoiceGenerationId, result.rows.map(r => r.id)]);

    // Create invoice details records for granular tracking
    for (const row of result.rows) {
      await client.query(`
        INSERT INTO invoice_details (invoice_generation_id, assessment_id, billing_rate)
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

// Get invoice generation history with detailed breakdown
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
        COUNT(id.assessment_id) as assessments_included,
        STRING_AGG(DISTINCT h.invoice_id, ', ') as invoice_ids
      FROM invoice_generation_history igh
      LEFT JOIN invoice_details id ON igh.id = id.invoice_generation_id
      LEFT JOIN assessments h ON id.assessment_id = h.id
      WHERE igh.provider_id = $1
      GROUP BY igh.id, igh.client_company, igh.start_date, igh.end_date, 
               igh.total_amount, igh.xero_invoice_id, igh.status, igh.created_at
      ORDER BY igh.created_at DESC
    `, [decoded.userId]);

    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching detailed invoice generation history:', error);
    res.status(500).json({ error: 'Failed to fetch invoice generation history' });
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
      FROM assessments h
      LEFT JOIN referrals r ON h.referral_id = r.id
      LEFT JOIN users referrer ON r.referrer_id = referrer.id
      LEFT JOIN companies c ON referrer.company_id = c.id AND c.is_archived = false
      WHERE COALESCE(referrer.company, c.company_name) = $1
        AND h.submitted_date >= $2
        AND h.submitted_date <= $3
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

// Get billing rates for invoice generation (general endpoint, not Xero-specific)
app.get('/api/billing-rates', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;

  try {
    // Get billing rates for all client companies accessible by this user
    const ratesResult = await client.query(`
      SELECT DISTINCT client_company, billing_rate 
      FROM xero_contact_mapping 
      WHERE provider_id = $1 OR company_id = $2
      ORDER BY client_company
    `, [decoded.userId, decoded.userId]);

    const rates = {};
    ratesResult.rows.forEach(row => {
      rates[row.client_company] = parseFloat(row.billing_rate) || 0;
    });

    res.json(rates);
  } catch (error) {
    console.error('Error fetching billing rates:', error);
    res.status(500).json({ error: 'Failed to fetch billing rates' });
  }
});

// Create or update billing rate for a client company (general endpoint)
app.post('/api/billing-rates', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;

  const { clientCompany, billingRate } = req.body;
  
  if (!clientCompany || billingRate === undefined || billingRate === null) {
    return res.status(400).json({ error: 'Missing client company or billing rate' });
  }

  try {
    // Insert or update billing rate in the contact mapping table
    // This table is used for both Xero and general billing rate storage
    await client.query(`
      INSERT INTO xero_contact_mapping (company_id, client_company, billing_rate)
      VALUES ($1, $2, $3)
      ON CONFLICT (company_id, client_company)
      DO UPDATE SET billing_rate = EXCLUDED.billing_rate
    `, [decoded.company_id, clientCompany, parseFloat(billingRate)]);

    res.json({ message: 'Billing rate updated successfully' });
  } catch (error) {
    console.error('Error updating billing rate:', error);
    res.status(500).json({ error: 'Failed to update billing rate' });
  }
});

// Export invoice data to Excel
app.post('/api/xero/export-excel', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;

  const { company, startDate, endDate, clients, invoiceType = 'bulk' } = req.body;

  try {
    // Get invoice data (same as preview)
    let query = `
      SELECT 
        h.id,
        COALESCE(r.first_name, referrer.first_name) AS first_name,
        COALESCE(r.last_name, referrer.last_name) AS last_name,
        h.submitted_date as timestamp,
        COALESCE(referrer.company, c.company_name) as client_company,
        COALESCE(r.email, referrer.email) as email,
        COALESCE(r.role, referrer.role) as role,
        s.name as site
      FROM assessments h
      LEFT JOIN referrals r ON h.referral_id = r.id
      LEFT JOIN users referrer ON r.referrer_id = referrer.id
      LEFT JOIN companies c ON referrer.company_id = c.id AND c.is_archived = false
      LEFT JOIN sites s ON r.site_id = s.id
      WHERE COALESCE(referrer.company, c.company_name) = $1
        AND h.submitted_date >= $2
        AND h.submitted_date <= $3
    `;
    
    let params = [company, startDate, endDate];
    
    // Add client filtering if specific clients are selected
    if (clients && clients.length > 0) {
      query += ` AND COALESCE(referrer.company, c.company_name) = ANY($4)`;
      params.push(clients);
    }
    
    query += ` ORDER BY h.submitted_date DESC`;

    const result = await client.query(query, params);

    // Get billing rates
    const ratesResult = await client.query(
      'SELECT client_company, billing_rate FROM xero_contact_mapping WHERE company_id = $1',
      [decoded.company_id]
    );

    const rates = {};
    ratesResult.rows.forEach(row => {
      rates[row.client_company] = parseFloat(row.billing_rate) || 0;
    });

    // Create Excel workbook
    const workbook = XLSX.utils.book_new();

    if (invoiceType === 'bulk') {
      // Create bulk invoice sheet
      const bulkData = [
        ['Invoice Summary'],
        ['Company', company],
        ['Period', `${startDate} to ${endDate}`],
        ['Invoice Type', 'Bulk'],
        ['Total Assessments', result.rows.length],
        ['Total Amount', result.rows.reduce((sum, row) => sum + (rates[row.client_company] || 0), 0)],
        [''],
        ['Assessment Details'],
        ['ID', 'First Name', 'Last Name', 'Email', 'Role', 'Site', 'Client Company', 'Assessment Date', 'Billing Rate', 'Amount']
      ];

      result.rows.forEach(row => {
        const rate = rates[row.client_company] || 0;
        bulkData.push([
          row.id,
          row.first_name || '',
          row.last_name || '',
          row.email || '',
          row.role || '',
          row.site || '',
          row.client_company || '',
          new Date(row.timestamp).toLocaleDateString(),
          rate,
          rate
        ]);
      });

      const bulkSheet = XLSX.utils.aoa_to_sheet(bulkData);
      XLSX.utils.book_append_sheet(workbook, bulkSheet, 'Bulk Invoice');

    } else {
      // Create itemised invoice sheet
      const itemisedData = [
        ['Invoice Summary'],
        ['Company', company],
        ['Period', `${startDate} to ${endDate}`],
        ['Invoice Type', 'Itemised'],
        ['Total Assessments', result.rows.length],
        ['Total Amount', result.rows.reduce((sum, row) => sum + (rates[row.client_company] || 0), 0)],
        [''],
        ['Client Breakdown']
      ];

      // Group by client for itemised view
      const clientBreakdown = {};
      result.rows.forEach(row => {
        const clientName = row.client_company || 'Unknown';
        if (!clientBreakdown[clientName]) {
          clientBreakdown[clientName] = {
            name: clientName,
            assessments: 0,
            rate: rates[clientName] || 0,
            amount: 0,
            details: []
          };
        }
        clientBreakdown[clientName].assessments++;
        clientBreakdown[clientName].amount += rates[clientName] || 0;
        clientBreakdown[clientName].details.push(row);
      });

      // Add client summary
      itemisedData.push(['Client', 'Assessments', 'Rate per Assessment', 'Total Amount']);
      Object.values(clientBreakdown).forEach(client => {
        itemisedData.push([
          client.name,
          client.assessments,
          client.rate,
          client.amount
        ]);
      });

      itemisedData.push(['']);
      itemisedData.push(['Detailed Assessment List']);
      itemisedData.push(['ID', 'First Name', 'Last Name', 'Email', 'Role', 'Site', 'Client Company', 'Assessment Date', 'Billing Rate', 'Amount']);

      result.rows.forEach(row => {
        const rate = rates[row.client_company] || 0;
        itemisedData.push([
          row.id,
          row.first_name || '',
          row.last_name || '',
          row.email || '',
          row.role || '',
          row.site || '',
          row.client_company || '',
          new Date(row.timestamp).toLocaleDateString(),
          rate,
          rate
        ]);
      });

      const itemisedSheet = XLSX.utils.aoa_to_sheet(itemisedData);
      XLSX.utils.book_append_sheet(workbook, itemisedSheet, 'Itemised Invoice');
    }

    // Generate Excel file buffer
    const excelBuffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });

    // Set response headers for file download
    const filename = `Invoice_${company}_${startDate}_to_${endDate}_${invoiceType}.xlsx`;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', excelBuffer.length);

    res.send(excelBuffer);

  } catch (error) {
    console.error('Error exporting to Excel:', error);
    res.status(500).json({ error: 'Failed to export to Excel' });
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
    COALESCE(r.first_name, referrer.first_name) AS first_name,
    COALESCE(r.last_name, referrer.last_name) AS last_name,
    COALESCE(r.date_of_birth, referrer.date_of_birth) AS date_of_birth,
    h.submitted_date as timestamp,
    $2::text AS rate
  FROM assessments h
  LEFT JOIN referrals r ON h.referral_id = r.id
  LEFT JOIN users referrer ON r.referrer_id = referrer.id
  WHERE COALESCE(referrer.company) = $1
  ORDER BY h.submitted_date DESC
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
    'approvals', 'assessments', 'audit_trail', 'branding_settings', 'brands',
    'companies', 'company_hierarchy', 'drugs', 'drugs_not_found', 'enquiries',
    'generics', 'interactions', 'invoice_details', 'invoice_generation_history',
    'oauth_app_config', 'oauth_credentials', 'password_resets', 'provider_clients',
    'provider_logos', 'referrals', 'sites', 'sms_settings', 'smtp_settings',
    'users', 'xero_config', 'xero_contact_mapping'
  ];
  if (!SAFE_TABLES.includes(table)) {
    return res.status(403).json({ error: 'Table access not allowed' });
  }

  try {
    let result;
    if (table === 'drugs') {
      // For drugs table, include generic level
      result = await client.query(`
        SELECT d.*, g.level_value as generic_level
        FROM drugs d
        LEFT JOIN generics g ON d.generic_id = g.id
        ORDER BY d.id
      `);
    } else if (table === 'provider_clients') {
      // provider_clients doesn't have an id column - use composite key
      result = await client.query(`SELECT * FROM ${table} ORDER BY provider_id, company_id`);
    } else {
      // Try to order by id, fall back to no order if id doesn't exist
      try {
        result = await client.query(`SELECT * FROM ${table} ORDER BY id`);
      } catch (orderErr) {
        // If ORDER BY id fails, try without ordering
        result = await client.query(`SELECT * FROM ${table}`);
      }
    }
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
    'approvals', 'assessments', 'audit_trail', 'branding_settings', 'brands',
    'companies', 'company_hierarchy', 'drugs', 'drugs_not_found', 'enquiries',
    'generics', 'interactions', 'invoice_details', 'invoice_generation_history',
    'oauth_app_config', 'oauth_credentials', 'password_resets', 'provider_clients',
    'provider_logos', 'referrals', 'sites', 'sms_settings', 'smtp_settings',
    'users', 'xero_config', 'xero_contact_mapping'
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
      `SELECT id FROM companies WHERE access_code = $1 AND is_archived = false`,
      [accessCode.trim()]
    );

    if (!clientRes.rows.length) {
      return res.status(401).json({ error: 'Invalid access code.' });
    }

    const company_id = clientRes.rows[0].id;

    const employerRes = await client.query(
      `SELECT id, email FROM users
       WHERE company_id = $1
         AND is_admin = false
         AND (category IS NULL OR category NOT IN ('Clinician'))
       LIMIT 1`,
      [company_id]
    );

    if (!employerRes.rows.length) {
      return res.status(404).json({ error: 'No referrer available for this company.' });
    }

    const referrer_id = employerRes.rows[0].id;

    // Look up site_id if site name is provided
    let siteId = null;
    if (site) {
      const siteResult = await client.query(
        'SELECT id FROM sites WHERE name ILIKE $1 AND company_id = $2 LIMIT 1',
        [site, company_id]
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
             referrer_id, first_name, last_name, email, role, site_id, date_of_birth, token, can_submit, company_id, access_code
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, gen_random_uuid()::text, true, $8, $9)
           RETURNING id, token`,
          [
            referrer_id,
            first_name.trim(),
            last_name.trim(),
            email.trim().toLowerCase(),
            role || null,
            siteId,
            date_of_birth || null,
            company_id,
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

    // Create assessment record for this referral case immediately (if it doesn't exist)
    const existingAssessment = await client.query(
      `SELECT id FROM assessments WHERE referral_id = $1 AND is_active = true LIMIT 1`,
      [referralId]
    );

    if (existingAssessment.rows.length === 0) {
      await client.query(
        `INSERT INTO assessments (
          referral_id, selected_drugs, created_date, submitted_date, is_active, stage, case_type
        ) VALUES ($1, $2, NOW() AT TIME ZONE \'UTC\', NOW() AT TIME ZONE \'UTC\', true, 'awaiting-submission', 'initial')`,
        [
          referralId,
          '[]' // Empty drug data - will be populated on submission
        ]
      );
    }


    // Get company information for the access code
    const companyRes = await client.query(
      `SELECT id, company_name FROM companies WHERE access_code = $1 AND is_archived = false`,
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
      `SELECT id, company_name FROM companies WHERE access_code = $1 AND is_archived = false`,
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
        u.first_name,
        u.last_name,
        u.category, 
        u.company_id, 
        u.company, 
        u.is_admin,
        u.timezone,
        u.is_approver,
        c.access_code AS client_access_code,
        c.timezone AS company_timezone,
        c.category AS company_category
      FROM users u
      LEFT JOIN companies c ON u.company_id = c.id AND c.is_archived = false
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
      { value: 'Australia/Brisbane', label: 'UTC +10 (Brisbane)' },
      { value: 'Australia/Sydney', label: 'UTC +10/+11 (Sydney)' },
      { value: 'Pacific/Auckland', label: 'UTC +12/+13 (Auckland)' }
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
      'Australia/Sydney', 'Australia/Brisbane', 'Australia/Perth', 'Pacific/Auckland'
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
  if (!user) return; // verifyToken already sent response
  if (!user.is_admin) {
    return res.status(403).json({ error: 'Admin access required' });
  }

  const { timezone, company_id } = req.body;
  if (!timezone || !company_id) {
    return res.status(400).json({ error: 'Timezone and company_id are required' });
  }

  try {
    // Validate timezone format
    const validTimezones = [
      'UTC', 'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles',
      'Europe/London', 'Europe/Paris', 'Europe/Berlin', 'Asia/Tokyo', 'Asia/Shanghai',
      'Australia/Sydney', 'Australia/Brisbane', 'Australia/Perth', 'Pacific/Auckland'
    ];
    
    if (!validTimezones.includes(timezone)) {
      return res.status(400).json({ error: 'Invalid timezone' });
    }

    // Check if user has access to this client
    const accessCheck = await client.query(
      `SELECT 1 FROM users WHERE id = $1 AND (company_id = $2 OR is_admin = true)`,
      [user.userId, company_id]
    );

    if (accessCheck.rows.length === 0) {
      return res.status(403).json({ error: 'Access denied to this client' });
    }

    const result = await client.query(
      `UPDATE companies SET timezone = $1 WHERE id = $2 RETURNING timezone`,
      [timezone, company_id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Client not found' });
    }

    // ✅ Audit log
    await logAudit(client, {
      userId: user.userId,
      action: 'update_company_timezone',
      targetTable: 'companies',
      targetId: company_id,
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
  if (!user) return; // verifyToken already sent response
  if (!user.is_admin) return res.status(403).send('Access Denied');

  const { provider_id, company_id } = req.body;
  if (!provider_id || !company_id) return res.status(400).send('Missing fields');

  try {
    await pool.query(`
      INSERT INTO provider_clients (provider_id, company_id, created_at)
      VALUES ($1, $2, CURRENT_TIMESTAMP)
      ON CONFLICT DO NOTHING
    `, [provider_id, company_id]);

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
  if (!user) return; // verifyToken already sent response
  if (!user.is_admin) return res.status(403).send('Access Denied');

  const { provider_id, company_id } = req.body;
  if (!provider_id || !company_id) return res.status(400).send('Missing fields');

  try {
    const result = await pool.query(`
      DELETE FROM provider_clients 
      WHERE provider_id = $1 AND company_id = $2
    `, [provider_id, company_id]);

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
  if (!user) return; // verifyToken already sent response
  if (!user.is_admin) return res.status(403).send('Access Denied');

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
  if (!user) return; // verifyToken already sent response
  if (!user.is_admin) return res.status(403).send('Access Denied');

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
      'SELECT company_id FROM users WHERE id = $1',
      [user.userId]
    );
    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const providerClientId = userResult.rows[0].company_id;

    const clientIdsResult = await pool.query(
      'SELECT company_id FROM provider_clients WHERE provider_id = $1',
      [providerClientId]
    );

    const clientIds = clientIdsResult.rows.map(r => r.company_id);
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
      FROM companies c
      LEFT JOIN companies parent ON c.parent_company_id = parent.id AND parent.is_archived = false
      LEFT JOIN users u ON u.company_id = c.id AND u.is_admin = false
      LEFT JOIN referrals ref ON ref.referrer_id = u.id
      LEFT JOIN assessments r ON r.referral_id = ref.id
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

    let result;

    // Platform admins can see all audit records
    if (decoded.is_admin && decoded.company_category === 'platform') {
      result = await client.query(`
        SELECT
          at.*,
          u.username,
          u.category AS user_category,
          c.company_name AS user_company
        FROM audit_trail at
        LEFT JOIN users u ON u.id = at.user_id
        LEFT JOIN companies c ON u.company_id = c.id AND c.is_archived = false
        ORDER BY at.timestamp DESC
        LIMIT 500
      `);
    } else if (decoded.is_admin && decoded.company_category === 'provider') {
      // Provider admins can only see audit records from their provider and linked clients
      result = await client.query(`
        SELECT
          at.*,
          u.username,
          u.category AS user_category,
          c.company_name AS user_company
        FROM audit_trail at
        LEFT JOIN users u ON u.id = at.user_id
        LEFT JOIN companies c ON u.company_id = c.id AND c.is_archived = false
        WHERE u.company_id = $1
           OR u.company_id IN (
             SELECT company_id 
             FROM provider_clients 
             WHERE provider_id = $1
           )
        ORDER BY at.timestamp DESC
        LIMIT 500
      `, [decoded.company_id]);
    } else {
      // Regular referrers should not have access to audit trail
      return res.status(403).json({ error: 'Forbidden' });
    }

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
    console.log(`🔍 Looking up user with email: ${email}`);
    
    const userRes = await client.query(
      `SELECT id, first_name, company_id, email, username FROM users WHERE email ILIKE $1 ORDER BY id LIMIT 1`,
      [email]
    );
    console.log(`🔍 User lookup result:`, userRes.rows);
    
    if (userRes.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const user = userRes.rows[0];
    console.log(`🔍 Found user: ${user.username} (ID: ${user.id}) with company_id: ${user.company_id}`);
    const token = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString(); // 1 hour from now in UTC



    // Step 2: Insert token into password_resets
    await client.query(
      `INSERT INTO password_resets (user_id, token, expires_at)
       VALUES ($1, $2, $3::timestamp with time zone AT TIME ZONE 'UTC')`,
      [user.id, token, expiresAt]
    );

    // Step 3: Fetch SMTP settings using unified approach
    let transporter;
    try {
      if (user.company_id) {
        // Use the unified getSmtpTransporter function with fallback enabled
        transporter = await getSmtpTransporter(user.company_id, client, true);
      } else {
        // Fallback to default if no company_id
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

    // Step 4: Get company branding for dynamic email content
    let companyBranding = 'ReadyMedGo';
    if (user.company_id) {
      try {
        console.log(`🔍 Getting branding for user company_id: ${user.company_id}`);
        
        // First check if this is a client company and get their provider
        const providerRes = await client.query(
          `SELECT pc.provider_id, c.company_name as provider_name 
           FROM provider_clients pc 
           JOIN companies c ON pc.provider_id = c.id AND c.is_archived = false
           WHERE pc.company_id = $1 LIMIT 1`,
          [user.company_id]
        );
        
        console.log(`🔍 Provider query result:`, providerRes.rows);
        
        if (providerRes.rows.length > 0) {
          // This is a client company, use the provider name
          companyBranding = providerRes.rows[0].provider_name;
          console.log(`✅ Using provider branding: ${companyBranding}`);
        } else {
          // Check if this is a provider company itself
          const companyRes = await client.query(
            'SELECT company_name, category FROM companies WHERE id = $1 AND is_archived = false',
            [user.company_id]
          );
          console.log(`🔍 Company query result:`, companyRes.rows);
          
          if (companyRes.rows.length > 0) {
            const company = companyRes.rows[0];
            if (company.category === 'provider') {
              companyBranding = company.company_name;
              console.log(`✅ Using company branding: ${companyBranding}`);
            }
            // If it's a platform company or client company without provider, keep ReadyMedGo
          }
        }
        
        console.log(`🎯 Final branding: ${companyBranding}`);
      } catch (brandingErr) {
        console.error('Failed to get company branding:', brandingErr);
        // Fall back to default branding
      }
    }

    // Step 5: Send email
    const FRONTEND = process.env.FRONTEND_URL || 'http://localhost:5173';
    const link = `${FRONTEND}/reset-password?token=${token}`;

    console.log(`📧 Sending email with branding: "${companyBranding}"`);
    console.log(`📧 Email HTML signature: "— The ${companyBranding} Team"`);

    // Get the from address using the helper function
    const fromAddress = await getFromEmailAddress(user.company_id, client);
    console.log(`📧 [resetPassword] Using from address: ${fromAddress}`);
    
    await transporter.sendMail({
      from: fromAddress,
      to: email,
      subject: 'Reset Your Password',
      html: `
        <p>Hello ${user.first_name || ''},</p>
        <p>An admin has requested a password reset for your account.</p>
        <p>You can reset your password by clicking the button below:</p>
        <div style="text-align: left; margin: 30px 0;">
          <a href="${link}" style="display: inline-block; background-color: #007bff; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; font-weight: bold;">Reset Password</a>
        </div>
        <p>This link will expire in 1 hour.</p>
        <p>If you did not request this, you can ignore this email.</p>
        <p>— The ${companyBranding} Team</p>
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
  if (!user) return; // verifyToken already sent response
  if (!user.is_admin) {
    return res.status(403).json({ error: 'Access denied' });
  }

  try {
    let query;
    let params;

    if (user.category === 'admin' && user.company_category === 'platform') {
      // Platform admin: return all users
      query = `
        SELECT 
          u.id, u.first_name, u.last_name, u.role, u.category, u.email, u.date_of_birth, u.two_factor_enabled, u.username,
          u.created_at, c.company_name AS company, u.timezone, u.is_approver, u.notify_of_approvals
        FROM users u
        JOIN companies c ON u.company_id = c.id AND c.is_archived = false
        ORDER BY c.company_name, u.last_name, u.first_name
      `;
      params = [];
    } else if (user.category === 'admin' && user.company_category === 'provider') {
      // Provider admin: return users from their own provider company + linked client companies
      query = `
        SELECT 
          u.id, u.first_name, u.last_name, u.role, u.category, u.email, u.date_of_birth, u.two_factor_enabled, u.username,
          u.created_at, c.company_name AS company, u.timezone, u.is_approver, u.notify_of_approvals
        FROM users u
        JOIN companies c ON u.company_id = c.id AND c.is_archived = false
        WHERE c.id = $1 OR c.id IN (
          SELECT company_id FROM provider_clients WHERE provider_id = $1
        )
        ORDER BY c.company_name, u.last_name, u.first_name
      `;
      params = [user.company_id];
    } else if (user.category === 'provider') {
      // Provider user: return users from their own provider company + linked client companies
      query = `
        SELECT 
          u.id, u.first_name, u.last_name, u.role, u.category, u.email, u.date_of_birth, u.two_factor_enabled, u.username,
          u.created_at, c.company_name AS company, u.timezone, u.is_approver, u.notify_of_approvals
        FROM users u
        JOIN companies c ON u.company_id = c.id AND c.is_archived = false
        WHERE c.id = $1 OR c.id IN (
          SELECT company_id FROM provider_clients WHERE provider_id = $1
        )
        ORDER BY c.company_name, u.last_name, u.first_name
      `;
      params = [user.company_id];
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
      `SELECT user_id, expires_at AT TIME ZONE 'UTC' as expires_at FROM password_resets WHERE token = $1 LIMIT 1`,
      [token]
    );

    if (resetRes.rows.length === 0) {
      return res.status(400).json({ error: 'Invalid or expired token' });
    }

    const { user_id, expires_at } = resetRes.rows[0];
    
    // Convert both times to UTC timestamps for accurate comparison
    const expirationTime = new Date(expires_at).getTime();
    const currentTime = Date.now();
    
    // Debug logging for token expiration
    console.log('Token expiration check:', {
      token,
      expires_at,
      expirationTime,
      currentTime,
      timeRemaining: expirationTime - currentTime,
      isExpired: expirationTime < currentTime
    });
    
    if (expirationTime < currentTime) {
      return res.status(400).json({ error: 'Token has expired' });
    }

    const hashed = await bcrypt.hash(password, 10);
    await client.query(`UPDATE users SET password_hash = $1 WHERE id = $2`, [hashed, user_id]);
    await client.query(`DELETE FROM password_resets WHERE token = $1`, [token]);

    res.json({ message: 'Password updated' });
  } catch (err) {
    console.error('/api/submitReset error:', err);
    res.status(500).json({ error: 'Server error updating password' });
  }
});

/**************************************************************************************************************************************************************************
 * /api/validateResetToken
 **************************************************************************************************************************************************************************/

app.get('/api/validateResetToken', async (req, res) => {
  const { token } = req.query;
  if (!token) {
    return res.status(400).json({ error: 'Token required' });
  }

  try {
    const resetRes = await client.query(
      `SELECT user_id, expires_at AT TIME ZONE 'UTC' as expires_at FROM password_resets WHERE token = $1 LIMIT 1`,
      [token]
    );

    if (resetRes.rows.length === 0) {
      return res.status(400).json({ error: 'Invalid or expired token' });
    }

    const { expires_at } = resetRes.rows[0];
    const now = new Date();

    if (now > new Date(expires_at)) {
      await client.query(`DELETE FROM password_resets WHERE token = $1`, [token]);
      return res.status(400).json({ error: 'Invalid or expired token' });
    }

    res.json({ message: 'Token is valid' });
  } catch (err) {
    console.error('/api/validateResetToken error:', err);
    res.status(500).json({ error: 'Server error validating token' });
  }
});

/**************************************************************************************************************************************************************************
 * /api/requestPasswordReset (Self-service password reset)
 **************************************************************************************************************************************************************************/

app.post('/api/requestPasswordReset', async (req, res) => {
  const { username, email } = req.body;
  if (!username || !email) {
    return res.status(400).json({ error: 'Username and email required' });
  }

  try {
    // Find user by both username and email (must match)
    const userRes = await client.query(
      'SELECT id, first_name, last_name, email, company_id FROM users WHERE username = $1 AND email = $2 AND is_archived = false',
      [username, email]
    );

    if (userRes.rows.length === 0) {
      // Don't reveal if username/email combination exists or not for security
      return res.json({ message: 'If an account with that username and email exists, a password reset link has been sent.' });
    }

    const user = userRes.rows[0];

    // Generate reset token
    const token = crypto.randomUUID();
    const expiresAt = dayjs().add(1, 'hour').toISOString();

    // Store the reset token
    await client.query(
      `INSERT INTO password_resets (user_id, token, expires_at)
       VALUES ($1, $2, $3::timestamp with time zone AT TIME ZONE 'UTC')`,
      [user.id, token, expiresAt]
    );

    // Get company branding
    let companyBranding = 'ReadyMedGo';
    if (user.company_id) {
      try {
        const providerRes = await client.query(
          `SELECT pc.provider_id, c.company_name as provider_name 
           FROM provider_clients pc 
           JOIN companies c ON pc.provider_id = c.id 
           WHERE pc.company_id = $1`,
          [user.company_id]
        );
        
        if (providerRes.rows.length > 0) {
          companyBranding = providerRes.rows[0].provider_name;
        } else {
          const brandingRes = await client.query(
            'SELECT c.company_name, c.category FROM companies c WHERE c.id = $1 AND c.is_archived = false',
            [user.company_id]
          );
          
          if (brandingRes.rows.length > 0) {
            const company = brandingRes.rows[0];
            if (company.category === 'provider') {
              companyBranding = company.company_name;
            }
          }
        }
      } catch (brandingErr) {
        console.error('Failed to get company branding:', brandingErr);
      }
    }

    // Send reset email
    const transporter = await getSmtpTransporter(user.company_id, client, true);
    const fromAddress = await getFromEmailAddress(user.company_id, client);
    
    const FRONTEND = process.env.FRONTEND_URL || 'http://localhost:5173';
    const resetLink = `${FRONTEND}/reset-password?token=${token}`;

    await transporter.sendMail({
      from: fromAddress,
      to: email,
      subject: `Password Reset Request - ${companyBranding}`,
      html: `
        <h2>Password Reset Request</h2>
        <p>Hello ${user.first_name || 'there'},</p>
        <p>You have requested to reset your password for your ${companyBranding} account.</p>
        <p>Click the button below to reset your password:</p>
        <div style="text-align: left; margin: 30px 0;">
          <a href="${resetLink}" style="display: inline-block; background-color: #007bff; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; font-weight: bold;">Reset Password</a>
        </div>
        <p>This link will expire in 1 hour.</p>
        <p>If you did not request this password reset, you can safely ignore this email.</p>
        <br>
        <p>Best regards,<br>The ${companyBranding} Team</p>
      `
    });

    res.json({ message: 'If an account with that email exists, a password reset link has been sent.' });
  } catch (err) {
    console.error('/api/requestPasswordReset error:', err);
    res.status(500).json({ error: 'Server error processing password reset request' });
  }
});










/**************************************************************************************************************************************************************************
 /api/companies/search for conditional lookup field on worker page
 **************************************************************************************************************************************************************************/
app.get('/api/companies/search', async (req, res) => {
  const user = verifyToken(req, res);
  if (!user) return;
  
  // Allow non-admin users to query their own company
  if (!user.is_admin) {
    const { query } = req.query;
    if (query) {
      try {
        // Allow non-admin users to look up their own company by name or ID
        const result = await pool.query(
          'SELECT id, company_name FROM companies WHERE id = $1 AND is_archived = false AND (LOWER(company_name) LIKE $2 OR id = $1)',
          [user.company_id, `%${query.toLowerCase()}%`]
        );
        return res.json(result.rows);
      } catch (err) {
        console.error('/api/companies lookup error for non-admin:', err);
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
        SELECT id, company_name FROM companies
        WHERE is_archived = false AND LOWER(company_name) LIKE $1
      `;
      if (category) {
        sql += ` AND category = $2`;
        values.push(category);
      }
      sql += ` ORDER BY company_name LIMIT 10`;
      result = await pool.query(sql, values);

    } else if (isProviderAdmin) {
      // restrict provider admin to non-platform companies either linked or created by their own users
      const values = [user.company_id, `%${q}%`];
      let sql = `
        SELECT DISTINCT c.id, c.company_name
        FROM companies c
        LEFT JOIN provider_clients pc ON pc.company_id = c.id AND pc.provider_id = $1
        LEFT JOIN users u ON u.id = c.created_by
        WHERE c.is_archived = false
          AND c.category <> 'platform'
          AND LOWER(c.company_name) LIKE $2
          AND (
            pc.provider_id IS NOT NULL
            OR u.company_id = $1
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
    console.error('/api/companies lookup error:', err);
    res.status(500).json({ error: 'Failed to search companies' });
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
      LEFT JOIN companies c ON s.company_id = c.id AND c.is_archived = false
      WHERE s.is_active = true
    `;
    
    const params = [];
    
    if (company_id) {
      query += ` AND s.company_id = $1`;
      params.push(company_id);
      
      // If user is authenticated, apply additional restrictions
      if (user && !user.is_admin) {
        query += ` AND s.company_id = $2`;
        params.push(user.company_id);
      }
    } else if (user && !user.is_admin) {
      // Non-admin users can only see sites for their own company
      query += ` AND s.company_id = $1`;
      params.push(user.company_id);
    } else if (user && user.category === 'provider') {
      // Provider admins can only see sites for companies linked to their provider
      query += ` AND s.company_id IN (
        SELECT company_id FROM provider_clients WHERE provider_id = $1
      )`;
      params.push(user.company_id);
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
  if (!user) return; // verifyToken already sent response
  if (!user.is_admin) {
    return res.status(403).json({ error: 'Only admins can create sites' });
  }

  const { name, company_id, address, city, state, postal_code, country } = req.body;
  
  if (!name || !company_id) {
    return res.status(400).json({ error: 'Site name and company are required' });
  }

  try {
    const result = await pool.query(`
      INSERT INTO sites (name, company_id, address, city, state, postal_code, country, created_by)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *
    `, [name, company_id, address || null, city || null, state || null, postal_code || null, country || 'Australia', user.userId]);
    
    res.json(result.rows[0]);
  } catch (err) {
    console.error('/api/sites POST error:', err);
    res.status(500).json({ error: 'Failed to create site' });
  }
});

// PUT /api/sites/:id - Update site
app.put('/api/sites/:id', async (req, res) => {
  const user = verifyToken(req, res);
  if (!user) return; // verifyToken already sent response
  if (!user.is_admin) {
    return res.status(403).json({ error: 'Only admins can update sites' });
  }

  const siteId = req.params.id;
  const { name, company_id, address, city, state, postal_code, country } = req.body;
  
  if (!name || !company_id) {
    return res.status(400).json({ error: 'Site name and company are required' });
  }

  try {
    const result = await pool.query(`
      UPDATE sites 
      SET name = $1, company_id = $2, address = $3, city = $4, state = $5, postal_code = $6, country = $7
      WHERE id = $8
      RETURNING *
    `, [name, company_id, address || null, city || null, state || null, postal_code || null, country || 'Australia', siteId]);
    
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
  if (!user) return; // verifyToken already sent response
  if (!user.is_admin) {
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
 // /api/archiveWorker.js
 **************************************************************************************************************************************************************************/
app.post('/api/archiveWorker', async (req, res) => {
  const { token } = req.body;
  if (!token) return res.status(400).json({ error: 'Missing token' });

  try {
    const result = await pool.query(
      `UPDATE referrals SET is_archived = TRUE WHERE token = $1`,
      [token]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Worker not found' });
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
    console.log('🗑️ [archiveCompany] Archiving company:', company);
    
    // Check if company exists and get its ID
    const companyResult = await client.query(
      `SELECT id, company_name FROM companies WHERE company_name = $1 AND is_archived = false`,
      [company]
    );
    
    if (companyResult.rows.length === 0) {
      console.log('❌ [archiveCompany] Company not found:', company);
      return res.status(404).json({ error: 'Company not found' });
    }

    const companyId = companyResult.rows[0].id;
    console.log('🔍 [archiveCompany] Found company ID:', companyId);

    // Archive the company (soft delete)
    const result = await client.query(
      `UPDATE companies SET is_archived = true WHERE id = $1`,
      [companyId]
    );

    console.log('✅ [archiveCompany] Update completed, rows affected:', result.rowCount);

    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Company not found' });
    }

    res.json({ success: true, message: `Company "${company}" archived successfully` });
  } catch (err) {
    console.error('❌ [archiveCompany] Error:', err);
    console.error('❌ Error details:', {
      message: err.message,
      code: err.code,
      detail: err.detail
    });
    res.status(500).json({ error: 'Server error: ' + err.message });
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
 * /api/smtp-settings - Dedicated SMTP settings endpoint for provider admins
 **************************************************************************************************************************************************************************/
app.get('/api/smtp-settings', authenticateAdmin, async (req, res) => {
  try {
    const userId = req.user.id;
    console.log('Resolved user from token:', req.user);

    const clientResult = await client.query(
      `SELECT c.id, c.category FROM companies c
       JOIN users u ON u.company_id = c.id
       WHERE u.id = $1 AND c.is_archived = false`,
      [userId]
    );

    if (!clientResult.rows.length) return res.status(403).json({ error: 'Client not found' });

    const { id: clientId, category } = clientResult.rows[0];
    let rows;

    if (category === 'platform') {
      rows = (await client.query(`SELECT * FROM smtp_settings ORDER BY company_id, is_active DESC`)).rows;
    } else if (category === 'provider') {
      const smtpRows = (await client.query(`SELECT * FROM smtp_settings WHERE company_id = $1 ORDER BY is_active DESC, auth_type`, [clientId])).rows;
      
      // For provider users, enhance all configurations with OAuth status
      for (const smtpSettings of smtpRows) {
        if (smtpSettings.auth_type === 'ms365' || smtpSettings.auth_type === 'gmail') {
          const provider = smtpSettings.auth_type === 'ms365' ? 'microsoft' : 'google';
          
          // Check OAuth app config
          const oauthAppResult = await client.query(
            'SELECT oauth_client_id, oauth_client_secret, redirect_uri FROM oauth_app_config WHERE company_id = $1 AND provider = $2',
            [clientId, provider]
          );
          
          // Check OAuth credentials
          const oauthCredsResult = await client.query(
            'SELECT user_email, expires_at FROM oauth_credentials WHERE company_id = $1 AND provider = $2',
            [clientId, provider]
          );

          const oauthStatus = {
            appConfig: oauthAppResult.rows[0] ? 'configured' : 'missing',
            credentials: oauthCredsResult.rows[0] ? 'configured' : 'missing',
            isComplete: oauthAppResult.rows[0] && oauthCredsResult.rows[0]
          };

          // Update the current configuration with OAuth status
          Object.assign(smtpSettings, { oauthStatus });
        }
      }
      
      rows = smtpRows;
    } else {
      console.log('Access blocked for client category:', category);
      return res.status(500).json({ error: 'Forbidden' });
    }

    res.json(rows);
  } catch (err) {
    console.error('/api/smtp-settings GET error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Activate a specific email configuration
app.post('/api/smtp-settings/:id/activate', authenticateAdmin, async (req, res) => {
  try {
    const userId = req.user.id;
    const configId = req.params.id;

    // Get user's company info
    const clientResult = await client.query(
      `SELECT c.id, c.category FROM companies c
       JOIN users u ON u.company_id = c.id
       WHERE u.id = $1 AND c.is_archived = false`,
      [userId]
    );

    if (!clientResult.rows.length) return res.status(403).json({ error: 'Client not found' });

    const { id: clientId, category } = clientResult.rows[0];

    // Provider can only activate configurations for their own company
    if (category === 'provider' && !req.query.company_id) {
      // For provider users, only allow activating their own company's configurations
    } else if (category === 'provider' && req.query.company_id && parseInt(req.query.company_id) !== clientId) {
      return res.status(403).json({ error: 'Not allowed to modify other companies' });
    }

    const targetCompanyId = req.query.company_id ? parseInt(req.query.company_id) : clientId;

    // Get the configuration to activate
    const configResult = await client.query(
      'SELECT * FROM smtp_settings WHERE id = $1 AND company_id = $2',
      [configId, targetCompanyId]
    );

    if (!configResult.rows.length) {
      return res.status(404).json({ error: 'Configuration not found' });
    }

    // Deactivate all other configurations for this company
    await client.query(
      'UPDATE smtp_settings SET is_active = false WHERE company_id = $1',
      [targetCompanyId]
    );

    // Activate the selected configuration
    await client.query(
      'UPDATE smtp_settings SET is_active = true WHERE id = $1',
      [configId]
    );

    res.json({ success: true, message: 'Configuration activated successfully' });
  } catch (error) {
    console.error('Error activating SMTP configuration:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// POST endpoint for creating/updating SMTP settings
app.post('/api/smtp-settings', authenticateAdmin, async (req, res) => {
  try {
    const user = req.user;
    console.log('Incoming POST to smtp-settings with body:', req.body);
    console.log('Request body keys:', Object.keys(req.body));
    console.log('smtp_pass value:', req.body.smtp_pass);
    console.log('smtp_pass type:', typeof req.body.smtp_pass);

    const companyResult = await client.query(
      `SELECT category FROM companies WHERE id = $1 AND is_archived = false`,
      [user.company_id]
    );
    const clientCategory = companyResult.rows[0]?.category;

    if (clientCategory !== 'platform' && clientCategory !== 'provider') {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const {
      company_id,
      smtp_host,
      smtp_port,
      smtp_user,
      smtp_pass,
      smtp_from,
      auth_type,
      oauthConfig
    } = req.body;
    
    console.log('Destructured values:');
    console.log('  company_id:', company_id);
    console.log('  smtp_host:', smtp_host);
    console.log('  smtp_port:', smtp_port);
    console.log('  smtp_user:', smtp_user);
    console.log('  smtp_pass:', smtp_pass);
    console.log('  smtp_from:', smtp_from);
    console.log('  auth_type:', auth_type);

    // Provider can only create/update settings for their own company
    if (clientCategory === 'provider' && company_id !== user.company_id) {
      return res.status(403).json({ error: 'Not allowed to modify other companies' });
    }

    // Note: OAuth configuration validation is now handled separately
    // Users can save SMTP settings without OAuth config first, then configure OAuth separately
    // This allows for a better UX where users can set up multiple configurations and choose which is active
    
    // For OAuth methods, we'll save the configuration but warn if OAuth settings are incomplete
    if (auth_type === 'ms365' || auth_type === 'gmail') {
      const provider = auth_type === 'ms365' ? 'microsoft' : 'google';
      
      // Check if OAuth app config exists (optional for saving, but required for actual email sending)
      const existingOAuthConfig = await client.query(
        'SELECT id FROM oauth_app_config WHERE company_id = $1 AND provider = $2',
        [company_id, provider]
      );

      if (existingOAuthConfig.rows.length === 0) {
        console.log(`⚠️ Warning: No OAuth app configuration found for ${provider} (company_id: ${company_id}). Email sending will not work until OAuth is configured.`);
      }
    }

    // Check if a configuration already exists for this company and auth_type
    const existingConfig = await client.query(
      `SELECT id FROM smtp_settings WHERE company_id = $1 AND auth_type = $2`,
      [company_id, auth_type]
    );
    
    let result;
    
    if (existingConfig.rows.length > 0) {
      // Update existing configuration
      const configId = existingConfig.rows[0].id;
      console.log(`🔄 [SMTP Settings] Updating existing ${auth_type} configuration (id: ${configId}) for company ${company_id}`);
      
      // Update the existing configuration (don't auto-activate - user must click "Activate")
      result = await client.query(
        `UPDATE smtp_settings
         SET smtp_host = $1, smtp_port = $2, smtp_user = $3, smtp_pass = $4, smtp_from = $5
         WHERE id = $6
         RETURNING *`,
        [smtp_host, smtp_port, smtp_user, smtp_pass ? encrypt(smtp_pass) : null, smtp_from, configId]
      );
    } else {
      // Create new configuration
      console.log(`🆕 [SMTP Settings] Creating new ${auth_type} configuration for company ${company_id}`);
      
      // Create new configuration (don't auto-activate - user must click "Activate")
      result = await client.query(
        `INSERT INTO smtp_settings
         (company_id, smtp_host, smtp_port, smtp_user, smtp_pass, smtp_from, auth_type, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, $7, false) RETURNING *`,
        [company_id, smtp_host, smtp_port, smtp_user, smtp_pass ? encrypt(smtp_pass) : null, smtp_from, auth_type]
      );
    }

    res.json(result.rows[0]);
  } catch (err) {
    console.error('/api/smtp-settings POST error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// New endpoint to check OAuth setup completeness
app.get('/api/oauth-status/:companyId', authenticateAdmin, async (req, res) => {
  try {
    const { companyId } = req.params;
    const user = req.user;

    // Check if user has access to this company
    if (user.category !== 'platform' && user.company_id !== parseInt(companyId)) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Get active SMTP settings
    const smtpResult = await client.query(
      'SELECT auth_type FROM smtp_settings WHERE company_id = $1 AND is_active = true',
      [companyId]
    );

    if (!smtpResult.rows.length) {
      return res.json({ 
        hasEmailConfig: false,
        message: 'No email configuration found'
      });
    }

    const authType = smtpResult.rows[0].auth_type;
    
    if (authType === 'basic') {
      return res.json({
        hasEmailConfig: true,
        authType: 'basic',
        isComplete: true,
        message: 'Basic SMTP configuration is complete'
      });
    }

    // Check OAuth setup for ms365 or gmail
    if (authType === 'ms365' || authType === 'gmail') {
      const provider = authType === 'ms365' ? 'microsoft' : 'google';
      
      // Check OAuth app config
      const oauthAppResult = await client.query(
        'SELECT oauth_client_id, oauth_client_secret, redirect_uri FROM oauth_app_config WHERE company_id = $1 AND provider = $2',
        [companyId, provider]
      );
      
      // Check OAuth credentials (must have refresh_token to be considered complete)
      const oauthCredsResult = await client.query(
        'SELECT user_email, expires_at, refresh_token FROM oauth_credentials WHERE company_id = $1 AND provider = $2',
        [companyId, provider]
      );

      const hasAppConfig = oauthAppResult.rows.length > 0;
      const hasCredentials = oauthCredsResult.rows.length > 0;
      const hasRefreshToken = hasCredentials && oauthCredsResult.rows[0].refresh_token && oauthCredsResult.rows[0].refresh_token !== '';
      const isComplete = hasAppConfig && hasCredentials && hasRefreshToken;

      return res.json({
        hasEmailConfig: true,
        authType: authType,
        provider: provider,
        isComplete: isComplete,
        appConfig: hasAppConfig ? 'configured' : 'missing',
        credentials: hasCredentials ? 'configured' : 'missing',
        message: isComplete 
          ? `${provider} OAuth configuration is complete` 
          : `${provider} OAuth configuration is incomplete - ${!hasAppConfig ? 'app config missing' : ''} ${!hasCredentials ? 'credentials missing' : ''} ${hasCredentials && !hasRefreshToken ? 'refresh token missing - reconnect OAuth' : ''}`.trim()
      });
    }

    res.json({
      hasEmailConfig: true,
      authType: authType,
      isComplete: false,
      message: `Unknown auth type: ${authType}`
    });

  } catch (error) {
    console.error('Error checking OAuth status:', error);
    res.status(500).json({ error: 'Failed to check OAuth status' });
  }
});

// DELETE endpoint for SMTP settings
app.delete('/api/smtp-settings/:id', authenticateAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const user = req.user;

    const result = await client.query(
      `SELECT category FROM companies WHERE id = $1 AND is_archived = false`,
      [user.company_id]
    );
    const clientCategory = result.rows[0]?.category;

    if (clientCategory !== 'platform' && clientCategory !== 'provider') {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const smtpResult = await client.query(
      'SELECT company_id FROM smtp_settings WHERE id = $1',
      [id]
    );

    if (!smtpResult.rows.length) {
      return res.status(404).json({ error: 'SMTP settings not found' });
    }

    if (clientCategory === 'provider' && smtpResult.rows[0].company_id !== user.company_id) {
      return res.status(403).json({ error: 'Not allowed to delete other companies' });
    }

    await client.query('DELETE FROM smtp_settings WHERE id = $1', [id]);
    res.json({ message: 'SMTP settings deleted successfully' });
  } catch (err) {
    console.error('/api/smtp-settings DELETE error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// PUT endpoint for updating individual SMTP settings fields
app.put('/api/smtp-settings/:id', authenticateAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { field, value } = req.body;
    const user = req.user;

    const allowed = ['smtp_host', 'smtp_port', 'smtp_user', 'smtp_pass', 'smtp_from', 'auth_type'];
    if (!allowed.includes(field)) {
      return res.status(400).json({ error: 'Invalid field' });
    }

    const result = await client.query(
      `SELECT category FROM companies WHERE id = $1 AND is_archived = false`,
      [user.company_id]
    );
    const clientCategory = result.rows[0]?.category;

    if (clientCategory !== 'platform' && clientCategory !== 'provider') {
      return res.status(403).json({ error: 'Forbidden' });
    }

    // Provider can only update their own row
    if (clientCategory === 'provider') {
      const check = await client.query(
        `SELECT company_id FROM smtp_settings WHERE id = $1`,
        [id]
      );
      if (!check.rows.length || check.rows[0].company_id !== user.company_id) {
        return res.status(403).json({ error: 'Not allowed to edit this row' });
      }
    }

    await client.query(`UPDATE smtp_settings SET ${field} = $1 WHERE id = $2`, [value, id]);
    res.json({ success: true });
  } catch (err) {
    console.error('/api/smtp-settings PUT error:', err);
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
      `SELECT category FROM companies WHERE id = $1 AND is_archived = false`,
      [user.company_id]
    );
    const clientCategory = result.rows[0]?.category;

    if (clientCategory !== 'platform' && clientCategory !== 'provider') {
      return res.status(403).json({ error: 'Forbidden' });
    }

    // Provider can only update their own row
    if (clientCategory === 'provider') {
      const check = await client.query(
        `SELECT company_id FROM smtp_settings WHERE id = $1`,
        [id]
      );
      if (!check.rows.length || check.rows[0].company_id !== user.company_id) {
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
      `SELECT category FROM companies WHERE id = $1 AND is_archived = false`,
      [user.company_id]
    );
    const clientCategory = result.rows[0]?.category;

    if (clientCategory !== 'platform' && clientCategory !== 'provider') {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const {
      company_id,
      smtp_host,
      smtp_port,
      smtp_user,
      smtp_pass,
      smtp_from,
      auth_type = 'basic'
    } = req.body;

    if (!company_id || !smtp_host || smtp_port === null || smtp_port === '' || isNaN(parseInt(smtp_port))) {
      return res.status(400).json({ error: 'Missing or invalid host or port' });
    }

    // For basic auth, enforce full credential fields
    if (
      auth_type === 'basic' &&
      (!smtp_user || !smtp_pass || !smtp_from)
    ) {
      return res.status(400).json({ error: 'Missing SMTP credentials for basic auth' });
    }

    const numericClientId = parseInt(company_id);
    const numericPort = parseInt(smtp_port);

    const insert = await client.query(
      `INSERT INTO smtp_settings
       (company_id, smtp_host, smtp_port, smtp_user, smtp_pass, smtp_from, auth_type, company_name)
       VALUES ($1, $2, $3, $4, $5, $6, $7, (SELECT company_name FROM companies WHERE id = $1 AND is_archived = false))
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
      `SELECT category FROM companies WHERE id = $1 AND is_archived = false`,
      [user.company_id]
    );
    const clientCategory = result.rows[0]?.category;

    if (clientCategory !== 'platform' && clientCategory !== 'provider') {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const id = req.params.id;

    // Provider can only delete their own row
    if (clientCategory === 'provider') {
      const check = await client.query(
        `SELECT company_id FROM smtp_settings WHERE id = $1`,
        [id]
      );
      if (!check.rows.length || check.rows[0].company_id !== user.company_id) {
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

/**************************************************************************************************************************************************************************
 * Company Branding Check Endpoint
 **************************************************************************************************************************************************************************/

// Check if company has branding settings
app.get('/api/checkCompanyBranding', async (req, res) => {
  const user = verifyToken(req, res);
  if (!user) return;

  try {
    const { company } = req.query;
    if (!company) {
      return res.status(400).json({ error: 'Company name is required' });
    }

    // Get company ID first
    const companyRes = await client.query('SELECT id FROM companies WHERE company_name = $1', [company]);
    if (companyRes.rows.length === 0) {
      return res.status(404).json({ error: 'Company not found' });
    }

    const companyId = companyRes.rows[0].id;

    // Check if branding settings exist for this company
    const brandingRes = await client.query('SELECT company_id FROM branding_settings WHERE company_id = $1', [companyId]);
    const hasBranding = brandingRes.rows.length > 0;

    res.json({ hasBranding });
  } catch (err) {
    console.error('Error checking company branding:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

/**************************************************************************************************************************************************************************
 * SMS Settings Endpoints
 **************************************************************************************************************************************************************************/

// GET endpoint for SMS settings
app.get('/api/sms-settings', authenticateAdmin, async (req, res) => {
  try {
    const user = req.user;
    const { category } = req.query;
    
    let rows;

    if (category === 'platform') {
      rows = (await client.query(`SELECT * FROM sms_settings ORDER BY company_id, is_active DESC`)).rows;
    } else if (category === 'provider') {
      const smsRows = (await client.query(`SELECT * FROM sms_settings WHERE company_id = $1 ORDER BY is_active DESC`, [user.company_id])).rows;
      rows = smsRows;
    } else {
      return res.status(400).json({ error: 'Invalid category' });
    }

    res.json(rows);
  } catch (err) {
    console.error('/api/sms-settings GET error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// POST endpoint for creating/updating SMS settings
app.post('/api/sms-settings', authenticateAdmin, async (req, res) => {
  try {
    const user = req.user;
    console.log('Incoming POST to sms-settings with body:', req.body);

    const result = await client.query(
      `SELECT category FROM companies WHERE id = $1 AND is_archived = false`,
      [user.company_id]
    );
    const clientCategory = result.rows[0]?.category;

    if (clientCategory !== 'platform' && clientCategory !== 'provider') {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const {
      company_id,
      provider = 'azure',
      account_sid,
      auth_token,
      phone_number,
      api_key,
      endpoint_url
    } = req.body;

    if (!company_id || !phone_number) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    // Validate provider-specific fields
    if (provider === 'twilio' && (!account_sid || !auth_token)) {
      return res.status(400).json({ error: 'Missing Twilio credentials' });
    }

    if (provider === 'azure' && !api_key) {
      return res.status(400).json({ error: 'Missing Azure credentials' });
    }

    // Deactivate all existing configurations for this company
    await client.query(
      `UPDATE sms_settings SET is_active = false WHERE company_id = $1`,
      [company_id]
    );
    
    // Create new active configuration
    const result2 = await client.query(
      `INSERT INTO sms_settings
       (company_id, provider, account_sid, auth_token, phone_number, api_key, endpoint_url, is_active, company_name)
       VALUES ($1, $2, $3, $4, $5, $6, $7, true, (SELECT company_name FROM companies WHERE id = $1 AND is_archived = false))
       RETURNING *`,
      [company_id, provider, account_sid, auth_token ? encrypt(auth_token) : null, phone_number, api_key ? encrypt(api_key) : null, endpoint_url]
    );

    res.json(result2.rows[0]);

  } catch (err) {
    console.error('/api/sms-settings POST error:', err);

    if (err.code === '23505') {
      return res.status(400).json({ error: 'This client already has an SMS configuration.' });
    }

    res.status(500).json({ error: 'Insert failed' });
  }
});

// PUT endpoint for updating individual SMS settings fields
app.put('/api/sms-settings/:id', authenticateAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { field, value } = req.body;
    const user = req.user;

    const allowed = ['provider', 'account_sid', 'auth_token', 'phone_number', 'api_key', 'endpoint_url'];
    if (!allowed.includes(field)) {
      return res.status(400).json({ error: 'Invalid field' });
    }

    const result = await client.query(
      `SELECT category FROM companies WHERE id = $1 AND is_archived = false`,
      [user.company_id]
    );
    const clientCategory = result.rows[0]?.category;

    if (clientCategory !== 'platform' && clientCategory !== 'provider') {
      return res.status(403).json({ error: 'Forbidden' });
    }

    // Provider can only update their own row
    if (clientCategory === 'provider') {
      const check = await client.query(
        `SELECT company_id FROM sms_settings WHERE id = $1`,
        [id]
      );
      if (!check.rows.length || check.rows[0].company_id !== user.company_id) {
        return res.status(403).json({ error: 'Not allowed to edit this row' });
      }
    }

    // Encrypt sensitive fields
    let encryptedValue = value;
    if (field === 'auth_token' || field === 'api_key') {
      encryptedValue = encrypt(value);
    }

    await client.query(`UPDATE sms_settings SET ${field} = $1 WHERE id = $2`, [encryptedValue, id]);
    res.json({ success: true });
  } catch (err) {
    console.error('/api/sms-settings PUT error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// DELETE endpoint for SMS settings
app.delete('/api/sms-settings/:id', authenticateAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const user = req.user;

    const result = await client.query(
      `SELECT category FROM companies WHERE id = $1 AND is_archived = false`,
      [user.company_id]
    );
    const clientCategory = result.rows[0]?.category;

    if (clientCategory !== 'platform' && clientCategory !== 'provider') {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const smsResult = await client.query(
      `SELECT company_id FROM sms_settings WHERE id = $1`,
      [id]
    );

    if (!smsResult.rows.length) {
      return res.status(404).json({ error: 'SMS settings not found' });
    }

    if (clientCategory === 'provider' && smsResult.rows[0].company_id !== user.company_id) {
      return res.status(403).json({ error: 'Not allowed to delete other companies' });
    }

    await client.query('DELETE FROM sms_settings WHERE id = $1', [id]);
    res.json({ message: 'SMS settings deleted successfully' });
  } catch (err) {
    console.error('/api/sms-settings DELETE error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Activate a specific SMS configuration
app.post('/api/sms-settings/:id/activate', authenticateAdmin, async (req, res) => {
  try {
    const userId = req.user.id;
    const configId = req.params.id;

    // Get user's company info
    const userResult = await client.query(
      'SELECT company_id, category FROM users WHERE id = $1',
      [userId]
    );
    
    if (!userResult.rows.length) {
      return res.status(404).json({ error: 'User not found' });
    }

    const userCompanyId = userResult.rows[0].company_id;
    const userCategory = userResult.rows[0].category;

    // Determine target company ID
    let targetCompanyId = userCompanyId;
    if (userCategory === 'platform' && req.body.company_id) {
      targetCompanyId = req.body.company_id;
    }

    // Get the configuration to activate
    const configResult = await client.query(
      'SELECT * FROM sms_settings WHERE id = $1 AND company_id = $2',
      [configId, targetCompanyId]
    );

    if (!configResult.rows.length) {
      return res.status(404).json({ error: 'SMS configuration not found' });
    }

    // Deactivate all other configurations for this company
    await client.query(
      'UPDATE sms_settings SET is_active = false WHERE company_id = $1',
      [targetCompanyId]
    );

    // Activate the selected configuration
    await client.query(
      'UPDATE sms_settings SET is_active = true WHERE id = $1',
      [configId]
    );

    res.json({ message: 'SMS configuration activated successfully' });
  } catch (err) {
    console.error('/api/sms-settings/:id/activate error:', err);
    res.status(500).json({ error: 'Server error' });
  }
});

// Test SMS endpoint
app.post('/api/testSms', authenticateAdmin, async (req, res) => {
  console.log('🚀 /api/testSms called with body:', req.body);
  
  const {
    to,
    company_id,
    provider = 'azure',
    account_sid,
    auth_token,
    phone_number,
    api_key,
    endpoint_url
  } = req.body;

  if (!to || !phone_number) {
    return res.status(400).json({ error: 'Missing phone number or recipient' });
  }

  try {
    // Create test configuration
    const testConfig = {
      provider,
      account_sid,
      auth_token,
      phone_number,
      api_key,
      endpoint_url
    };

    // Validate phone number format
    const formattedPhone = formatPhoneNumber(to);
    if (!formattedPhone || !validatePhoneNumber(formattedPhone)) {
      return res.status(400).json({ error: 'Invalid recipient phone number format' });
    }

    // Create test message
    const testMessage = `Test SMS from ReadyMedGo - ${new Date().toLocaleString()}`;

    // Send test SMS
    const result = await sendSms(formattedPhone, testMessage, testConfig);

    if (result.success) {
      res.json({ 
        success: true, 
        message: 'Test SMS sent successfully',
        messageId: result.messageId,
        provider: result.provider
      });
    } else {
      res.status(500).json({ 
        success: false, 
        error: result.error,
        provider: result.provider
      });
    }
  } catch (err) {
    console.error('/api/testSms error:', err);
    res.status(500).json({ error: 'Test SMS failed: ' + err.message });
  }
});


app.post('/api/testEmail', authenticateAdmin, async (req, res) => {
  console.log('🚀 /api/testEmail called with body:', req.body);
  
  const {
    to,
    company_id,
    smtp_host,
    smtp_port,
    smtp_user,
    smtp_pass,
    smtp_from,
    auth_type = 'basic'
  } = req.body;

  // Only log the fields that are actually provided
  const providedFields = {};
  if (smtp_host) providedFields.smtp_host = smtp_host;
  if (smtp_port) providedFields.smtp_port = smtp_port;
  if (smtp_user) providedFields.smtp_user = smtp_user;
  if (smtp_pass) providedFields.smtp_pass = smtp_pass;
  if (smtp_from) providedFields.smtp_from = smtp_from;
  if (auth_type) providedFields.auth_type = auth_type;
  
  console.log('📧 Request params:', { to, company_id, ...providedFields });

  if (!to) return res.status(400).json({ error: 'No recipient email specified.' });
  
  // Validate that we have either full SMTP config or a valid company_id
  if (!smtp_host && !company_id) {
    return res.status(400).json({ 
      error: 'Either provide full SMTP configuration or a company_id to test existing settings.' 
    });
  }

  try {
    let transporter;
    let fromEmail;

    // If full SMTP config provided, use it directly
    if (smtp_host && smtp_port && smtp_user && smtp_pass && smtp_from) {
      console.log('🔧 Using provided SMTP config directly');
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
      fromEmail = smtp_from;
      console.log('📧 From email set to (provided):', fromEmail);
    } else if (company_id) {
      console.log('🔍 Using stored config for company_id:', company_id);
      
      // Use stored config - NO FALLBACK to system defaults
      const resolvedClientId = company_id;
      console.log('🔍 Calling getSmtpTransporter with company_id:', resolvedClientId);
      
      // Validate company_id is a valid number
      if (!resolvedClientId || isNaN(resolvedClientId) || resolvedClientId <= 0) {
        console.log('❌ Invalid company_id provided:', resolvedClientId);
        return res.status(400).json({ 
          error: 'Invalid company ID provided. Please ensure you have a valid company association.' 
        });
      }
      
      try {
        transporter = await getSmtpTransporter(resolvedClientId, client, false); // NO FALLBACK for test emails
        console.log('🔍 getSmtpTransporter returned transporter:', transporter ? 'SUCCESS' : 'FAILED');
        
        // Log configuration details
        if (transporter && transporter._configType) {
          console.log('📧 Email Configuration Details:');
          console.log('   Type:', transporter._configType);
          console.log('   Provider:', transporter._configProvider);
          console.log('   Email:', transporter._configEmail);
          if (transporter._configHost) {
            console.log('   Host:', transporter._configHost);
          }
        }
        
        if (!transporter) {
          console.log('❌ getSmtpTransporter returned null/undefined for company_id:', resolvedClientId);
          return res.status(400).json({ 
            error: 'Failed to create email transporter. Please check your email configuration and try again.' 
          });
        }
        
        // Get the from email using the helper function
        fromEmail = await getFromEmailAddress(resolvedClientId, client);
        console.log('📧 From email set to:', fromEmail);
        
        // Validate fromEmail is not undefined
        if (!fromEmail) {
          console.log('❌ fromEmail is undefined for company_id:', resolvedClientId);
          return res.status(400).json({ 
            error: 'Email configuration incomplete. Please check your SMTP "From" address setting.' 
          });
        }
        
      } catch (smtpError) {
        console.error('❌ Error getting SMTP transporter:', smtpError.message);
        return res.status(400).json({ 
          error: `Email configuration error: ${smtpError.message}. Please check your email settings.` 
        });
      }
    } else {
      console.log('❌ Neither full SMTP config nor company_id provided');
      return res.status(400).json({ 
        error: 'Either provide full SMTP configuration or a company_id to test existing settings.' 
      });
    }

    // Verify transporter was created successfully
    if (!transporter) {
      return res.status(400).json({ 
        error: 'Failed to create email transporter. Please check your email configuration.' 
      });
    }

    await transporter.sendMail({
      from: fromEmail,
      to,
      subject: 'SMTP Test – ReadyMedGo',
      text: 'This is a test email sent using your configured SMTP/OAuth2 settings.'
    });

    // Prepare response with configuration details
    const response = { 
      message: `Test email sent to ${to}`,
      configuration: {
        type: transporter._configType || 'unknown',
        provider: transporter._configProvider || 'unknown',
        email: transporter._configEmail || fromEmail || 'unknown'
      }
    };
    
    if (transporter._configHost) {
      response.configuration.host = transporter._configHost;
    }
    
    res.json(response);
  } catch (err) {
    console.error('/api/testEmail error:', err);
    
    // Provide more specific error messages
    if (err.code === 'EAUTH') {
      res.status(400).json({ error: 'Authentication failed. Please check your SMTP credentials.' });
    } else if (err.code === 'ECONNECTION') {
      res.status(400).json({ error: 'Connection failed. Please check your SMTP host and port.' });
    } else {
      res.status(500).json({ error: 'Failed to send test email: ' + err.message });
    }
  }
});







/**************************************************************************************************************************************************************************
 // /api/branding setting endpoints
 **************************************************************************************************************************************************************************/
app.get('/api/branding-settings', async (req, res) => {
  try {
    const token = req.cookies.session || req.cookies.token;
    if (!token) return res.status(401).json({ error: 'Not authenticated' });

    const { company_id: override } = req.query;
    const { userId } = jwt.verify(token, JWT_SECRET);

    const u = await client.query(
      'SELECT id, is_admin, category, company_id FROM users WHERE id = $1',
      [userId]
    );
    if (!u.rows.length) return res.status(404).json({ error: 'User not found' });

    const me = u.rows[0];
    let target = me.company_id;

    if (override) {
      const overrideStr = String(override);
      
      // Handle default branding case
      if (overrideStr === 'default' || overrideStr === 'null') {
        if (me.category === 'admin' && me.is_admin && me.company_category === 'platform') {
          target = 1; // Use 1 (ReadyMedGo) for default branding
        } else {
          return res.status(403).json({ error: 'Unauthorised' });
        }
      } else {
        const isSelf = overrideStr === String(me.company_id);

        if (me.category === 'admin' && me.is_admin) {
          // Admin users can access any client's branding settings
          target = overrideStr;
        } else if (me.category === 'provider' && me.is_admin) {
          if (isSelf) {
            target = overrideStr;
          } else {
            const link = await client.query(
              'SELECT 1 FROM provider_clients WHERE provider_id = $1 AND company_id = $2 LIMIT 1',
              [me.company_id, overrideStr]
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
      'SELECT * FROM branding_settings WHERE company_id = $1',
      [target]
    );

    // For default branding, we don't need provider-specific logo
    let logoUrl = '';
    if (target !== 1) {
      // Get the provider_id for the client (or fallback to the client itself)
      const providerRes = await client.query(
        'SELECT provider_id FROM provider_clients WHERE company_id = $1 LIMIT 1',
        [target]
      );
      const providerId = providerRes.rows[0]?.provider_id ?? target;

      // Get logo for the provider
      const l = await client.query(
        'SELECT logo_url, updated_at FROM provider_logos WHERE company_id = $1 LIMIT 1',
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
      'SELECT is_admin, category, company_id FROM users WHERE id = $1',
      [userId]
    );
    if (!u.rows.length) return res.status(404).json({ error: 'User not found' });

    const me = u.rows[0];
    const { targetClientId, ...colours } = req.body;

    let target = me.company_id;

    if (targetClientId !== undefined && targetClientId !== null) {
      const targetStr = String(targetClientId);
      
      // Handle default branding case
      if (targetStr === 'default' || targetStr === 'null') {
        if (me.category === 'admin' && me.is_admin && me.company_category === 'platform') {
          target = 1; // Use 1 (ReadyMedGo) for default branding
        } else {
          return res.status(403).json({ error: 'Unauthorised' });
        }
      } else {
        const isSelf = targetStr === String(me.company_id);

        if (me.category === 'admin' && me.is_admin) {
          // Admin users can save branding for any client
          target = targetStr;
        } else if (me.category === 'provider' && me.is_admin) {
          if (isSelf) {
            target = targetStr;
          } else {
            const ok = await client.query(
              'SELECT 1 FROM provider_clients WHERE provider_id = $1 AND company_id = $2 LIMIT 1',
              [me.company_id, targetStr]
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
      INSERT INTO branding_settings (company_id, ${keys.join(',')})
      VALUES ($1, ${keys.map((_, i) => '$' + (i + 2)).join(',')})
      ON CONFLICT (company_id) DO UPDATE SET ${keys.map(k => `${k} = EXCLUDED.${k}`).join(',')}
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

    const userRes = await client.query(`SELECT company_id, category, is_admin FROM users WHERE id = $1`, [userId]);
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
      `SELECT provider_id FROM provider_clients WHERE company_id = $1 LIMIT 1`,
      [targetClientId]
    );
    console.log('📊 Provider lookup result:', providerRes.rows);
    
    const providerClientId = providerRes.rows[0]?.provider_id ?? targetClientId;
    console.log('🎯 Logo will be stored with company_id:', providerClientId);

    const filename = `provider-logo-${providerClientId}${path.extname(req.file.originalname)}`;
    const destPath = path.join('uploads', filename);
    fs.renameSync(req.file.path, destPath);

    const logoUrl = `/uploads/${filename}`;
    console.log('💾 Storing logo with URL:', logoUrl, 'for company_id:', providerClientId);

    await client.query(
      `INSERT INTO provider_logos (company_id, logo_url, updated_at)
       VALUES ($1, $2, NOW() AT TIME ZONE \'UTC\')
       ON CONFLICT (company_id) DO UPDATE SET logo_url = EXCLUDED.logo_url, updated_at = NOW() AT TIME ZONE \'UTC\'`,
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

    const { userId, company_category } = jwt.verify(token, JWT_SECRET);
    const result = await client.query('SELECT company_id, category, is_admin FROM users WHERE id = $1', [userId]);
    const { company_id, category, is_admin } = result.rows[0];

    // Get company category from database if not in JWT token
    let userCompanyCategory = company_category;
    if (!userCompanyCategory && company_id) {
      const companyRes = await client.query('SELECT category FROM companies WHERE id = $1', [company_id]);
      if (companyRes.rows.length > 0) {
        userCompanyCategory = companyRes.rows[0].category;
      }
    }

    if (category === 'admin' && is_admin && userCompanyCategory === 'platform') {
      // Platform Admin: can see all companies
      const all = await client.query(`SELECT id, company_name, category FROM companies WHERE is_archived = false`);
      return res.json({ rows: all.rows });
    }

    if (category === 'admin' && is_admin && userCompanyCategory === 'provider') {
      // Provider Admin: can see their own provider company + linked client companies
      // Get the provider's own company
      const providerCompany = await client.query(`
        SELECT id, company_name, category
        FROM companies
        WHERE id = $1 AND is_archived = false
      `, [company_id]);
      
      // Get linked companies
      const linked = await client.query(`
        SELECT c.id, c.company_name, c.category
        FROM companies c
        JOIN provider_clients pc ON pc.company_id = c.id
        WHERE pc.provider_id = $1 AND c.is_archived = false AND c.category = 'client'
      `, [company_id]);
      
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

// New endpoint specifically for email settings companies
app.get('/api/email-settings-companies', async (req, res) => {
  try {
    const token = req.cookies.session || req.cookies.token;
    if (!token) return res.status(401).json({ error: 'Not authenticated' });

    const { userId, company_category } = jwt.verify(token, JWT_SECRET);
    const result = await client.query('SELECT company_id, category, is_admin FROM users WHERE id = $1', [userId]);
    const { company_id, category, is_admin } = result.rows[0];

    // Get company category from database if not in JWT token
    let userCompanyCategory = company_category;
    if (!userCompanyCategory && company_id) {
      const companyRes = await client.query('SELECT category FROM companies WHERE id = $1', [company_id]);
      if (companyRes.rows.length > 0) {
        userCompanyCategory = companyRes.rows[0].category;
      }
    }

    if (category === 'admin' && is_admin && userCompanyCategory === 'platform') {
      // Platform Admin: can see provider companies only (platform uses system defaults)
      const companies = await client.query(`
        SELECT id, company_name, category 
        FROM companies 
        WHERE is_archived = false AND category = 'provider'
        ORDER BY company_name
      `);
      return res.json({ rows: companies.rows });
    }

    if (category === 'admin' && is_admin && userCompanyCategory === 'provider') {
      // Provider Admin: can only see their own provider company
      const providerCompany = await client.query(`
        SELECT id, company_name, category
        FROM companies
        WHERE id = $1 AND is_archived = false AND category = 'provider'
      `, [company_id]);
      
      return res.json({ rows: providerCompany.rows });
    }

    return res.status(403).json({ error: 'Forbidden' });
  } catch (err) {
    console.error('/api/email-settings-companies error', err);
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
    const logosRes = await client.query('SELECT * FROM provider_logos ORDER BY company_id');
    
    // Get all companies
    const clientsRes = await client.query('SELECT id, company_name, category FROM companies WHERE is_archived = false ORDER BY id');
    
    // Get provider-client relationships
    const providerClientsRes = await client.query('SELECT * FROM provider_clients ORDER BY company_id');
    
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
    console.log('🔍 [loginAs] Starting impersonation request');
    const token = req.cookies.session || req.cookies.token;
    if (!token) return res.status(401).json({ error: 'Not authenticated' });

    const { userId } = jwt.verify(token, JWT_SECRET);
    const { targetUserId } = req.body;

    if (!targetUserId) {
      return res.status(400).json({ error: 'Target user ID required' });
    }

    console.log(`🔍 [loginAs] Admin userId: ${userId}, targetUserId: ${targetUserId}`);

    // Get the admin user's details
    const adminRes = await client.query(
      'SELECT id, is_admin, category, company_id FROM users WHERE id = $1',
      [userId]
    );

    if (!adminRes.rows.length) {
      console.log(`❌ [loginAs] Admin user not found for userId: ${userId}`);
      return res.status(404).json({ error: 'Admin user not found' });
    }

    const admin = adminRes.rows[0];
    console.log(`✅ [loginAs] Admin found:`, { id: admin.id, is_admin: admin.is_admin, category: admin.category, company_id: admin.company_id });

    // Check if admin has permission to impersonate
    if (!admin.is_admin) {
      return res.status(403).json({ error: 'Only admins can impersonate users' });
    }

    // Get the target user's details
    const targetRes = await client.query(
      'SELECT id, username, first_name, last_name, category, company_id, is_approver, is_admin FROM users WHERE id = $1',
      [targetUserId]
    );

    if (!targetRes.rows.length) {
      console.log(`❌ [loginAs] Target user not found for targetUserId: ${targetUserId}`);
      return res.status(404).json({ error: 'Target user not found' });
    }

    const targetUser = targetRes.rows[0];
    console.log(`✅ [loginAs] Target user found:`, { id: targetUser.id, username: targetUser.username, category: targetUser.category, company_id: targetUser.company_id });

    // Get target user's company category for branding
    let targetCompanyCategory = null;
    if (targetUser.company_id) {
      const targetCompanyRes = await client.query(
        'SELECT category FROM companies WHERE id = $1',
        [targetUser.company_id]
      );
      if (targetCompanyRes.rows.length > 0) {
        targetCompanyCategory = targetCompanyRes.rows[0].category;
      }
    }

    // Check permissions based on admin type
    if (admin.category === 'admin') {
      // Platform admin can impersonate anyone
    } else if (admin.category === 'provider') {
      // Provider admin can only impersonate users from their provider or linked clients
      if (targetUser.category === 'admin') {
        return res.status(403).json({ error: 'Provider admins cannot impersonate platform admins' });
      }

      // Check if target user belongs to the provider's company or linked clients
      if (targetUser.category === 'provider' && targetUser.company_id !== admin.company_id) {
        return res.status(403).json({ error: 'Cannot impersonate users from other providers' });
      }

      if (targetUser.category === 'referrer' || targetUser.category === 'clinician') {
        // Check if target user's company is linked to this provider
        const linkRes = await client.query(
          'SELECT 1 FROM provider_clients WHERE provider_id = $1 AND company_id = $2 LIMIT 1',
          [admin.company_id, targetUser.company_id]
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
        is_admin: targetUser.is_admin, // Preserve target user's admin status
        category: targetUser.category,
        company_id: targetUser.company_id,
        company_category: targetCompanyCategory,
        originalAdminId: admin.id,
        isImpersonation: true,
        is_approver: targetUser.is_approver
      },
      JWT_SECRET,
      { expiresIn: '4h' } // Short expiration for security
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
    console.error('Error details:', {
      message: err.message,
      code: err.code,
      stack: err.stack
    });
    
    // Provide more specific error messages
    if (err.code === 'ECONNREFUSED' || err.code === 'ENOTFOUND') {
      res.status(500).json({ error: 'Database connection failed' });
    } else if (err.code === '23505') {
      res.status(400).json({ error: 'Database constraint violation' });
    } else {
      res.status(500).json({ error: 'Server error: ' + err.message });
    }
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

    // Get the original admin user with all necessary fields
    const adminRes = await client.query(
      'SELECT id, username, is_admin, category, company_id, is_approver FROM users WHERE id = $1',
      [decoded.originalAdminId]
    );

    if (!adminRes.rows.length) {
      return res.status(404).json({ error: 'Original admin not found' });
    }

    const admin = adminRes.rows[0];
    
    // Get company category if admin has a company
    let company_category = null;
    if (admin.company_id) {
      const companyRes = await client.query(
        'SELECT category FROM companies WHERE id = $1',
        [admin.company_id]
      );
      if (companyRes.rows.length > 0) {
        company_category = companyRes.rows[0].category;
      }
    }

    // Create new session for the original admin
    const adminToken = jwt.sign(
      {
        userId: admin.id,
        username: admin.username,
        is_admin: admin.is_admin,
        category: admin.category,
        company_id: admin.company_id,
        company_category: company_category,
        is_approver: admin.is_approver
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
  try {
    const { company_id, provider } = req.query;
    const providerKey = provider === 'ms365' ? 'microsoft' : provider;

    const row = (await client.query(
      `SELECT oauth_client_id, oauth_client_secret, redirect_uri
       FROM oauth_app_config
       WHERE company_id = $1 AND provider = $2
       LIMIT 1`,
      [company_id, providerKey]
    )).rows[0];

    if (!row) return res.json({});

    console.log('OAuth app config row:', { 
      provider: providerKey, 
      company_id, 
      oauth_client_secret_type: typeof row.oauth_client_secret,
      oauth_client_secret_value: row.oauth_client_secret
    });

    let decryptedSecret = '';
    if (row.oauth_client_secret && row.oauth_client_secret !== '' && row.oauth_client_secret !== null && typeof row.oauth_client_secret === 'string') {
      try {
        decryptedSecret = decrypt(row.oauth_client_secret);
        console.log('✅ OAuth secret decrypted successfully for provider:', providerKey);
      } catch (decryptError) {
        console.error('❌ Failed to decrypt OAuth secret for provider:', providerKey, decryptError);
        // Continue with empty secret rather than failing the entire request
      }
    }

    res.json({
      provider: providerKey,
      oauth_client_id: row.oauth_client_id,
      oauth_client_secret: decryptedSecret,
      redirect_uri: row.redirect_uri
    });
  } catch (error) {
    console.error('❌ Error in /api/oauth/app endpoint:', error);
    res.status(500).json({ error: 'Failed to retrieve OAuth configuration' });
  }
});





/* upsert the provider‑supplied app credentials */
/* POST /api/oauth/app */
app.post('/api/oauth/app', authenticateAdmin, async (req, res) => {
  let { company_id, provider, oauth_client_id, oauth_client_secret, redirect_uri } = req.body;
  provider = provider === 'ms365' ? 'microsoft' : provider;      // normalise

  // Trim redirect_uri to prevent trailing spaces that break OAuth callbacks
  if (redirect_uri) {
    redirect_uri = redirect_uri.trim();
  }

  if (!company_id || !provider || !oauth_client_id || !redirect_uri)
    return res.status(400).json({ error: 'Missing fields' });

  // If secret omitted, look up existing one
  if (!oauth_client_secret) {
    const prev = await client.query(
      'SELECT oauth_client_secret FROM oauth_app_config WHERE company_id=$1 AND provider=$2 LIMIT 1',
      [company_id, provider]
    );
    oauth_client_secret = prev.rows[0]?.oauth_client_secret || '';  // still NOT NULL
  } else {
    oauth_client_secret = encrypt(oauth_client_secret);
  }

  await client.query(`
    INSERT INTO oauth_app_config (company_id, provider, oauth_client_id, oauth_client_secret, redirect_uri)
    VALUES ($1,$2,$3,$4,$5)
    ON CONFLICT (company_id, provider)
    DO UPDATE SET oauth_client_id     = EXCLUDED.oauth_client_id,
                  oauth_client_secret = EXCLUDED.oauth_client_secret,
                  redirect_uri        = EXCLUDED.redirect_uri,
                  updated_at          = NOW() AT TIME ZONE \'UTC\'
  `, [company_id, provider, oauth_client_id, oauth_client_secret, redirect_uri]);

  res.json({ ok: true });
});












/**************************************************************************************************************************************************************************
 * /api/clients (used to retrieve provider clients for email settings admin page)
 **************************************************************************************************************************************************************************/
app.get('/api/clients', async (req, res) => {
  const category = req.query.category;
  const query = req.query.query;

  try {
    let result;
    let sql = 'SELECT id, company_name, category FROM companies WHERE is_archived = false';
    let params = [];
    let paramCount = 0;

    if (category) {
      paramCount++;
      sql += ` AND category = $${paramCount}`;
      params.push(category);
    }

    if (query) {
      paramCount++;
      sql += ` AND LOWER(company_name) LIKE LOWER($${paramCount})`;
      params.push(`%${query}%`);
    }

    sql += ' ORDER BY company_name ASC LIMIT 10';

    result = await client.query(sql, params);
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
      'SELECT category, company_id, two_factor_enabled FROM users WHERE id = $1',
      [id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'User not found' });

    const target = rows[0];

    if (decoded.category === 'provider') {
      if (target.category !== 'referrer' && company !== target.company)
        return res.status(403).json({ error: 'Cannot change company for this user' });

      const allowed = await client.query(
        `SELECT 1 FROM provider_clients pc
         JOIN companies c ON c.id = pc.company_id AND c.is_archived = false
         WHERE pc.provider_id = $1 AND c.company_name = $2`,
        [decoded.company_id, company]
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
      await send2faCode(client, id, decoded.company_id);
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
 * /api/updateWorker (used to edit worker records on the dashboard page)
 **************************************************************************************************************************************************************************/
app.post('/api/updateWorker', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;

  const {
    workerId,
    first_name,
    last_name,
    role,
    site,
    email,
    date_of_birth,
    company,
    referrerId
  } = req.body;

  try {
    // Check if referral exists and get current data
    const { rows } = await client.query(
      'SELECT * FROM referrals WHERE id = $1',
      [workerId]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Referral not found' });

    const referral = rows[0];

    // Check permissions based on user category - match the same logic as /api/referrals
    if (decoded.category === 'referrer') {
      // Referrers can edit referrals from their own company (same as viewing permissions)
      if (referral.company_id !== decoded.company_id) {
        return res.status(403).json({ error: 'Cannot edit referral from this company' });
      }
    } else if (decoded.category === 'provider') {
      // Provider admins can edit referrals from their company or linked clients
      const allowed = await client.query(
        `SELECT 1 FROM provider_clients pc
         JOIN companies c ON c.id = pc.company_id AND c.is_archived = false
         WHERE pc.provider_id = $1 AND c.company_name = $2`,
        [decoded.company_id, company]
      );

      if (allowed.rowCount === 0) {
        return res.status(403).json({ error: 'Cannot edit referral from this company' });
      }
    }
    // Platform admins can edit any referral

    // Look up site_id if site name is provided
    let siteId = null;
    if (site && company) {
      const siteResult = await client.query(
        `SELECT s.id FROM sites s 
         JOIN companies c ON s.company_id = c.id AND c.is_archived = false
         WHERE s.name = $1 AND c.company_name = $2`,
        [site, company]
      );
      if (siteResult.rows.length > 0) {
        siteId = siteResult.rows[0].id;
      }
    }

    // Get the company_id for the new company
    let newClientId = null;
    if (company) {
      const companyResult = await client.query(
        'SELECT id FROM companies WHERE company_name = $1 AND is_archived = false',
        [company]
      );
      if (companyResult.rows.length > 0) {
        newClientId = companyResult.rows[0].id;
      }
    }

    // Handle referrer selection for non-client users
    let newReferrerId = referral.referrer_id; // Default to current referrer
    if (referrerId && (decoded.category === 'admin' || decoded.category === 'provider')) {
      // Validate that the referrer is accessible to this user
      let referrerQuery;
      let referrerParams;

      if (decoded.category === 'admin' && decoded.is_admin) {
        // Platform admins can select any client referrer
        referrerQuery = `
          SELECT u.id, u.company_id, c.company_name
          FROM users u
          JOIN companies c ON u.company_id = c.id
          WHERE u.id = $1 AND u.category = 'referrer' 
          AND u.is_archived = false AND c.is_archived = false
          AND c.category = 'client'
        `;
        referrerParams = [referrerId];
      } else if (decoded.category === 'provider') {
        // Provider users can only select referrers from their client companies
        referrerQuery = `
          SELECT u.id, u.company_id, c.company_name
          FROM users u
          JOIN companies c ON u.company_id = c.id
          JOIN provider_clients pc ON c.id = pc.company_id
          WHERE u.id = $1 AND u.category = 'referrer' 
          AND u.is_archived = false AND c.is_archived = false
          AND c.category = 'client' AND pc.provider_id = $2
        `;
        referrerParams = [referrerId, decoded.company_id];
      }

      if (referrerQuery) {
        const referrerResult = await client.query(referrerQuery, referrerParams);
        if (referrerResult.rows.length === 0) {
          return res.status(403).json({ error: 'Selected referrer is not accessible' });
        }
        newReferrerId = referrerId;
        // Update company_id to match the referrer's company if not already set
        if (!newClientId) {
          newClientId = referrerResult.rows[0].company_id;
        }
        console.log(`🔍 [updateReferral] Using selected referrer: ${referrerResult.rows[0].company_name} (ID: ${referrerId})`);
      }
    }

    // Update the referral - now including company_id and referrer_id
    await client.query(
      `UPDATE referrals
       SET first_name = $1,
           last_name = $2,
           role = $3,
           site_id = $4,
           email = $5,
           date_of_birth = $6,
           company_id = $7,
           referrer_id = $8
       WHERE id = $9`,
      [first_name, last_name, role, siteId, email, date_of_birth, newClientId, newReferrerId, workerId]
    );

    // Log the audit trail
    await logAudit(client, {
      userId: decoded.userId,
      action: 'update_referral',
      targetTable: 'referrals',
      targetId: workerId
    });

    res.json({ ok: true });
  } catch (err) {
    console.error('❌ /api/updateReferral error:', err);
    res.status(500).json({ error: 'Server error updating worker' });
  }
});

/**************************************************************************************************************************************************************************
 * /api/createCompany
 **************************************************************************************************************************************************************************/
app.post('/api/checkCompanyDuplicates', authenticateAdmin, async (req, res) => {
  const { companyName } = req.body;
  if (!companyName) return res.status(400).json({ error: 'companyName required' });
  const u = req.user;
  if (!(u?.is_admin && (u.category === 'admin' || u.category === 'provider')))
    return res.status(403).json({ error: 'forbidden' });

  try {
    let query;
    let params;

    if (u.category === 'provider') {
      // For provider admins, simplified query - just check exact name match
      // Provider admins can only create client companies, so filter by category
      query = `
        SELECT c.id, c.company_name, c.created_by, c.category, c.created_at
        FROM companies c
        WHERE c.company_name ILIKE $1 
        AND c.category = 'client'
        LIMIT 10`;
      params = [companyName.trim()];
    } else {
      // For platform admins, check all companies with the same name
      query = `
        SELECT c.id, c.company_name, c.created_by, c.category, c.created_at
        FROM companies c
        WHERE c.company_name ILIKE $1
        LIMIT 10`;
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

app.post('/api/createCompany', authenticateAdmin, async (req, res) => {
  const { companyName, parentCompanyId, category = 'client', approvalRequiredForRetest = false, approvalRequiredForConsult = false, sendReportToReferral = false } = req.body;
  if (!companyName) return res.status(400).json({ error: 'companyName required' });
  const u = req.user;
  if (!(u?.is_admin && (u.category === 'admin' || u.category === 'provider')))
    return res.status(403).json({ error: 'forbidden' });

  // Check if user belongs to a provider company
  const userCompanyResult = await client.query(
    'SELECT category FROM companies WHERE id = $1',
    [u.company_id]
  );
  
  const userBelongsToProviderCompany = userCompanyResult.rows.length > 0 && 
    userCompanyResult.rows[0].category === 'provider';

  // Validate category for provider company users (both Provider Admins and Provider Users)
  if (userBelongsToProviderCompany && category !== 'client') {
    return res.status(403).json({ error: 'Provider company users can only create client companies' });
  }

  // Validate that providers and platform companies don't have parent companies
  if ((category === 'provider' || category === 'platform') && parentCompanyId) {
    return res.status(400).json({ error: 'Platform and provider companies cannot have parent companies' });
  }

  // Validate parent company if provided
  if (parentCompanyId) {
    // Check if parent company exists and is a client company
    const parentResult = await client.query(
      'SELECT id, category, company_name FROM companies WHERE id = $1',
      [parentCompanyId]
    );
    
    if (parentResult.rows.length === 0) {
      return res.status(400).json({ error: 'Parent company not found' });
    }
    
    const parentCompany = parentResult.rows[0];
    
    // Only client companies can be parent companies
    if (parentCompany.category !== 'client') {
      return res.status(400).json({ error: 'Only client companies can be set as parent companies' });
    }
  }

  try {
    // Only generate access codes for client companies, not for provider or platform companies
    const isClientCompany = category === 'client';
    let accessCode = null;
    if (isClientCompany) {
      accessCode = `${companyName.toUpperCase().replace(/\s+/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;
    }
    
    const text = `
      INSERT INTO companies (company_name, access_code, category, is_provider, created_by, parent_company_id, approval_required_for_retest, approval_required_for_consult, send_report_to_referral)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`;
    const isProvider = category === 'provider';
    
    const { rows } = await client.query(text, [
      companyName.trim(), 
      accessCode, 
      category, 
      isProvider, 
      u.id, 
      (category === 'provider' || category === 'platform') ? null : parentCompanyId,
      approvalRequiredForRetest, // Use the value from the form
      approvalRequiredForConsult, // Use the value from the form
      sendReportToReferral        // Use the value from the form
    ]);

    // Link new client to provider if user belongs to a provider company
    if (userBelongsToProviderCompany) {
      // User belongs to a provider company - link new client to provider
      await client.query('INSERT INTO provider_clients (provider_id, company_id) VALUES ($1,$2)',
        [u.company_id, rows[0].id]);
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

    if (user.category === 'admin' && user.is_admin && user.company_category === 'platform') {
      // Platform admin can see all approvals
      query = `
        SELECT 
          a.id,
          a.referral_id,
          r.first_name || ' ' || r.last_name as referral_name,
          a.approval_type,
          a.created_date AS created_date,
          a.approved,
          a.approval_date AS approval_date,
          u.first_name || ' ' || u.last_name as approver_name,
          a.status,
          c.company_name as company
        FROM approvals a
        JOIN referrals r ON r.id = a.referral_id
        JOIN users r_user ON r_user.id = r.referrer_id
        JOIN companies c ON c.id = r_user.company_id AND c.is_archived = false
        LEFT JOIN users u ON u.id = a.approver_id
        ORDER BY a.created_date DESC
      `;
      params = [];
    } else if (user.category === 'admin' && user.is_admin && user.company_category === 'provider') {
      // Provider admin can see approvals for their client companies
      query = `
        SELECT 
          a.id,
          a.referral_id,
          r.first_name || ' ' || r.last_name as referral_name,
          a.approval_type,
          a.created_date AS created_date,
          a.approved,
          a.approval_date AS approval_date,
          u.first_name || ' ' || u.last_name as approver_name,
          a.status,
          c.company_name as company
        FROM approvals a
        JOIN referrals r ON r.id = a.referral_id
        JOIN users r_user ON r_user.id = r.referrer_id
        JOIN companies c ON c.id = r_user.company_id AND c.is_archived = false
        LEFT JOIN users u ON u.id = a.approver_id
        WHERE r_user.company_id IN (
          SELECT company_id FROM provider_clients WHERE provider_id = $1
        ) OR r_user.company_id = $2
        ORDER BY a.created_date DESC
      `;
      params = [user.company_id, user.id];
    } else if (user.category === 'referrer') {
      // Referrer can see approvals for their referrals
      query = `
        SELECT 
          a.id,
          a.referral_id,
          r.first_name || ' ' || r.last_name as referral_name,
          a.approval_type,
          a.created_date AS created_date,
          a.approved,
          a.approval_date AS approval_date,
          u.first_name || ' ' || u.last_name as approver_name,
          a.status,
          c.company_name as company
        FROM approvals a
        JOIN referrals r ON r.id = a.referral_id
        JOIN users r_user ON r_user.id = r.referrer_id
        JOIN companies c ON c.id = r_user.company_id AND c.is_archived = false
        LEFT JOIN users u ON u.id = a.approver_id
        WHERE r.referrer_id = $1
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
          a.created_date AS created_date,
          a.approved,
          a.approval_date AS approval_date,
          u.first_name || ' ' || u.last_name as approver_name,
          a.status,
          c.company_name as company
        FROM approvals a
        JOIN referrals r ON r.id = a.referral_id
        JOIN users r_user ON r_user.id = r.referrer_id
        JOIN companies c ON c.id = r_user.company_id AND c.is_archived = false
        LEFT JOIN users u ON u.id = a.approver_id
        WHERE r_user.company_id IN (
          SELECT company_id FROM provider_clients WHERE provider_id = $1
        )
        ORDER BY a.created_date DESC
      `;
      params = [user.company_id];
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

    // Get approval details to update assessment record
    const approvalRes = await client.query(
      `SELECT a.assessment_id, a.approval_type, a.referral_id, h.extra_json->>'reportType' as report_type
       FROM approvals a
       JOIN assessments h ON h.id = a.assessment_id
       WHERE a.id = $1`,
      [approvalId]
    );

    if (approvalRes.rows.length === 0) {
      return res.status(404).json({ error: 'Approval not found' });
    }

    const approval = approvalRes.rows[0];
    const assessmentId = approval.assessment_id;
    const referralId = approval.referral_id;
    const approvalType = approval.approval_type;
    const reportType = parseInt(approval.report_type || '0');

    // Process the approval using database function
    await client.query(
      'SELECT process_approval($1, $2, $3)',
      [approvalId, user.userId, approved]
    );

    if (approved) {
      // The database function process_approval handles both consult and retest approvals:
      // - For consult approvals: Updates assessment stage to 'consult-approved' and sets can_submit = true
      // - For retest approvals: Calls approve_retest() which creates new assessment record and sets can_submit = true
      console.log(`✅ ${approvalType} approval processed by database function for referral ${referralId}`);
    } else {
      // Request rejected - mark as rejected stage and inactive
      const rejectedStage = approvalType === 'consult' ? 'consult-rejected' : 'retest-rejected';
      await client.query(
        `UPDATE assessments SET 
          stage = $1,
          is_active = false
         WHERE id = $2`,
        [rejectedStage, assessmentId]
      );
      
      console.log(`❌ ${approvalType} approval rejected for referral ${referralId}`);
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
 * Update Assessment Stage
 **************************************************************************************************************************************************************************/
app.put('/api/assessments/:id/stage', async (req, res) => {
  const decoded = verifyToken(req, res);
  if (!decoded) return;

  const { id } = req.params;
  const { stage } = req.body;

  if (!stage) {
    return res.status(400).json({ error: 'Stage is required' });
  }

  try {
    const result = await client.query(
      `UPDATE assessments 
       SET stage = $1 
       WHERE id = $2`,
      [stage, id]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({ error: 'Assessment not found' });
    }

    res.json({ success: true, message: 'Assessment stage updated successfully' });
  } catch (err) {
    console.error('/api/assessments/:id/stage error:', err);
    res.status(500).json({ error: 'Server error updating assessment stage' });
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
              u.company_id, c.company_name
       FROM approvals a
       JOIN referrals r ON r.id = a.referral_id
       JOIN users u ON u.id = r.referrer_id
       JOIN companies c ON c.id = u.company_id AND c.is_archived = false
       WHERE a.id = $1`,
      [approval_id]
    );

    if (approvalResult.rows.length === 0) {
      console.log('Approval not found for notification:', approval_id);
      return;
    }

    const approval = approvalResult.rows[0];
    const companyId = approval.company_id;

    // Get all users in the company with notify_of_approvals = true
    const usersResult = await client.query(
      `SELECT id, email, first_name, last_name, username
       FROM users
       WHERE company_id = $1 AND notify_of_approvals = true AND is_approver = true AND email IS NOT NULL`,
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
       JOIN companies c ON pc.provider_id = c.id AND c.is_archived = false
       WHERE pc.company_id = $1 LIMIT 1`,
      [companyId]
    );

    if (providerRes.rows.length) {
      providerId = providerRes.rows[0].provider_id;
      providerName = providerRes.rows[0].provider_name;
    }

    // Get SMTP transporter with fallback to system SMTP
    const transporter = await getSmtpTransporter(providerId, client, true);
    if (!transporter) {
      console.error('Failed to get SMTP transporter for provider:', providerId);
      return;
    }

    // Get the from address using the helper function
    const fromAddress = await getFromEmailAddress(providerId, client);
    console.log(`📧 [notify_approval_users] Using from address: ${fromAddress}`);

    // Frontend base URL
    const FRONTEND = process.env.FRONTEND_URL || 'http://localhost:5173';

    // Send notifications to each user
    for (const user of usersResult.rows) {
      try {
        const approvalTypeText = approval.approval_type === 'retest' ? 'Assessment Retest Approval' : 'Consult Approval';
        const subject = `New ${approvalTypeText} Required - ${approval.company_name}`;
        const approvalsLink = `${FRONTEND}/approvals?approvalId=${approval_id}`;
        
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
          
          <div style="margin: 20px 0; text-align: left;">
            <a href="${approvalsLink}" style="display:inline-block; padding: 10px 16px; background-color: #007bff; color: #ffffff; text-decoration: none; border-radius: 6px; font-weight: 600;">View Approval</a>
          </div>
          
          <p style="color:#6c757d; font-size: 0.9rem;">You may be prompted to log in first.</p>
          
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
