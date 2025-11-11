import { decrypt } from './crypto.js';
import { SmsClient } from '@azure/communication-sms';

/**
 * SMS utility functions for ReadyMedGo
 * Supports Azure Communication Services and Twilio
 */

/**
 * Get SMS configuration for a company
 * @param {number} companyId - Company ID
 * @param {object} pg - PostgreSQL client
 * @returns {object|null} SMS configuration or null if not found
 */
export async function getSmsConfig(companyId, pg) {
  try {
    console.log(`🔍 [getSmsConfig] Getting SMS config for company_id: ${companyId}`);
    
    // First try to get SMS config for the specific company
    let result = await pg.query(
      'SELECT * FROM sms_settings WHERE company_id = $1 AND is_active = true LIMIT 1',
      [companyId]
    );

    // If no config found for the specific company, try platform company (ID 1) as fallback
    if (!result.rows.length && companyId !== 1) {
      console.log(`⚠️ [getSmsConfig] No SMS config found for company_id: ${companyId}, trying platform company (ID 1) as fallback`);
      result = await pg.query(
        'SELECT * FROM sms_settings WHERE company_id = 1 AND is_active = true LIMIT 1'
      );
    }

    if (!result.rows.length) {
      console.log(`⚠️ [getSmsConfig] No active SMS config found for company_id: ${companyId} or platform company`);
      return null;
    }

    const config = result.rows[0];
    console.log(`✅ [getSmsConfig] Found SMS config: provider=${config.provider} for company_id=${config.company_id}`);
    
    return config;
  } catch (error) {
    console.error(`❌ [getSmsConfig] Error getting SMS config:`, error.message);
    return null;
  }
}

/**
 * Send SMS using Azure Communication Services
 * @param {string} phoneNumber - Recipient phone number (E.164 format)
 * @param {string} message - SMS message content
 * @param {object} config - SMS configuration
 * @returns {object} Result object with success status and message
 */
export async function sendSmsAzure(phoneNumber, message, config) {
  try {
    console.log(`📱 [sendSmsAzure] Sending SMS to ${phoneNumber}`);
    console.log(`📱 [sendSmsAzure] From number: ${config.phone_number}`);
    
    const decryptedConnectionString = (config.api_key && config.api_key !== '' && config.api_key !== null) ? decrypt(config.api_key) : '';

    const fallbackConnectionString =
      process.env.AZURE_COMMUNICATION_CONNECTION_STRING ||
      process.env.AZURE_COMMUNICATIONS_CONNECTION_STRING ||
      process.env.AZURE_SMS_CONNECTION_STRING ||
      process.env.ACS_CONNECTION_STRING ||
      '';

    let connectionString = decryptedConnectionString || fallbackConnectionString;

    if (!connectionString) {
      throw new Error('Azure SMS configuration incomplete - no decrypted API key and no fallback environment variable set');
    }

    if (!decryptedConnectionString && fallbackConnectionString) {
      console.warn('⚠️ [sendSmsAzure] Falling back to environment-based connection string');
    }

    console.log(`📱 [sendSmsAzure] Using connection string (first 50 chars): ${connectionString.substring(0, 50)}...`);
    
    // Create SMS client using the connection string
    const smsClient = new SmsClient(connectionString);
    
    console.log(`📱 [sendSmsAzure] SMS Client created, sending message...`);
    
    // Send SMS using the SDK
    const sendResults = await smsClient.send({
      from: (config.phone_number || '').trim(),
      to: [phoneNumber],
      message: message
    });
    
    console.log(`📱 [sendSmsAzure] Send results:`, JSON.stringify(sendResults, null, 2));
    
    // Check if the send was successful
    const firstResult = sendResults[0];
    if (firstResult && firstResult.successful) {
      console.log(`✅ [sendSmsAzure] SMS sent successfully, messageId: ${firstResult.messageId}`);
      return {
        success: true,
        messageId: firstResult.messageId,
        provider: 'azure'
      };
    } else {
      const errorMsg = firstResult?.errorMessage || firstResult?.httpStatusCode || 'Unknown error';
      console.error(`❌ [sendSmsAzure] SMS send failed:`, errorMsg);
      throw new Error(`Azure SMS send failed: ${errorMsg}`);
    }
  } catch (error) {
    console.error(`❌ [sendSmsAzure] Error sending SMS:`, error);
    console.error(`❌ [sendSmsAzure] Error details:`, error.message);
    if (error.stack) {
      console.error(`❌ [sendSmsAzure] Error stack:`, error.stack);
    }
    return {
      success: false,
      error: error.message || JSON.stringify(error),
      provider: 'azure'
    };
  }
}

/**
 * Send SMS using Infobip
 * @param {string} phoneNumber - Recipient phone number (E.164 format)
 * @param {string} message - SMS message content
 * @param {object} config - SMS configuration
 * @returns {object} Result object with success status and message
 */
export async function sendSmsInfobip(phoneNumber, message, config) {
  try {
    console.log(`📱 [sendSmsInfobip] Sending SMS to ${phoneNumber}`);
    
    const apiKey = (config.api_key && config.api_key !== '' && config.api_key !== null) ? decrypt(config.api_key) : '';
    const baseUrl = config.endpoint_url || 'https://api.infobip.com';
    
    if (!apiKey) {
      throw new Error('Infobip SMS configuration incomplete - missing API key');
    }

    const response = await fetch(`${baseUrl}/sms/2/text/advanced`, {
      method: 'POST',
      headers: {
        'Authorization': `App ${apiKey}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify({
        messages: [
          {
            from: config.phone_number,
            destinations: [
              {
                to: phoneNumber
              }
            ],
            text: message
          }
        ]
      })
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(`Infobip SMS API error: ${response.status} - ${errorData.requestError?.serviceException?.text || response.statusText}`);
    }

    const result = await response.json();
    console.log(`✅ [sendSmsInfobip] SMS sent successfully:`, result);
    
    const firstMessage = result.messages?.[0];
    const messageStatus = firstMessage?.status;
    
    console.log(`📱 [sendSmsInfobip] Message status:`, {
      groupId: messageStatus?.groupId,
      groupName: messageStatus?.groupName,
      id: messageStatus?.id,
      name: messageStatus?.name,
      description: messageStatus?.description
    });
    
    return {
      success: true,
      messageId: firstMessage?.messageId,
      status: messageStatus,
      provider: 'infobip'
    };
  } catch (error) {
    console.error(`❌ [sendSmsInfobip] Error sending SMS:`, error.message);
    return {
      success: false,
      error: error.message,
      provider: 'infobip'
    };
  }
}

/**
 * Send SMS using Twilio
 * @param {string} phoneNumber - Recipient phone number (E.164 format)
 * @param {string} message - SMS message content
 * @param {object} config - SMS configuration
 * @returns {object} Result object with success status and message
 */
export async function sendSmsTwilio(phoneNumber, message, config) {
  try {
    console.log(`📱 [sendSmsTwilio] Sending SMS to ${phoneNumber}`);
    
    const accountSid = config.account_sid;
    const authToken = (config.auth_token && config.auth_token !== '' && config.auth_token !== null) ? decrypt(config.auth_token) : '';
    
    if (!accountSid || !authToken) {
      throw new Error('Twilio SMS configuration incomplete');
    }

    const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Authorization': `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString('base64')}`
      },
      body: new URLSearchParams({
        From: config.phone_number,
        To: phoneNumber,
        Body: message
      })
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(`Twilio SMS API error: ${response.status} - ${errorData.message || response.statusText}`);
    }

    const result = await response.json();
    console.log(`✅ [sendSmsTwilio] SMS sent successfully:`, result.sid);
    
    return {
      success: true,
      messageId: result.sid,
      provider: 'twilio'
    };
  } catch (error) {
    console.error(`❌ [sendSmsTwilio] Error sending SMS:`, error.message);
    return {
      success: false,
      error: error.message,
      provider: 'twilio'
    };
  }
}

/**
 * Send SMS using the configured provider
 * @param {string} phoneNumber - Recipient phone number (E.164 format)
 * @param {string} message - SMS message content
 * @param {object} config - SMS configuration
 * @returns {object} Result object with success status and message
 */
export async function sendSms(phoneNumber, message, config) {
  console.log(`📱 [sendSms] Sending SMS via ${config.provider} to ${phoneNumber}`);
  
  switch (config.provider) {
    case 'azure':
      return await sendSmsAzure(phoneNumber, message, config);
    case 'infobip':
      return await sendSmsInfobip(phoneNumber, message, config);
    case 'twilio':
      return await sendSmsTwilio(phoneNumber, message, config);
    default:
      return {
        success: false,
        error: `Unsupported SMS provider: ${config.provider}`,
        provider: config.provider
      };
  }
}

/**
 * Validate phone number format (E.164)
 * @param {string} phoneNumber - Phone number to validate
 * @returns {boolean} True if valid E.164 format
 */
export function validatePhoneNumber(phoneNumber) {
  if (!phoneNumber) return false;
  
  // E.164 format: + followed by up to 15 digits
  const e164Regex = /^\+[1-9]\d{1,14}$/;
  return e164Regex.test(phoneNumber);
}

/**
 * Format phone number to E.164 format
 * @param {string} phoneNumber - Phone number to format
 * @param {string} countryCode - Default country code (e.g., 'US')
 * @returns {string} Formatted phone number or null if invalid
 */
export function formatPhoneNumber(phoneNumber, countryCode = 'US') {
  if (!phoneNumber) return null;
  
  // Remove all non-digit characters
  const digits = phoneNumber.replace(/\D/g, '');
  
  // If it already starts with +, return as is if valid
  if (phoneNumber.startsWith('+')) {
    return validatePhoneNumber(phoneNumber) ? phoneNumber : null;
  }
  
  // Add country code based on common patterns
  if (digits.length === 10 && countryCode === 'US') {
    return `+1${digits}`;
  } else if (digits.length === 11 && digits.startsWith('1')) {
    return `+${digits}`;
  } else if (digits.length >= 10) {
    // For other countries, assume it needs a country code
    // This is a simplified implementation - in production, use libphonenumber
    return `+${digits}`;
  }
  
  return null;
}

/**
 * Create SMS message for worker
 * @param {string} firstName - Recipient's first name
 * @param {string} link - Worker link
 * @param {string} accessCode - Access code
 * @param {string} companyName - Company name
 * @returns {string} Formatted SMS message
 */
export function createWorkerSmsMessage(firstName, link, accessCode, companyName = 'ReadyMedGo') {
  const greeting = firstName ? `Hi ${firstName},` : 'Hi,';

  // Do not truncate URLs; use a clear "Tap here" phrasing to avoid clients cutting the link
  let message = `${greeting} You have a new medication assessment. Tap here: ${link}`;

  if (accessCode) {
    message += ` Code: ${accessCode}`;
  }

  message += ` - ${companyName}`;

  return message;
}
