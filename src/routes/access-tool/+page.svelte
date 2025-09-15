<script>
    // Just two functions that route to /login for now
    function loginAsReferrer() {
      window.location.href = '/login';
    }
    function loginAsReferral() {
      window.location.href = '/login';
    }
  </script>
  
  <div class="container">

  
    <button on:click={loginAsReferrer} class="pill-button">
      Login as Referrer
    </button>
  
    <button on:click={loginAsReferral} class="pill-button" style="margin-top: 20px;">
      Login as Referral
    </button>
  </div>