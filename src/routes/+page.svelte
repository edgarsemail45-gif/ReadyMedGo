<script lang="ts">
  import { onMount } from 'svelte';
  import { slide } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';

  // Base API URL and user role indicator
  const BASE_URL = import.meta.env.VITE_API_URL ?? '';
  let isEmployee: boolean | null = null;

  // Renamed login functions
  function loginAsPortal() {
    window.location.href = '/login'; // Adjust URL if needed
  }
  function loginAsAdmin() {
    window.location.href = '/login'; // Adjust URL if needed
  }

  // New functions for top bar navigation
  function goToWhoAreWe() {
    window.location.href = '/who-are-we';
  }
  function goToContactUs() {
    window.location.href = '/contact-us';
  }
  function goToTool() {
    window.location.href = '/tool';
  }

  onMount(() => {
    // Any initialization code can go here.
  });
</script>

<!-- Top Bar (Header) -->
<div class="top-bar">
  <!-- "Who Are We?" button on the left -->
  <button class="who-button" on:click={goToWhoAreWe}>Who Are We?</button>

  <!-- Centered logo: absolutely positioned so it's centered relative to the page -->
  <div class="centered-logo">
    <div class="logo">
      <span>Ready</span>Med<span>Go</span>
    </div>
  </div>

  <!-- Right-side buttons -->
  <div class="top-right-buttons">
    <button class="contact-button" on:click={goToContactUs}>Contact Us</button>
    <button class="access-tool" on:click={goToTool}>Access Tool</button>
  </div>
</div>

<!-- Container for the two login buttons (stacked vertically) -->
<div class="buttons-container">
  <button on:click={loginAsPortal} class="pill-button">
    Portal Login
  </button>

  <button on:click={loginAsAdmin} class="pill-button">
    Administrator Login
  </button>
</div>

<!-- Bottom Bar with filler information -->
<div class="bottom-bar">
  <div class="bottom-left">© READYMEDGO PTY LTD 2025</div>
  <div class="bottom-right">
    <a href="#">CONNECT WITH US</a>
  </div>
</div>

<style>
  /* Top Bar styles */
  .top-bar {
    position: relative; /* Establish positioning context for absolutely positioned elements */
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 20px 25px;
    background-color: #06402B;
  }
  .who-button {
    background-color: #4caf50;
    color: #ffffff;
    border: none;
    border-radius: 10px;
    padding: 8px 15px;
    cursor: pointer;
    text-transform: uppercase;
    font-weight: bold;
  }
  .who-button:hover {
    background-color: #81c784;
  }
  .contact-button,
  .access-tool {
    background-color: #4caf50;
    color: #ffffff;
    border: none;
    border-radius: 10px;
    padding: 8px 15px;
    cursor: pointer;
    text-transform: uppercase;
    font-weight: bold;
  }
  .contact-button:hover,
  .access-tool:hover {
    background-color: #81c784;
  }
  /* Centered logo styling: absolutely positioned in the center of the top bar */
  .centered-logo {
    position: absolute;
    left: 50%;
    transform: translateX(-50%);
  }
  .centered-logo .logo {
    font-size: 50px;
    margin-top: 0;
  }
  /* Right-side buttons container */
  .top-right-buttons {
    display: flex;
    gap: 10px;
  }

  /* Pill button styles for login buttons */
  .pill-button {
    border-radius: 9999px;
    padding: 10px 20px;
    background-color: #4caf50;
    color: #ffffff;
    border: none;
    cursor: pointer;
    font-weight: bold;
    width: 250px; /* Optional fixed width */
  }
  .pill-button:hover {
    background-color: #81c784;
  }

  /* Buttons container - centers the buttons vertically and horizontally and stacks them */
  .buttons-container {
    display: flex;
    flex-direction: column; /* Stack buttons vertically */
    justify-content: center;
    align-items: center;
    height: 80vh; /* Adjust height as needed */
    gap: 20px; /* Space between buttons */
  }

  /* Bottom Bar styles */
  .bottom-bar {
    position: fixed;
    bottom: 0;
    left: 0;
    right: 0;
    padding: 10px 25px;
    background-color: #06402B;
    color: #ffffff;
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 14px;
    font-family: Arial, sans-serif;
  }
  .bottom-bar a {
    color: #ffffff;
    text-decoration: none;
  }
  .bottom-bar a:hover {
    text-decoration: underline;
  }
</style>
