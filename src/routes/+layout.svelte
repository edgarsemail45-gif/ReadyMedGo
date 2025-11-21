<script lang="ts">
  import type { BrandingData } from '$lib/server/branding';
  import BottomBar from '$lib/components/BottomBar.svelte';
  import UserStatusBar from '$lib/components/UserStatusBar.svelte';
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  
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
      companyCategory: string | null;
      isImpersonation: boolean;
      originalAdminId: number | null;
    } | null;
  };

  // Branding data processing
  let appliedBranding = false;

  // Pages where bottom bar should be hidden
  const noBottomBarPages = ['/tool', '/consent', '/questionnaire', '/thankyou', '/branding-kit'];
  
  // Reactive check if current page should hide bottom bar
  $: hideBottomBar = noBottomBarPages.includes($page.url.pathname);

  onMount(() => {
    applyBranding();
  });

  // Reactive statement to re-apply branding when data changes
  $: if (data.brandingCss && typeof window !== 'undefined') {
    applyBranding();
  }

  function applyBranding() {
    // Apply branding CSS (but not for test page)
    // Note: branding-kit is in DEFAULT_PAGES so it gets default ReadyMedGo branding (green)
    if (typeof window !== 'undefined' && data.brandingCss && 
        !window.location.pathname.includes('/admin/branding-settings/test-page')) {
      // Remove any existing forced branding styles first
      const existingForced = document.querySelector('style[data-branding-forced="true"]');
      if (existingForced) {
        existingForced.remove();
      }
      
      // Apply the branding CSS immediately
      const style = document.createElement('style');
      style.textContent = data.brandingCss;
      style.setAttribute('data-branding-forced', 'true');
      document.head.appendChild(style);
      appliedBranding = true;
    }
  }
</script>

<svelte:head>
  {#if data.logoUrl}
    <link rel="preload" as="image" href={data.logoUrl} fetchpriority="high" />
  {/if}
</svelte:head>

<UserStatusBar userInfo={data.userInfo} />
<slot />
{#if !hideBottomBar}
  <BottomBar />
{/if}
