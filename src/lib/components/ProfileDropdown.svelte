<script lang="ts">
  import { onMount } from 'svelte';
  import { fade, fly } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';

  // userData prop is available for future use if needed
  // export let userData: any = null;
  
  let showProfileDropdown = false;
  let userInfo: any = null;
  let isLoading = true;

  const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

  onMount(async () => {
    try {
      const res = await fetch(`${BASE_URL}/api/me`, { credentials: 'include' });
      if (res.ok) {
        userInfo = await res.json();
      }
    } catch (err) {
      console.error('Error fetching user info:', err);
    } finally {
      isLoading = false;
    }
  });

  function toggleProfileDropdown() {
    showProfileDropdown = !showProfileDropdown;
  }

  function closeProfileDropdown() {
    showProfileDropdown = false;
  }

  async function handleLogout() {
    closeProfileDropdown();
    try {
      const res = await fetch(`${BASE_URL}/api/logout`, {
        method: 'POST',
        credentials: 'include'
      });

      if (res.ok) {
        window.location.href = '/';
      } else {
        console.error('Logout failed');
        // Fallback: redirect anyway
        window.location.href = '/';
      }
    } catch (err) {
      console.error('Error during logout:', err);
      // Fallback: redirect anyway
      window.location.href = '/';
    }
  }

  function goToPasswordReset() {
    closeProfileDropdown();
    window.location.href = '/forgot-password';
  }

  // Click outside to close dropdown
  function clickOutside(node: HTMLElement) {
    const handleClick = (event: MouseEvent) => {
      if (!node.contains(event.target as Node)) {
        closeProfileDropdown();
      }
    };

    document.addEventListener('click', handleClick, true);
    return {
      destroy() {
        document.removeEventListener('click', handleClick, true);
      }
    };
  }
</script>

<div class="profile-dropdown-container" use:clickOutside>
  <button 
    class="button profile-button" 
    on:click={toggleProfileDropdown}
    disabled={isLoading}
  >
    {#if isLoading}
      Loading...
    {:else}
      Profile ▼
    {/if}
  </button>

  {#if showProfileDropdown}
    <div class="profile-dropdown" in:fly={{ y: -20, duration: 250, easing: cubicOut }} out:fly={{ y: -20, duration: 200, easing: cubicOut }}>
      <button class="dropdown-item" on:click={goToPasswordReset}>
        Reset Password
      </button>
      <button class="dropdown-item" on:click={handleLogout}>
        Log Out
      </button>
    </div>
  {/if}
</div>

<style>
  .profile-dropdown-container {
    position: relative !important;
  }

  .profile-dropdown {
    position: absolute !important;
    top: 100% !important;
    right: 0 !important;
    background: white !important;
    border: 1px solid #ccc !important;
    border-radius: 8px !important;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15) !important;
    z-index: 9999 !important;
    min-width: 200px !important;
    display: block !important;
    visibility: visible !important;
    opacity: 1 !important;
    margin-top: 5px !important;
    overflow: hidden !important;
  }

  .dropdown-item {
    display: block !important;
    padding: 8px 12px !important;
    color: #333 !important;
    text-decoration: none !important;
    background: transparent !important;
    border: none !important;
    box-shadow: none !important;
    text-transform: none !important;
    border-radius: 0 !important;
    font-family: inherit !important;
    font-weight: 400 !important;
    line-height: 1.4 !important;
    width: 100% !important;
    text-align: left !important;
    cursor: pointer !important;
  }

  .dropdown-item:hover {
    background: #f5f5f5 !important;
  }
</style>
