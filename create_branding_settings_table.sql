-- Create branding_settings table for Azure database
CREATE TABLE IF NOT EXISTS branding_settings (
    id SERIAL PRIMARY KEY,
    client_id INTEGER REFERENCES clients(id),
    company_name VARCHAR(255),
    logo_url TEXT,
    primary_color VARCHAR(7),
    secondary_color VARCHAR(7),
    accent_color VARCHAR(7),
    font_family VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Insert default branding for existing clients
INSERT INTO branding_settings (client_id, company_name, primary_color, secondary_color, accent_color, font_family)
SELECT 
    id,
    company_name,
    '#007bff',
    '#6c757d',
    '#28a745',
    'Arial, sans-serif'
FROM clients
WHERE id NOT IN (SELECT client_id FROM branding_settings WHERE client_id IS NOT NULL);

-- Insert default branding for system-wide use
INSERT INTO branding_settings (client_id, company_name, primary_color, secondary_color, accent_color, font_family)
VALUES (NULL, 'ReadyMedGo', '#007bff', '#6c757d', '#28a745', 'Arial, sans-serif')
ON CONFLICT DO NOTHING;
