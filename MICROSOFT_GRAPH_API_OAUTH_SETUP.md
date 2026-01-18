# Microsoft Graph API OAuth Setup (Application-Level)

This document explains how to configure Microsoft OAuth for **application-level authentication** (no user login required).

## What Changed

- **Before**: Delegated OAuth (user login required, SMTP.Send permission)
- **After**: Application OAuth (no login, Mail.Send permission via Graph API)

## Azure AD App Registration Setup

### 1. API Permissions

1. Go to Azure Portal → Azure Active Directory → App registrations → Your app
2. Navigate to **API permissions**
3. **Remove** these delegated permissions:
   - `offline_access` (delegated)
   - `SMTP.Send` (delegated)
   - `User.Read` (delegated) - if not needed

4. **Add** these application permissions:
   - Click **Add a permission**
   - Select **Microsoft Graph**
   - Select **Application permissions**
   - Add: `Mail.Send` (Application permission)
   - Click **Add permissions**

5. **Grant admin consent**:
   - Click **Grant admin consent for [Your Organization]**
   - Confirm the consent

### 2. Authentication

- Redirect URIs are **not needed** for application OAuth (client credentials flow)
- You can remove the redirect URI or keep it for backward compatibility

### 3. Certificates & secrets

- Ensure you have a valid **Client secret** configured
- The client secret is used for authentication (no user login)

## How It Works

1. **OAuth Connection**: Admin clicks "Connect OAuth" → Server directly acquires token using client ID/secret (no user login)
2. **Token Storage**: Application token stored in database (no refresh token needed)
3. **Email Sending**: Uses Microsoft Graph API `/users/{email}/sendMail` endpoint instead of SMTP
4. **Token Refresh**: When token expires, automatically gets new token using client credentials

## Testing

1. Delete existing OAuth credentials:
   ```sql
   DELETE FROM oauth_credentials WHERE company_id = 3 AND provider = 'microsoft';
   ```

2. Click "Connect OAuth" in the admin interface
3. Should connect immediately without requiring login
4. Test sending an email

## Important Notes

- **No user login required** - this is the key difference
- **Mail.Send application permission** must be granted by admin
- **From email address** should be set in `smtp_settings.smtp_from` (the mailbox to send from)
- The mailbox must exist in your Microsoft 365 tenant

## Troubleshooting

- **"Insufficient privileges"**: Ensure `Mail.Send` application permission is granted with admin consent
- **"User not found"**: The `smtp_from` email address doesn't exist in your tenant
- **"Invalid client secret"**: Check the client secret in Azure AD matches what's in your database
