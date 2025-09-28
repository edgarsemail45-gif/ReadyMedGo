# Internal User Types Manual

## User Type Definitions

### Platform Users (Platform Admins)
- **category**: `admin`
- **is_admin**: `true`
- **belongs to**: platform company (ReadyMedGo)
- **can see**: **ALL RECORDS** (companies, users, sites, referrals, assessments, approvals)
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
- **Can see**: ALL companies, users, sites, referrals, assessments, approvals
- **Cannot see**: Nothing is hidden from platform users
- **Purpose**: System administrators with full access

### Provider Users (Resile)
- **Can see**: 
  - Their own provider company (Resile)
  - All client companies linked via `provider_clients` table
  - All users, sites, referrals, assessments, approvals for these companies
- **Cannot see**: 
  - Platform companies (ReadyMedGo)
  - Platform users (ReadyMedGo users)
  - Platform sites
- **Purpose**: Provider administrators managing their clients

### Referrer Users (Client Companies)
- **Can see**: 
  - Only their own client company
  - Only users, sites, referrals, assessments, approvals for their own company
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

#### Referral Count
- **Definition**: Total number of referrals created for the company
- **Purpose**: Tracks referral activity for each company
- **Calculation**: `COUNT(DISTINCT referrals.id) WHERE referrals.company_id = company.id AND referrals.is_archived IS NOT TRUE`
- **Note**: Counts all referrals regardless of who created them (admin or non-admin users)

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
- **Data Source**: `/api/assessments` endpoint filtered by report types 1, 4, 7, 10, 13
- **Display**: Shows assessments requiring clinical consultation with timestamp, referral details, and status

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
- **API Endpoints**: Updated referral creation and resend endpoints support SMS
- **Frontend**: Phone number field and SMS checkboxes in referral forms
- **Validation**: E.164 phone number format validation