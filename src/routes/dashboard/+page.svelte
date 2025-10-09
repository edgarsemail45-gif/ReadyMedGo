<script lang="ts">
  import { onMount } from 'svelte';
  import { slide } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import { fade, fly } from 'svelte/transition';
  import ProfileDropdown from '$lib/components/ProfileDropdown.svelte';


  export let data: { userCategory: string; isAdmin: boolean; isApprover: boolean };

  const userCategory = data.userCategory;
  const isAdmin = data.isAdmin;
  const isApprover = data.isApprover;
  



  let companySearchTerm = '';
  let activeActionEmployee: any = null;
  let activeReportsEmployee: Employee | null = null;
  let editingWorkerId: number | null = null;
  let editWorkerBuffer: any = {};
  let companySearch = '';
  let companySuggestions: string[] = [];
  let editingCompanyField: number | null = null;
  
  // Referrer selection variables
  let referrerOptions: any[] = [];
  let referrerSuggestions: any[] = [];
  let showReferrerField = false;

  // Modal state for company editing
  let showCompanyModal = false;
  let companyModalSearch = '';
  let companyModalSuggestions: string[] = [];
  let editingWorkerForCompany: Employee | null = null;
  let showWorkerEditModal = false;
  let showCreateSiteModal = false;
  let createSiteData = { name: '', company: '', address: '', city: '', state: '', postal_code: '' };

  const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000';

  let userData: any = null;
  
  // Loading state for worker editing
  let isSavingWorker = false;

  interface AssessmentRow {
    id: number;
    selected_drugs: string;
    timestamp: string;
    phase_status?: string;
  }
  let assessmentRows: AssessmentRow[] = [];
  let accessCode = '';
  let copyFeedback = false; // Add this line for copy feedback

  interface Interaction {
    selected_drugs: string;
    level?: string;
    timestamp?: string; // ISO string
    status?: string; // Fitness status: 'Fit for Duty', 'Fit with Precautions', 'Unfit for Duty'
    extra_json?: {
      reportType?: number;
      responses?: Record<string, string>;
      drug_test_snippet?: string;
    };
  }
  interface Employee {
  id: number;
  first_name: string;
  last_name: string;
  role: string;
  site: string;
  email: string;
  date_of_birth: string;
  company?: string;
  referrer?: string;
  referrer_id?: number;
  last_use_date?: string;
  showInteractions?: boolean;
  interactions?: Interaction[];
  generatedReports?: Report[];
  uses?: number; 
  token?: string;
  can_submit?: boolean;
  access_code?: string;
  created_at?: string;
  status?: string;
  stage?: string;
  fitness_status?: string; // The actual fitness status from assessments
  // Approval-related fields
  case_type?: string;
  approval_required_for_retest?: boolean;
  approval_required_for_consult?: boolean;
  pending_approval?: boolean;
  approval_type?: string;
}

  type Report = {
    id: number;
    severity: 'Minor' | 'Moderate' | 'Major';
    created_at: string;
    file_name: string;
    download_url: string;
  };

  

  let employees: Employee[] = [];
  let filteredEmployees: Employee[] = [];
  let sortColumn: string | null = null;
  let sortAscending = true;
  let searchTerm = '';
  //let isAdminProvider = false;
  let showConfirmDelete = false;
  let workerToDeleteToken: string | null = null;
  
  // Modal states
  let showAlertModal = false;
  let showConfirmModal = false;
  let alertMessage = '';
  let confirmMessage = '';
  let confirmCallback: (() => void) | null = null;
  
  // Phase Status modal state
  let showJourneyModal = false;
  let activeJourneyEmployee: Employee | null = null;
  let journeyModalPosition = { x: 0, y: 0 };

  // Current Status modal state
  let showCurrentStatusModal = false;
  let activeCurrentStatusEmployee: Employee | null = null;
  let currentStatusModalPosition = { x: 0, y: 0 };

  // Filter state
  let showFilterModal = false;
  let filterCriteria = {
    company: '',
    referrer: '',
    role: '',
    site: '',
    status: '',
    access_code: ''
  };



  /************************************************
   * Lifecycle
   ************************************************/

   onMount(loadAccessCode);


onMount(async () => {
  try {
    await fetchAssessments();
    await fetchWorkersWithAssessments();
    await fetchGeneratedReports();

    // Add click outside listener to hide suggestions
    document.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      if (!target.closest('.company-input-wrapper') && !target.closest('.site-input-wrapper') && !target.closest('.suggestions')) {
        hideCompanySuggestions();
        if (editWorkerBuffer.site_suggestions) {
          editWorkerBuffer.site_suggestions = [];
        }
      }
    });
  } catch (err) {
    console.error('Error in onMount:', err);
  }
});



function confirmDeleteWorker(token: string) {
  workerToDeleteToken = token;
  showConfirmDelete = true;
}



async function deleteWorker() {
  if (!workerToDeleteToken) return;

  try {
    const res = await fetch(`${BASE_URL}/api/archiveWorker`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ token: workerToDeleteToken })
    });

    if (!res.ok) {
      const err = await res.json();
      showAlert(err.error || 'Failed to delete worker');
    } else {
      // Remove from both arrays and refresh data from server
      employees = employees.filter(e => e.token !== workerToDeleteToken);
      filteredEmployees = filteredEmployees.filter(e => e.token !== workerToDeleteToken);
      
      // Refresh data from server to ensure consistency
      await fetchWorkersWithAssessments();
    }
  } catch (err) {
    console.error(err);
    showAlert('Server error deleting worker');
  } finally {
    showConfirmDelete = false;
    workerToDeleteToken = null;
  }
}

async function resetUses(token: string) {
  console.log('Reset button clicked for token:', token);
  showConfirm('Are you sure you want to reset this worker\'s submission limit?', async () => {
    console.log('Confirm dialog accepted, making API call...');
    try {
      const res = await fetch(`${BASE_URL}/api/reactivateWorker`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token })
      });

      console.log('API response status:', res.status);
      
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        console.error('API error:', err);
        showAlert(err.error || 'Error resetting uses');
        return;
      }

      console.log('Reset successful, refreshing data...');
      showAlert('Submission access has been reset.');
      await fetchWorkersWithAssessments();
    } catch (error) {
      console.error('Error in resetUses:', error);
      showAlert('Network error occurred while resetting.');
    }
  });
}

async function loadAccessCode() {
  try {
    const res = await fetch(`${BASE_URL}/api/me`, {
      credentials: 'include'
    });
    const text = await res.text();
    const data = JSON.parse(text);

    accessCode = data.client_access_code;
    
    // Also set userData from the same response
    userData = data;
    
    // Always show referrer field
    showReferrerField = true;
    

  } catch (err) {
    console.error('Failed to fetch access code:', err);
  }
}

  function copyAccessCode() {
    navigator.clipboard.writeText(accessCode);
    copyFeedback = true; // Set feedback to true on copy
    setTimeout(() => {
      copyFeedback = false; // Reset feedback after 2 seconds
    }, 2000);
  }

  function startEditWorker(emp: Employee) {
    editingWorkerId = emp.id;
    editWorkerBuffer = { 
      first_name: emp.first_name,
      last_name: emp.last_name,
      role: emp.role,
      site: emp.site,
      email: emp.email,
      date_of_birth: emp.date_of_birth,
      company: emp.company,
      referrerId: emp.referrer_id || ''
    };
  }

  function cancelEditWorker() {
    editingWorkerId = null;
    editWorkerBuffer = {};
    showWorkerEditModal = false;
    editingWorkerForCompany = null;
  }

  async function saveWorker() {
    // Prevent double-clicking
    if (isSavingWorker) return;
    
    // Validate required fields
    if (!editWorkerBuffer.first_name?.trim()) {
      showAlert('First name is required');
      return;
    }
    if (!editWorkerBuffer.last_name?.trim()) {
      showAlert('Last name is required');
      return;
    }
    if (!editWorkerBuffer.company?.trim()) {
      showAlert('Company is required');
      return;
    }

    if (!editWorkerBuffer.email?.trim()) {
      showAlert('Email is required');
      return;
    }
    if (!editWorkerBuffer.date_of_birth) {
      showAlert('Date of birth is required');
      return;
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(editWorkerBuffer.email.trim())) {
      showAlert('Please enter a valid email address');
      return;
    }

    // Set loading state
    isSavingWorker = true;

    try {
      const res = await fetch(`${BASE_URL}/api/updateWorker`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          workerId: editingWorkerId,
          ...editWorkerBuffer,
          referrerId: editWorkerBuffer.referrerId || null,
          phone_number: editWorkerBuffer.phone_number || null
        })
      });

      if (!res.ok) {
        const errorData = await res.json();
        showAlert(errorData.error || 'Failed to update worker');
        return;
      }

      // Update the employee in the local array
      const idx = employees.findIndex(e => e.id === editingWorkerId);
      if (idx !== -1) {
        employees[idx] = { ...employees[idx], ...editWorkerBuffer };
        // Also update filteredEmployees if it exists
        const filteredIdx = filteredEmployees.findIndex(e => e.id === editingWorkerId);
        if (filteredIdx !== -1) {
          filteredEmployees[filteredIdx] = { ...filteredEmployees[filteredIdx], ...editWorkerBuffer };
        }
        // Trigger reactivity for both arrays
        employees = [...employees];
        filteredEmployees = [...filteredEmployees];
      }

      editingWorkerId = null;
      editWorkerBuffer = {};
      editingCompanyField = null;
      showWorkerEditModal = false;
      showAlert('Worker updated successfully');
    } catch (err) {
      console.error('Error updating worker:', err);
      showAlert('Server error updating worker');
    } finally {
      isSavingWorker = false;
    }
  }

  async function fetchCompanySuggestions() {
    const raw = companySearch.trim();
    if (raw.length < 1) {
      companySuggestions = [];
      return;
    }

    try {
      const query = encodeURIComponent(raw);
      const url = `${BASE_URL}/api/clients?category=client&query=${query}`;

      const res = await fetch(url, { credentials: 'include' });
      const data = await res.json();

      const matches = Array.isArray(data) 
        ? data.map((c: { company_name: string }) => c.company_name)
        : [];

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
      editWorkerBuffer.company = name;
      companySearch = '';
      companySuggestions = [];
    }
  }

  // Modal company search functions
  async function fetchCompanyModalSuggestions() {
    const raw = companyModalSearch.trim();
    
    if (raw.length < 1) {
      companyModalSuggestions = [];
      // If company field is cleared, also clear the editWorkerBuffer.company
      if (editWorkerBuffer.company !== raw) {
        editWorkerBuffer.company = raw;
      }
      return;
    }

    try {
      const query = encodeURIComponent(raw);
      const res = await fetch(`${BASE_URL}/api/clients?category=client&query=${query}`, { credentials: 'include' });
      const data = await res.json();

      const matches = Array.isArray(data) 
        ? data.map((c: { company_name: string }) => c.company_name)
        : [];

      const createOption = `+ Create Company`;
      companyModalSuggestions = [...matches, createOption];
    } catch (err) {
      console.error('Company lookup failed:', err);
      companyModalSuggestions = [`+ Create Company`];
    }
  }

  async function selectCompanyModal(name: string) {
    if (name.startsWith('+ Create Company')) {
      const raw = companyModalSearch.trim();
      window.location.href = `/create-company?name=${encodeURIComponent(raw)}&from=${encodeURIComponent(window.location.pathname)}`;
    } else {
      editWorkerBuffer.company = name;
      companyModalSearch = name; // Keep the selected company visible
      companyModalSuggestions = [];
      showCompanyModal = false;
      editingWorkerForCompany = null;
      // Clear referrer selection when company changes
      editWorkerBuffer.referrerId = '';
      // Load sites and referrers for the selected company
      await loadSitesForCompany();
      await loadReferrerOptions(name);
    }
  }

  function openCompanyModal(emp: Employee) {
    editingWorkerForCompany = emp;
    companyModalSearch = emp.company || '';
    companyModalSuggestions = [];
    showCompanyModal = true;
  }

  async function openWorkerEditModal(emp: Employee) {
    editingWorkerId = emp.id;
    
    // Format date for HTML date input (YYYY-MM-DD)
    let formattedDate = '';
    if (emp.date_of_birth) {
      const date = new Date(emp.date_of_birth);
      if (!isNaN(date.getTime())) {
        formattedDate = date.toISOString().split('T')[0];
      }
    }
    
    editWorkerBuffer = {
      first_name: emp.first_name,
      last_name: emp.last_name,
      role: emp.role,
      site: emp.site,
      site_search: emp.site,
      site_suggestions: [],
      email: emp.email,
      phone_number: emp.phone_number || '',
      date_of_birth: formattedDate,
      company: emp.company,
      referrerId: emp.referrer_id || '',
      referrerName: emp.referrer || emp.referrer_name || ''
    };
    companyModalSearch = emp.company || ''; // Initialize search with current company
    editingWorkerForCompany = emp;
    
    // Load referrer options if needed
    if (showReferrerField) {
      await loadReferrerOptions();
      
      // Pre-select referrer for referrer users only when creating new workers (not editing existing ones)
      // This logic is handled in the create-worker page, not here in the edit modal
    }
    
    // Load sites for the company if one is selected
    if (emp.company) {
      await loadSitesForCompany();
    }
    
    showWorkerEditModal = true;
  }

  async function selectCompanyInline(name: string) {
    if (name.startsWith('+ Create Company')) {
      const raw = companyModalSearch.trim();
      window.location.href = `/create-company?name=${encodeURIComponent(raw)}&from=${encodeURIComponent(window.location.pathname)}`;
    } else {
      editWorkerBuffer.company = name;
      companyModalSearch = name; // Set the selected company name in the input field
      companyModalSuggestions = [];
      // Clear site when company changes
      editWorkerBuffer.site = '';
      editWorkerBuffer.site_search = '';
      editWorkerBuffer.site_suggestions = [];
      // Load sites for the selected company
      await loadSitesForCompany();
    }
  }

  function hideCompanySuggestions() {
    companyModalSuggestions = [];
  }

  // Referrer suggestion functions
  async function fetchReferrerSuggestions() {
    const searchTerm = editWorkerBuffer.referrerName?.trim();
    if (!searchTerm || searchTerm.length < 1) {
      referrerSuggestions = [];
      return;
    }

    try {
      let url = `${BASE_URL}/api/referrers`;
      if (editWorkerBuffer.company) {
        url += `?company=${encodeURIComponent(editWorkerBuffer.company)}`;
      }
      
      const res = await fetch(url, { credentials: 'include' });
      if (!res.ok) {
        console.error('Failed to fetch referrers');
        return;
      }
      const data = await res.json();
      
      // Filter referrers based on search term
      referrerSuggestions = data.filter((referrer: any) => 
        `${referrer.first_name} ${referrer.last_name}`.toLowerCase().includes(searchTerm.toLowerCase()) ||
        referrer.company_name.toLowerCase().includes(searchTerm.toLowerCase())
      );
    } catch (err) {
      console.error('Error fetching referrers:', err);
      referrerSuggestions = [];
    }
  }

  function selectReferrer(referrer: any) {
    editWorkerBuffer.referrerId = referrer.id;
    editWorkerBuffer.referrerName = `${referrer.first_name} ${referrer.last_name}`;
    referrerSuggestions = [];
  }

  function hideReferrerSuggestions() {
    referrerSuggestions = [];
  }

  // Load referrer options for non-client users
  async function loadReferrerOptions(companyName?: string) {
    try {
      let url = `${BASE_URL}/api/referrers`;
      if (companyName) {
        url += `?company=${encodeURIComponent(companyName)}`;
      }
      
      const res = await fetch(url, { credentials: 'include' });
      if (!res.ok) {
        console.error('Failed to fetch referrers');
        return;
      }
      const data = await res.json();
      referrerOptions = data;
    } catch (err) {
      console.error('Error fetching referrers:', err);
    }
  }

  async function createSite() {
    try {
      // Get company ID from company name
      const companyRes = await fetch(`${BASE_URL}/api/clients?category=client&query=${encodeURIComponent(createSiteData.company)}`, { credentials: 'include' });
      const companyData = await companyRes.json();
      const companyId = companyData.find((c: any) => c.company_name === createSiteData.company)?.id;

      if (!companyId) {
        showAlert('Company not found');
        return;
      }

              // Prepare data with company_id instead of company name
      const siteData = {
        name: createSiteData.name,
        company_id: companyId,
        address: createSiteData.address,
        city: createSiteData.city,
        state: createSiteData.state,
        postal_code: createSiteData.postal_code
      };
      
      console.log('Creating site with data:', siteData);

      const response = await fetch(`${BASE_URL}/api/sites`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(siteData)
      });

      if (!response.ok) {
        const error = await response.json();
        showAlert(error.error || 'Failed to create site');
        return;
      }

      const result = await response.json();
      showAlert('Site created successfully!');
      
      // Auto-populate the site field in the edit worker modal
      editWorkerBuffer.site = result.name;
      editWorkerBuffer.site_search = result.name;
      
      // Close the create site modal
      showCreateSiteModal = false;
      
      // Clear the form
      createSiteData = { name: '', company: '', address: '', city: '', state: '', postal_code: '' };
      
      // Clear site suggestions
      editWorkerBuffer.site_suggestions = [];
    } catch (err) {
      console.error('Error creating site:', err);
      showAlert('Server error creating site');
    }
  }

  function openCreateSiteModal() {
    createSiteData.company = editWorkerBuffer.company || '';
    showCreateSiteModal = true;
  }

  async function loadSitesForCompany() {
    if (!editWorkerBuffer.company) {
      editWorkerBuffer.site_suggestions = [];
      return;
    }

    try {
      // Get company ID first
      const companyRes = await fetch(`${BASE_URL}/api/clients?category=client&query=${encodeURIComponent(editWorkerBuffer.company)}`, { credentials: 'include' });
      const companyData = await companyRes.json();
      const companyId = companyData.find((c: any) => c.company_name === editWorkerBuffer.company)?.id;

      if (!companyId) {
        editWorkerBuffer.site_suggestions = [];
        return;
      }

      // Get sites for this company
      const sitesRes = await fetch(`${BASE_URL}/api/sites?company_id=${companyId}`, { credentials: 'include' });
      const sitesData = await sitesRes.json();

      const siteNames = sitesData.map((s: any) => s.name);
      editWorkerBuffer.site_suggestions = siteNames;
    } catch (err) {
      console.error('Site lookup failed:', err);
      editWorkerBuffer.site_suggestions = [];
    }
  }

  async function fetchSiteModalSuggestions() {
    // This function is no longer needed for the select dropdown
    // but keeping it for backward compatibility
    await loadSitesForCompany();
  }

  function selectSiteModal(name: string) {
    if (name.startsWith('+ Create Site')) {
      openCreateSiteModal();
    } else {
      editWorkerBuffer.site = name;
      editWorkerBuffer.site_search = ''; // Clear search after selection
      editWorkerBuffer.site_suggestions = [];
    }
  }

  function startEditCompany(emp: Employee) {
    editingCompanyField = emp.id;
    companySearch = emp.company || '';
    companySuggestions = [];
  }

  // Modal helper functions
  function showAlert(message: string) {
    alertMessage = message;
    showAlertModal = true;
  }

  function showConfirm(message: string, callback: () => void) {
    confirmMessage = message;
    confirmCallback = callback;
    showConfirmModal = true;
  }



    function formatDate(dt: string) {
    return new Date(dt).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  }

  // Resend link modal state
  let showResendModal = false;
  let resendEmployee: Employee | null = null;
  let resendEmail = true;
  let resendSms = false;
  let resendPhoneNumber = '';
  let isResending = false;

  function openResendModal(emp: Employee) {
    resendEmployee = emp;
    resendEmail = true; // Default to email
    resendSms = false; // Default to no SMS
    resendPhoneNumber = emp.phone_number || ''; // Use existing phone if available
    showResendModal = true;
  }

  function updateResendMethod() {
    // This function can be used to update communication method if needed
  }

  function validateResendPhoneNumber(phone: string): boolean {
    if (!phone) return false;
    const e164Regex = /^\+[1-9]\d{1,14}$/;
    return e164Regex.test(phone);
  }

  function formatResendPhoneNumber(phone: string): string {
    if (!phone) return '';
    
    const digits = phone.replace(/\D/g, '');
    
    if (phone.startsWith('+')) {
      return validateResendPhoneNumber(phone) ? phone : '';
    }
    
    if (digits.length === 10) {
      return `+1${digits}`;
    } else if (digits.length === 11 && digits.startsWith('1')) {
      return `+${digits}`;
    } else if (digits.length >= 10) {
      return `+${digits}`;
    }
    
    return '';
  }

  async function sendWorkerLink() {
    if (!resendEmployee) return;

    // Validate phone number if SMS is selected
    if (resendSms) {
      if (!resendPhoneNumber) {
        showAlert('Please enter a phone number for SMS.');
        return;
      }
      
      const formattedPhone = formatResendPhoneNumber(resendPhoneNumber);
      if (!formattedPhone || !validateResendPhoneNumber(formattedPhone)) {
        showAlert('Please enter a valid phone number (e.g., +1234567890).');
        return;
      }
    }

    isResending = true;

    try {
      const res = await fetch(`${BASE_URL}/api/resendWorkerLink`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ 
          workerId: resendEmployee.id,
          emailWorker: resendEmail,
          smsWorker: resendSms,
          phoneNumber: resendSms ? formatResendPhoneNumber(resendPhoneNumber) : null
        })
      });

      const resData = await res.json();

      if (res.ok) {
        // Show appropriate success message
        let successMessage = 'Worker link sent';
        if (resData.emailSent && resData.smsSent) {
          successMessage = `Worker link sent via email and SMS to **${resendEmployee.first_name} ${resendEmployee.last_name}**`;
        } else if (resData.emailSent) {
          successMessage = `Worker link sent via email to **${resendEmployee.first_name} ${resendEmployee.last_name}** (${resendEmployee.email})`;
        } else if (resData.smsSent) {
          successMessage = `Worker link sent via SMS to **${resendEmployee.first_name} ${resendEmployee.last_name}**`;
        } else {
          successMessage = 'Worker link sent (communication not sent - check configuration)';
        }
        showAlert(successMessage);
        showResendModal = false;
      } else {
        showAlert(resData.error || 'Failed to send worker link');
      }
    } catch (err) {
      console.error('Error sending worker link:', err);
      showAlert('Server error while sending link');
    } finally {
      isResending = false;
    }
  }

async function fetchGeneratedReports() {
  try {
    await Promise.all(
      employees.map(async (emp) => {
        const res = await fetch(
          `${BASE_URL}/api/workerReports?workerId=${emp.id}`,
          { credentials: 'include' }
        );
        if (res.ok) {
          const files: Report[] = await res.json();
          emp.generatedReports = files;
        }
      })
    );
    employees = [...employees];
  } catch (err) {
    console.error('Error fetching worker reports:', err);
  }
}

/**
 * Fetch workers with their most recent assessment data
 */
async function fetchWorkersWithAssessments() {
  try {
    // Fetch the workers list with all data included
    const res = await fetch(`${BASE_URL}/api/workers`, { credentials: 'include' });
    if (!res.ok) {
      const errorData = await res.json();
      showAlert(errorData.error || 'Failed to load workers');
      return;
    }
    const data: Employee[] = await res.json();
    

    
    employees = data;
    filteredEmployees = [...employees]; // Initialize filtered employees
  } catch (err) {
    console.error('Error fetching workers', err);
    showAlert('Server error fetching workers');
  }
}





  /************************************************
   * Data Fetch for Employee role
   ************************************************/
  async function fetchAssessments() {
    try {
      const res = await fetch(`${BASE_URL}/api/assessments`, { credentials: 'include' });
      if (!res.ok) {
        const errorData = await res.json();
        showAlert(errorData.error || 'Failed to load assessments');
        return;
      }
      const data = await res.json();
      assessmentRows = data; // keep ISO, format on display
    } catch (err) {
      console.error('Error fetching assessments:', err);
      showAlert('Server error fetching assessments');
    }
  }

  /************************************************
   * Navigation / Logout
   ************************************************/
  function goToTool() {
    window.location.href = '/tool';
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
        case 'patient_name': {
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
        case 'company': {
          const valA = a.company || '';
          const valB = b.company || '';
          const res = valA.localeCompare(valB);
          return sortAscending ? res : -res;
        }

        case 'date_of_birth': {
          const res = a.date_of_birth.localeCompare(b.date_of_birth);
          return sortAscending ? res : -res;
        }
        case 'last_use_date': {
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

        case 'access_code': {
          const valA = a.access_code || '';
          const valB = b.access_code || '';
          const res = valA.localeCompare(valB);
          return sortAscending ? res : -res;
        }
        case 'referrer': {
          const valA = a.referrer || '';
          const valB = b.referrer || '';
          const res = valA.localeCompare(valB);
          return sortAscending ? res : -res;
        }
        default:
          return 0;
      }
    });

    // Update filteredEmployees to maintain consistency with the sorted employees
    filteredEmployees = [...employees];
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
    // Backend returns UTC timestamps, frontend converts to user's timezone
    const date = new Date(isoString);
    const timezone = userData?.timezone || 'UTC';
    console.log('🔍 Timezone Debug:', {
      isoString,
      userDataTimezone: userData?.timezone,
      usingTimezone: timezone,
      utcTime: date.toISOString(),
      localTime: date.toLocaleString('en-GB', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: timezone
      })
    });
    return date.toLocaleString('en-GB', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: timezone
    });
  }

  function formatInteractionDate(isoString?: string) {
    if (!isoString) return '';
    // Backend returns UTC timestamps, frontend converts to user's timezone
    const date = new Date(isoString);
    return date.toLocaleString('en-GB', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: userData?.timezone || 'UTC'
    });
  }

  function formatDateDDMMYYYY(isoString?: string) {
    if (!isoString) return '';
    // Backend returns UTC timestamps, frontend converts to user's timezone
    const date = new Date(isoString);
    return date.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      timeZone: userData?.timezone || 'UTC'
    });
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
   * CRITICAL: Status is determined by REPORT TYPE, not severity level
   */
  function getStatusForMostRecentDate(emp: Employee) {
    // Use the fitness_status directly from the API response
    if (emp.fitness_status) {
      switch (emp.fitness_status) {
        case 'Unfit for Duty':
          return { cssClass: 'unfit-for-duty', text: 'Unfit for Duty' };
        case 'Fit with Precautions':
          return { cssClass: 'fit-with-precautions', text: 'Fit with Precautions' };
        case 'Fit for Duty':
          return { cssClass: 'fit-for-duty', text: 'Fit for Duty' };
        default:
          return { cssClass: 'fit-for-duty', text: 'Fit for Duty' };
      }
    }

    // If no fitness_status and no assessment submitted, show unsubmitted
    if (!emp.last_use_date) {
      return { cssClass: 'unsubmitted', text: 'Assessment Not Submitted' };
    }

    // If no fitness_status but assessment exists, default to Fit for Duty
    return { cssClass: 'fit-for-duty', text: 'Fit for Duty' };
  }

  function statusClass(emp: Employee): string {
    const s = getStatusForMostRecentDate(emp);
    return s ? s.cssClass : '';
  }

  function statusText(emp: Employee): string {
    const s = getStatusForMostRecentDate(emp);
    return s ? s.text : '';
  }

  function getStatusIcon(emp: Employee): string {
    const s = getStatusForMostRecentDate(emp);
    if (!s) return '—';
    switch (s.cssClass) {
      case 'fit-for-duty': return '✓';
      case 'fit-with-precautions': return '—';
      case 'unfit-for-duty': return '✕';
      case 'unsubmitted': return '?';
      default: return '✓';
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
  function filterEmployees() {
    if (!searchTerm.trim()) {
      filteredEmployees = [...employees];
    } else {
      const search = searchTerm.toLowerCase();
      filteredEmployees = employees.filter(employee => 
        employee.first_name.toLowerCase().includes(search) ||
        employee.last_name.toLowerCase().includes(search) ||
        employee.role.toLowerCase().includes(search) ||
        (employee.company && employee.company.toLowerCase().includes(search)) ||
        (employee.referrer && employee.referrer.toLowerCase().includes(search)) ||
        (employee.site && employee.site.toLowerCase().includes(search))
      );
    }
  }

  // Phase Status modal functions
  let phaseStatusTimeout: ReturnType<typeof setTimeout>;
  
  function showPhaseStatus(emp: Employee, event: MouseEvent) {
    // Clear any existing timeout
    if (phaseStatusTimeout) {
      clearTimeout(phaseStatusTimeout);
    }
    
    // Small delay to prevent rapid firing
    phaseStatusTimeout = setTimeout(() => {
      activeJourneyEmployee = emp;
      journeyModalPosition = calculateModalPosition(event.clientX, event.clientY, 300, 250); // width: 300, height: 250 (smaller)
      showJourneyModal = true;
    }, 50);
  }

  function hidePhaseStatus() {
    showJourneyModal = false;
    activeJourneyEmployee = null;
    // Clear timeout when hiding
    if (phaseStatusTimeout) {
      clearTimeout(phaseStatusTimeout);
    }
  }

  // Current Status modal functions
  let currentStatusTimeout: ReturnType<typeof setTimeout>;
  
  function showCurrentStatus(emp: Employee, event: MouseEvent) {
    // Clear any existing timeout
    if (currentStatusTimeout) {
      clearTimeout(currentStatusTimeout);
    }
    
    // Small delay to prevent rapid firing
    currentStatusTimeout = setTimeout(() => {
      activeCurrentStatusEmployee = emp;
      currentStatusModalPosition = calculateModalPosition(event.clientX, event.clientY, 320, 280); // width: 320, height: 280
      showCurrentStatusModal = true;
    }, 50);
  }

  function hideCurrentStatus() {
    showCurrentStatusModal = false;
    activeCurrentStatusEmployee = null;
    // Clear timeout when hiding
    if (currentStatusTimeout) {
      clearTimeout(currentStatusTimeout);
    }
  }

  // Calculate modal position to keep it within viewport bounds
  function calculateModalPosition(mouseX: number, mouseY: number, modalWidth: number, modalHeight: number) {
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    
    // Header height (approximately 80px) and some padding
    const topBound = 100;
    // Bottom bound with some padding
    const bottomBound = viewportHeight - 50;
    
    let x = mouseX;
    let y = mouseY;
    
    // Adjust X position if modal would go off right edge
    if (x + modalWidth > viewportWidth - 20) {
      x = viewportWidth - modalWidth - 20;
    }
    
    // Adjust X position if modal would go off left edge
    if (x < 20) {
      x = 20;
    }
    
    // Smart Y positioning: decide whether to show above or below cursor
    const spaceAbove = mouseY - topBound;
    const spaceBelow = bottomBound - mouseY;
    
    if (spaceAbove >= modalHeight) {
      // Enough space above cursor - position modal above
      y = mouseY - modalHeight;
    } else if (spaceBelow >= modalHeight) {
      // Enough space below cursor - position modal below
      y = mouseY + 20; // Small offset from cursor
    } else {
      // Not enough space in either direction - fit it in the available space
      if (spaceAbove > spaceBelow) {
        // More space above - position above with clipping
        y = topBound;
      } else {
        // More space below - position below with clipping
        y = bottomBound - modalHeight;
      }
    }
    
    // Final bounds check to ensure modal stays within viewport
    if (y < topBound) {
      y = topBound;
    }
    if (y + modalHeight > bottomBound) {
      y = bottomBound - modalHeight;
    }
    
    return { x, y };
  }

  // Get journey steps for a worker
  function getJourneySteps(emp: Employee) {
    // Determine the current status and build appropriate journey steps
    // Use stage from assessments (most recent record, regardless of active status)
    const status = emp.stage || 'awaiting-submission';
    const caseType = emp.case_type || 'initial';
    
    // For retest cases, we need to be more careful about what we consider "completed"
    // Only consider steps completed if they relate to the current assessment, not previous ones
    const isRetest = caseType === 'retest';
    const hasCurrentSubmission = status !== 'awaiting-submission' && emp.last_use_date;

    // Build steps based on status
    let steps = [
      { 
        id: 'created', 
        label: 'Worker Created', 
        status: 'completed', 
        date: emp.created_at,
        description: 'Worker has been created and is ready for use'
      },
      { 
        id: 'awaiting', 
        label: isRetest ? 'Awaiting Retest Submission' : 'Awaiting Submission', 
        status: status === 'awaiting-submission' ? 'current' : 'completed', 
        date: emp.created_at,
        description: isRetest 
          ? 'Retest case is waiting for user to submit the medication assessment tool'
          : 'Worker is waiting for user to submit the medication assessment tool'
      },
      { 
        id: 'submitted', 
        label: isRetest ? 'Retest Complete' : 'Assessment Complete', 
        status: hasCurrentSubmission ? 'completed' : (status === 'awaiting-submission' ? 'pending' : 'completed'), 
        date: emp.last_use_date,
        description: isRetest 
          ? 'User has completed the retest medication assessment tool'
          : 'User has completed the medication assessment tool'
      }
    ];

    // Add status-specific steps
    if (status === 'report-sent') {
      // Standard report case (no approval needed)
      steps.push({
        id: 'report',
        label: isRetest ? 'Retest Report Sent' : 'Report Sent',
        status: 'current',
        date: emp.last_use_date,
        description: isRetest 
          ? 'Retest report has been generated and sent to the user'
          : 'Report has been generated and sent to the user'
      });
    } else if (status === 'awaiting-employer-ok') {
      // Case awaiting approval (consult or retest)
      // Use approval_type to determine if it's a retest or clinical approval
      const isRetestApproval = emp.approval_type === 'retest';
      const isClinicalApproval = emp.approval_type === 'consult' || emp.approval_type === 'clinical';
      
      steps.push(
        {
          id: 'report',
          label: isRetest ? 'Retest Report Sent' : 'Report Sent',
          status: 'completed',
          date: emp.last_use_date,
          description: isRetest 
            ? 'Retest report has been generated and sent' 
            : 'Report has been generated and sent'
        },
        {
          id: 'approval',
          label: 'Awaiting Approval',
          status: 'current',
          date: undefined,
          description: isRetestApproval 
            ? 'Retest approval required from employer' 
            : 'Clinical case approval required from employer'
        }
      );
    } else if (status === 'consult-approved') {
      // Consult case that was approved (either instantly or manually)
      const isRetestApproval = emp.approval_type === 'retest';
      
      steps.push(
        {
          id: 'report',
          label: 'Report Sent',
          status: 'completed',
          date: emp.last_use_date,
          description: 'Report has been generated and sent'
        },
        {
          id: 'approval',
          label: 'Awaiting Approval',
          status: 'completed',
          date: emp.last_use_date,
          description: isRetestApproval 
            ? 'Retest approval required from employer' 
            : 'Clinical case approval required from employer'
        },
        {
          id: 'consult-approved',
          label: 'Consult Approved',
          status: 'current',
          date: emp.last_use_date,
          description: 'Consultation case has been approved and is ready for completion'
        }
      );
    } else if (status === 'consult-complete') {
      // Consult case that has been marked as complete
      const isRetestApproval = emp.approval_type === 'retest';
      
      steps.push(
        {
          id: 'report',
          label: 'Report Sent',
          status: 'completed',
          date: emp.last_use_date,
          description: 'Report has been generated and sent'
        },
        {
          id: 'approval',
          label: 'Awaiting Approval',
          status: 'completed',
          date: emp.last_use_date,
          description: isRetestApproval 
            ? 'Retest approval required from employer' 
            : 'Clinical case approval required from employer'
        },
        {
          id: 'consult-approved',
          label: 'Consult Approved',
          status: 'completed',
          date: emp.last_use_date,
          description: 'Consultation case has been approved'
        },
        {
          id: 'consult-complete',
          label: 'Consult Complete',
          status: 'current',
          date: emp.last_use_date,
          description: 'Consultation case has been completed'
        }
      );
    } else if (status === 'retest-approved') {
      // Retest case that was approved (either instantly or manually)
      steps.push(
        {
          id: 'report',
          label: 'Retest Report Sent',
          status: 'completed',
          date: emp.last_use_date,
          description: 'Retest report has been generated and sent'
        },
        {
          id: 'approval',
          label: 'Awaiting Approval',
          status: 'completed',
          date: emp.last_use_date,
          description: 'Retest approval required from employer'
        },
        {
          id: 'retest-approved',
          label: 'Retest Approved',
          status: 'current',
          date: emp.last_use_date,
          description: 'Retest case has been approved and completed'
        }
      );
      
      // Check if there's a new retest record created after approval
      if (emp.status === 'awaiting-submission' && emp.case_type === 'retest') {
        steps.push({
          id: 'new-retest',
          label: 'New Retest Created',
          status: 'current',
          date: undefined,
          description: 'New retest case has been created and is awaiting submission'
        });
      }
    } else if (status === 'consult-rejected') {
      // Consult case that was rejected
      steps.push(
        {
          id: 'report',
          label: 'Report Sent',
          status: 'completed',
          date: emp.last_use_date,
          description: 'Report has been generated and sent'
        },
        {
          id: 'approval',
          label: 'Awaiting Approval',
          status: 'completed',
          date: emp.last_use_date,
          description: 'Clinical case approval required from employer'
        },
        {
          id: 'consult-rejected',
          label: 'Consult Rejected',
          status: 'current',
          date: emp.last_use_date,
          description: 'Consultation case has been rejected'
        }
      );
    } else if (status === 'retest-rejected') {
      // Retest case that was rejected
      steps.push(
        {
          id: 'report',
          label: 'Retest Report Sent',
          status: 'completed',
          date: emp.last_use_date,
          description: 'Retest report has been generated and sent'
        },
        {
          id: 'approval',
          label: 'Awaiting Approval',
          status: 'completed',
          date: emp.last_use_date,
          description: 'Retest approval required from employer'
        },
        {
          id: 'retest-rejected',
          label: 'Retest Rejected',
          status: 'current',
          date: emp.last_use_date,
          description: 'Retest case has been rejected'
        }
      );
    } else if (status === 'rejected') {
      // General rejection case
      const isRetestApproval = emp.approval_type === 'retest';
      
      steps.push(
        {
          id: 'report',
          label: 'Report Sent',
          status: 'completed',
          date: emp.last_use_date,
          description: 'Report has been generated and sent'
        },
        {
          id: 'approval',
          label: 'Awaiting Approval',
          status: 'completed',
          date: emp.last_use_date,
          description: isRetestApproval 
            ? 'Retest approval required from employer' 
            : 'Clinical case approval required from employer'
        },
        {
          id: 'rejected',
          label: 'Case Rejected',
          status: 'current',
          date: emp.last_use_date,
          description: 'Case has been rejected'
        }
      );
    } else if (hasCurrentSubmission) {
      // Generic case - add basic "Report Sent" step
      steps.push({
        id: 'report',
        label: isRetest ? 'Retest Report Sent' : 'Report Sent',
        status: 'completed',
        date: emp.last_use_date,
        description: isRetest 
          ? 'Retest report has been generated and sent'
          : 'Report has been generated and sent'
      });
    }
    
    return steps;
  }

  // Get the current active stage for a worker
  function getCurrentStage(emp: Employee) {
    const steps = getJourneySteps(emp);
    return steps.find(step => step.status === 'current');
  }

  // Get description for each status
  function getStatusDescription(status: string | undefined): string {
    if (!status) return 'Status: Unknown';
    
    switch (status) {
      case 'awaiting-submission':
        return 'Worker is waiting for user to submit the medication assessment tool';
      case 'report-sent':
        return 'Standard report has been generated and sent to the user';
      case 'consult-sent':
        return 'Consultation report has been generated and sent';
      case 'awaiting-employer-ok':
        return 'Consultation report sent, waiting for employer approval';
      default:
        return 'Status: ' + status;
    }
  }

  // Apply filters function
  function applyFilters() {
    filteredEmployees = employees.filter(emp => {
      if (filterCriteria.company && !emp.company?.toLowerCase().includes(filterCriteria.company.toLowerCase())) return false;
      if (filterCriteria.referrer && !emp.referrer?.toLowerCase().includes(filterCriteria.referrer.toLowerCase())) return false;
      if (filterCriteria.role && !emp.role.toLowerCase().includes(filterCriteria.role.toLowerCase())) return false;
      if (filterCriteria.site && !emp.site?.toLowerCase().includes(filterCriteria.site.toLowerCase())) return false;
      if (filterCriteria.status && !emp.status?.toLowerCase().includes(filterCriteria.status.toLowerCase())) return false;

      if (filterCriteria.access_code && !emp.access_code?.toLowerCase().includes(filterCriteria.access_code.toLowerCase())) return false;
      return true;
    });
    showFilterModal = false;
  }

  // Clear filters function
  function clearFilters() {
    filterCriteria = {
      company: '',
      referrer: '',
      role: '',
      site: '',
      status: '',
      access_code: ''
    };
    filteredEmployees = [...employees];
    showFilterModal = false;
  }
</script>



<!-- Top Bar -->
<div class="top-bar">
  <!-- Left: Access Code -->
  <div class="top-bar-left">
    {#if accessCode && userCategory !== 'provider'}
      <div class="access-code-pill">
        <span class="typo-body">Code: <strong>{accessCode}</strong></span>
        <button class="button copy-button" on:click={copyAccessCode}>
          {copyFeedback ? 'Copied!' : 'Copy'}
        </button>
      </div>
    {/if}
  </div>

  <!-- Center: Logo -->
  <div class="logo"><img src="/logo.svg" alt="ReadyMedGo" class="logo-image" /></div>

  <!-- Right: Admin Tools, Contact Us, Profile -->
  <div class="top-bar-right">
        {#if isAdmin}
      <button
        class="button"
        on:click={() => (window.location.href = '/admin')}
      >
        Admin Tools
      </button>
    {/if}
    <button class="button" on:click={() => window.location.href = '/contact-us-secure'}>Contact Us</button>
    <ProfileDropdown />
  </div>
</div>


<div class="content-container">
  <div class="employer-panel">
    <h2 class="typo-subtitle">Workers</h2>
    

    
        <div class="table-section">
          <div class="table-header-bar">
            <div class="search-filter-group">
              <input
                type="text"
                placeholder="Search..."
                class="input-base search-input typo-body"
                bind:value={searchTerm}
                on:input={filterEmployees}
              />
                      <button
          class="button small"
          class:active={Object.values(filterCriteria).some(v => v !== '' && v !== null && v !== undefined)}
          on:click={() => showFilterModal = true}
        >
          Filter {Object.values(filterCriteria).some(v => v !== '' && v !== null && v !== undefined) ? '●' : ''}
        </button>
            </div>

            <div class="button-group">
              {#if isApprover}
                <button
                  class="button small"
                  on:click={() => (window.location.href = '/approvals')}
                >
                  Approvals
                </button>
              {/if}
                          <button
              class="button small"
              on:click={() => (window.location.href = '/assessments')}
            >
              Assessments
            </button>
              <button
                class="button small"
                on:click={() => (window.location.href = '/create-worker')}
              >
                New Worker
              </button>
            </div>
          </div>
          
          <div class="table-container">
            <table class="employer-table">
             <thead>
         <tr>
           <th class="typo-body"></th>
           <th on:click={() => sortBy('patient_name')} class="sortable typo-body" data-sort={sortColumn === 'patient_name' ? (sortAscending ? 'asc' : 'desc') : ''}>
             Name
           </th>
           <th on:click={() => sortBy('company')} class="sortable typo-body" data-sort={sortColumn === 'company' ? (sortAscending ? 'asc' : 'desc') : ''}>
             Company
           </th>
           <th on:click={() => sortBy('role')} class="sortable typo-body" data-sort={sortColumn === 'role' ? (sortAscending ? 'asc' : 'desc') : ''}>
             Role
           </th>
           <th on:click={() => sortBy('site')} class="sortable typo-body" data-sort={sortColumn === 'site' ? (sortAscending ? 'asc' : 'desc') : ''}>
             Site
           </th>
           <th on:click={() => sortBy('date_of_birth')} class="sortable typo-body" data-sort={sortColumn === 'date_of_birth' ? (sortAscending ? 'asc' : 'desc') : ''}>
             Date of Birth
           </th>
           <th on:click={() => sortBy('last_use_date')} class="sortable typo-body" data-sort={sortColumn === 'last_use_date' ? (sortAscending ? 'asc' : 'desc') : ''}>
             Last Use Date
           </th>
           <th on:click={() => sortBy('status')} class="sortable typo-body" data-sort={sortColumn === 'status' ? (sortAscending ? 'asc' : 'desc') : ''}>
             Status
           </th>
           <th on:click={() => sortBy('status')} class="sortable typo-body" data-sort={sortColumn === 'status' ? (sortAscending ? 'asc' : 'desc') : ''}>
             Stage
           </th>
           <th on:click={() => sortBy('access_code')} class="sortable typo-body" data-sort={sortColumn === 'access_code' ? (sortAscending ? 'asc' : 'desc') : ''}>
             Access Code
           </th>
           <th on:click={() => sortBy('referrer')} class="sortable typo-body" data-sort={sortColumn === 'referrer' ? (sortAscending ? 'asc' : 'desc') : ''}>
             Referrer
           </th>
           <th class="typo-body button-cell"></th>
         </tr>
       </thead>

      <tbody>
        {#each filteredEmployees as emp, idx}
          <tr>
            <td class="button-cell">
              {#if emp.can_submit}
                <span style="color: green; font-size: 2em; text-shadow: 0 0 8px limegreen;">●</span>
              {:else}
                <span style="color: red; font-size: 2em; text-shadow: 0 0 8px crimson;">●</span>
              {/if}
            </td>
                          <td class="typo-body" title="{emp.first_name} {emp.last_name}">
                            <a href="/worker?workerId={emp.id}" class="worker-link">
                              {emp.first_name} {emp.last_name}
                            </a>
                          </td>
            <td class="typo-body" title="{emp.company}">{emp.company}</td>
            <td class="typo-body" title="{emp.role}">{emp.role}</td>
            <td class="typo-body" title="{emp.site}">{emp.site}</td>
            <td class="typo-body" title="{formatDateDDMMYYYY(emp.date_of_birth)}">{formatDateDDMMYYYY(emp.date_of_birth)}</td>
            <td class="typo-body" title="{formatDateTimeDDMMYYYY_HHMM(emp.last_use_date)}">{formatDateTimeDDMMYYYY_HHMM(emp.last_use_date)}</td>
              <td class="typo-body status-cell" 
                  on:mouseenter={(e) => showCurrentStatus(emp, e)}
                  on:mouseleave={hideCurrentStatus}
                  title="{statusText(emp)}">
                <div class="status-icon-container">
                  <div class="status-icon-pill {statusClass(emp)}"></div>
                  <div class="status-icon {statusClass(emp)}">
                    {getStatusIcon(emp)}
                  </div>
                </div>
              </td>
              <td class="typo-body phase-status-cell" 
                  on:mouseenter={(e) => showPhaseStatus(emp, e)}
                  on:mouseleave={hidePhaseStatus}
                  title="Stage from most recent submitted assessment record: {emp.stage || '—'}">
                <span class="phase-status-text">{emp.stage || '—'}</span>
              </td>
              <td class="typo-body" title="{emp.access_code || '—'}">{emp.access_code || '—'}</td>
              <td class="typo-body" title="{emp.referrer || '—'}">{emp.referrer || '—'}</td>
              <td class="button-cell">
                <button class="button small" on:click={() => activeActionEmployee = emp}>
                  ⋯
                </button>
              </td>

          
      
      </tr>

          {#if emp.showInteractions}
            <tr class="{isLastEmployee(emp, idx) ? 'last-dropdown' : ''}">
              <td colspan="13" class="interaction-details">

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
  </div>
</div>

      {#if showCompanyModal}
        <div class="modal-backdrop" in:fade out:fade>
          <div class="card modal-window typo-body" in:fly={{ x: 100, duration: 300 }} out:fly={{ x: 100, duration: 300 }}>
            <p><strong>{editingWorkerForCompany?.first_name} {editingWorkerForCompany?.last_name}</strong></p>
            
            <div class="form-group">
              <label class="input-label" for="company-modal-input">Company *</label>
        <div class="company-edit-container">
          <input 
            id="company-modal-input"
            class="input-base typo-body" 
            placeholder="Type to search or create company"
            bind:value={companyModalSearch}
            on:input={fetchCompanyModalSuggestions}
            on:focus={fetchCompanyModalSuggestions}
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
        <button class="button small" on:click={() => { showCompanyModal = false; editingWorkerForCompany = null; }}>Cancel</button>
      </div>
    </div>
  </div>
{/if}

{#if activeActionEmployee}
  <div class="modal-backdrop" in:fade out:fade on:click={() => activeActionEmployee = null}>
    <div class="card modal-window typo-body" in:fly={{ x: 100, duration: 300 }} out:fly={{ x: 100, duration: 300 }} on:click|stopPropagation>
      <h3>Worker Actions</h3>
      <p><strong>{activeActionEmployee.first_name} {activeActionEmployee.last_name}</strong></p>
      <div class="modal-buttons" style="flex-direction: column; align-items: stretch;">
        <button class="button small" on:click={() => { openWorkerEditModal(activeActionEmployee); activeActionEmployee = null; }}>Edit Worker</button>
        <button class="button small" on:click={() => resetUses(activeActionEmployee.token)}>Reset</button>
        <button class="button small" on:click={() => { openResendModal(activeActionEmployee); activeActionEmployee = null; }}>Resend Tool</button>
        <button class="button small" on:click={() => { activeReportsEmployee = activeActionEmployee; activeActionEmployee = null; }}>
          View Reports
        </button>

        {#if userCategory === 'provider' || userCategory === 'admin'}
          <button class="button small danger" on:click={() => { confirmDeleteWorker(activeActionEmployee.token); activeActionEmployee = null; }}>Delete Worker</button>
        {/if}
        <button class="button small" on:click={() => activeActionEmployee = null}>Cancel</button>
      </div>
    </div>
  </div>
{/if}

{#if activeReportsEmployee}
  <div class="modal-backdrop" in:fade out:fade on:click={() => activeReportsEmployee = null}>
    <div class="card modal-window typo-body" style="max-width: 480px;" in:fly={{ x: 100, duration: 300 }} out:fly={{ x: 100, duration: 300 }} on:click|stopPropagation>
      <h3>Report Records</h3>
      <p><strong>{activeReportsEmployee.first_name} {activeReportsEmployee.last_name}</strong></p>

      {#if activeReportsEmployee.generatedReports?.length}
        {#each activeReportsEmployee.generatedReports as rep}
          <div class="report-pill">
            <span class="severity-pill {rep.severity}">
              {rep.severity === 'Minor' ? '✓' : rep.severity === 'Moderate' ? '—' : rep.severity === 'Major' ? '✕' : '?'}
            </span>
            <span class="typo-body">{formatDate(rep.created_at)}</span>
            <a class="button small" href={`${BASE_URL}${rep.download_url}`} target="_blank" rel="noopener">Download</a>
          </div>
        {/each}
      {:else}
        <p class="typo-body" style="color: #777; margin-top: 16px;">No Reports Available</p>
      {/if}

      <button class="button small" style="margin-top:16px;" on:click={() => activeReportsEmployee = null}>Close</button>
    </div>
  </div>
{/if}

{#if showWorkerEditModal}
  <div class="modal-backdrop" in:fade out:fade>
    <div class="card modal-window typo-body" style="max-width: 900px;" in:fly={{ x: 100, duration: 300 }} out:fly={{ x: 100, duration: 300 }} on:click|stopPropagation>
      
      <div class="modal-form-grid">
        <div class="modal-form-column">
          <div class="form-group">
            <label class="input-label" for="r-first">First Name</label>
            <input id="r-first" class="input-base typo-body" bind:value={editWorkerBuffer.first_name} required />
          </div>

          <div class="form-group">
            <label class="input-label" for="r-last">Last Name</label>
            <input id="r-last" class="input-base typo-body" bind:value={editWorkerBuffer.last_name} required />
          </div>

          <div class="form-group">
            <label class="input-label" for="r-email">Email</label>
            <input id="r-email" class="input-base typo-body" type="email" bind:value={editWorkerBuffer.email} required />
          </div>

          <div class="form-group">
            <label class="input-label" for="r-phone">Phone Number</label>
            <input id="r-phone" class="input-base typo-body" type="tel" bind:value={editWorkerBuffer.phone_number} placeholder="+1234567890" />
          </div>

          <div class="form-group">
            <label class="input-label" for="r-dob">Date of Birth</label>
            <input id="r-dob" class="input-base typo-body" type="date" bind:value={editWorkerBuffer.date_of_birth} required />
          </div>
        </div>

        <div class="modal-form-column">
          <div class="form-group">
            <label class="input-label" for="ref-company">Company</label>
            
            <div class="company-input-wrapper">
              <input 
                id="ref-company"
                class="input-base typo-body" 
                placeholder="Type to search or create company"
                bind:value={companyModalSearch}
                readonly={userCategory === 'referrer'}
                on:input={userCategory !== 'referrer' ? fetchCompanyModalSuggestions : undefined}
                on:focus={userCategory !== 'referrer' ? fetchCompanyModalSuggestions : undefined}
                on:blur={userCategory !== 'referrer' ? () => {
                  setTimeout(hideCompanySuggestions, 150);
                  // Ensure editWorkerBuffer.company is synchronized with companyModalSearch
                  if (companyModalSearch.trim() !== editWorkerBuffer.company) {
                    editWorkerBuffer.company = companyModalSearch.trim();
                  }
                } : undefined}
                required
              />
              {#if editWorkerBuffer.company && userCategory !== 'referrer'}
                <span 
                  class="remove-company-btn" 
                  on:click={() => { editWorkerBuffer.company = ''; companyModalSearch = ''; }}
                  title="Remove selected company"
                >
                  ×
                </span>
              {/if}
            </div>
            
            {#if companyModalSuggestions.length > 0}
              <div class="suggestions">
                {#each companyModalSuggestions as suggestion}
                  <div 
                    class="suggestion-item typo-body" 
                    on:click={() => selectCompanyInline(suggestion)}
                    on:keydown={(e) => e.key === 'Enter' && selectCompanyInline(suggestion)}
                    tabindex="0"
                    role="button"
                    class:admin-only={suggestion.startsWith('+ Create')}
                    data-admin={data.isAdmin}
                  >
                    {suggestion}
                  </div>
                {/each}
              </div>
            {/if}
          </div>

          {#if showReferrerField}
            <div class="form-group">
              <label class="input-label" for="r-referrer">Referrer</label>
              
              <div class="referrer-input-wrapper">
                <input 
                  id="r-referrer"
                  class="input-base typo-body" 
                  placeholder="Type to search referrer"
                  bind:value={editWorkerBuffer.referrerName}
                  readonly={userCategory === 'referrer'}
                  on:input={userCategory !== 'referrer' ? fetchReferrerSuggestions : undefined}
                  on:focus={userCategory !== 'referrer' ? fetchReferrerSuggestions : undefined}
                  on:blur={userCategory !== 'referrer' ? () => {
                    setTimeout(hideReferrerSuggestions, 150);
                    // Ensure editWorkerBuffer.referrerId is synchronized
                    if (editWorkerBuffer.referrerName.trim() !== editWorkerBuffer.referrerName) {
                      // Clear referrer if name doesn't match
                      editWorkerBuffer.referrerId = '';
                    }
                  } : undefined}
                />
                {#if editWorkerBuffer.referrerName && userCategory !== 'referrer'}
                  <span 
                    class="remove-referrer-btn" 
                    on:click={() => { editWorkerBuffer.referrerName = ''; editWorkerBuffer.referrerId = ''; }}
                    title="Remove selected referrer"
                  >
                    ×
                  </span>
                {/if}
              </div>
              
              {#if referrerSuggestions.length > 0}
                <div class="suggestions">
                  {#each referrerSuggestions as suggestion}
                    <div 
                      class="suggestion-item typo-body" 
                      on:click={() => selectReferrer(suggestion)}
                      on:keydown={(e) => e.key === 'Enter' && selectReferrer(suggestion)}
                      tabindex="0"
                      role="button"
                    >
                      {suggestion.first_name} {suggestion.last_name}
                    </div>
                  {/each}
                </div>
              {/if}
            </div>
          {/if}

          <div class="form-group">
            <label class="input-label" for="r-role">Role</label>
            <input id="r-role" class="input-base typo-body" bind:value={editWorkerBuffer.role} />
          </div>

          <div class="form-group">
            <label class="input-label site-optional" for="r-site">Site</label>
            {#if !editWorkerBuffer.company}
              <small class="typo-caption" style="color: #666; margin-top: 0.25rem; display: block;">
                Select a company first to choose a site
              </small>
            {/if}
            
            <select 
              id="r-site"
              class="input-base typo-body" 
              bind:value={editWorkerBuffer.site}
              disabled={!editWorkerBuffer.company}
              style={!editWorkerBuffer.company ? "background-color: #f5f5f5; color: #666;" : ""}
            >
              <option value="">Select a site</option>
              {#each editWorkerBuffer.site_suggestions || [] as suggestion}
                <option value={suggestion}>{suggestion}</option>
              {/each}
            </select>
          </div>
        </div>
      </div>

      <div class="modal-buttons">
        <button class="button small" disabled={isSavingWorker} on:click={saveWorker}>
          {isSavingWorker ? 'Saving...' : 'Save'}
        </button>
        <button class="button small" disabled={isSavingWorker} on:click={cancelEditWorker}>Cancel</button>
      </div>
    </div>
  </div>
{/if}

<!-- Create Site Modal -->
{#if showCreateSiteModal}
  <div class="modal-backdrop" in:fade out:fade>
    <div class="card modal-window typo-body" style="max-width: 700px;" in:fly={{ x: 100, duration: 300 }} out:fly={{ x: 100, duration: 300 }} on:click|stopPropagation>
      <div class="form-group">
        <label class="input-label" for="site-name">Site Name</label>
        <input id="site-name" class="input-base typo-body" style="width: 100%;" bind:value={createSiteData.name} required />
      </div>
      <div class="form-group">
        <label class="input-label" for="site-company">Company</label>
        <select id="site-company" class="input-base typo-body" style="width: 100%;" bind:value={createSiteData.company} required>
          <option value={createSiteData.company}>{createSiteData.company}</option>
        </select>
      </div>
      <div class="form-group">
        <label class="input-label" for="site-address">Address</label>
        <input id="site-address" class="input-base typo-body" style="width: 100%;" bind:value={createSiteData.address} />
      </div>
      <div class="form-group">
        <label class="input-label" for="site-city">City</label>
        <input id="site-city" class="input-base typo-body" style="width: 100%;" bind:value={createSiteData.city} />
      </div>
      <div class="form-group">
        <label class="input-label" for="site-state"><strong>State</strong> (Optional)</label>
        <input id="site-state" class="input-base typo-body" style="width: 100%;" bind:value={createSiteData.state} />
      </div>
      <div class="form-group">
        <label class="input-label" for="site-postal">Postal Code</label>
        <input id="site-postal" class="input-base typo-body" style="width: 100%;" bind:value={createSiteData.postal_code} />
      </div>
      <div class="modal-buttons">
        <button class="button small" on:click={createSite}>Create Site</button>
        <button class="button small" on:click={() => { showCreateSiteModal = false; createSiteData = { name: '', company: '', address: '', city: '', state: '', postal_code: '' }; }}>Cancel</button>
      </div>
    </div>
  </div>
{/if}




{#if showConfirmDelete}
  <div class="modal-backdrop" in:fade out:fade>
    <div
      class="card modal-window typo-body"
      in:fly={{ x: 100, duration: 300 }}
      out:fly={{ x: 100, duration: 300 }}
    >
      <h3>Confirm Deletion</h3>
      <p>Are you sure you want to delete this worker?</p>

      <div class="modal-buttons">
        <button class="button small danger" on:click={deleteWorker}>Yes, Delete</button>
        <button
          class="button small"
          on:click={() => {
            showConfirmDelete = false;
            workerToDeleteToken = null;
          }}
        >
          Cancel
        </button>
      </div>
    </div>
  </div>
{/if}

<!-- Alert Modal -->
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

<!-- Confirm Modal -->
{#if showConfirmModal}
  <div class="modal-backdrop" in:fade out:fade>
    <div class="card modal-window typo-body" in:fly={{ x: 100, duration: 300 }} out:fly={{ x: 100, duration: 300 }}>
      <h3>Confirm Action</h3>
      <p>{confirmMessage}</p>
      <div class="modal-buttons">
        <button class="button small danger" on:click={() => { confirmCallback?.(); showConfirmModal = false; }}>Yes</button>
        <button class="button small" on:click={() => showConfirmModal = false}>Cancel</button>
      </div>
    </div>
  </div>
{/if}

<!-- Phase Status Modal -->
{#if showJourneyModal && activeJourneyEmployee}
  <div class="journey-modal" 
       style="left: {journeyModalPosition.x}px; top: {journeyModalPosition.y}px"
       in:fly={{ y: -10, duration: 200 }} 
       out:fly={{ y: -10, duration: 200 }}>
    <div class="journey-header">
      <h4>Worker Journey</h4>
      <p class="journey-subtitle">{activeJourneyEmployee.first_name} {activeJourneyEmployee.last_name}</p>
      
      <!-- Current Stage Indicator -->
      {#if getCurrentStage(activeJourneyEmployee)}
        <div class="current-stage-indicator">
          <span class="current-stage-label">Current Stage:</span>
          <span class="current-stage-name">{getCurrentStage(activeJourneyEmployee)?.label}</span>
        </div>
      {/if}
    </div>
    
    <div class="journey-timeline">
      {#each getJourneySteps(activeJourneyEmployee) as step, index}
        <div class="journey-step {step.status}">
          <div class="step-indicator">
            {#if step.status === 'completed'}
              <span class="step-icon">✓</span>
            {:else if step.status === 'current'}
              <span class="step-icon current">●</span>
            {:else}
              <span class="step-icon pending">○</span>
            {/if}
          </div>
          <div class="step-content">
            <div class="step-label">{step.label}</div>
            <div class="step-description">{step.description}</div>
                        {#if step.date}
              <div class="step-date">{formatDateTimeDDMMYYYY_HHMM(step.date)}</div>
            {:else}
              <div class="step-date">—</div>
            {/if}
          </div>
          {#if index < getJourneySteps(activeJourneyEmployee).length - 1}
            <div class="step-connector"></div>
          {/if}
        </div>
      {/each}
    </div>

    <!-- Approval Status Section -->
    {#if activeJourneyEmployee.pending_approval}
      <div class="approval-status-section">
        <div class="approval-header">
          <h5>Approval Status</h5>
        </div>
        
        <div class="approval-item pending">
          <div class="approval-icon">⏳</div>
          <div class="approval-content">
            <div class="approval-title">Pending Approval</div>
            <div class="approval-description">
              {#if activeJourneyEmployee.approval_type === 'retest'}
                Retest approval required from employer
              {:else if activeJourneyEmployee.approval_type === 'clinical'}
                Clinical case approval required from employer
              {:else}
                Approval required from employer
              {/if}
            </div>
          </div>
        </div>
      </div>
    {/if}
  </div>
{/if}

<!-- Current Status Modal -->
{#if showCurrentStatusModal && activeCurrentStatusEmployee}
  <div class="current-status-modal" 
       style="left: {currentStatusModalPosition.x}px; top: {currentStatusModalPosition.y}px"
       in:fly={{ y: -10, duration: 200 }} 
       out:fly={{ y: -10, duration: 200 }}>
    <div class="current-status-header">
      <h4>Current Status</h4>
      <p class="current-status-subtitle">{activeCurrentStatusEmployee.first_name} {activeCurrentStatusEmployee.last_name}</p>
    </div>
    
    <div class="current-status-content">
      <!-- Assessment Not Submitted Status -->
      <div class="status-option {getStatusForMostRecentDate(activeCurrentStatusEmployee)?.cssClass === 'unsubmitted' ? 'current' : ''}">
        <div class="status-icon-container">
          <div class="status-icon-pill unsubmitted"></div>
          <div class="status-icon unsubmitted">?</div>
        </div>
        <div class="status-name">Assessment Not Submitted</div>
        {#if getStatusForMostRecentDate(activeCurrentStatusEmployee)?.cssClass === 'unsubmitted'}
          <div class="current-label">Current Status</div>
        {/if}
      </div>

      <!-- Fit for Duty Status -->
      <div class="status-option {getStatusForMostRecentDate(activeCurrentStatusEmployee)?.cssClass === 'fit-for-duty' ? 'current' : ''}">
        <div class="status-icon-container">
          <div class="status-icon-pill fit-for-duty"></div>
          <div class="status-icon fit-for-duty">✓</div>
        </div>
        <div class="status-name">Fit for Duty</div>
        {#if getStatusForMostRecentDate(activeCurrentStatusEmployee)?.cssClass === 'fit-for-duty'}
          <div class="current-label">Current Status</div>
        {/if}
      </div>
      
      <!-- Fit with Precautions Status -->
      <div class="status-option {getStatusForMostRecentDate(activeCurrentStatusEmployee)?.cssClass === 'fit-with-precautions' ? 'current' : ''}">
        <div class="status-icon-container">
          <div class="status-icon-pill fit-with-precautions"></div>
          <div class="status-icon fit-with-precautions">—</div>
        </div>
        <div class="status-name">Fit with Precautions</div>
        {#if getStatusForMostRecentDate(activeCurrentStatusEmployee)?.cssClass === 'fit-with-precautions'}
          <div class="current-label">Current Status</div>
        {/if}
      </div>
      
      <!-- Unfit for Duty Status -->
      <div class="status-option {getStatusForMostRecentDate(activeCurrentStatusEmployee)?.cssClass === 'unfit-for-duty' ? 'current' : ''}">
        <div class="status-icon-container">
          <div class="status-icon-pill unfit-for-duty"></div>
          <div class="status-icon unfit-for-duty">✕</div>
        </div>
        <div class="status-name">Unfit for Duty</div>
        {#if getStatusForMostRecentDate(activeCurrentStatusEmployee)?.cssClass === 'unfit-for-duty'}
          <div class="current-label">Current Status</div>
        {/if}
      </div>
    </div>
  </div>
{/if}

<!-- Resend Tool Modal -->
{#if showResendModal && resendEmployee}
  <div class="modal-backdrop" in:fade out:fade>
    <div class="card modal-window typo-body" style="max-width: 500px;" in:fly={{ x: 100, duration: 300 }} out:fly={{ x: 100, duration: 300 }}>
      <h3>Resend Tool</h3>
      <p><strong>{resendEmployee.first_name} {resendEmployee.last_name}</strong></p>
      
      <div class="form-group">
        <div class="checkbox-field">
          <label class="checkbox-label" for="resend-email">
            <input 
              id="resend-email" 
              type="checkbox" 
              bind:checked={resendEmail}
              on:change={updateResendMethod}
            />
            <span class="checkbox-text">Email tool to worker</span>
          </label>
        </div>
        <div class="checkbox-field">
          <label class="checkbox-label" for="resend-sms" style="opacity: 0.5; pointer-events: none;">
            <input 
              id="resend-sms" 
              type="checkbox" 
              bind:checked={resendSms}
              on:change={updateResendMethod}
              disabled
            />
            <span class="checkbox-text">SMS tool to worker</span>
          </label>
        </div>
        {#if resendSms && !resendPhoneNumber}
          <p class="typo-caption" style="color: #ff6b6b; margin-top: 8px;">
            ⚠️ Phone number required for SMS
          </p>
        {/if}
      </div>

      {#if resendSms}
        <div class="form-group">
          <label class="input-label" for="resend-phone">Phone Number</label>
          <input 
            id="resend-phone" 
            class="input-base typo-body" 
            type="tel" 
            bind:value={resendPhoneNumber} 
            placeholder="+1234567890"
            on:input={() => {
              const formatted = formatResendPhoneNumber(resendPhoneNumber);
              if (formatted && formatted !== resendPhoneNumber) {
                resendPhoneNumber = formatted;
              }
            }}
          />
        </div>
      {/if}

      <div class="modal-buttons">
        <button 
          class="button small" 
          disabled={isResending || (resendSms && !resendPhoneNumber)}
          on:click={sendWorkerLink}
        >
          {isResending ? 'Sending...' : 'Send'}
        </button>
        <button 
          class="button small" 
          disabled={isResending}
          on:click={() => { showResendModal = false; resendEmployee = null; }}
        >
          Cancel
        </button>
      </div>
    </div>
  </div>
{/if}

<!-- Filter Modal -->
{#if showFilterModal}
  <div class="modal-backdrop" in:fade out:fade>
    <div class="card modal-window typo-body" style="max-width: 800px;" in:fly={{ x: 100, duration: 300 }} out:fly={{ x: 100, duration: 300 }}>
      <h3>Filter Workers</h3>
      <div class="filter-grid">
        <div class="filter-column">
          <div class="form-group">
            <label class="filter-label">Company</label>
            <input class="input-base typo-body" bind:value={filterCriteria.company} placeholder="Filter by company" />
          </div>
          <div class="form-group">
            <label class="filter-label">Referrer</label>
            <input class="input-base typo-body" bind:value={filterCriteria.referrer} placeholder="Filter by referrer" />
          </div>
          <div class="form-group">
            <label class="filter-label">Role</label>
            <input class="input-base typo-body" bind:value={filterCriteria.role} placeholder="Filter by role" />
          </div>
        </div>
        <div class="filter-column">
          <div class="form-group">
            <label class="filter-label">Site</label>
            <input class="input-base typo-body" bind:value={filterCriteria.site} placeholder="Filter by site" />
          </div>
          <div class="form-group">
            <label class="filter-label">Status</label>
            <input class="input-base typo-body" bind:value={filterCriteria.status} placeholder="Filter by status" />
          </div>

        </div>
      </div>
      <div class="form-group">
        <label class="filter-label">Access Code</label>
        <input class="input-base typo-body" bind:value={filterCriteria.access_code} placeholder="Filter by access code" />
      </div>
      <div class="modal-buttons">
        <button class="button small" on:click={applyFilters}>Apply Filters</button>
        <button class="button small" on:click={clearFilters}>Clear All</button>
        <button class="button small" on:click={() => showFilterModal = false}>Cancel</button>
      </div>
    </div>
  </div>
{/if}

<style>
  /* Search and filter group */
  .search-filter-group {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .search-filter-group .search-input {
    width: 250px;
    font-size: 0.85rem !important;
  }

  /* Filter grid for modal */
  .filter-grid {
    display: flex;
    gap: 1.5rem;
    margin-bottom: 1rem;
  }
  
  .filter-column {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }
  
  .filter-grid .form-group {
    margin-bottom: 0;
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

  .company-edit-container {
    position: relative;
  }

  .company-input-wrapper {
    position: relative;
    display: block;
    width: 100%;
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
    width: 100%;
    box-sizing: border-box;
    position: absolute;
    top: 100%;
    left: 0;
    z-index: 1000;
    border-radius: 4px;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
  }

  .suggestions li {
    padding: 8px;
    cursor: pointer;
  }

  .suggestions li:hover {
    background: #eee;
  }

  .suggestion-item {
    background: none;
    border: none;
    padding: 8px;
    cursor: pointer;
    width: 100%;
    text-align: left;
    font-family: inherit;
    font-size: 0.9rem;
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

  .remove-company-btn {
    position: absolute;
    right: 8px;
    top: 50%;
    transform: translateY(-50%);
    background: none;
    border: none;
    cursor: pointer;
    font-size: 16px;
    color: #666;
    z-index: 1;
    padding: 0;
    margin: 0;
  }

  .remove-company-btn:hover {
    color: #333;
  }



  .site-input-wrapper {
    position: relative;
    display: inline-block;
    width: 100%;
  }

  .remove-site-btn {
    position: absolute;
    right: 8px;
    top: 50%;
    transform: translateY(-50%);
    background: none;
    border: none;
    cursor: pointer;
    font-size: 16px;
    color: #666;
    z-index: 1;
    padding: 0;
    margin: 0;
  }

  .remove-site-btn:hover {
    color: #333;
  }

  /* Modal form styling */
  .modal-window .form-group {
    margin-bottom: 1.5rem;
    position: relative;
  }

  .modal-window .form-group:last-child {
    margin-bottom: 0;
  }

  .modal-window input,
  .modal-window .company-input-wrapper,
  .modal-window .site-input-wrapper {
    width: 100%;
  }

  /* Two-column layout for worker edit modal */
  .modal-form-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 2rem;
    margin-bottom: 1.5rem;
  }

  .modal-form-column {
    display: flex;
    flex-direction: column;
  }

  .modal-form-column .form-group {
    margin-bottom: 1.2rem;
  }

  .modal-form-column .form-group:last-child {
    margin-bottom: 0;
  }

  /* Responsive: stack columns on smaller screens */
  @media (max-width: 768px) {
    .modal-form-grid {
      grid-template-columns: 1fr;
      gap: 1rem;
    }
    
    .modal-window {
      max-width: 500px !important;
    }
  }

  /* Hide create options for non-admin users by default */
  .suggestion-item.admin-only {
    display: none;
  }

  /* Show create options only for admin users */
  .suggestion-item.admin-only[data-admin="true"] {
    display: block !important;
  }

  /* Content container styling */


  /* Table section and container styling to match admin pages */
  /* Override global content-container max-width to allow wider tables */
  .content-container {
    max-width: 1250px !important; /* Increase to accommodate 1200px table */
  }

  /* Responsive table adjustments */
  @media (max-width: 1300px) {
    .table-container {
      width: 95vw !important;
      max-width: 95vw !important;
    }
    
    .employer-table {
      width: 95vw !important;
      font-size: 0.7rem !important;
    }
    
    /* Override table header font size in responsive mode */
    .employer-table th {
      font-size: 0.7rem !important;
    }
    
    .employer-table th.typo-body {
      font-size: 0.7rem !important;
    }
    
    .table-header-bar {
      max-width: 95vw !important;
    }
  }

  .table-section {
    margin-bottom: 2rem;
    display: flex;
    flex-direction: column;
    width: 100%; /* Use full page container width */
    align-items: center;
  }

  .table-container {
  border: 1px solid #ddd;
  border-radius: 8px;
  max-height: 60vh;
  overflow-y: auto;
  overflow-x: hidden; /* Hide horizontal scroll since table will fit */
  width: 1200px; /* Reduced width to fit browser window */
  margin: 0 auto; /* Center the table */
}

  /* Custom scrollbar styling to match admin pages */
  .table-container::-webkit-scrollbar {
    width: 12px;
  }

  .table-container::-webkit-scrollbar-track {
    background: #f1f1f1;
    border-radius: 6px;
  }

  .table-container::-webkit-scrollbar-thumb {
    background: #c1c1c1;
    border-radius: 6px;
    border: 2px solid #f1f1f1;
  }

  .table-container::-webkit-scrollbar-thumb:hover {
    background: #a8a8a8;
  }

  /* Firefox scrollbar styling */
  .table-container {
    scrollbar-width: thin;
    scrollbar-color: #c1c1c1 #f1f1f1;
  }



  /* Table header bar styling to match admin pages */
  .table-header-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    width: 100%;
    margin: 0 0 0.55rem 0;
    max-width: 1200px; /* Match table width */
    margin-left: auto;
    margin-right: auto; /* Center the header bar */
  }



  /* Set table to fixed width for proper column sizing */
  .employer-table {
    width: 1200px !important;
    table-layout: fixed !important;
    border-collapse: collapse !important;
    border-spacing: 0 !important;
    font-size: 0.75rem !important; /* Even smaller font for compact layout */
  }

  /* Override typo-body class for table body cells */
  .employer-table td.typo-body {
    font-size: 0.75rem !important;
  }

  /* Set specific column widths to accommodate sorting graphics */
  .employer-table th:first-child,
  .employer-table td:first-child {
    width: 50px !important; /* Status indicator - compact */
  }

  .employer-table th:nth-child(2),
  .employer-table td:nth-child(2) {
    width: 100px !important; /* Name - compact but readable */
  }

  .employer-table th:nth-child(3),
  .employer-table td:nth-child(3) {
    width: 120px !important; /* Company - more compact to fit Stage column */
  }

  .employer-table th:nth-child(4),
  .employer-table td:nth-child(4) {
    width: 100px !important; /* Role - compact */
  }

  .employer-table th:nth-child(5),
  .employer-table td:nth-child(5) {
    width: 110px !important; /* Site - more space for text */
  }

  .employer-table th:nth-child(6),
  .employer-table td:nth-child(6) {
    width: 120px !important; /* Date of Birth - more space for header */
  }

  .employer-table th:nth-child(7),
  .employer-table td:nth-child(7) {
    width: 130px !important; /* Last Use Date - more space for header */
  }

  .employer-table th:nth-child(8),
  .employer-table td:nth-child(8) {
    width: 50px !important; /* Status - compact */
  }

  .employer-table th:nth-child(9),
  .employer-table td:nth-child(9) {
    width: 140px !important; /* Journey - more space for "Stage" header */
  }

  .employer-table th:nth-child(10),
  .employer-table td:nth-child(10) {
    width: 100px !important; /* Access Code - compact */
  }

  .employer-table th:nth-child(11),
  .employer-table td:nth-child(11) {
    width: 100px !important; /* Referrer - compact */
  }

  .employer-table th:last-child,
  .employer-table td:last-child {
    width: 80px !important; /* Actions - compact */
  }

  /* Table header styling - consolidated */
  .employer-table th {
    padding: 6px 4px !important;
    font-size: 0.7rem !important;
    font-weight: 600 !important;
    line-height: 1.1 !important;
    text-align: left;
    white-space: normal !important;
    word-wrap: break-word !important;
    hyphens: auto !important;
    overflow: visible !important;
    box-sizing: border-box !important;
    margin: 0 !important;
    border: none !important;
    border-collapse: collapse !important;
  }

  /* Override typo-body class for table headers - higher specificity */
  .employer-table th.typo-body {
    font-size: 0.7rem !important;
  }

  .employer-table td {
    padding: 6px 6px !important; /* Proper row padding for buttons */
    white-space: nowrap !important; /* Prevent text wrapping */
    text-align: left;
    overflow: hidden !important;
    text-overflow: ellipsis !important;
    box-sizing: border-box !important;
    margin: 0 !important;
    border: none !important;
    border-collapse: collapse !important;
  }

  /* Row height constraints for consistent spacing */
  .employer-table tbody tr {
    min-height: 50px !important;
    max-height: 50px !important;
    height: 50px !important;
  }

  /* Handle long content with tooltips */
  .employer-table td {
    position: relative;
  }




  .employer-table td:hover::after {
    content: attr(title);
    position: absolute;
    bottom: 100%;
    left: 50%;
    transform: translateX(-50%);
    background: rgba(0, 0, 0, 0.8);
    color: white;
    padding: 4px 8px;
    border-radius: 4px;
    font-size: 12px;
    white-space: nowrap;
    z-index: 1000;
    pointer-events: none;
  }



  /* Column header highlighting */
  .sortable {
    cursor: pointer;
    user-select: none;
  }

  .sortable:hover {
    background-color: #f5f5f5;
  }


  /* Access code pill styling */
  .access-code-pill {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    background: rgba(255, 255, 255, 0.1);
    padding: 0.5rem 0.75rem;
    border-radius: 16px;
    border: 1px solid rgba(255, 255, 255, 0.2);
  }



  
  /* Add specific spacing for the gap between Sites and Users */
  .table-section + .table-section {
    margin-top: 2rem;
  }



  /* Phase Status Modal Styles */
  .phase-status-cell {
    cursor: pointer;
    position: relative;
    transition: background-color 0.15s ease;
    will-change: background-color;
  }

  .phase-status-text {
    display: inline-block;
    pointer-events: none;
    user-select: none;
  }

  .phase-status-cell:hover {
    background-color: rgba(0, 123, 255, 0.05);
  }

  .status-cell {
    cursor: pointer;
    position: relative;
    transition: background-color 0.15s ease;
    will-change: background-color;
  }

  .status-cell:hover {
    background-color: rgba(0, 123, 255, 0.05);
  }

  .journey-modal {
    position: fixed;
    z-index: 10000;
    background: white;
    border: 1px solid #ddd;
    border-radius: 6px; /* Smaller border radius */
    box-shadow: 0 3px 15px rgba(0, 0, 0, 0.12); /* Smaller shadow */
    padding: 8px; /* Further reduced padding */
    min-width: 240px; /* Smaller minimum width */
    max-width: 300px; /* Smaller max width */
    max-height: 70vh; /* Smaller max height */
    overflow-y: auto; /* Allow scrolling if content exceeds height */
  }

  /* Custom scrollbar for journey modal */
  .journey-modal::-webkit-scrollbar {
    width: 6px;
  }

  .journey-modal::-webkit-scrollbar-track {
    background: #f1f1f1;
    border-radius: 3px;
  }

  .journey-modal::-webkit-scrollbar-thumb {
    background: #c1c1c1;
    border-radius: 3px;
  }

  .journey-modal::-webkit-scrollbar-thumb:hover {
    background: #a8a8a8;
  }

  .journey-header {
    margin-bottom: 8px; /* Further reduced margin */
    text-align: center;
  }

  .journey-header h4 {
    margin: 0 0 3px 0;
    color: #333;
    font-size: 0.95rem; /* Smaller font size */
  }

  .journey-subtitle {
    margin: 0;
    color: #666;
    font-size: 0.8rem; /* Smaller font size */
  }

  .current-stage-indicator {
    margin-top: 8px; /* Reduced margin */
    padding: 6px 10px; /* Reduced padding */
    background: #e3f2fd;
    border: 1px solid #2196f3;
    border-radius: 4px; /* Smaller border radius */
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px; /* Reduced gap */
  }

  .current-stage-label {
    font-size: 0.7rem; /* Smaller font size */
    color: #1976d2;
    font-weight: 500;
  }

  .current-stage-name {
    font-size: 0.8rem; /* Smaller font size */
    color: #1565c0;
    font-weight: 600;
  }

  .journey-timeline {
    position: relative;
  }

  .journey-step {
    position: relative;
    display: flex;
    align-items: flex-start;
    margin-bottom: 6px; /* Even more compact */
  }

  .journey-step:last-child {
    margin-bottom: 0;
  }
  .step-indicator {
    flex-shrink: 0;
    width: 20px; /* Smaller indicator */
    height: 20px; /* Smaller indicator */
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    margin-right: 10px; /* Reduced margin */
    margin-top: 1px; /* Reduced margin */
  }

  .step-icon {
    font-size: 12px; /* Smaller icon */
    font-weight: bold;
  }

  .journey-step.completed .step-indicator {
    background: #28a745;
    color: white;
  }

  .journey-step.current .step-indicator {
    background: #007bff;
    color: white;
    box-shadow: 0 0 0 3px rgba(0, 123, 255, 0.3);
    animation: pulse 2s infinite;
  }

  @keyframes pulse {
    0% {
      box-shadow: 0 0 0 3px rgba(0, 123, 255, 0.3);
    }
    50% {
      box-shadow: 0 0 0 6px rgba(0, 123, 255, 0.1);
    }
    100% {
      box-shadow: 0 0 0 3px rgba(0, 123, 255, 0.3);
    }
  }

  .journey-step.pending .step-indicator {
    background: #e9ecef;
    color: #6c757d;
    border: 2px solid #dee2e6;
  }

  .step-content {
    flex: 1;
  }

  .step-label {
    font-weight: 500;
    color: #333;
    margin-bottom: 1px; /* Even more compact */
    font-size: 0.85rem; /* Smaller font size */
  }

  .journey-step.current .step-label {
    color: #007bff;
    font-weight: 600;
  }

  .step-description {
    font-size: 0.7rem; /* Smaller font size */
    color: #555;
    margin-bottom: 1px; /* Even more compact */
    line-height: 1.2; /* Tighter line height */
  }

  /* Approval Status Section */
  .approval-status-section {
    margin-top: 12px; /* Further reduced margin */
    padding-top: 12px; /* Further reduced padding */
    border-top: 1px solid #eee;
  }

  .approval-header h5 {
    margin: 0 0 12px 0; /* Reduced margin */
    color: #333;
    font-size: 0.9rem; /* Smaller font size */
    font-weight: 600;
  }

  .approval-item {
    display: flex;
    align-items: flex-start;
    padding: 8px; /* Further reduced padding */
    border-radius: 6px; /* Smaller border radius */
    margin-bottom: 8px; /* Further reduced margin */
  }

  .approval-item.pending {
    background-color: #fff3cd;
    border: 1px solid #ffeaa7;
  }

  .approval-item.retest {
    background-color: #e3f2fd;
    border: 1px solid #bbdefb;
  }

  .approval-item.clinical {
    background-color: #f3e5f5;
    border: 1px solid #e1bee7;
  }

  .approval-icon {
    font-size: 1rem; /* Smaller icon */
    margin-right: 10px; /* Reduced margin */
    margin-top: 1px; /* Reduced margin */
  }

  .approval-content {
    flex: 1;
  }

  .approval-title {
    font-weight: 600;
    color: #333;
    margin-bottom: 3px; /* Reduced margin */
    font-size: 0.85rem; /* Smaller font size */
  }

  .approval-description {
    color: #666;
    font-size: 0.75rem; /* Smaller font size */
    line-height: 1.3; /* Tighter line height */
  }

  .step-date {
    font-size: 0.65rem; /* Smaller font size */
    color: #666;
    font-style: italic;
  }

  .step-connector {
    position: absolute;
    left: 9px; /* Adjusted for smaller indicator */
    top: 21px; /* Adjusted for smaller indicator and reduced margin */
    width: 2px;
    height: 20px; /* Adjusted for smaller spacing */
    background: #dee2e6;
  }

  .journey-step.completed .step-connector {
    background: #28a745;
  }

  /* Current Status Modal Styles */
  .current-status-modal {
    position: fixed;
    z-index: 1000;
    background: white;
    border: 1px solid #ddd;
    border-radius: 8px;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
    padding: 16px;
    min-width: 280px;
    max-width: 320px;
    pointer-events: none;
  }

  .current-status-header {
    text-align: center;
    margin-bottom: 16px;
    border-bottom: 1px solid #eee;
    padding-bottom: 12px;
  }

  .current-status-header h4 {
    margin: 0 0 4px 0;
    font-size: 1.1rem;
    font-weight: 600;
    color: #333;
  }

  .current-status-subtitle {
    margin: 0;
    font-size: 0.9rem;
    color: #666;
  }

  .current-status-content {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .status-option {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 12px;
    border-radius: 6px;
    border: 2px solid transparent;
    transition: all 0.2s ease;
    position: relative;
  }

  .status-option.current {
    border-color: #007bff;
    background: #f8f9ff;
  }

  .status-icon-container {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    margin-bottom: 8px;
    width: 32px;
    height: 32px;
  }

  .status-icon-pill {
    position: absolute;
    width: 25px;
    height: 25px;
    border-radius: 50%;
    z-index: 1;
  }

  .status-icon-pill.fit-for-duty {
    background-color: #d4edda;
  }

  .status-icon-pill.fit-with-precautions {
    background-color: #fff3cd;
  }

  .status-icon-pill.unfit-for-duty {
    background-color: #f8d7da;
  }

  .status-icon-pill.unsubmitted {
    background-color: #e9ecef;
  }

  .status-icon {
    font-size: 0.75 rem;
    font-weight: bold;
    z-index: 2;
    position: relative;
  }

  .status-icon.fit-for-duty {
    color: #28a745;
  }

  .status-icon.fit-with-precautions {
    color: #ffc107;
  }

  .status-icon.unfit-for-duty {
    color: #dc3545;
  }

  .status-icon.unsubmitted {
    color: #6c757d;
  }

  .status-name {
    font-weight: 600;
    font-size: 1rem;
    color: #333;
    margin-bottom: 4px;
  }



  .current-label {
    position: absolute;
    top: -8px;
    right: -8px;
    background: #007bff;
    color: white;
    font-size: 0.75rem;
    font-weight: 600;
    padding: 2px 8px;
    border-radius: 10px;
    white-space: nowrap;
  }

  /* Status cell hover effect */
  .status-cell {
    cursor: pointer;
  }

  /* Severity pill styling for main table status column */
  .severity-pill {
    padding: 0.25rem 0.5rem;
    border-radius: 12px;
    font-size: 0.8rem;
    font-weight: 500;
    text-transform: capitalize;
  }

  .severity-pill.fit-for-duty {
    background: #d4edda;
    color: #155724;
  }

  .severity-pill.fit-with-precautions {
    background: #fff3cd;
    color: #856404;
  }

  .severity-pill.unfit-for-duty {
    background: #f8d7da;
    color: #721c24;
  }

  /* Worker link styling */
  .worker-link {
    color: #007bff;
    text-decoration: none;
    cursor: pointer;
    transition: color 0.2s;
  }

  .worker-link:hover {
    color: #0056b3;
    text-decoration: underline;
  }

  /* Report pill styling */
  .report-pill {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px;
    margin-bottom: 8px;
    background: #f8f9fa;
    border: 1px solid #e9ecef;
    border-radius: 6px;
  }

  .report-pill:last-child {
    margin-bottom: 0;
  }

  .severity-pill {
    padding: 4px 8px;
    border-radius: 12px;
    font-size: 0.8rem;
    font-weight: 500;
    min-width: 20px;
    text-align: center;
  }

  .severity-pill.Minor {
    background: #d4edda;
    color: #155724;
  }

  .severity-pill.Moderate {
    background: #fff3cd;
    color: #856404;
  }

  .severity-pill.Major {
    background: #f8d7da;
    color: #721c24;
  }

  .severity-pill.Unknown {
    background: #e2e3e5;
    color: #6c757d;
  }

  /* Referrer input wrapper */
  .referrer-input-wrapper {
    position: relative;
  }

  .remove-referrer-btn {
    position: absolute;
    right: 8px;
    top: 50%;
    transform: translateY(-50%);
    background: none;
    border: none;
    cursor: pointer;
    font-size: 16px;
    color: #666;
    z-index: 1;
    padding: 0;
    margin: 0;
  }

  .remove-referrer-btn:hover {
    color: #333;
  }

  /* Smaller modal form styling */
  .modal-window .form-group {
    margin-bottom: 1rem;
  }

  .modal-window .input-base {
    height: 32px;
    padding: 6px 8px;
    font-size: 0.85rem;
  }

  .modal-window .input-label {
    font-size: 0.8rem;
    margin-bottom: 0.25rem;
  }

  .modal-form-grid {
    gap: 1.5rem;
  }

  .modal-form-column .form-group {
    margin-bottom: 1rem;
  }

  .modal-buttons {
    margin-top: 1rem;
  }

  .modal-buttons .button {
    padding: 8px 16px;
    font-size: 0.85rem;
  }

  /* Match readonly styling for readonly fields */
  input[readonly],
  select[readonly] {
    background-color: #f6f6f6;
    color: #555;
  }

</style>
