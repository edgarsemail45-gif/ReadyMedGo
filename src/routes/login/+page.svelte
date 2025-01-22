<script>
  import '/src/styles/style.css';

  const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

  let username = '';
  let password = '';

  async function handleLogin() {
    if (username && password) {
      try {
        const res = await fetch(`${BASE_URL}/api/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ username, password })
        });
        const data = await res.json();
        if (!res.ok) {
          alert(data.error || 'Login failed');
        } else {
          alert('Login successful');
          window.location.href = '/dashboard';
        }
      } catch (err) {
        console.error(err);
        alert('Server error logging in');
      }
    } else {
      alert('Please enter a username and password');
    }
  }

  function goToCreateAccount() {
    window.location.href = '/createaccount';
  }
</script>

<div class="container">
  <h1 class="logo">Login</h1>

  <form on:submit|preventDefault={handleLogin}>
    <div class="form-group">
      <label for="username">Username:</label>
      <input
        id="username"
        bind:value={username}
        placeholder="Enter username"
        type="text"
      />
    </div>

    <div class="form-group">
      <label for="password">Password:</label>
      <input
        id="password"
        type="password"
        bind:value={password}
        placeholder="Enter password"
      />
    </div>

    <button type="submit">Login</button>
  </form>

  <button on:click={goToCreateAccount} style="margin-top: 15px;">
    Create Account
  </button>
</div>
