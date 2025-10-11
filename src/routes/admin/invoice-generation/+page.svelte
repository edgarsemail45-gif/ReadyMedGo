<script lang="ts">
  import { onMount } from 'svelte';
  import { fade, fly } from 'svelte/transition';
  import ProfileDropdown from '$lib/components/ProfileDropdown.svelte';

  const BASE_URL = import.meta.env.VITE_API_URL ?? '';

  export let data;
  let user = data.user;

  let companies: any[] = [];
  let contactMappings: any[] = [];
  let invoiceHistory: any[] = [];
  let loading = true;
  let generating = false;

  // Form data
  let selectedCompany = '';
  let startDate = '';
  let endDate = '';
  let selectedClients: string[] = [];
  let invoiceType = 'bulk'; // 'bulk' or 'itemised'
  let invoicePreview: any = null;
  let showPreview = false;

  // Modal states
  let showAlertModal = false;
  let showConfirmModal = false;
  let alertMessage = '';
  let confirmMessage = '';
  let confirmCallback: (() => void) | null = null;

  // Modal helper functions
  function showAlert(message: string) {
    alertMessage = message;
    showAlertModal = true;
  }

  function showConfirm(message: string, callback: () => void) {
    confirmMessage = message;
    confirmCallback = callback;
    showConfirmModal = true;
  }

  // Set default dates (last 30 days)
  const today = new Date();
  const thirtyDaysAgo = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000);
  endDate = today.toISOString().split('T')[0];
  startDate = thirtyDaysAgo.toISOString().split('T')[0];

  onMount(async () => {
    await loadData();
    loading = false;
  });

  async function loadData() {
    try {
      const [companiesRes, mappingsRes, historyRes] = await Promise.all([
        fetch(`${BASE_URL}/api/xero/companies`, { credentials: 'include' }),
        fetch(`${BASE_URL}/api/xero/contact-mappings`, { credentials: 'include' }),
        fetch(`${BASE_URL}/api/xero/invoice-history-detailed`, { credentials: 'include' })
      ]);

      if (companiesRes.ok) companies = await companiesRes.json();
      if (mappingsRes.ok) contactMappings = await mappingsRes.json();
      if (historyRes.ok) invoiceHistory = await historyRes.json();
    } catch (err) {
      console.error('Error loading data:', err);
    }
  }

  async function checkAlreadyInvoiced() {
    if (!selectedCompany || !startDate || !endDate) {
      return;
    }

    try {
      const response = await fetch(`${BASE_URL}/api/xero/check-invoiced`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          company: selectedCompany,
          startDate,
          endDate
        })
      });

      if (response.ok) {
        const result = await response.json();
        if (result.alreadyInvoiced) {
          showAlert(`Warning: ${result.invoicedCount} out of ${result.totalAssessments} assessments in this date range have already been invoiced. Proceeding will create a duplicate invoice.`);
        }
      }
    } catch (err) {
      console.error('Error checking invoiced status:', err);
    }
  }

  async function previewInvoice() {
    if (!selectedCompany || !startDate || !endDate) {
      showAlert('Please select a company and date range');
      return;
    }

    // Check for already invoiced assessments first
    await checkAlreadyInvoiced();

    try {
      const response = await fetch(`${BASE_URL}/api/xero/preview-invoice`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          company: selectedCompany,
          startDate,
          endDate,
          clients: selectedClients,
          invoiceType: invoiceType
        })
      });

      if (response.ok) {
        invoicePreview = await response.json();
        showPreview = true;
      } else {
        throw new Error('Failed to generate preview');
      }
    } catch (err) {
      console.error('Error generating preview:', err);
      showAlert('Failed to generate invoice preview');
    }
  }

  async function generateXeroInvoice() {
    if (!selectedCompany || !startDate || !endDate) {
      showAlert('Please select a company and date range');
      return;
    }

    showConfirm('Are you sure you want to create this invoice in Xero?', async () => {
      generating = true;
      try {
        const response = await fetch(`${BASE_URL}/api/xero/generate-invoice`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            company: selectedCompany,
            startDate,
            endDate,
            clients: selectedClients,
            invoiceType: invoiceType
          })
        });

        if (response.ok) {
          const result = await response.json();
          showAlert(`Invoice created successfully in Xero!\nInvoice ID: ${result.xeroInvoiceId}\nTotal Amount: $${result.totalAmount}`);
          
          // Reset form
          selectedCompany = '';
          selectedClients = [];
          showPreview = false;
          invoicePreview = null;
          
          // Reload history
          await loadData();
        } else {
          const errorText = await response.text();
          let errorMessage = 'Failed to generate invoice';
          
          try {
            const error = JSON.parse(errorText);
            errorMessage = error.error || errorMessage;
          } catch {
            // If response is not JSON, use the text directly
            errorMessage = errorText || errorMessage;
          }
          
          throw new Error(errorMessage);
        }
      } catch (err: any) {
        console.error('Error generating invoice:', err);
        showAlert(`Failed to generate invoice: ${err.message}`);
      } finally {
        generating = false;
      }
    });
  }

  async function exportToExcel() {
    if (!selectedCompany || !startDate || !endDate) {
      showAlert('Please select a company and date range');
      return;
    }

    try {
      const response = await fetch(`${BASE_URL}/api/xero/export-excel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          company: selectedCompany,
          startDate,
          endDate,
          clients: selectedClients,
          invoiceType: invoiceType
        })
      });

      if (response.ok) {
        // Get the filename from the response headers
        const contentDisposition = response.headers.get('Content-Disposition');
        const filename = contentDisposition 
          ? contentDisposition.split('filename=')[1]?.replace(/"/g, '')
          : `Invoice_${selectedCompany}_${startDate}_to_${endDate}_${invoiceType}.xlsx`;

        // Create blob and download
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);

        showAlert('Excel file downloaded successfully!');
      } else {
        const error = await response.json();
        throw new Error(error.error || 'Failed to export to Excel');
      }
    } catch (err: any) {
      console.error('Error exporting to Excel:', err);
      showAlert(`Failed to export to Excel: ${err.message}`);
    }
  }

  function getClientOptions() {
    if (!selectedCompany) return [];
    return contactMappings.filter((m: any) => m.client_company === selectedCompany);
  }

  function getClientCompanies() {
    // Only show companies with category 'client' for invoice generation
    return companies.filter((company: any) => company.category === 'client');
  }

  function formatDate(dateString: string) {
    return new Date(dateString).toLocaleDateString();
  }

  function formatCurrency(amount: number) {
    if (isNaN(amount) || amount === null || amount === undefined) {
      return '$0.00';
    }
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD'
    }).format(amount);
  }

</script>

<svelte:head>
  <title>Invoice Generation - Admin</title>
</svelte:head>

<!-- TOP BAR -->
<div class="top-bar">
  <div class="top-bar-left">
    <button class="button" on:click={() => (window.location.href = '/admin')}>
      ← Admin
    </button>
  </div>
  <div class="logo"><img src="/logo.svg" alt="ReadyMedGo" class="logo-image" /></div>
  <div class="top-bar-right">
    <ProfileDropdown />
  </div>
</div>

<!-- CONTENT -->
<div class="content-container">
  <div class="employer-panel">
    <h2 class="typo-subtitle pb-5">Generate Xero Invoice</h2>

    {#if loading}
      <div class="loading">
        <p>Loading invoice generation data...</p>
      </div>
    {:else}
    <!-- Invoice Generation Form -->
    <div class="card">
      <h2 class="typo-subtitle pb-5">Invoice Settings</h2>
      
      <div class="form-grid">
        <div class="form-group full-width">
          <label>Client</label>
          <select bind:value={selectedCompany} class="input-base">
            <option value="">Select a client</option>
            {#each getClientCompanies() as company}
              <option value={company.company}>{company.company}</option>
            {/each}
          </select>
        </div>

        <div class="form-group">
          <label>Start Date</label>
          <input type="date" bind:value={startDate} class="input-base" />
        </div>

        <div class="form-group">
          <label>End Date</label>
          <input type="date" bind:value={endDate} class="input-base" />
        </div>

        <div class="form-group full-width">
          <label>Specific Clients (Optional)</label>
          <select multiple bind:value={selectedClients} class="input-base">
            {#each getClientOptions() as client}
              <option value={client.xero_contact_name}>{client.xero_contact_name}</option>
            {/each}
          </select>
          <small>Leave empty to include all clients for this company</small>
        </div>

        <div class="form-group full-width">
          <label>Invoice Type</label>
          <div class="radio-group">
            <label class="radio-option">
              <input type="radio" bind:group={invoiceType} value="bulk" />
              <span class="radio-label">Bulk Invoice</span>
              <small>Single line item with total assessments and amount</small>
            </label>
            <label class="radio-option">
              <input type="radio" bind:group={invoiceType} value="itemised" />
              <span class="radio-label">Itemised Invoice</span>
              <small>Separate line items for each client with individual assessment counts</small>
            </label>
          </div>
        </div>
      </div>

      <div class="form-actions">
        <button class="button" on:click={previewInvoice} disabled={!selectedCompany}>
          Preview Invoice
        </button>
        <button 
          class="button secondary" 
          on:click={exportToExcel} 
          disabled={!selectedCompany}
        >
          Export to Excel
        </button>
        <button 
          class="button primary" 
          on:click={generateXeroInvoice} 
          disabled={!selectedCompany || generating}
        >
          {generating ? 'Generating...' : 'Generate in Xero'}
        </button>
      </div>
    </div>

    <!-- Invoice Preview -->
    {#if showPreview && invoicePreview}
      <div class="card preview-card" in:fly={{ y: -20, duration: 300 }} out:fly={{ y: -20, duration: 300 }}>
        <h2 class="typo-subtitle pb-5">Invoice Preview</h2>
        
        <div class="preview-summary">
          <div class="summary-item">
            <strong>Company:</strong> {invoicePreview.company}
          </div>
          <div class="summary-item">
            <strong>Period:</strong> {formatDate(invoicePreview.startDate)} - {formatDate(invoicePreview.endDate)}
          </div>
          <div class="summary-item">
            <strong>Invoice Type:</strong> {invoicePreview.invoiceType === 'bulk' ? 'Bulk' : 'Itemised'}
          </div>
          <div class="summary-item">
            <strong>Total Assessments:</strong> {invoicePreview.totalAssessments}
          </div>
          <div class="summary-item">
            <strong>Total Amount:</strong> {formatCurrency(invoicePreview.totalAmount)}
          </div>
        </div>

        {#if invoicePreview.invoiceType === 'itemised' && invoicePreview.clients && invoicePreview.clients.length > 0}
          <h3>Client Breakdown (Itemised Invoice)</h3>
          <table class="preview-table">
            <thead>
              <tr>
                <th>Client</th>
                <th>Assessments</th>
                <th>Rate</th>
                <th>Amount</th>
              </tr>
            </thead>
            <tbody>
              {#each invoicePreview.clients as client}
                <tr>
                  <td>{client.name}</td>
                  <td>{client.assessments}</td>
                  <td>{formatCurrency(client.rate)}</td>
                  <td>{formatCurrency(client.amount)}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        {:else if invoicePreview.invoiceType === 'bulk' && invoicePreview.clients && invoicePreview.clients.length > 0}
          <h3>Client Summary (Bulk Invoice)</h3>
          <p class="bulk-summary">
            This invoice will be created as a single line item with the total amount of <strong>{formatCurrency(invoicePreview.totalAmount)}</strong> 
            for <strong>{invoicePreview.totalAssessments}</strong> assessments across all clients.
          </p>
        {/if}

        <div class="preview-actions">
          <button class="button" on:click={() => showPreview = false}>
            Close Preview
          </button>
        </div>
      </div>
    {/if}

    <!-- Invoice History -->
    <div class="card">
      <h2 class="typo-subtitle pb-5">Recent Invoice History</h2>
      
      {#if invoiceHistory.length > 0}
        <table class="history-table">
          <thead>
            <tr>
              <th>Company</th>
              <th>Period</th>
              <th>Type</th>
              <th>Amount</th>
              <th>Assessments</th>
              <th>Status</th>
              <th>Xero Invoice ID</th>
              <th>Created</th>
            </tr>
          </thead>
          <tbody>
            {#each invoiceHistory as invoice}
              <tr>
                <td>{invoice.client_company}</td>
                <td>{formatDate(invoice.start_date)} - {formatDate(invoice.end_date)}</td>
                <td>
                  <span class="invoice-type-badge {invoice.invoice_type}">
                    {invoice.invoice_type === 'bulk' ? 'Bulk' : 'Itemised'}
                  </span>
                </td>
                <td>{formatCurrency(invoice.total_amount)}</td>
                <td>{invoice.assessments_included || 'N/A'}</td>
                <td>
                  <span class="status-badge {invoice.status}">
                    {invoice.status}
                  </span>
                </td>
                <td>{invoice.xero_invoice_id || '-'}</td>
                <td>{formatDate(invoice.created_at)}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      {:else}
        <p class="no-history">No invoice history found.</p>
      {/if}
    </div>
  {/if}
  </div>
</div>

<!-- Alert Modal -->
{#if showAlertModal}
  <div class="modal-backdrop" in:fade out:fade>
    <div class="card modal-window typo-body" in:fly={{ x: 100, duration: 300 }} out:fly={{ x: 100, duration: 300 }}>
      <h3>Alert</h3>
      <p>{alertMessage}</p>
      <div class="modal-buttons">
        <button class="button small" on:click={() => showAlertModal = false}>OK</button>
      </div>
    </div>
  </div>
{/if}

<!-- Confirm Modal -->
{#if showConfirmModal}
  <div class="modal-backdrop" in:fade out:fade>
    <div class="card modal-window typo-body" in:fly={{ x: 100, duration: 300 }} out:fly={{ x: 100, duration: 300 }}>
      <h3>Confirm Action</h3>
      <p>{confirmMessage}</p>
      <div class="modal-buttons">
        <button class="button small danger" on:click={() => { confirmCallback?.(); showConfirmModal = false; }}>Yes</button>
        <button class="button small" on:click={() => showConfirmModal = false}>Cancel</button>
      </div>
    </div>
  </div>
{/if}

<style>
  .card {
    background: white;
    border-radius: 8px;
    padding: 1.5rem;
    margin-bottom: 1.5rem;
    box-shadow: 0 2px 4px rgba(0,0,0,0.1);
  }

  .form-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 1rem;
    margin-bottom: 1.5rem;
  }

  .form-group {
    margin-bottom: 1rem;
  }

  .form-group.full-width {
    grid-column: 1 / -1;
  }

  .form-group label {
    display: block;
    margin-bottom: 0.5rem;
    font-weight: bold;
  }

  .form-group small {
    color: #666;
    font-size: 0.8rem;
  }

  .form-actions {
    display: flex;
    gap: 1rem;
    margin-top: 1rem;
  }

  .preview-card {
    background: #f8f9fa;
    border: 2px solid #007bff;
  }

  .preview-summary {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    gap: 1rem;
    margin-bottom: 1.5rem;
    padding: 1rem;
    background: white;
    border-radius: 4px;
  }

  .summary-item {
    padding: 0.5rem;
  }

  .preview-table {
    width: 100%;
    border-collapse: collapse;
    margin-bottom: 1rem;
  }

  .preview-table th,
  .preview-table td {
    padding: 0.75rem;
    text-align: left;
    border-bottom: 1px solid #ddd;
  }

  .preview-table th {
    background-color: #f8f9fa;
    font-weight: bold;
  }

  .preview-actions {
    display: flex;
    justify-content: flex-end;
  }

  .history-table {
    width: 100%;
    border-collapse: collapse;
  }

  .history-table th,
  .history-table td {
    padding: 0.75rem;
    text-align: left;
    border-bottom: 1px solid #ddd;
  }

  .history-table th {
    background-color: #f8f9fa;
    font-weight: bold;
  }

  .status-badge {
    padding: 0.25rem 0.5rem;
    border-radius: 4px;
    font-size: 0.8rem;
    font-weight: bold;
    text-transform: uppercase;
  }

  .status-badge.pending {
    background-color: #fff3cd;
    color: #856404;
  }

  .status-badge.sent {
    background-color: #d1ecf1;
    color: #0c5460;
  }

  .status-badge.paid {
    background-color: #d4edda;
    color: #155724;
  }

  .status-badge.failed {
    background-color: #f8d7da;
    color: #721c24;
  }

  .no-history {
    text-align: center;
    color: #666;
    font-style: italic;
    padding: 2rem;
  }

  .loading {
    text-align: center;
    padding: 2rem;
    color: #666;
  }

  .primary {
    background-color: #007bff;
    color: white;
  }

  .primary:hover {
    background-color: #0056b3;
  }

  .primary:disabled {
    background-color: #6c757d;
    cursor: not-allowed;
  }

  .secondary {
    background-color: #28a745;
    color: white;
  }

  .secondary:hover {
    background-color: #218838;
  }

  .secondary:disabled {
    background-color: #6c757d;
    cursor: not-allowed;
  }

  .modal-backdrop {
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: rgba(0, 0, 0, 0.5);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 1000;
  }

  .modal-window {
    max-width: 500px;
    width: 90%;
    max-height: 80vh;
    overflow-y: auto;
  }

  .modal-buttons {
    display: flex;
    gap: 0.5rem;
    margin-top: 1rem;
    justify-content: flex-end;
  }

  .danger {
    background-color: #dc3545;
    color: white;
  }

  .danger:hover {
    background-color: #c82333;
  }

  .bulk-summary {
    font-size: 0.9rem;
    color: #555;
    margin-top: 0.5rem;
    padding: 0.5rem;
    background-color: #e9ecef;
    border-radius: 4px;
  }

  .radio-group {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .radio-option {
    display: flex;
    align-items: flex-start;
    gap: 0.75rem;
    cursor: pointer;
    padding: 0.75rem;
    border: 1px solid #ddd;
    border-radius: 6px;
    transition: all 0.2s ease;
  }

  .radio-option:hover {
    border-color: #007bff;
    background-color: #f8f9fa;
  }

  .radio-option input[type="radio"] {
    margin-top: 0.25rem;
    cursor: pointer;
  }

  .radio-label {
    font-weight: 500;
    color: #333;
    cursor: pointer;
  }

  .radio-option small {
    display: block;
    margin-top: 0.25rem;
    color: #666;
    font-size: 0.85rem;
  }

  .invoice-type-badge {
    padding: 0.25rem 0.5rem;
    border-radius: 4px;
    font-size: 0.8rem;
    font-weight: bold;
    text-transform: uppercase;
  }

  .invoice-type-badge.bulk {
    background-color: #d1ecf1;
    color: #0c5460;
  }

  .invoice-type-badge.itemised {
    background-color: #fff3cd;
    color: #856404;
  }

  /* Mobile Responsiveness */
  @media (max-width: 768px) {
    .form-grid {
      grid-template-columns: 1fr;
      gap: 0.75rem;
    }

    .form-group.full-width {
      grid-column: 1;
    }

    .form-actions {
      flex-direction: column;
    }

    .form-actions .button {
      width: 100%;
    }

    .preview-summary {
      grid-template-columns: 1fr;
    }

    .history-table {
      font-size: 0.85rem;
    }

    .history-table th,
    .history-table td {
      padding: 0.5rem;
    }
  }

  @media (max-width: 480px) {
    .card {
      padding: 1rem;
    }

    .form-grid {
      gap: 0.5rem;
    }

    .form-group label {
      font-size: 0.9rem;
    }

    .history-table {
      font-size: 0.75rem;
    }

    .history-table th,
    .history-table td {
      padding: 0.375rem;
    }
  }
</style> 