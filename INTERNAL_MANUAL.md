# Internal User Types Manual

## User Type Definitions

### Platform Users (Platform Admins)
- **category**: `admin`
- **is_admin**: `true`
- **belongs to**: platform company (ReadyMedGo)
- **can see**: **ALL RECORDS** (companies, users, sites, workers, assessments, approvals)
- **can create users for**: any company
- **note**: Platform users can only be admins

### Provider Users (Provider Admins & Providers)
- **category**: `admin` OR `provider`
- **is_admin**: `true` (Provider Admin) OR `false` (Provider)
- **belongs to**: provider company (Resile)
- **can see**: **ALL RECORDS related to clients linked to their provider** in `provider_clients` table
- **can create users for**: their own provider company + client companies
- **note**: Both Provider Admin and Provider have same data access permissions

### Referrer
- **category**: `referrer`
- **is_admin**: `false`
- **belongs to**: client company (Thiess)
- **can see**: **ALL RECORDS related to their client company**
- **can create users for**: only their own company

## Data Access Permissions

1. **Platform Users** → See **ALL RECORDS** across the entire system
2. **Provider Users** → See **ALL RECORDS** for clients linked to their provider in `provider_clients` table
3. **Referrer** → See **ALL RECORDS** for their own client company

## Access Hierarchy

### Platform Users (ReadyMedGo)
- **Can see**: ALL companies, users, sites, workers, assessments, approvals
- **Cannot see**: Nothing is hidden from platform users
- **Purpose**: System administrators with full access

### Provider Users (Resile)
- **Can see**: 
  - Their own provider company (Resile)
  - All client companies linked via `provider_clients` table
  - All users, sites, workers, assessments, approvals for these companies
- **Cannot see**: 
  - Platform companies (ReadyMedGo)
  - Platform users (ReadyMedGo users)
  - Platform sites
- **Purpose**: Provider administrators managing their clients

### Referrer Users (Client Companies)
- **Can see**: 
  - Only their own client company
  - Only users, sites, workers, assessments, approvals for their own company
- **Cannot see**: 
  - Other client companies
  - Provider companies (Resile)
  - Platform companies (ReadyMedGo)
- **Purpose**: Client company users managing their own data

## Key Points

- **Platform Users** can only be admins and see everything
- **Provider Users** (both admin and non-admin) have identical data access - they see all records for their linked clients
- **Referrer** sees all records for their own company only
- The `provider_clients` table determines which client companies a provider can access
- Data access is based on company relationships, not individual user permissions

## Technical Implementation Notes

### JWT Token Fields
- **`company_category`**: Computed field from `companies.category` table, not stored in `users` table
- **Purpose**: Used for permission checks to distinguish Platform Admin vs Provider Admin
- **Fallback**: If not in JWT token, system queries database to determine company category
- **Backward Compatibility**: Old user sessions without `company_category` in JWT token will work via database fallback

### Company Statistics Definitions

#### Usage Count
- **Definition**: Number of completed assessments (assessments with `submitted_date` populated)
- **Purpose**: Tracks actual usage/consumption of the platform by each company
- **Calculation**: `COUNT(DISTINCT assessments.id) WHERE assessments.submitted_date IS NOT NULL`
- **Note**: Only counts assessments that have been fully completed and submitted, not draft or in-progress assessments

#### User Count
- **Definition**: Total number of users (both admin and non-admin) belonging to the company
- **Purpose**: Tracks total user base for each company
- **Calculation**: `COUNT(DISTINCT users.id) WHERE users.company_id = company.id AND users.is_archived IS NOT TRUE`
- **Note**: Includes all user types (admin, provider, referrer) for accurate company size tracking

#### Worker Count
- **Definition**: Total number of workers created for the company
- **Purpose**: Tracks worker activity for each company
- **Calculation**: `COUNT(DISTINCT referrals.id) WHERE referrals.company_id = company.id AND referrals.is_archived IS NOT TRUE`
- **Note**: Counts all workers regardless of who created them (admin or non-admin users)

### Parent Company Validation Rules

#### Parent Company Restrictions
- **Only Client Companies**: Only companies with `category = 'client'` can be set as parent companies
- **Provider Companies**: Cannot have parent companies (enforced in both frontend and backend)
- **Platform Companies**: Cannot have parent companies (enforced in both frontend and backend)
- **Summary**: Only client companies can have parent companies; platform and provider companies are standalone entities

#### Circular Reference Prevention
- **Self-Reference**: A company cannot be set as its own parent
- **Hierarchy Check**: System prevents circular references by checking if the target parent company is already a descendant of the current company
- **Recursive Query**: Uses a recursive CTE to traverse the company hierarchy and detect circular references

#### Validation Implementation
- **Frontend**: Immediate validation in company selection dropdowns and forms
- **Backend**: Server-side validation in both `/api/createCompany` and `/api/updateCompany` endpoints
- **Error Messages**: Clear error messages for each validation failure scenario

## Timezone Handling

### Database Schema
- **Timestamp Storage**: All timestamp columns use `timestamptz` (timestamp with time zone) to properly store UTC
- **Backend Storage**: All `NOW()` calls use `NOW() AT TIME ZONE 'UTC'` to explicitly store UTC timestamps
- **Timezone Conversion**: `convert_to_user_timezone()` function converts UTC timestamps to user's timezone for display

### Frontend Display
- **Date Formatting**: Frontend formats timezone-adjusted dates without additional timezone conversion
- **Implementation**: Uses separate `toLocaleDateString()` and `toLocaleTimeString()` instead of `toLocaleString()`
- **Standard**: Follows Salesforce approach - store UTC, convert to user timezone for display

### Key Tables Using Timestamptz
- `assessments`: `created_date`, `submitted_date`
- `referrals`: `created_at`, `used_at`
- `approvals`: `created_date`, `approval_date`
- `users`, `oauth_credentials`, `provider_*`, `xero_*`, etc.: `created_at`

### Fix Applied
- **Issue**: Timestamps showing 10 hours ahead (11am AEST displaying as 9pm)
- **Root Cause**: Double timezone conversion due to `timestamp without time zone` columns
- **Solution**: Convert to `timestamptz`, store UTC explicitly, prevent frontend double conversion

## Clinical Cases Definition

### Clinical Case Assessment Criteria
- **Definition**: Assessments requiring clinical consultation based on drug interaction severity
- **Report Types**: 1, 4, 7, 10, 13 (defined by `CONSULT_REPORTS` constant)
- **Source**: `extra_json.reportType` field in assessments table
- **Purpose**: Identifies cases that need clinical review beyond standard assessment

### Clinical Cases Page
- **Location**: `/admin/clinical-cases`
- **Data Source**: `/api/assessments` endpoint filtered by:
  - Report types 1, 4, 7, 10, 13 (consultation-required types), and
  - Stage in { `consult-approved`, `consult-complete` } only
- **Exclusions**: Records in rejected states (e.g., `retest-rejected`) are not clinical cases and are not displayed
- **Display**: Shows approved clinical cases with timestamp, referral details, and status

## Email Configuration System

### Email Configuration Architecture
The system supports three email authentication methods per company:
1. **Basic Authentication**: Username/password SMTP
2. **Microsoft 365 OAuth**: OAuth-based authentication for Microsoft 365
3. **Gmail OAuth**: OAuth-based authentication for Gmail

### Database Schema for Email Configuration

#### `smtp_settings` Table
- **Purpose**: Stores SMTP server configuration and authentication method selection
- **Key Fields**:
  - `company_id`: References companies table
  - `smtp_host`: SMTP server hostname (required for all methods)
  - `smtp_port`: SMTP server port (required for all methods)
  - `smtp_user`: Username (only for basic auth)
  - `smtp_pass`: Password (only for basic auth, encrypted)
  - `smtp_from`: From email address (only for basic auth)
  - `auth_type`: 'basic', 'ms365', or 'gmail'
  - `is_active`: Boolean - only one configuration per company can be active
  - `company_name`: Denormalized company name for display
- **Constraints**: Multiple configurations per company allowed, but only one active at a time

#### `oauth_app_config` Table
- **Purpose**: Stores OAuth application credentials (Client ID, Client Secret, Redirect URI)
- **Key Fields**:
  - `company_id`: References companies table
  - `provider`: 'microsoft' or 'google'
  - `oauth_client_id`: OAuth application client ID
  - `oauth_client_secret`: OAuth application client secret (encrypted)
  - `redirect_uri`: OAuth redirect URI
- **Constraints**: One record per company per provider (unique constraint on company_id + provider)

#### `oauth_credentials` Table
- **Purpose**: Stores OAuth user tokens obtained after user authorization
- **Key Fields**:
  - `company_id`: References companies table
  - `provider`: 'microsoft' or 'google'
  - `user_email`: Email address of the authorized user
  - `access_token`: OAuth access token (encrypted)
  - `refresh_token`: OAuth refresh token (encrypted)
  - `scope`: OAuth scope permissions
  - `expires_at`: Token expiration timestamp
- **Constraints**: One record per company per provider (unique constraint on company_id + provider)

### Email Configuration Workflow

#### For Basic Authentication:
1. User fills in SMTP host, port, username, password, and from address
2. System creates record in `smtp_settings` with `auth_type = 'basic'`
3. Configuration is immediately ready for use

#### For OAuth Authentication (Microsoft 365/Gmail):
1. **Step 1**: User fills in SMTP host and port
2. **Step 2**: User configures OAuth app credentials in `oauth_app_config`
3. **Step 3**: User authorizes the application via OAuth flow
4. **Step 4**: System stores OAuth tokens in `oauth_credentials`
5. **Step 5**: System creates record in `smtp_settings` with `auth_type = 'ms365'` or `'gmail'`
6. Configuration is ready for use

### Email Configuration UI Design Principles
- **Always Show All Forms**: Display all three authentication methods simultaneously
- **Independent Configuration**: Each method can be configured and saved independently
- **One Active at a Time**: Only one configuration per company can be active
- **Persistent Data**: Switching between methods preserves previously entered data
- **Clear Status Indicators**: Show which configuration is active and which are ready to use

### Email Configuration API Endpoints
- **GET `/api/smtp-settings?company_id=X`**: Retrieve all configurations for a company
- **POST `/api/smtp-settings`**: Create new configuration (automatically deactivates others)
- **PUT `/api/smtp-settings/:id`**: Update existing configuration
- **DELETE `/api/smtp-settings/:id`**: Delete configuration
- **POST `/api/smtp-settings/:id/activate`**: Activate specific configuration

### OAuth Domain Restrictions

**Important**: OAuth providers (Google, Microsoft) have strict domain verification requirements that may prevent OAuth setup on Azure App Service domains.

#### Domain Verification Issues
- **Azure App Service Domains**: Domains like `readymedgo-dzf6fjcde5cvf0dj.australiaeast-01.azurewebsites.net` are considered subdomains
- **Google OAuth**: Requires verified top-level domains, not subdomains
- **Microsoft OAuth**: Similar domain verification requirements for production apps
- **Error**: "Invalid domain: must be a top private domain" when trying to authorize subdomains

#### Solutions for OAuth Issues
1. **Use Basic Authentication**: Most reliable option, works with any domain
2. **Custom Domain**: Purchase and configure a custom domain (e.g., `readymedgo.com`)
3. **Alternative Email Services**: Use SendGrid, Mailgun, or similar services
4. **Development Mode**: OAuth apps in testing mode may work but have limitations

#### Recommended Approach
- **For Production**: Use Basic Authentication with app-specific passwords
- **For Development**: OAuth may work in testing mode
- **For Enterprise**: Consider custom domain or dedicated email service

#### Basic Authentication Setup
- **Microsoft 365**: Use `smtp.office365.com:587` with email and app password
- **Gmail**: Use `smtp.gmail.com:587` with email and app password
- **Note**: Microsoft is phasing out Basic Auth, but it still works for most tenants
- **POST `/api/oauth/app`**: Save OAuth app configuration
- **GET `/api/oauth/status?company_id=X`**: Check OAuth setup completeness

## SMS Integration

### SMS Provider Configuration
- **Supported Providers**: Azure Communication Services (recommended) or Twilio
- **Configuration**: Set via admin panel in `sms_settings` table per company
- **Required Fields**: Provider credentials (API key/connection string or Account SID/Auth Token)
- **Phone Number**: Sender phone number for SMS delivery

### SMS Communication Options
- **Email Only**: Traditional email delivery (default)
- **SMS Only**: SMS delivery to phone number
- **Both**: Send via email and SMS simultaneously
- **Configuration**: Set during referral creation or resend operations

### SMS Database Schema
- **`sms_settings` table**: Stores SMS provider configuration per company
- **`referrals.phone_number`**: Stores recipient phone number for SMS
- **`referrals.communication_method`**: Tracks delivery method (email/sms/both)

### SMS Costs
- **Azure Communication Services**: ~$0.0075 per SMS (US)
- **Twilio**: ~$0.0075 per SMS (US)
- **Billing**: Only charged when SMS is actually sent, not for configuration

### SMS Implementation
- **Backend**: SMS utility functions in `utils/sms.js`
- **API Endpoints**: Updated worker creation and resend endpoints support SMS
- **Frontend**: Phone number field and SMS checkboxes in worker forms
- **Validation**: E.164 phone number format validation

## Worker Creation Duplicate Prevention

### Duplicate Worker Detection
- **Purpose**: Prevents accidental creation of multiple workers with identical identifying information
- **Check Criteria**: First name, last name, and date of birth must match exactly
- **Validation**: Case-insensitive comparison with whitespace trimming
- **Scope**: Only checks active workers (excludes archived records)

### Duplicate Check Process
1. **User submits worker creation** with first name, last name, and date of birth
2. **System queries database** for existing workers with matching criteria
3. **If duplicates found**: Returns HTTP 409 (Conflict) with duplicate details
4. **Frontend displays confirmation dialog** showing existing worker information
5. **User can choose**: Cancel creation or proceed anyway with explicit confirmation

### API Response for Duplicates
- **Status Code**: 409 Conflict
- **Error Type**: `DUPLICATE_WORKER_FOUND`
- **Response Data**: Array of duplicate worker records with names, emails, and creation dates
- **Bypass Option**: `ignoreDuplicate` flag allows creation after user confirmation

### Frontend Duplicate Handling
- **Detection**: Catches `DUPLICATE_WORKER_FOUND` error response
- **User Interface**: Shows confirmation dialog with duplicate worker details
- **Confirmation**: "Are you sure you want to create another worker with the same details?"
- **Bypass Function**: `createWorkerIgnoreDuplicate()` creates worker after confirmation

### Use Cases for Duplicate Workers
- **Legitimate Scenarios**: Same person in different roles, different time periods, different projects
- **Data Integrity**: Prevents accidental duplicate creation while allowing intentional duplicates
- **User Control**: Gives users final decision on whether to proceed with duplicate creation

## Provider Admin Logo Section (Temporarily Removed)

### Current Status
- **Logo Section**: Completely removed for provider admins (esmith)
- **Reason**: Picture merge function in reports is not working correctly
- **Workaround**: Reports are using hardcoded logos during this period
- **Platform Admins**: Logo section still available for all companies (eharv1)

### Implementation Details
- **Frontend**: Entire logo section conditionally hidden based on user type
- **User Interface**: Provider admins see clean interface without logo options
- **Colour Settings**: Remain fully functional for all user types
- **Platform Admin Access**: Logo upload, display, and management available for all companies

### Technical Notes
- **User-Based Logic**: `data.canPickClient` determines logo section visibility
- **Platform Admin (eharv1)**: `canPickClient = true` → Logo section visible for all companies
- **Provider Admin (esmith)**: `canPickClient = false` → Logo section hidden for all companies
- **Clean Removal**: No UI elements or notices - just clean absence of logo section
- **Re-enablement**: Change condition back when picture merge is fixed

## Generated Report Storage

### Current Storage Implementation
- **Storage Location**: Local file system in `reports/generated` folder
- **File Format**: .docx files (Word documents)
- **Naming Convention**: `report_{workerId}_{workerName}_{reportType}_{timestamp}.docx`
- **Local Storage**: Reports stored on server's local disk
- **Azure Storage**: Reports stored in App Service file system at `/home/site/wwwroot/reports/generated`

### Storage Capacity
- **Azure App Service**: 10 GB total disk space
- **Current Usage**: ~27 MB in Azure, ~5 MB locally (as of October 2025)
- **Average Report Size**: ~140 KB per report
- **Capacity**: Can store approximately 73,000 reports before reaching storage limits
- **Sustainability**: Current setup sustainable for years at typical usage rates

### Report File Management
- **Persistence**: Files survive app restarts and deployments
- **Backup**: Included in Azure App Service automatic backups
- **Retention**: Reports stored indefinitely unless manually deleted
- **Access**: Reports accessible via `/api/downloadReport` and `/api/workerReports` endpoints

### Viewing Azure Storage
**Method 1 - Kudu Console (Recommended):**
1. Azure Portal → App Service → Advanced Tools (Kudu)
2. Debug Console → CMD or PowerShell
3. Navigate to `/home/site/wwwroot/reports/generated`
4. View all report files with sizes and dates

**Method 2 - Check Disk Usage:**
```bash
df -h /home  # Shows total, used, and available storage
du -sh /home/site/wwwroot/reports/generated  # Shows report folder size
ls -lh /home/site/wwwroot/reports/generated  # Lists all reports with details
```

### Deleting Reports
**Delete All Reports:**
```bash
rm -f /home/site/wwwroot/reports/generated/*
```

**Delete Reports for Specific Worker:**
```bash
rm -f /home/site/wwwroot/reports/generated/report_{workerId}_*
```

**Delete Temporary Files:**
```bash
rm -f /home/site/wwwroot/reports/generated/temp_*
```

**Delete Reports Older Than 30 Days:**
```bash
find /home/site/wwwroot/reports/generated -name "*.docx" -mtime +30 -delete
```

### Report Severity Icons
Reports displayed in UI show severity based on report type:
- **Minor (✓ - Green)**: Report types 0, 2, 5, 8 → Fit for Duty
- **Moderate (— - Yellow)**: Report types 3, 6, 9, 11, 12 → Fit with Precautions
- **Major (✕ - Red)**: Report types 1, 4, 7, 10, 13 → Unfit for Duty

Severity is extracted from filename pattern and mapped to fitness status for display purposes.

### Future Storage Considerations
**When to Consider Azure Blob Storage:**
- Scaling to multiple app instances (file sync issues)
- Storage usage exceeds 5 GB (50% of capacity)
- Need for geo-redundancy and CDN distribution
- Requirement for advanced backup and retention policies

**Benefits of Azure Blob Storage:**
- Unlimited scalable storage (~$0.02/GB/month)
- Built-in redundancy and geo-replication
- CDN integration for faster global downloads
- Better disaster recovery capabilities
- Independent scaling from compute resources