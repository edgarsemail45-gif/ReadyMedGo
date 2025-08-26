<script lang="ts">
  import type { BrandingData } from '$lib/server/branding';
  import BottomBar from '$lib/components/BottomBar.svelte';
  import UserStatusBar from '$lib/components/UserStatusBar.svelte';
  
  export let data: {
    branding: BrandingData | null;
    brandingCss: string | null;
    logoUrl: string | null;
    userInfo: {
      username: string;
      firstName: string;
      lastName: string;
      category: string;
      isAdmin: boolean;
      clientId: number;
      companyName: string | null;
      isImpersonation: boolean;
      originalAdminId: number | null;
    } | null;
  };

  // Branding data processing

  // Force apply branding CSS after page load (but not for test page)
  if (typeof window !== 'undefined' && data.brandingCss && !window.location.pathname.includes('/admin/branding-settings/test-page')) {
    setTimeout(() => {
      const style = document.createElement('style');
      style.textContent = data.brandingCss;
      style.setAttribute('data-branding-forced', 'true');
      document.head.appendChild(style);
    }, 100);
  }
</script>

<svelte:head>
  {#if data.logoUrl}
    <link rel="preload" as="image" href={data.logoUrl} fetchpriority="high" />
  {/if}
  {#if data.brandingCss}
    <style data-branding="true">{@html data.brandingCss}</style>
  {/if}
</svelte:head>

<UserStatusBar userInfo={data.userInfo} />
<slot />
<BottomBar />
