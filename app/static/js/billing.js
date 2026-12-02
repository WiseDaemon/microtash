// =========================================================================
// MICROSTASH FREEMIUM BILLING & PAYWALL CONTROLLER
// =========================================================================

const billingState = {
  cycle: 'yearly',
  entitlements: null,
};

// Intercept HTTP 402 Payment Required responses globally to trigger contextual paywall
const _billingOriginalFetch = window.fetch;
window.fetch = async function (...args) {
  const response = await _billingOriginalFetch.apply(this, args);
  if (response && response.status === 402) {
    try {
      const cloned = response.clone();
      const data = await cloned.json();
      const detail = data && data.detail;
      const msg = (typeof detail === 'object' && detail.message)
        ? detail.message
        : (typeof detail === 'string' ? detail : 'Free plan limit reached. Upgrade to Microstash Pro for unlimited access.');
      openPricingModal(msg);
    } catch (e) {
      openPricingModal('Free plan limit reached. Upgrade to Microstash Pro for unlimited access.');
    }
  }
  return response;
};

async function refreshEntitlements() {
  try {
    const res = await fetch('/api/billing/entitlements');
    if (!res.ok) return;
    const data = await res.json();
    billingState.entitlements = data;
    renderEntitlementsUI(data);
  } catch (e) {}
}

function renderEntitlementsUI(ent) {
  if (!ent) return;
  const headerBtn = document.getElementById('btn-header-upgrade');
  if (headerBtn) {
    if (ent.is_pro) {
      headerBtn.className = 'flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-100 border border-amber-300 text-amber-900 text-[11px] font-extrabold tracking-wide shadow-2xs cursor-pointer';
      headerBtn.innerHTML = '<span class="material-symbols-outlined text-[14px] text-amber-600">workspace_premium</span><span>PRO</span>';
    } else {
      headerBtn.className = 'flex items-center gap-1 px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white text-[11px] font-bold shadow-sm transition cursor-pointer';
      headerBtn.innerHTML = '<span class="material-symbols-outlined text-[14px]">bolt</span><span>Upgrade</span>';
    }
  }

  const badge = document.getElementById('profile-plan-badge');
  const quotasEl = document.getElementById('profile-plan-quotas');
  const actionBtn = document.getElementById('profile-plan-action-btn');

  if (badge) {
    if (ent.is_pro) {
      badge.className = 'px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-amber-100 text-amber-800 border border-amber-300';
      badge.textContent = ent.subscription_status === 'trialing' ? 'Pro (7-Day Trial)' : 'Gym Pro';
    } else {
      badge.className = 'px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-slate-200 text-slate-700';
      badge.textContent = 'Free Plan';
    }
  }

  if (quotasEl && ent.quotas) {
    const q = ent.quotas;
    const fmt = (item, label) => {
      if (!item) return '';
      if (item.limit === null || item.limit === undefined) {
        return `<div class="flex justify-between text-[11px]"><span class="text-slate-600">${label}</span><span class="font-bold text-emerald-700">Unlimited</span></div>`;
      }
      return `<div class="flex justify-between text-[11px]"><span class="text-slate-600">${label}</span><span class="font-bold text-slate-800">${item.used} / ${item.limit} (${item.period})</span></div>`;
    };
    quotasEl.innerHTML = [
      fmt(q.ai_scans, 'AI Book Scans'),
      fmt(q.stress_tests, 'Socratic Stress-Tests'),
      fmt(q.audio_plays, 'Neural Audio'),
      fmt(q.custom_stashes, 'Custom Stashes'),
    ].join('');
  }

  if (actionBtn) {
    if (ent.is_pro) {
      actionBtn.textContent = ent.billing_provider === 'stripe' ? 'Manage Subscription' : 'Switch Back to Free (Test Mode)';
      actionBtn.className = 'w-full py-2 rounded-lg bg-slate-200/80 hover:bg-slate-300 text-slate-700 text-[11px] font-bold transition cursor-pointer';
      actionBtn.onclick = () => (ent.billing_provider === 'stripe' ? openBillingPortal() : cancelMockPro());
    } else {
      actionBtn.textContent = 'Start 7-Day Free Pro Trial';
      actionBtn.className = 'w-full py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-bold transition cursor-pointer shadow-2xs';
      actionBtn.onclick = () => {
        if (typeof closeAuthModal === 'function') closeAuthModal();
        openPricingModal();
      };
    }
  }
}

function openPricingModal(contextMessage = '') {
  const modal = document.getElementById('pricing-modal');
  if (!modal) return;
  const banner = document.getElementById('pricing-context-banner');
  if (banner) {
    if (contextMessage) {
      banner.textContent = contextMessage;
      banner.classList.remove('hidden');
    } else {
      banner.classList.add('hidden');
    }
  }
  toggleBillingCycle(billingState.cycle);
  modal.classList.remove('hidden');
  modal.classList.add('flex');
}

function closePricingModal() {
  const modal = document.getElementById('pricing-modal');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.classList.remove('flex');
}

function toggleBillingCycle(cycle) {
  billingState.cycle = cycle === 'monthly' ? 'monthly' : 'yearly';
  const btnM = document.getElementById('billing-cycle-monthly');
  const btnY = document.getElementById('billing-cycle-yearly');
  const priceEl = document.getElementById('pricing-pro-price');
  const subEl = document.getElementById('pricing-pro-subtext');

  if (btnM && btnY) {
    if (billingState.cycle === 'yearly') {
      btnY.className = 'px-3.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold shadow-2xs cursor-pointer';
      btnM.className = 'px-3.5 py-1.5 rounded-lg text-slate-600 hover:text-slate-900 text-xs font-semibold cursor-pointer';
    } else {
      btnM.className = 'px-3.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold shadow-2xs cursor-pointer';
      btnY.className = 'px-3.5 py-1.5 rounded-lg text-slate-600 hover:text-slate-900 text-xs font-semibold cursor-pointer';
    }
  }

  if (priceEl && subEl) {
    if (billingState.cycle === 'yearly') {
      priceEl.innerHTML = '$6.58<span class="text-xs font-medium text-slate-500">/mo</span>';
      subEl.textContent = 'Billed $79/year after 7-day free trial (Save 27%)';
    } else {
      priceEl.innerHTML = '$9<span class="text-xs font-medium text-slate-500">/mo</span>';
      subEl.textContent = 'Billed monthly after 7-day free trial';
    }
  }
}

async function startProCheckout() {
  if (!window.currentUser) {
    closePricingModal();
    if (typeof openAuthModal === 'function') openAuthModal('register');
    if (typeof showToast === 'function') showToast('Sign in or try the 1-click Demo account to start your Pro trial.', 'person');
    return;
  }

  const cta = document.getElementById('btn-start-pro-checkout');
  if (cta) {
    cta.disabled = true;
    cta.textContent = 'Preparing Checkout...';
  }

  try {
    const res = await fetch('/api/billing/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ billing_cycle: billingState.cycle }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || 'Checkout failed');

    if (data.checkout_url) {
      window.location.href = data.checkout_url;
      return;
    }

    // Mock/Test mode instant activation
    await refreshEntitlements();
    closePricingModal();
    if (typeof triggerCelebrationConfetti === 'function') triggerCelebrationConfetti();
    if (typeof showToast === 'function') showToast('Microstash Pro (7-Day Trial) activated!', 'workspace_premium');
  } catch (err) {
    if (typeof showToast === 'function') showToast(err.message || 'Could not start checkout', 'error');
  } finally {
    if (cta) {
      cta.disabled = false;
      cta.textContent = 'Start 7-Day Free Trial';
    }
  }
}

async function openBillingPortal() {
  try {
    const res = await fetch('/api/billing/portal', { method: 'POST' });
    const data = await res.json();
    if (data.portal_url) {
      window.location.href = data.portal_url;
    }
  } catch (e) {}
}

async function cancelMockPro() {
  try {
    const res = await fetch('/api/billing/cancel', { method: 'POST' });
    if (res.ok) {
      await refreshEntitlements();
      if (typeof showToast === 'function') showToast('Switched back to Free plan.', 'info');
    }
  } catch (e) {}
}

window.openPricingModal = openPricingModal;
window.closePricingModal = closePricingModal;
window.toggleBillingCycle = toggleBillingCycle;
window.startProCheckout = startProCheckout;
window.openBillingPortal = openBillingPortal;
window.cancelMockPro = cancelMockPro;
window.refreshEntitlements = refreshEntitlements;

document.addEventListener('DOMContentLoaded', () => {
  refreshEntitlements();
});
