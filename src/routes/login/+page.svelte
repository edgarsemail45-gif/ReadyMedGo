<script>
  import { fade } from 'svelte/transition';
  import { flip } from 'svelte/animate';
  import { goto } from '$app/navigation';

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
        return;
      }

      const data = await res.json();
      loginSuccess = true;

      // ✅ NEW: handle 2FA case
      if (data.requires2fa) {
        goto('/2fa');
        return;
      }

      // Existing redirect logic
      setTimeout(() => {
        if (data.category === 'clinician') {
          window.location.replace('/dashboard-clinician');
        } else {
          window.location.replace('/dashboard');
        }
      }, 1000);
    } catch (err) {
      console.error(err);
      loginFailure = true;
      loading = false;
    }}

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

  <div class="top-bar-right">
  </div>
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

      <div class="forgot-password-link">
        <a href="/forgot-password" class="link">Forgot your password?</a>
      </div>
    </div>
  </div>
</div>

<style>
  .forgot-password-link {
    text-align: center;
    margin-top: 1rem;
    padding-top: 1rem;
    border-top: 1px solid #eee;
  }

  .link {
    color: #007bff;
    text-decoration: none;
    font-size: 0.9rem;
  }

  .link:hover {
    text-decoration: underline;
  }
</style>

