<script lang="ts">
  import { onMount } from 'svelte';
  import { fade, fly } from 'svelte/transition';

  const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

  let token = '';
  let newPassword = '';
  let confirmPassword = '';
  let isLoading = false;
  let message = '';
  let messageType: 'success' | 'error' | 'info' = 'info';
  let isValidToken = false;
  let tokenExpired = false;

  onMount(() => {
    // Get token from URL parameters
    const urlParams = new URLSearchParams(window.location.search);
    token = urlParams.get('token') || '';
    
    if (token) {
      validateToken();
    } else {
      message = 'No reset token provided. Please use the link from your email.';
      messageType = 'error';
    }
  });

  async function validateToken() {
    try {
      const res = await fetch(`${BASE_URL}/api/validateResetToken?token=${encodeURIComponent(token)}`, {
        credentials: 'include'
      });

      if (res.ok) {
        isValidToken = true;
        message = 'Please enter your new password below.';
        messageType = 'info';
      } else {
        const error = await res.json();
        if (error.error === 'Invalid or expired token') {
          tokenExpired = true;
          message = 'This password reset link is invalid or has expired. Please request a new one.';
          messageType = 'error';
        } else {
          message = error.error || 'Invalid reset token.';
          messageType = 'error';
        }
      }
    } catch (err) {
      console.error('Error validating token:', err);
      message = 'Error validating reset token. Please try again.';
      messageType = 'error';
    }
  }

  async function resetPassword() {
    if (!newPassword || !confirmPassword) {
      message = 'Please fill in all fields.';
      messageType = 'error';
      return;
    }

    if (newPassword !== confirmPassword) {
      message = 'Passwords do not match.';
      messageType = 'error';
      return;
    }

    if (newPassword.length < 6) {
      message = 'Password must be at least 6 characters long.';
      messageType = 'error';
      return;
    }

    isLoading = true;
    message = '';

    try {
      const res = await fetch(`${BASE_URL}/api/submitReset`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          token,
          password: newPassword
        })
      });

      const result = await res.json();

      if (res.ok) {
        message = 'Password updated successfully! You can now log in with your new password.';
        messageType = 'success';
        newPassword = '';
        confirmPassword = '';
        
        // Redirect to login after 3 seconds
        setTimeout(() => {
          window.location.href = '/';
        }, 3000);
      } else {
        message = result.error || 'Error updating password. Please try again.';
        messageType = 'error';
      }
    } catch (err) {
      console.error('Error resetting password:', err);
      message = 'Server error. Please try again.';
      messageType = 'error';
    } finally {
      isLoading = false;
    }
  }

  function goToLogin() {
    window.location.href = '/';
  }
</script>

<div class="reset-password-screen">
  <!-- Top Bar -->
  <div class="top-bar">
    <div class="top-bar-left">
      <button class="button" on:click={goToLogin}>
        ← Back to Login
      </button>
    </div>
    <div class="logo"><img src="/logo.svg" alt="ReadyMedGo" class="logo-image" /></div>
    <div class="top-bar-right"></div>
  </div>

  <div class="card form-card">
    <h2 class="typo-subtitle">Reset Password</h2>

    {#if message}
      <div class="message {messageType}" in:fade out:fade>
        {message}
      </div>
    {/if}

    {#if isValidToken && !tokenExpired}
      <form on:submit|preventDefault={resetPassword}>
        <div class="form-group">
          <label class="typo-body input-label" for="newPassword">New Password</label>
          <input 
            id="newPassword" 
            type="password" 
            class="input-base typo-body" 
            bind:value={newPassword} 
            required 
            minlength="6"
            disabled={isLoading}
          />
        </div>

        <div class="form-group">
          <label class="typo-body input-label" for="confirmPassword">Confirm New Password</label>
          <input 
            id="confirmPassword" 
            type="password" 
            class="input-base typo-body" 
            bind:value={confirmPassword} 
            required 
            minlength="6"
            disabled={isLoading}
          />
        </div>

        <button 
          class="button small typo-button center-button" 
          type="submit" 
          disabled={isLoading}
          class:loading={isLoading}
        >
          {#if isLoading}
            Updating Password...
          {:else}
            Update Password
          {/if}
        </button>
      </form>
    {:else if tokenExpired}
      <div class="expired-token">
        <p>This password reset link has expired or is invalid.</p>
        <p>Please contact your administrator to request a new password reset link.</p>
        <button class="button small" on:click={goToLogin}>
          Back to Login
        </button>
      </div>
    {/if}
  </div>
</div>

<style>
  .reset-password-screen {
    --top-offset: 100px;
    margin-top: var(--top-offset);
    min-height: calc(100vh - var(--top-offset) - 50px);
    display: grid;
    place-items: center;
    padding: 0 1rem;
    background: var(--color-white);
    box-sizing: border-box;
  }

  :global(body.has-status-bar) .reset-password-screen {
    --top-offset: 121px;
  }

  .form-card {
    max-width: 400px;
    width: 100%;
    margin-top: 0;
  }

  .message {
    padding: 1rem;
    border-radius: 6px;
    margin-bottom: 1.5rem;
    font-size: 0.9rem;
    line-height: 1.4;
  }

  .message.success {
    background: #d4edda;
    color: #155724;
    border: 1px solid #c3e6cb;
  }

  .message.error {
    background: #f8d7da;
    color: #721c24;
    border: 1px solid #f5c6cb;
  }

  .message.info {
    background: #d1ecf1;
    color: #0c5460;
    border: 1px solid #bee5eb;
  }

  .expired-token {
    text-align: center;
    padding: 2rem 0;
  }

  .expired-token p {
    margin-bottom: 1rem;
    color: #666;
    line-height: 1.5;
  }

  .form-group {
    margin-bottom: 1.5rem;
  }

  .form-group:last-child {
    margin-bottom: 0;
  }

  .center-button {
    width: 100%;
    margin-top: 1rem;
  }

  .button.loading {
    background-color: #6c757d;
    cursor: not-allowed;
    opacity: 0.8;
  }

  .button.loading:hover {
    background-color: #6c757d;
  }

  .button:disabled {
    background-color: #6c757d;
    cursor: not-allowed;
    opacity: 0.8;
  }
</style>