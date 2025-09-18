# Internal User Types Manual

## User Type Definitions

### Platform Admin
- **category**: `admin`
- **is_admin**: `true`
- **belongs to**: platform company (ReadyMedGo)
- **can see**: all companies, all users, all sites
- **can create users for**: any company

### Provider Admin
- **category**: `admin`
- **is_admin**: `true`
- **belongs to**: provider company (Resile)
- **can see**: their own provider company + all client companies
- **can create users for**: their own provider company + client companies

### Provider
- **category**: `provider`
- **is_admin**: `false`
- **belongs to**: provider company (Resile)
- **can see**: their own provider company + all client companies
- **can create users for**: their own provider company + client companies

### Referrer
- **category**: `referrer`
- **is_admin**: `false`
- **belongs to**: client company (Thiess)
- **can see**: only their own company
- **can create users for**: only their own company

## Access Hierarchy

1. **Platform Admin** (ReadyMedGo) → Sees everything
2. **Provider Admin** (Resile) → Sees provider + client companies
3. **Provider** (Resile) → Sees provider + client companies
4. **Referrer** (Thiess) → Sees only their own company

## Key Points

- **Platform Admin** and **Provider Admin** both have `category: admin` and `is_admin: true`
- The difference is which company they belong to (platform vs provider)
- **Provider Admin** and **Provider** both belong to provider companies but have different admin privileges
- **Referrer** belongs to client companies and has the most restricted access
