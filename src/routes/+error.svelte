<script lang="ts">
  import { page } from '$app/stores';
  
  $: status = $page.status;
  $: message = $page.error?.message || 'Something went wrong';
  
  // Determine if this is an access denied error
  $: isAccessDenied = status === 403 || message.toLowerCase().includes('access denied') || 
                      message.toLowerCase().includes('permission') || 
                      message.toLowerCase().includes('not logged in');
  
  // Get appropriate title and message
  $: title = isAccessDenied ? 'Access Denied' : `Error ${status}`;
  $: displayMessage = isAccessDenied ? 'You do not have permission to view this page.' : message;
</script>

<div class="form-screen">
  <div class="card form-card">
    <h2 class="typo-subtitle">{title}</h2>
    <p class="typo-body">
      {displayMessage}
    </p>
    
    {#if isAccessDenied}
      <div style="margin-top: 1rem;">
        <a href="/" class="button">Return to Home</a>
      </div>
    {/if}
  </div>
</div>
