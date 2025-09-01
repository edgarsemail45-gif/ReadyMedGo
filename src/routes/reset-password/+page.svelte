<script lang="ts">
  import { onMount } from 'svelte';
  import { fade, fly } from 'svelte/transition';

  const BASE_URL = import.meta.env.VITE_API_URL ?? '';
  let token = '';
  let password = '';
  let confirmPassword = '';
  let showPassword = false;

  // Modal state
  let showAlertModal = false;
  let alertMessage = '';
  let alertType: 'success' | 'error' = 'success';

  onMount(() => {
    const url = new URL(window.location.href);
    token = url.searchParams.get('token') ?? '';
  });

  function togglePasswordVisibility() {
    showPassword = !showPassword;
  }

  function showAlert(message: string, type: 'success' | 'error' = 'success') {
    alertMessage = message;
    alertType = type;
    showAlertModal = true;
  }

  async function submitReset() {
    if (!password || !confirmPassword) {
      showAlert('Please enter and confirm your password.', 'error');
      return;
    }

    if (password !== confirmPassword) {
      showAlert('Passwords do not match.', 'error');
      return;
    }

    try {
      const res = await fetch(`${BASE_URL}/api/submitReset`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password })
      });

      const data = await res.json();
      if (!res.ok) {
        showAlert(data.error || 'Error resetting password', 'error');
        return;
      }

      showAlert('Password reset successfully. You can now log in.', 'success');
      // Redirect after a short delay to show the success message
      setTimeout(() => {
        window.location.href = '/login';
      }, 1500);
    } catch (err) {
      console.error('Reset error:', err);
      showAlert('Server error resetting password', 'error');
    }
  }
</script>

<div class="form-screen">
  <div class="card form-card">
    <h2 class="typo-subtitle">Reset Password</h2>

    <form on:submit|preventDefault={submitReset}>
      <div class="form-group">
        <label class="typo-body">New Password</label>
        <div class="password-wrapper">
          <input
            class="input-base typo-body"
            type={showPassword ? 'text' : 'password'}
            bind:value={password}
            required
          />
          <button type="button" on:click={togglePasswordVisibility} class="button small-button">
            {showPassword ? 'Hide' : 'Show'}
          </button>
        </div>
      </div>

      <div class="form-group">
        <label class="typo-body">Confirm Password</label>
        <input
          class="input-base typo-body"
          type={showPassword ? 'text' : 'password'}
          bind:value={confirmPassword}
          required
        />
      </div>

      <button class="button typo-button center-button" type="submit">
        Set New Password
      </button>
    </form>
  </div>
</div>

<!-- ALERT MODAL -->
{#if showAlertModal}
  <div class="modal-backdrop" in:fade out:fade>
    <div class="card modal-window typo-body" in:fly={{ x: 100, duration: 300 }} out:fly={{ x: 100, duration: 300 }}>
      <h3>{alertType === 'success' ? 'Success!' : 'Error'}</h3>
      <p>{alertMessage}</p>
      <div class="modal-buttons">
        <button class="button small" on:click={() => showAlertModal = false}>OK</button>
      </div>
    </div>
  </div>
{/if}

<style>
  .password-wrapper {
    display: flex;
    gap: 10px;
    align-items: center;
  }

  .small-button {
    font-size: 0.8rem;
    padding: 0.3em 0.6em;
    margin-left: 5px;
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
    padding: 2rem;
    border-radius: 8px;
    max-width: 400px;
    width: 90%;
    text-align: center;
  }

  .modal-buttons {
    margin-top: 1.5rem;
    display: flex;
    justify-content: center;
    gap: 1rem;
  }
</style>
