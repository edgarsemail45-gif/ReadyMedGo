<script>
  export let data;
  import { onMount } from 'svelte';

  // Debug: log the data received from layout
  onMount(() => {
    console.log('Test page - data from layout:', data);
    console.log('Test page - branding:', data.branding);
    console.log('Test page - brandingCss:', data.brandingCss);
  });
</script>

<!-- TOP BAR -->
<div class="top-bar">
  <div class="top-bar-left">
    <button class="button small" on:click={() => (window.location.href = '/admin/branding-settings')}>← Branding Config</button>
  </div>
  <div class="logo"><span>Ready</span>Med<span>Go</span></div>
  <div class="top-bar-right">
    <button class="button small" on:click={() => (window.location.href = '/login')}>Log Out</button>
  </div>
</div>
 <div class="content-container">
    <h2 class="typo-subtitle pb-5">Test Page</h2>
    
    <!-- Debug info -->
    <div style="margin-bottom: 2rem; padding: 1rem; background: #f5f5f5; border-radius: 4px;">
      <h3>Debug Information</h3>
      <p><strong>Branding Data:</strong></p>
      <pre style="background: white; padding: 1rem; border-radius: 4px; overflow-x: auto;">{JSON.stringify(data.branding, null, 2)}</pre>
      <p><strong>Branding CSS:</strong></p>
      <pre style="background: white; padding: 1rem; border-radius: 4px; overflow-x: auto; max-height: 200px; overflow-y: auto;">{data.brandingCss || 'No CSS'}</pre>
    </div>
    
<div style="padding:2rem">
  <h1 class="typo-title">Branding preview</h1>
  <p class="typo-body">Primary button</p>
  <button class="button">Example</button>
</div>
</div>