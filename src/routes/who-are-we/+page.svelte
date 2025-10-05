<script lang="ts">
  import BottomBar from '$lib/components/BottomBar.svelte';
  // No script needed for now
   function goToHome() {
    window.location.href = '/';
  }
</script>

<div class="form-screen">
  <div class="top-bar">
  <div class="top-bar-left">
    <button class="button" on:click={goToHome}>← Home</button>
  </div>

  <div class="logo">
    <img src="/logo.svg" alt="ReadyMedGo" class="logo-image" />
  </div>
</div>
  <div class="card form-card">
    <p class="typo-body">
      ReadyMedGo is an independent, clinician-informed platform designed to support employers in making fast, fair, and medically guided decisions about fitness for duty.
      <br /><br />
      We provide a secure, automated assessment tool that evaluates the potential impact of medications on workplace safety.
      <br /><br />
      Our approach combines pharmaceutical risk data with self-reported symptoms to generate personalised reports, helping organisations uphold safety, consistency, and care in their workforce management practices.
    </p>
  </div>
</div>
<BottomBar />