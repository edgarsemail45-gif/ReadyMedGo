<script lang="ts">
  import { onMount } from 'svelte';
  import { slide } from 'svelte/transition';
  import { fade, fly } from 'svelte/transition';
  import ProfileDropdown from '$lib/components/ProfileDropdown.svelte';

  export let data: { userCategory: string; isAdmin: boolean };

  const userCategory = data.userCategory;
  const isAdmin = data.isAdmin;

  const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

  // Approval data
  interface Approval {
    id: number;
    referral_id: number;
    referral_name: string;
    approval_type: string;
    created_date: string;
    approved?: boolean;
    approval_date?: string;
    approver_name?: string;
    status: string;
    company: string;
  }

  let openApprovals: Approval[] = [];
  let pastApprovals: Approval[] = [];
  let isLoading = false;
  
  // Modal state
  let showAlertModal = false;
  let alertMessage = '';
  let showConfirmModal = false;
  let confirmMessage = '';
  let confirmCallback: (() => void) | null = null;
  let userData: any = null;

  onMount(async () => {
    await fetchUserData();
    await fetchApprovals();
  });
  
  async function fetchUserData() {
    try {
      const res = await fetch(`${BASE_URL}/api/me`, { credentials: 'include' });
      if (res.ok) {
        userData = await res.json();
      } else if (res.status === 401) {
        const redirect = encodeURIComponent(window.location.pathname + window.location.search);
        window.location.href = `/login?redirect=${redirect}`;
        return;
      }
    } catch (err) {
      console.error('Failed to fetch user data:', err);
    }
  }

  async function fetchApprovals() {
    isLoading = true;
    try {
      const res = await fetch(`${BASE_URL}/api/approvals`, { 
        credentials: 'include' 
      });
      
      if (!res.ok) {
        const errorData = await res.json();
        showAlert(errorData.error || 'Failed to load approvals');
        return;
      }

      const data = await res.json();
      openApprovals = data.open || [];
      pastApprovals = data.past || [];
      
    } catch (err) {
      console.error('Error fetching approvals:', err);
      showAlert('Server error fetching approvals');
    } finally {
      isLoading = false;
    }
  }

  async function approveRequest(approvalId: number, approved: boolean) {
    const action = approved ? 'approve' : 'reject';
    const actionText = approved ? 'approve' : 'reject';
    
    showConfirm(
      `Are you sure you want to ${actionText} this request?`,
      async () => {
        try {
          const res = await fetch(`${BASE_URL}/api/approve`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ 
              approvalId, 
              approved,
              action: action
            })
          });

          if (!res.ok) {
            const errorData = await res.json();
            showAlert(errorData.error || 'Failed to process approval');
            return;
          }

          showAlert(`Request ${actionText}ed successfully`);
          await fetchApprovals(); // Refresh the data
          
        } catch (err) {
          console.error('Error processing approval:', err);
          showAlert('Server error processing approval');
        }
      }
    );
  }

  function formatDateTime(dateString: string) {
    if (!dateString) return '—';
    // Backend returns UTC timestamps, frontend converts to user's timezone
    const date = new Date(dateString);
    return date.toLocaleString('en-GB', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: userData?.timezone || 'UTC'
    });
  }


  function goToDashboard() {
    window.location.href = '/dashboard';
  }

  function showAlert(message: string) {
    alertMessage = message;
    showAlertModal = true;
  }

  function showConfirm(message: string, callback: () => void) {
    confirmMessage = message;
    confirmCallback = callback;
    showConfirmModal = true;
  }
</script>

<!-- Top Bar -->
<div class="top-bar">
  <!-- Left: Back to Dashboard -->
  <div class="top-bar-left">
    <button class="button" on:click={goToDashboard}>
      ← Back to Dashboard
    </button>
  </div>

  <!-- Center: Logo -->
  <div class="logo"><img src="/logo.svg" alt="ReadyMedGo" class="logo-image" /></div>

  <!-- Right: Profile -->
  <div class="top-bar-right">
    <ProfileDropdown />
  </div>
</div>

<div class="content-container">
  <div class="approvals-panel">
    <h2 class="typo-subtitle">Approvals</h2>
    
    {#if isLoading}
      <div class="loading">Loading approvals...</div>
    {:else}
      <!-- Open Approvals Table -->
      <div class="table-section">
        <h3 class="typo-subtitle">Open Approvals</h3>
        <div class="table-container">
          {#if openApprovals.length === 0}
            <div class="no-records">
              <p>No open approvals found.</p>
            </div>
          {:else}
            <table class="approvals-table">
              <thead>
                <tr>
                  <th class="typo-body">Worker</th>
                  <th class="typo-body">Approval Type</th>
                  <th class="typo-body">Company</th>
                  <th class="typo-body">Created Date</th>
                  <th class="typo-body">Actions</th>
                </tr>
              </thead>
              <tbody>
                {#each openApprovals as approval}
                  <tr>
                    <td class="typo-body" title={approval.referral_name}>
                      {approval.referral_name}
                    </td>
                    <td class="typo-body">
                      <span class="approval-type-pill {approval.approval_type.toLowerCase()}">
                        {approval.approval_type === 'consult' ? 'Consult' : approval.approval_type}
                      </span>
                    </td>
                    <td class="typo-body" title={approval.company}>
                      {approval.company}
                    </td>
                    <td class="typo-body" title={formatDateTime(approval.created_date)}>
                      {formatDateTime(approval.created_date)}
                    </td>
                    <td class="typo-body">
                      <div class="approval-actions">
                        <button 
                          class="button small approve" 
                          on:click={() => approveRequest(approval.id, true)}
                        >
                          Approve
                        </button>
                        <button 
                          class="button small reject" 
                          on:click={() => approveRequest(approval.id, false)}
                        >
                          Reject
                        </button>
                      </div>
                    </td>
                  </tr>
                {/each}
              </tbody>
            </table>
          {/if}
        </div>
      </div>

      <!-- Past Approvals Table -->
      <div class="table-section">
        <h3 class="typo-subtitle">Past Approvals</h3>
        <div class="table-container">
          {#if pastApprovals.length === 0}
            <div class="no-records">
              <p>No past approvals found.</p>
            </div>
          {:else}
            <table class="approvals-table">
              <thead>
                <tr>
                  <th class="typo-body">Worker</th>
                  <th class="typo-body">Approval Type</th>
                  <th class="typo-body">Company</th>
                  <th class="typo-body">Created Date</th>
                  <th class="typo-body">Decision</th>
                  <th class="typo-body">Approval Date</th>
                  <th class="typo-body">Approver</th>
                </tr>
              </thead>
              <tbody>
                {#each pastApprovals as approval}
                  <tr>
                    <td class="typo-body" title={approval.referral_name}>
                      {approval.referral_name}
                    </td>
                    <td class="typo-body">
                      <span class="approval-type-pill {approval.approval_type.toLowerCase()}">
                        {approval.approval_type === 'consult' ? 'Consult' : approval.approval_type}
                      </span>
                    </td>
                    <td class="typo-body" title={approval.company}>
                      {approval.company}
                    </td>
                    <td class="typo-body" title={formatDateTime(approval.created_date)}>
                      {formatDateTime(approval.created_date)}
                    </td>
                    <td class="typo-body">
                      <span class="decision-pill {approval.approved ? 'approved' : 'rejected'}">
                        {approval.approved ? 'Approved' : 'Rejected'}
                      </span>
                    </td>
                    <td class="typo-body" title={approval.approval_date ? formatDateTime(approval.approval_date) : ''}>
                      {approval.approval_date ? formatDateTime(approval.approval_date) : '—'}
                    </td>
                    <td class="typo-body" title={approval.approver_name || ''}>
                      {approval.approver_name || '—'}
                    </td>
                  </tr>
                {/each}
              </tbody>
            </table>
          {/if}
        </div>
      </div>
    {/if}
  </div>
</div>

<!-- Alert Modal -->
{#if showAlertModal}
  <div class="modal-backdrop" in:fade out:fade>
    <div class="card modal-window typo-body" in:fly={{ x: 100, duration: 300 }} out:fly={{ x: 100, duration: 300 }}>
      <h3>Notification</h3>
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
  /* Content container styling */
  .content-container {
    max-width: 1200px;
    margin: 0 auto;
    padding: 8rem 2rem 2rem 2rem !important;
  }

  /* Approvals panel */
  .approvals-panel {
    background: white;
    border-radius: 8px;
    box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
    padding: 2rem;
    margin-top: 2rem;
  }

  .approvals-panel h2 {
    margin-bottom: 2rem;
    color: #333;
  }

  /* Table section styling */
  .table-section {
    margin-bottom: 3rem;
  }

  .table-section h3 {
    margin-bottom: 1rem;
    color: #555;
    font-size: 1.2rem;
  }

  /* Table container */
  .table-container {
    border: 1px solid #ddd;
    border-radius: 8px;
    max-height: 50vh;
    overflow-y: auto;
    overflow-x: auto;
  }

  /* Approvals table */
  .approvals-table {
    width: 100%;
    border-collapse: collapse;
    background: white;
  }

  .approvals-table th,
  .approvals-table td {
    padding: 0.75rem;
    text-align: left;
    border-bottom: 1px solid #eee;
  }

  .approvals-table th {
    background: #f8f9fa;
    font-weight: 600;
    color: #495057;
  }

  .approvals-table tr:hover {
    background: #f8f9fa;
  }

  /* Approval type pills */
  .approval-type-pill {
    padding: 0.25rem 0.5rem;
    border-radius: 12px;
    font-size: 0.8rem;
    font-weight: 500;
    text-transform: capitalize;
  }

  .approval-type-pill.retest {
    background: #e2e3e5;
    color: #383d41;
  }

  .approval-type-pill.consult {
    background: #d1ecf1;
    color: #0c5460;
  }

  /* Decision pills */
  .decision-pill {
    padding: 0.25rem 0.5rem;
    border-radius: 12px;
    font-size: 0.8rem;
    font-weight: 500;
  }

  .decision-pill.approved {
    background: #d4edda;
    color: #155724;
  }

  .decision-pill.rejected {
    background: #f8d7da;
    color: #721c24;
  }

  /* Approval actions */
  .approval-actions {
    display: flex;
    gap: 0.5rem;
  }

  .button.small {
    padding: 0.25rem 0.5rem;
    font-size: 0.8rem;
  }

  .button.approve {
    background: #28a745;
    color: white;
  }

  .button.approve:hover {
    background: #218838;
  }

  .button.reject {
    background: #dc3545;
    color: white;
  }

  .button.reject:hover {
    background: #c82333;
  }

  .button.danger {
    background: #dc3545;
    color: white;
  }

  .button.danger:hover {
    background: #c82333;
  }

  /* Loading and No Records */
  .loading,
  .no-records {
    text-align: center;
    padding: 2rem;
    color: #666;
  }

  .no-records {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1rem;
  }

  /* Responsive design */
  @media (max-width: 768px) {
    .content-container {
      padding: 8rem 1rem 1rem 1rem;
    }
    
    .approvals-panel {
      padding: 1rem;
    }
    
    .table-container {
      max-height: 40vh;
    }
    
    .approval-actions {
      flex-direction: column;
      gap: 0.25rem;
    }
  }

  /* Modal styles */
  .modal-backdrop {
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: rgba(0, 0, 0, 0.5);
    display: flex;
    justify-content: center;
    align-items: center;
    z-index: 1000;
  }

  .modal-window {
    background: white;
    padding: 1.5rem;
    border-radius: 8px;
    max-width: 500px;
    width: 90%;
    box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
  }

  .modal-buttons {
    display: flex;
    justify-content: center;
    gap: 1rem;
    margin-top: 1.5rem;
  }

  .modal-window h3 {
    margin: 0 0 1rem 0;
    color: #333;
  }

  .modal-window p {
    margin: 0;
    color: #666;
    line-height: 1.5;
  }
</style>
