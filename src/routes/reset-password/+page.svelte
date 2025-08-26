<script lang="ts">
  import { onMount } from 'svelte';

  const BASE_URL = import.meta.env.VITE_API_URL ?? '';
  let token = '';
  let password = '';
  let confirmPassword = '';
  let showPassword = false;

  onMount(() => {
    const url = new URL(window.location.href);
    token = url.searchParams.get('token') ?? '';
  });

  function togglePasswordVisibility() {
    showPassword = !showPassword;
  }

  async function submitReset() {
    if (!password || !confirmPassword) {
      alert('Please enter and confirm your password.');
      return;
    }

    if (password !== confirmPassword) {
      alert('Passwords do not match.');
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
        alert(data.error || 'Error resetting password');
        return;
      }

      alert('Password reset successfully. You can now log in.');
      window.location.href = '/login';
    } catch (err) {
      console.error('Reset error:', err);
      alert('Server error resetting password');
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
</style>
