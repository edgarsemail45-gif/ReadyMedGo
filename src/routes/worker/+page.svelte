<script lang="ts">
  import { onMount } from 'svelte';
  import { fade, fly } from 'svelte/transition';
  import ProfileDropdown from '$lib/components/ProfileDropdown.svelte';
  import { workerBrandingStore } from '$lib/stores/brandingStore';

  export let data;
  let user = data.user;
  let workerId = data.workerId;
  let branding = data.branding;

  const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

  // State
  let loading = true;
  let worker: any = null;
  let assessments: any[] = [];
  let generatedReports: any[] = [];
  let error = '';

  // Modal states
  let showAlertModal = false;
  let alertMessage = '';

  // Initialize branding store
  $: if (branding) {
    workerBrandingStore.setBranding(branding.branding, branding.css);
  }

  onMount(async () => {
    await loadWorkerData();
  });

  async function loadWorkerData() {
    try {
      loading = true;
      
      // Load worker information
      const workerRes = await fetch(`${BASE_URL}/api/worker/${workerId}`, {
        credentials: 'include'
      });
      
      if (!workerRes.ok) {
        throw new Error('Failed to load worker information');
      }
      
      worker = await workerRes.json();

      // Load all assessments and filter for this worker
      const assessmentsRes = await fetch(`${BASE_URL}/api/assessments`, {
        credentials: 'include'
      });
      
      if (!assessmentsRes.ok) {
        throw new Error('Failed to load assessments');
      }
      
      const allAssessments = await assessmentsRes.json();
      // Filter assessments for this specific worker
      assessments = allAssessments.filter(assessment => assessment.referral_id === parseInt(workerId));
      
      // Load generated reports
      const reportsRes = await fetch(`${BASE_URL}/api/workerReports?workerId=${workerId}`, {
        credentials: 'include'
      });
      
      if (reportsRes.ok) {
        generatedReports = await reportsRes.json();
      }
      
    } catch (err) {
      console.error('Error loading worker data:', err);
      error = err instanceof Error ? err.message : 'Failed to load worker data';
      showAlert(error);
    } finally {
      loading = false;
    }
  }

  function showAlert(message: string) {
    alertMessage = message;
    showAlertModal = true;
  }

  function formatDate(isoString: string) {
    if (!isoString) return '-';
    return new Date(isoString).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function formatDateOnly(isoString: string) {
    if (!isoString) return '-';
    return new Date(isoString).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  }

  function getStatusClass(status: string) {
    switch (status) {
      case 'Fit for Duty':
        return 'fit-for-duty';
      case 'Fit with Precautions':
        return 'fit-with-precautions';
      case 'Unfit for Duty':
        return 'unfit-for-duty';
      default:
        return 'unknown';
    }
  }

  function getStatusIcon(status: string) {
    switch (status) {
      case 'Fit for Duty':
        return '✓';
      case 'Fit with Precautions':
        return '—';
      case 'Unfit for Duty':
        return '✕';
      default:
        return '?';
    }
  }

  /**
   * CRITICAL: Status is determined by REPORT TYPE, not severity level
   * Reports 1, 4, 7, 10, 13 → "Unfit for Duty" (✕)
   * Reports 3, 6, 9, 11, 12 → "Fit with Precautions" (—)  
   * Reports 0, 2, 5, 8 → "Fit for Duty" (✓)
   */
  function getFFDStatus(assessment: any): string {
    // First try to use the status field directly
    if (assessment.status) {
      switch (assessment.status) {
        case 'Unfit for Duty': return '✕';
        case 'Fit with Precautions': return '—';
        case 'Fit for Duty': return '✓';
        default: return '✓';
      }
    }
    
    // Fallback to report type calculation for backward compatibility
    const reportType = assessment.extra_json?.reportType;
    if (reportType !== undefined && reportType !== null) {
      // Use report type to determine status
      if ([1, 4, 7, 10, 13].includes(reportType)) {
        return '✕'; // Unfit for Duty
      } else if ([3, 6, 9, 11, 12].includes(reportType)) {
        return '—'; // Fit with Precautions
      } else if ([0, 2, 5, 8].includes(reportType)) {
        return '✓'; // Fit for Duty
      }
    }
    
    // Final fallback to severity-based logic
    if (!assessment.severity) return '—';
    switch (assessment.severity.toLowerCase()) {
      case 'minor': return '✓';
      case 'moderate': return '—';
      case 'major': return '✕';
      default: return '—';
    }
  }

  function getFFDStatusClass(assessment: any): string {
    // First try to use the status field directly
    if (assessment.status) {
      switch (assessment.status) {
        case 'Unfit for Duty': return 'unfit-for-duty';
        case 'Fit with Precautions': return 'fit-with-precautions';
        case 'Fit for Duty': return 'fit-for-duty';
        default: return 'fit-for-duty';
      }
    }
    
    // Fallback to report type calculation for backward compatibility
    const reportType = assessment.extra_json?.reportType;
    if (reportType !== undefined && reportType !== null) {
      // Use report type to determine status
      if ([1, 4, 7, 10, 13].includes(reportType)) {
        return 'unfit-for-duty'; // Unfit for Duty
      } else if ([3, 6, 9, 11, 12].includes(reportType)) {
        return 'fit-with-precautions'; // Fit with Precautions
      } else if ([0, 2, 5, 8].includes(reportType)) {
        return 'fit-for-duty'; // Fit for Duty
      }
    }
    
    // Final fallback to severity-based logic
    if (!assessment.severity) return 'fit-for-duty';
    switch (assessment.severity.toLowerCase()) {
      case 'minor': return 'fit-for-duty';
      case 'moderate': return 'fit-with-precautions';
      case 'major': return 'unfit-for-duty';
      default: return 'fit-for-duty';
    }
  }

  function getFFDStatusText(assessment: any): string {
    // First try to use the status field directly
    if (assessment.status) {
      return assessment.status;
    }
    
    // Fallback to report type calculation for backward compatibility
    const reportType = assessment.extra_json?.reportType;
    if (reportType !== undefined && reportType !== null) {
      // Use report type to determine status
      if ([1, 4, 7, 10, 13].includes(reportType)) {
        return 'Unfit for Duty';
      } else if ([3, 6, 9, 11, 12].includes(reportType)) {
        return 'Fit with Precautions';
      } else if ([0, 2, 5, 8].includes(reportType)) {
        return 'Fit for Duty';
      }
    }
    
    // Final fallback to severity-based logic
    if (!assessment.severity) return 'Fit for Duty';
    switch (assessment.severity.toLowerCase()) {
      case 'minor': return 'Fit for Duty';
      case 'moderate': return 'Fit with Precautions';
      case 'major': return 'Unfit for Duty';
      default: return 'Fit for Duty';
    }
  }
</script>

<svelte:head>
  <title>{worker ? `${worker.first_name} ${worker.last_name} - Worker Profile` : 'Worker Profile'}</title>
</svelte:head>

<!-- TOP BAR -->
<div class="top-bar">
  <div class="top-bar-left">
    <button class="button" on:click={() => window.history.back()}>
      <strong>← Back</strong>
    </button>
  </div>
  <div class="logo"><img src="/logo.svg" alt="ReadyMedGo" class="logo-image" /></div>
  <div class="top-bar-right">
    <ProfileDropdown />
  </div>
</div>

<!-- CONTENT -->
<div class="content-container">
  <div class="worker-panel">
    {#if loading}
      <div class="loading">
        <p>Loading worker information...</p>
      </div>
    {:else if error}
      <div class="error">
        <p>Error: {error}</p>
        <button class="button" on:click={loadWorkerData}>Retry</button>
      </div>
    {:else if worker}
      <!-- Worker Information Section -->
      <div class="worker-info-section">
        <h1 class="worker-name">{worker.first_name} {worker.last_name}</h1>
        
        <div class="worker-details-grid">
          <div class="detail-group">
            <label class="detail-label">Company</label>
            <span class="detail-value">{worker.company || '-'}</span>
          </div>
          
          <div class="detail-group">
            <label class="detail-label">Role</label>
            <span class="detail-value">{worker.role || '-'}</span>
          </div>
          
          <div class="detail-group">
            <label class="detail-label">Site</label>
            <span class="detail-value">{worker.site || '-'}</span>
          </div>
          
          <div class="detail-group">
            <label class="detail-label">Date of Birth</label>
            <span class="detail-value">{formatDateOnly(worker.date_of_birth)}</span>
          </div>
          
          <div class="detail-group">
            <label class="detail-label">Email</label>
            <span class="detail-value">{worker.email || '-'}</span>
          </div>
          
          <div class="detail-group">
            <label class="detail-label">Referrer</label>
            <span class="detail-value">{worker.referrer || '-'}</span>
          </div>
          
          <div class="detail-group">
            <label class="detail-label">Access Code</label>
            <span class="detail-value">{worker.access_code || '-'}</span>
          </div>
          
          <div class="detail-group">
            <label class="detail-label">Status</label>
            <span class="detail-value">
              <span class="status-badge {getStatusClass(worker.fitness_status)}">
                <span class="status-icon">{getStatusIcon(worker.fitness_status)}</span>
                {worker.fitness_status || 'Assessment Not Submitted'}
              </span>
            </span>
          </div>
        </div>
      </div>

      <!-- Generated Reports Section -->
      <div class="reports-section">
        <h2 class="section-title">Generated Reports</h2>
        
        {#if generatedReports.length > 0}
          <div class="reports-grid">
            {#each generatedReports as report}
              <div class="report-card">
                <div class="report-icon {report.severity.toLowerCase()}">
                  {#if report.severity === 'Minor'}
                    ✓
                  {:else if report.severity === 'Moderate'}
                    —
                  {:else if report.severity === 'Major'}
                    ✕
                  {:else}
                    ?
                  {/if}
                </div>
                <div class="report-details">
                  <div class="report-date">{formatDateOnly(report.created_at)}</div>
                  <div class="report-type-label">
                    {#if report.severity === 'Minor'}
                      Fit for Duty
                    {:else if report.severity === 'Moderate'}
                      Fit with Precautions
                    {:else if report.severity === 'Major'}
                      Unfit for Duty
                    {:else}
                      Unknown Status
                    {/if}
                  </div>
                </div>
                <a 
                  class="button small download-button" 
                  href={`${BASE_URL}${report.download_url}`} 
                  target="_blank" 
                  rel="noopener"
                >
                  Download
                </a>
              </div>
            {/each}
          </div>
        {:else}
          <div class="no-reports">
            <p>No reports generated yet.</p>
          </div>
        {/if}
      </div>

      <!-- Assessments Section -->
      <div class="assessments-section">
        <h2 class="section-title">Assessment History</h2>
        
        {#if assessments.length > 0}
          <div class="assessments-table-container">
            <table class="assessments-table">
              <thead>
                <tr>
                  <th class="sortable typo-body">Created Date</th>
                  <th class="sortable typo-body">Submitted Date</th>
                  <th class="sortable typo-body" title="✓ Fit for Duty | — Fit with Precautions | ✕ Unfit for Duty">Status</th>
                  <th class="sortable typo-body">Stage</th>
                  <th class="sortable typo-body type-column">Type</th>
                  <th class="sortable typo-body retest-date-column">Retest Date</th>
                  <th class="sortable typo-body active-column"></th>
                </tr>
              </thead>
              <tbody>
                {#each assessments as assessment}
                  <tr>
                    <td class="typo-body" title={formatDate(assessment.timestamp || assessment.created_date)}>
                      {formatDate(assessment.timestamp || assessment.created_date)}
                    </td>
                    <td class="typo-body" title={assessment.submitted_date ? formatDate(assessment.submitted_date) : '—'}>
                      {assessment.submitted_date ? formatDate(assessment.submitted_date) : '—'}
                    </td>
                    <td class="typo-body">
                      {#if assessment.status || assessment.extra_json?.reportType !== undefined}
                        <div class="status-icon-container" title={getFFDStatusText(assessment)}>
                          <div class="status-icon-pill {getFFDStatusClass(assessment)}"></div>
                          <div class="status-icon {getFFDStatusClass(assessment)}">
                            {getFFDStatus(assessment)}
                          </div>
                        </div>
                      {:else}
                        <div class="status-icon-container" title="Assessment Not Submitted">
                          <div class="status-icon-pill unsubmitted"></div>
                          <div class="status-icon unsubmitted">
                            ?
                          </div>
                        </div>
                      {/if}
                    </td>
                    <td class="typo-body" title={assessment.stage || '—'}>
                      {assessment.stage || '—'}
                    </td>
                    <td class="typo-body type-column" title={assessment.case_type || '—'}>
                      {assessment.case_type || '—'}
                    </td>
                    <td class="typo-body retest-date-column" title={assessment.retest_date || '—'}>
                      {assessment.retest_date ? formatDateOnly(assessment.retest_date) : '—'}
                    </td>
                    <td class="typo-body active-column">
                      <span class="active-status {assessment.is_active ? 'active' : 'inactive'}">
                        {assessment.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        {:else}
          <div class="no-assessments">
            <p>No assessments found for this worker.</p>
          </div>
        {/if}
      </div>
    {:else}
      <div class="error">
        <p>Worker not found.</p>
        <button class="button" on:click={() => (window.location.href = '/dashboard')}>
          Return to Dashboard
        </button>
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

<style>
  .content-container {
    padding: 10rem 20px 100px 20px !important;
    max-width: 1200px;
    margin: 0 auto;
  }

  .worker-panel {
    background: white;
    border-radius: 8px;
    box-shadow: 0 2px 10px rgba(0, 0, 0, 0.1);
    padding: 30px;
    min-height: 600px;
  }

  .loading, .error {
    text-align: center;
    padding: 40px;
    color: #6c757d;
  }

  .error {
    color: #dc3545;
  }

  .worker-info-section {
    margin-bottom: 40px;
    padding-bottom: 30px;
    border-bottom: 2px solid #e9ecef;
  }

  .worker-name {
    font-size: 2.5rem;
    font-weight: 600;
    color: #2c3e50;
    margin: 0 0 30px 0;
    text-align: center;
  }

  .worker-details-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
    gap: 20px;
  }

  .detail-group {
    display: flex;
    flex-direction: column;
  }

  .detail-label {
    font-weight: 600;
    color: #495057;
    margin-bottom: 5px;
    font-size: 0.9rem;
  }

  .detail-value {
    font-size: 1rem;
    color: #333;
    padding: 8px 0;
  }

  .reports-section {
    margin-top: 30px;
    margin-bottom: 40px;
    padding-bottom: 30px;
    border-bottom: 2px solid #e9ecef;
  }

  .assessments-section {
    margin-top: 30px;
  }

  .section-title {
    font-size: 1.8rem;
    font-weight: 600;
    color: #2c3e50;
    margin: 0 0 25px 0;
  }

  .reports-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
    gap: 20px;
  }

  .report-card {
    display: flex;
    align-items: center;
    gap: 15px;
    padding: 20px;
    background: #f8f9fa;
    border: 1px solid #e9ecef;
    border-radius: 8px;
    transition: all 0.2s;
  }

  .report-card:hover {
    background: #e9ecef;
    transform: translateY(-2px);
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
  }

  .report-icon {
    width: 40px;
    height: 40px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 1.2rem;
    font-weight: bold;
    flex-shrink: 0;
  }

  .report-icon.minor {
    background: #d4edda;
    color: #28a745;
  }

  .report-icon.moderate {
    background: #fff3cd;
    color: #ffc107;
  }

  .report-icon.major {
    background: #f8d7da;
    color: #dc3545;
  }

  .report-details {
    flex: 1;
  }

  .report-date {
    font-weight: 600;
    color: #2c3e50;
    font-size: 1rem;
    margin-bottom: 4px;
  }

  .report-type-label {
    font-size: 0.85rem;
    color: #6c757d;
  }

  .download-button {
    flex-shrink: 0;
    text-decoration: none;
  }

  .no-reports {
    text-align: center;
    padding: 40px;
    color: #6c757d;
    font-style: italic;
  }

  .assessments-table-container {
    border: 1px solid #ddd;
    border-radius: 8px;
    overflow: hidden;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
  }

  .assessments-table {
    width: 100%;
    border-collapse: collapse;
    background: white;
    font-size: 0.75rem !important;
    table-layout: fixed !important;
  }

  .assessments-table th,
  .assessments-table td {
    padding: 4px 6px;
    text-align: left;
    border-bottom: 1px solid #e9ecef;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .assessments-table th {
    background: #f8f9fa;
    font-weight: 600;
    color: #495057;
    font-size: 0.7rem !important;
    line-height: 1.1 !important;
    vertical-align: middle;
  }

  .assessments-table td {
    vertical-align: middle;
  }

  .assessments-table td.typo-body {
    font-size: 0.75rem !important;
    vertical-align: middle;
  }

  .assessments-table th.typo-body {
    font-size: 0.7rem !important;
    vertical-align: middle;
  }

  .assessments-table tr:hover {
    background: #f8f9fa;
  }

  .assessments-table tr:last-child td {
    border-bottom: none;
  }

  /* Column width styling - updated for 7 columns */
  .assessments-table th:nth-child(1),
  .assessments-table td:nth-child(1),
  .assessments-table th:nth-child(2),
  .assessments-table td:nth-child(2) {
    width: 120px;
    min-width: 120px;
    max-width: 120px;
  }

  /* Status column (3rd column) */
  .assessments-table th:nth-child(3),
  .assessments-table td:nth-child(3) {
    width: 80px;
    min-width: 80px;
    max-width: 80px;
  }

  /* Stage column (4th column) */
  .assessments-table th:nth-child(4),
  .assessments-table td:nth-child(4) {
    width: 130px;
    min-width: 130px;
    max-width: 130px;
  }

  .type-column {
    width: 80px;
    min-width: 80px;
    max-width: 80px;
  }

  .retest-date-column {
    width: 100px;
    min-width: 100px;
    max-width: 100px;
  }

  .active-column {
    width: 80px;
    min-width: 80px;
    max-width: 80px;
  }

  /* Row height */
  .assessments-table tbody tr {
    min-height: 36px;
    height: 36px;
  }

  /* Status icon styling */
  .status-icon-container {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 25px;
    height: 25px;
    margin: 0 auto;
    z-index: 10;
  }

  .status-icon-pill {
    position: absolute;
    width: 25px;
    height: 25px;
    border-radius: 50%;
    z-index: 10;
  }

  .status-icon {
    font-size: 0.75rem;
    font-weight: bold;
    z-index: 11;
    position: relative;
  }

  .status-icon-pill.fit-for-duty {
    background-color: #d4edda;
  }

  .status-icon-pill.fit-with-precautions {
    background-color: #fff3cd;
  }

  .status-icon-pill.unfit-for-duty {
    background-color: #f8d7da;
  }

  .status-icon-pill.unsubmitted {
    background-color: #e9ecef;
  }

  .status-icon.fit-for-duty {
    color: #28a745;
  }

  .status-icon.fit-with-precautions {
    color: #ffc107;
  }

  .status-icon.unfit-for-duty {
    color: #dc3545;
  }

  .status-icon.unsubmitted {
    color: #6c757d;
  }

  /* Active status styling */
  .active-status {
    font-size: 0.7rem;
    font-weight: 500;
    padding: 2px 6px;
    border-radius: 4px;
  }

  .active-status.active {
    background: #d4edda;
    color: #155724;
  }

  .active-status.inactive {
    background: #f8d7da;
    color: #721c24;
  }

  .drugs-list {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
  }

  .drug-tag {
    background: #e3f2fd;
    color: #1565c0;
    padding: 2px 8px;
    border-radius: 12px;
    font-size: 0.8rem;
    font-weight: 500;
  }

  .status-badge {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 4px 8px;
    border-radius: 12px;
    font-size: 0.8rem;
    font-weight: 500;
  }

  .status-badge.fit-for-duty {
    background: #d4edda;
    color: #155724;
  }

  .status-badge.fit-with-precautions {
    background: #fff3cd;
    color: #856404;
  }

  .status-badge.unfit-for-duty {
    background: #f8d7da;
    color: #721c24;
  }

  .status-badge.unknown {
    background: #e9ecef;
    color: #6c757d;
  }

  .status-icon {
    font-weight: bold;
  }

  .severity-pill {
    padding: 2px 8px;
    border-radius: 12px;
    font-size: 0.8rem;
    font-weight: 500;
    text-transform: capitalize;
  }

  .severity-pill.minor {
    background: #d4edda;
    color: #155724;
  }

  .severity-pill.moderate {
    background: #fff3cd;
    color: #856404;
  }

  .severity-pill.major {
    background: #f8d7da;
    color: #721c24;
  }

  .severity-pill.unknown {
    background: #e9ecef;
    color: #6c757d;
  }

  .report-type {
    font-weight: 500;
    color: #495057;
  }

  .no-report {
    color: #6c757d;
    font-style: italic;
    font-size: 0.9rem;
  }

  .no-assessments {
    text-align: center;
    padding: 40px;
    color: #6c757d;
    font-style: italic;
  }

  .button {
    padding: 8px 16px;
    border: none;
    border-radius: 6px;
    font-size: 0.9rem;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.2s;
    text-decoration: none;
    display: inline-block;
    text-align: center;
    background: var(--primary-color, #007bff);
    color: white;
  }

  .button:hover {
    background: var(--primary-hover-color, #0056b3);
    transform: translateY(-1px);
  }

  .button.small {
    padding: 6px 12px;
    font-size: 0.8rem;
  }

  /* Modal Styles */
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
    background: white;
    padding: 30px;
    border-radius: 8px;
    max-width: 500px;
    width: 90%;
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.3);
  }

  .modal-window h3 {
    margin: 0 0 20px 0;
    color: #2c3e50;
  }

  .modal-buttons {
    display: flex;
    gap: 15px;
    justify-content: flex-end;
    margin-top: 25px;
  }

  /* Responsive Design */
  @media (max-width: 768px) {
    .worker-panel {
      padding: 20px;
    }

    .worker-name {
      font-size: 2rem;
    }

    .worker-details-grid {
      grid-template-columns: 1fr;
      gap: 15px;
    }

    .assessments-table-container {
      overflow-x: auto;
    }

    .assessments-table {
      min-width: 600px;
    }
  }
</style>
