-- Phase 1: Database Migration for Parent Company and Sites Structure
-- This script adds support for hierarchical company structure and proper site management

-- Step 1: Create sites table
CREATE TABLE IF NOT EXISTS sites (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    address TEXT,
    city TEXT,
    state TEXT,
    postal_code TEXT,
    country TEXT DEFAULT 'Australia',
    client_id INTEGER REFERENCES clients(id) ON DELETE CASCADE,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT NOW(),
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL
);

-- Step 2: Add parent company support to clients table
ALTER TABLE clients ADD COLUMN IF NOT EXISTS parent_company_id INTEGER REFERENCES clients(id);
ALTER TABLE clients ADD COLUMN IF NOT EXISTS company_type TEXT DEFAULT 'client' CHECK (company_type IN ('parent', 'client', 'provider'));

-- Step 3: Create company hierarchy table for complex relationships
CREATE TABLE IF NOT EXISTS company_hierarchy (
    id SERIAL PRIMARY KEY,
    parent_company_id INTEGER REFERENCES clients(id) ON DELETE CASCADE,
    child_company_id INTEGER REFERENCES clients(id) ON DELETE CASCADE,
    relationship_type TEXT DEFAULT 'subsidiary' CHECK (relationship_type IN ('subsidiary', 'division', 'branch')),
    created_at TIMESTAMP DEFAULT NOW(),
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    UNIQUE(parent_company_id, child_company_id)
);

-- Step 4: Replace old site columns with proper site references
-- First add the new site_id columns
ALTER TABLE users ADD COLUMN IF NOT EXISTS site_id INTEGER REFERENCES sites(id);
ALTER TABLE referrals ADD COLUMN IF NOT EXISTS site_id INTEGER REFERENCES sites(id);

-- Step 5: Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_sites_client_id ON sites(client_id);
CREATE INDEX IF NOT EXISTS idx_sites_active ON sites(is_active);
CREATE INDEX IF NOT EXISTS idx_clients_parent_company_id ON clients(parent_company_id);
CREATE INDEX IF NOT EXISTS idx_clients_company_type ON clients(company_type);
CREATE INDEX IF NOT EXISTS idx_company_hierarchy_parent ON company_hierarchy(parent_company_id);
CREATE INDEX IF NOT EXISTS idx_company_hierarchy_child ON company_hierarchy(child_company_id);
CREATE INDEX IF NOT EXISTS idx_users_site_id ON users(site_id);
CREATE INDEX IF NOT EXISTS idx_referrals_site_id ON referrals(site_id);

-- Step 6: Add constraints to prevent circular references
ALTER TABLE company_hierarchy ADD CONSTRAINT check_no_self_reference 
    CHECK (parent_company_id != child_company_id);

-- Step 7: Create a view for easy company hierarchy queries
CREATE OR REPLACE VIEW company_hierarchy_view AS
WITH RECURSIVE company_tree AS (
    -- Base case: companies with no parent (root companies)
    SELECT 
        c.id,
        c.company_name,
        c.parent_company_id,
        c.company_type,
        0 as level,
        ARRAY[c.id] as path,
        c.company_name as full_path
    FROM clients c
    WHERE c.parent_company_id IS NULL AND c.is_archived = false
    
    UNION ALL
    
    -- Recursive case: child companies
    SELECT 
        c.id,
        c.company_name,
        c.parent_company_id,
        c.company_type,
        ct.level + 1,
        ct.path || c.id,
        ct.full_path || ' > ' || c.company_name
    FROM clients c
    JOIN company_tree ct ON c.parent_company_id = ct.id
    WHERE c.is_archived = false
)
SELECT * FROM company_tree
ORDER BY path;

-- Step 8: Create a function to get all subsidiaries of a company
CREATE OR REPLACE FUNCTION get_company_subsidiaries(parent_company_id INTEGER)
RETURNS TABLE(
    company_id INTEGER,
    company_name TEXT,
    company_type TEXT,
    level INTEGER,
    full_path TEXT
) AS $$
BEGIN
    RETURN QUERY
    SELECT 
        c.id,
        c.company_name,
        c.company_type,
        ch.level,
        ch.full_path
    FROM company_hierarchy_view ch
    JOIN clients c ON ch.id = c.id
    WHERE ch.path @> ARRAY[parent_company_id]
    AND c.id != parent_company_id
    ORDER BY ch.path;
END;
$$ LANGUAGE plpgsql;

-- Step 9: Create a function to get company hierarchy depth
CREATE OR REPLACE FUNCTION get_company_hierarchy_depth(company_id INTEGER)
RETURNS INTEGER AS $$
DECLARE
    max_depth INTEGER;
BEGIN
    SELECT MAX(level) INTO max_depth
    FROM company_hierarchy_view
    WHERE path @> ARRAY[company_id];
    
    RETURN COALESCE(max_depth, 0);
END;
$$ LANGUAGE plpgsql;

-- Step 10: Add comments for documentation
COMMENT ON TABLE sites IS 'Stores physical locations/sites for companies';
COMMENT ON TABLE company_hierarchy IS 'Defines parent-child relationships between companies';
COMMENT ON COLUMN clients.parent_company_id IS 'Reference to parent company for hierarchical structure';
COMMENT ON COLUMN clients.company_type IS 'Type of company: parent, client, or provider';
COMMENT ON COLUMN users.site_id IS 'Reference to specific site where user works';
COMMENT ON COLUMN referrals.site_id IS 'Reference to specific site for referral';

-- Display the new structure
SELECT 'Phase 1 migration completed successfully!' as status;
