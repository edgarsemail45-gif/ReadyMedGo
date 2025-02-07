<script lang="ts">
  import { onMount } from 'svelte';
  import { slide } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';

  const BASE_URL = import.meta.env.VITE_API_URL ?? '';

  let isEmployee: boolean | null = null;

  interface HistoryRow {
    id: number;
    selected_drugs: string;
    timestamp: string; // ISO string from server
  }
  let historyRows: HistoryRow[] = [];

  interface Interaction {
    selected_drugs: string;
    level?: string;
    timestamp?: string; // ISO string
  }
  interface Employee {
    id: number;
    first_name: string;
    last_name: string;
    role: string;
    site: string;
    email: string;
    date_of_birth: string;            // ISO string
    most_recent_reaction_date?: string; // ISO string
    showInteractions?: boolean;
    interactions?: Interaction[];
  }
  let employees: Employee[] = [];

  let sortColumn: string | null = null;
  let sortAscending = true;

  // For the employer's search bar
  let searchTerm = '';

  /************************************************
   * Lifecycle
   ************************************************/
  onMount(async () => {
    try {
      const userRes = await fetch(`${BASE_URL}/api/user`, { credentials: 'include' });
      if (!userRes.ok) {
        const errData = await userRes.json();
        alert(errData.error || 'Not logged in');
        window.location.href = '/login';
        return;
      }
      const userData = await userRes.json();
      isEmployee = userData.is_employee;

      if (isEmployee) {
        await fetchHistory();
      } else {
        // If employer, fetch employees + interactions so status pill is up to date
        await fetchEmployeesAndAllInteractions();
      }
    } catch (err) {
      console.error('Error fetching user info:', err);
      alert('Failed to fetch user information');
      window.location.href = '/login';
    }
  });

  /**
   * Fetch employees. Then for each employee, fetch their interactions 
   * so we can calculate the pill status right away.
   */
  async function fetchEmployeesAndAllInteractions() {
    try {
      // 1) Fetch the employees list
      const res = await fetch(`${BASE_URL}/api/employees`, { credentials: 'include' });
      if (!res.ok) {
        const errorData = await res.json();
        alert(errorData.error || 'Failed to load employees');
        return;
      }
      const data: Employee[] = await res.json();

      // 2) For each employee, fetch interactions
      //    We'll do this in parallel with Promise.all (if not too many employees).
      const fetches = data.map(async (emp) => {
        try {
          const iRes = await fetch(`${BASE_URL}/api/employeeInteractions?empId=${emp.id}`, {
            credentials: 'include'
          });
          if (iRes.ok) {
            const iData: Interaction[] = await iRes.json();
            emp.interactions = iData;
          } else {
            // Not strictly necessary, but you might log or handle errors
            console.error('Interaction fetch failed for', emp.id);
          }
        } catch (err) {
          console.error('Error fetching interactions for', emp.id, err);
        }
      });

      // Wait for all interaction fetches to complete
      await Promise.all(fetches);

      employees = data;
    } catch (err) {
      console.error('Error fetching employees', err);
      alert('Server error fetching employees');
    }
  }

  /************************************************
   * Data Fetch for Employee role
   ************************************************/
  async function fetchHistory() {
    try {
      const res = await fetch(`${BASE_URL}/api/history`, { credentials: 'include' });
      if (!res.ok) {
        const errorData = await res.json();
        alert(errorData.error || 'Failed to load history');
        return;
      }
      const data = await res.json();
      historyRows = data; // keep ISO, format on display
    } catch (err) {
      console.error('Error fetching history:', err);
      alert('Server error fetching interaction history');
    }
  }

  /************************************************
   * Navigation / Logout
   ************************************************/
  function goToTool() {
    window.location.href = '/tool';
  }

  function handleLogout() {
    window.location.href = '/login';
  }

  /************************************************
   * Sorting
   ************************************************/
  function sortBy(column: string) {
    if (sortColumn === column) {
      sortAscending = !sortAscending;
    } else {
      sortColumn = column;
      sortAscending = true;
    }
    if (employees.length < 2) return;

    employees = [...employees].sort((a, b) => {
      let valA = '';
      let valB = '';

      switch (column) {
        case 'full_name':
          valA = a.first_name + ' ' + a.last_name;
          valB = b.first_name + ' ' + b.last_name;
          break;
        case 'role':
          valA = a.role;
          valB = b.role;
          break;
        case 'site':
          valA = a.site;
          valB = b.site;
          break;
        case 'email':
          valA = a.email;
          valB = b.email;
          break;
        case 'dob':
          valA = a.date_of_birth;
          valB = b.date_of_birth;
          break;
        case 'recent':
          valA = a.most_recent_reaction_date ?? '';
          valB = b.most_recent_reaction_date ?? '';
          break;
        default:
          return 0;
      }
      const res = String(valA).localeCompare(String(valB));
      return sortAscending ? res : -res;
    });
  }

  /************************************************
   * Utility: Format Dates for Display
   ************************************************/
  function formatDateTimeDDMMYYYY_HHMM(isoString?: string) {
    if (!isoString) return '';
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return ''; // invalid date fallback

    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    const hours = String(d.getHours()).padStart(2, '0');
    const mins = String(d.getMinutes()).padStart(2, '0');
    return `${day}-${month}-${year} ${hours}:${mins}`;
  }

  // For the interactions table:
  function formatInteractionDate(isoString?: string) {
    if (!isoString) return '';
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return '';
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    const hours = String(d.getHours()).padStart(2, '0');
    const mins = String(d.getMinutes()).padStart(2, '0');
    return `${day}-${month}-${year} ${hours}:${mins}`;
  }

  function formatDateDDMMYYYY(isoString?: string) {
    if (!isoString) return '';
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return '';
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}-${month}-${year}`;
  }

  /************************************************
   * Interaction Expand (fetched in onMount now)
   ************************************************/
  async function toggleInteractions(emp: Employee) {
    emp.showInteractions = !emp.showInteractions;
    // If you STILL want to lazy-fetch on open (and skip the up-front fetch):
    // you could do so here. But we've chosen to fetch all onMount in this example.
    employees = [...employees];
  }

  function isLastEmployee(emp: Employee, idx: number) {
    return idx === employees.length - 1;
  }

  // Returns the CSS class name based on the severity level.
  function getSeverityClass(level?: string): string {
    if (!level) return 'Unknown';
    if (level === 'Minor') return 'Minor';
    else if (level === 'Moderate') return 'Moderate';
    else if (level === 'Major') return 'Major';
    return 'Unknown';
  }

  // Convert severity strings to numeric priority.
  function severityPriority(level: string): number {
    switch (level) {
      case 'Major':
        return 3;
      case 'Moderate':
        return 2;
      case 'Minor':
        return 1;
      default:
        return 0; // Unknown
    }
  }

  /**
   * Determine the "Status" pill for an employee's most recent reaction date:
   */
  function getStatusForMostRecentDate(emp: Employee) {
    if (!emp.most_recent_reaction_date) {
      return null;
    }
    if (!emp.interactions || emp.interactions.length === 0) {
      return { cssClass: 'Minor', text: 'Fit for Duty' };
    }

    // Convert the employee's most_recent_reaction_date (ISO) to a numeric timestamp
    const empDateMs = new Date(emp.most_recent_reaction_date).getTime();
    if (isNaN(empDateMs)) {
      // If it's somehow invalid, treat as no date => no pill
      return null;
    }

    // Filter interactions that are within ±1 second of the employee's date/time
    const latest = emp.interactions.filter((itx) => {
      if (!itx.timestamp) return false;
      const itxMs = new Date(itx.timestamp).getTime();
      if (isNaN(itxMs)) return false;
      return Math.abs(empDateMs - itxMs) <= 1000;
    });

    if (latest.length === 0) {
      // No matches => default Fit for Duty
      return { cssClass: 'Minor', text: 'Fit for Duty' };
    }

    // Among the matching interactions, find the highest severity
    let maxPri = 0;
    let maxLevel = 'Minor';
    for (const itx of latest) {
      const lv = itx.level || 'Unknown';
      const p = severityPriority(lv);
      if (p > maxPri) {
        maxPri = p;
        maxLevel = lv;
      }
    }

    // Return status based on the highest severity
    if (maxLevel === 'Moderate') {
      return { cssClass: 'Moderate', text: 'No Safety Critical' };
    } else if (maxLevel === 'Major') {
      return { cssClass: 'Major', text: 'Unfit for Duty' };
    } else {
      return { cssClass: 'Minor', text: 'Fit for Duty' };
    }
  }

  // Utility for displaying drug pairs
  function drugA(itx: Interaction) {
    if (!itx.selected_drugs) return '';
    const splitted = itx.selected_drugs.split(',');
    return splitted[0] ? splitted[0].trim() : '';
  }
  function drugB(itx: Interaction) {
    if (!itx.selected_drugs) return '';
    const splitted = itx.selected_drugs.split(',');
    return splitted[1] ? splitted[1].trim() : '';
  }

  // Filter employees by searchTerm
  $: filteredEmployees = employees.filter((e) => {
    const fullName = `${e.first_name} ${e.last_name}`.toLowerCase();
    const emailLower = (e.email || '').toLowerCase();
    const roleLower = (e.role || '').toLowerCase();
    const siteLower = (e.site || '').toLowerCase();
    const search = searchTerm.toLowerCase();

    return (
      fullName.includes(search) ||
      emailLower.includes(search) ||
      roleLower.includes(search) ||
      siteLower.includes(search)
    );
  });
</script>

<!-- Top Bar -->
<div class="top-bar">
  <h2 class="logo" style="margin-top: 0px; font-size: 40px;">Dashboard</h2>
  <!-- Centered ReadyMedGo logo -->
  <div class="centered-logo">
    <div class="logo" style="margin-right: 90px">
      <span>Ready</span>Med<span>Go</span>
    </div>
  </div>
  <button class="logout-button" on:click={handleLogout}>Log Out</button>
</div>

<div class="content-container">
  {#if isEmployee === null}
    <p>Loading...</p>
  {:else if isEmployee}
    <!-- Employee View -->
    <div class="employee-panel">
      <button on:click={goToTool}>Go to D-D Interaction Tool</button>
      <h3>Your Past Interactions</h3>
      {#if historyRows.length > 0}
        <table class="employee-table">
          <thead>
            <tr>
              <th style="text-align: left;">ID</th>
              <th style="text-align: left;">Selected Drugs</th>
              <th style="text-align: left;">Timestamp</th>
            </tr>
          </thead>
          <tbody>
            {#each historyRows as row}
              <tr>
                <td>{row.id}</td>
                <td>{row.selected_drugs}</td>
                <!-- Format the ISO date for display -->
                <td>{formatDateTimeDDMMYYYY_HHMM(row.timestamp)}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      {:else}
        <p>No history found yet.</p>
      {/if}
    </div>
  {:else}
    <!-- Employer View -->
    <div class="employer-panel">
      <div class="table-header-bar">
        <input
          type="text"
          placeholder="Search employees..."
          bind:value={searchTerm}
          class="search-input"
        />
        <button
          class="new-referral-button"
          on:click={() => (window.location.href = '/referral')}
        >
          New Referral
        </button>
      </div>

      <table class="employer-table">
        <thead>
          <tr>
            <th on:click={() => sortBy('full_name')} class="sortable" style="text-align: left;">
              Full Name
              {#if sortColumn === 'full_name'}
                {sortAscending ? ' ▲' : ' ▼'}
              {/if}
            </th>
            <th on:click={() => sortBy('role')} class="sortable" style="text-align: left;">
              Role
              {#if sortColumn === 'role'}
                {sortAscending ? ' ▲' : ' ▼'}
              {/if}
            </th>
            <th on:click={() => sortBy('site')} class="sortable" style="text-align: left;">
              Site
              {#if sortColumn === 'site'}
                {sortAscending ? ' ▲' : ' ▼'}
              {/if}
            </th>
            <th on:click={() => sortBy('email')} class="sortable" style="text-align: left;">
              Email
              {#if sortColumn === 'email'}
                {sortAscending ? ' ▲' : ' ▼'}
              {/if}
            </th>
            <th on:click={() => sortBy('dob')} class="sortable" style="text-align: left;">
              Date of Birth
              {#if sortColumn === 'dob'}
                {sortAscending ? ' ▲' : ' ▼'}
              {/if}
            </th>
            <th on:click={() => sortBy('recent')} class="sortable" style="text-align: left;">
              Most Recent Reaction
              {#if sortColumn === 'recent'}
                {sortAscending ? ' ▲' : ' ▼'}
              {/if}
            </th>
            <th style="text-align: left;">Status</th>
            <th style="text-align: left;">View Results</th>
          </tr>
        </thead>

        <tbody>
          {#each filteredEmployees as emp, idx}
            <tr>
              <td>{emp.first_name} {emp.last_name}</td>
              <td>{emp.role}</td>
              <td>{emp.site}</td>
              <td>{emp.email}</td>
              <!-- Format the birth date on the fly -->
              <td>{formatDateDDMMYYYY(emp.date_of_birth)}</td>
              <!-- Format the reaction date on the fly -->
              <td>{formatDateTimeDDMMYYYY_HHMM(emp.most_recent_reaction_date)}</td>

              <!-- Status Column: Always visible now, because interactions are already loaded -->
              <td>
                {#if emp.most_recent_reaction_date}
                  {#if getStatusForMostRecentDate(emp) !== null}
                    <span class="severity-pill {getStatusForMostRecentDate(emp).cssClass}">
                      {getStatusForMostRecentDate(emp).text}
                    </span>
                  {/if}
                {/if}
              </td>

              <td>
                <button class="small-button" on:click={() => toggleInteractions(emp)}>
                  {emp.showInteractions ? 'Hide Results' : 'View Results'}
                </button>
              </td>
            </tr>

            {#if emp.showInteractions}
              <tr class="{isLastEmployee(emp, idx) ? 'last-dropdown' : ''}">
                <!-- Note colspan=8 to account for new column -->
                <td colspan="8" class="interaction-details">
                  <div
                    class="slide-container"
                    style="display: block;"
                    in:slide={{ duration: 600, easing: cubicOut }}
                    out:slide={{ duration: 600, easing: cubicOut }}
                  >
                    <div class="inner-slide">
                      {#if emp.interactions && emp.interactions.length > 0}
                        <table class="interaction-table no-bottom-border">
                          <thead>
                            <tr>
                              <th style="text-align: left;">Interaction</th>
                              <th style="text-align: left;">Severity</th>
                              <th style="text-align: left;">Interaction Date</th>
                            </tr>
                          </thead>
                          <tbody>
                            {#each emp.interactions as itx}
                              <tr>
                                <td>
                                  {#if itx.selected_drugs?.includes(',')}
                                    <div class="drug-pair">
                                      <span class="drug-name">{drugA(itx)}</span>
                                      <div class="stacked-arrows">
                                        <span class="arrow-top">→</span>
                                        <span class="arrow-bottom">←</span>
                                      </div>
                                      <span class="drug-name">{drugB(itx)}</span>
                                    </div>
                                  {:else}
                                    <span class="drug-name">{drugA(itx)}</span>
                                  {/if}
                                </td>
                                <td>
                                  <span class="severity-pill {getSeverityClass(itx.level)}">
                                    {itx.level}
                                  </span>
                                </td>
                                <!-- Format the interaction date on the fly -->
                                <td>{formatInteractionDate(itx.timestamp)}</td>
                              </tr>
                            {/each}
                          </tbody>
                        </table>
                      {:else if emp.interactions && emp.interactions.length === 0}
                        <p>No interactions found.</p>
                      {:else}
                        <p>Loading interactions...</p>
                      {/if}
                    </div>
                  </div>
                </td>
              </tr>
            {/if}
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</div>

<style>
  :global(html, body) {
    font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
  }

  .top-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 10px 25px;
    background-color: #06402B;
  }

  .logout-button {
    background-color: #4caf50;
    color: #ffffff;
    border: none;
    border-radius: 10px;
    padding: 8px 15px;
    cursor: pointer;
    text-transform: uppercase;
    font-weight: bold;
  }
  .logout-button:hover {
    background-color: #81c784;
  }
  .content-container {
    padding: 20px 40px;
  }

  /* Employer view styling */
  .employer-panel {}
  .table-header-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    width: 90%;
    margin: 0 auto 10px;
  }
  .employer-table {
    margin: 0 auto 20px auto;
    border-collapse: separate;
    border-spacing: 0;
    border-radius: 10px;
    width: 90%;
    background-color: rgba(255, 255, 255, 0.85);
    overflow: hidden;
  }
  .employer-table th,
  .employer-table td {
    color: #052b19;
    padding: 12px 16px;
    text-transform: none;
    font-weight: normal;
    transition: background-color 0.2s ease;
    text-align: left;
  }
  .employer-table th {
    font-weight: bold;
    background-color: #ddd;
    text-transform: uppercase;
    letter-spacing: 1px;
    font-size: 0.95rem;
  }
  .employer-table tbody tr {
    border-bottom: 1px solid #ddd;
  }
  .employer-table tbody tr:hover {
    background-color: #e0e0e0;
  }
  .interaction-details {
    border: 1px solid #ccc;
    padding: 10px;
    background-color: rgba(255, 255, 255, 0.9);
  }
  .last-dropdown td.interaction-details {
    border-bottom-left-radius: 10px;
    border-bottom-right-radius: 10px;
  }
  .slide-container {
    overflow: hidden;
    display: block;
  }
  .sortable {
    cursor: pointer;
    user-select: none;
  }
  .interaction-table {
    margin: 0;
    text-align: left;
    border-collapse: collapse;
    border: none;
    background-color: #fff;
    color: #000;
    width: auto;
  }
  .interaction-table th,
  .interaction-table td {
    padding: 8px 12px;
    border: none;
    text-align: left;
  }
  .interaction-table th:not(:last-child),
  .interaction-table td:not(:last-child) {
    border-right: 1px solid #ccc;
  }
  .severity-pill {
    display: inline-block;
    padding: 6px 12px;
    border-radius: 10px;
    font-size: 0.7rem;
    font-weight: bold;
    min-width: 30px;
    text-align: center;
    background-color: #777;
    color: #ffffff;
  }
  .severity-pill.Minor {
    background-color: #b1fab1;
    color: #105c0d;
  }
  .severity-pill.Moderate {
    background-color: #ffec80;
    color: #7a6800;
  }
  .severity-pill.Major {
    background-color: rgb(244, 123, 123);
    color: rgb(163, 0, 0);
  }
  .severity-pill.Unknown {
    background-color: #999999;
    color: #ffffff;
  }
  .stacked-arrows {
    display: flex;
    flex-direction: column;
    align-items: center;
  }
  .arrow-top {
    font-size: 1.2rem;
    line-height: 0.5;
    margin-bottom: 1px;
  }
  .arrow-bottom {
    font-size: 1.2rem;
    line-height: 0;
    padding: 0px 0px 5px 0px;
  }
  .drug-pair {
    display: flex;
    align-items: center;
  }
  .drug-name {
    color: #052b19;
    font-size: 1rem;
    margin: 0 4px;
  }
  .new-referral-button {
    background-color: #4caf50;
    color: #ffffff;
    border: none;
    border-radius: 10px;
    padding: 8px 16px;
    margin-bottom: 2.5px;
    font-size: 14px;
    cursor: pointer;
    font-weight: bold;
  }
  .new-referral-button:hover {
    background-color: #81c784;
  }
  .search-input {
    width: 200px;
    padding: 6px 9px;
    border-radius: 10px;
    border: 1px solid #ccc;
    font-size: 0.9rem;
  }
</style>
