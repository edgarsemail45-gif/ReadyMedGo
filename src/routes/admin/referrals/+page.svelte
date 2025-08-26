<script>
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';

  let referrals = [];
  let loading = true;
  let error = null;

  onMount(async () => {
    await loadReferrals();
  });

  async function loadReferrals() {
    try {
      loading = true;
      const response = await fetch('/api/referrals', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        }
      });

      if (!response.ok) {
        throw new Error('Failed to load referrals');
      }

      referrals = await response.json();
    } catch (err) {
      error = err.message;
    } finally {
      loading = false;
    }
  }

  function formatDate(dateString) {
    if (!dateString) return 'N/A';
    return new Date(dateString).toLocaleDateString();
  }
</script>

<svelte:head>
  <title>Referrals Management</title>
</svelte:head>

<div class="container">
  <h1>Referrals Management</h1>
  <p>View and manage referrals</p>

  {#if error}
    <div class="error">
      <p>Error: {error}</p>
      <button on:click={loadReferrals}>Retry</button>
    </div>
  {/if}

  {#if loading}
    <div class="loading">
      <p>Loading referrals...</p>
    </div>
  {:else}
    <div class="referrals-grid">
      {#each referrals as referral}
        <div class="referral-card">
          <div class="referral-header">
            <h3>{referral.first_name} {referral.last_name}</h3>
          </div>

          <div class="referral-details">
            <p><strong>Email:</strong> {referral.email}</p>
            <p><strong>Role:</strong> {referral.role || 'N/A'}</p>
            <p><strong>Site:</strong> {referral.site || 'N/A'}</p>
            <p><strong>Created:</strong> {formatDate(referral.created_at)}</p>
          </div>
        </div>
      {/each}
    </div>

    {#if referrals.length === 0}
      <div class="empty-state">
        <p>No referrals found.</p>
      </div>
    {/if}
  {/if}
</div>

<style>
  .container {
    max-width: 1200px;
    margin: 0 auto;
    padding: 2rem;
  }

  h1 {
    color: var(--color-primary);
    margin-bottom: 0.5rem;
  }

  .error {
    background-color: #fee;
    border: 1px solid #fcc;
    color: #c33;
    padding: 1rem;
    border-radius: 4px;
    margin-bottom: 1rem;
  }

  .loading {
    text-align: center;
    padding: 2rem;
    color: var(--color-muted);
  }

  .referrals-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(350px, 1fr));
    gap: 1.5rem;
    margin-top: 2rem;
  }

  .referral-card {
    border: 1px solid #ddd;
    border-radius: 8px;
    padding: 1.5rem;
    background: white;
    box-shadow: 0 2px 4px rgba(0,0,0,0.1);
  }

  .referral-header {
    margin-bottom: 1rem;
  }

  .referral-header h3 {
    margin: 0;
    color: var(--color-primary);
  }

  .referral-details p {
    margin: 0.5rem 0;
    font-size: 0.9rem;
  }

  .empty-state {
    text-align: center;
    padding: 3rem;
    color: var(--color-muted);
  }
</style> 