<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { workerBrandingStore } from '$lib/stores/brandingStore';
  
  export let accessCode: string | null = null;
  export let baseUrl: string = '';
  
  let unsubscribe: () => void;
  let styleElement: HTMLStyleElement | null = null;
  
  onMount(() => {
    // Subscribe to branding store changes
    unsubscribe = workerBrandingStore.subscribe((state) => {
      if (state.css && !styleElement) {
        // Create style element and inject CSS
        styleElement = document.createElement('style');
        styleElement.id = 'worker-branding-css';
        styleElement.textContent = state.css;
        document.head.appendChild(styleElement);
      } else if (!state.css && styleElement) {
        // Remove style element if no branding
        styleElement.remove();
        styleElement = null;
      }
    });
    
    // Fetch branding if we have an access code
    if (accessCode && baseUrl) {
      workerBrandingStore.fetchWorkerBranding(accessCode, baseUrl);
    }
  });
  
  onDestroy(() => {
    if (unsubscribe) unsubscribe();
    if (styleElement) styleElement.remove();
  });
  
  // Watch for access code changes
  $:     if (accessCode && baseUrl) {
      workerBrandingStore.fetchWorkerBranding(accessCode, baseUrl);
    } else if (!accessCode) {
    workerBrandingStore.clear();
  }
</script>

<!-- This component doesn't render anything visible, it just manages branding -->
<div style="display: none;"></div>
