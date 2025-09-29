<script>
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';

  let workers = [];
  let loading = true;
  let error = null;

  onMount(async () => {
    await loadWorkers();
  });

  async function loadWorkers() {
    try {
      loading = true;
      const response = await fetch('/api/workers', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        }
      });

      if (!response.ok) {
        throw new Error('Failed to load workers');
      }

      workers = await response.json();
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
  <title>Workers Management</title>
</svelte:head>

<div class="container">
  <h1>Workers Management</h1>
  <p>View and manage workers</p>

  {#if error}
    <div class="error">
      <p>Error: {error}</p>
      <button on:click={loadWorkers}>Retry</button>
    </div>
  {/if}

  {#if loading}
    <div class="loading">
      <p>Loading workers...</p>
    </div>
  {:else}
    <div class="workers-grid">
      {#each workers as worker}
        <div class="worker-card">
          <div class="worker-header">
            <h3>{worker.first_name} {worker.last_name}</h3>
          </div>

          <div class="worker-details">
            <p><strong>Email:</strong> {worker.email}</p>
            <p><strong>Role:</strong> {worker.role || 'N/A'}</p>
            <p><strong>Site:</strong> {worker.site || 'N/A'}</p>
            <p><strong>Created:</strong> {formatDate(worker.created_at)}</p>
          </div>
        </div>
      {/each}
    </div>

    {#if workers.length === 0}
      <div class="empty-state">
        <p>No workers found.</p>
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

  .workers-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(350px, 1fr));
    gap: 1.5rem;
    margin-top: 2rem;
  }

  .worker-card {
    border: 1px solid #ddd;
    border-radius: 8px;
    padding: 1.5rem;
    background: white;
    box-shadow: 0 2px 4px rgba(0,0,0,0.1);
  }

  .worker-header {
    margin-bottom: 1rem;
  }

  .worker-header h3 {
    margin: 0;
    color: var(--color-primary);
  }

  .worker-details p {
    margin: 0.5rem 0;
    font-size: 0.9rem;
  }

  .empty-state {
    text-align: center;
    padding: 3rem;
    color: var(--color-muted);
  }
</style> 