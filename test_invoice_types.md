# Testing Bulk vs Itemised Invoicing

## Test Steps

### 1. Frontend Form Testing
- [ ] Navigate to Admin → Invoice Generation
- [ ] Verify invoice type selection radio buttons are visible
- [ ] Test switching between "Bulk Invoice" and "Itemised Invoice"
- [ ] Verify form validation works with both types

### 2. Preview Functionality Testing
- [ ] Select a company and date range
- [ ] Choose "Bulk Invoice" and click "Preview Invoice"
- [ ] Verify preview shows "Invoice Type: Bulk"
- [ ] Verify preview shows client summary for bulk invoices
- [ ] Switch to "Itemised Invoice" and preview again
- [ ] Verify preview shows "Invoice Type: Itemised"
- [ ] Verify preview shows detailed client breakdown table

### 3. Backend API Testing
- [ ] Test `/api/xero/preview-invoice` with `invoiceType: 'bulk'`
- [ ] Test `/api/xero/preview-invoice` with `invoiceType: 'itemised'`
- [ ] Verify response includes `invoiceType` field
- [ ] Test `/api/xero/generate-invoice` with both types

### 4. Xero Integration Testing
- [ ] Generate a bulk invoice and verify single line item in Xero
- [ ] Generate an itemised invoice and verify multiple line items in Xero
- [ ] Verify line item descriptions are appropriate for each type

### 5. History Display Testing
- [ ] Verify invoice history table shows "Type" column
- [ ] Verify bulk invoices show "Bulk" badge
- [ ] Verify itemised invoices show "Itemised" badge
- [ ] Verify proper styling for both badge types

## Expected Behavior

### Bulk Invoice
- Single line item in Xero
- Description: "Drug Interaction Assessments (startDate to endDate)"
- Quantity: Total assessments
- Unit Amount: Total amount / total assessments

### Itemised Invoice
- Multiple line items in Xero (one per client)
- Description: "Drug Interaction Assessments - ClientName (startDate to endDate)"
- Quantity: Assessments per client
- Unit Amount: Billing rate per client

## Database Verification
- [ ] `invoice_generation_history` table has `invoice_type` column
- [ ] Column accepts 'bulk' and 'itemised' values only
- [ ] Default value is 'bulk'
- [ ] Index exists on `invoice_type` column
