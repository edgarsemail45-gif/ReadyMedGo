# Xero Integration for Invoice Generation

This document explains how to set up and use the Xero integration for automatic invoice generation and billing.

## Overview

The Xero integration allows you to:
- Configure your own Xero app settings through the UI
- Connect your Xero account to the application
- Map your clients to Xero contacts
- Generate invoices for specific date ranges
- Push invoices directly to Xero
- Track invoice generation history

## Setup Instructions

### 1. Database Setup

The required database tables have already been created:
- `xero_config` - Stores provider-specific Xero API credentials and connection status
- `xero_contact_mapping` - Maps your clients to Xero contacts with billing rates
- `invoice_generation_history` - Tracks invoice generation history

### 2. Xero App Setup

#### A. Create a Xero App

1. Go to [Xero Developer Portal](https://developer.xero.com/app/manage)
2. Click "New App" or use an existing app
3. Configure your app:
   - **App Name**: Drug Interaction Tool (or your preferred name)
   - **App Type**: Web app
   - **Redirect URI**: `http://localhost:3000/api/xero/callback` (for development)
   - **Scopes**: 
     - `offline_access`
     - `accounting.transactions`
     - `accounting.contacts`

#### B. Get Your App Credentials

1. Copy the **Client ID** and **Client Secret** from your Xero app
2. You'll enter these in the application UI (no environment variables needed)

### 3. Application Configuration

1. Go to **Admin** → **Xero Settings**
2. Click **Configure App**
3. Enter your Xero app details:
   - **App Name**: Your app name (e.g., "Drug Interaction Tool")
   - **Client ID**: Your Xero app Client ID
   - **Client Secret**: Your Xero app Client Secret
   - **Redirect URI**: `http://localhost:3000/api/xero/callback` (for development)
4. Click **Save Configuration**

**Notes:**
- For production, change the redirect URI to your actual domain
- Make sure the redirect URI matches what's configured in your Xero app
- Each provider can have their own Xero app configuration

## Usage

### 1. Configure Your Xero App

1. Go to **Admin** → **Xero Settings**
2. Click **Configure App**
3. Enter your Xero app credentials from the Xero Developer Portal
4. Click **Save Configuration**

### 2. Connect to Xero

1. In **Xero Settings**, click **Connect to Xero**
2. You'll be redirected to Xero to authorize the application
3. After authorization, you'll be redirected back to the settings page

### 3. Configure Client Mappings

1. In **Xero Settings**, go to the **Client to Xero Contact Mapping** section
2. Click **Add Mapping**
3. Select a client company from the dropdown
4. Enter the corresponding Xero contact name
5. Set the billing rate for this client
6. Click **Add Mapping**

### 4. Generate Invoices

1. Go to **Admin** → **Invoice Generation**
2. Select a company
3. Choose a date range
4. Optionally select specific clients
5. Click **Preview Invoice** to see what will be generated
6. Click **Generate in Xero** to create the invoice

## Features

### Provider-Specific Configuration
- **Individual Xero Apps**: Each provider can have their own Xero app
- **UI Configuration**: All settings managed through the web interface
- **No Environment Variables**: No server configuration required
- **Secure Storage**: Credentials stored securely in the database

### Invoice Generation
- **Date Range Selection**: Choose specific periods for invoicing
- **Client Filtering**: Generate invoices for specific clients or all clients
- **Preview Functionality**: See invoice details before creating
- **Automatic Calculation**: Billing rates are automatically applied

### Invoice Tracking
- **History**: View all generated invoices
- **Status Tracking**: Monitor invoice status (pending, sent, paid, failed)
- **Xero Integration**: Invoices are created directly in Xero

### Client Management
- **Contact Mapping**: Link your clients to Xero contacts
- **Billing Rates**: Set different rates for different clients
- **Flexible Billing**: Support for various billing models

## API Endpoints

### Configuration
- `GET /api/xero/config` - Get connection status and app settings
- `POST /api/xero/config` - Save Xero app configuration

### Authentication
- `GET /api/xero/auth` - Initiate OAuth flow
- `GET /api/xero/callback` - Handle OAuth callback
- `POST /api/xero/disconnect` - Disconnect from Xero

### Contact Management
- `GET /api/xero/clients` - Get available clients
- `GET /api/xero/contact-mappings` - Get contact mappings
- `POST /api/xero/contact-mappings` - Create contact mapping
- `DELETE /api/xero/contact-mappings/:id` - Delete contact mapping

### Invoice Generation
- `POST /api/xero/preview-invoice` - Preview invoice before generation
- `POST /api/xero/generate-invoice` - Generate and send invoice to Xero
- `GET /api/xero/invoice-history` - Get invoice generation history

## Invoice Data Structure

The system generates invoices based on:
- **Assessment History**: Drug interaction assessments completed
- **Date Range**: Specified start and end dates
- **Client Mapping**: Links to Xero contacts with billing rates
- **Billing Rates**: Per-assessment rates configured for each client

## Error Handling

The integration includes comprehensive error handling:
1. **Configuration Errors**: If Xero app is not configured, users are guided to configure it
2. **OAuth Errors**: If Xero authentication fails, users are redirected with error messages
3. **API Errors**: If Xero API calls fail, detailed error messages are logged
4. **Database Errors**: Connection and query errors are handled gracefully
5. **Validation**: Input validation ensures data integrity

## Troubleshooting

### Common Issues

1. **"Xero app not configured" error**
   - Go to Xero Settings and click "Configure App"
   - Enter your Xero app credentials from the Xero Developer Portal

2. **"Xero not connected" error**
   - Go to Xero Settings and reconnect your account
   - Check that your Xero app credentials are correct

3. **"Failed to create Xero invoice" error**
   - Verify your Xero app has the correct scopes
   - Check that the contact exists in Xero
   - Ensure your Xero account has the necessary permissions

4. **OAuth callback errors**
   - Verify the redirect URI matches your Xero app configuration
   - Check that your app settings are saved correctly

### Debug Mode

Enable debug logging by adding to your `.env` file:
```env
DEBUG=xero:*
```

## Security Considerations

- **Provider Isolation**: Each provider can only access their own Xero configuration
- **OAuth 2.0**: Uses secure OAuth 2.0 flow for authentication
- **Token Storage**: Access tokens are stored securely in the database
- **Scope Limitation**: Only requests necessary scopes (transactions and contacts)
- **Credential Encryption**: Consider encrypting sensitive credentials in production

## Production Deployment

For production deployment:

1. **Update Redirect URI**: Change to your production domain in the UI
2. **SSL Required**: Xero requires HTTPS for production
3. **Database Security**: Ensure database connections are secure
4. **Credential Encryption**: Consider encrypting client secrets in the database
5. **Monitoring**: Set up logging and monitoring for the integration

## Multi-Provider Support

The system supports multiple providers with different Xero configurations:

- **Individual Apps**: Each provider can create their own Xero app
- **Isolated Data**: Providers can only access their own configurations and data
- **Independent Billing**: Each provider manages their own client mappings and billing rates
- **Separate Histories**: Invoice generation history is provider-specific

## Support

For issues with the Xero integration:
1. Check the application logs for detailed error messages
2. Verify your Xero app configuration in the UI
3. Ensure your Xero app has the correct scopes and redirect URI
4. Test with a small date range first
5. Check that your Xero account has the necessary permissions 