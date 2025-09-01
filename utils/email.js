import nodemailer from 'nodemailer';
import { decrypt } from './crypto.js';
import { getOrRefreshToken } from '../server.js';

export async function getSmtpTransporter(clientId, pg, allowFallback = true) {
  try {
    console.log(`🔍 [getSmtpTransporter] Getting email config for company_id: ${clientId}, allowFallback: ${allowFallback}`);
    
    // Step 1: Get the active email configuration method
    const smtpRow = (await pg.query(
      'SELECT * FROM smtp_settings WHERE company_id = $1 AND is_active = true LIMIT 1', 
      [clientId]
    )).rows[0];

    if (!smtpRow) {
      const errorMsg = `No active email config found for company_id: ${clientId}`;
      console.log(`⚠️ [getSmtpTransporter] ${errorMsg}`);
      if (allowFallback) {
        console.log(`⚠️ [getSmtpTransporter] Using system defaults`);
        return createFallbackTransporter();
      } else {
        throw new Error(errorMsg);
      }
    }

    console.log(`✅ [getSmtpTransporter] Found active email config: auth_type = ${smtpRow.auth_type}`);

    // Step 2: Handle Basic Authentication
    if (smtpRow.auth_type === 'basic') {
      if (!smtpRow.smtp_host || !smtpRow.smtp_port || !smtpRow.smtp_user || !smtpRow.smtp_pass) {
        const errorMsg = `Basic SMTP config incomplete for company_id: ${clientId}. Missing: ${[
          !smtpRow.smtp_host ? 'host' : '',
          !smtpRow.smtp_port ? 'port' : '',
          !smtpRow.smtp_user ? 'user' : '',
          !smtpRow.smtp_pass ? 'password' : ''
        ].filter(Boolean).join(', ')}`;
        console.warn(`⚠️ [getSmtpTransporter] ${errorMsg}`);
        if (allowFallback) {
          console.log(`⚠️ [getSmtpTransporter] Using system defaults`);
          return createFallbackTransporter();
        } else {
          throw new Error(errorMsg);
        }
      }

      // Additional validation to ensure password is not null/undefined before decrypting
      if (smtpRow.smtp_pass === null || smtpRow.smtp_pass === undefined || smtpRow.smtp_pass === '') {
        const errorMsg = `SMTP password is missing or empty for company_id: ${clientId}`;
        console.error(`❌ [getSmtpTransporter] ${errorMsg}`);
        if (allowFallback) {
          console.log(`⚠️ [getSmtpTransporter] Using system defaults`);
          return createFallbackTransporter();
        } else {
          throw new Error(errorMsg);
        }
      }

      console.log(`✅ [getSmtpTransporter] Creating basic SMTP transport for ${smtpRow.smtp_host}:${smtpRow.smtp_port}`);
      return nodemailer.createTransport({
        host: smtpRow.smtp_host,
        port: smtpRow.smtp_port,
        secure: false,
        auth: {
          user: smtpRow.smtp_user,
          pass: decrypt(smtpRow.smtp_pass)
        }
      });
    }

    // Step 3: Handle OAuth methods (ms365 or gmail)
    if (smtpRow.auth_type === 'ms365' || smtpRow.auth_type === 'gmail') {
      const provider = smtpRow.auth_type === 'ms365' ? 'microsoft' : 'google';
      console.log(`🔍 [getSmtpTransporter] Setting up OAuth transport for ${provider}`);

      // Step 3a: Check if OAuth app config exists
      const oauthAppConfig = (await pg.query(
        'SELECT * FROM oauth_app_config WHERE company_id = $1 AND provider = $2 LIMIT 1',
        [clientId, provider]
      )).rows[0];

      if (!oauthAppConfig) {
        const errorMsg = `OAuth app config missing for company_id: ${clientId}, provider: ${provider}`;
        console.error(`❌ [getSmtpTransporter] ${errorMsg}`);
        if (allowFallback) {
          console.log(`⚠️ [getSmtpTransporter] Falling back to system defaults`);
          return createFallbackTransporter();
        } else {
          throw new Error(errorMsg);
        }
      }

      console.log(`✅ [getSmtpTransporter] Found OAuth app config for ${provider}`);

      // Step 3b: Check if OAuth credentials exist
      const oauthCreds = (await pg.query(
        'SELECT * FROM oauth_credentials WHERE company_id = $1 AND provider = $2 LIMIT 1',
        [clientId, provider]
      )).rows[0];

      if (!oauthCreds) {
        const errorMsg = `OAuth credentials missing for company_id: ${clientId}, provider: ${provider}`;
        console.error(`❌ [getSmtpTransporter] ${errorMsg}`);
        if (allowFallback) {
          console.log(`⚠️ [getSmtpTransporter] Falling back to system defaults`);
          return createFallbackTransporter();
        } else {
          throw new Error(errorMsg);
        }
      }

      console.log(`✅ [getSmtpTransporter] Found OAuth credentials for ${provider}`);

      // Step 3c: Get or refresh OAuth tokens
      try {
        const creds = await getOrRefreshToken(clientId, provider, pg);
        console.log(`✅ [getSmtpTransporter] OAuth tokens refreshed successfully`);

        // Step 3d: Create OAuth2 transport
        const transportConfig = {
          host: smtpRow.smtp_host,
          port: smtpRow.smtp_port,
          secure: false,
          auth: {
            type: 'OAuth2',
            user: creds.user_email,
            accessToken: decrypt(creds.access_token),
            clientId: oauthAppConfig.oauth_client_id,
            clientSecret: decrypt(oauthAppConfig.oauth_client_secret),
            refreshToken: decrypt(creds.refresh_token)
          },
          tls: { rejectUnauthorized: false }
        };

        // Validate OAuth credentials before creating transport
        if (!creds.access_token || !oauthAppConfig.oauth_client_id || !oauthAppConfig.oauth_client_secret || !creds.refresh_token) {
          const errorMsg = `OAuth credentials incomplete for company_id: ${clientId}, provider: ${provider}`;
          console.error(`❌ [getSmtpTransporter] ${errorMsg}`);
          if (allowFallback) {
            console.log(`⚠️ [getSmtpTransporter] Falling back to system defaults`);
            return createFallbackTransporter();
          } else {
            throw new Error(errorMsg);
          }
        }

        console.log(`✅ [getSmtpTransporter] Creating OAuth2 transport for ${provider}`);
        return nodemailer.createTransport(transportConfig);

      } catch (oauthErr) {
        const errorMsg = `OAuth token refresh failed: ${oauthErr.message}`;
        console.error(`❌ [getSmtpTransporter] ${errorMsg}`);
        if (allowFallback) {
          console.log(`⚠️ [getSmtpTransporter] Falling back to system defaults`);
          return createFallbackTransporter();
        } else {
          throw new Error(errorMsg);
        }
      }
    }

    // Step 4: Unknown auth_type
    const errorMsg = `Unknown auth_type: ${smtpRow.auth_type}`;
    console.warn(`⚠️ [getSmtpTransporter] ${errorMsg}`);
    if (allowFallback) {
      console.log(`⚠️ [getSmtpTransporter] Using system defaults`);
      return createFallbackTransporter();
    } else {
      throw new Error(errorMsg);
    }

  } catch (error) {
    console.error(`❌ [getSmtpTransporter] Error creating transport:`, error.message);
    if (allowFallback) {
      console.warn(`⚠️ [getSmtpTransporter] Falling back to system defaults`);
      return createFallbackTransporter();
    } else {
      throw error; // Re-throw the original error
    }
  }
}

// Helper function to create fallback transporter
function createFallbackTransporter() {
  console.log(`🔄 [getSmtpTransporter] Creating fallback transporter with system defaults`);
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT),
    secure: false,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS
    }
  });
}
