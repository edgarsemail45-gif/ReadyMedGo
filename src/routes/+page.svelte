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
  
  <!-- 
    Add any CSS classes (e.g., .pill-button) in your global CSS:
    .pill-button {
      border-radius: 9999px;
      padding: 10px 20px;
      /* etc. */
    }
  -->
  