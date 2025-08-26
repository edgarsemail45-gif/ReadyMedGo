<script lang="ts">
  import { onMount } from 'svelte';
  import { fade, fly } from 'svelte/transition';
  
  export let message = 'Processing your request...';
  export let showProgress = true;
  export let progressValue = 0;
  export let progressMax = 100;
  export let estimatedTime = 30; // seconds
  
  let dots = '';
  let progressInterval: number;
  let timeElapsed = 0;
  
  onMount(() => {
    // Animate dots
    const dotInterval = setInterval(() => {
      dots = dots.length >= 3 ? '' : dots + '.';
    }, 500);
    
    // Simulate progress if showProgress is true
    if (showProgress) {
      progressInterval = setInterval(() => {
        timeElapsed += 0.5;
        progressValue = Math.min((timeElapsed / estimatedTime) * 100, 95); // Cap at 95% until completion
      }, 500);
    }
    
    return () => {
      clearInterval(dotInterval);
      if (progressInterval) clearInterval(progressInterval);
    };
  });
  
  function formatTime(seconds: number): string {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }
</script>

<div class="loading-overlay" in:fade out:fade>
  <div class="loading-content" in:fly={{ y: 20, duration: 300 }}>
    <div class="loading-spinner">
      <div class="spinner-ring"></div>
      <div class="spinner-ring"></div>
      <div class="spinner-ring"></div>
    </div>
    
    <h3 class="loading-title">{message}{dots}</h3>
    
    {#if showProgress}
      <div class="progress-container">
        <div class="progress-bar">
          <div class="progress-fill" style="width: {progressValue}%"></div>
        </div>
        <div class="progress-text">
          <span>Estimated time: {formatTime(Math.max(0, estimatedTime - timeElapsed))}</span>
          <span>{Math.round(progressValue)}%</span>
        </div>
      </div>
    {/if}
    
    <div class="loading-tips">
      <p>💡 This process typically takes 25-30 seconds</p>
      <p>📧 Your report will be sent via email when complete</p>
      <p>⏳ Please don't close this window</p>
    </div>
  </div>
</div>

<style>
  .loading-overlay {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0, 0, 0, 0.8);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 9999;
    backdrop-filter: blur(4px);
  }
  
  .loading-content {
    background: white;
    padding: 2rem;
    border-radius: 12px;
    text-align: center;
    max-width: 400px;
    box-shadow: 0 20px 40px rgba(0, 0, 0, 0.3);
  }
  
  .loading-spinner {
    position: relative;
    width: 80px;
    height: 80px;
    margin: 0 auto 1.5rem;
  }
  
  .spinner-ring {
    position: absolute;
    width: 100%;
    height: 100%;
    border: 4px solid transparent;
    border-top: 4px solid var(--color-primary, #007bff);
    border-radius: 50%;
    animation: spin 1.2s linear infinite;
  }
  
  .spinner-ring:nth-child(2) {
    width: 70%;
    height: 70%;
    top: 15%;
    left: 15%;
    border-top-color: var(--color-primary-hover, #0056b3);
    animation-delay: -0.4s;
  }
  
  .spinner-ring:nth-child(3) {
    width: 40%;
    height: 40%;
    top: 30%;
    left: 30%;
    border-top-color: var(--color-primary-light, #66b3ff);
    animation-delay: -0.8s;
  }
  
  @keyframes spin {
    0% { transform: rotate(0deg); }
    100% { transform: rotate(360deg); }
  }
  
  .loading-title {
    font-size: 1.25rem;
    margin: 0 0 1.5rem;
    color: var(--color-black, #333);
    font-weight: 600;
  }
  
  .progress-container {
    margin: 1.5rem 0;
  }
  
  .progress-bar {
    width: 100%;
    height: 8px;
    background: #e9ecef;
    border-radius: 4px;
    overflow: hidden;
    margin-bottom: 0.5rem;
  }
  
  .progress-fill {
    height: 100%;
    background: linear-gradient(90deg, var(--color-primary, #007bff), var(--color-primary-hover, #0056b3));
    border-radius: 4px;
    transition: width 0.5s ease;
    position: relative;
  }
  
  .progress-fill::after {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.3), transparent);
    animation: shimmer 2s infinite;
  }
  
  @keyframes shimmer {
    0% { transform: translateX(-100%); }
    100% { transform: translateX(100%); }
  }
  
  .progress-text {
    display: flex;
    justify-content: space-between;
    font-size: 0.875rem;
    color: var(--color-text-muted, #6c757d);
  }
  
  .loading-tips {
    margin-top: 1.5rem;
    text-align: left;
  }
  
  .loading-tips p {
    margin: 0.5rem 0;
    font-size: 0.875rem;
    color: var(--color-text-muted, #6c757d);
    line-height: 1.4;
  }
</style>
