-- Add invoice_type column to invoice_generation_history table
-- This migration adds support for bulk vs itemised invoicing

-- Add the invoice_type column with a default value of 'bulk'
ALTER TABLE invoice_generation_history 
ADD COLUMN invoice_type VARCHAR(20) DEFAULT 'bulk' NOT NULL;

-- Add a check constraint to ensure only valid invoice types are allowed
ALTER TABLE invoice_generation_history 
ADD CONSTRAINT check_invoice_type 
CHECK (invoice_type IN ('bulk', 'itemised'));

-- Update existing records to have 'bulk' as the default invoice type
UPDATE invoice_generation_history 
SET invoice_type = 'bulk' 
WHERE invoice_type IS NULL;

-- Add an index on invoice_type for better query performance
CREATE INDEX idx_invoice_generation_history_type 
ON invoice_generation_history(invoice_type);

-- Verify the changes
SELECT column_name, data_type, is_nullable, column_default 
FROM information_schema.columns 
WHERE table_name = 'invoice_generation_history' 
AND column_name = 'invoice_type';
