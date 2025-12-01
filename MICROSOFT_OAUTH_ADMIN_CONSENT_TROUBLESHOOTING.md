# Microsoft OAuth Admin Consent Troubleshooting Guide

## Important: Azure AD Tenant vs Azure Subscription

**Key Distinction:**
- **Azure AD Tenant (resile.com.au)**: Where the app registration lives and where admin consent workflow is configured
- **Azure Subscription (your hosting)**: Where your app is deployed - separate from Azure AD

The admin consent workflow is configured in the **IT admin's Azure AD tenant (resile.com.au)**, NOT in your Azure subscription where the app is hosted.

## Problem
When a user clicks "Connect OAuth" and requests admin approval, the IT administrator is not receiving the consent request notification.

**Note:** This was working previously, so something may have changed in the Azure AD tenant configuration.

## Root Causes

### 1. Admin Consent Workflow Not Enabled
Azure AD has an "Admin consent workflow" feature that must be enabled for user requests to automatically notify administrators.

### 2. App Registration Configuration Issues
The app registration in Azure AD may not be properly configured to require admin consent for the requested permissions.

### 3. Permission Not Added to App Registration
The `SMTP.Send` permission may not be explicitly added to the app registration in Azure AD.

## Solutions

### Solution 1: Verify/Enable Admin Consent Workflow (Recommended)

**IMPORTANT:** This setting is configured in the **IT admin's Azure AD tenant (resile.com.au)**, NOT in the user's Azure subscription.

**Steps for IT Administrator (in resile.com.au Azure AD):**

1. **Go to Azure Portal** → Azure Active Directory → Enterprise applications
2. **Click "User settings"** in the left menu
3. **Find "Admin consent requests"** section
4. **Check if "Users can request admin consent to apps they are unable to consent to" is enabled**
   - If disabled, this explains why notifications aren't being received
   - If enabled, check the "Selected admins" list to ensure the correct admins are selected
5. **If disabled, enable it** and set "Selected admins" to receive consent requests (or "All admins")
6. **Save** the changes

**What this does:**
- When users request access to apps requiring admin consent, designated admins receive email notifications
- Admins can approve/deny requests from the Azure Portal

**Why this might have stopped working:**
- The workflow may have been disabled during a tenant settings update
- The admin email list may have changed
- Tenant policies may have been updated

### Solution 2: Use Direct Admin Consent Endpoint

**For IT Administrator:**

Instead of waiting for a user request, the IT admin can directly grant consent using this URL:

```
https://login.microsoftonline.com/common/adminconsent?client_id={CLIENT_ID}&redirect_uri={REDIRECT_URI}
```

**Replace:**
- `{CLIENT_ID}` with: `2b5c632a-944f-41c3-bc76-594b724c0fe2`
- `{REDIRECT_URI}` with: `https://readymedgo-dzf6fjcde5cvf0dj.australiaeast-01.azurewebsites.net/api/oauth/ms365/callback`

**Full URL:**
```
https://login.microsoftonline.com/common/adminconsent?client_id=2b5c632a-944f-41c3-bc76-594b724c0fe2&redirect_uri=https://readymedgo-dzf6fjcde5cvf0dj.australiaeast-01.azurewebsites.net/api/oauth/ms365/callback
```

**Steps:**
1. IT admin opens the URL above (while signed in as admin)
2. Microsoft shows the consent screen with all requested permissions
3. IT admin clicks "Accept"
4. Redirects back to the app with confirmation
5. User can then proceed with normal OAuth flow

### Solution 3: Verify App Registration Configuration

**Steps for IT Administrator:**

1. **Go to Azure Portal** → Azure Active Directory → App registrations
2. **Find the app** with Client ID: `2b5c632a-944f-41c3-bc76-594b724c0fe2`
3. **Click "API permissions"**
4. **Verify these permissions are added:**
   - `offline_access` (Microsoft Graph - Delegated)
   - `SMTP.Send` (Office 365 Exchange Online - Delegated)
5. **For each permission, check:**
   - Status should show "Admin consent required" or "Granted for [tenant]"
   - If not granted, click "Grant admin consent for [tenant]"
6. **Click "Grant admin consent"** button at the top (if permissions are not already granted)

### Solution 4: Check Tenant Settings

**Steps for IT Administrator:**

1. **Go to Azure Portal** → Azure Active Directory → Enterprise applications
2. **Click "User settings"**
3. **Check "User consent settings":**
   - If set to "Don't allow user consent", admin consent is required
   - If set to "Allow user consent for apps from verified publishers", users can consent to some apps
4. **Check "Admin consent requests":**
   - Should be enabled (see Solution 1)
   - Should have admins selected to receive notifications

## Verification Steps

### For IT Administrator:

1. **Check if permissions are granted:**
   - Azure Portal → App registrations → [Your App] → API permissions
   - Look for green checkmarks next to permissions
   - Status should show "Granted for [tenant]"

2. **Check admin consent requests:**
   - Azure Portal → Azure Active Directory → Enterprise applications
   - Click "Admin consent requests" (if workflow is enabled)
   - Check for pending requests

3. **Test direct admin consent:**
   - Use the admin consent URL from Solution 2
   - Sign in as admin
   - Grant consent
   - Verify redirect back to app

### For User (After Admin Consent):

1. **Click "Connect OAuth"** in the email settings page
2. **Sign in** with Microsoft account
3. **Accept permissions** (should not show "request approval" if admin consent is granted)
4. **Check Azure logs** for successful token exchange
5. **Verify refresh token** is present in the logs

## Expected Behavior

### Before Admin Consent:
- User clicks "Connect OAuth"
- Redirects to Microsoft login
- Shows "Request approval" screen
- User submits request
- **Issue:** IT admin doesn't receive notification

### After Admin Consent (via direct endpoint):
- IT admin uses admin consent URL
- Grants consent
- User clicks "Connect OAuth"
- Redirects to Microsoft login
- User signs in and accepts
- OAuth completes successfully
- Refresh token is obtained

### After Admin Consent (via workflow):
- User clicks "Connect OAuth"
- Redirects to Microsoft login
- Shows "Request approval" screen
- User submits request
- **Fixed:** IT admin receives email notification
- IT admin approves in Azure Portal
- User clicks "Connect OAuth" again
- OAuth completes successfully

## Database Configuration

**Current OAuth App Config (from Azure Postgres):**
- Company ID: 3
- Provider: microsoft
- Client ID: `2b5c632a-944f-41c3-bc76-594b724c0fe2`
- Redirect URI: `https://readymedgo-dzf6fjcde5cvf0dj.australiaeast-01.azurewebsites.net/api/oauth/ms365/callback`

## Required Permissions

The app requests these OAuth scopes:
- `offline_access` - Required to obtain refresh tokens
- `https://outlook.office.com/SMTP.Send` - Required to send emails via SMTP

Both permissions require **admin consent** in Azure AD.

## Additional Notes

- The app uses the `/common` endpoint for multi-tenant support
- Admin consent is **tenant-wide** - once granted, all users in the tenant can use the app
- If admin consent is revoked, users will need to request it again
- The app logs all OAuth interactions - check Azure application logs for detailed information

## Next Steps

1. **IT Administrator:** Use Solution 2 (direct admin consent URL) for immediate resolution
2. **IT Administrator:** Enable admin consent workflow (Solution 1) for future requests
3. **IT Administrator:** Verify app registration configuration (Solution 3)
4. **User:** After admin consent is granted, click "Connect OAuth" again to complete the flow
5. **User:** Check Azure logs to verify refresh token is obtained

