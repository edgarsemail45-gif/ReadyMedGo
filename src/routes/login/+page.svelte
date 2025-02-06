<script>
  import { fade } from 'svelte/transition';
  import { flip } from 'svelte/animate';
  import { goto } from '$app/navigation';

  const BASE_URL = import.meta.env.VITE_API_URL ?? '';

  let username = '';
  let password = '';
  let loading = false;
  let loginSuccess = false;
  let loginFailure = false; // NEW: track if login just failed => show red cross & shake

  // Remove any text-based error messaging. We'll rely on the red cross now.
  async function handleLogin() {
    loginFailure = false;
    loginSuccess = false;

    if (!username || !password) {
      // No user/pass => immediate failure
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
        // If the server returns an error, show the red cross
        loginFailure = true;
        loading = false;
      } else {
        // Success => show check mark, then navigate
        loginSuccess = true;
        setTimeout(() => {
          goto('/dashboard');
        }, 1000);
      }
    } catch (err) {
      console.error(err);
      loginFailure = true; // in case of fetch error
      loading = false;
    }
  }

  function goToCreateAccount() {
    goto('/createaccount');
  }
</script>

<style>
  /******************************************************
   * HEADER BAR
   ******************************************************/
  .header-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 10px 25px;
    background-color: #06402B;
  }
  
  /* “Create Account” button on the right */
  .create-account-btn {
    background-color: #4caf50;
    color: #ffffff;
    padding: 10px 20px;
    border: none;
    border-radius: 10px;
    font-size: 1rem;
    cursor: pointer;
    text-transform: uppercase;
    font-weight: bold;
  }
  .create-account-btn:hover {
    background-color: #81c784;
  }

  /******************************************************
   * MAIN CONTAINER + LOGIN CARD
   ******************************************************/
  .container {
    display: flex;
    flex-direction: column;
    justify-content: center;
    min-height: calc(100vh - 200px);
    padding: 20px;
  }

  /* The login-card will shake if loginFailure is true (via .shake class) */
  .login-card {
    max-width: 400px;
    margin: 0 auto;
    background-color: #ffffff;
    border-radius: 10px;
    box-shadow: 0 8px 16px rgba(0, 0, 0, 0.2);
    padding: 30px;
    transition: transform 0.2s ease;
  }
  /* optional shake animation if you want a subtle back-and-forth */
  .shake {
    animation: shake 0.6s ease;
  }
  @keyframes shake {
    0% { transform: translateX(0); }
    20% { transform: translateX(-6px); }
    40% { transform: translateX(6px); }
    60% { transform: translateX(-4px); }
    80% { transform: translateX(4px); }
    100% { transform: translateX(0); }
  }

  /******************************************************
   * SPINNER / STATUS
   ******************************************************/
  .spinner {
    border: 4px solid rgba(0, 0, 0, 0.1);
    width: 40px;
    height: 40px;
    border-radius: 50%;
    border-left-color: #4caf50;
    animation: spin 1s linear infinite;
    margin: auto;
  }
  @keyframes spin {
    to { transform: rotate(360deg); }
  }
  .status-icon {
    display: flex;
    justify-content: center;
    align-items: center;
  }
  .checkmark {
    width: 40px;
    height: 40px;
    stroke: #4caf50;
    stroke-width: 4;
    stroke-linecap: round;
    stroke-linejoin: round;
    fill: none;
  }
  /* NEW: Red cross for failure */
  .crossmark {
    width: 40px;
    height: 40px;
    stroke: #ff4b4b;
    stroke-width: 6;
    stroke-linecap: round;
    stroke-linejoin: round;
    fill: none;
  }
  .status-wrapper {
    margin: 20px 0;
  }

  /******************************************************
   * FORM STYLING
   ******************************************************/
  form {
    margin-top: 0px;
  }
  .form-group {
    margin-bottom: 15px;
  }
  .form-group label {
    display: block;
    margin-bottom: 4px;
    margin-left: 8px;
    font-size: 1rem; 
    color: #06402B;
    font-weight: bold;
  }
  input {
    background-color: #e0ffe0; /* light green background */
    width: 100%;
    box-sizing: border-box;
    margin: 0;
    border: 1px solid #ccc;
    border-radius: 10px;
    font-size: 1.1rem;
    line-height: 2rem;
    padding: 8px 12px;
  }

  button {
    background-color: #4caf50;
    color: #ffffff;
    padding: 14px 24px;
    border: none;
    border-radius: 10px;
    font-size: 1.1rem;
    cursor: pointer;
    font-weight: bold;
    text-transform: uppercase;
  }
  button:hover {
    background-color: #81c784;
  }
</style>

<!-- HEADER BAR -->
<header class="header-bar">
  <!-- Left heading => “Login” -->
  <h2 class="logo" style="margin-top: 0px; font-size: 40px">Login</h2>

  <!-- Centered ReadyMedGo logo -->
  <div class="centered-logo">
    <div class="logo" style="margin-left: 90px">
      <span>Ready</span>Med<span>Go</span>
    </div>
  </div>

  <!-- Right create account button -->
  <button class="create-account-btn" on:click={goToCreateAccount}>
    Create Account
  </button>
</header>

<!-- MAIN CONTENT -->
<div class="container">
  <!-- loginFailure => we add .shake class to the card -->
  <div class="login-card {loginFailure ? 'shake' : ''}">
    <!-- “status-wrapper” block, reusing your animate:flip approach -->
    {#each [0] as _, i (0)}
      <div class="status-wrapper" animate:flip>
        {#if loading || loginSuccess || loginFailure}
          <div class="status-icon" in:fade out:fade>
            {#if loginSuccess}
              <!-- Green check mark -->
              <svg class="checkmark" viewBox="0 0 52 52">
                <path d="M14 27 l10 10 l15 -15" />
              </svg>
            {:else if loginFailure}
              <!-- Red cross mark -->
              <svg class="crossmark" viewBox="0 0 52 52">
                <!-- We can draw two lines forming an 'X' -->
                <path d="M16 16 l20 20" />
                <path d="M36 16 l-20 20" />
              </svg>
            {:else}
              <!-- If not success or failure => must be loading => spinner -->
              <div class="spinner"></div>
            {/if}
          </div>
        {:else}
          <!-- Empty element for layout animation -->
          <div style="height: 0;"></div>
        {/if}
      </div>
    {/each}

    <!-- No more error messages. We rely on the cross above. -->

    <form on:submit|preventDefault={handleLogin}>
      <div class="form-group">
        <label for="username">Username</label>
        <input
          id="username"
          bind:value={username}
          placeholder="Enter username"
          type="text"
        />
      </div>

      <div class="form-group">
        <label for="password">Password</label>
        <input
          id="password"
          type="password"
          bind:value={password}
          placeholder="Enter password"
        />
      </div>

      <button type="submit">Login</button>
    </form>
  </div>
</div>
