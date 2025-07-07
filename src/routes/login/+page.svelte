<svelte:head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</svelte:head>

<script>
  import { fade } from 'svelte/transition';
  import { flip } from 'svelte/animate';
  import { goto } from '$app/navigation';
  import BottomBar from '$lib/components/BottomBar.svelte';

  const BASE_URL = import.meta.env.VITE_API_URL ?? '';

  let username = '';
  let password = '';
  let loading = false;
  let loginSuccess = false;
  let loginFailure = false;

  async function handleLogin() {
    loginFailure = false;
    loginSuccess = false;

    if (!username || !password) {
      loginFailure = true;
      return;
    }

    loading = true;
    try {
      const res = await fetch(`${BASE_URL}/api/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ username, password })
      });
      if (!res.ok) {
        loginFailure = true;
        loading = false;
      } else {
        // Parse the response to get is_admin info
        const data = await res.json();
        loginSuccess = true;
        setTimeout(() => {
          if (data.is_admin) {
            goto('/dashboard-admin');
          } else {
            goto('/dashboard');
          }
        }, 1000);
      }
    } catch (err) {
      console.error(err);
      loginFailure = true;
      loading = false;
    }
  }

  function goToHome() {
    goto('/'); // Redirects to the home page (base URL)
  }
</script>



<!-- HEADER BAR -->
<div class="top-bar">

<div class="logo centered"><span>Ready</span>Med<span>Go</span></div>

  <button class="button" on:click={goToHome}>RETURN HOME</button>
</div>


<!-- MAIN CONTENT -->
<div class="container">
  <div class="card-wrapper">
    <div class="card login-card" class:shake={loginFailure}>

      {#if loading || loginSuccess || loginFailure}
        <div class="status-wrapper">
          <div class="status-icon" in:fade out:fade>
            {#if loading}
              <div class="spinner"></div>
            {:else if loginSuccess}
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

      <form on:submit|preventDefault={handleLogin}>
        <input
          class="input-base access-input typo-body"
          id="username"
          bind:value={username}
          placeholder="Enter username"
          type="text"
        />

        <input
          class="input-base access-input typo-body"
          id="password"
          bind:value={password}
          placeholder="Enter password"
          type="password"
        />

        <button class="button" type="submit">Login</button>
      </form>
    </div>
  </div>
</div>

<BottomBar />

