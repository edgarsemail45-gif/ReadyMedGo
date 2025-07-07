<script lang="ts">
  import { onMount } from 'svelte';
  import { slide } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import BottomBar from '$lib/components/BottomBar.svelte';

  const BASE_URL = import.meta.env.VITE_API_URL ?? '';

  let isEmployee: boolean | null = null;

  interface HistoryRow {
    id: number;
    selected_drugs: string;
    timestamp: string;
    phase_status?: string;
  }
  let historyRows: HistoryRow[] = [];
  let accessCode = '';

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
  date_of_birth: string;
  last_use_date?: string;
  showInteractions?: boolean;
  interactions?: Interaction[];
  generatedReports?: string[];
  phase_status?: string;
  uses?: number; 
  token?: string;
  can_submit?: boolean;
  access_code?: string;
}


  let employees: Employee[] = [];
  let generatedReports: string[] = [];
  let sortColumn: string | null = null;
  let sortAscending = true;
  let searchTerm = '';


  /************************************************
   * Lifecycle
   ************************************************/

   onMount(loadAccessCode);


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
      await fetchEmployeesAndAllInteractions();
      await fetchGeneratedReports(); // <-- add this
    }
  } catch (err) {
    console.error('Error fetching user info:', err);
    alert('Failed to fetch user information');
    window.location.href = '/login';
  }
});

async function resetUses(token: string) {
  const confirmReset = confirm('Are you sure you want to reset this referral\'s submission limit?');
  if (!confirmReset) return;

  const res = await fetch(`${BASE_URL}/api/reactivateReferral`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token })
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    alert(err.error || 'Error resetting uses');
    return;
  }

  alert('Submission access has been reset.');
  await fetchEmployeesAndAllInteractions(); // or whatever your refresh method is

  await fetchGeneratedReports();
}

async function loadAccessCode() {
  try {
    const res = await fetch(`${BASE_URL}/api/me`, {
      credentials: 'include'
    });
    const text = await res.text();
    console.log('RAW response from /api/me:', text);

    const data = JSON.parse(text);
    console.log('Parsed data:', data);

    accessCode = data.client_access_code;
  } catch (err) {
    console.error('Failed to fetch access code:', err);
  }
}

  function copyAccessCode() {
    navigator.clipboard.writeText(accessCode);
  }


async function fetchGeneratedReports() {
  try {
    const fetches = employees.map(async (emp) => {
      const res = await fetch(`${BASE_URL}/api/referralReports?referralId=${emp.id}`, { credentials: 'include' });
      if (res.ok) {
        const files = await res.json();
        emp.generatedReports = files; // add to each employee
      }
    });
    await Promise.all(fetches);
    employees = [...employees]; // trigger reactivity
  } catch (err) {
    console.error('Error fetching referral reports:', err);
  }
}

  async function sendReferralLink(emp: Employee) {
  try {
    const res = await fetch(`${BASE_URL}/api/resendReferralLink`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ referralId: emp.id })
    });

    if (res.ok) {
      alert(`Referral link sent to ${emp.email}`);
    } else {
      const errorData = await res.json();
      alert(errorData.error || 'Failed to send referral link');
    }
  } catch (err) {
    console.error('Error sending referral link:', err);
    alert('Server error while sending link');
  }
}


/**
 * Fetch employees. Then for each employee, fetch their interactions 
 * and phase status so we can calculate the pill status right away.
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

    // 2) For each employee, fetch interactions and phase status
    const fetches = data.map(async (emp) => {
      try {
        const [iRes, sRes] = await Promise.all([
          fetch(`${BASE_URL}/api/employeeInteractions?empId=${emp.id}`, { credentials: 'include' }),
          fetch(`${BASE_URL}/api/employeeStatus?empId=${emp.id}`, { credentials: 'include' })
        ]);

        if (iRes.ok) {
          const iData: Interaction[] = await iRes.json();
          emp.interactions = iData;
        } else {
          console.error('Interaction fetch failed for', emp.id);
        }

        if (sRes.ok) {
          const statusData = await sRes.json();
          emp.phase_status = statusData.phase_status || '';
        } else {
          console.error('Status fetch failed for', emp.id);
        }
      } catch (err) {
        console.error('Error fetching data for employee', emp.id, err);
      }
    });

    // Wait for all fetches to complete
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
      switch (column) {
        case 'full_name': {
          const valA = a.first_name + ' ' + a.last_name;
          const valB = b.first_name + ' ' + b.last_name;
          const res = valA.localeCompare(valB);
          return sortAscending ? res : -res;
        }
        case 'role': {
          const res = a.role.localeCompare(b.role);
          return sortAscending ? res : -res;
        }
        case 'site': {
          const res = a.site.localeCompare(b.site);
          return sortAscending ? res : -res;
        }
        case 'email': {
          const res = a.email.localeCompare(b.email);
          return sortAscending ? res : -res;
        }
        case 'dob': {
          const res = a.date_of_birth.localeCompare(b.date_of_birth);
          return sortAscending ? res : -res;
        }
        case 'recent': {
          const valA = a.last_use_date ?? '';
          const valB = b.last_use_date ?? '';
          const res = valA.localeCompare(valB);
          return sortAscending ? res : -res;
        }
        case 'status': {
          // Compare numeric priorities (Minor=1, Moderate=2, Major=3)
          const pA = getStatusPriority(a);
          const pB = getStatusPriority(b);
          return sortAscending ? pA - pB : pB - pA;
        }
        default:
          return 0;
      }
    });
  }

  // Helper: get numeric priority for status
  function getStatusPriority(emp: Employee): number {
    const statusObj = getStatusForMostRecentDate(emp);
    if (!statusObj) return 0; // no reaction => lowest
    switch (statusObj.cssClass) {
      case 'Minor':     return 1;
      case 'Moderate':  return 2;
      case 'Major':     return 3;
      default:          return 0;
    }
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
   * Interaction Expand
   ************************************************/
  async function toggleInteractions(emp: Employee) {
    emp.showInteractions = !emp.showInteractions;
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
      case 'Major':     return 3;
      case 'Moderate':  return 2;
      case 'Minor':     return 1;
      default:          return 0; // Unknown
    }
  }

  /**
   * Determine the "Status" pill for an employee's most recent reaction date:
   */
  function getStatusForMostRecentDate(emp: Employee) {
    if (!emp.last_use_date) {
      return null;
    }
    if (!emp.interactions || emp.interactions.length === 0) {
      return { cssClass: 'Minor', text: '✓' };
    }

    const empDateMs = new Date(emp.last_use_date).getTime();
    if (isNaN(empDateMs)) {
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
      return { cssClass: 'Minor', text: '✓' };
    }

    // Among these interactions, find the highest severity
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

    if (maxLevel === 'Moderate') {
      return { cssClass: 'Moderate', text: '—' };
    } else if (maxLevel === 'Major') {
      return { cssClass: 'Major', text: '✕' };
    } else {
      return { cssClass: 'Minor', text: '✓' };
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
  <div class="logo centered"><span>Ready</span>Med<span>Go</span></div>

  {#if accessCode}
    <div class="access-code-bar">
     <span class="typo-body">Code: <strong>{accessCode}</strong></span>

      <button class="button" on:click={copyAccessCode}>Copy</button>
    </div>
  {/if}

  <button class="button" on:click={handleLogout}>Log Out</button>
</div>

<div class="content-container">
  
    <div class="employer-panel">
      <div class="table-header-bar">
        <input
          type="text"
          class="input-base search-input typo-body"
          placeholder="Search employees..."
          bind:value={searchTerm}
        />
        <button
          class="button new-referral-button"
          on:click={() => (window.location.href = '/referral')}
        >
          New Referral
        </button>
      </div>

      <table class="employer-table">
        <thead>
          <tr>
            <th></th>
            <th on:click={() => sortBy('full_name')} class="sortable typo-body">Full Name {#if sortColumn === 'full_name'}{sortAscending ? ' ▲' : ' ▼'}{/if}</th>
            <th on:click={() => sortBy('role')} class="sortable typo-body">Role {#if sortColumn === 'role'}{sortAscending ? ' ▲' : ' ▼'}{/if}</th>
            <th on:click={() => sortBy('site')} class="sortable typo-body">Site {#if sortColumn === 'site'}{sortAscending ? ' ▲' : ' ▼'}{/if}</th>
            <th on:click={() => sortBy('email')} class="sortable typo-body">Email {#if sortColumn === 'email'}{sortAscending ? ' ▲' : ' ▼'}{/if}</th>
            <th on:click={() => sortBy('dob')} class="sortable typo-body">Date of Birth {#if sortColumn === 'dob'}{sortAscending ? ' ▲' : ' ▼'}{/if}</th>
            <th on:click={() => sortBy('recent')} class="sortable typo-body">Last Use Date {#if sortColumn === 'recent'}{sortAscending ? ' ▲' : ' ▼'}{/if}</th>
            <th on:click={() => sortBy('status')} class="sortable typo-body">Status {#if sortColumn === 'status'}{sortAscending ? ' ▲' : ' ▼'}{/if}</th>
            <th class="typo-body">Phase Status</th>
            <th></th>
            <th></th>
            <th class="typo-body">Access Code</th>
            <th class="typo-body">View Report</th>
          </tr>
        </thead>

        <tbody>
          {#each filteredEmployees as emp, idx}
            <tr>
              <td>
                {#if emp.can_submit}
                  <span style="color: green; font-size: 2em; text-shadow: 0 0 8px limegreen;">●</span>
                {:else}
                  <span style="color: red; font-size: 2em; text-shadow: 0 0 8px crimson;">●</span>
                {/if}
              </td>
              <td class="typo-body">{emp.first_name} {emp.last_name}</td>
              <td class="typo-body">{emp.role}</td>
              <td class="typo-body">{emp.site}</td>
              <td class="typo-body">{emp.email}</td>
              <td class="typo-body">{formatDateDDMMYYYY(emp.date_of_birth)}</td>
              <td class="typo-body">{formatDateTimeDDMMYYYY_HHMM(emp.last_use_date)}</td>
              <td>
                {#if emp.last_use_date && getStatusForMostRecentDate(emp)}
                  <span class="severity-pill {getStatusForMostRecentDate(emp).cssClass} typo-body">
                    {getStatusForMostRecentDate(emp).text}
                  </span>
                {/if}
              </td>
              <td class="typo-body">{emp.phase_status || '—'}</td>
              <td><button class="button" on:click={() => resetUses(emp.token)}>Reset</button></td>
              <td><button class="button" on:click={() => sendReferralLink(emp)}>Send Link</button></td>
              <td class="typo-body">{emp.access_code || '—'}</td>
              <td>
                {#if emp.generatedReports && emp.generatedReports.length > 0}
                  <a
                    href={`${BASE_URL}/reports/generated/${emp.generatedReports[0]}`}
                    target="_blank"
                    rel="noopener"
                    class="button"
                  >
                    View
                  </a>
                {:else}
                  <span class="typo-body" style="color: #777;">—</span>
                {/if}
              </td>
            </tr>

            {#if emp.showInteractions}
              <tr class="{isLastEmployee(emp, idx) ? 'last-dropdown' : ''}">
                <td colspan="14" class="interaction-details">
                  <div
                    class="slide-container"
                    in:slide={{ duration: 600, easing: cubicOut }}
                    out:slide={{ duration: 600, easing: cubicOut }}
                  >
                    <div class="inner-slide">
                      {#if emp.interactions && emp.interactions.length > 0}
                        <table class="interaction-table no-bottom-border">
                          <thead>
                            <tr>
                              <th class="typo-body">Interaction</th>
                              <th class="typo-body">Severity</th>
                              <th class="typo-body">Interaction Date</th>
                            </tr>
                          </thead>
                          <tbody>
                            {#each emp.interactions as itx}
                              <tr>
                                <td class="typo-body">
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
                                <td class="typo-body">{formatInteractionDate(itx.timestamp)}</td>
                              </tr>
                            {/each}
                          </tbody>
                        </table>
                      {:else if emp.interactions && emp.interactions.length === 0}
                        <p class="typo-body">No interactions found.</p>
                      {:else}
                        <p class="typo-body">Loading interactions...</p>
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
</div>

<BottomBar />

