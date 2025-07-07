<script>
    // Just two functions that route to /login for now
    function loginAsEmployer() {
      window.location.href = '/login';
    }
    function loginAsEmployee() {
      window.location.href = '/login';
    }
  </script>
  
  <div class="container">

  
    <button on:click={loginAsEmployer} class="pill-button">
      Login as Employer
    </button>
  
    <button on:click={loginAsEmployee} class="pill-button" style="margin-top: 20px;">
      Login as Employee
    </button>
  </div>