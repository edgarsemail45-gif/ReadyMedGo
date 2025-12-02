# OAuth Development/Testing Guide

## Overview
This guide helps you set up and test Microsoft OAuth in a development/test organization before deploying to production.

## Why Test in Dev First?
- Avoid disrupting production users
- Test OAuth flows without affecting real email sending
- Verify admin consent workflow
- Debug issues safely
- No risk to production data

## Setup Steps

### 1. Create/Use a Dev Azure AD Tenant

**Option A: Use Existing Dev Tenant**
- If you have a separate dev/test Azure AD tenant, use that

**Option B: Create Test User in Same Tenant**
- Create a test user account in your existing tenant
- Use that for testing (won't affect production users)

**Option C: Use Microsoft 365 Developer Program**
- Sign up for free: https://developer.microsoft.com/en-us/microsoft-365/dev-program
- Get a free developer tenant for testing

### 2. Register App in Dev Tenant

**Steps:**
1. Go to Azure Portal → Azure Active Directory (dev tenant)
2. App registrations → New registration
3. Name: `ReadyMedGo OAuth Test` (or similar)
4. Supported account types: **Accounts in any organizational directory and personal Microsoft accounts**
5. Redirect URI: `https://readymedgo-dzf6fjcde5cvf0dj.australiaeast-01.azurewebsites.net/api/oauth/ms365/callback`
6. Register

### 3. Configure API Permissions

**Steps:**
1. In your dev app registration → API permissions
2. Add permission → Office 365 Exchange Online
3. Select **Delegated permissions**
4. Check: `SMTP.Send`
5. Add permission → Microsoft Graph
6. Select **Delegated permissions**
7. Check: `offline_access`
8. **Grant admin consent for [dev tenant]** (click the button)

### 4. Create Client Secret

**Steps:**
1. In app registration → Certificates & secrets
2. New client secret
3. Description: `OAuth Test Secret`
4. Expires: Choose appropriate duration
5. **Copy the secret value immediately** (you won't see it again)

### 5. Update Your App Configuration

**Option A: Use Environment Variables (Recommended for Dev)**
- Set `MS365_CLIENT_ID` to your dev app's Client ID
- Set `MS365_CLIENT_SECRET` to your dev app's secret
- Set `MS365_REDIRECT` to your callback URL

**Option B: Use Database Configuration**
- In your app's email settings, configure OAuth with dev credentials
- Use a test company_id if you have one

### 6. Test the OAuth Flow

**Steps:**
1. Click "Connect OAuth" in your app
2. Sign in with a test user from your dev tenant
3. Grant consent (should work immediately since admin consent is granted)
4. Verify tokens are saved
5. Test sending an email

### 7. Test Admin Consent Workflow (Optional)

**To test the approval workflow:**
1. Revoke admin consent in Azure Portal
2. Try connecting OAuth
3. Submit approval request
4. Approve it yourself (as admin)
5. Complete the flow

## Dev vs Production Configuration

### Development Configuration
- **Client ID**: Dev app registration ID
- **Client Secret**: Dev app secret
- **Tenant**: Dev/test Azure AD tenant
- **Users**: Test accounts only
- **Purpose**: Testing and debugging

### Production Configuration
- **Client ID**: Production app registration ID
- **Client Secret**: Production app secret
- **Tenant**: Production Azure AD tenant (resile.com.au)
- **Users**: Real users
- **Purpose**: Live email sending

## Testing Checklist

- [ ] App registration created in dev tenant
- [ ] API permissions added (SMTP.Send, offline_access)
- [ ] Admin consent granted in dev tenant
- [ ] Client secret created and saved
- [ ] App configured with dev credentials
- [ ] OAuth flow completes successfully
- [ ] Refresh token obtained
- [ ] Email sending works
- [ ] Token refresh works

## Switching Between Dev and Production

**To switch configurations:**
1. Update `oauth_app_config` table with appropriate credentials
2. Or use environment variables to override
3. Clear any existing OAuth credentials for testing
4. Test the flow

## Troubleshooting Dev Environment

**Common Issues:**

1. **"App not found"**
   - Verify Client ID is correct
   - Check you're using dev tenant credentials

2. **"Invalid redirect URI"**
   - Ensure redirect URI matches exactly in app registration
   - Check for trailing slashes or HTTP vs HTTPS

3. **"Admin consent required"**
   - Grant admin consent in dev tenant
   - Verify permissions are added correctly

4. **"Invalid client secret"**
   - Check secret hasn't expired
   - Verify secret value is correct (no extra spaces)

## Best Practices

1. **Never use production credentials in dev**
2. **Use separate app registrations for dev/prod**
3. **Test all OAuth flows in dev first**
4. **Document any issues found in dev**
5. **Only deploy to production after dev testing passes**

## Next Steps After Dev Testing

Once OAuth works in dev:
1. Document the exact steps that worked
2. Share with IT admin for production setup
3. Use the same process for production
4. Deploy to production with confidence

## Resources

- Microsoft 365 Developer Program: https://developer.microsoft.com/en-us/microsoft-365/dev-program
- Azure AD App Registration: https://portal.azure.com/#blade/Microsoft_AAD_RegisteredApps/ApplicationsListBlade
- OAuth 2.0 Documentation: https://learn.microsoft.com/en-us/azure/active-directory/develop/v2-oauth2-auth-code-flow

