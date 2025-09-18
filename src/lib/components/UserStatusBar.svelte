<!-- src/lib/components/UserStatusBar.svelte -->
<script lang="ts">
  import { page } from '$app/stores';
  
  export let userInfo: {
    username: string;
    firstName: string;
    lastName: string;
    category: string;
    isAdmin: boolean;
    clientId: number;
    companyName: string | null;
    companyCategory: string | null;
    isImpersonation: boolean;
    originalAdminId: number | null;
  } | null;

  // Hide status bar on login page
  $: isLoginPage = $page.url.pathname === '/login';
  
  // Add/remove body class for status bar presence
  $: if (typeof window !== 'undefined') {
    if (userInfo && !isLoginPage) {
      document.body.classList.add('has-status-bar');
    } else {
      document.body.classList.remove('has-status-bar');
    }
  }

  function getUserRole(): string {
    if (!userInfo) return '';
    
    if (userInfo.isAdmin) {
      if (userInfo.category === 'admin') {
        // Platform Admin: category=admin AND company_category=platform
        // Provider Admin: category=admin AND company_category=provider
        return userInfo.companyCategory === 'platform' ? 'Platform Admin' : 'Provider Admin';
      } else if (userInfo.category === 'provider') {
        return 'Provider Admin';
      } else {
        return 'Admin';
      }
    } else {
      if (userInfo.category === 'provider') {
        return 'Provider';
      } else if (userInfo.category === 'referrer') {
        return 'Referrer';
      } else if (userInfo.category === 'clinician') {
        return 'Clinician';
      } else {
        return 'User';
      }
    }
  }

  function getUserDisplayName(): string {
    if (!userInfo) return '';
    return `${userInfo.firstName} ${userInfo.lastName}`;
  }

  async function stopImpersonation() {
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL ?? ''}/api/stopImpersonation`, {
        method: 'POST',
        credentials: 'include'
      });

      if (res.ok) {
        window.location.href = '/admin';
      } else {
        console.error('Failed to stop impersonation');
      }
    } catch (err) {
      console.error('Error stopping impersonation:', err);
    }
  }
</script>

  {#if userInfo && !isLoginPage}
    <div class="user-status-bar">
      <span class="user-info">
                 {#if userInfo.isImpersonation}
           <span class="impersonation-indicator">IMPERSONATING:</span>
         {/if}
        Logged in as <strong>{getUserDisplayName()}</strong> ({getUserRole()})
        {#if userInfo.companyName}
          • <strong>{userInfo.companyName}</strong>
        {/if}
        {#if userInfo.isImpersonation}
          • <button class="logout-link" on:click={stopImpersonation}>logout</button>
        {/if}
      </span>
    </div>
  {/if}

<style>
  .user-status-bar {
    background-color: #f5f5f5;
    border-bottom: 1px solid #e0e0e0;
    padding: 4px 16px;
    font-size: 12px;
    color: #666;
    text-align: center;
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    z-index: 1001;
    transition: background-color 0.2s ease;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
  }

  .user-status-bar:hover {
    background-color: #eeeeee;
  }

  .user-info {
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  }

  .user-info strong {
    color: #333;
  }

  .impersonation-indicator {
    color: #d32f2f;
    font-weight: bold;
    margin-right: 8px;
  }

  .logout-link {
    background: none !important;
    border: none !important;
    color: inherit !important;
    text-decoration: underline !important;
    cursor: pointer !important;
    font-size: inherit !important;
    padding: 0 !important;
    margin: 0 !important;
    border-radius: 0 !important;
    text-transform: none !important;
    box-shadow: none !important;
    width: auto !important;
    font-family: inherit !important;
  }

  .logout-link:hover {
    color: #333 !important;
    background: none !important;
    transform: none !important;
    box-shadow: none !important;
  }
</style> 