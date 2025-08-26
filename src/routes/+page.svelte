<script lang="ts">
  import { onMount } from 'svelte';
  import { fade, fly } from 'svelte/transition';


  const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';
  let accessCode = '';

  // For fallback company access login:
  let first_name = '';
  let last_name = '';
  let email = '';
  let role = '';
  let site = '';
  let date_of_birth = '';
  let showFallbackFields = false;
  let shake = false;
  let showErrorDialog = false;
  let errorMessage = '';


  function triggerShake() {
    shake = true;
    setTimeout(() => (shake = false), 600); // match 0.6s animation
  } 


  async function loginWithFallback() {
    // Validate required fields
    if (!first_name.trim() || !last_name.trim() || !email.trim() || !role.trim() || !date_of_birth) {
      alert('Please fill in all required fields (marked with *)');
      return;
    }

    try {
      const response = await fetch(`${BASE_URL}/api/accessCodeLogin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accessCode,
          first_name,
          last_name,
          email,
          role,
          site,
          date_of_birth
        })
      });

      const data = await response.json();
      if (!response.ok) {
        errorMessage = data.error || 'Access code invalid';
        showErrorDialog = true;
        return;
      }

              // Store the token and company info for after consent, then redirect to consent
        sessionStorage.setItem('pendingToken', data.token);
        if (data.company_id) {
          sessionStorage.setItem('pendingCompanyId', data.company_id);
          sessionStorage.setItem('pendingCompanyName', data.company_name);
        }
        window.location.href = '/consent';
    } catch (err) {
      console.error('Access code login failed', err);
      errorMessage = 'An unexpected error occurred. Please try again.';
      showErrorDialog = true;
    }
  }

  async function loginWithAccessCode() {
    if (!accessCode.trim()) {
      errorMessage = 'Please enter an access code';
      showErrorDialog = true;
      return;
    }

    showFallbackFields = false; // Reset each time

    // Step 1: Try referral access code first (single-use codes)
    try {
      const response = await fetch(`${BASE_URL}/api/referralLoginByCode`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: accessCode.trim() })
      });

      if (response.ok) {
        const referral = await response.json();
        // Store the referral token for after consent, then redirect to consent
        sessionStorage.setItem('pendingReferralToken', referral.token);
        window.location.href = '/consent';
        return;
      }
    } catch (err) {
      console.error('Referral login failed', err);
    }

    // Step 2: Try reusable client access code
    try {
      const clientCheck = await fetch(`${BASE_URL}/api/checkClientCode`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: accessCode.trim() })
      });

      if (!clientCheck.ok) {
        triggerShake();
        return;
      }

      // Store the access code and redirect to consent for client access codes too
      sessionStorage.setItem('pendingAccessCode', accessCode.trim());
      window.location.href = '/consent';
      return;
    } catch (err) {
      console.error('Client code validation failed', err);
      triggerShake();
      errorMessage = 'Something went wrong. Please try again.';
      showErrorDialog = true;
      return;
    }
  }


  function loginAsPortal() {
    window.location.href = '/login';
  }

  function goToWhoAreWe() {
    window.location.href = '/who-are-we';
  }

  function goToContactUs() {
    window.location.href = '/contact-us';
  }

  function goToTool() {
    window.location.href = '/consent';
  }

  onMount(() => {});
</script>

<!-- Top Bar -->
<div class="top-bar">
  <div class="top-bar-left">
    <button class="button" on:click={goToWhoAreWe}>Who Are We?</button>
  </div>

  <div class="logo">
    <span>Ready</span>Med<span>Go</span>
  </div>

  <div class="top-bar-right">
    <button class="button" on:click={goToContactUs}>Contact Us</button>
  </div>
</div>


  <!-- Login and Access Code -->
  <div class="container">
  <div class="card-wrapper">
    <div class="card login-card {shake ? 'shake' : ''}">
      {#if !showFallbackFields}
      <button class="button" on:click={loginAsPortal}>
        Portal Login
      </button>
      <hr class="divider" />

      <input
        class="input-base access-input typo-body"
        type="text"
        bind:value={accessCode}
        placeholder="Enter Access Code"
      />

      <button class="button" on:click={loginWithAccessCode}>
        Submit Access Code
      </button>
      {/if}
      
  {#if showFallbackFields}
    <div class="fallback-fields" transition:fade>
      <h2 class="typo-subtitle">Enter Details</h2>
      <label for="first-name-input" class="input-label">First Name</label>
      <input
        id="first-name-input"
        class="input-base access-input typo-body"
        bind:value={first_name}
        required
      />
      <label for="last-name-input" class="input-label">Last Name</label>
      <input
        id="last-name-input"
        class="input-base access-input typo-body"
        bind:value={last_name}
        required
      />
      <label for="email-input" class="input-label">Email</label>
      <input
        id="email-input"
        class="input-base access-input typo-body"
        bind:value={email}
        type="email"
        required
      />
      <label for="role-input" class="input-label">Role</label>
      <input
        id="role-input"
        class="input-base access-input typo-body"
        bind:value={role}
        required
      />
      <label for="site-input" class="input-label">Site</label>
      <input
        id="site-input"
        class="input-base access-input typo-body"
        bind:value={site}
      />
      <label for="dob-input" class="input-label">Date of Birth</label>
      <input
        id="dob-input"
        class="input-base access-input typo-body"
        type="date"
        bind:value={date_of_birth}
        required
      />

      <button class="button" on:click={loginWithFallback}>
        Access Tool
      </button>

      <button class="button cancel-button" on:click={() => {
        showFallbackFields = false;
        // Reset form fields when closing
        first_name = '';
        last_name = '';
        email = '';
        role = '';
        site = '';
        date_of_birth = '';
      }}>
        Cancel
      </button>
    </div>
  {/if}



  </div>
</div>
</div>

<!-- Error Dialog -->
{#if showErrorDialog}
  <div class="modal-backdrop" on:click={() => showErrorDialog = false} in:fade out:fade>
    <div class="modal-window error-modal" on:click|stopPropagation in:fly={{ y: -50, duration: 200 }} out:fly={{ y: -50, duration: 200 }}>
      <div class="modal-content">
        <p class="typo-body">{errorMessage}</p>
      </div>
      <div class="modal-buttons error-buttons">
        <button class="button" on:click={() => showErrorDialog = false}>OK</button>
      </div>
    </div>
  </div>
{/if}



