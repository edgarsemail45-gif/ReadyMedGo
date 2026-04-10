import nodemailer from 'nodemailer';
import { decrypt } from './crypto.js';
import { getOrRefreshToken } from '../server.js';

export async function getSmtpTransporter(clientId, pg, allowFallback = true) {
  try {
    console.log(`🔍 [getSmtpTransporter] Getting email config for company_id: ${clientId}, allowFallback: ${allowFallback}`);
    
    // Step 1: Check for OAuth credentials first (OAuth-only configurations)
    const oauthCredentials = (await pg.query(
      'SELECT * FROM oauth_credentials WHERE company_id = $1 LIMIT 1', 
      [clientId]
    )).rows[0];

    if (oauthCredentials) {
      const provider = oauthCredentials.provider;
      console.log(`✅ [getSmtpTransporter] Found OAuth credentials for ${provider}, setting up OAuth-only transport`);
      
      // Set up OAuth transport without requiring SMTP settings
      const oauthAppConfig = (await pg.query(
        'SELECT * FROM oauth_app_config WHERE company_id = $1 AND provider = $2 LIMIT 1',
        [clientId, provider]
      )).rows[0];

      if (!oauthAppConfig) {
        const errorMsg = `OAuth app config missing for ${provider} and company_id: ${clientId}`;
        console.error(`❌ [getSmtpTransporter] ${errorMsg}`);
        if (allowFallback) {
          console.log(`⚠️ [getSmtpTransporter] Using system defaults`);
          return createFallbackTransporter();
        } else {
          throw new Error(errorMsg);
        }
      }

      // Get and refresh OAuth tokens (always refresh to ensure valid tokens)
      console.log(`🔄 [getSmtpTransporter] Forcing token refresh for ${provider} to ensure validity`);
      const tokens = await getOrRefreshToken(clientId, provider, pg);
      
      if (!tokens) {
        const errorMsg = `Failed to get valid OAuth tokens for ${provider} and company_id: ${clientId}`;
        console.error(`❌ [getSmtpTransporter] ${errorMsg}`);
        if (allowFallback) {
          console.log(`⚠️ [getSmtpTransporter] Using system defaults`);
          return createFallbackTransporter();
        } else {
          throw new Error(errorMsg);
        }
      }
      
      // Debug: Check if tokens are encrypted
      console.log(`🔍 [getSmtpTransporter] Token debug - access_token length: ${tokens.access_token?.length}, refresh_token length: ${tokens.refresh_token?.length}`);
      console.log(`🔍 [getSmtpTransporter] Access token starts with: ${tokens.access_token?.substring(0, 20)}...`);
      
      // Decrypt tokens if they're encrypted
      const accessToken = (tokens.access_token && tokens.access_token !== '' && tokens.access_token !== null && tokens.access_token.includes(':')) ? decrypt(tokens.access_token) : tokens.access_token;
      const refreshToken = (tokens.refresh_token && tokens.refresh_token !== '' && tokens.refresh_token !== null && tokens.refresh_token.includes(':')) ? decrypt(tokens.refresh_token) : tokens.refresh_token;
      
      console.log(`🔍 [getSmtpTransporter] Decrypted access token length: ${accessToken?.length}`);
      
      // Validate access token exists
      if (!accessToken || accessToken === '' || accessToken === null) {
        const errorMsg = `No valid access token available for ${provider} and company_id: ${clientId}`;
        console.error(`❌ [getSmtpTransporter] ${errorMsg}`);
        if (allowFallback) {
          console.log(`⚠️ [getSmtpTransporter] Using system defaults`);
          return createFallbackTransporter();
        } else {
          throw new Error(errorMsg);
        }
      }

      // Create OAuth transport
      if (provider === 'google') {
        console.log(`✅ [getSmtpTransporter] Creating OAuth2 transport for Gmail`);
        const transport = nodemailer.createTransport({
          service: 'gmail',
          auth: {
            type: 'OAuth2',
            user: oauthCredentials.user_email,
            clientId: oauthAppConfig.oauth_client_id, // Not encrypted
            clientSecret: (oauthAppConfig.oauth_client_secret && oauthAppConfig.oauth_client_secret !== '' && oauthAppConfig.oauth_client_secret !== null) ? decrypt(oauthAppConfig.oauth_client_secret) : '',
            refreshToken: refreshToken,
            accessToken: accessToken
          }
        });
        
        // Add configuration metadata
        transport._configType = 'oauth';
        transport._configProvider = 'gmail';
        transport._configEmail = oauthCredentials.user_email;
        return transport;
        
      } else if (provider === 'microsoft') {
        // Check if this is an application token (no refresh token = application OAuth)
        const isApplicationToken = !refreshToken || refreshToken === '' || refreshToken === null;
        
        if (isApplicationToken) {
          // Application-level OAuth - use Graph API
          console.log(`✅ [getSmtpTransporter] Using Microsoft Graph API for application-level OAuth`);
          
          // Get smtp_from from smtp_settings for shared mailbox support
          const smtpSettings = (await pg.query(
            'SELECT smtp_from FROM smtp_settings WHERE company_id = $1 AND is_active = true LIMIT 1',
            [clientId]
          )).rows[0];
          
          const emailAddress = smtpSettings?.smtp_from || oauthCredentials.user_email || 'noreply@readymedgo.com';
          
          // Create a Graph API transport wrapper that mimics nodemailer's sendMail interface
          const graphTransport = {
            sendMail: async (emailOptions) => {
              return await sendEmailViaGraphAPI(clientId, pg, {
                ...emailOptions,
                from: emailAddress
              });
            },
            _configType: 'graph-api',
            _configProvider: 'microsoft',
            _configEmail: emailAddress
          };
          
          return graphTransport;
        } else {
          // Delegated OAuth - use SMTP (backward compatibility)
          console.log(`✅ [getSmtpTransporter] Creating OAuth2 SMTP transport for Microsoft 365`);
          
          const smtpSettings = (await pg.query(
            'SELECT smtp_from FROM smtp_settings WHERE company_id = $1 AND is_active = true LIMIT 1',
            [clientId]
          )).rows[0];
          
          const emailAddress = smtpSettings?.smtp_from || oauthCredentials.user_email;
          
          const authConfig = {
            type: 'OAuth2',
            user: emailAddress,
            clientId: oauthAppConfig.oauth_client_id,
            clientSecret: (oauthAppConfig.oauth_client_secret && oauthAppConfig.oauth_client_secret !== '' && oauthAppConfig.oauth_client_secret !== null) ? decrypt(oauthAppConfig.oauth_client_secret) : '',
            accessToken: accessToken,
            refreshToken: refreshToken
          };
          
          const transport = nodemailer.createTransport({
            service: 'hotmail',
            auth: authConfig
          });
          
          transport._configType = 'oauth';
          transport._configProvider = 'microsoft';
          transport._configEmail = emailAddress;
          return transport;
        }
      }
    }

    // Step 2: Fall back to SMTP settings if no OAuth credentials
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

    // Step 3: Handle Relay Service (SendGrid)
    if (smtpRow.auth_type === 'relay') {
      // Get API key from environment variable (can be moved to database later)
      const sendGridApiKey = process.env.SENDGRID_API_KEY;
      
      if (!sendGridApiKey) {
        const errorMsg = `SendGrid API key not configured. Set SENDGRID_API_KEY environment variable.`;
        console.error(`❌ [getSmtpTransporter] ${errorMsg}`);
        if (allowFallback) {
          console.log(`⚠️ [getSmtpTransporter] Using system defaults`);
          return createFallbackTransporter();
        } else {
          throw new Error(errorMsg);
        }
      }

      // Get from email address
      const fromEmail = smtpRow.smtp_from || 'noreply@readymedgo.com';
      
      // Create SendGrid transport wrapper that mimics nodemailer interface
      const sendGridTransport = {
        sendMail: async (emailOptions) => {
          return await sendEmailViaSendGrid(sendGridApiKey, {
            ...emailOptions,
            from: emailOptions.from || fromEmail
          });
        },
        _configType: 'relay',
        _configProvider: 'sendgrid',
        _configEmail: fromEmail
      };
      
      return sendGridTransport;
    }

    // Step 4: Handle Basic Authentication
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
      const transport = nodemailer.createTransport({
        host: smtpRow.smtp_host,
        port: smtpRow.smtp_port,
        secure: false,
        auth: {
          user: smtpRow.smtp_user,
          pass: (smtpRow.smtp_pass && smtpRow.smtp_pass !== '' && smtpRow.smtp_pass !== null) ? decrypt(smtpRow.smtp_pass) : ''
        }
      });
      
      // Add configuration metadata
      transport._configType = 'smtp';
      transport._configProvider = 'basic';
      transport._configEmail = smtpRow.smtp_from;
      transport._configHost = smtpRow.smtp_host;
      return transport;
    }

    // Step 4: Handle OAuth methods (ms365 or gmail)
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
        // Use shared mailbox address (smtp_from) if set, otherwise use OAuth user email
        const emailAddress = smtpRow.smtp_from || creds.user_email;
        console.log(`📧 [getSmtpTransporter] Using email address for transport: ${emailAddress} (shared mailbox: ${smtpRow.smtp_from ? 'yes' : 'no'})`);
        
        const transportConfig = {
          host: smtpRow.smtp_host,
          port: smtpRow.smtp_port,
          secure: false,
          auth: {
            type: 'OAuth2',
            user: emailAddress, // Use shared mailbox address if configured
            accessToken: (creds.access_token && creds.access_token !== '' && creds.access_token !== null) ? decrypt(creds.access_token) : '',
            clientId: oauthAppConfig.oauth_client_id,
            clientSecret: (oauthAppConfig.oauth_client_secret && oauthAppConfig.oauth_client_secret !== '' && oauthAppConfig.oauth_client_secret !== null) ? decrypt(oauthAppConfig.oauth_client_secret) : '',
            refreshToken: (creds.refresh_token && creds.refresh_token !== '' && creds.refresh_token !== null) ? decrypt(creds.refresh_token) : ''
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

// ─── Microsoft Graph API Email Sending ────────────────────────────────────────
export async function sendEmailViaGraphAPI(clientId, pg, emailOptions) {
  try {
    // Get OAuth credentials and refresh token if needed
    const tokens = await getOrRefreshToken(clientId, 'microsoft', pg);
    
    if (!tokens || !tokens.access_token) {
      throw new Error('No valid OAuth token available for Microsoft Graph API');
    }

    // Decrypt access token
    const accessToken = (tokens.access_token && tokens.access_token !== '' && tokens.access_token !== null && tokens.access_token.includes(':')) 
      ? decrypt(tokens.access_token) 
      : tokens.access_token;

    // Get the from email address (from smtp_settings or oauth_credentials)
    const smtpSettings = (await pg.query(
      'SELECT smtp_from FROM smtp_settings WHERE company_id = $1 AND is_active = true LIMIT 1',
      [clientId]
    )).rows[0];

    const fromEmail = smtpSettings?.smtp_from || tokens.user_email || 'noreply@readymedgo.com';

    // Convert nodemailer email options to Microsoft Graph API format
    const graphEmail = {
      message: {
        subject: emailOptions.subject || '',
        body: {
          contentType: emailOptions.html ? 'html' : 'text',
          content: emailOptions.html || emailOptions.text || ''
        },
        toRecipients: (emailOptions.to ? (Array.isArray(emailOptions.to) ? emailOptions.to : [emailOptions.to]) : []).map(email => ({
          emailAddress: {
            address: typeof email === 'string' ? email : email.address || email
          }
        })),
        ccRecipients: (emailOptions.cc ? (Array.isArray(emailOptions.cc) ? emailOptions.cc : [emailOptions.cc]) : []).map(email => ({
          emailAddress: {
            address: typeof email === 'string' ? email : email.address || email
          }
        })),
        bccRecipients: (emailOptions.bcc ? (Array.isArray(emailOptions.bcc) ? emailOptions.bcc : [emailOptions.bcc]) : []).map(email => ({
          emailAddress: {
            address: typeof email === 'string' ? email : email.address || email
          }
        }))
      },
      saveToSentItems: true
    };

    // Send email via Microsoft Graph API
    const response = await fetch(`https://graph.microsoft.com/v1.0/users/${encodeURIComponent(fromEmail)}/sendMail`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(graphEmail)
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Microsoft Graph API error: ${response.status} ${response.statusText} - ${errorText}`);
    }

    return { messageId: response.headers.get('x-request-id') || 'sent' };
  } catch (error) {
    console.error(`❌ [sendEmailViaGraphAPI] Error:`, error.message);
    throw error;
  }
}

// ─── SendGrid Email Sending ────────────────────────────────────────────────────
export async function sendEmailViaSendGrid(apiKey, emailOptions) {
  try {
    // Convert nodemailer email options to SendGrid format
    const sendGridEmail = {
      personalizations: [{
        to: (emailOptions.to ? (Array.isArray(emailOptions.to) ? emailOptions.to : [emailOptions.to]) : []).map(email => ({
          email: typeof email === 'string' ? email : email.address || email
        })),
        cc: (emailOptions.cc ? (Array.isArray(emailOptions.cc) ? emailOptions.cc : [emailOptions.cc]) : []).map(email => ({
          email: typeof email === 'string' ? email : email.address || email
        })),
        bcc: (emailOptions.bcc ? (Array.isArray(emailOptions.bcc) ? emailOptions.bcc : [emailOptions.bcc]) : []).map(email => ({
          email: typeof email === 'string' ? email : email.address || email
        }))
      }],
      from: {
        email: emailOptions.from || 'noreply@readymedgo.com',
        name: emailOptions.fromName || 'ReadyMedGo'
      },
      subject: emailOptions.subject || '',
      content: []
    };

    // Add text content
    if (emailOptions.text) {
      sendGridEmail.content.push({
        type: 'text/plain',
        value: emailOptions.text
      });
    }

    // Add HTML content
    if (emailOptions.html) {
      sendGridEmail.content.push({
        type: 'text/html',
        value: emailOptions.html
      });
    }

    // Send email via SendGrid API
    const response = await fetch('https://api.sendgrid.com/v3/mail/send', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(sendGridEmail)
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`SendGrid API error: ${response.status} ${response.statusText} - ${errorText}`);
    }

    // Get message ID from response headers
    const messageId = response.headers.get('x-message-id') || 'sent';
    return { messageId };
  } catch (error) {
    console.error(`❌ [sendEmailViaSendGrid] Error:`, error.message);
    throw error;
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
