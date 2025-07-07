<script lang="ts">
  import { onMount } from 'svelte';
  import { fade } from 'svelte/transition';
  import BottomBar from '../lib/components/BottomBar.svelte';


  const BASE_URL = import.meta.env.VITE_API_URL ?? '';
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


  function triggerShake() {
    shake = true;
    setTimeout(() => (shake = false), 600); // match 0.6s animation
  } 


  async function loginWithFallback() {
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
      alert(data.error || 'Access code invalid');
      return;
    }

    window.location.href = `/tool?token=${encodeURIComponent(data.token)}`;
  } catch (err) {
    console.error('Access code login failed', err);
    alert('An unexpected error occurred. Please try again.');
  }
}

  async function loginWithAccessCode() {
    if (!accessCode.trim()) return alert('Please enter an access code');

    showFallbackFields = false; // Reset each time

    // Step 1: Try existing referral code
    try {
      const response = await fetch(`${BASE_URL}/api/referralLoginByCode`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: accessCode.trim() })
      });

      if (response.ok) {
        const referral = await response.json();
        window.location.href = `/tool?ref=${encodeURIComponent(referral.token)}`;
        return;
      }
    } catch (err) {
      console.error('Referral login failed', err);
    }

    // Step 2: Try reusable client access code — validate early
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

    showFallbackFields = true;
    } catch (err) {
      console.error('Client code validation failed', err);
      triggerShake();
      return alert('Something went wrong. Please try again.');
    }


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

      showFallbackFields = true;
    } catch (err) {
      console.error('Client code validation failed', err);
      triggerShake();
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
    window.location.href = '/tool';
  }

  onMount(() => {});
</script>

<!-- Top Bar -->
<div class="top-bar">
  <button class="button" on:click={goToWhoAreWe}>Who Are We?</button>

  <div class="logo">
    <span>Ready</span>Med<span>Go</span>
  </div>

  <button class="button" on:click={goToContactUs}>Contact Us</button>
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
      <input
        class="input-base access-input typo-body"
        bind:value={first_name}
        placeholder="First Name"
      />
      <input
        class="input-base access-input typo-body"
        bind:value={last_name}
        placeholder="Last Name"
      />
      <input
        class="input-base access-input typo-body"
        bind:value={email}
        placeholder="Email"
      />
      <input
        class="input-base access-input typo-body"
        bind:value={role}
        placeholder="Role (optional)"
      />
      <input
        class="input-base access-input typo-body"
        bind:value={site}
        placeholder="Site (optional)"
      />
      <input
        class="input-base access-input typo-body"
        type="date"
        bind:value={date_of_birth}
        placeholder="Date of Birth (optional)"
      />

      <button class="button" on:click={loginWithFallback}>
        Access Tool
      </button>
    </div>
  {/if}



  </div>
</div>
</div>

<BottomBar />



