<!-- src/lib/components/BottomBar.svelte -->
<div class="bottom-bar">
  <div class="bottom-left">v2.1.5</div>
  <div class="bottom-right">
    <a href="#" class="bottom-link">CONNECT WITH US</a>
    <span style="margin: 0 10px;"></span>
    <a href="/terms" class="bottom-link">TERMS & CONDITIONS</a>
    <span style="margin: 0 10px;"></span>
    <a href="/release-notes" class="bottom-link">RELEASE NOTES</a>
  </div>
</div>

<style>
  /* Mobile adjustments for bottom bar */
  @media (max-width: 768px) {
    .bottom-bar {
      flex-direction: column;
      padding: 0.75rem 0.5rem;
      gap: 0.5rem;
      min-height: auto;
      text-align: center;
    }

    .bottom-left {
      width: 100%;
      text-align: center;
      font-size: 12px;
    }

    .bottom-right {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      width: 100%;
      align-items: center;
    }

    .bottom-right span {
      display: none;
    }

    .bottom-link {
      font-size: 11px;
      white-space: nowrap;
    }
  }

  @media (max-width: 480px) {
    .bottom-bar {
      padding: 0.5rem 0.25rem;
    }

    .bottom-left {
      font-size: 11px;
    }

    .bottom-link {
      font-size: 10px;
    }
  }
</style>