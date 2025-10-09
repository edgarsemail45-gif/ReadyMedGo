<script lang="ts">
  import { fade, fly } from 'svelte/transition';

  const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

  let username = '';
  let email = '';
  let isLoading = false;
  let message = '';
  let messageType: 'success' | 'error' | 'info' = 'info';

  async function requestPasswordReset() {
    if (!username.trim() || !email.trim()) {
      message = 'Please enter both your username and email address.';
      messageType = 'error';
      return;
    }

    // Basic email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      message = 'Please enter a valid email address.';
      messageType = 'error';
      return;
    }

    isLoading = true;
    message = '';

    try {
      const res = await fetch(`${BASE_URL}/api/requestPasswordReset`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), email: email.trim() })
      });

      const result = await res.json();

      if (res.ok) {
        message = result.message;
        messageType = 'success';
        username = ''; // Clear the form
        email = ''; // Clear the form
      } else {
        message = result.error || 'Error sending password reset email. Please try again.';
        messageType = 'error';
      }
    } catch (err) {
      console.error('Error requesting password reset:', err);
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

<div class="forgot-password-screen">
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
    <h2 class="typo-subtitle">Forgot Password</h2>
    <p class="description">Enter your username and email address to reset your password.</p>

    {#if message}
      <div class="message {messageType}" in:fade out:fade>
        {message}
      </div>
    {/if}

    <form on:submit|preventDefault={requestPasswordReset}>
      <div class="form-group">
        <label class="typo-body input-label" for="username">Username</label>
        <input 
          id="username" 
          type="text" 
          class="input-base typo-body" 
          bind:value={username} 
          required 
          disabled={isLoading}
          placeholder="Enter your username"
        />
      </div>

      <div class="form-group">
        <label class="typo-body input-label" for="email">Email Address</label>
        <input 
          id="email" 
          type="email" 
          class="input-base typo-body" 
          bind:value={email} 
          required 
          disabled={isLoading}
          placeholder="Enter your email address"
        />
      </div>

      <button 
        class="button small typo-button center-button" 
        type="submit" 
        disabled={isLoading}
        class:loading={isLoading}
      >
        {#if isLoading}
          Sending Reset Link...
        {:else}
          Send Reset Link
        {/if}
      </button>
    </form>

    <div class="help-text">
      <p>Remember your password? <a href="/" class="link">Back to Login</a></p>
    </div>
  </div>
</div>

<style>
  .forgot-password-screen {
    --top-offset: 100px;
    margin-top: var(--top-offset);
    min-height: calc(100vh - var(--top-offset) - 50px);
    display: grid;
    place-items: center;
    padding: 0 1rem;
    background: var(--color-white);
    box-sizing: border-box;
  }

  :global(body.has-status-bar) .forgot-password-screen {
    --top-offset: 121px;
  }

  .form-card {
    max-width: 400px;
    width: 100%;
    margin-top: 0;
  }

  .description {
    color: #666;
    margin-bottom: 2rem;
    line-height: 1.5;
    text-align: center;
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

  .form-group {
    margin-bottom: 1.5rem;
  }

  .center-button {
    width: 100%;
    margin-bottom: 1.5rem;
  }

  .help-text {
    text-align: center;
    padding-top: 1rem;
    border-top: 1px solid #eee;
  }

  .help-text p {
    margin: 0;
    color: #666;
    font-size: 0.9rem;
  }

  .link {
    color: #007bff;
    text-decoration: none;
    font-weight: 500;
  }

  .link:hover {
    text-decoration: underline;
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
