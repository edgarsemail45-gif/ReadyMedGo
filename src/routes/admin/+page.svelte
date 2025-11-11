<script lang="ts">
  import { onMount } from 'svelte';
  import { fade, fly, scale } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import ProfileDropdown from '$lib/components/ProfileDropdown.svelte';


let showConfirmCompany = false;
let showConfirmUser = false;
let companyToDelete = '';
let userToDeleteId: number | null = null;
let companySearchTerm = '';
let userSearchTerm = '';
let editingId: number | null = null;
let editBuffer: any = {};
let activeActionUser: any = null;
let showMoreMenu = false; // Add state for dropdown menu
let companySearch = '';
let companySuggestions: string[] = [];

// Sites state
let sites: any[] = [];
let siteSearchTerm = '';
let showCreateSiteModal = false;
let activeSite: any = null;
let editingSite: any = null;
let editSiteBuffer: any = {};

// Separate sorting state for each table
let companySortColumn = '';
let companySortAscending = true;
let siteSortColumn = '';
let siteSortAscending = true;
let userSortColumn = '';
let userSortAscending = true;

// Modal state for company editing
let showCompanyModal = false;
let companyModalSearch = '';
let companyModalSuggestions: string[] = [];
let editingUserForCompany: any = null;

  // Modal states for password reset
  let showPasswordResetModal = false;
  let passwordResetEmail = '';
  let passwordResetMessage = '';

  // Alert modal state
  let showAlertModal = false;
  let alertMessage = '';

  // Branding confirmation modal state
  let showBrandingConfirmModal = false;
  let pendingUserData: any = null;

  // Loading states for buttons
  let isSavingUser = false;
  let isUpdatingCompany = false;
  let isUpdatingSite = false;
  let isCreatingSite = false;
  let isDeletingCompany = false;
  let isDeletingUser = false;
  let isDeletingSite = false;
  let isResettingPassword = false;


  const BASE_URL = import.meta.env.VITE_API_URL ?? '';

  export let data;
  let user = data.user;
  interface CompanyRow { 
    company: string; 
    company_id: number; 
    usage: number; 
    user_count: number; 
    worker_count: number; 
    created_at: string | null; 
    parent_company_id: number | null; 
    parent_company_name: string | null;
    access_code: string;
    category: string;
    approval_required_for_retest: boolean;
    approval_required_for_consult: boolean;
    send_report_to_worker: boolean;
  }
  let companies: CompanyRow[] = [];
  let providerClients: string[] = [];
  let allUsers: any[] = [];
  let activeCompany: CompanyRow | null = null;
  let showEditCompanyModal = false;
  let editCompanyName = '';
  let companyOldNameForEdit = '';
  let editCompanyParentId: number | null = null;
  let editCompanyParentSearch = '';
  let editCompanyParentSuggestions: string[] = [];
  let editCompanyApprovalRequired = false;
  let editCompanyConsultApprovalRequired = false;
  let editCompanySendReportToWorker = false;
  let editCompanyAccessCodePrefix = '';

  // Filter state
  let showCompanyFilterModal = false;
  let showSiteFilterModal = false;
  let showUserFilterModal = false;
  
  // Company filters
  let companyFilters = {
    company: '',
    access_code: '',
    category: '',
    usage_min: '',
    usage_max: '',
    user_count_min: '',
    user_count_max: '',
    worker_count_min: '',
    worker_count_max: '',
    created_at_from: '',
    created_at_to: '',
    parent_company: ''
  };
  
  // Site filters
  let siteFilters = {
    name: '',
    company: '',
    address: '',
    city: '',
    state: '',
    is_active: ''
  };
  
  // User filters
  let userFilters = {
    first_name: '',
    last_name: '',
    username: '',
    date_of_birth_from: '',
    date_of_birth_to: '',
    role: '',
    site: '',
    company: '',
    email: '',
    two_factor_enabled: '',
    is_approver: '',
    notify_of_approvals: ''
  };

  // Filtered data
  let filteredCompanies: CompanyRow[] = [];
  let filteredSites: any[] = [];
  let filteredUsers: any[] = [];

  // Add these functions after the existing functions (around line 700, before the onMount)

  // Add search filtering functions
  function filterCompanies() {
    if (!companySearchTerm.trim()) {
      filteredCompanies = [...companies];
    } else {
      const search = companySearchTerm.toLowerCase();
      filteredCompanies = companies.filter(comp => 
        comp.company.toLowerCase().includes(search) ||
        (comp.access_code && comp.access_code.toLowerCase().includes(search)) ||
        (comp.category && comp.category.toLowerCase().includes(search)) ||
        (comp.parent_company_name && comp.parent_company_name.toLowerCase().includes(search))
      );
    }
  }

  function filterSites() {
    if (!siteSearchTerm.trim()) {
      filteredSites = [...sites];
    } else {
      const search = siteSearchTerm.toLowerCase();
      filteredSites = sites.filter(site => 
        site.name.toLowerCase().includes(search) ||
        site.client_name.toLowerCase().includes(search) ||
        (site.address && site.address.toLowerCase().includes(search)) ||
        (site.city && site.city.toLowerCase().includes(search)) ||
        (site.state && site.state.toLowerCase().includes(search))
      );
    }
  }

  function filterUsers() {
    if (!userSearchTerm.trim()) {
      filteredUsers = [...allUsers];
    } else {
      const search = userSearchTerm.toLowerCase();
      filteredUsers = allUsers.filter(user => {
        const first = (user.first_name || '').toLowerCase();
        const last = (user.last_name || '').toLowerCase();
        const username = (user.username || '').toLowerCase();
        const role = (user.role || '').toLowerCase();
        const company = (user.company || '').toLowerCase();
        const email = (user.email || '').toLowerCase();
        const site = (user.site || '').toLowerCase();
        return (
          first.includes(search) ||
          last.includes(search) ||
          username.includes(search) ||
          role.includes(search) ||
          company.includes(search) ||
          email.includes(search) ||
          site.includes(search)
        );
      });
    }
  }

  onMount(async () => {
    await fetchCompanies();
    await fetchAllUsers();
    await fetchSites();
    
    // Companies are now filtered by the backend API, no frontend filtering needed

    // Filter users based on user role
    if (user.category === 'admin' && user.company_category === 'platform') {
      // Platform Admin: can see all users (including platform users)
      // No filtering needed
    } else if (user.category === 'admin' && user.company_category === 'provider') {
      // Provider Admin: can see their own provider company users + client company users
      // Filter out platform users but keep provider and client users
      allUsers = allUsers.filter(u => u.company_category !== 'platform');
    } else if (user.category === 'provider') {
      // Provider: can see their own provider company users + client company users
      // Filter out platform users but keep provider and client users
      allUsers = allUsers.filter(u => u.company_category !== 'platform');
    } else if (user.category === 'referrer') {
      // Referrer: can only see users from their own company
      allUsers = allUsers.filter(u => u.company_id === user.company_id);
    }

    // Filter sites based on user role
    if (user.category === 'admin' && user.company_category === 'platform') {
      // Platform Admin: can see all sites (including platform sites)
      // No filtering needed
    } else if (user.category === 'admin' && user.company_category === 'provider') {
      // Provider Admin: can see their own provider company sites + client company sites
      // Filter out platform sites but keep provider and client sites
      sites = sites.filter(s => s.company_category !== 'platform');
    } else if (user.category === 'provider') {
      // Provider: can see their own provider company sites + client company sites
      // Filter out platform sites but keep provider and client sites
      sites = sites.filter(s => s.company_category !== 'platform');
    } else if (user.category === 'referrer') {
      // Referrer: can only see sites from their own company
      sites = sites.filter(s => s.company_id === user.company_id);
    }

    // Initialize filtered data
    filteredCompanies = [...companies];
    filteredSites = [...sites];
    filteredUsers = [...allUsers];

    // Handle URL parameters for site creation
    const urlParams = new URLSearchParams(window.location.search);
    const createSite = urlParams.get('createSite');
    const company = urlParams.get('company');
    
    if (createSite && company) {
      // Find the company ID for the pre-selected company
      const selectedCompany = companies.find(c => c.company === company);
      if (!selectedCompany) {
        showAlert(`Company "${company}" not found. Please create the company first.`);
        return;
      }
      
      editSiteBuffer = {
        name: createSite,
        company_id: selectedCompany.company_id,
        company_name: company
      };
      showCreateSiteModal = true;
      
      // Clear URL parameters
      const newUrl = new URL(window.location.href);
      newUrl.searchParams.delete('createSite');
      newUrl.searchParams.delete('company');
      window.history.replaceState({}, '', newUrl);
    }
  });

  function confirmDeleteCompany(company: string) {
  companyToDelete = company;
  showConfirmCompany = true;
}

// Company table sorting
function sortCompaniesBy(column: string) {
  if (companySortColumn === column) {
    companySortAscending = !companySortAscending;
  } else {
    companySortColumn = column;
    companySortAscending = true;
  }
  
  // Apply sorting logic for companies
  if (column === 'company') {
    companies = [...companies].sort((a, b) => {
      const aVal = a.company || '';
      const bVal = b.company || '';
      return companySortAscending ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
    });
  } else if (column === 'usage') {
    companies = [...companies].sort((a, b) => {
      return companySortAscending ? a.usage - b.usage : b.usage - a.usage;
    });
  } else if (column === 'user_count') {
    companies = [...companies].sort((a, b) => {
      return companySortAscending ? a.user_count - b.user_count : b.user_count - a.user_count;
    });
  } else if (column === 'worker_count') {
    companies = [...companies].sort((a, b) => {
      return companySortAscending ? a.worker_count - b.worker_count : b.worker_count - a.worker_count;
    });
  } else if (column === 'created_at') {
    companies = [...companies].sort((a, b) => {
      const aDate = a.created_at ? new Date(a.created_at).getTime() : 0;
      const bDate = b.created_at ? new Date(b.created_at).getTime() : 0;
      return companySortAscending ? aDate - bDate : bDate - aDate;
    });
  } else if (column === 'parent_company') {
    companies = [...companies].sort((a, b) => {
      const aVal = a.parent_company_name || '';
      const bVal = b.parent_company_name || '';
      return companySortAscending ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
    });
  } else if (column === 'access_code') {
    companies = [...companies].sort((a, b) => {
      const aVal = a.access_code || '';
      const bVal = b.access_code || '';
      return companySortAscending ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
    });
  } else if (column === 'category') {
    companies = [...companies].sort((a, b) => {
      const aVal = a.category || '';
      const bVal = b.category || '';
      return companySortAscending ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
    });
  }
  
  // Update filtered companies after sorting
  filterCompanies();
}

// Site table sorting
function sortSitesBy(column: string) {
  if (siteSortColumn === column) {
    siteSortAscending = !siteSortAscending;
  } else {
    siteSortColumn = column;
    siteSortAscending = true;
  }
  
  // Apply sorting logic for sites
  if (column === 'site_name') {
    sites = [...sites].sort((a, b) => {
      const aVal = a.name || '';
      const bVal = b.name || '';
      return siteSortAscending ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
    });
  } else if (column === 'company') {
    sites = [...sites].sort((a, b) => {
      const aVal = a.client_name || '';
      const bVal = b.client_name || '';
      return siteSortAscending ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
    });
  } else if (column === 'address') {
    sites = [...sites].sort((a, b) => {
      const aVal = a.address || '';
      const bVal = b.address || '';
      return siteSortAscending ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
    });
  } else if (column === 'city') {
    sites = [...sites].sort((a, b) => {
      const aVal = a.city || '';
      const bVal = b.city || '';
      return siteSortAscending ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
    });
  } else if (column === 'state') {
    sites = [...sites].sort((a, b) => {
      const aVal = a.state || '';
      const bVal = b.state || '';
      return siteSortAscending ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
    });
  } else if (column === 'is_active') {
    sites = [...sites].sort((a, b) => {
      const aVal = a.is_active ? 1 : 0;
      const bVal = b.is_active ? 1 : 0;
      return siteSortAscending ? aVal - bVal : bVal - aVal;
    });
  }
  
  // Update filtered sites after sorting
  filterSites();
}

// User table sorting
function sortUsersBy(column: string) {
  if (userSortColumn === column) {
    userSortAscending = !userSortAscending;
  } else {
    userSortColumn = column;
    userSortAscending = true;
  }
  
  // Apply sorting logic for users
  if (column === 'first_name') {
    allUsers = [...allUsers].sort((a, b) => {
      const aVal = a.first_name || '';
      const bVal = b.first_name || '';
      return userSortAscending ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
    });
  } else if (column === 'last_name') {
    allUsers = [...allUsers].sort((a, b) => {
      const aVal = a.last_name || '';
      const bVal = b.last_name || '';
      return userSortAscending ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
    });
  } else if (column === 'username') {
    allUsers = [...allUsers].sort((a, b) => {
      const aVal = a.username || '';
      const bVal = b.username || '';
      return userSortAscending ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
    });
  } else if (column === 'date_of_birth') {
    allUsers = [...allUsers].sort((a, b) => {
      const aDate = a.date_of_birth ? new Date(a.date_of_birth).getTime() : 0;
      const bDate = b.date_of_birth ? new Date(b.date_of_birth).getTime() : 0;
      return userSortAscending ? aDate - bDate : bDate - aDate;
    });
  } else if (column === 'role') {
    allUsers = [...allUsers].sort((a, b) => {
      const aVal = a.role || '';
      const bVal = b.role || '';
      return userSortAscending ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
    });
  } else if (column === 'site') {
    allUsers = [...allUsers].sort((a, b) => {
      const aVal = a.site || '';
      const bVal = b.site || '';
      return userSortAscending ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
    });
  } else if (column === 'company') {
    allUsers = [...allUsers].sort((a, b) => {
      const aVal = a.company || '';
      const bVal = b.company || '';
      return userSortAscending ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
    });
  } else if (column === 'email') {
    allUsers = [...allUsers].sort((a, b) => {
      const aVal = a.email || '';
      const bVal = b.email || '';
      return userSortAscending ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal);
    });
  }
  
  // Update filtered users after sorting
  filterUsers();
}

 async function deleteCompany() {
   // Prevent double-clicking
   if (isDeletingCompany) return;
   
   try {
     isDeletingCompany = true;
     
     const res = await fetch(`${BASE_URL}/api/archiveCompany`, {
       method: 'POST',
       headers: { 'Content-Type': 'application/json' },
       credentials: 'include',
       body: JSON.stringify({ company: companyToDelete })
     });
     if (!res.ok) {
       const errorData = await res.json();
       alert(errorData.error || 'Failed to archive company');
     } else {
       // Refresh companies data from server to ensure consistency
       await fetchCompanies();
       // Update filtered companies as well
       filterCompanies();
     }
   } catch (err) {
     console.error('Error archiving company:', err);
     alert('Server error');
   } finally {
     isDeletingCompany = false;
     showConfirmCompany = false;
     companyToDelete = '';
   }
 }

function confirmDeleteUser(userId: number) {
  userToDeleteId = userId;
  showConfirmUser = true;
}

 async function deleteUser() {
   // Prevent double-clicking
   if (isDeletingUser) return;
   
   try {
     isDeletingUser = true;
     
     const res = await fetch(`${BASE_URL}/api/archiveUser`, {
       method: 'POST',
       headers: { 'Content-Type': 'application/json' },
       credentials: 'include',
       body: JSON.stringify({ userId: userToDeleteId })
     });
     if (!res.ok) {
       const errorData = await res.json();
       alert(errorData.error || 'Failed to archive user');
     } else {
       // Refresh users data from server to ensure consistency
       await fetchAllUsers();
       // Update filtered users as well
       filterUsers();
     }
   } catch (err) {
     console.error('Error archiving user:', err);
     alert('Server error');
   } finally {
     isDeletingUser = false;
     showConfirmUser = false;
     userToDeleteId = null;
   }
 }


async function fetchCompanies() {
  try {
    const res = await fetch(`${BASE_URL}/api/companies`, { credentials: 'include' });
    if (!res.ok) throw new Error('Failed to fetch companies');
    const data = await res.json();
    
    companies = data.map((row: any) => ({
      company: row.company,
      company_id: row.id,
      usage: row.usage,
      user_count: row.user_count,
      worker_count: row.worker_count,
      created_at: row.created_at,
      parent_company_id: row.parent_company_id,
      parent_company_name: row.parent_company_name,
      access_code: row.access_code,
      category: row.category,
      approval_required_for_retest: row.approval_required_for_retest,
      approval_required_for_consult: row.approval_required_for_consult,
      send_report_to_worker: row.send_report_to_worker
    }));
  } catch (err) {
    console.error('Error fetching companies:', err);
  }
}

  async function fetchAllUsers() {
  try {
    const res = await fetch(`${BASE_URL}/api/allUsers`, { credentials: 'include' });
    if (!res.ok) throw new Error(await res.text());

    const data = await res.json(); // ✅ only once
    allUsers = data.map((u: any) => ({
      id: u.id,
      first_name: u.first_name,
      last_name: u.last_name,
      username: u.username,
      date_of_birth: u.date_of_birth,
      role: u.role,
      category: u.category,
      company: u.company,
      email: u.email,
      two_factor_enabled: u.two_factor_enabled,
      timezone: u.timezone,
      is_approver: u.is_approver,
      notify_of_approvals: u.notify_of_approvals,
      created_at: u.created_at
    }));
  } catch (err) {
    console.error('Error fetching users:', err);
    alert('Failed to load users');
  }
}

  async function fetchSites() {
    try {
      const res = await fetch(`${BASE_URL}/api/sites`, { credentials: 'include' });
      if (!res.ok) throw new Error('Fetch failed');
      sites = await res.json();
    } catch (err) {
      console.error('fetchSites error', err);
    }
  }

     async function createSite() {
     // Prevent double-clicking
     if (isCreatingSite) return;
     
     try {
       isCreatingSite = true;
       
       // Debug: log what we're sending
       console.log('Creating site with data:', editSiteBuffer);
       
       const res = await fetch(`${BASE_URL}/api/sites`, {
         method: 'POST',
         headers: { 'Content-Type': 'application/json' },
         credentials: 'include',
         body: JSON.stringify(editSiteBuffer)
       });
       if (!res.ok) {
         const data = await res.json().catch(() => ({}));
         showAlert(data.error || 'Create failed');
         return;
       }
       
       const newSite = await res.json();
       console.log('Site created successfully:', newSite);
       
       // Refresh sites data from server to ensure consistency
       await fetchSites();
       // Update filtered sites as well
       filterSites();
       
       showCreateSiteModal = false;
       
       // If we're creating a site from the edit user modal context, auto-populate the site field
       if (editSiteBuffer.company_name && showUserEditModal) {
         // Find the user being edited and update their site field
         if (editingUser) {
           editBuffer.site = newSite.name;
           editBuffer.site_search = newSite.name;
         }
       }
       
       editSiteBuffer = {};
     } catch (e) {
       console.error('createSite failed', e);
       alert('Server error');
     } finally {
       isCreatingSite = false;
     }
   }

     async function updateSite() {
     // Prevent double-clicking
     if (isUpdatingSite) return;
     
     try {
       isUpdatingSite = true;
       
       const res = await fetch(`${BASE_URL}/api/sites/${editingSite.id}`, {
         method: 'PUT',
         headers: { 'Content-Type': 'application/json' },
         credentials: 'include',
         body: JSON.stringify(editSiteBuffer)
       });
       if (!res.ok) {
         const data = await res.json().catch(() => ({}));
         showAlert(data.error || 'Update failed');
         return;
       }
       
       // Refresh sites data from server to ensure consistency
       await fetchSites();
       // Update filtered sites as well
       filterSites();
       
       editingSite = null;
       editSiteBuffer = {};
     } catch (e) {
       console.error('updateSite failed', e);
       alert('Server error');
     } finally {
       isUpdatingSite = false;
     }
   }

  function confirmDeleteSite(siteId: number) {
    if (confirm('Are you sure you want to delete this site?')) {
      deleteSite(siteId);
    }
  }

     async function deleteSite(siteId: number) {
     // Prevent double-clicking
     if (isDeletingSite) return;
     
     try {
       isDeletingSite = true;
       
       const res = await fetch(`${BASE_URL}/api/sites/${siteId}`, {
         method: 'DELETE',
         credentials: 'include'
       });
       if (!res.ok) {
         const data = await res.json().catch(() => ({}));
         alert(data.error || 'Delete failed');
         return;
       }
       
       // Refresh sites data from server to ensure consistency
       await fetchSites();
       // Update filtered sites as well
       filterSites();
     } catch (e) {
       console.error('deleteSite failed', e);
       alert('Server error');
     } finally {
       isDeletingSite = false;
     }
   }


  function startEdit(u: any) {
    openUserEditModal(u);
  }

  function cancelEdit() {
    editingId = null;
    editBuffer = {};
  }

        async function saveUser() {
      // Prevent double-clicking
      if (isSavingUser) return;
      
      // Validate required fields
      if (!editBuffer.first_name?.trim()) {
        showAlert('First name is required');
        return;
      }
      if (!editBuffer.last_name?.trim()) {
        showAlert('Last name is required');
        return;
      }
      if (!editBuffer.username?.trim()) {
        showAlert('Username is required');
        return;
      }
      if (!editBuffer.company?.trim()) {
        showAlert('Company is required');
        return;
      }
      if (!editBuffer.email?.trim()) {
        showAlert('Email is required');
        return;
      }
      if (!editBuffer.date_of_birth) {
        showAlert('Date of birth is required');
        return;
      }

      // Validate email format
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(editBuffer.email.trim())) {
        showAlert('Please enter a valid email address');
        return;
      }

      // Check if this is a new user (no id) and if company has branding
      if (!editBuffer.id && editBuffer.company) {
        const hasBranding = await checkCompanyBranding(editBuffer.company);
        if (!hasBranding) {
          // Store the user data and show confirmation modal
          pendingUserData = { ...editBuffer };
          showBrandingConfirmModal = true;
          return;
        }
      }

      // Proceed with saving
      await proceedWithUserSave();
    }

    async function proceedWithUserSave() {
      // Set loading state
      isSavingUser = true;

      try {
        // Debug: log what we're sending
        console.log('Saving user with data:', editBuffer);

        const res = await fetch(`${BASE_URL}/api/updateUser`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(editBuffer)
        });
        if (!res.ok) {
          alert((await res.json()).error || 'Update failed');
          return;
        }
        
        // Update the user in the allUsers array
        const idx = allUsers.findIndex(u => u.id === editBuffer.id);
        if (idx !== -1) {
          allUsers[idx] = { ...allUsers[idx], ...editBuffer };
          // Also update filteredUsers if it exists
          const filteredIdx = filteredUsers.findIndex(u => u.id === editBuffer.id);
          if (filteredIdx !== -1) {
            filteredUsers[filteredIdx] = { ...filteredUsers[filteredIdx], ...editBuffer };
          }
        }
        editingId = null;
        editBuffer = {};
        showUserEditModal = false;
      } catch (error) {
        console.error('Error saving user:', error);
        alert('Server error occurred');
      } finally {
        isSavingUser = false;
      }
    }

  function companyOptions(u: any) {
    if (user.category === 'admin') return companies.map(c => c.company);
    if (u.category !== 'referrer') return [u.company];
    return providerClients;
  }

  function editable(u: any) {
    if (user.category === 'admin') return true;
    if (u.category === 'provider' || u.category === 'admin') return false;
    return true;
  }

  // User Edit Modal State
  let showUserEditModal = false;
  let editingUser: any = null;
  let categoryOptions: string[] = [];
  let selectedCompanyCategory = '';

  function openUserEditModal(u: any) {
    editingUser = u;
    
    // Format date for HTML date input (YYYY-MM-DD)
    let formattedDate = '';
    if (u.date_of_birth) {
      const date = new Date(u.date_of_birth);
      if (!isNaN(date.getTime())) {
        formattedDate = date.toISOString().split('T')[0];
      }
    }
    
    editBuffer = { 
      ...u,
      date_of_birth: formattedDate
    };
    companyModalSearch = u.company || '';
    companyModalSuggestions = [];
    
    // Initialize category options based on current company
    if (u.company) {
      updateCategoryOptionsModal(u.company);
      // Load sites for the company
      loadSitesForCompany();
    } else {
      categoryOptions = [];
      selectedCompanyCategory = '';
      editBuffer.site_suggestions = [];
    }
    
    showUserEditModal = true;
  }

  function closeUserEditModal() {
    showUserEditModal = false;
    editingUser = null;
    editingId = null;
    editBuffer = {};
    categoryOptions = [];
    selectedCompanyCategory = '';
  }

  async function fetchCompanySuggestions() {
    const raw = companySearch.trim();
    if (raw.length < 1) {
      companySuggestions = [];
      return;
    }

    try {
      const query = encodeURIComponent(raw);
      const res = await fetch(`${BASE_URL}/api/clients?query=${query}`, { credentials: 'include' });
      const data = await res.json();

      // Filter to only show client companies (not provider or platform companies)
      const clientCompanies = Array.isArray(data) 
        ? data.filter((c: any) => c.category === 'client')
        : [];

      const matches = clientCompanies.map((c: { company_name: string }) => c.company_name);

      const createOption = `+ Create Company`;
      companySuggestions = [...matches, createOption];
    } catch (err) {
      console.error('Company lookup failed:', err);
      companySuggestions = [`+ Create Company`];
    }
  }

  function selectCompany(name: string) {
    if (name.startsWith('+ Create Company')) {
      const raw = companySearch.trim();
      window.location.href = `/create-company?name=${encodeURIComponent(raw)}&from=${encodeURIComponent(window.location.pathname)}`;
    } else {
      editBuffer.company = name;
      companySearch = '';
      companySuggestions = [];
    }
  }

  // Modal company search functions
  async function fetchCompanyModalSuggestions() {
    const raw = companyModalSearch.trim();
    if (raw.length < 1) {
      companyModalSuggestions = [];
      // If company field is cleared, also clear the editBuffer.company
      if (editBuffer.company !== raw) {
        editBuffer.company = raw;
      }
      return;
    }

    try {
      const query = encodeURIComponent(raw);
      const res = await fetch(`${BASE_URL}/api/clients?query=${query}`, { credentials: 'include' });
      const data = await res.json();

      // Filter to only show client companies (not provider or platform companies)
      const clientCompanies = Array.isArray(data) 
        ? data.filter((c: any) => c.category === 'client')
        : [];

      const matches = clientCompanies.map((c: { company_name: string }) => c.company_name);

      const createOption = `+ Create Company`;
      companyModalSuggestions = [...matches, createOption];
    } catch (err) {
      console.error('Company lookup failed:', err);
      companyModalSuggestions = [`+ Create Company`];
    }
  }

  // Load sites for company
  async function loadSitesForCompany() {
    if (!editBuffer.company) {
      editBuffer.site_suggestions = [];
      return;
    }

    try {
      // Get company ID first
      const companyRes = await fetch(`${BASE_URL}/api/clients?query=${encodeURIComponent(editBuffer.company)}`, { credentials: 'include' });
      const companyData = await companyRes.json();
      const companyId = companyData.find((c: any) => c.company_name === editBuffer.company)?.id;

      if (!companyId) {
        editBuffer.site_suggestions = [];
        return;
      }

      // Get sites for this company
      const sitesRes = await fetch(`${BASE_URL}/api/sites?company_id=${companyId}`, { credentials: 'include' });
      const sitesData = await sitesRes.json();

      const siteNames = sitesData.map((s: any) => s.name);
      editBuffer.site_suggestions = siteNames;
    } catch (err) {
      console.error('Site lookup failed:', err);
      editBuffer.site_suggestions = [];
    }
  }

  // Modal site search functions
  async function fetchSiteModalSuggestions() {
    // This function is no longer needed for the select dropdown
    // but keeping it for backward compatibility
    await loadSitesForCompany();
  }

  function selectSiteModal(name: string) {
    if (name.startsWith('+ Create Site')) {
      const raw = editBuffer.site_search?.trim() || '';
      // Redirect to admin page to create site
      window.location.href = `/admin?createSite=${encodeURIComponent(raw)}&company=${encodeURIComponent(editBuffer.company)}`;
    } else {
      editBuffer.site = name;
      editBuffer.site_search = name;
      editBuffer.site_suggestions = [];
    }
  }

  async function selectCompanyModal(name: string) {
    if (name.startsWith('+ Create Company')) {
      const raw = companyModalSearch.trim();
      window.location.href = `/create-company?name=${encodeURIComponent(raw)}&from=${encodeURIComponent(window.location.pathname)}`;
    } else {
      editBuffer.company = name;
      companyModalSearch = name; // Keep the selected company visible
      companyModalSuggestions = [];
      showCompanyModal = false;
      editingUserForCompany = null;
      
      // Update category options based on company selection
      updateCategoryOptionsModal(name);
      // Load sites for the selected company
      await loadSitesForCompany();
    }
  }

  async function updateCategoryOptionsModal(companyName: string) {
    try {
      // Get company category from API
      const companyRes = await fetch(`${BASE_URL}/api/clients?query=${encodeURIComponent(companyName)}`, { credentials: 'include' });
      const companyData = await companyRes.json();
      const company = companyData.find((c: any) => c.company_name === companyName);
      const companyCategory = company?.category;
      
      console.log('Company category for', companyName, ':', companyCategory);
      
      if (companyCategory) {
        selectedCompanyCategory = companyCategory;
        
        // Set category options based on company category
        switch (companyCategory) {
          case 'client':
            categoryOptions = ['referrer'];
            break;
          case 'provider':
            categoryOptions = ['admin', 'provider'];
            break;
          case 'platform':
            categoryOptions = ['admin'];
            break;
          default:
            categoryOptions = [];
        }
        
        // Reset category if current selection is not valid for this company
        if (editBuffer.category && !categoryOptions.includes(editBuffer.category)) {
          editBuffer.category = '';
        }
      } else {
        selectedCompanyCategory = '';
        categoryOptions = [];
        editBuffer.category = '';
      }
    } catch (err) {
      console.error('Error fetching company category:', err);
      selectedCompanyCategory = '';
      categoryOptions = [];
      editBuffer.category = '';
    }
  }

  // Parent company search functions for company editing
  async function fetchParentCompanySuggestions() {
    const raw = editCompanyParentSearch.trim();
    if (raw.length < 1) {
      editCompanyParentSuggestions = [];
      return;
    }

    try {
      const query = encodeURIComponent(raw);
      const res = await fetch(`${BASE_URL}/api/clients?query=${query}`, { credentials: 'include' });
      const data = await res.json();

      // Filter to only show client companies (not provider or platform companies)
      const clientCompanies = Array.isArray(data) 
        ? data.filter((c: any) => c.category === 'client')
        : [];

      const matches = clientCompanies.map((c: { company_name: string; id: number }) => ({ name: c.company_name, id: c.id }));

      // Always include the "+ Create Company" option, even when no companies match
      const createOption = `+ Create Company`;
      editCompanyParentSuggestions = [...matches.map(m => m.name), createOption];
    } catch (err) {
      console.error('Parent company lookup failed:', err);
      // Even on error, show the create option
      editCompanyParentSuggestions = ['+ Create Company'];
    }
  }

  function selectParentCompany(option: string) {
    if (option === '+ Create Company') {
      // Handle create company option - clear the parent company selection
      editCompanyParentId = null;
      editCompanyParentSearch = '';
      editCompanyParentSuggestions = [];
      return;
    }
    
    // Check if the current company being edited is a platform or provider company
    if (activeCompany && (activeCompany.category === 'platform' || activeCompany.category === 'provider')) {
      showAlert('Platform and provider companies cannot have parent companies');
      return;
    }
    
    // Find the company by name to get the ID
    const company = companies.find(c => c.company === option);
    if (company) {
      // Validate that the selected company is a client company
      if (company.category !== 'client') {
        showAlert('Only client companies can be set as parent companies');
        return;
      }
      
      // Prevent circular reference - company cannot be its own parent
      if (activeCompany && company.company_id === activeCompany.company_id) {
        showAlert('A company cannot be its own parent');
        return;
      }
      
      editCompanyParentId = company.company_id; // Use company_id instead of id
      editCompanyParentSearch = company.company;
      editCompanyParentSuggestions = [];
    }
  }

  function openCompanyModal(user: any) {
    editingUserForCompany = user;
    companyModalSearch = user.company || '';
    companyModalSuggestions = [];
    showCompanyModal = true;
  }


  // Modal helper functions
  function showPasswordResetConfirm(email: string) {
    passwordResetEmail = email;
    showPasswordResetModal = true;
  }

     async function resetPassword() {
     // Prevent double-clicking
     if (isResettingPassword) return;
     
     try {
       isResettingPassword = true;
       
       const res = await fetch(`${BASE_URL}/api/resetPassword`, {
         method: 'POST',
         headers: { 'Content-Type': 'application/json' },
         credentials: 'include',
         body: JSON.stringify({ email: passwordResetEmail })
       });

       const result = await res.json();
       if (!res.ok) throw new Error(result.error);
       passwordResetMessage = 'Password reset email sent successfully.';
     } catch (err) {
       console.error('Reset failed:', err);
       passwordResetMessage = 'Error sending reset email';
     } finally {
       isResettingPassword = false;
     }
   }


  function toggleMoreMenu() {
    showMoreMenu = !showMoreMenu;
  }

  function closeMoreMenu() {
    showMoreMenu = false;
  }

  async function loginAsUser(targetUser: any) {
    try {
      const res = await fetch(`${BASE_URL}/api/loginAs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ targetUserId: targetUser.id })
      });

      if (!res.ok) {
        const errorData = await res.json();
        alert(errorData.error || 'Failed to login as user');
        return;
      }

      // Redirect to appropriate dashboard based on user category
      if (targetUser.category === 'clinician') {
        window.location.href = '/dashboard-clinician';
      } else {
        window.location.href = '/dashboard';
      }
    } catch (err) {
      console.error('Error logging in as user:', err);
      alert('Server error');
    }
  }

  function formatDateShort(dateString: string | null): string {
    if (!dateString) return '-';
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return '-';
    return date.toLocaleDateString('en-GB', { 
      day: '2-digit', 
      month: '2-digit', 
      year: 'numeric' 
    });
  }

  // Apply filters function
  function applyCompanyFilters() {
    filteredCompanies = companies.filter(comp => {
      if (companyFilters.company && !comp.company.toLowerCase().includes(companyFilters.company.toLowerCase())) return false;
      if (companyFilters.access_code && !comp.access_code?.toLowerCase().includes(companyFilters.access_code.toLowerCase())) return false;
      if (companyFilters.category && comp.category !== companyFilters.category) return false;
      if (companyFilters.usage_min && comp.usage < parseInt(companyFilters.usage_min)) return false;
      if (companyFilters.usage_max && comp.usage > parseInt(companyFilters.usage_max)) return false;
      if (companyFilters.user_count_min && comp.user_count < parseInt(companyFilters.user_count_min)) return false;
      if (companyFilters.user_count_max && comp.user_count > parseInt(companyFilters.user_count_max)) return false;
      if (companyFilters.worker_count_min && comp.worker_count < parseInt(companyFilters.worker_count_min)) return false;
      if (companyFilters.worker_count_max && comp.worker_count > parseInt(companyFilters.worker_count_max)) return false;
      if (companyFilters.created_at_from && comp.created_at && new Date(comp.created_at) < new Date(companyFilters.created_at_from)) return false;
      if (companyFilters.created_at_to && comp.created_at && new Date(comp.created_at) > new Date(companyFilters.created_at_to)) return false;
      if (companyFilters.parent_company && !comp.parent_company_name?.toLowerCase().includes(companyFilters.parent_company.toLowerCase())) return false;
      return true;
    });
    showCompanyFilterModal = false; // Close modal after applying filters
  }

  function applySiteFilters() {
    filteredSites = sites.filter(site => {
      if (siteFilters.name && !site.name.toLowerCase().includes(siteFilters.name.toLowerCase())) return false;
      if (siteFilters.company && !site.client_name.toLowerCase().includes(siteFilters.company.toLowerCase())) return false;
      if (siteFilters.address && !site.address?.toLowerCase().includes(siteFilters.address.toLowerCase())) return false;
      if (siteFilters.city && !site.city?.toLowerCase().includes(siteFilters.city.toLowerCase())) return false;
      if (siteFilters.state && !site.state?.toLowerCase().includes(siteFilters.state.toLowerCase())) return false;
      if (siteFilters.is_active !== '' && site.is_active !== (siteFilters.is_active === 'true')) return false;
      return true;
    });
    showSiteFilterModal = false; // Close modal after applying filters
  }

  function applyUserFilters() {
    filteredUsers = allUsers.filter(user => {
      if (userFilters.first_name && !user.first_name.toLowerCase().includes(userFilters.first_name.toLowerCase())) return false;
      if (userFilters.last_name && !user.last_name.toLowerCase().includes(userFilters.last_name.toLowerCase())) return false;
      if (userFilters.username && !user.username.toLowerCase().includes(userFilters.username.toLowerCase())) return false;
      if (userFilters.date_of_birth_from && user.date_of_birth && new Date(user.date_of_birth) < new Date(userFilters.date_of_birth_from)) return false;
      if (userFilters.date_of_birth_to && user.date_of_birth && new Date(user.date_of_birth) > new Date(userFilters.date_of_birth_to)) return false;
      if (userFilters.role && !user.role.toLowerCase().includes(userFilters.role.toLowerCase())) return false;
      if (userFilters.site && !user.site?.toLowerCase().includes(userFilters.site.toLowerCase())) return false;
      if (userFilters.company && !user.company.toLowerCase().includes(userFilters.company.toLowerCase())) return false;
      if (userFilters.email && !user.email.toLowerCase().includes(userFilters.email.toLowerCase())) return false;
      if (userFilters.two_factor_enabled !== '' && user.two_factor_enabled !== (userFilters.two_factor_enabled === 'true')) return false;
      if (userFilters.is_approver !== '' && user.is_approver !== (userFilters.is_approver === 'true')) return false;
      if (userFilters.notify_of_approvals !== '' && user.notify_of_approvals !== (userFilters.notify_of_approvals === 'true')) return false;
      return true;
    });
    showUserFilterModal = false; // Close modal after applying filters
  }

  // Clear filters function
  function clearCompanyFilters() {
    companyFilters = {
      company: '',
      access_code: '',
      category: '',
      usage_min: '',
      usage_max: '',
      user_count_min: '',
      user_count_max: '',
      worker_count_min: '',
      worker_count_max: '',
      created_at_from: '',
      created_at_to: '',
      parent_company: ''
    };
    filteredCompanies = [...companies];
    showCompanyFilterModal = false;
  }

  // Alert function for consistent error messages
  function showAlert(message: string) {
    alertMessage = message;
    showAlertModal = true;
  }

  // Check if company has branding settings
  async function checkCompanyBranding(companyName: string): Promise<boolean> {
    try {
      const res = await fetch(`${BASE_URL}/api/checkCompanyBranding?company=${encodeURIComponent(companyName)}`, { 
        credentials: 'include' 
      });
      if (!res.ok) return false;
      const data = await res.json();
      return data.hasBranding || false;
    } catch (err) {
      console.error('Error checking company branding:', err);
      return false;
    }
  }

  function clearSiteFilters() {
    siteFilters = {
      name: '',
      company: '',
      address: '',
      city: '',
      state: '',
      is_active: ''
    };
    filteredSites = [...sites];
    showSiteFilterModal = false;
  }

  function clearUserFilters() {
    userFilters = {
      first_name: '',
      last_name: '',
      username: '',
      date_of_birth_from: '',
      date_of_birth_to: '',
      role: '',
      site: '',
      company: '',
      email: '',
      two_factor_enabled: '',
      is_approver: '',
      notify_of_approvals: ''
    };
    filteredUsers = [...allUsers];
    showUserFilterModal = false;
  }

  // Branding confirmation modal functions
  function confirmCreateUserWithoutBranding() {
    if (pendingUserData) {
      editBuffer = { ...pendingUserData };
      pendingUserData = null;
      showBrandingConfirmModal = false;
      proceedWithUserSave();
    }
  }

  function cancelCreateUserWithoutBranding() {
    pendingUserData = null;
    showBrandingConfirmModal = false;
  }

  function goToBrandingSettings() {
    if (pendingUserData) {
      window.location.href = '/admin/branding-settings';
    }
  }
</script>

<!-- TOP BAR -->
<div class="top-bar">
  <div class="top-bar-left">
    <button class="button" on:click={() => (window.location.href = '/dashboard')}>
      ← Dashboard
    </button>
  </div>

  <div class="logo"><img src="/logo.svg" alt="ReadyMedGo" class="logo-image" /></div>

  <div class="top-bar-right">
    {#if user.is_admin}
      <div class="more-menu-container">
        <button class="button more-button" on:click={toggleMoreMenu}>
          More ▼
        </button>
        {#if showMoreMenu}
          <div class="more-dropdown" in:fly={{ y: -20, duration: 250, easing: cubicOut }} out:fly={{ y: -20, duration: 200, easing: cubicOut }}>
            {#if user.category === 'admin' && user.company_category === 'platform'}
              <button class="dropdown-item" on:click={() => { window.location.href = '/admin/drugs-not-found'; closeMoreMenu(); }}>
                Drugs Not Found
              </button>
              <button class="dropdown-item" on:click={() => { window.location.href = '/admin/providers'; closeMoreMenu(); }}>
                Providers
              </button>
              <button class="dropdown-item" on:click={() => { window.location.href = '/admin/tables'; closeMoreMenu(); }}>
                Tables
              </button>
            {/if}
            
            {#if user.category === 'admin' && user.is_admin && (user.company_category === 'platform' || user.company_category === 'provider')}
              <button class="dropdown-item" on:click={() => { window.location.href = '/admin/enquiries'; closeMoreMenu(); }}>
                Enquiries
              </button>
              <button class="dropdown-item" on:click={() => { window.location.href = '/admin/branding-settings'; closeMoreMenu(); }}>
                Branding Settings
              </button>
              <button class="dropdown-item" on:click={() => { window.location.href = '/admin/email-settings'; closeMoreMenu(); }}>
                Email Settings
              </button>
              {#if user.category === 'admin' && user.company_category === 'platform'}
                <button class="dropdown-item" on:click={() => { window.location.href = '/admin/sms-settings'; closeMoreMenu(); }}>
                  SMS Settings
                </button>
              {/if}
              <button class="dropdown-item" on:click={() => { window.location.href = '/admin/invoice-settings'; closeMoreMenu(); }}>
                Invoice Settings
              </button>
              <button class="dropdown-item" on:click={() => { window.location.href = '/admin/invoice-generation'; closeMoreMenu(); }}>
                Invoice Generation
              </button>
              <button class="dropdown-item" on:click={() => { window.location.href = '/admin/audit'; closeMoreMenu(); }}>
                Audit
              </button>
            {/if}
          </div>
        {/if}
      </div>
    {/if}
    <ProfileDropdown />
  </div>
</div>

<!-- Click outside to close dropdown -->
{#if showMoreMenu}
  <div class="dropdown-overlay" on:click={closeMoreMenu}></div>
{/if}

<!-- USER EDIT MODAL -->
{#if showUserEditModal}
  <div class="modal-backdrop" in:fade out:fade>
    <div class="card modal-window typo-body user-edit-modal" in:fly={{ x: 100, duration: 300 }} out:fly={{ x: 100, duration: 300 }}>
      <div class="form-grid">
        <div class="form-group">
          <label class="input-label" for="u-first">First Name</label>
          <input id="u-first" class="input-base typo-body" bind:value={editBuffer.first_name} required />
        </div>

        <div class="form-group">
          <label class="input-label" for="u-last">Last Name</label>
          <input id="u-last" class="input-base typo-body" bind:value={editBuffer.last_name} required />
        </div>

        <div class="form-group">
          <label class="input-label" for="u-username">Username</label>
          <input id="u-username" class="input-base typo-body" bind:value={editBuffer.username} required />
        </div>

        <div class="form-group">
          <label class="input-label" for="u-dob">DOB</label>
          <input id="u-dob" class="input-base typo-body" type="date" bind:value={editBuffer.date_of_birth} required />
        </div>

        <div class="form-group">
          <label class="input-label" for="user-company">Company</label>
          <span class="typo-body">{editBuffer.company}</span>
        </div>

        <div class="form-group">
          <label class="input-label" for="user-category">Category</label>
          <span class="typo-body">{editBuffer.category}</span>
        </div>

        <div class="form-group">
          <label class="input-label" for="user-role">Role</label>
          <input id="user-role" class="input-base typo-body" bind:value={editBuffer.role} />
        </div>

        <div class="form-group">
          <label class="input-label site-optional" for="user-site">Site</label>
          {#if editable(editingUser) && editBuffer.company}
            <select 
              id="user-site"
              class="input-base typo-body" 
              bind:value={editBuffer.site}
            >
              <option value="">Select a site</option>
              {#each editBuffer.site_suggestions || [] as suggestion}
                <option value={suggestion}>{suggestion}</option>
              {/each}
            </select>
          {:else}
            <span class="typo-body">{editBuffer.site || 'No company selected'}</span>
          {/if}
        </div>

        <div class="form-group">
          <label class="input-label" for="u-email">Email</label>
          <input id="u-email" class="input-base typo-body" type="email" bind:value={editBuffer.email} required />
        </div>

        <div class="form-group form-group-full">
          <label class="input-label" for="u-timezone">Timezone</label>
          <select id="u-timezone" class="input-base typo-body" bind:value={editBuffer.timezone} required>
            <option value="America/Los_Angeles">UTC -8 (Los Angeles)</option>
            <option value="America/Denver">UTC -7 (Denver)</option>
            <option value="America/Chicago">UTC -6 (Chicago)</option>
            <option value="America/New_York">UTC -5 (New York)</option>
            <option value="UTC">UTC +0 (UTC)</option>
            <option value="Europe/London">UTC +0 (London)</option>
            <option value="Europe/Paris">UTC +1 (Paris)</option>
            <option value="Europe/Berlin">UTC +1 (Berlin)</option>
            <option value="Asia/Shanghai">UTC +8 (Shanghai)</option>
            <option value="Australia/Perth">UTC +8 (Perth)</option>
            <option value="Asia/Tokyo">UTC +9 (Tokyo)</option>
            <option value="Australia/Brisbane">UTC +10 (Brisbane)</option>
            <option value="Australia/Sydney">UTC +10/+11 (Sydney)</option>
            <option value="Pacific/Auckland">UTC +12/+13 (Auckland)</option>
          </select>
        </div>

        <div class="form-group">
          <label class="input-label" for="u-2fa">Two-Factor Authentication</label>
          <div class="checkbox-field">
            <label class="checkbox-label">
              <input id="u-2fa" type="checkbox" bind:checked={editBuffer.two_factor_enabled} />
              <span class="checkbox-text">Enable two-factor authentication</span>
            </label>
          </div>
        </div>

        <div class="form-group">
          <label class="input-label" for="u-approver">Approver Role</label>
          <div class="checkbox-field">
            <label class="checkbox-label">
              <input id="u-approver" type="checkbox" bind:checked={editBuffer.is_approver} on:change={(e) => {
                if (!e.target.checked && editBuffer.notify_of_approvals) {
                  editBuffer.notify_of_approvals = false;
                }
              }} />
              <span class="checkbox-text">Grant approval permissions</span>
            </label>
          </div>
        </div>

        <div class="form-group">
          <label class="input-label" for="u-notify">Notification Settings</label>
          <div class="checkbox-field">
            <label class="checkbox-label">
              <input id="u-notify" type="checkbox" bind:checked={editBuffer.notify_of_approvals} disabled={!editBuffer.is_approver} />
              <span class="checkbox-text">Notify of new approvals</span>
            </label>
          </div>
        </div>
      </div>

      <div class="modal-buttons">
        <button class="button small" disabled={isSavingUser} on:click={saveUser}>
          {isSavingUser ? 'Saving...' : 'Save'}
        </button>
        <button class="button small" disabled={isSavingUser} on:click={closeUserEditModal}>Cancel</button>
      </div>
    </div>
  </div>
{/if}

<!-- CONTENT -->
<div class="content-container">
  <div class="employer-panel">



    <!-- SITES TABLE -->
    <h2 class="typo-subtitle pt-5 pb-5">Sites</h2>
    <div class="table-section">
      <div class="table-header-bar">
        <div class="button-group">
          <input
            type="text"
            placeholder="Search sites..."
            class="input-base search-input typo-body"
            bind:value={siteSearchTerm}
            on:input={(e) => { siteSearchTerm = e.currentTarget.value; filterSites(); }}
          />
        </div>
        <div class="button-group" style="gap: 0.5rem;">
          <button
            class="button small"
            class:active={Object.values(siteFilters).some(v => v !== '' && v !== null && v !== undefined)}
            on:click={() => showSiteFilterModal = true}
          >
            Filter {Object.values(siteFilters).some(v => v !== '' && v !== null && v !== undefined) ? '●' : ''}
          </button>
          <button
            class="button small"
            on:click={() => showCreateSiteModal = true}
          >
            New Site
          </button>
        </div>
      </div>

      <div class="table-container">
        <table class="employer-table">
          <thead>
            <tr>
              <th on:click={() => sortSitesBy('site_name')} class="sortable typo-body" data-sort={siteSortColumn === 'site_name' ? (siteSortAscending ? 'asc' : 'desc') : ''}>
                Site Name
              </th>
              <th on:click={() => sortSitesBy('company')} class="sortable typo-body" data-sort={siteSortColumn === 'company' ? (siteSortAscending ? 'asc' : 'desc') : ''}>
                Company
              </th>
              <th on:click={() => sortSitesBy('address')} class="sortable typo-body" data-sort={siteSortColumn === 'address' ? (siteSortAscending ? 'asc' : 'desc') : ''}>
                Address
              </th>
              <th on:click={() => sortSitesBy('city')} class="sortable typo-body" data-sort={siteSortColumn === 'city' ? (siteSortAscending ? 'asc' : 'desc') : ''}>
                City
              </th>
              <th on:click={() => sortSitesBy('state')} class="sortable typo-body" data-sort={siteSortColumn === 'state' ? (siteSortAscending ? 'asc' : 'desc') : ''}>
                State
              </th>
            <th on:click={() => sortSitesBy('is_active')} class="sortable typo-body" data-sort={siteSortColumn === 'is_active' ? (siteSortAscending ? 'asc' : 'desc') : ''}>
              Status
            </th>
            <th class="typo-body button-cell"></th>
          </tr>
        </thead>
        <tbody>
          {#each filteredSites as site (site.id)}
            <tr>
              <td class="typo-body">{site.name}</td>
              <td class="typo-body">{site.client_name}</td>
              <td class="typo-body">{site.address || '-'}</td>
              <td class="typo-body">{site.city || '-'}</td>
              <td class="typo-body">{site.state || '-'}</td>
              <td class="typo-body">
                <span class="status-badge {site.is_active ? 'active' : 'inactive'}">
                  {site.is_active ? 'Active' : 'Inactive'}
                </span>
              </td>
              <td class="button-cell">
                <button class="button small" on:click={() => activeSite = site}>⋯</button>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>

              </div>
   </div>
 </div>

 <!-- USERS TABLE - OUTSIDE CONTENT CONTAINER FOR TRUE PAGE CENTERING -->
 <div class="users-table-page-wrapper">
   <h2 class="typo-subtitle pt-5 pb-5">Users</h2>
   <div class="table-section users-table-section">
     <div class="table-header-bar">
       <div class="button-group">
         <input
           type="text"
           placeholder="Search users..."
           class="input-base search-input typo-body"
           bind:value={userSearchTerm}
           on:input={(e) => { userSearchTerm = e.currentTarget.value; filterUsers(); }}
         />
       </div>
       <div class="button-group" style="gap: 0.5rem;">
                   <button
            class="button small"
            class:active={Object.values(userFilters).some(v => v !== '' && v !== null && v !== undefined)}
            on:click={() => showUserFilterModal = true}
          >
            Filter {Object.values(userFilters).some(v => v !== '' && v !== null && v !== undefined) ? '●' : ''}
          </button>
         <button
           class="button small"
           on:click={() => (window.location.href = '/create-user')}
         >
           New User
         </button>
       </div>
     </div>

     <div class="table-container">
       <table class="employer-table">
         <thead>
           <tr class="typo-body">
             <th on:click={() => sortUsersBy('first_name')} class="sortable typo-body" data-sort={userSortColumn === 'first_name' ? (userSortAscending ? 'asc' : 'desc') : ''}>
               First
             </th>
             <th on:click={() => sortUsersBy('last_name')} class="sortable typo-body" data-sort={userSortColumn === 'last_name' ? (userSortAscending ? 'asc' : 'desc') : ''}>
               Last
             </th>
             <th on:click={() => sortUsersBy('username')} class="sortable typo-body" data-sort={userSortColumn === 'username' ? (userSortAscending ? 'asc' : 'desc') : ''}>
               Username
             </th>
             <th on:click={() => sortUsersBy('date_of_birth')} class="sortable typo-body" data-sort={userSortColumn === 'date_of_birth' ? (userSortAscending ? 'asc' : 'desc') : ''}>
               DOB
             </th>
             <th on:click={() => sortUsersBy('role')} class="sortable typo-body" data-sort={userSortColumn === 'role' ? (userSortAscending ? 'asc' : 'desc') : ''}>
               Role
             </th>
             <th on:click={() => sortUsersBy('site')} class="sortable typo-body" data-sort={userSortColumn === 'site' ? (userSortAscending ? 'asc' : 'desc') : ''}>
               Site
             </th>
             <th on:click={() => sortUsersBy('company')} class="sortable typo-body" data-sort={userSortColumn === 'company' ? (userSortAscending ? 'asc' : 'desc') : ''}>
               Company
             </th>
             <th on:click={() => sortUsersBy('email')} class="sortable typo-body" data-sort={userSortColumn === 'email' ? (userSortAscending ? 'asc' : 'desc') : ''}>
               Email
             </th>
             <th class="typo-body">2FA</th>
             <th class="typo-body">Approver</th>
             <th class="typo-body">Notify</th>
             <th class="typo-body button-cell"></th>
           </tr>
         </thead>
         <tbody>
           {#each filteredUsers as u (u.id)}
             <tr>
               <td class="typo-body">{u.first_name}</td>
               <td class="typo-body">{u.last_name}</td>
               <td class="typo-body">{u.username}</td>
               <td class="typo-body">{formatDateShort(u.date_of_birth)}</td>
               <td class="typo-body">{u.role}</td>
               <td class="typo-body">{u.site || '-'}</td>
               <td class="typo-body">{u.company}</td>
               <td class="typo-body">{u.email}</td>
               <td><input type="checkbox" disabled checked={u.two_factor_enabled} /></td>
               <td><input type="checkbox" disabled checked={u.is_approver} /></td>
               <td><input type="checkbox" disabled checked={u.notify_of_approvals} /></td>
               <td class="button-cell"><button class="button small" on:click={() => activeActionUser = u}>⋯</button></td>
             </tr>
           {/each}
         </tbody>
       </table>
     </div>
   </div>
 </div>

<!-- COMPANIES TABLE - OUTSIDE CONTENT CONTAINER FOR TRUE PAGE CENTERING -->
<div class="companies-table-page-wrapper">
  <h2 class="typo-subtitle pt-5 pb-5">Companies</h2>
  <div class="table-section companies-table-section">
    <div class="table-header-bar">
      <div class="button-group">
        <input
          type="text"
          placeholder="Search companies..."
          class="input-base search-input typo-body"
          bind:value={companySearchTerm}
          on:input={(e) => { companySearchTerm = e.currentTarget.value; filterCompanies(); }}
        />
      </div>
      <div class="button-group" style="gap: 0.5rem;">
        <button
          class="button small"
          class:active={Object.values(companyFilters).some(v => v !== '' && v !== null && v !== undefined)}
          on:click={() => showCompanyFilterModal = true}
        >
          Filter {Object.values(companyFilters).some(v => v !== '' && v !== null && v !== undefined) ? '●' : ''}
        </button>
        <button
          class="button small"
          on:click={() => window.location.href = `/create-company?from=${encodeURIComponent(window.location.pathname)}`}
        >
          New Company
        </button>
      </div>
    </div>

    <div class="table-container">
      <table class="employer-table">
        <thead>
          <tr>
            <th on:click={() => sortCompaniesBy('company')} class="sortable typo-body" data-sort={companySortColumn === 'company' ? (companySortAscending ? 'asc' : 'desc') : ''}>
              Name
            </th>
            <th on:click={() => sortCompaniesBy('access_code')} class="sortable typo-body" data-sort={companySortColumn === 'access_code' ? (companySortAscending ? 'asc' : 'desc') : ''}>
              Access Code
            </th>
            <th on:click={() => sortCompaniesBy('category')} class="sortable typo-body" data-sort={companySortColumn === 'category' ? (companySortAscending ? 'asc' : 'desc') : ''}>
              Category
            </th>
            <th on:click={() => sortCompaniesBy('usage')} class="sortable typo-body" data-sort={companySortColumn === 'usage' ? (companySortAscending ? 'asc' : 'desc') : ''}>
              Usage
            </th>
            <th on:click={() => sortCompaniesBy('user_count')} class="sortable typo-body" data-sort={companySortColumn === 'user_count' ? (companySortAscending ? 'asc' : 'desc') : ''}>
              Users
            </th>
            <th on:click={() => sortCompaniesBy('worker_count')} class="sortable typo-body" data-sort={companySortColumn === 'worker_count' ? (companySortAscending ? 'asc' : 'desc') : ''}>
              Workers
            </th>
            <th on:click={() => sortCompaniesBy('created_at')} class="sortable typo-body" data-sort={companySortColumn === 'created_at' ? (companySortAscending ? 'asc' : 'desc') : ''}>
              Created
            </th>
            <th on:click={() => sortCompaniesBy('parent_company')} class="sortable typo-body" data-sort={companySortColumn === 'parent_company' ? (companySortAscending ? 'asc' : 'desc') : ''}>
              Parent Company
            </th>
            <th class="typo-body">Retest Approval</th>
            <th class="typo-body">Consult Approval</th>
            <th class="typo-body">Send Report to Worker</th>
            <th class="typo-body button-cell"></th>
          </tr>
        </thead>
        <tbody>
          {#each filteredCompanies as comp (comp.company)}
            <tr>
              <td class="typo-body">{comp.company}</td>
              <td class="typo-body">{comp.access_code || '-'}</td>
              <td class="typo-body">{comp.category || '-'}</td>
              <td class="typo-body">{comp.usage}</td>
              <td class="typo-body">{comp.user_count}</td>
              <td class="typo-body">{comp.worker_count}</td>
              <td class="typo-body">
                {comp.created_at ? new Date(comp.created_at).toLocaleDateString() : '-'}
              </td>
              <td class="typo-body">
                {comp.parent_company_name || '-'}
              </td>
              <td class="typo-body">
                {comp.approval_required_for_retest ? 'Yes' : 'No'}
              </td>
              <td class="typo-body">
                {comp.approval_required_for_consult ? 'Yes' : 'No'}
              </td>
              <td class="typo-body">
                {comp.send_report_to_worker ? 'Yes' : 'No'}
              </td>
              <td class="button-cell">
                <button class="button small" on:click={() => activeCompany = comp}>⋯</button>
              </td>
             </tr>
           {/each}
         </tbody>
       </table>
     </div>
   </div>
 </div>

<!-- COMPANY EDIT MODAL -->
      {#if showCompanyModal}
        <div class="modal-backdrop" in:fade out:fade>
          <div class="card modal-window typo-body" in:fly={{ x: 100, duration: 300 }} out:fly={{ x: 100, duration: 300 }}>
            <p><strong>{editingUserForCompany?.first_name} {editingUserForCompany?.last_name}</strong></p>
            
            <div class="form-group">
              <label class="input-label">Company *</label>
        <div class="company-edit-container">
          <input 
            class="input-base typo-body" 
            placeholder="Type to search or create company"
            bind:value={companyModalSearch}
            on:input={fetchCompanyModalSuggestions}
            on:focus={fetchCompanyModalSuggestions}
            on:blur={() => {
              // Ensure the company field is properly synchronized
              if (editingUserForCompany) {
                editingUserForCompany.company = companyModalSearch.trim();
              }
            }}
          />
          {#if companyModalSuggestions.length > 0}
            <div class="suggestions">
              {#each companyModalSuggestions as suggestion}
                <div 
                  class="suggestion-item typo-body" 
                  on:click={() => selectCompanyModal(suggestion)}
                  on:keydown={(e) => e.key === 'Enter' && selectCompanyModal(suggestion)}
                  tabindex="0"
                  role="button"
                >
                  {suggestion}
                </div>
              {/each}
            </div>
          {/if}
        </div>
      </div>

      <div class="modal-buttons">
        <button class="button small" on:click={() => { showCompanyModal = false; editingUserForCompany = null; }}>Cancel</button>
      </div>
    </div>
  </div>
{/if}

<!-- DELETE CONFIRM MODALS -->
{#if showConfirmCompany}
  <div class="modal-backdrop" in:fade out:fade>
    <div class="card modal-window typo-body" in:fly={{ x: 100 }} out:fly={{ x: 100 }}>
      <h3>Confirm Deletion</h3>
      <p>Are you sure you want to delete the company <strong>{companyToDelete}</strong>?</p>
             <div class="modal-buttons">
         <button class="button small danger" disabled={isDeletingCompany} on:click={deleteCompany}>
           {isDeletingCompany ? 'Deleting...' : 'Yes, Delete'}
         </button>
         <button class="button small" disabled={isDeletingCompany} on:click={() => { showConfirmCompany = false; companyToDelete = ''; }}>
           Cancel
         </button>
       </div>
    </div>
  </div>
{/if}

{#if showConfirmUser}
  <div class="modal-backdrop" in:fade out:fade>
    <div class="card modal-window typo-body" in:fly={{ x: 100 }} out:fly={{ x: 100 }}>
      <h3>Confirm Deletion</h3>
      <p>Are you sure you want to delete this user?</p>
             <div class="modal-buttons">
         <button class="button small danger" disabled={isDeletingUser} on:click={deleteUser}>
           {isDeletingUser ? 'Deleting...' : 'Yes, Delete'}
         </button>
         <button class="button small" disabled={isDeletingUser} on:click={() => { showConfirmUser = false; userToDeleteId = null; }}>
           Cancel
         </button>
       </div>
    </div>
  </div>
{/if}

{#if activeActionUser}
  <div class="modal-backdrop" in:fade out:fade on:click={() => activeActionUser = null}>
    <div class="card modal-window typo-body" in:fly={{ x: 100, duration: 300 }} out:fly={{ x: 100, duration: 300 }} on:click|stopPropagation>
      <h3>User Actions</h3>
      <p><strong>{activeActionUser.first_name} {activeActionUser.last_name}</strong></p>

      <div class="modal-buttons" style="flex-direction: column; align-items: stretch;">
        <button class="button small" on:click={() => { openUserEditModal(activeActionUser); activeActionUser = null; }}>Edit User</button>
        <button class="button small" on:click={() => {
          loginAsUser(activeActionUser);
          activeActionUser = null;
        }}>Login As User</button>
        
        <button class="button small" on:click={() => {
          showPasswordResetConfirm(activeActionUser.email);
          activeActionUser = null;
        }}>Reset&nbsp;Password</button>

        <button class="button small danger" on:click={() => {
          confirmDeleteUser(activeActionUser.id);
          activeActionUser = null;
        }}>Delete User</button>

        <button class="button small" on:click={() => activeActionUser = null}>
          Cancel
        </button>
      </div>
    </div>
  </div>
{/if}

{#if activeCompany}
  <div class="modal-backdrop" in:fade out:fade on:click={() => activeCompany = null}>
    <div class="card modal-window typo-body" in:fly={{ x: 100, duration: 300 }} out:fly={{ x: 100, duration: 300 }} on:click|stopPropagation>
      <h3>Company Actions</h3>
      <p><strong>{activeCompany.company}</strong></p>
      <div class="modal-buttons" style="flex-direction: column; align-items: stretch;">
        <button class="button small" on:click={() => { 
          if (!activeCompany) return; 
          companyOldNameForEdit = activeCompany.company; 
          editCompanyName = activeCompany.company; 
          editCompanyParentId = activeCompany.parent_company_id;
          editCompanyParentSearch = activeCompany.parent_company_name || '';
          editCompanyApprovalRequired = activeCompany.approval_required_for_retest || false;
          editCompanyConsultApprovalRequired = activeCompany.approval_required_for_consult || false;
          editCompanySendReportToWorker = activeCompany.send_report_to_worker === true; // Default to false if not set
          // Extract prefix from access code (everything before the last dash and numbers)
          const accessCode = activeCompany.access_code || '';
          editCompanyAccessCodePrefix = accessCode.replace(/-\d+$/, '') || '';
          showEditCompanyModal = true; 
        }}>Edit Company</button>
        <button class="button small danger" on:click={() => { if (!activeCompany) return; confirmDeleteCompany(activeCompany.company); activeCompany = null; }}>Delete Company</button>
        <button class="button small" on:click={() => activeCompany = null}>Cancel</button>
      </div>
    </div>
  </div>
{/if}

{#if showEditCompanyModal}
  <div class="modal-backdrop" in:fade out:fade>
    <div class="card modal-window typo-body" style="max-width: 560px;" in:fly={{ x: 100, duration: 300 }} out:fly={{ x: 100, duration: 300 }}>
      <div class="form-group">
        <label class="input-label" for="edit-company-name">Company</label>
        <input id="edit-company-name" class="input-base typo-body" bind:value={editCompanyName} required />
      </div>
      <div class="form-group">
        <label class="input-label" for="edit-company-category">Category</label>
        <input 
          id="edit-company-category" 
          class="input-base typo-body category-readonly" 
          value={activeCompany?.category || ''} 
          disabled 
          readonly
          style="background-color: #f6f6f6 !important; color: #555 !important; cursor: not-allowed !important;"
        />
      </div>
      <div class="form-group">
        <label class="input-label" for="edit-company-access-code-prefix">Access Code Prefix</label>
        <input 
          id="edit-company-access-code-prefix" 
          class="input-base typo-body" 
          bind:value={editCompanyAccessCodePrefix}
          placeholder="Enter company prefix (e.g., ACME)"
          disabled={activeCompany?.category !== 'client'}
        />
        {#if activeCompany?.category !== 'client'}
          <div class="form-help">Only client companies can have access codes</div>
        {/if}
      </div>
      <div class="form-group">
        <label class="input-label" for="edit-company-parent">Parent Company</label>
        <div class="company-edit-container">
          <input 
            id="edit-company-parent"
            class="input-base typo-body" 
            placeholder="Type to search or create company"
            bind:value={editCompanyParentSearch}
            on:input={fetchParentCompanySuggestions}
            on:focus={fetchParentCompanySuggestions}
            on:blur={() => {
              // Ensure parent company is properly synchronized
              if (editCompanyParentSearch.trim() === '') {
                editCompanyParentId = null;
              }
            }}
            disabled={activeCompany?.category === 'platform' || activeCompany?.category === 'provider'}
          />
          {#if editCompanyParentSuggestions.length > 0}
            <div class="suggestions">
              {#each editCompanyParentSuggestions as suggestion}
                <div 
                  class="suggestion-item typo-body" 
                  on:click={() => selectParentCompany(suggestion)}
                  on:keydown={(e) => e.key === 'Enter' && selectParentCompany(suggestion)}
                  tabindex="0"
                  role="button"
                >
                  {suggestion}
                </div>
              {/each}
            </div>
          {/if}
        </div>
        {#if activeCompany?.category === 'platform' || activeCompany?.category === 'provider'}
          <div class="form-help">Platform and provider companies cannot have parent companies</div>
        {/if}
      </div>
             <div class="form-group">
         <label class="input-label" for="edit-company-approval">Approval Required for Retest</label>
         <div class="checkbox-field">
           <label class="checkbox-label">
             <input id="edit-company-approval" type="checkbox" bind:checked={editCompanyApprovalRequired} />
             <span class="checkbox-text">Require employer approval before retest</span>
           </label>
         </div>
       </div>
       
       <div class="form-group">
         <label class="input-label" for="edit-company-consult-approval">Approval Required for Consult</label>
         <div class="checkbox-field">
           <label class="checkbox-label">
             <input id="edit-company-consult-approval" type="checkbox" bind:checked={editCompanyConsultApprovalRequired} />
             <span class="checkbox-text">Require employer approval before consult</span>
           </label>
         </div>
       </div>
       
       <div class="form-group">
         <label class="input-label" for="edit-company-send-report">Send Report to Worker</label>
         <div class="checkbox-field">
           <label class="checkbox-label">
             <input id="edit-company-send-report" type="checkbox" bind:checked={editCompanySendReportToWorker} />
             <span class="checkbox-text">Send assessment report to the person who took the test</span>
           </label>
         </div>
       </div>
      <div class="modal-buttons">
                 <button class="button small" disabled={isUpdatingCompany} on:click={async () => {
           // Prevent double-clicking
           if (isUpdatingCompany) return;
           
           try {
             isUpdatingCompany = true;
             
             const res = await fetch(`${BASE_URL}/api/updateCompany`, {
               method: 'POST',
               headers: { 'Content-Type': 'application/json' },
               credentials: 'include',
               body: JSON.stringify({ 
                 oldName: companyOldNameForEdit, 
                 newName: editCompanyName,
                 parentCompanyId: editCompanyParentId,
                 approvalRequiredForRetest: editCompanyApprovalRequired,
                 approvalRequiredForConsult: editCompanyConsultApprovalRequired,
                 sendReportToWorker: editCompanySendReportToWorker,
                 accessCodePrefix: editCompanyAccessCodePrefix
               })
             });
             if (!res.ok) {
               const data = await res.json().catch(() => ({}));
               alert(data.error || 'Update failed');
               return;
             }
             
             // Get the updated company data from the response
             const updatedCompany = await res.json();
             
             // Update the company in the companies array
             companies = companies.map(c => c.company === companyOldNameForEdit ? { 
               ...c, 
               company: editCompanyName, 
               parent_company_id: editCompanyParentId,
               approval_required_for_retest: editCompanyApprovalRequired,
               approval_required_for_consult: editCompanyConsultApprovalRequired,
               send_report_to_worker: editCompanySendReportToWorker,
               ...(updatedCompany.access_code !== undefined && { access_code: updatedCompany.access_code })
             } : c);
             
             // Also update filteredCompanies if it exists
             filteredCompanies = filteredCompanies.map(c => c.company === companyOldNameForEdit ? { 
               ...c, 
               company: editCompanyName, 
               parent_company_id: editCompanyParentId,
               approval_required_for_retest: editCompanyApprovalRequired,
               approval_required_for_consult: editCompanyConsultApprovalRequired,
               send_report_to_worker: editCompanySendReportToWorker,
               ...(updatedCompany.access_code !== undefined && { access_code: updatedCompany.access_code })
             } : c);
             
             showEditCompanyModal = false;
             activeCompany = null;
             editCompanyParentId = null;
             editCompanyParentSearch = '';
           } catch (e) {
             console.error('updateCompany failed', e);
             alert('Server error');
           } finally {
             isUpdatingCompany = false;
           }
         }}>{isUpdatingCompany ? 'Saving...' : 'Save'}</button>
        <button class="button small" on:click={() => { 
          showEditCompanyModal = false; 
          if (!activeCompany) activeCompany = null; 
          editCompanyParentId = null;
          editCompanyParentSearch = '';
        }}>Cancel</button>
      </div>
    </div>
  </div>
{/if}

<!-- SITE MODALS -->
{#if showCreateSiteModal}
  <div class="modal-backdrop" in:fade out:fade>
    <div class="card modal-window typo-body" style="max-width: 700px;" in:fly={{ x: 100, duration: 300 }} out:fly={{ x: 100, duration: 300 }}>
      <div class="form-group">
        <label class="input-label" for="site-name">Site Name</label>
        <input id="site-name" class="input-base typo-body" style="width: 100%;" bind:value={editSiteBuffer.name} required />
      </div>
      <div class="form-group">
        <label class="input-label" for="site-company">Company</label>
        <select id="site-company" class="input-base typo-body" style="width: 100%;" bind:value={editSiteBuffer.company_id} required>
          {#each companies.filter(c => c.category === 'client') as company}
            <option value={company.company_id} selected={company.company === editSiteBuffer.company_name}>
              {company.company}
            </option>
          {/each}
        </select>
      </div>
      <div class="form-group">
        <label class="input-label" for="site-address">Address</label>
        <input id="site-address" class="input-base typo-body" style="width: 100%;" bind:value={editSiteBuffer.address} />
      </div>
      <div class="form-group">
        <label class="input-label" for="site-city">City</label>
        <input id="site-city" class="input-base typo-body" style="width: 100%;" bind:value={editSiteBuffer.city} />
      </div>
      <div class="form-group">
        <label class="input-label" for="site-state"><strong>State</strong> (Optional)</label>
        <input id="site-state" class="input-base typo-body" style="width: 100%;" bind:value={editSiteBuffer.state} />
      </div>
      <div class="form-group">
        <label class="input-label" for="site-postal">Postal Code</label>
        <input id="site-postal" class="input-base typo-body" style="width: 100%;" bind:value={editSiteBuffer.postal_code} />
      </div>
             <div class="modal-buttons">
         <button class="button small" disabled={isCreatingSite} on:click={createSite}>
           {isCreatingSite ? 'Creating...' : 'Create Site'}
         </button>
         <button class="button small" disabled={isCreatingSite} on:click={() => { showCreateSiteModal = false; editSiteBuffer = {}; }}>Cancel</button>
       </div>
    </div>
  </div>
{/if}

{#if activeSite}
  <div class="modal-backdrop" in:fade out:fade on:click={() => activeSite = null}>
    <div class="card modal-window typo-body" in:fly={{ x: 100, duration: 300 }} out:fly={{ x: 100, duration: 300 }} on:click|stopPropagation>
      <h3>Site Actions</h3>
      <p><strong>{activeSite.name}</strong></p>
      <div class="modal-buttons" style="flex-direction: column; align-items: stretch;">
        <button class="button small" on:click={() => { editingSite = activeSite; editSiteBuffer = { ...activeSite }; activeSite = null; }}>Edit Site</button>
        <button class="button small danger" on:click={() => { confirmDeleteSite(activeSite.id); activeSite = null; }}>Delete Site</button>
        <button class="button small" on:click={() => activeSite = null}>Cancel</button>
      </div>
    </div>
  </div>
{/if}

{#if editingSite}
  <div class="modal-backdrop" in:fade out:fade>
    <div class="card modal-window typo-body" style="max-width: 700px;" in:fly={{ x: 100, duration: 300 }} out:fly={{ x: 100, duration: 300 }}>
      <div class="form-group">
        <label class="input-label" for="edit-site-name">Site Name</label>
        <input id="edit-site-name" class="input-base typo-body" style="width: 100%;" bind:value={editSiteBuffer.name} required />
      </div>
      <div class="form-group">
        <label class="input-label" for="edit-site-company">Company</label>
        <select id="edit-site-company" class="input-base typo-body" style="width: 100%;" bind:value={editSiteBuffer.company_id} required>
          {#each companies.filter(c => c.category === 'client') as company}
            <option value={company.company_id}>{company.company}</option>
          {/each}
        </select>
      </div>
      <div class="form-group">
        <label class="input-label" for="edit-site-address">Address</label>
        <input id="edit-site-address" class="input-base typo-body" style="width: 100%;" bind:value={editSiteBuffer.address} />
      </div>
      <div class="form-group">
        <label class="input-label" for="edit-site-city">City</label>
        <input id="edit-site-city" class="input-base typo-body" style="width: 100%;" bind:value={editSiteBuffer.city} />
      </div>
      <div class="form-group">
        <label class="input-label" for="edit-site-state">State</label>
        <input id="edit-site-state" class="input-base typo-body" style="width: 100%;" bind:value={editSiteBuffer.state} />
      </div>
      <div class="form-group">
        <label class="input-label" for="edit-site-postal">Postal Code</label>
        <input id="edit-site-postal" class="input-base typo-body" style="width: 100%;" bind:value={editSiteBuffer.postal_code} />
      </div>
             <div class="modal-buttons">
         <button class="button small" disabled={isUpdatingSite} on:click={updateSite}>
           {isUpdatingSite ? 'Saving...' : 'Save Changes'}
         </button>
         <button class="button small" disabled={isUpdatingSite} on:click={() => { editingSite = null; editSiteBuffer = {}; }}>Cancel</button>
       </div>
    </div>
  </div>
{/if}

<!-- Password Reset Modal -->
{#if showPasswordResetModal}
  <div class="modal-backdrop" in:fade out:fade>
    <div class="card modal-window typo-body" in:fly={{ x: 100, duration: 300 }} out:fly={{ x: 100, duration: 300 }}>
      <h3>Confirm Password Reset</h3>
      <p>Are you sure you want to send a password reset email to <strong>{passwordResetEmail}</strong>?</p>
      
      {#if passwordResetMessage}
        <p class="message">{passwordResetMessage}</p>
      {/if}
      
             <div class="modal-buttons">
         <button class="button small" disabled={isResettingPassword} on:click={async () => { await resetPassword(); showPasswordResetModal = false; passwordResetEmail = ''; passwordResetMessage = ''; }}>
           {isResettingPassword ? 'Sending...' : 'Send Reset Email'}
         </button>
         <button class="button small" disabled={isResettingPassword} on:click={() => { showPasswordResetModal = false; passwordResetEmail = ''; passwordResetMessage = ''; }}>Cancel</button>
       </div>
    </div>
  </div>
{/if}

<!-- COMPANY FILTER MODAL -->
{#if showCompanyFilterModal}
  <div class="modal-backdrop" in:fade out:fade>
    <div class="card modal-window typo-body" style="max-width: 800px;" in:fly={{ x: 100, duration: 300 }} out:fly={{ x: 100, duration: 300 }}>
      <h3>Filter Companies</h3>
      <div class="filter-grid">
        <div class="form-group">
          <label class="filter-label">Company Name</label>
          <input class="input-base typo-body" bind:value={companyFilters.company} placeholder="Filter by company name" />
        </div>
        <div class="form-group">
          <label class="filter-label">Access Code</label>
          <input class="input-base typo-body" bind:value={companyFilters.access_code} placeholder="Filter by access code" />
        </div>
        <div class="form-group">
          <label class="filter-label">Category</label>
          <select class="input-base typo-body" bind:value={companyFilters.category}>
            <option value="">All Categories</option>
            <option value="client">Client</option>
            <option value="provider">Provider</option>
          </select>
        </div>
        <div class="form-group">
          <label class="filter-label">Usage Min</label>
          <input class="input-base typo-body" type="number" bind:value={companyFilters.usage_min} placeholder="Min usage" />
        </div>
        <div class="form-group">
          <label class="filter-label">Usage Max</label>
          <input class="input-base typo-body" type="number" bind:value={companyFilters.usage_max} placeholder="Max usage" />
        </div>
        <div class="form-group">
          <label class="filter-label">Users Min</label>
          <input class="input-base typo-body" type="number" bind:value={companyFilters.user_count_min} placeholder="Min users" />
        </div>
        <div class="form-group">
          <label class="filter-label">Users Max</label>
          <input class="input-base typo-body" type="number" bind:value={companyFilters.user_count_max} placeholder="Max users" />
        </div>
        <div class="form-group">
          <label class="filter-label">Workers Min</label>
          <input class="input-base typo-body" type="number" bind:value={companyFilters.worker_count_min} placeholder="Min workers" />
        </div>
        <div class="form-group">
          <label class="filter-label">Workers Max</label>
          <input class="input-base typo-body" type="number" bind:value={companyFilters.worker_count_max} placeholder="Max workers" />
        </div>
        <div class="form-group">
          <label class="filter-label">Created From</label>
          <input class="input-base typo-body" type="date" bind:value={companyFilters.created_at_from} />
        </div>
        <div class="form-group">
          <label class="filter-label">Created To</label>
          <input class="input-base typo-body" type="date" bind:value={companyFilters.created_at_to} />
        </div>
        <div class="form-group">
          <label class="filter-label">Parent Company</label>
          <input class="input-base typo-body" bind:value={companyFilters.parent_company} placeholder="Filter by parent company" />
        </div>
      </div>
      <div class="modal-buttons">
        <button class="button small" on:click={applyCompanyFilters}>Apply Filters</button>
        <button class="button small" on:click={clearCompanyFilters}>Clear All</button>
        <button class="button small" on:click={() => showCompanyFilterModal = false}>Cancel</button>
      </div>
    </div>
  </div>
{/if}

<!-- SITE FILTER MODAL -->
{#if showSiteFilterModal}
  <div class="modal-backdrop" in:fade out:fade>
    <div class="card modal-window typo-body" style="max-width: 600px;" in:fly={{ x: 100, duration: 300 }} out:fly={{ x: 100, duration: 300 }}>
      <h3>Filter Sites</h3>
      <div class="filter-grid">
        <div class="form-group">
          <label class="filter-label">Site Name</label>
          <input class="input-base typo-body" bind:value={siteFilters.name} placeholder="Filter by site name" />
        </div>
        <div class="form-group">
          <label class="filter-label">Company</label>
          <input class="input-base typo-body" bind:value={siteFilters.company} placeholder="Filter by company" />
        </div>
        <div class="form-group">
          <label class="filter-label">Address</label>
          <input class="input-base typo-body" bind:value={siteFilters.address} placeholder="Filter by address" />
        </div>
        <div class="form-group">
          <label class="filter-label">City</label>
          <input class="input-base typo-body" bind:value={siteFilters.city} placeholder="Filter by city" />
        </div>
        <div class="form-group">
          <label class="filter-label">State</label>
          <input class="input-base typo-body" bind:value={siteFilters.state} placeholder="Filter by state" />
        </div>
        <div class="form-group">
          <label class="filter-label">Status</label>
          <select class="input-base typo-body" bind:value={siteFilters.is_active}>
            <option value="">All Statuses</option>
            <option value="true">Active</option>
            <option value="false">Inactive</option>
          </select>
        </div>
      </div>
      <div class="modal-buttons">
        <button class="button small" on:click={applySiteFilters}>Apply Filters</button>
        <button class="button small" on:click={clearSiteFilters}>Clear All</button>
        <button class="button small" on:click={() => showSiteFilterModal = false}>Cancel</button>
      </div>
    </div>
  </div>
{/if}

<!-- USER FILTER MODAL -->
{#if showUserFilterModal}
  <div class="modal-backdrop" in:fade out:fade>
    <div class="card modal-window typo-body" style="max-width: 800px;" in:fly={{ x: 100, duration: 300 }} out:fly={{ x: 100, duration: 300 }}>
      <h3>Filter Users</h3>
      <div class="filter-grid">
        <div class="form-group">
          <label class="filter-label">First Name</label>
          <input class="input-base typo-body" bind:value={userFilters.first_name} placeholder="Filter by first name" />
        </div>
        <div class="form-group">
          <label class="filter-label">Last Name</label>
          <input class="input-base typo-body" bind:value={userFilters.last_name} placeholder="Filter by last name" />
        </div>
        <div class="form-group">
          <label class="filter-label">Username</label>
          <input class="input-base typo-body" bind:value={userFilters.username} placeholder="Filter by username" />
        </div>
        <div class="form-group">
          <label class="filter-label">Date of Birth From</label>
          <input class="input-base typo-body" type="date" bind:value={userFilters.date_of_birth_from} />
        </div>
        <div class="form-group">
          <label class="filter-label">Date of Birth To</label>
          <input class="input-base typo-body" type="date" bind:value={userFilters.date_of_birth_to} />
        </div>
        <div class="form-group">
          <label class="filter-label">Role</label>
          <input class="input-base typo-body" bind:value={userFilters.role} placeholder="Filter by role" />
        </div>
        <div class="form-group">
          <label class="filter-label">Site</label>
          <input class="input-base typo-body" bind:value={userFilters.site} placeholder="Filter by site" />
        </div>
        <div class="form-group">
          <label class="filter-label">Company</label>
          <input class="input-base typo-body" bind:value={userFilters.company} placeholder="Filter by company" />
        </div>
        <div class="form-group">
          <label class="filter-label">Email</label>
          <input class="input-base typo-body" bind:value={userFilters.email} placeholder="Filter by email" />
        </div>
        <div class="form-group">
          <label class="filter-label">2FA Enabled</label>
          <select class="input-base typo-body" bind:value={userFilters.two_factor_enabled}>
            <option value="">All</option>
            <option value="true">Enabled</option>
            <option value="false">Disabled</option>
          </select>
        </div>
        <div class="form-group">
          <label class="filter-label">Approver</label>
          <select class="input-base typo-body" bind:value={userFilters.is_approver}>
            <option value="">All</option>
            <option value="true">Yes</option>
            <option value="false">No</option>
          </select>
        </div>
        <div class="form-group">
          <label class="filter-label">Notify of Approvals</label>
          <select class="input-base typo-body" bind:value={userFilters.notify_of_approvals}>
            <option value="">All</option>
            <option value="true">Yes</option>
            <option value="false">No</option>
          </select>
        </div>
      </div>
      <div class="modal-buttons">
        <button class="button small" on:click={applyUserFilters}>Apply Filters</button>
        <button class="button small" on:click={clearUserFilters}>Clear All</button>
        <button class="button small" on:click={() => showUserFilterModal = false}>Cancel</button>
      </div>
    </div>
  </div>
{/if}

<!-- ALERT MODAL -->
{#if showAlertModal}
  <div class="modal-backdrop" in:fade out:fade>
    <div class="card modal-window typo-body" in:fly={{ x: 100, duration: 300 }} out:fly={{ x: 100, duration: 300 }}>
      <h3>Notification</h3>
      <p>{alertMessage}</p>
      <div class="modal-buttons">
        <button class="button small" on:click={() => showAlertModal = false}>OK</button>
      </div>
    </div>
  </div>
{/if}

<!-- BRANDING CONFIRMATION MODAL -->
{#if showBrandingConfirmModal}
  <div class="modal-backdrop" in:fade out:fade>
    <div class="card modal-window typo-body" in:fly={{ x: 100, duration: 300 }} out:fly={{ x: 100, duration: 300 }}>
      <h3>⚠️ Company Branding Not Set</h3>
      <p>
        The company <strong>{pendingUserData?.company}</strong> does not have custom branding configured yet.
      </p>
      <p>
        Users created for this company will see the default ReadyMedGo branding instead of the company's custom colors and logo.
      </p>
      <p>
        Would you like to:
      </p>
      <div class="modal-buttons" style="flex-direction: column; align-items: stretch; gap: 0.5rem;">
        <button class="button small" on:click={goToBrandingSettings}>
          Set Up Branding First
        </button>
        <button class="button small" on:click={confirmCreateUserWithoutBranding}>
          Create User Anyway
        </button>
        <button class="button small" on:click={cancelCreateUserWithoutBranding}>
          Cancel
        </button>
      </div>
    </div>
  </div>
{/if}
<style>


  /* Table container with dynamic height and conditional scrollbar */
  .table-section {
    margin-bottom: 2rem; /* Add space between sections */
    display: flex;
    flex-direction: column;
  }

  .table-container {
    border: 1px solid #ddd;
    border-radius: 8px;
    /* Remove fixed height and overflow - let content determine size */
  }




  /* Users table page wrapper - completely outside content container for true page centering */
  .users-table-page-wrapper {
    width: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    margin-top: 2rem;
    margin-bottom: 4rem; /* Add space between table and bottom of page */
  }

  /* Users table specific styling - wide enough for all columns and centered */
  .users-table-section {
    align-items: center; /* Center the table section contents */
  }

  .users-table-section .table-container {
    width: 1440px; /* Keep this */
    margin: 0 auto;
    overflow-x: hidden;
  }

  .users-table-section .table-header-bar {
    max-width: 1410px; /* Keep this the same */
    margin-left: auto;
    margin-right: auto; /* Center the header bar */
  }

  .users-table-section .employer-table {
    width: 1440px !important; /* Increase to match container */
    table-layout: fixed !important;
  }

  /* Column width constraints for users table */
  .users-table-section .employer-table th:nth-child(1), /* First */
  .users-table-section .employer-table td:nth-child(1) {
    width: 100px;
  }

  .users-table-section .employer-table th:nth-child(2), /* Last */
  .users-table-section .employer-table td:nth-child(2) {
    width: 100px;
  }

  .users-table-section .employer-table th:nth-child(3), /* Username */
  .users-table-section .employer-table td:nth-child(3) {
    width: 140px;
  }

  .users-table-section .employer-table th:nth-child(4), /* DOB */
  .users-table-section .employer-table td:nth-child(4) {
    width: 80px;
  }

  .users-table-section .employer-table th:nth-child(5), /* Role */
  .users-table-section .employer-table td:nth-child(5) {
    width: 120px;
  }

  .users-table-section .employer-table th:nth-child(6), /* Site */
  .users-table-section .employer-table td:nth-child(6) {
    width: 120px;
  }

  .users-table-section .employer-table td:nth-child(7) { /* Company */
    width: 220px; /* Increased from 180px to 220px */
  }

  .users-table-section .employer-table th:nth-child(8), /* Email */
  .users-table-section .employer-table td:nth-child(8) {
    width: 250px;
    max-width: 250px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .users-table-section .employer-table th:nth-child(9), /* 2FA */
  .users-table-section .employer-table td:nth-child(9) {
    width: 60px;
    text-align: center;
  }

  .users-table-section .employer-table th:nth-child(10), /* Approver */
  .users-table-section .employer-table td:nth-child(10) {
    width: 80px;
    text-align: center;
  }

  .users-table-section .employer-table th:nth-child(11), /* Notify */
  .users-table-section .employer-table td:nth-child(11) {
    width: 80px;
    text-align: center;
  }

  .users-table-section .employer-table th:nth-child(12), /* Actions */
  .users-table-section .employer-table td:nth-child(12) {
    width: 100px;
  }

  /* Only show scrollbar when content actually overflows */
  .table-container.overflowing {
    max-height: 60vh;
    overflow-y: auto;
    overflow-x: hidden;
  }

  /* Custom scrollbar styling - only when needed */
  .table-container.overflowing::-webkit-scrollbar {
    width: 12px;
  }

  .table-container.overflowing::-webkit-scrollbar-track {
    background: #f1f1f1;
    border-radius: 6px;
  }

  .table-container.overflowing::-webkit-scrollbar-thumb {
    background: #c1c1c1;
    border-radius: 6px;
    border: 2px solid #f1f1f1;
  }

  .table-container.overflowing::-webkit-scrollbar-thumb:hover {
    background: #a8a8a8;
  }

  /* Firefox scrollbar styling - only when needed */
  .table-container.overflowing {
    scrollbar-width: thin;
    scrollbar-color: #c1c1c1 #f1f1f1;
  }

  /* Column header highlighting */
  .sortable {
    cursor: pointer;
    user-select: none;
  }

  .sortable:hover {
    background-color: #f5f5f5;
  }
  .company-edit-container {
    position: relative;
  }

  .site-edit-container {
    position: relative;
  }

  .suggestions {
    background: white;
    border: 1px solid #ccc;
    margin-top: 4px;
    max-height: 150px;
    overflow-y: auto;
    padding: 0;
    list-style: none;
    position: absolute;
    z-index: 1000;
    width: 100%;
    box-shadow: 0 2px 4px rgba(0,0,0,0.1);
  }

  .suggestion-item {
    background: none;
    border: none;
    padding: 8px;
    cursor: pointer;
    width: 100%;
    text-align: left;
    font-family: inherit;
    font-size: inherit;
    color: inherit;
    display: block;
  }

  .suggestion-item:hover {
    background: #eee;
  }

  .suggestion-item:focus {
    background: #eee;
    outline: 2px solid #007bff;
    outline-offset: -2px;
  }

  .status-badge {
    padding: 4px 8px;
    border-radius: 12px;
    font-size: 0.75rem;
    font-weight: 500;
    text-transform: uppercase;
  }

  .status-badge.active {
    background-color: #d4edda;
    color: #155724;
    border: 1px solid #c3e6cb;
  }

  .status-badge.inactive {
    background-color: #f8d7da;
    color: #721c24;
    border: 1px solid #f5c6cb;
  }
  
  .filter-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    gap: 1rem;
    margin-bottom: 1rem;
  }
  
  .filter-grid .form-group {
    margin-bottom: 0;
  }
  
  .modal-window {
    max-height: 90vh;
    overflow-y: auto;
  }

  .form-group {
    margin-bottom: 1.5rem;
  }

  .form-group:last-child {
    margin-bottom: 0;
  }

     .table-section + .table-section {
     margin-top: 2rem;
   }

   /* Disabled button states */
   .button:disabled {
     opacity: 0.6;
     cursor: not-allowed;
     background-color: #ccc !important;
     color: #666 !important;
   }

   .button:disabled:hover {
     background-color: #ccc !important;
     color: #666 !important;
     transform: none !important;
   }

   /* Checkbox field styling */
   .checkbox-field {
     margin-top: 0.5rem;
     display: flex;
     justify-content: center;
   }

       .checkbox-label {
      display: flex;
      flex-direction: column;
      align-items: center;
    }

    /* Active filter button styling */
    .button.active {
      background-color: var(--color-primary-dark, #388e3c);
      box-shadow: 0 0 0 2px var(--color-primary-light, #e8f5e9);
    }

    /* Filter label styling - clean labels without (optional) indicators */
    .filter-label {
      display: block;
      margin-top: 0.1px;
      margin-bottom: 0.1px;
      font-weight: 600;
      color: #333;
      text-align: left;
    }

   .checkbox-label input[type="checkbox"] {
     margin: 0;
     margin-top: 0.125rem;
     flex-shrink: 0;
     width: 20px;
     height: 20px;
     cursor: pointer;
     accent-color: #007bff;
   }

   .checkbox-text {
     color: #666;
     font-size: 0.75rem;
     line-height: 1.4;
     text-align: center;
     max-width: 100%;
   }

   /* Style for disabled checkboxes in tables */
   .employer-table input[type="checkbox"] {
     width: 20px;
     height: 20px;
     cursor: pointer;
     accent-color: #007bff;
   }

   .employer-table input[type="checkbox"]:disabled {
     opacity: 0.6;
     cursor: not-allowed;
   }

   /* Companies table page wrapper - completely outside content container for true page centering */
   .companies-table-page-wrapper {
     width: 100%;
     display: flex;
     flex-direction: column;
     align-items: center;
     margin-top: 2rem;
     margin-bottom: 4rem; /* Add space between table and bottom of page */
   }

   /* Companies table specific styling - wide enough for all columns and centered */
   .companies-table-section {
     align-items: center; /* Center the table section contents */
   }

   .companies-table-section .table-container {
     width: 1440px; /* Keep this */
     margin: 0 auto;
     overflow-x: hidden;
     border: 1px solid #ddd;
     border-radius: 8px;
   }

   .companies-table-section .table-header-bar {
     max-width: 1410px; /* Keep this the same as users table */
     margin-left: auto;
     margin-right: auto; /* Center the header bar */
   }

   .companies-table-section .employer-table {
     width: 1440px !important; /* Increase to match container */
     table-layout: fixed !important;
     margin: 0 auto; /* Ensure table is centered */
   }



   /* Column width constraints for companies table */
   .companies-table-section .employer-table th:nth-child(1), /* Name */
   .companies-table-section .employer-table td:nth-child(1) {
     width: 200px;
   }

   .companies-table-section .employer-table th:nth-child(2), /* Access Code */
   .companies-table-section .employer-table td:nth-child(2) {
     width: 120px;
   }

   .companies-table-section .employer-table th:nth-child(3), /* Category */
   .companies-table-section .employer-table td:nth-child(3) {
     width: 100px;
   }

   .companies-table-section .employer-table th:nth-child(4), /* Usage */
   .companies-table-section .employer-table td:nth-child(4) {
     width: 80px;
     text-align: center;
   }

   .companies-table-section .employer-table th:nth-child(5), /* Users */
   .companies-table-section .employer-table td:nth-child(5) {
     width: 80px;
     text-align: center;
   }

   .companies-table-section .employer-table th:nth-child(6), /* Workers */
   .companies-table-section .employer-table td:nth-child(6) {
     width: 100px;
     text-align: center;
   }

   .companies-table-section .employer-table th:nth-child(7), /* Created */
   .companies-table-section .employer-table td:nth-child(7) {
     width: 100px;
   }

   .companies-table-section .employer-table th:nth-child(8), /* Parent Company */
   .companies-table-section .employer-table td:nth-child(8) {
     width: 150px;
   }

   .companies-table-section .employer-table th:nth-child(9), /* Retest Approval */
   .companies-table-section .employer-table td:nth-child(9) {
     width: 120px;
     text-align: center;
   }

   .companies-table-section .employer-table th:nth-child(10), /* Consult Approval */
   .companies-table-section .employer-table td:nth-child(10) {
     width: 120px;
     text-align: center;
   }

   .companies-table-section .employer-table th:nth-child(11), /* Send Report to Worker */
   .companies-table-section .employer-table td:nth-child(11) {
     width: 150px;
     text-align: center;
   }

   .companies-table-section .employer-table th:nth-child(12), /* Actions */
   .companies-table-section .employer-table td:nth-child(12) {
     width: 100px;
     text-align: center;
   }

  /* Force override global CSS font size for table headers - maximum specificity */
  .employer-table th.typo-body {
    font-size: 0.8rem !important;
  }

  /* Essential dropdown styles - override global CSS */
  .more-menu-container {
    position: relative !important;
  }

  .more-dropdown {
    position: absolute !important;
    top: 100% !important;
    right: 0 !important;
    background: white !important;
    border: 1px solid #ccc !important;
    border-radius: 8px !important;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15) !important;
    z-index: 9999 !important;
    min-width: 200px !important;
    display: block !important;
    visibility: visible !important;
    opacity: 1 !important;
    margin-top: 5px !important;
    overflow: hidden !important;
  }

  .dropdown-item {
    display: block !important;
    padding: 8px 12px !important;
    color: #333 !important;
    text-decoration: none !important;
    background: transparent !important;
    border: none !important;
    box-shadow: none !important;
    text-transform: none !important;
    border-radius: 0 !important;
    font-family: inherit !important;
    font-weight: 400 !important;
    line-height: 1.4 !important;
    width: 100% !important;
    text-align: left !important;
    cursor: pointer !important;
  }

  .dropdown-item:hover {
    background: #f5f5f5 !important;
  }

  /* Compact modal styling for all modals */
  .modal-window .form-group {
    margin-bottom: 0.8rem;
  }

  .modal-window .input-base {
    height: 28px;
    padding: 4px 6px;
    font-size: 0.8rem;
  }

  .modal-window .input-label {
    font-size: 0.75rem;
    margin-bottom: 0.2rem;
  }

  .modal-window .checkbox-field {
    margin-top: 0.3rem;
    gap: 0.4rem;
  }

  .modal-window .checkbox-text {
    font-size: 0.8rem;
  }

  .form-help {
    font-size: 0.75rem;
    color: #666;
    margin-top: 0.25rem;
    font-style: italic;
  }

  .modal-buttons {
    margin-top: 0.8rem;
  }

  .modal-buttons .button {
    padding: 6px 12px;
    font-size: 0.8rem;
  }

  /* User edit modal 2-column layout */
  .user-edit-modal {
    max-width: 800px !important;
  }

  .form-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.8rem 1rem;
    margin-bottom: 1rem;
  }

  .form-group-full {
    grid-column: 1 / -1;
  }

  .user-edit-modal .form-group {
    margin-bottom: 0;
  }

  .user-edit-modal .checkbox-text {
    font-size: 0.8rem;
    line-height: 1.3;
  }

  /* Site and company modal compact styling */
  .modal-window .form-group:last-child {
    margin-bottom: 0;
  }

</style>
