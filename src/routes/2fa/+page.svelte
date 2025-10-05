<svelte:head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</svelte:head>

<script>
  import { fade } from 'svelte/transition';
  import { goto } from '$app/navigation';
  import BottomBar from '$lib/components/BottomBar.svelte';

  const BASE_URL = import.meta.env.VITE_API_URL ?? '';

  let code = '';
  let loading = false;
  let success = false;
  let failure = false;

  async function handleVerify() {
    failure = false;
    success = false;

    if (!code || code.length !== 6) {
      failure = true;
      return;
    }

    loading = true;
    try {
      const res = await fetch(`${BASE_URL}/api/verify2fa`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ code })
      });

      const data = await res.json();
      if (!res.ok) {
        failure = true;
        loading = false;
        return;
      }

      success = true;

      setTimeout(() => {
        if (data.is_admin && data.category === 'admin') {
          goto('/admin');
        } else if (data.category === 'referrer') {
          goto('/dashboard');
        } else if (data.category === 'provider') {
          goto('/dashboard');
        } else if (data.category === 'clinician') {
          goto('/dashboard-clinician');
        } else {
          goto('/dashboard');
        }
      }, 1000);
    } catch (err) {
      console.error(err);
      failure = true;
      loading = false;
    }
  }

  function goToHome() {
    goto('/');
  }
</script>

<!-- HEADER BAR -->
<div class="top-bar">
  <div class="top-bar-left">
    <button class="button" on:click={goToHome}>← Home</button>
  </div>

  <div class="logo"><img src="/logo.svg" alt="ReadyMedGo" class="logo-image" /></div>

  <div class="top-bar-right"></div>
</div>

<!-- MAIN CONTENT -->
<div class="container">
  <div class="card-wrapper">
    <div class="card login-card" class:shake={failure}>

      {#if loading || success || failure}
        <div class="status-wrapper">
          <div class="status-icon" in:fade out:fade>
            {#if loading}
              <div class="spinner"></div>
            {:else if success}
              <svg class="checkmark" viewBox="0 0 52 52">
                <path d="M14 27 l10 10 l15 -15" />
              </svg>
            {:else}
              <svg class="crossmark" viewBox="0 0 52 52">
                <path d="M16 16 l20 20" />
                <path d="M36 16 l-20 20" />
              </svg>
            {/if}
          </div>
        </div>
      {/if}

      <form on:submit|preventDefault={handleVerify}>
        <input
          class="input-base access-input typo-body"
          id="code"
          bind:value={code}
          placeholder="Enter 6-digit code"
          maxlength="6"
          type="text"
          autocomplete="one-time-code"
        />

        <button class="button" type="submit">Verify Code</button>
      </form>
    </div>
  </div>
</div>

<BottomBar />
