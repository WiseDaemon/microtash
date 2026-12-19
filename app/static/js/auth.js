/**
 * Microstash Authentication & Session Management Controller
 * Handles JWT token storage, automatic Bearer header injection,
 * Sign In / Sign Up modals, and session state.
 */

// 1. Transparent Auth Header Fetch Interceptor
(function() {
  const originalFetch = window.fetch;
  window.fetch = function(url, options = {}) {
    options = options || {};
    const token = localStorage.getItem('microstash_token');
    if (token && typeof url === 'string' && (url.startsWith('/api/') || url.includes('/api/'))) {
      options.headers = options.headers || {};
      if (options.headers instanceof Headers) {
        if (!options.headers.has('Authorization')) {
          options.headers.set('Authorization', `Bearer ${token}`);
        }
      } else if (Array.isArray(options.headers)) {
        if (!options.headers.some(([k]) => k.toLowerCase() === 'authorization')) {
          options.headers.push(['Authorization', `Bearer ${token}`]);
        }
      } else {
        if (!options.headers['Authorization'] && !options.headers['authorization']) {
          options.headers['Authorization'] = `Bearer ${token}`;
        }
      }
    }
    return originalFetch(url, options);
  };
})();

// 2. Global Auth State
window.currentUser = null;

function getAuthToken() {
  return localStorage.getItem('microstash_token');
}

function setAuthToken(token) {
  if (token) {
    localStorage.setItem('microstash_token', token);
  } else {
    localStorage.removeItem('microstash_token');
  }
}

function clearAuthToken() {
  localStorage.removeItem('microstash_token');
  window.currentUser = null;
  updateAuthUI();
}

// 3. UI Helpers
function showAlert(message, type = 'error') {
  const alertEl = document.getElementById('auth-alert');
  if (!alertEl) return;
  alertEl.textContent = message;
  alertEl.className = type === 'error' 
    ? 'p-3 rounded-xl text-xs font-medium border bg-error/15 border-error/30 text-error' 
    : 'p-3 rounded-xl text-xs font-medium border bg-primary/15 border-primary/30 text-primary';
  alertEl.classList.remove('hidden');
}

function clearAlert() {
  const alertEl = document.getElementById('auth-alert');
  if (alertEl) {
    alertEl.textContent = '';
    alertEl.classList.add('hidden');
  }
}

function updateAuthUI() {
  const user = window.currentUser;
  const loginBtn = document.getElementById('btn-header-login');
  const userLabel = document.getElementById('header-user-label');
  const tabsView = document.getElementById('auth-view-tabs');
  const profileView = document.getElementById('auth-view-profile');

  if (user) {
    // Header representation
    if (userLabel) userLabel.textContent = `@${user.username}`;
    if (loginBtn) {
      loginBtn.className = "flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800 hover:bg-emerald-100 transition shadow-2xs cursor-pointer";
    }

    // Modal profile view
    if (tabsView) tabsView.classList.add('hidden');
    if (profileView) {
      profileView.classList.remove('hidden');
      const initials = (user.full_name || user.username || 'U').substring(0, 2).toUpperCase();
      const initialsEl = document.getElementById('profile-avatar-initials');
      if (initialsEl) initialsEl.textContent = initials;

      const nameEl = document.getElementById('profile-fullname');
      if (nameEl) nameEl.textContent = user.full_name || user.username;

      const usernameEl = document.getElementById('profile-username');
      if (usernameEl) usernameEl.textContent = `@${user.username}`;

      const emailEl = document.getElementById('profile-email');
      if (emailEl) emailEl.textContent = user.email;

      const levelEl = document.getElementById('profile-reading-level');
      if (levelEl) {
        const lvl = localStorage.getItem('microstash_reading_level') || 'casual';
        levelEl.textContent = lvl === 'avid' ? 'Avid (Deep & Rigorous)' : 'Casual (Clear English)';
      }
      const goalEl = document.getElementById('profile-daily-goal');
      if (goalEl) {
        goalEl.textContent = localStorage.getItem('microstash_daily_goal') || '5 min / day';
      }
    }
  } else {
    // Guest representation
    if (userLabel) userLabel.textContent = 'Sign In';
    if (loginBtn) {
      loginBtn.className = "flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition shadow-sm cursor-pointer";
    }

    // Modal tabs view
    if (tabsView) tabsView.classList.remove('hidden');
    if (profileView) profileView.classList.add('hidden');
  }
  if (typeof refreshEntitlements === 'function') refreshEntitlements();
}

// 4. Modal Open/Close & Tab Switching
function openAuthModal(tab = 'login') {
  const modal = document.getElementById('auth-modal');
  if (!modal) return;
  clearAlert();
  if (!window.currentUser) {
    switchAuthTab(tab);
  } else {
    loadActiveSessions();
  }
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeAuthModal() {
  const modal = document.getElementById('auth-modal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  clearAlert();
}

function switchAuthTab(tab) {
  clearAlert();
  const loginBtn = document.getElementById('auth-tab-login-btn');
  const regBtn = document.getElementById('auth-tab-register-btn');
  const formLogin = document.getElementById('form-auth-login');
  const formReg = document.getElementById('form-auth-register');

  if (tab === 'login') {
    if (loginBtn) {
      loginBtn.className = "flex-1 py-2 text-xs font-headline font-bold rounded-lg transition bg-blue-600 text-white shadow-2xs";
    }
    if (regBtn) {
      regBtn.className = "flex-1 py-2 text-xs font-headline font-bold rounded-lg text-slate-600 hover:text-slate-900 transition";
    }
    if (formLogin) formLogin.classList.remove('hidden');
    if (formReg) formReg.classList.add('hidden');
  } else {
    if (regBtn) {
      regBtn.className = "flex-1 py-2 text-xs font-headline font-bold rounded-lg transition bg-amber-600 text-white shadow-2xs";
    }
    if (loginBtn) {
      loginBtn.className = "flex-1 py-2 text-xs font-headline font-bold rounded-lg text-slate-600 hover:text-slate-900 transition";
    }
    if (formReg) formReg.classList.remove('hidden');
    if (formLogin) formLogin.classList.add('hidden');
  }
}

// 5. Auth Action Handlers
async function handleAuthLogin(e) {
  if (e) e.preventDefault();
  clearAlert();

  const identifier = document.getElementById('login-identifier')?.value?.trim();
  const password = document.getElementById('login-password')?.value;
  const submitBtn = document.getElementById('btn-submit-login');

  if (!identifier || !password) {
    showAlert("Please enter your email/username and password.");
    return;
  }

  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = `<span>Signing In...</span>`;
  }

  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username_or_email: identifier,
        password: password
      })
    });

    const data = await res.json();
    if (!res.ok) {
      showAlert(data.detail || "Authentication failed. Check your credentials.");
      return;
    }

    setAuthToken(data.access_token);
    window.currentUser = data.user;
    updateAuthUI();
    showAlert(`Welcome back, ${data.user.full_name || data.user.username}!`, 'success');

    // Trigger reload of user stashes and stats if available
    if (typeof loadStats === 'function') loadStats();
    if (typeof loadStashes === 'function') loadStashes();

    setTimeout(() => {
      closeAuthModal();
      if (!localStorage.getItem('microstash_onboarded')) {
        openOnboardingJourney(1);
      }
    }, 600);
  } catch (err) {
    console.error("Login error:", err);
    showAlert("Network or server error during sign in.");
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = `<span>Sign In to Microstash</span><span class="material-symbols-outlined text-[16px]">arrow_forward</span>`;
    }
  }
}

async function handleAuthRegister(e) {
  if (e) e.preventDefault();
  clearAlert();

  const fullName = document.getElementById('reg-fullname')?.value?.trim();
  const username = document.getElementById('reg-username')?.value?.trim();
  const email = document.getElementById('reg-email')?.value?.trim();
  const password = document.getElementById('reg-password')?.value;
  const submitBtn = document.getElementById('btn-submit-register');

  if (!username || !email || !password) {
    showAlert("Username, email, and password are required.");
    return;
  }

  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = `<span>Creating Account...</span>`;
  }

  try {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: email,
        username: username,
        password: password,
        full_name: fullName || null
      })
    });

    const data = await res.json();
    if (!res.ok) {
      showAlert(data.detail || "Registration failed.");
      return;
    }

    setAuthToken(data.access_token);
    window.currentUser = data.user;
    updateAuthUI();
    showAlert(`Account created! Welcome, ${data.user.username}.`, 'success');

    if (typeof loadStats === 'function') loadStats();
    if (typeof loadStashes === 'function') loadStashes();

    setTimeout(() => {
      closeAuthModal();
      if (!localStorage.getItem('microstash_onboarded')) {
        openOnboardingJourney(1);
      }
    }, 600);
  } catch (err) {
    console.error("Registration error:", err);
    showAlert("Network error during registration.");
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = `<span>Create Free Account</span><span class="material-symbols-outlined text-[16px]">how_to_reg</span>`;
    }
  }
}

async function handleAuthLogout() {
  try {
    await fetch('/api/auth/logout', { method: 'POST' });
  } catch (err) {
    console.warn("Logout endpoint error:", err);
  } finally {
    clearAuthToken();
    closeAuthModal();
    if (typeof loadStats === 'function') loadStats();
    if (typeof loadStashes === 'function') loadStashes();
  }
}

// 6. Bootstrap Auth Verification
async function initAuth() {
  const token = getAuthToken();
  if (!token) {
    updateAuthUI();
    return;
  }

  try {
    const res = await fetch('/api/auth/me');
    if (res.ok) {
      const data = await res.json();
      window.currentUser = data.user;
      updateAuthUI();
    } else {
      clearAuthToken();
    }
  } catch (err) {
    console.warn("Could not verify session token:", err);
  }
}

// Initialize on DOM Ready
document.addEventListener("DOMContentLoaded", () => {
  initAuth();
});

// 7. 1-Click Demo Login & 3-Step Onboarding Journey
function loginAsDemo() {
  const idInput = document.getElementById('login-identifier');
  const pwInput = document.getElementById('login-password');
  if (idInput) idInput.value = 'demo';
  if (pwInput) pwInput.value = 'demo1234';
  handleAuthLogin();
}

let onboardingSelectedTopics = [];
let onboardingSelectedGoal = '5 min / day';
let onboardingSelectedGroup = 'free';
let onboardingSelectedSublevel = 'Casual';

const ONBOARDING_SUBLEVELS = {
  free: ['Casual', 'Avid'],
  paid: ['Operator', 'Executive'],
  founder: ['Early-Stage', 'Scale-Up'],
};

function selectOnboardingGroup(group, defaultSub, btn) {
  onboardingSelectedGroup = group;
  onboardingSelectedSublevel = defaultSub;
  document.querySelectorAll('.onb-group-btn').forEach(b => {
    b.className = 'onb-group-btn p-2.5 rounded-xl border border-slate-200 bg-white text-left transition cursor-pointer';
  });
  if (btn) {
    btn.className = 'onb-group-btn p-2.5 rounded-xl border-2 border-blue-600 bg-blue-50/70 text-left transition cursor-pointer';
  }
  const chipsEl = document.getElementById('onb-sublevel-chips');
  if (chipsEl) {
    const subs = ONBOARDING_SUBLEVELS[group] || ['Casual', 'Avid'];
    chipsEl.innerHTML = subs.map((s, idx) => `
      <button type="button" onclick="selectOnboardingSublevel('${s}', this)" class="onb-sub-btn px-3 py-1 rounded-lg ${idx === 0 ? 'bg-slate-900 text-white font-bold' : 'bg-slate-100 text-slate-700 font-semibold'} text-[11px] cursor-pointer">${s}</button>
    `).join('');
  }
  if (defaultSub === 'Avid' || defaultSub === 'Executive') {
    selectOnboardingLevel('avid');
  } else {
    selectOnboardingLevel('casual');
  }
}

function selectOnboardingSublevel(sub, btn) {
  onboardingSelectedSublevel = sub;
  document.querySelectorAll('.onb-sub-btn').forEach(b => {
    b.className = 'onb-sub-btn px-3 py-1 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-semibold cursor-pointer';
  });
  if (btn) {
    btn.className = 'onb-sub-btn px-3 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-bold cursor-pointer';
  }
  if (sub === 'Avid' || sub === 'Executive') {
    selectOnboardingLevel('avid');
  } else {
    selectOnboardingLevel('casual');
  }
}

function openOnboardingJourney(step = 1) {
  const modal = document.getElementById('onboarding-journey-modal');
  if (!modal) return;
  setOnboardingStep(step);
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closeOnboardingJourney() {
  const modal = document.getElementById('onboarding-journey-modal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
  try {
    localStorage.setItem('microstash_onboarded', 'true');
  } catch (e) {}
}

function setOnboardingStep(step) {
  [1, 2, 3].forEach(n => {
    const el = document.getElementById(`onb-step-${n}`);
    if (el) el.classList.toggle('hidden', n !== step);
  });
  const badge = document.getElementById('onb-step-badge');
  if (badge) badge.textContent = `Step ${step} of 3`;
  const fill = document.getElementById('onb-progress-fill');
  if (fill) fill.style.width = `${Math.round((step / 3) * 100)}%`;
}

function selectOnboardingLevel(level) {
  if (typeof setReadingLevel === 'function') setReadingLevel(level);
  const cBtn = document.getElementById('onb-level-casual');
  const aBtn = document.getElementById('onb-level-avid');
  if (cBtn && aBtn) {
    if (level === 'avid') {
      aBtn.className = 'p-4 rounded-2xl border-2 border-blue-600 bg-blue-50/70 text-left transition cursor-pointer';
      cBtn.className = 'p-4 rounded-2xl border border-slate-200 bg-white hover:border-slate-300 text-left transition cursor-pointer';
    } else {
      cBtn.className = 'p-4 rounded-2xl border-2 border-blue-600 bg-blue-50/70 text-left transition cursor-pointer';
      aBtn.className = 'p-4 rounded-2xl border border-slate-200 bg-white hover:border-slate-300 text-left transition cursor-pointer';
    }
  }
}

function toggleOnboardingTopic(topic, btn) {
  const idx = onboardingSelectedTopics.indexOf(topic);
  if (idx >= 0) {
    onboardingSelectedTopics.splice(idx, 1);
    if (btn) btn.className = 'onb-topic-btn px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 hover:border-blue-400 transition cursor-pointer';
  } else {
    onboardingSelectedTopics.push(topic);
    if (btn) btn.className = 'onb-topic-btn px-3.5 py-2 rounded-xl border-2 border-blue-600 bg-blue-50 text-xs font-bold text-blue-800 transition cursor-pointer';
  }
}

function selectOnboardingGoal(goal, btn) {
  onboardingSelectedGoal = goal;
  document.querySelectorAll('.onb-goal-btn').forEach(b => {
    b.className = 'onb-goal-btn p-3 rounded-xl border border-slate-200 bg-white text-center transition cursor-pointer';
  });
  if (btn) {
    btn.className = 'onb-goal-btn p-3 rounded-xl border-2 border-blue-600 bg-blue-50 text-center transition cursor-pointer';
  }
}

function completeOnboardingJourney() {
  try {
    localStorage.setItem('microstash_daily_goal', onboardingSelectedGoal);
    localStorage.setItem('microstash_user_topics', JSON.stringify(onboardingSelectedTopics));
    localStorage.setItem('microstash_user_group', onboardingSelectedGroup);
    localStorage.setItem('microstash_user_sublevel', onboardingSelectedSublevel);
    localStorage.setItem('microstash_onboarded', 'true');
  } catch (e) {}

  if (onboardingSelectedTopics.length > 0 && typeof filterByTopic === 'function') {
    filterByTopic(onboardingSelectedTopics[0]);
  }
  if (authState.token) {
    fetch('/api/auth/preferences', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        user_group: onboardingSelectedGroup,
        user_sublevel: onboardingSelectedSublevel,
      }),
    }).catch(() => {});
  }
  updateAuthUI();
  closeOnboardingJourney();
  if (typeof triggerCelebrationConfetti === 'function') triggerCelebrationConfetti();
}

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
window.escapeHtml = escapeHtml;

async function loadActiveSessions() {
  const listEl = document.getElementById('profile-sessions-list');
  if (!listEl || !authState.token) return;
  listEl.innerHTML = '<p class="text-[11px] text-slate-400">Loading active sessions...</p>';
  try {
    const res = await fetch('/api/auth/sessions');
    if (!res.ok) throw new Error('Failed to load sessions');
    const data = await res.json();
    const sessions = data.sessions || [];
    if (!sessions.length) {
      listEl.innerHTML = '<p class="text-[11px] text-slate-400">No active sessions found.</p>';
      return;
    }
    listEl.innerHTML = sessions.map(s => `
      <div class="flex items-center justify-between gap-2 p-2 rounded-lg bg-white border border-slate-200 text-left">
        <div class="min-w-0">
          <div class="flex items-center gap-1.5">
            <span class="text-[11px] font-bold text-slate-800 truncate">${escapeHtml(s.device_label || 'Web Browser')}</span>
            ${s.is_current ? '<span class="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[9px] font-bold">This device</span>' : ''}
          </div>
          <p class="text-[10px] text-slate-400 truncate">${s.ip_address ? escapeHtml(s.ip_address) + ' • ' : ''}Active ${escapeHtml((s.last_seen_at || '').slice(0, 10))}</p>
        </div>
        ${s.is_current ? '' : `<button type="button" onclick="revokeSession('${escapeHtml(s.session_id)}')" class="shrink-0 px-2 py-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 text-[10px] font-bold cursor-pointer">Revoke</button>`}
      </div>
    `).join('');
  } catch (err) {
    listEl.innerHTML = '<p class="text-[11px] text-rose-500">Unable to load sessions.</p>';
  }
}

async function revokeSession(sessionId) {
  try {
    const res = await fetch(`/api/auth/sessions/${encodeURIComponent(sessionId)}`, { method: 'DELETE' });
    if (res.ok) {
      await loadActiveSessions();
    }
  } catch (e) {}
}

async function logoutAllDevices() {
  try {
    await fetch('/api/auth/logout-all', { method: 'POST' });
  } catch (e) {}
  localStorage.removeItem('microstash_auth_token');
  localStorage.removeItem('microstash_auth_user');
  authState.token = null;
  authState.user = null;
  updateAuthUI();
  closeAuthModal();
  if (typeof showToast === 'function') showToast('Signed out from all devices.', 'lock');
}

// Expose globals for inline event handlers
window.loginAsDemo = loginAsDemo;
window.selectOnboardingGroup = selectOnboardingGroup;
window.selectOnboardingSublevel = selectOnboardingSublevel;
window.loadActiveSessions = loadActiveSessions;
window.revokeSession = revokeSession;
window.logoutAllDevices = logoutAllDevices;
window.openOnboardingJourney = openOnboardingJourney;
window.closeOnboardingJourney = closeOnboardingJourney;
window.setOnboardingStep = setOnboardingStep;
window.selectOnboardingLevel = selectOnboardingLevel;
window.toggleOnboardingTopic = toggleOnboardingTopic;
window.selectOnboardingGoal = selectOnboardingGoal;
window.completeOnboardingJourney = completeOnboardingJourney;
window.openAuthModal = openAuthModal;
window.closeAuthModal = closeAuthModal;
window.switchAuthTab = switchAuthTab;
window.handleAuthLogin = handleAuthLogin;
window.handleAuthRegister = handleAuthRegister;
window.handleAuthLogout = handleAuthLogout;
window.initAuth = initAuth;
