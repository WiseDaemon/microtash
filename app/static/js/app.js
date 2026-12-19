/**
 * Main Microstash Application Controller
 * Deepstash-inspired microlearning, swipe deck, feed, stashes, and AI Stashifier
 */

window.state = {
  ideas: [],
  stashes: [],
  leitnerIdeas: [],
  currentIdeaIndex: 0,
  currentLeitnerIndex: 0,
  isLeitnerRevealed: false,
  diagramViewMode: localStorage.getItem('microstash_diagram_mode') || 'canvas',
  readingLevel: localStorage.getItem('microstash_reading_level') || 'casual',
  activeTab: 'swipe',
  selectedTopic: 'All',
  searchQuery: '',
  stats: {
    streak_days: 1,
    doomscroll_mins_saved: 0,
    ideas_read_count: 0
  }
};

let searchDebounceTimeout = null;
let lastExtractedIdeas = [];
let lastExtractedBookTitle = "";
let lastExtractedAuthor = "";
let targetIdeaForStash = null;
let currentDeepDiveIdea = null;

document.addEventListener("DOMContentLoaded", async () => {
  if (typeof applyReadingLevelUI === 'function') applyReadingLevelUI();
  await loadStats();
  await loadStashes();
  await loadIdeas();
  await loadLeitnerDue();
  if (typeof initSwipeEngine === 'function') {
    initSwipeEngine();
  }
  if (typeof checkOnboardingStatus === 'function') {
    checkOnboardingStatus();
  }
  if (typeof initTouchSwipe === 'function') {
    initTouchSwipe();
  }

  // Auto-Fetch enter key & button listeners
  const queryInput = document.getElementById("autofetch-query");
  if (queryInput) {
    queryInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        runAutoFetchAndGenerate();
      }
    });
  }

  const btnAuto = document.getElementById("btn-run-autofetch");
  if (btnAuto) {
    btnAuto.addEventListener("click", (e) => {
      e.preventDefault();
      runAutoFetchAndGenerate();
    });
  }

  const btnManual = document.getElementById("btn-run-ai");
  if (btnManual) {
    btnManual.addEventListener("click", (e) => {
      e.preventDefault();
      runAIExtraction();
    });
  }

  // Keyboard navigation shortcuts
  document.addEventListener("keydown", (e) => {
    if (['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) {
      if (e.key === "Escape") {
        document.activeElement.blur();
        const searchDropdown = document.getElementById("global-search-autocomplete");
        if (searchDropdown) searchDropdown.classList.add("hidden");
      }
      return;
    }

    // Daily Recall Gym specific shortcuts
    if (window.state.activeTab === 'leitner') {
      if (e.key === " " || e.code === "Space") {
        if (!window.state.isLeitnerRevealed) {
          e.preventDefault();
          revealLeitnerAnswer();
          return;
        }
      } else if (window.state.isLeitnerRevealed) {
        if (e.key === "1" || e.key === "h" || e.key === "H") {
          e.preventDefault();
          submitLeitnerGrade('hard');
          return;
        } else if (e.key === "2" || e.key === "g" || e.key === "G") {
          e.preventDefault();
          submitLeitnerGrade('good');
          return;
        } else if (e.key === "3" || e.key === "e" || e.key === "E") {
          e.preventDefault();
          submitLeitnerGrade('easy');
          return;
        }
      }
    }

    // Perspective Views switching: 1=Detailed, 2=Summary, 3=Diagram
    if (window.state.activeTab === 'swipe') {
      if (e.key === "1") {
        e.preventDefault();
        switchCardView('detailed');
        return;
      } else if (e.key === "2") {
        e.preventDefault();
        switchCardView('summary');
        return;
      } else if (e.key === "3") {
        e.preventDefault();
        switchCardView('diagram');
        return;
      }
    }

    // Global Search trigger
    if (e.key === "/") {
      const searchInput = document.getElementById("global-book-search-input");
      if (searchInput) {
        e.preventDefault();
        searchInput.focus();
        searchInput.select();
        return;
      }
    }

    // Keyboard Shortcuts Cheat Sheet toggle
    if (e.key === "?") {
      e.preventDefault();
      const kModal = document.getElementById("keyboard-shortcuts-modal");
      if (kModal && !kModal.classList.contains("hidden")) {
        closeKeyboardShortcutsModal();
      } else {
        openKeyboardShortcutsModal();
      }
      return;
    }

    // Model Navigation: ArrowRight / J = Next, ArrowLeft / K = Prev
    if (e.key === "ArrowRight" || e.key === "j" || e.key === "J") {
      e.preventDefault();
      nextCard();
    } else if (e.key === "ArrowLeft" || e.key === "k" || e.key === "K") {
      e.preventDefault();
      prevCard();
    } else if (e.key === " " && window.state.activeTab === 'swipe') {
      e.preventDefault();
      nextCard();
    } else if (e.key === "f" || e.key === "F") {
      e.preventDefault();
      if (window.state.cardActiveView === 'diagram') {
        openDiagramFullscreenModal();
      } else if (typeof flipCard === 'function') {
        flipCard();
      }
    } else if (e.key === "t" || e.key === "T") {
      e.preventDefault();
      if (typeof openStressTestModal === 'function') {
        const ideas = window.state.ideas || [];
        const idea = ideas[window.state.currentIdeaIndex] || ideas[0];
        if (idea) openStressTestModal(idea.id);
      }
    } else if (e.key === "l" || e.key === "L") {
      e.preventDefault();
      toggleLikeCurrentCard();
    } else if (e.key === "s" || e.key === "S") {
      e.preventDefault();
      toggleSaveCurrentCard();
    } else if (e.key === "a" || e.key === "A") {
      e.preventDefault();
      if (typeof playCurrentCardAudio === 'function') playCurrentCardAudio();
    } else if (e.key === "d" || e.key === "D") {
      e.preventDefault();
      openDeepDiveModal();
    } else if (e.key === "Escape") {
      closeDiagramFullscreenModal();
      closeKeyboardShortcutsModal();
      closeDeepDiveModal();
      closeStashModal();
      closeCreateStashModal();
      if (typeof closeShareModal === 'function') closeShareModal();
      const searchDropdown = document.getElementById("global-search-autocomplete");
      if (searchDropdown) searchDropdown.classList.add("hidden");
    }
  });
});

// --- Tab Navigation ---
function switchTab(tabId) {
  window.state.activeTab = tabId;
  const tabs = ['swipe', 'leitner', 'feed', 'stashes', 'ai'];

  tabs.forEach(t => {
    const el = document.getElementById(`tab-${t}`);
    const navBtn = document.getElementById(`nav-btn-${t}`);
    const mNavBtn = document.getElementById(`m-nav-${t}`);

    if (t === tabId) {
      if (el) el.classList.remove('hidden');
      if (navBtn) {
        navBtn.classList.add('bg-indigo-600', 'text-white', 'shadow');
        navBtn.classList.remove('text-slate-300', 'hover:bg-slate-700/50');
      }
      if (mNavBtn) {
        mNavBtn.classList.add('text-indigo-400');
        mNavBtn.classList.remove('text-slate-400');
      }
    } else {
      if (el) el.classList.add('hidden');
      if (navBtn) {
        navBtn.classList.remove('bg-indigo-600', 'text-white', 'shadow');
        navBtn.classList.add('text-slate-300', 'hover:bg-slate-700/50');
      }
      if (mNavBtn) {
        mNavBtn.classList.remove('text-indigo-400');
        mNavBtn.classList.add('text-slate-400');
      }
    }
  });

  if (tabId === 'feed') {
    renderFeedGrid();
  } else if (tabId === 'stashes') {
    renderStashesGrid();
  } else if (tabId === 'leitner') {
    renderLeitnerCard();
  }

  if (window.lucide) lucide.createIcons();
}

// --- Data Fetchers ---
async function loadIdeas() {
  try {
    let url = '/api/ideas';
    if (window.state.selectedTopic === 'leitner-workout') {
      url = '/api/ideas/leitner/due';
    } else {
      const params = new URLSearchParams();
      if (window.state.selectedTopic && window.state.selectedTopic !== 'All' && window.state.selectedTopic !== 'all') {
        params.append('topic', window.state.selectedTopic);
      }
      if (window.state.searchQuery) {
        params.append('q', window.state.searchQuery);
      }
      url = `/api/ideas?${params.toString()}`;
    }

    const res = await fetch(url);
    const data = await res.json();
    window.state.ideas = data;

    if (window.state.currentIdeaIndex >= data.length) {
      window.state.currentIdeaIndex = 0;
    }

    updateSwipeCardDisplay();
    renderFeedGrid();
  } catch (err) {
    console.error("Failed to load ideas:", err);
  }
}

async function loadStashes() {
  try {
    const res = await fetch('/api/stashes');
    const data = await res.json();
    window.state.stashes = data;
    renderStashesGrid();
  } catch (err) {
    console.error("Failed to load stashes:", err);
  }
}

async function loadStats() {
  try {
    const res = await fetch('/api/stats');
    const data = await res.json();
    window.state.stats = data;

    const streakEl = document.getElementById("streak-counter");
    const doomscrollEl = document.getElementById("doomscroll-saved");

    if (streakEl) streakEl.textContent = `${data.streak_days} Day${data.streak_days > 1 ? 's' : ''}`;
    if (doomscrollEl) doomscrollEl.textContent = `${data.doomscroll_mins_saved}m Saved`;
  } catch (err) {
    console.error("Failed to load stats:", err);
  }
}

// --- Topic Theming Helpers ---
function getTopicBadgeClass(topic) {
  const t = (topic || '').toLowerCase();
  if (t.includes('model')) return 'badge-mental-models';
  if (t.includes('prod')) return 'badge-productivity';
  if (t.includes('stoic')) return 'badge-stoicism';
  if (t.includes('wealth') || t.includes('finan') || t.includes('money')) return 'badge-wealth';
  if (t.includes('psych')) return 'badge-psychology';
  if (t.includes('tech') || t.includes('ai')) return 'badge-tech';
  if (t.includes('health') || t.includes('bio')) return 'badge-health';
  return 'badge-mental-models';
}

function getTopicBorderClass(topic) {
  const t = (topic || '').toLowerCase();
  if (t.includes('model')) return 'border-t-mental-models';
  if (t.includes('prod')) return 'border-t-productivity';
  if (t.includes('stoic')) return 'border-t-stoicism';
  if (t.includes('wealth') || t.includes('finan') || t.includes('money')) return 'border-t-wealth';
  if (t.includes('psych')) return 'border-t-psychology';
  if (t.includes('tech') || t.includes('ai')) return 'border-t-tech';
  if (t.includes('health') || t.includes('bio')) return 'border-t-health';
  return 'border-t-mental-models';
}

function getTopicGlowColor(topic) {
  const t = (topic || '').toLowerCase();
  if (t.includes('model')) return 'rgba(99, 102, 241, 0.25)';
  if (t.includes('prod')) return 'rgba(16, 185, 129, 0.25)';
  if (t.includes('stoic')) return 'rgba(245, 158, 11, 0.25)';
  if (t.includes('wealth') || t.includes('finan')) return 'rgba(20, 184, 166, 0.25)';
  if (t.includes('psych')) return 'rgba(168, 85, 247, 0.25)';
  if (t.includes('tech') || t.includes('ai')) return 'rgba(14, 165, 233, 0.25)';
  if (t.includes('health')) return 'rgba(244, 63, 94, 0.25)';
  return 'rgba(99, 102, 241, 0.25)';
}

// --- Visual Explanation & Interactive Mermaid Engine ---
let mermaidInitialized = false;
let diagramRenderCounter = 0;
let currentDiagramZoom = 1.0;
let currentDiagramStepIndex = -1;
let activeDiagramNodes = [];
let currentPanX = 0;
let currentPanY = 0;
let isPanningDiagram = false;
let panStartX = 0;
let panStartY = 0;

function initMermaidIfNeeded() {
  if (mermaidInitialized) return;
  if (window.mermaid) {
    try {
      mermaid.initialize({
        startOnLoad: false,
        theme: 'base',
        securityLevel: 'loose',
        flowchart: {
          curve: 'basis',
          htmlLabels: true,
          nodeSpacing: 50,
          rankSpacing: 50,
          padding: 16
        },
        themeVariables: {
          darkMode: false,
          background: '#FFFFFF',
          primaryColor: '#EEF2FF',
          primaryTextColor: '#0F172A',
          primaryBorderColor: '#6366F1',
          lineColor: '#475569',
          secondaryColor: '#FEF3C7',
          secondaryTextColor: '#78350F',
          secondaryBorderColor: '#F59E0B',
          tertiaryColor: '#ECFDF5',
          tertiaryTextColor: '#064E3B',
          tertiaryBorderColor: '#10B981',
          edgeLabelBackground: '#FFFFFF',
          nodeBorder: '#CBD5E1',
          clusterBkg: '#F8FAFC',
          clusterBorder: '#CBD5E1',
          fontFamily: "'Plus Jakarta Sans', 'Inter', system-ui, sans-serif",
          fontSize: '13px'
        }
      });
      mermaidInitialized = true;
    } catch (e) {
      console.warn("Mermaid init warning:", e);
    }
  }
}

function sanitizeAndElevateMermaid(diag, targetElId) {
  if (!diag) return '';
  let clean = diag.trim().replace(/^```mermaid\s*/i, '').replace(/```\s*$/, '').trim();

  // Always normalize diagrams to top-down graph TD so flowcharts fit cards, modals, and mobile screens without squashing
  clean = clean.replace(/^(graph|flowchart)\s+LR\b/m, '$1 TD');

  // Convert diamonds id{Some Question} and id{"Some Question"} into stadium pills id(["Some Question"])
  // This completely eliminates oversized diamond distortions while preserving clear decision semantics
  clean = clean.replace(/([a-zA-Z0-9_]+)\{\s*"([^"\n]+)"\s*\}/g, '$1(["$2"])');
  clean = clean.replace(/([a-zA-Z0-9_]+)\{([^"\}\n][^\}\n]*)\}/g, '$1(["$2"])');

  // Auto-quote unquoted node definitions: id[Some Text] -> id["Some Text"]
  clean = clean.replace(/([a-zA-Z0-9_]+)\[([^"\]\n][^\]\n]*)\]/g, '$1["$2"]');

  // Strip parentheses and quotes inside edge labels: -->|Label (Detail)| -> -->|Label - Detail|
  clean = clean.replace(/(-->|-.->|==>|---|--)\s*\|([^|\n]+)\|/g, (match, arrow, label) => {
    let safe = label.replace(/[()]/g, '-').replace(/['"]/g, '').replace(/\s*-\s*-+\s*/g, ' - ').trim();
    safe = safe.replace(/^[-\s]+|[-\s]+$/g, '').trim();
    return `${arrow}|${safe}|`;
  });

  // Map dark fill hex codes to light, high-contrast pastel colors
  const darkToPastel = {
    '#064e3b': '#ECFDF5',
    '#065f46': '#ECFDF5',
    '#047857': '#D1FAE5',
    '#1e1b4b': '#EEF2FF',
    '#312e81': '#EEF2FF',
    '#1e3a8a': '#EFF6FF',
    '#1e40af': '#DBEAFE',
    '#0f172a': '#F8FAFC',
    '#1e293b': '#F1F5F9',
    '#334155': '#E2E8F0',
    '#881337': '#FFF1F2',
    '#831843': '#FFF1F2',
    '#9f1239': '#FFE4E6',
    '#be123c': '#FECDD3',
    '#78350f': '#FFFBEB',
    '#92400e': '#FEF3C7',
    '#b45309': '#FDE68A',
    '#581c87': '#FAF5FF',
    '#3b0764': '#F3E8FF',
    '#6b21a8': '#E9D5FF',
    '#134e4a': '#F0FDFA',
    '#115e59': '#CCFBF1',
    '#0f766e': '#CCFBF1'
  };

  clean = clean.replace(/(fill:\s*)(#[0-9a-fA-F]{3,6})/gi, (m, p1, hex) => {
    const l = hex.toLowerCase();
    return p1 + (darkToPastel[l] || hex);
  });

  // Ensure text in styled nodes is dark slate
  clean = clean.replace(/(color:\s*)(#fff\b|#ffffff\b|white\b)/gi, '$1#0F172A');

  return clean;
}

async function renderIdeaVisualDiagram(idea, targetElId) {
  const container = document.getElementById(targetElId);
  if (!container || !idea) return;

  container.classList.add('mermaid');

  // In modal, if user selected Adaptive Step Flow, render directly
  if (targetElId === 'modal-diagram-render' && window.state.diagramViewMode === 'flow') {
    container.innerHTML = renderStyledStepFlow(idea);
    if (window.lucide) lucide.createIcons();
    return;
  }

  initMermaidIfNeeded();
  const rawDiagram = idea.visual_diagram || generateClientFallbackDiagram(idea);

  if (window.mermaid && rawDiagram) {
    try {
      diagramRenderCounter++;
      const uniqueId = `mermaid-svg-${diagramRenderCounter}-${Date.now()}`;
      const cleanDiag = sanitizeAndElevateMermaid(rawDiagram, targetElId);
      const { svg } = await mermaid.render(uniqueId, cleanDiag);
      container.innerHTML = svg;
      
      const svgEl = container.querySelector('svg');
      if (svgEl) {
        // Natural aspect ratio preservation:
        svgEl.style.width = '100%';
        svgEl.style.height = 'auto';
        svgEl.style.display = 'block';
        svgEl.style.margin = '0 auto';

        // Ensure diagrams have comfortable width (between 380px and 560px) so nodes and labels breathe
        const vb = svgEl.viewBox?.baseVal;
        const naturalWidth = (vb && vb.width > 0) ? vb.width : 450;
        svgEl.style.maxWidth = `${Math.min(Math.max(naturalWidth, 380), 560)}px`;
        svgEl.style.overflow = 'visible';

        // Make nodes and edges genuinely interactive!
        if (targetElId === 'modal-diagram-render') {
          setupModalInteractiveDiagram(svgEl, idea);
        } else if (targetElId === 'card-back-diagram-render') {
          setupCardBackInteractiveDiagram(svgEl, idea);
        }
      }
      return;
    } catch (err) {
      console.warn("[Mermaid] Render failed, falling back to structured flow:", err);
    }
  }

  container.innerHTML = renderStyledStepFlow(idea);
  if (window.lucide) lucide.createIcons();
}

function setupModalInteractiveDiagram(svgEl, idea) {
  // Query all node elements generated by Mermaid
  const rawNodes = svgEl.querySelectorAll('.node, g[id*="flowchart-"]');
  // Deduplicate and filter out nested labels
  const uniqueNodes = Array.from(rawNodes).filter((n, i, arr) => {
    return !arr.some(parent => parent !== n && parent.contains(n));
  });

  activeDiagramNodes = uniqueNodes;
  currentDiagramStepIndex = -1;
  currentDiagramZoom = 1.0;
  currentPanX = 0;
  currentPanY = 0;
  applyDiagramTransform();

  const stepLabel = document.getElementById("diagram-step-label");
  if (stepLabel) {
    stepLabel.textContent = `Step 1 of ${uniqueNodes.length || 3}`;
  }

  // Attach interactive click and hover to each node
  uniqueNodes.forEach((node, index) => {
    node.setAttribute('role', 'button');
    node.setAttribute('tabindex', '0');
    node.classList.add('cursor-pointer');

    node.addEventListener('click', (e) => {
      e.stopPropagation();
      selectDiagramNode(node, index, uniqueNodes.length, idea);
    });
  });

  // Attach drag-to-pan handlers on modal-diagram-container
  const panContainer = document.getElementById("modal-diagram-container");
  if (panContainer && !panContainer.dataset.panSetup) {
    panContainer.dataset.panSetup = "true";

    panContainer.addEventListener('mousedown', (e) => {
      // Don't drag if clicking buttons
      if (e.target.closest('button')) return;
      isPanningDiagram = true;
      panStartX = e.clientX - currentPanX;
      panStartY = e.clientY - currentPanY;
    });

    window.addEventListener('mousemove', (e) => {
      if (!isPanningDiagram) return;
      currentPanX = e.clientX - panStartX;
      currentPanY = e.clientY - panStartY;
      applyDiagramTransform();
    });

    window.addEventListener('mouseup', () => {
      isPanningDiagram = false;
    });

    // Mouse wheel zoom
    panContainer.addEventListener('wheel', (e) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.08 : -0.08;
      zoomDiagram(delta);
    }, { passive: false });
  }
}

function setupCardBackInteractiveDiagram(svgEl, idea) {
  const nodes = svgEl.querySelectorAll('.node, g[id*="flowchart-"]');
  nodes.forEach((node) => {
    node.classList.add('cursor-pointer');
    node.addEventListener('click', (e) => {
      e.stopPropagation();
      nodes.forEach(n => n.classList.remove('active-step-node'));
      node.classList.add('active-step-node');
      const text = extractNodeText(node);
      const actionEl = document.getElementById("card-back-action");
      if (actionEl && text) {
        actionEl.innerHTML = `<strong class="text-sky-300">Active Node [${text}]:</strong> Observe how this stage governs the overall mental model.`;
      }
    });
  });
}

function applyDiagramTransform() {
  const canvas = document.getElementById("modal-diagram-render");
  if (canvas) {
    canvas.style.transform = `translate(${currentPanX}px, ${currentPanY}px) scale(${currentDiagramZoom})`;
  }
  const badge = document.getElementById("diagram-zoom-badge");
  if (badge) {
    badge.textContent = `${Math.round(currentDiagramZoom * 100)}%`;
  }
}

function zoomDiagram(delta) {
  currentDiagramZoom = Math.max(0.6, Math.min(2.4, currentDiagramZoom + delta));
  applyDiagramTransform();
}

function resetDiagramZoom() {
  currentDiagramZoom = 1.0;
  currentPanX = 0;
  currentPanY = 0;
  applyDiagramTransform();
}

function stepDiagram(delta) {
  if (!activeDiagramNodes || !activeDiagramNodes.length) return;
  const total = activeDiagramNodes.length;
  
  if (currentDiagramStepIndex === -1 && delta > 0) {
    currentDiagramStepIndex = 0;
  } else {
    currentDiagramStepIndex = (currentDiagramStepIndex + delta + total) % total;
  }

  const targetNode = activeDiagramNodes[currentDiagramStepIndex];
  if (targetNode) {
    selectDiagramNode(targetNode, currentDiagramStepIndex, total, currentDeepDiveIdea);
  }
}

function resetDiagramStep() {
  currentDiagramStepIndex = -1;
  activeDiagramNodes.forEach(n => n.classList.remove('active-step-node'));
  const svgEl = document.querySelector('#modal-diagram-render svg');
  if (svgEl) svgEl.classList.remove('focus-mode');
  
  const stepLabel = document.getElementById("diagram-step-label");
  if (stepLabel) {
    stepLabel.textContent = `Step 1 of ${activeDiagramNodes.length || 3}`;
  }
  dismissNodeInspector();
  resetDiagramZoom();
}

function extractNodeText(node) {
  if (!node) return "";
  // Check foreignObject or text element
  const textEl = node.querySelector('.nodeLabel, foreignObject, text') || node;
  return (textEl.textContent || "").replace(/\s+/g, ' ').trim();
}

function selectDiagramNode(node, index, total, idea) {
  currentDiagramStepIndex = index;
  
  // Update visual node classes
  activeDiagramNodes.forEach(n => n.classList.remove('active-step-node'));
  node.classList.add('active-step-node');

  const svgEl = document.querySelector('#modal-diagram-render svg');
  if (svgEl) svgEl.classList.add('focus-mode');

  // Update step pill label
  const stepLabel = document.getElementById("diagram-step-label");
  if (stepLabel) {
    stepLabel.textContent = `Step ${index + 1} of ${total}`;
  }

  // Extract clean node text
  const rawText = extractNodeText(node);
  const cleanTitle = rawText.length > 50 ? rawText.substring(0, 48) + '...' : rawText;

  // Update Live Node Inspector Card
  const titleEl = document.getElementById("inspector-node-title");
  const descEl = document.getElementById("inspector-node-desc");
  const ruleEl = document.getElementById("inspector-rule-text");
  const badgeEl = document.getElementById("inspector-badge");

  if (titleEl) titleEl.textContent = cleanTitle || `Stage ${index + 1}`;
  if (badgeEl) badgeEl.textContent = `Step ${index + 1} / ${total}`;

  // Generate contextual explanation based on position in flow
  let roleDesc = "";
  let ruleText = "";

  const textLower = cleanTitle.toLowerCase();
  if (textLower.includes("problem") || textLower.includes("context") || textLower.includes("standard") || textLower.includes("cue") || index === 0) {
    roleDesc = `Initiating Condition: Captures the raw intuitive default, environmental trigger, or status quo assumptions before applying ${idea ? idea.title : 'the mental model'}.`;
    ruleText = "Notice the quick mental shortcut your brain wants to take here.";
  } else if (textLower.includes("invert") || textLower.includes("principles") || textLower.includes("filter") || textLower.includes("action") || textLower.includes("routine")) {
    roleDesc = `The Transformative Operator: This is where ${idea ? idea.title : 'the model'} actively intervenes. By imposing counter-intuitive constraints, you filter signal from noise and isolate fundamental physics.`;
    ruleText = idea && idea.action_item ? idea.action_item : "Eliminate failure modes and reason upwards from immutable axioms.";
  } else if (textLower.includes("catastrophe") || textLower.includes("residue") || textLower.includes("trap") || textLower.includes("loss")) {
    roleDesc = `Critical Failure Vector: The hidden downside or systemic penalty that un-inverted or distracted thinkers walk into unknowingly.`;
    ruleText = "Pre-mortems and margin-of-safety guardrails neutralize this exact landmine.";
  } else {
    roleDesc = `Compounding Output & Asymmetric Payoff: The sustainable strategic advantage produced when the model runs to completion. Success becomes the natural residue.`;
    ruleText = "Preserves infinite upside while strictly capping downside exposure.";
  }

  if (descEl) descEl.textContent = roleDesc;
  if (ruleEl) ruleEl.textContent = ruleText;

  if (window.lucide) lucide.createIcons();
}

function dismissNodeInspector() {
  const titleEl = document.getElementById("inspector-node-title");
  const descEl = document.getElementById("inspector-node-desc");
  const ruleEl = document.getElementById("inspector-rule-text");
  const badgeEl = document.getElementById("inspector-badge");

  if (titleEl) titleEl.textContent = "Select a node to inspect";
  if (badgeEl) badgeEl.textContent = "Active Node";
  if (descEl) descEl.textContent = "Click on any stage in the flow above to see its role in the mental model, cognitive dynamics, and strategic heuristic.";
  if (ruleEl) ruleEl.textContent = "Interactive mental model simulation ready.";

  activeDiagramNodes.forEach(n => n.classList.remove('active-step-node'));
  const svgEl = document.querySelector('#modal-diagram-render svg');
  if (svgEl) svgEl.classList.remove('focus-mode');
}

function generateClientFallbackDiagram(idea) {
  const title = (idea.title || 'Mental Model').replace(/["']/g, '');
  const t = (idea.topic || '').toLowerCase();
  if (t.includes('prod') || t.includes('habit')) {
    return `graph LR\n  Cue[Context & Trigger] --> Action[${title}: Micro Action]\n  Action --> Reward[Intrinsic Dopamine]\n  Reward -->|Compounding Loop| Habit[Identity Routine]\n  style Cue fill:#312e81,stroke:#818cf8,color:#fff\n  style Action fill:#064e3b,stroke:#34d399,color:#fff\n  style Reward fill:#78350f,stroke:#fbbf24,color:#fff\n  style Habit fill:#0f766e,stroke:#2dd4bf,color:#fff`;
  } else if (t.includes('stoic')) {
    return `graph TD\n  Event[External Reality / Stressor] --> Filter{Dichotomy of Control}\n  Filter -->|Things Outside Control| Detach[Radical Acceptance & Peace]\n  Filter -->|Things Within Control| Action[${title}: Virtuous Action]\n  style Event fill:#881337,stroke:#f43f5e,color:#fff\n  style Filter fill:#78350f,stroke:#f59e0b,color:#fff\n  style Detach fill:#1e1b4b,stroke:#818cf8,color:#fff\n  style Action fill:#064e3b,stroke:#10b981,color:#fff`;
  } else {
    return `graph TD\n  Problem[Conventional Assumption / Bias] --> Deconstruct[${title}: Analytical Filter]\n  Deconstruct --> Principles[Foundational First Principles]\n  Principles --> Output[High-Leverage Asymmetric Solution]\n  style Problem fill:#312e81,stroke:#6366f1,color:#fff\n  style Deconstruct fill:#78350f,stroke:#f59e0b,color:#fff\n  style Principles fill:#881337,stroke:#f43f5e,color:#fff\n  style Output fill:#064e3b,stroke:#10b981,color:#fff`;
  }
}

function renderStyledStepFlow(idea) {
  const title = idea.title || 'Mental Model';
  const hook = idea.one_liner || 'Core Challenge';
  const action = idea.action_item || 'Execute asymmetric high-leverage action.';
  const example = idea.example || 'Applied across high-stakes domains to minimize systematic failure.';

  return `
    <div class="w-full flex flex-col space-y-3 py-1 text-xs">
      <!-- Step 1: Trigger / Problem -->
      <div class="p-3.5 rounded-xl bg-blue-50 border border-blue-200 flex items-start space-x-3">
        <div class="w-7 h-7 rounded-lg bg-blue-100 text-blue-700 border border-blue-300 flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">
          1
        </div>
        <div class="flex-1">
          <div class="flex items-center justify-between mb-1">
            <span class="text-[10px] text-blue-700 font-bold uppercase tracking-wider">Trigger / Problem State</span>
            <span class="text-[10px] text-slate-500">Context</span>
          </div>
          <p class="text-xs sm:text-sm font-semibold text-slate-900">${hook}</p>
        </div>
      </div>

      <!-- Arrow Down Connector -->
      <div class="flex items-center justify-center text-slate-600 -my-1">
        <i data-lucide="arrow-down" class="w-4 h-4 text-slate-600"></i>
      </div>

      <!-- Step 2: Mental Model Filter -->
      <div class="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start space-x-3">
        <div class="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 border border-emerald-300 flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">
          2
        </div>
        <div class="flex-1">
          <div class="flex items-center justify-between mb-1">
            <span class="text-[10px] text-emerald-700 font-bold uppercase tracking-wider">Mental Model / First Principles</span>
            <span class="text-[10px] text-emerald-600 font-mono">Algorithm</span>
          </div>
          <p class="text-xs sm:text-sm font-bold text-slate-900">${title}</p>
          <p class="text-xs text-slate-700 mt-1 leading-relaxed">${idea.summary || ''}</p>
        </div>
      </div>

      <!-- Arrow Down Connector -->
      <div class="flex items-center justify-center text-slate-600 -my-1">
        <i data-lucide="arrow-down" class="w-4 h-4 text-slate-600"></i>
      </div>

      <!-- Step 3: High-Leverage Payoff -->
      <div class="p-3.5 rounded-xl bg-indigo-50 border border-indigo-200 flex items-start space-x-3">
        <div class="w-7 h-7 rounded-lg bg-indigo-100 text-indigo-700 border border-indigo-300 flex items-center justify-center font-bold text-xs shrink-0 mt-0.5">
          3
        </div>
        <div class="flex-1">
          <div class="flex items-center justify-between mb-1">
            <span class="text-[10px] text-indigo-700 font-bold uppercase tracking-wider">Practical Payoff & Asymmetric Execution</span>
            <span class="text-[10px] text-indigo-600 font-mono">Impact</span>
          </div>
          <p class="text-xs sm:text-sm font-semibold text-slate-900">${action}</p>
          <div class="mt-2 pt-2 border-t border-indigo-200 text-[11px] text-slate-700">
            <span class="font-bold text-indigo-800">Case Example:</span> ${example}
          </div>
        </div>
      </div>
    </div>
  `;
}

function setDiagramViewMode(mode) {
  window.state.diagramViewMode = mode;
  try {
    localStorage.setItem('microstash_diagram_mode', mode);
  } catch (e) {}

  const canvasBtn = document.getElementById('view-mode-canvas-btn');
  const flowBtn = document.getElementById('view-mode-flow-btn');
  const stepperToolbar = document.getElementById('diagram-stepper-toolbar');

  if (mode === 'flow') {
    if (canvasBtn) {
      canvasBtn.classList.remove('bg-indigo-600', 'text-white', 'shadow');
      canvasBtn.classList.add('text-slate-400');
    }
    if (flowBtn) {
      flowBtn.classList.add('bg-indigo-600', 'text-white', 'shadow');
      flowBtn.classList.remove('text-slate-400');
    }
    if (stepperToolbar) stepperToolbar.classList.add('opacity-40', 'pointer-events-none');
  } else {
    if (canvasBtn) {
      canvasBtn.classList.add('bg-indigo-600', 'text-white', 'shadow');
      canvasBtn.classList.remove('text-slate-400');
    }
    if (flowBtn) {
      flowBtn.classList.remove('bg-indigo-600', 'text-white', 'shadow');
      flowBtn.classList.add('text-slate-400');
    }
    if (stepperToolbar) stepperToolbar.classList.remove('opacity-40', 'pointer-events-none');
  }

  if (currentDeepDiveIdea) {
    renderIdeaVisualDiagram(currentDeepDiveIdea, 'modal-diagram-render');
  }
}

// --- Swipe Card Display ---
function updateSwipeCardDisplay() {
  const ideas = window.state.ideas;
  if (!ideas.length) {
    const emptyCt = document.getElementById("card-title");
    if (emptyCt) emptyCt.textContent = "All caught up!";
    const emptyCol = document.getElementById("card-one-liner");
    if (emptyCol) emptyCol.textContent = "You've absorbed all microlearning cards in this filter.";
    const emptyCs = document.getElementById("card-summary");
    if (emptyCs) emptyCs.textContent = "Switch topics or use the AI Stashifier to generate more bite-sized wisdom from any book or article!";
    const emptyDp = document.getElementById("deck-progress");
    if (emptyDp) emptyDp.textContent = "(0 of 0)";
    return;
  }

  const idx = window.state.currentIdeaIndex;
  const idea = ideas[idx];
  if (!idea) return;

  const progressEl = document.getElementById("deck-progress");
  if (progressEl) progressEl.textContent = `(${idx + 1} of ${ideas.length})`;

  // Front face elements & Dynamic Topic Theming
  const topicEl = document.getElementById("card-topic");
  if (topicEl) {
    topicEl.textContent = idea.topic;
    topicEl.className = `px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${getTopicBadgeClass(idea.topic)}`;
  }

  // Dynamic ambient glow
  const glowEl = document.getElementById("card-glow");
  if (glowEl) {
    glowEl.style.background = `radial-gradient(circle, ${getTopicGlowColor(idea.topic)} 0%, rgba(0,0,0,0) 70%)`;
  }

  const rtEl = document.getElementById("card-read-time");
  if (rtEl) rtEl.textContent = `${idea.read_time_mins || 1} min read`;

  const titleEl = document.getElementById("card-title");
  if (titleEl) titleEl.textContent = idea.title;

  const oneLinerEl = document.getElementById("card-one-liner");
  if (oneLinerEl) oneLinerEl.textContent = idea.one_liner;

  const summaryEl = document.getElementById("card-summary");
  if (summaryEl) summaryEl.textContent = idea.summary;

  const authorEl = document.getElementById("card-author");
  if (authorEl) authorEl.textContent = idea.author;

  const sourceEl = document.getElementById("card-source");
  if (sourceEl) sourceEl.textContent = idea.source;

  const likesValEl = document.getElementById("card-likes-val");
  if (likesValEl) likesValEl.textContent = idea.likes;

  // Like button visual
  const likeBtn = document.getElementById("icon-like");
  if (likeBtn) {
    likeBtn.classList.toggle("text-rose-500", !!idea.is_liked);
    likeBtn.classList.toggle("fill-rose-500", !!idea.is_liked);
  }

  // Save button visual
  const saveBtn = document.getElementById("icon-save");
  if (saveBtn) {
    saveBtn.classList.toggle("fill-white", !!idea.is_saved);
  }

  // Back face elements (Detailed / Flip)
  const cbQuote = document.getElementById("card-back-quote");
  if (cbQuote) cbQuote.textContent = idea.quote ? `“${idea.quote.replace(/^["“”]|["“”]$/g, '')}”` : `“${idea.one_liner}”`;

  const cbAction = document.getElementById("card-back-action");
  if (cbAction) cbAction.textContent = idea.action_item || "Reflect on this mental model and observe how it applies in your decisions today.";

  const exampleEl = document.getElementById("card-back-example");
  if (exampleEl) {
    exampleEl.textContent = idea.example || idea.detailed_explanation || "Focus first on identifying and removing major failure vectors and inefficiencies.";
  }

  const tagsContainer = document.getElementById("card-back-tags");
  if (tagsContainer) {
    tagsContainer.innerHTML = (idea.tags || []).map(t => `
      <span class="px-2.5 py-1 rounded-md bg-slate-800 text-xs text-slate-300 border border-slate-700">${t}</span>
    `).join('');
  }

  // Render Visual Architecture Diagram on Card Back
  const cbDiag = document.getElementById('card-back-diagram-render');
  if (cbDiag) {
    renderIdeaVisualDiagram(idea, 'card-back-diagram-render');
  }

  if (window.lucide) lucide.createIcons();
}

function advanceCard() {
  if (!window.state.ideas.length) return;
  window.state.currentIdeaIndex = (window.state.currentIdeaIndex + 1) % window.state.ideas.length;
  updateSwipeCardDisplay();
}

async function recordCurrentIdeaRead() {
  const idea = window.state.ideas[window.state.currentIdeaIndex];
  if (!idea) return;
  try {
    await fetch(`/api/ideas/${idea.id}/read`, { method: 'POST' });
    loadStats();
  } catch (err) {
    console.error("Failed to record read:", err);
  }
}

async function toggleLikeCurrentCard() {
  const idea = window.state.ideas[window.state.currentIdeaIndex];
  if (!idea) return;
  try {
    const res = await fetch(`/api/ideas/${idea.id}/like`, { method: 'POST' });
    const updated = await res.json();
    idea.likes = updated.likes;
    idea.is_liked = updated.is_liked;
    updateSwipeCardDisplay();
  } catch (err) {
    console.error("Failed to like:", err);
  }
}

async function toggleSaveCurrentCard(silent = false) {
  const idea = window.state.ideas[window.state.currentIdeaIndex];
  if (!idea) return;
  if (!silent) {
    openStashModal(idea.id);
  } else {
    try {
      const res = await fetch(`/api/ideas/${idea.id}/save`, { method: 'POST' });
      const updated = await res.json();
      idea.is_saved = updated.is_saved;
      idea.saved_count = updated.saved_count;
      updateSwipeCardDisplay();
      loadStats();
    } catch (err) {
      console.error("Failed to save:", err);
    }
  }
}

// --- Feed Tab ---
function filterByTopic(topic) {
  window.state.selectedTopic = topic;
  
  document.querySelectorAll(".topic-pill").forEach(pill => {
    if (pill.textContent.trim().toLowerCase() === topic.toLowerCase()) {
      pill.classList.add("bg-indigo-600", "text-white");
      pill.classList.remove("bg-slate-800", "text-slate-300");
    } else {
      pill.classList.remove("bg-indigo-600", "text-white");
      pill.classList.add("bg-slate-800", "text-slate-300");
    }
  });

  loadIdeas();
}

function debounceFeedSearch() {
  clearTimeout(searchDebounceTimeout);
  searchDebounceTimeout = setTimeout(() => {
    const input = document.getElementById("feed-search-input");
    window.state.searchQuery = input ? input.value.trim() : '';
    loadIdeas();
  }, 250);
}

function renderFeedGrid() {
  const container = document.getElementById("feed-grid");
  if (!container) return;

  const ideas = window.state.ideas;
  if (!ideas.length) {
    container.innerHTML = `
      <div class="col-span-full py-16 text-center text-slate-500">
        <i data-lucide="inbox" class="w-12 h-12 mx-auto mb-3 opacity-40"></i>
        <p class="text-base font-semibold">No microlearning cards match your search</p>
        <p class="text-xs text-slate-500 mt-1">Try another keyword or generate new cards with the AI Stashifier</p>
      </div>
    `;
    if (window.lucide) lucide.createIcons();
    return;
  }

  container.innerHTML = ideas.map((idea, index) => {
    const hasDeepDive = idea.detailed_explanation && idea.detailed_explanation.trim().length >= 100;
    return `
    <div class="group glass-card border border-slate-800/80 ${getTopicBorderClass(idea.topic)} hover:border-indigo-500/50 rounded-3xl p-6 flex flex-col justify-between shadow-lg transition-all duration-300 hover:-translate-y-1.5 hover:shadow-2xl">
      <div>
        <div class="flex items-center justify-between mb-3">
          <div class="flex items-center space-x-2">
            <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider ${getTopicBadgeClass(idea.topic)}">
              ${idea.topic}
            </span>
            ${hasDeepDive ? `
              <span class="inline-flex items-center space-x-1 px-2 py-0.5 rounded-full bg-purple-500/15 text-purple-300 border border-purple-500/25 text-[10px] font-semibold" title="Includes authentic in-depth theoretical breakdown and case study">
                <i data-lucide="sparkles" class="w-2.5 h-2.5"></i>
                <span>Deep Dive</span>
              </span>
            ` : ''}
          </div>
          <span class="text-xs text-slate-400 flex items-center space-x-1">
            <i data-lucide="clock" class="w-3 h-3"></i>
            <span>${idea.read_time_mins || 1}m</span>
          </span>
        </div>

        <h3 class="text-lg font-bold text-slate-900 mb-1.5 leading-snug group-hover:text-blue-600 transition">
          ${idea.title}
        </h3>
        
        <p class="text-xs text-blue-600 font-medium mb-3">
          ${idea.one_liner}
        </p>

        <p class="text-xs text-slate-700 leading-relaxed line-clamp-4 mb-4">
          ${idea.summary}
        </p>
      </div>

      <div class="pt-4 border-t border-slate-100 flex items-center justify-between">
        <div class="text-[11px]">
          <span class="font-semibold text-slate-900 block truncate max-w-[120px]">${idea.author}</span>
          <span class="text-slate-500 block truncate max-w-[120px]">${idea.source}</span>
        </div>

        <div class="flex items-center space-x-1">
          <button onclick="openStressTestModal('${idea.id}')" class="px-2.5 py-1.5 rounded-xl bg-amber-500/10 hover:bg-amber-600 text-amber-700 hover:text-white border border-amber-500/30 text-xs font-semibold flex items-center space-x-1 transition shadow-sm" title="Socratic Dilemma Stress-Test">
            <i data-lucide="zap" class="w-3.5 h-3.5 text-amber-600"></i>
            <span class="hidden sm:inline">Stress Test</span>
          </button>
          <button onclick="openDeepDiveModal('${idea.id}')" class="px-2.5 py-1.5 rounded-xl bg-indigo-500/10 hover:bg-indigo-600 text-indigo-700 hover:text-white border border-indigo-500/30 text-xs font-semibold flex items-center space-x-1 transition shadow-sm" title="Detailed explanation and example">
            <i data-lucide="book-open" class="w-3.5 h-3.5"></i>
            <span>Detailed</span>
          </button>
          <button onclick="playIdeaAudioById('${idea.id}')" class="p-2 rounded-xl text-slate-600 hover:text-sky-600 hover:bg-slate-100 transition" title="Listen">
            <i data-lucide="volume-2" class="w-4 h-4"></i>
          </button>
          <button onclick="openStashModal('${idea.id}')" class="p-2 rounded-xl text-slate-600 hover:text-indigo-600 hover:bg-slate-100 transition" title="Save to Stash">
            <i data-lucide="bookmark" class="w-4 h-4 ${idea.is_saved ? 'fill-indigo-600 text-indigo-600' : ''}"></i>
          </button>
          <button onclick="jumpToSwipeCard(${index})" class="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-indigo-600 text-slate-700 hover:text-white border border-slate-200 text-xs font-semibold flex items-center space-x-1 transition" title="Open in Swipe Deck">
            <span>Swipe</span>
            <i data-lucide="chevron-right" class="w-3.5 h-3.5"></i>
          </button>
        </div>
      </div>
    </div>
    `;
  }).join('');

  if (window.lucide) lucide.createIcons();
}

function jumpToSwipeCard(index) {
  window.state.currentIdeaIndex = index;
  updateSwipeCardDisplay();
  switchTab('swipe');
}

async function playIdeaAudioById(id) {
  let idea = (window.state.ideas || []).find(i => String(i.id) === String(id));
  if (!idea && lastExtractedIdeas.length) {
    idea = lastExtractedIdeas.find(i => String(i.id) === String(id));
  }
  if (!idea) {
    try {
      const res = await fetch(`/api/ideas/${id}`);
      if (res.ok) idea = await res.json();
    } catch (e) {
      console.warn("Could not fetch idea for audio:", e);
    }
  }

  if (idea && typeof startAudioForIdea === 'function') {
    startAudioForIdea(idea);
  }
}

// --- Stashes Tab Delegated to social.js (Clean Bento Design) ---
// renderStashesGrid, viewStashDetail, and closeStashDetail are powered by social.js

async function removeIdeaFromStash(stashId, ideaId) {
  try {
    await fetch(`/api/stashes/${stashId}/ideas/${ideaId}`, { method: 'DELETE' });
    viewStashDetail(stashId);
    loadStashes();
  } catch (err) {
    console.error("Failed to remove idea:", err);
  }
}

// --- Stash Picker Modal ---
function openStashModal(ideaId) {
  targetIdeaForStash = ideaId;
  const modal = document.getElementById("stash-modal");
  const list = document.getElementById("stash-picker-list");
  if (!modal || !list) return;

  const stashes = window.state.stashes;
  list.innerHTML = stashes.map(stash => `
    <button onclick="saveIdeaToSpecificStash('${stash.id}')" class="w-full p-3 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-left flex items-center justify-between transition shadow-2xs">
      <div class="flex items-center space-x-3">
        <div class="w-8 h-8 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
          <i data-lucide="${stash.icon || 'bookmark'}" class="w-4 h-4"></i>
        </div>
        <div>
          <span class="text-sm font-semibold text-slate-900 block">${stash.title}</span>
          <span class="text-[11px] text-slate-500 block">${stash.ideas_count} ideas</span>
        </div>
      </div>
      <i data-lucide="plus" class="w-4 h-4 text-slate-400"></i>
    </button>
  `).join('');

  modal.classList.remove("hidden");
  if (window.lucide) lucide.createIcons();
}

function closeStashModal() {
  const modal = document.getElementById("stash-modal");
  if (modal) modal.classList.add("hidden");
}

async function saveIdeaToSpecificStash(stashId) {
  if (!targetIdeaForStash) return;
  try {
    await fetch(`/api/stashes/${stashId}/ideas`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idea_id: targetIdeaForStash })
    });
    closeStashModal();
    alert("Saved to stash!");
    loadStashes();
    loadIdeas();
  } catch (err) {
    console.error("Failed to add to stash:", err);
  }
}

// --- Create New Stash Modal ---
function openCreateStashModal() {
  document.getElementById("create-stash-modal").classList.remove("hidden");
}

function closeCreateStashModal() {
  document.getElementById("create-stash-modal").classList.add("hidden");
}

async function submitNewStash() {
  const title = document.getElementById("new-stash-title").value.trim();
  const desc = document.getElementById("new-stash-desc").value.trim();
  const color = document.querySelector('input[name="stash-color"]:checked')?.value || 'indigo';

  if (!title) {
    alert("Please enter a title for your stash.");
    return;
  }

  try {
    await fetch('/api/stashes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: title,
        description: desc || "Personal collection of microlearning nuggets.",
        icon: "bookmark",
        color: color
      })
    });
    closeCreateStashModal();
    loadStashes();
  } catch (err) {
    console.error("Failed to create stash:", err);
  }
}

function formatMarkdownInline(str) {
  if (!str) return "";
  // Inline Math $formula$ -> styled mathematical notation
  let res = str.replace(/\$([^$\n]+)\$/g, (m, math) => {
    let formatted = math
      .replace(/\\propto/g, '∝')
      .replace(/\\approx/g, '≈')
      .replace(/\\times/g, '×')
      .replace(/\\le/g, '≤')
      .replace(/\\ge/g, '≥')
      .replace(/\^([a-zA-Z0-9]+)/g, '<sup>$1</sup>');
    return `<span class="font-mono text-blue-700 bg-blue-50 px-1 py-0.5 rounded text-[11px] border border-blue-200 font-semibold">${formatted}</span>`;
  });
  // Bold **text** -> high-contrast dark slate
  res = res.replace(/\*\*(.*?)\*\*/g, '<strong class="text-slate-900 font-bold">$1</strong>');
  // Italic *text* -> readable dark slate italic
  res = res.replace(/(?<!\*)\*(?!\*)(.*?)(?<!\*)\*(?!\*)/g, '<em class="text-slate-800 font-medium italic">$1</em>');
  // Italic _text_ -> readable dark slate italic
  res = res.replace(/(?<!_)_(?!_)(.*?)(?<!_)_(?!_)/g, '<em class="text-slate-800 font-medium italic">$1</em>');
  // Code `code` -> clean light slate pill
  res = res.replace(/`([^`]+)`/g, '<code class="px-1.5 py-0.5 rounded bg-slate-100 text-blue-700 font-mono text-[11px] border border-slate-200">$1</code>');
  // Links [text](url) -> styled anchor
  res = res.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer" class="text-blue-600 underline font-semibold hover:text-blue-800">$1</a>');
  return res;
}

function renderMarkdownTable(rows) {
  if (!rows || !rows.length) return "";
  const cleanRows = rows.map(r => r.trim()).filter(Boolean);
  if (!cleanRows.length) return "";

  const parseRow = (row) => {
    return row.replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
  };

  const headerCells = parseRow(cleanRows[0]);
  let bodyStartIndex = 1;
  if (cleanRows.length > 1 && /^[\s|:-]+$/.test(cleanRows[1])) {
    bodyStartIndex = 2;
  }

  let tableHtml = `<div class="my-3.5 overflow-x-auto rounded-xl border border-slate-200 shadow-2xs">
    <table class="w-full text-left text-xs border-collapse">
      <thead class="bg-slate-100 text-slate-900 font-bold border-b border-slate-200">
        <tr>`;
  for (let cell of headerCells) {
    tableHtml += `<th class="py-2.5 px-3.5 font-bold tracking-tight">${formatMarkdownInline(cell)}</th>`;
  }
  tableHtml += `</tr></thead><tbody class="divide-y divide-slate-100 bg-white">`;

  for (let i = bodyStartIndex; i < cleanRows.length; i++) {
    const cells = parseRow(cleanRows[i]);
    tableHtml += `<tr class="hover:bg-slate-50/80 transition-colors">`;
    for (let j = 0; j < cells.length; j++) {
      const cell = cells[j];
      const isFirstCol = (j === 0);
      tableHtml += `<td class="py-2 px-3.5 text-slate-800 ${isFirstCol ? 'font-semibold text-slate-900' : ''}">${formatMarkdownInline(cell)}</td>`;
    }
    tableHtml += `</tr>`;
  }
  tableHtml += `</tbody></table></div>`;
  return tableHtml;
}

function renderMarkdownDetailed(text) {
  if (!text) return "";
  const lines = text.split("\n");
  let html = "";
  let inParagraph = false;
  let tableRows = [];

  const flushTable = () => {
    if (tableRows.length > 0) {
      html += renderMarkdownTable(tableRows);
      tableRows = [];
    }
  };

  for (let line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      flushTable();
      if (inParagraph) {
        html += "</p>";
        inParagraph = false;
      }
      continue;
    }

    // Markdown Table Row detection
    if (trimmed.startsWith("|") && trimmed.endsWith("|")) {
      if (inParagraph) {
        html += "</p>";
        inParagraph = false;
      }
      tableRows.push(trimmed);
      continue;
    } else {
      flushTable();
    }

    if (trimmed.startsWith("#### ") || trimmed.startsWith("### ") || trimmed.startsWith("## ") || trimmed.startsWith("# ")) {
      if (inParagraph) {
        html += "</p>";
        inParagraph = false;
      }
      const title = trimmed.replace(/^#+\s*/, "");
      html += `<h4 class="text-xs sm:text-sm font-headline font-bold text-slate-900 mt-4 mb-2 flex items-center gap-2">
        <span class="w-1.5 h-1.5 rounded-full bg-blue-600 shrink-0"></span>
        <span>${formatMarkdownInline(title)}</span>
      </h4>`;
    } else if (/^[-*_]{3,}$/.test(trimmed)) {
      if (inParagraph) {
        html += "</p>";
        inParagraph = false;
      }
      html += `<hr class="my-4 border-slate-200" />`;
    } else if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
      if (inParagraph) {
        html += "</p>";
        inParagraph = false;
      }
      html += `<div class="flex items-start gap-2.5 my-1.5 text-xs sm:text-sm text-slate-800 leading-relaxed">
        <span class="w-1.5 h-1.5 rounded-full bg-blue-600 mt-2 shrink-0"></span>
        <span class="text-slate-800">${formatMarkdownInline(trimmed.substring(2))}</span>
      </div>`;
    } else if (/^\d+\.\s/.test(trimmed)) {
      if (inParagraph) {
        html += "</p>";
        inParagraph = false;
      }
      const match = trimmed.match(/^(\d+)\.\s*(.*)$/);
      const num = match ? match[1] : "•";
      const itemText = match ? match[2] : trimmed;
      html += `<div class="flex items-start gap-2.5 my-1.5 text-xs sm:text-sm text-slate-800 leading-relaxed">
        <span class="px-1.5 py-0.2 rounded bg-blue-50 text-blue-700 text-[10px] font-bold shrink-0 mt-0.5 border border-blue-200">${num}</span>
        <span class="text-slate-800">${formatMarkdownInline(itemText)}</span>
      </div>`;
    } else if (trimmed.startsWith("> ")) {
      if (inParagraph) {
        html += "</p>";
        inParagraph = false;
      }
      html += `<blockquote class="border-l-4 border-blue-600 bg-slate-50 rounded-r-xl pl-4 py-2.5 my-3 text-xs sm:text-sm text-slate-800 italic font-serif leading-relaxed">
        ${formatMarkdownInline(trimmed.substring(2))}
      </blockquote>`;
    } else {
      if (!inParagraph) {
        html += `<p class="text-xs sm:text-sm text-slate-800 leading-relaxed my-2">`;
        inParagraph = true;
      } else {
        html += " ";
      }
      html += formatMarkdownInline(trimmed);
    }
  }
  flushTable();
  if (inParagraph) html += "</p>";
  return html;
}

// (Legacy openDeepDiveModal consolidated into canonical definition below)

async function regenerateCurrentDeepDive() {
  if (!currentDeepDiveIdea || !currentDeepDiveIdea.id) return;
  const idea = currentDeepDiveIdea;

  const btn = document.getElementById("modal-btn-regenerate");
  const detailedEl = document.getElementById("modal-detailed");
  const exampleEl = document.getElementById("modal-example");

  if (btn) {
    btn.disabled = true;
    btn.innerHTML = `<span class="animate-spin mr-1">⚙️</span><span>Deepening...</span>`;
  }

  if (detailedEl) {
    detailedEl.innerHTML = `
      <div class="space-y-3 py-2 animate-pulse">
        <div class="flex items-center space-x-2 text-purple-400 font-semibold text-xs">
          <span class="animate-spin text-base">⚙️</span>
          <span>Synthesizing deeper theoretical mechanics & nuanced boundary conditions...</span>
        </div>
        <div class="h-3 bg-slate-800 rounded w-full"></div>
        <div class="h-3 bg-slate-800 rounded w-5/6"></div>
      </div>
    `;
  }

  try {
    const res = await fetch(`/api/ideas/${idea.id}/deep-dive?force=true`, { method: 'POST' });
    const updated = await res.json();
    if (updated && updated.detailed_explanation) {
      idea.detailed_explanation = updated.detailed_explanation;
      idea.example = updated.example || idea.example;

      const cachedItem = (window.state.ideas || []).find(i => String(i.id) === String(idea.id));
      if (cachedItem) {
        cachedItem.detailed_explanation = updated.detailed_explanation;
        cachedItem.example = updated.example;
      }

      if (detailedEl) detailedEl.innerHTML = renderMarkdownDetailed(updated.detailed_explanation);
      if (exampleEl) exampleEl.textContent = updated.example || "Case study refreshed.";
      if (updated.visual_diagram) {
        idea.visual_diagram = updated.visual_diagram;
        renderIdeaVisualDiagram(updated, 'modal-diagram-render');
      }
    }
  } catch (err) {
    console.error("Failed to deepen:", err);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = `<i data-lucide="sparkles" class="w-3.5 h-3.5"></i><span>Deepen</span>`;
    }
    if (window.lucide) lucide.createIcons();
  }
}

function closeDeepDiveModal() {
  const modal = document.getElementById("deep-dive-modal");
  if (modal) {
    modal.classList.add("hidden");
    modal.classList.remove("flex");
    modal.style.display = "none";
  }
}

function copyCurrentDeepDive() {
  if (!currentDeepDiveIdea) return;
  const idea = currentDeepDiveIdea;
  const text = `📖 ${idea.title.toUpperCase()}\n${idea.one_liner}\n\n💡 SUMMARY:\n${idea.summary}\n\n🔬 DEEP DIVE:\n${idea.detailed_explanation || ''}\n\n🏆 REAL-WORLD EXAMPLE:\n${idea.example || ''}\n\n⚡ ACTION STEP:\n${idea.action_item || ''}\n\n— ${idea.author} (${idea.source})\nCurated on Microstash`;

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => {
      alert("Detailed concept copied to clipboard!");
    }).catch(() => {
      prompt("Copy detailed concept:", text);
    });
  } else {
    prompt("Copy detailed concept:", text);
  }
}

function modalSaveToStash() {
  if (currentDeepDiveIdea && currentDeepDiveIdea.id) {
    openStashModal(currentDeepDiveIdea.id);
  } else {
    alert("Please save this card to your feed first to add it to a stash.");
  }
}

function modalShareCard() {
  if (currentDeepDiveIdea && typeof openShareStudioModal === 'function') {
    openShareStudioModal(currentDeepDiveIdea);
  }
}

// --- AI Stashifier Mode & Auto-Fetch ---
function setAIMode(mode) {
  const autofetchSec = document.getElementById("ai-section-autofetch");
  const manualSec = document.getElementById("ai-section-manual");
  const btnAuto = document.getElementById("ai-mode-btn-autofetch");
  const btnManual = document.getElementById("ai-mode-btn-manual");

  if (mode === 'autofetch') {
    if (autofetchSec) autofetchSec.classList.remove("hidden");
    if (manualSec) manualSec.classList.add("hidden");
    if (btnAuto) {
      btnAuto.classList.add("bg-indigo-600", "text-white", "shadow");
      btnAuto.classList.remove("text-slate-400", "hover:bg-slate-800");
    }
    if (btnManual) {
      btnManual.classList.remove("bg-indigo-600", "text-white", "shadow");
      btnManual.classList.add("text-slate-400", "hover:bg-slate-800");
    }
  } else {
    if (autofetchSec) autofetchSec.classList.add("hidden");
    if (manualSec) manualSec.classList.remove("hidden");
    if (btnManual) {
      btnManual.classList.add("bg-indigo-600", "text-white", "shadow");
      btnManual.classList.remove("text-slate-400", "hover:bg-slate-800");
    }
    if (btnAuto) {
      btnAuto.classList.remove("bg-indigo-600", "text-white", "shadow");
      btnAuto.classList.add("text-slate-400", "hover:bg-slate-800");
    }
  }
}

function setQueryAndFetch(query) {
  const input = document.getElementById("autofetch-query");
  if (input) input.value = query;
  runAutoFetchAndGenerate();
}

async function runAutoFetchAndGenerate() {
  const input = document.getElementById("autofetch-query");
  const query = input ? input.value.trim() : "";
  if (!query) {
    alert("Please enter a book name, author, or idea/concept.");
    return;
  }

  const topic = document.getElementById("autofetch-topic")?.value || "Mental Models";
  const count = parseInt(document.getElementById("autofetch-count")?.value || "3", 10);
  const provider = document.querySelector('input[name="autofetch-engine"]:checked')?.value || 'nvidia';

  const btn = document.getElementById("btn-run-autofetch");
  const resultsArea = document.getElementById("ai-results-area");
  const webContextBox = document.getElementById("ai-web-context-box");

  if (btn) {
    btn.disabled = true;
    btn.innerHTML = `<span class="animate-spin mr-2">🌐</span> Auto-fetching web info & synthesizing...`;
  }

  if (webContextBox) webContextBox.classList.add("hidden");

  resultsArea.innerHTML = `
    <div class="bg-slate-900 border border-slate-800 p-8 rounded-3xl text-center space-y-4">
      <div class="inline-block p-4 rounded-2xl bg-indigo-500/10 text-indigo-400 animate-pulse">
        <i data-lucide="globe" class="w-8 h-8"></i>
      </div>
      <div>
        <h3 class="text-base font-bold text-white">Live Web Search & Deep Knowledge Synthesis</h3>
        <p class="text-xs text-slate-400 mt-1 max-w-md mx-auto">
          Querying Firecrawl, Wikipedia, and OpenLibrary for "${query}" to extract core chapters and ideas...
        </p>
      </div>
    </div>
  `;
  if (window.lucide) lucide.createIcons();

  try {
    const res = await fetch('/api/ai/autofetch-extract', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query: query,
        topic: topic,
        provider: provider,
        num_ideas: count,
        reading_level: window.state.readingLevel || 'casual'
      })
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "Auto-fetch failed");

    const webInfo = data.web_info;
    if (webInfo && webContextBox) {
      document.getElementById("web-resolved-title").textContent = webInfo.resolved_title || query;
      document.getElementById("web-resolved-author").textContent = webInfo.resolved_author || "Identified from web";
      document.getElementById("web-description-preview").textContent = webInfo.description || "Synthesized from web knowledge.";
      
      const sourcesBadge = document.getElementById("web-sources-badge");
      if (sourcesBadge) {
        sourcesBadge.textContent = `${(webInfo.sources || []).length} sources verified`;
      }

      const sourcesList = document.getElementById("web-sources-list");
      if (sourcesList && webInfo.sources) {
        sourcesList.innerHTML = webInfo.sources.map(s => `
          <a href="${s.url}" target="_blank" rel="noopener noreferrer" class="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-indigo-300 hover:text-white border border-slate-700 flex items-center space-x-1 transition">
            <i data-lucide="external-link" class="w-3 h-3"></i>
            <span class="truncate max-w-[140px]">${s.title}</span>
          </a>
        `).join('');
      }

      webContextBox.classList.remove("hidden");
    }

    lastExtractedIdeas = data.ideas;
    lastExtractedBookTitle = webInfo ? (webInfo.resolved_title || query) : query;
    lastExtractedAuthor = webInfo ? (webInfo.resolved_author || "Curated Thinker") : "Curated Thinker";
    renderAIExtractionResults(data.ideas);
  } catch (err) {
    console.error("Auto-fetch error:", err);
    resultsArea.innerHTML = `
      <div class="p-6 rounded-2xl bg-rose-950/40 border border-rose-800 text-rose-200 text-sm space-y-2">
        <div class="flex items-center space-x-2 font-bold text-rose-300">
          <i data-lucide="alert-triangle" class="w-5 h-5"></i>
          <span>Auto-Fetch / Generation Notice</span>
        </div>
        <p>${err.message}</p>
        <p class="text-xs text-rose-300/80">Please ensure the server is active on http://127.0.0.1:8000.</p>
      </div>
    `;
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = `<i data-lucide="sparkles" class="w-4 h-4"></i><span>Auto-Fetch & Generate Ideas</span>`;
    }
    if (window.lucide) lucide.createIcons();
  }
}

// --- Manual AI Stashifier ---
function fillSampleAI(choice) {
  const textarea = document.getElementById("ai-input-text");
  const title = document.getElementById("ai-source-title");
  const author = document.getElementById("ai-author");
  const topic = document.getElementById("ai-topic");

  if (choice === 1) {
    textarea.value = "Daniel Kahneman reveals that our minds have two systems: System 1 operates automatically and quickly with little effort. System 2 allocates attention to effortful mental operations like complex computations. Cognitive ease reduces vigilance, whereas cognitive strain activates System 2. Prospect theory shows losses loom larger than gains, which leads to irrational risk aversion.";
    title.value = "Thinking, Fast and Slow";
    author.value = "Daniel Kahneman";
    topic.value = "Psychology";
  } else if (choice === 2) {
    textarea.value = "Charlie Munger champions the latticework of mental models: 1. Inversion - avoid stupidity rather than seeking brilliance. 2. Circle of competence - know where your edge ends. 3. Incentive-caused bias - never, ever think about something else when you should be thinking about the power of incentives.";
    title.value = "Poor Charlie's Almanack";
    author.value = "Charlie Munger";
    topic.value = "Mental Models";
  } else {
    textarea.value = "Procrastination is an emotional regulation problem, not a time management defect. When a task triggers negative emotions like fear of failure or boredom, the amygdala seeks immediate mood repair by scrolling social media. Solutions: The 5-Minute Rule to lower starting friction, and self-compassion which lowers cortisol.";
    title.value = "The Science of Overcoming Procrastination";
    author.value = "Dr. Tim Pychyl";
    topic.value = "Productivity";
  }
}

async function runAiExtraction() {
  const inputEl = document.getElementById("ai-input-text");
  const text = inputEl ? inputEl.value.trim() : "";
  if (!text) {
    alert("Please provide an article URL, book excerpt, or topic to extract ideas from.");
    return;
  }

  const sourceTitle = document.getElementById("ai-source-title")?.value?.trim() || "Extracted Wisdom";
  const author = document.getElementById("ai-author")?.value?.trim() || "Curated Source";
  const topic = document.getElementById("ai-topic")?.value || "Mental Models";
  const providerSelect = document.getElementById("ai-provider-select");
  const provider = providerSelect ? providerSelect.value : (document.querySelector('input[name="ai-engine"]:checked')?.value || 'nvidia');

  const btn = document.getElementById("btn-run-ai") || document.querySelector('button[onclick*="runAiExtraction"]');
  const resultsContainer = document.getElementById("ai-results-container");
  const cardsList = document.getElementById("ai-cards-list") || document.getElementById("ai-results-area");

  if (btn) {
    btn.disabled = true;
    btn.classList.add('opacity-75', 'cursor-not-allowed');
    btn.innerHTML = `<span class="animate-spin inline-block mr-1">⚙️</span> Synthesizing Mental Models...`;
  }

  if (resultsContainer) {
    resultsContainer.classList.remove('hidden');
  }

  if (cardsList) {
    cardsList.innerHTML = `
      <div class="bento-card p-8 bg-white border border-slate-200 rounded-2xl text-center space-y-3 shadow-sm">
        <div class="inline-flex p-3 rounded-2xl bg-blue-50 text-blue-600 animate-pulse">
          <span class="material-symbols-outlined text-[32px]">neurology</span>
        </div>
        <h3 class="text-sm font-bold text-slate-900">Distilling into High-Leverage Atomic Cards</h3>
        <p class="text-xs text-slate-500 max-w-md mx-auto">Gemini & NVIDIA are deconstructing the source into first principles, behavioral mechanics, and causal diagrams...</p>
      </div>
    `;
  }

  try {
    const res = await fetch('/api/ai/extract', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        input_text: text,
        source_title: sourceTitle,
        author: author,
        topic: topic,
        provider: provider,
        num_ideas: 3,
        reading_level: window.state.readingLevel || 'casual'
      })
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "Extraction failed");

    lastExtractedIdeas = data.ideas || [];
    renderAIExtractionResults(lastExtractedIdeas);
  } catch (err) {
    if (cardsList) {
      cardsList.innerHTML = `
        <div class="p-5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs space-y-1">
          <div class="font-bold flex items-center gap-1.5 text-rose-900">
            <span class="material-symbols-outlined text-[16px]">error</span>
            <span>Extraction Failed</span>
          </div>
          <p>${err.message || 'An error occurred during extraction. Please check your connection or try again.'}</p>
        </div>
      `;
    }
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.classList.remove('opacity-75', 'cursor-not-allowed');
      btn.innerHTML = `<span>⚡ Deconstruct into Cards</span>`;
    }
  }
}
async function runAIExtraction() {
  return runAiExtraction();
}

function renderAIExtractionResults(ideas) {
  const container = document.getElementById("ai-cards-list") || document.getElementById("ai-results-area");
  const resultsContainer = document.getElementById("ai-results-container");
  if (resultsContainer) resultsContainer.classList.remove("hidden");
  if (!container) return;

  if (!ideas || !ideas.length) {
    container.innerHTML = `
      <div class="p-6 rounded-2xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-500">
        No mental models could be extracted from this text. Please try with more context or a different URL.
      </div>
    `;
    return;
  }

  const bookTitle = lastExtractedBookTitle || (ideas.length ? ideas[0].source : "Source");
  const author = lastExtractedAuthor || (ideas.length ? ideas[0].author : "Curator");

  const actionsEl = document.getElementById("ai-results-actions");
  if (actionsEl) {
    actionsEl.innerHTML = `
      <button onclick="saveAllExtractedCards()" class="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-headline font-bold text-xs shadow-xs transition flex items-center gap-1 cursor-pointer">
        <span class="material-symbols-outlined text-[14px]">library_add</span>
        <span>Save All to Feed</span>
      </button>
      <button onclick="saveAsDedicatedBookStash()" class="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-headline font-bold text-xs border border-slate-200 transition flex items-center gap-1 cursor-pointer">
        <span class="material-symbols-outlined text-[14px]">bookmark_add</span>
        <span>Create Stash</span>
      </button>
    `;
  }

  container.innerHTML = `
    ${!actionsEl ? `
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
        <div>
          <h3 class="text-base font-bold text-slate-900 flex items-center gap-2">
            <span>${ideas.length} Complete Ideas Generated</span>
            <span class="text-[10px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold">Ready to Learn</span>
          </h3>
          <p class="text-xs text-slate-500 mt-0.5">Synthesized from <strong>${bookTitle}</strong> by ${author}</p>
        </div>
        <div class="flex items-center gap-2">
          <button onclick="saveAllExtractedCards()" class="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-headline font-bold text-xs shadow-xs transition flex items-center gap-1 cursor-pointer">
            <span class="material-symbols-outlined text-[14px]">library_add</span>
            <span>Save All to Feed</span>
          </button>
          <button onclick="saveAsDedicatedBookStash()" class="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-headline font-bold text-xs border border-slate-200 transition flex items-center gap-1 cursor-pointer">
            <span class="material-symbols-outlined text-[14px]">bookmark_add</span>
            <span>Create Stash</span>
          </button>
        </div>
      </div>
    ` : ''}

    <div class="space-y-4 pt-1">
      ${ideas.map((card, idx) => `
        <div class="bento-card bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs space-y-3">
          <div class="flex items-center justify-between">
            <span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-blue-50 text-blue-700 border border-blue-200">
              #${idx+1} • ${card.topic || 'Mental Model'}
            </span>
            <span class="text-xs text-slate-500 font-medium">${card.author || 'Curator'} — ${card.source || 'Knowledge'}</span>
          </div>

          <h4 class="text-base sm:text-lg font-headline font-bold text-slate-900 leading-snug">${card.title}</h4>
          <p class="text-xs text-blue-700 font-medium italic">"${card.one_liner || card.summary}"</p>
          <p class="text-xs text-slate-700 leading-relaxed font-normal">${card.summary || ''}</p>

          ${card.detailed_explanation ? `
            <div class="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs text-slate-800 space-y-1">
              <span class="font-bold text-blue-700 uppercase tracking-wider block text-[10px]">First Principles Mechanism:</span>
              <p class="leading-relaxed font-normal">${card.detailed_explanation}</p>
            </div>
          ` : ''}

          ${card.example ? `
            <div class="bg-amber-50/70 border border-amber-200 rounded-xl p-3.5 text-xs text-amber-900 space-y-1">
              <span class="font-bold text-amber-800 uppercase tracking-wider block text-[10px]">Real-World Case Study:</span>
              <p class="leading-relaxed font-normal">${card.example}</p>
            </div>
          ` : ''}

          ${card.quote ? `
            <blockquote class="border-l-3 border-blue-600 bg-slate-50 pl-3 py-1.5 text-xs italic text-slate-800">
              "${card.quote}"
            </blockquote>
          ` : ''}

          ${card.action_item ? `
            <div class="bg-emerald-50/80 border border-emerald-200 rounded-xl p-3 text-xs text-emerald-900">
              <span class="font-bold uppercase tracking-wider block mb-0.5 text-emerald-800 text-[10px]">Operational Protocol:</span>
              <p class="font-normal leading-relaxed">${card.action_item}</p>
            </div>
          ` : ''}

          <div class="pt-2 flex items-center justify-between border-t border-slate-100">
            <span class="text-[11px] text-slate-500">Atomic Card #${idx+1}</span>
            <button onclick="saveSingleExtractedCard(${idx})" id="btn-save-extracted-${idx}" class="text-xs font-semibold text-blue-700 hover:text-white flex items-center gap-1 transition px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-600 border border-blue-200 cursor-pointer">
              <span class="material-symbols-outlined text-[15px]">add_circle</span>
              <span>Save This Card</span>
            </button>
          </div>
        </div>
      `).join('')}
    </div>
  `;

  if (window.lucide) lucide.createIcons();
}

async function saveSingleExtractedCard(idx) {
  if (!lastExtractedIdeas || !lastExtractedIdeas[idx]) return;
  const card = lastExtractedIdeas[idx];
  const btn = document.getElementById(`btn-save-extracted-${idx}`);
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = `<span class="material-symbols-outlined text-[15px] animate-spin">sync</span><span>Saving...</span>`;
  }
  try {
    const res = await fetch('/api/ai/save-batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ideas: [card] })
    });
    if (!res.ok) throw new Error("Failed to save card");
    if (btn) {
      btn.className = "text-xs font-semibold text-emerald-700 flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200";
      btn.innerHTML = `<span class="material-symbols-outlined text-[15px] text-emerald-600">check</span><span>Saved to Feed!</span>`;
    }
    loadIdeas();
  } catch (err) {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = `<span class="material-symbols-outlined text-[15px]">error</span><span>Retry Save</span>`;
    }
    alert("Could not save card: " + err.message);
  }
}

async function saveAsDedicatedBookStash() {
  if (!lastExtractedIdeas.length) return;
  const bookTitle = lastExtractedBookTitle || (lastExtractedIdeas[0] ? lastExtractedIdeas[0].source : "Book");
  const author = lastExtractedAuthor || (lastExtractedIdeas[0] ? lastExtractedIdeas[0].author : "Author");

  try {
    const res = await fetch('/api/ai/save-as-book-stash', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ideas: lastExtractedIdeas,
        book_title: bookTitle,
        author: author,
        color: "indigo"
      })
    });
    const data = await res.json();
    alert(`Success! Created "${data.stash_title}" with ${data.saved_count} atomic ideas.`);
    await loadStashes();
    await loadIdeas();
    switchTab('stashes');
    viewStashDetail(data.stash_id);
  } catch (err) {
    console.error("Failed to save book stash:", err);
    alert("Could not save book stash: " + err.message);
  }
}

async function saveAllExtractedCards() {
  if (!lastExtractedIdeas.length) return;
  try {
    await fetch('/api/ai/save-batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ideas: lastExtractedIdeas })
    });
    alert(`Successfully added ${lastExtractedIdeas.length} ideas to your Microstash feed!`);
    loadIdeas();
    switchTab('swipe');
  } catch (err) {
    console.error("Failed to save batch:", err);
  }
}

// --- Theme Toggle ---
function toggleTheme() {
  const html = document.documentElement;
  const isDark = html.classList.contains("dark");
  const icon = document.getElementById("theme-icon");

  if (isDark) {
    html.classList.remove("dark");
    if (icon) icon.setAttribute("data-lucide", "sun");
    localStorage.setItem("theme", "light");
  } else {
    html.classList.add("dark");
    if (icon) icon.setAttribute("data-lucide", "moon");
    localStorage.setItem("theme", "dark");
  }
  if (window.lucide) lucide.createIcons();
}

// --- Daily Recall Gym & Leitner Spaced Repetition Engine ---
async function loadLeitnerDue() {
  try {
    const res = await fetch('/api/ideas/leitner/due');
    if (res.ok) {
      window.state.leitnerIdeas = await res.json();
      window.state.currentLeitnerIndex = 0;
      window.state.isLeitnerRevealed = false;
    }
  } catch (err) {
    console.warn("Could not load due Leitner ideas:", err);
  }
  updateLeitnerStatsUI();
}

function updateLeitnerStatsUI() {
  const dueCount = (window.state.leitnerIdeas || []).length;
  const badge = document.getElementById('leitner-due-badge');
  if (badge) {
    badge.textContent = dueCount;
    if (dueCount > 0) {
      badge.classList.remove('bg-slate-700/50', 'text-slate-400');
      badge.classList.add('bg-emerald-500/20', 'text-emerald-300');
    } else {
      badge.classList.remove('bg-emerald-500/20', 'text-emerald-300');
      badge.classList.add('bg-slate-700/50', 'text-slate-400');
    }
  }

  // Count distribution across all loaded ideas
  const allIdeas = window.state.ideas || [];
  for (let b = 1; b <= 5; b++) {
    const count = allIdeas.filter(i => (i.leitner_box || 1) === b).length;
    const el = document.getElementById(`box-count-${b}`);
    if (el) el.textContent = count;
  }

  // Session progress counter
  const counterEl = document.getElementById('leitner-session-counter');
  if (counterEl) {
    if (dueCount === 0 || window.state.currentLeitnerIndex >= dueCount) {
      counterEl.textContent = `${dueCount} / ${dueCount} Done`;
    } else {
      counterEl.textContent = `${window.state.currentLeitnerIndex + 1} / ${dueCount}`;
    }
  }
}

function renderLeitnerCard() {
  const container = document.getElementById('leitner-card-container');
  if (!container) return;

  const dueList = window.state.leitnerIdeas || [];
  const currIdx = window.state.currentLeitnerIndex || 0;

  if (dueList.length === 0 || currIdx >= dueList.length) {
    if (dueList.length > 0 && currIdx >= dueList.length && typeof triggerCelebrationConfetti === 'function') {
      triggerCelebrationConfetti();
    }
    // Session Complete or All caught up screen
    container.innerHTML = `
      <div class="bg-gradient-to-b from-slate-900 to-slate-950 border border-emerald-500/30 rounded-3xl p-8 sm:p-10 text-center shadow-2xl space-y-6 max-w-xl mx-auto">
        <div class="w-16 h-16 rounded-3xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center mx-auto text-emerald-400 shadow-inner">
          <i data-lucide="trophy" class="w-8 h-8"></i>
        </div>
        <div class="space-y-2">
          <h3 class="text-xl sm:text-2xl font-bold text-white">Daily Recall Gym Cleared!</h3>
          <p class="text-xs sm:text-sm text-slate-300 leading-relaxed">
            You've completed all scheduled active recall reviews for today. Spaced repetition intervals have shifted forward.
          </p>
        </div>
        <div class="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 text-xs text-slate-400 flex items-center justify-around">
          <div>
            <span class="block text-slate-500 font-semibold uppercase text-[10px]">Cards Reviewed</span>
            <span class="text-base font-bold text-emerald-400 font-mono">${dueList.length}</span>
          </div>
          <div class="h-6 w-px bg-slate-800"></div>
          <div>
            <span class="block text-slate-500 font-semibold uppercase text-[10px]">Retention Schedule</span>
            <span class="text-base font-bold text-indigo-400 font-mono">1d → 30d</span>
          </div>
          <div class="h-6 w-px bg-slate-800"></div>
          <div>
            <span class="block text-slate-500 font-semibold uppercase text-[10px]">Streak</span>
            <span class="text-base font-bold text-amber-400 font-mono">${window.state.stats.streak_days || 1} 🔥</span>
          </div>
        </div>
        <div class="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
          <button onclick="restartLeitnerPractice()" class="w-full sm:w-auto px-5 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs sm:text-sm flex items-center justify-center space-x-2 transition shadow-lg shadow-indigo-600/30 cursor-pointer">
            <i data-lucide="rotate-ccw" class="w-4 h-4"></i>
            <span>Practice All Cards Anyway</span>
          </button>
          <button onclick="switchTab('swipe')" class="w-full sm:w-auto px-5 py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs sm:text-sm flex items-center justify-center space-x-2 transition cursor-pointer">
            <i data-lucide="layers" class="w-4 h-4"></i>
            <span>Back to Swipe Deck</span>
          </button>
        </div>
      </div>
    `;
    if (window.lucide) lucide.createIcons();
    updateLeitnerStatsUI();
    return;
  }

  const idea = dueList[currIdx];
  const boxNum = idea.leitner_box || 1;
  const isRevealed = window.state.isLeitnerRevealed;

  if (!isRevealed) {
    // FRONT: Active Retrieval Challenge
    container.innerHTML = `
      <div class="bg-gradient-to-b from-slate-900 to-slate-950 border border-slate-800 hover:border-emerald-500/40 rounded-3xl p-6 sm:p-8 shadow-2xl transition-all duration-300 space-y-6">
        
        <!-- Top Metadata Pill Row -->
        <div class="flex items-center justify-between text-xs">
          <div class="flex items-center space-x-2">
            <span class="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${getTopicBadgeClass(idea.topic)}">
              ${idea.topic || 'Mental Model'}
            </span>
            <span class="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-indigo-500/10 text-indigo-300 border border-indigo-500/30">
              Box ${boxNum} • Review
            </span>
          </div>
          <span class="text-slate-400 font-medium truncate max-w-[150px]">${idea.author || 'Author'}</span>
        </div>

        <!-- The Retrieval Challenge Question -->
        <div class="space-y-3 py-2">
          <span class="text-xs font-bold uppercase tracking-wider text-emerald-700 flex items-center space-x-1.5">
            <i data-lucide="help-circle" class="w-4 h-4"></i>
            <span>Active Recall Prompt</span>
          </span>
          <h3 class="text-xl sm:text-2xl font-bold text-slate-900 leading-tight">
            ${idea.title}
          </h3>
          <p class="text-sm sm:text-base text-slate-800 italic border-l-4 border-blue-600 bg-slate-50 p-3 rounded-r-xl">
            "${idea.one_liner}"
          </p>
        </div>

        <!-- Active Retrieval Exercise Instructions -->
        <div class="p-4 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900 flex items-start space-x-3">
          <i data-lucide="sparkles" class="w-5 h-5 text-blue-600 shrink-0 mt-0.5"></i>
          <div class="space-y-1">
            <span class="font-bold text-slate-900 block">Test Your Memory First</span>
            <p class="text-slate-700 leading-relaxed">
              Before revealing, mentally answer: What is the underlying mechanism? How would you explain this model to a peer?
            </p>
          </div>
        </div>

        <!-- Big Reveal Answer Button -->
        <button onclick="revealLeitnerAnswer()" class="w-full py-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm sm:text-base shadow-sm flex items-center justify-center space-x-2 transition cursor-pointer">
          <i data-lucide="eye" class="w-5 h-5"></i>
          <span>Reveal Answer & Explanation</span>
          <span class="ml-2 px-2 py-0.5 rounded-md bg-white/20 text-xs font-mono hidden sm:inline">Space</span>
        </button>

      </div>
    `;
  } else {
    // BACK: Revealed Knowledge & Self-Grading Buttons
    const detailedHtml = (idea.detailed_explanation && idea.detailed_explanation.trim().length >= 80)
      ? renderMarkdownDetailed(idea.detailed_explanation)
      : `<p class="text-slate-800 leading-relaxed">${idea.summary}</p>`;

    container.innerHTML = `
      <div class="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm transition-all duration-300 space-y-5">
        
        <!-- Header -->
        <div class="flex items-center justify-between text-xs border-b border-slate-100 pb-3">
          <div class="flex items-center space-x-2">
            <span class="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-blue-50 text-blue-700 border border-blue-200">
              ${idea.topic || 'Mental Model'}
            </span>
            <span class="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-amber-50 text-amber-700 border border-amber-200">
              Box ${boxNum} Revealed
            </span>
          </div>
          <button onclick="playIdeaAudioById('${idea.id}')" class="p-1.5 rounded-xl text-slate-500 hover:text-blue-600 hover:bg-slate-100 transition cursor-pointer" title="Listen to narration">
            <i data-lucide="volume-2" class="w-4 h-4"></i>
          </button>
        </div>

        <!-- Title & Core Summary -->
        <div class="space-y-2">
          <h3 class="text-xl sm:text-2xl font-bold text-slate-900">${idea.title}</h3>
          <p class="text-sm text-slate-800 leading-relaxed bg-slate-50 p-4 rounded-xl border border-slate-200">
            ${idea.summary}
          </p>
        </div>

        <!-- In-Depth Theoretical Mechanics -->
        <div class="space-y-2">
          <span class="text-xs font-bold uppercase tracking-wider text-blue-700 flex items-center space-x-1.5">
            <i data-lucide="book-open" class="w-3.5 h-3.5"></i>
            <span>Theoretical Mechanics & First Principles</span>
          </span>
          <div class="text-xs sm:text-sm text-slate-800 leading-relaxed space-y-2 bg-slate-50 p-4 rounded-xl border border-slate-200 max-h-56 overflow-y-auto custom-scrollbar">
            ${detailedHtml}
          </div>
        </div>

        <!-- Concrete Real-World Example -->
        ${idea.example ? `
          <div class="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-900 flex items-start space-x-2.5">
            <i data-lucide="zap" class="w-4 h-4 text-amber-700 shrink-0 mt-0.5"></i>
            <div class="space-y-0.5">
              <span class="font-bold text-amber-700 block text-[11px] uppercase tracking-wider">Applied Example</span>
              <p class="text-slate-800 leading-relaxed">${idea.example}</p>
            </div>
          </div>
        ` : ''}

        <!-- Self-Grading Feedback Bar -->
        <div class="pt-2 border-t border-slate-800 space-y-3">
          <div class="flex items-center justify-between text-xs">
            <span class="font-semibold text-slate-300">How well did you recall this mental model?</span>
            <span class="text-[11px] text-slate-500 hidden sm:inline">Keys: [1] Hard • [2] Good • [3] Easy</span>
          </div>

          <div class="grid grid-cols-3 gap-2 sm:gap-3">
            <!-- HARD -->
            <button onclick="submitLeitnerGrade('hard')" class="p-3 sm:p-3.5 rounded-2xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 font-semibold text-xs sm:text-sm flex flex-col items-center justify-center space-y-1 transition transform hover:scale-[1.02] active:scale-[0.98] cursor-pointer">
              <span class="font-bold flex items-center space-x-1">
                <span>❌ Hard</span>
                <span class="text-[10px] font-mono opacity-75 hidden sm:inline">(1)</span>
              </span>
              <span class="text-[10px] sm:text-[11px] text-rose-400 font-normal">Reset Box 1 [1d]</span>
            </button>

            <!-- GOOD -->
            <button onclick="submitLeitnerGrade('good')" class="p-3 sm:p-3.5 rounded-2xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/40 text-indigo-300 font-semibold text-xs sm:text-sm flex flex-col items-center justify-center space-y-1 transition transform hover:scale-[1.02] active:scale-[0.98] cursor-pointer">
              <span class="font-bold flex items-center space-x-1">
                <span>👍 Good</span>
                <span class="text-[10px] font-mono opacity-75 hidden sm:inline">(2)</span>
              </span>
              <span class="text-[10px] sm:text-[11px] text-indigo-400 font-normal">Next Box [3-7d]</span>
            </button>

            <!-- EASY -->
            <button onclick="submitLeitnerGrade('easy')" class="p-3 sm:p-3.5 rounded-2xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 font-semibold text-xs sm:text-sm flex flex-col items-center justify-center space-y-1 transition transform hover:scale-[1.02] active:scale-[0.98] cursor-pointer">
              <span class="font-bold flex items-center space-x-1">
                <span>⚡ Easy</span>
                <span class="text-[10px] font-mono opacity-75 hidden sm:inline">(3)</span>
              </span>
              <span class="text-[10px] sm:text-[11px] text-emerald-400 font-normal">+2 Boxes [14-30d]</span>
            </button>
          </div>
        </div>

      </div>
    `;
  }

  if (window.lucide) lucide.createIcons();
  updateLeitnerStatsUI();
}

function revealLeitnerAnswer() {
  window.state.isLeitnerRevealed = true;
  renderLeitnerCard();
}

async function submitLeitnerGrade(grade) {
  const dueList = window.state.leitnerIdeas || [];
  const currIdx = window.state.currentLeitnerIndex || 0;
  if (!dueList.length || currIdx >= dueList.length) return;

  const idea = dueList[currIdx];

  try {
    const res = await fetch(`/api/ideas/${idea.id}/leitner-review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ grade })
    });
    if (res.ok) {
      const data = await res.json();
      idea.leitner_box = data.new_box;
      idea.next_review_date = data.next_review_date;
      
      // Update matching idea in global list
      const globalIdea = (window.state.ideas || []).find(i => String(i.id) === String(idea.id));
      if (globalIdea) {
        globalIdea.leitner_box = data.new_box;
        globalIdea.next_review_date = data.next_review_date;
      }
    }
  } catch (err) {
    console.warn("Failed to record Leitner review:", err);
  }

  // Increment session counter
  window.state.currentLeitnerIndex++;
  window.state.isLeitnerRevealed = false;

  // Gamification bump
  if (typeof recordCurrentIdeaRead === 'function') {
    recordCurrentIdeaRead();
  }

  renderLeitnerCard();
}

function restartLeitnerPractice() {
  window.state.leitnerIdeas = [...(window.state.ideas || [])];
  window.state.currentLeitnerIndex = 0;
  window.state.isLeitnerRevealed = false;
  renderLeitnerCard();
}

// Canonical window bindings
window.switchTab = switchTab;
window.setAIMode = setAIMode;
window.setQueryAndFetch = setQueryAndFetch;
window.runAutoFetchAndGenerate = runAutoFetchAndGenerate;
window.runAIExtraction = runAIExtraction;
window.runAiExtraction = runAiExtraction;
window.saveSingleExtractedCard = saveSingleExtractedCard;
window.saveAllExtractedCards = saveAllExtractedCards;
window.saveAsDedicatedBookStash = saveAsDedicatedBookStash;
window.fillSampleAI = fillSampleAI;
window.filterByTopic = filterByTopic;
window.debounceFeedSearch = debounceFeedSearch;
window.jumpToSwipeCard = jumpToSwipeCard;
window.playIdeaAudioById = playIdeaAudioById;
window.toggleLikeCurrentCard = toggleLikeCurrentCard;
window.toggleSaveCurrentCard = toggleSaveCurrentCard;
window.viewStashDetail = viewStashDetail;
window.closeStashDetail = closeStashDetail;
window.removeIdeaFromStash = removeIdeaFromStash;
window.openStashModal = openStashModal;
window.closeStashModal = closeStashModal;
window.saveIdeaToSpecificStash = saveIdeaToSpecificStash;
window.openCreateStashModal = openCreateStashModal;
window.closeCreateStashModal = closeCreateStashModal;
window.submitNewStash = submitNewStash;
window.toggleTheme = toggleTheme;
window.openDeepDiveModal = openDeepDiveModal;
window.closeDeepDiveModal = closeDeepDiveModal;
window.regenerateCurrentDeepDive = regenerateCurrentDeepDive;
window.copyCurrentDeepDive = copyCurrentDeepDive;
window.modalSaveToStash = modalSaveToStash;
window.modalShareCard = modalShareCard;
window.advanceCard = advanceCard;
window.recordCurrentIdeaRead = recordCurrentIdeaRead;
window.loadLeitnerDue = loadLeitnerDue;
window.renderLeitnerCard = renderLeitnerCard;
window.revealLeitnerAnswer = revealLeitnerAnswer;
window.submitLeitnerGrade = submitLeitnerGrade;
window.restartLeitnerPractice = restartLeitnerPractice;
window.setDiagramViewMode = setDiagramViewMode;

// =========================================================================
// PROGRESSIVE DISCLOSURE SLIDE CONTROLLER (3-SLIDE MICRO-PAGER)
// =========================================================================
function switchDeepDiveSlide(slideKey) {
  const secMechanism = document.getElementById("slide-sec-mechanism");
  const secExample = document.getElementById("slide-sec-example");
  const secBoundary = document.getElementById("slide-sec-boundary");

  const btnMechanism = document.getElementById("tab-btn-mechanism");
  const btnExample = document.getElementById("tab-btn-example");
  const btnBoundary = document.getElementById("tab-btn-boundary");
  const btnAll = document.getElementById("tab-btn-all");

  const allBtns = [btnMechanism, btnExample, btnBoundary, btnAll];
  allBtns.forEach(b => {
    if (b) {
      b.classList.remove("bg-indigo-600", "text-white", "shadow-sm");
      b.classList.add("text-slate-400");
    }
  });

  if (slideKey === 'all') {
    if (secMechanism) secMechanism.classList.remove("hidden");
    if (secExample) secExample.classList.remove("hidden");
    if (secBoundary) secBoundary.classList.remove("hidden");
    if (btnAll) {
      btnAll.classList.add("bg-indigo-600", "text-white", "shadow-sm");
      btnAll.classList.remove("text-slate-400");
    }
  } else if (slideKey === 'example') {
    if (secMechanism) secMechanism.classList.add("hidden");
    if (secExample) secExample.classList.remove("hidden");
    if (secBoundary) secBoundary.classList.add("hidden");
    if (btnExample) {
      btnExample.classList.add("bg-indigo-600", "text-white", "shadow-sm");
      btnExample.classList.remove("text-slate-400");
    }
  } else if (slideKey === 'boundary') {
    if (secMechanism) secMechanism.classList.add("hidden");
    if (secExample) secExample.classList.add("hidden");
    if (secBoundary) secBoundary.classList.remove("hidden");
    if (btnBoundary) {
      btnBoundary.classList.add("bg-indigo-600", "text-white", "shadow-sm");
      btnBoundary.classList.remove("text-slate-400");
    }
  } else {
    // Default: mechanism
    if (secMechanism) secMechanism.classList.remove("hidden");
    if (secExample) secExample.classList.add("hidden");
    if (secBoundary) secBoundary.classList.add("hidden");
    if (btnMechanism) {
      btnMechanism.classList.add("bg-indigo-600", "text-white", "shadow-sm");
      btnMechanism.classList.remove("text-slate-400");
    }
  }
}

// =========================================================================
// SECOND BRAIN EXPORTER (OBSIDIAN / NOTION MARKDOWN EXPORT)
// =========================================================================
async function exportCurrentToObsidian() {
  if (!currentDeepDiveIdea || !currentDeepDiveIdea.id) return;
  try {
    const res = await fetch(`/api/ideas/${currentDeepDiveIdea.id}/export-markdown`);
    if (!res.ok) throw new Error("Export failed");
    const data = await res.json();
    
    // Copy to clipboard
    await navigator.clipboard.writeText(data.markdown);
    
    // Provide visual feedback
    const toast = document.createElement("div");
    toast.className = "fixed bottom-8 right-8 z-50 px-4 py-3 rounded-2xl bg-purple-600 text-white font-bold text-xs shadow-2xl flex items-center space-x-2 animate-bounce";
    toast.innerHTML = `<i data-lucide="check" class="w-4 h-4"></i><span>Copied Obsidian / Notion Markdown!</span>`;
    document.body.appendChild(toast);
    if (typeof lucide !== 'undefined') lucide.createIcons();
    setTimeout(() => toast.remove(), 2500);
  } catch (err) {
    console.error("Markdown export error:", err);
    alert("Could not export markdown. Copied standard text instead.");
  }
}

// =========================================================================
// COGNITIVE BLINDSPOT DIAGNOSTIC CONTROLLER
// =========================================================================
let userQuizProfile = {
  blindspot: null,
  context: null
};

function openOnboardingQuiz() {
  const modal = document.getElementById("onboarding-quiz-modal");
  if (!modal) return;
  modal.classList.remove("hidden");
  const s1 = document.getElementById("quiz-step-1");
  if (s1) s1.classList.remove("hidden");
  const s2 = document.getElementById("quiz-step-2");
  if (s2) s2.classList.add("hidden");
  const sr = document.getElementById("quiz-step-result");
  if (sr) sr.classList.add("hidden");
  if (typeof lucide !== 'undefined') lucide.createIcons();
}

function closeOnboardingQuiz() {
  const modal = document.getElementById("onboarding-quiz-modal");
  if (modal) modal.classList.add("hidden");
}

function selectQuizBlindspot(type) {
  userQuizProfile.blindspot = type;
  const s1 = document.getElementById("quiz-step-1");
  if (s1) s1.classList.add("hidden");
  const s2 = document.getElementById("quiz-step-2");
  if (s2) s2.classList.remove("hidden");
  if (typeof lucide !== 'undefined') lucide.createIcons();
}

function selectQuizContext(ctx) {
  userQuizProfile.context = ctx;
  const s2 = document.getElementById("quiz-step-2");
  if (s2) s2.classList.add("hidden");
  const resultStep = document.getElementById("quiz-step-result");
  if (resultStep) resultStep.classList.remove("hidden");

  // Determine Archetype
  let title = "The First-Principles Strategist";
  let desc = "You thrive on deep logic but face decision friction when uncertainty clouds the horizon. Your tailored starter workout trains you to invert problems and isolate immutable constraints.";
  let cards = [
    { title: "First-Principles Thinking", topic: "Mental Models" },
    { title: "The Inversion Principle", topic: "Strategy" },
    { title: "Second-Order Thinking", topic: "Systems" }
  ];

  if (userQuizProfile.blindspot === "emotional_reactive") {
    title = "The Stoic Sovereign";
    desc = "You operate with intense passion and energy, but high-stress volatility can trigger first-order emotional reactions. Your starter workout focuses on radical emotional armor and asymmetric defense.";
    cards = [
      { title: "The Dichotomy of Control", topic: "Stoicism" },
      { title: "The Obstacle is the Way", topic: "Stoicism" },
      { title: "System 1 vs System 2 Thinking", topic: "Psychology" }
    ];
  } else if (userQuizProfile.blindspot === "execution_drag") {
    title = "The Kinetic Executor";
    desc = "You conceptualize brilliant plans, but daily friction drains execution velocity. Your starter workout wires rapid action habits and attention residue shields into your muscle memory.";
    cards = [
      { title: "The Two-Minute Rule", topic: "Productivity" },
      { title: "Identity-Based Habits", topic: "Habits" },
      { title: "Attention Residue", topic: "Focus" }
    ];
  } else if (userQuizProfile.blindspot === "sunk_cost") {
    title = "The Asymmetric Antifragile";
    desc = "You push hard into ambitious bets, but sometimes hold on to declining assets too long. Your starter workout trains strict alignment and skin in the game filters.";
    cards = [
      { title: "Skin in the Game", topic: "Governance" },
      { title: "Loss Aversion & Sunk Cost", topic: "Psychology" },
      { title: "The Circle of Competence", topic: "Investing" }
    ];
  }

  const archTitle = document.getElementById("quiz-archetype-title");
  if (archTitle) archTitle.textContent = title;
  const archDesc = document.getElementById("quiz-archetype-desc");
  if (archDesc) archDesc.textContent = desc;

  const cardsContainer = document.getElementById("quiz-recommended-cards");
  if (cardsContainer) {
    cardsContainer.innerHTML = cards.map(c => `
      <div class="p-2.5 rounded-xl bg-white border border-slate-200 flex items-center justify-between shadow-2xs">
        <span class="font-bold text-slate-900 text-xs">${c.title}</span>
        <span class="text-[10px] uppercase font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200">${c.topic}</span>
      </div>
    `).join("");
  }

  if (typeof lucide !== 'undefined') lucide.createIcons();
}

function applyQuizWorkoutAndClose() {
  closeOnboardingQuiz();
  // Filter by daily workout
  filterByTopic('leitner-workout');
}

window.switchDeepDiveSlide = switchDeepDiveSlide;
window.exportCurrentToObsidian = exportCurrentToObsidian;
window.openOnboardingQuiz = openOnboardingQuiz;
window.closeOnboardingQuiz = closeOnboardingQuiz;
window.selectQuizBlindspot = selectQuizBlindspot;
window.selectQuizContext = selectQuizContext;
window.applyQuizWorkoutAndClose = applyQuizWorkoutAndClose;

// =========================================================================
// GOOGLE STITCH UI ENGINE EXTENSIONS & LIVE BINDINGS
// =========================================================================

function updateStitchHeroCard() {
  const ideas = window.state.ideas;
  if (!ideas || !ideas.length) return;
  const idea = ideas[window.state.currentIdeaIndex] || ideas[0];
  if (!idea) return;

  const topicBadge = document.getElementById("card-topic-badge");
  if (topicBadge) topicBadge.textContent = idea.topic.toUpperCase();

  const readTime = document.getElementById("card-read-time");
  if (readTime) readTime.textContent = `${idea.read_time_mins || 1} min read`;

  const titleEl = document.getElementById("card-title");
  if (titleEl) titleEl.textContent = idea.title;

  const authorEl = document.getElementById("card-author");
  if (authorEl) authorEl.textContent = idea.author;

  const initialsEl = document.getElementById("card-avatar-initials");
  if (initialsEl && idea.author) {
    const parts = idea.author.split(" ");
    initialsEl.textContent = parts.length > 1 ? (parts[0][0] + parts[1][0]).toUpperCase() : idea.author.slice(0, 2).toUpperCase();
  }

  const oneLinerEl = document.getElementById("card-one-liner");
  if (oneLinerEl) oneLinerEl.textContent = `"${getIdeaText(idea, 'one_liner')}"`;

  const illWrap = document.getElementById("card-illustration-wrapper");
  const illImg = document.getElementById("card-illustration-img");
  const illCredit = document.getElementById("card-illustration-credit-text");
  if (illWrap && illImg) {
    if (idea.illustration_url) {
      illImg.src = idea.illustration_url;
      illImg.alt = `${idea.title} illustration`;
      if (illCredit) illCredit.textContent = idea.illustration_credit || "Original Microstash Editorial Art";
      illWrap.classList.remove("hidden");
    } else {
      illWrap.classList.add("hidden");
      illImg.removeAttribute("src");
    }
  }

  const leitnerText = document.getElementById("card-leitner-box-text");
  if (leitnerText) leitnerText.textContent = `Box ${idea.leitner_box || 1}`;

  const likeCount = document.getElementById("card-like-count");
  if (likeCount) likeCount.textContent = idea.likes || 0;

  const likeIcon = document.getElementById("card-like-icon");
  if (likeIcon) {
    likeIcon.textContent = idea.is_liked ? "favorite" : "favorite_border";
    likeIcon.className = idea.is_liked ? "material-symbols-outlined text-[18px] text-rose-500" : "material-symbols-outlined text-[18px]";
  }

  const saveBtn = document.getElementById("card-btn-save");
  if (saveBtn) {
    saveBtn.innerHTML = `<span class="material-symbols-outlined text-[18px] ${idea.is_saved ? 'text-primary' : ''}">${idea.is_saved ? 'bookmark' : 'bookmark_border'}</span>`;
  }

  const summaryText = getIdeaText(idea, 'summary');
  const summaryEl = document.getElementById("card-summary");
  if (summaryEl) summaryEl.innerHTML = renderMarkdownDetailed(summaryText || "");

  // Detailed Breakdown on card
  const detailedText = getIdeaText(idea, 'detailed_explanation');
  const detailedEl = document.getElementById("card-detailed-content");
  if (detailedEl) {
    if (detailedText && detailedText.trim().length > 0) {
      detailedEl.innerHTML = renderMarkdownDetailed(detailedText);
    } else {
      detailedEl.innerHTML = `<p class="leading-relaxed text-slate-800">${summaryText}</p>`;
    }
  }

  // Example / Case study on card
  const exampleText = getIdeaText(idea, 'example');
  const exampleEl = document.getElementById("card-example-content");
  if (exampleEl) {
    if (exampleText && exampleText.trim().length > 0) {
      exampleEl.innerHTML = renderMarkdownDetailed(exampleText);
    } else {
      exampleEl.innerHTML = "<p class='leading-relaxed text-slate-700'>Historical case study context.</p>";
    }
  }

  // Boundary condition on card
  const boundaryText = getIdeaText(idea, 'boundary');
  const boundaryEl = document.getElementById("card-boundary-content");
  if (boundaryEl) {
    boundaryEl.innerHTML = renderMarkdownDetailed(boundaryText || "Don't apply this rule blindly if the core situation has completely changed.");
  }

  // Action item on card & quick summary callout
  const actionText = getIdeaText(idea, 'action_item') || "Identify one decision today and apply this idea.";
  const actionEl = document.getElementById("card-action-content");
  if (actionEl) {
    actionEl.innerHTML = renderMarkdownDetailed(actionText);
  }
  const quickActionEl = document.getElementById("card-quick-action-text");
  if (quickActionEl) {
    quickActionEl.textContent = actionText.replace(/\*\*(.*?)\*\*/g, '$1');
  }

  // New Today badge
  const newTodayBadge = document.getElementById("card-new-today-badge");
  if (newTodayBadge) {
    const todayIso = new Date().toISOString().slice(0, 10);
    const isToday = (idea.created_at || "").startsWith(todayIso);
    newTodayBadge.classList.toggle("hidden", !isToday);
  }

  // Preload next & previous card illustrations for instant transitions
  preloadAdjacentIllustrations(ideas, window.state.currentIdeaIndex || 0);

  const sourceCitation = document.getElementById("card-source-citation");
  if (sourceCitation) sourceCitation.textContent = idea.source ? `• ${idea.source}` : "";

  // Update card progress bar and mobile counter
  const currentNum = (window.state.currentIdeaIndex || 0) + 1;
  const totalNum = ideas.length;
  const currentNumEl = document.getElementById("card-current-num");
  if (currentNumEl) currentNumEl.textContent = currentNum;
  const totalNumEl = document.getElementById("card-total-num");
  if (totalNumEl) totalNumEl.textContent = totalNum;
  const progressFill = document.getElementById("card-progress-fill");
  if (progressFill) {
    const pct = Math.min(100, Math.max(0, Math.round((currentNum / totalNum) * 100)));
    progressFill.style.width = `${pct}%`;
  }
  const mobileNavCounter = document.getElementById("mobile-nav-counter");
  if (mobileNavCounter) {
    mobileNavCounter.textContent = `${currentNum}/${totalNum}`;
  }

  // Render diagram if diagram pane is open or container exists
  const activeView = window.state.cardActiveView || 'summary';
  if (activeView === 'diagram') {
    renderCardDiagramCurrent();
  }
}

function switchCardView(viewName) {
  window.state.cardActiveView = viewName;
  const views = ['detailed', 'summary', 'diagram'];
  views.forEach(v => {
    const pane = document.getElementById(`card-view-${v}`);
    const tab = document.getElementById(`card-tab-${v}`);
    if (pane) pane.classList.toggle('hidden', v !== viewName);
    if (tab) {
      if (v === viewName) {
        tab.className = "flex-1 py-1.5 px-3 rounded-lg bg-white text-slate-900 shadow-xs font-bold transition flex items-center justify-center gap-1.5 border border-slate-200/60";
      } else {
        tab.className = "flex-1 py-1.5 px-3 rounded-lg text-slate-600 hover:text-slate-900 transition flex items-center justify-center gap-1.5";
      }
    }
  });

  if (viewName === 'diagram') {
    setTimeout(renderCardDiagramCurrent, 50);
  }
}
window.switchCardView = switchCardView;

function setDiagramViewType(type) {
  window.state.diagramType = type;
  const btnGraph = document.getElementById("btn-flow-graph");
  const btnStepped = document.getElementById("btn-flow-stepped");
  const graphContainer = document.getElementById("card-diagram-container");
  const steppedContainer = document.getElementById("card-stepped-container");

  if (type === 'graph') {
    if (btnGraph) btnGraph.className = "px-2 py-0.5 rounded bg-white text-slate-900 shadow-2xs font-bold";
    if (btnStepped) btnStepped.className = "px-2 py-0.5 rounded text-slate-600 hover:text-slate-900";
    if (graphContainer) graphContainer.classList.remove("hidden");
    if (steppedContainer) steppedContainer.classList.add("hidden");
    renderCardDiagramCurrent();
  } else {
    if (btnGraph) btnGraph.className = "px-2 py-0.5 rounded text-slate-600 hover:text-slate-900";
    if (btnStepped) btnStepped.className = "px-2 py-0.5 rounded bg-white text-slate-900 shadow-2xs font-bold";
    if (graphContainer) graphContainer.classList.add("hidden");
    if (steppedContainer) {
      steppedContainer.classList.remove("hidden");
      const ideas = window.state.ideas;
      const idea = ideas[window.state.currentIdeaIndex] || ideas[0];
      if (idea) {
        steppedContainer.innerHTML = renderStyledStepFlow(idea);
        if (window.lucide) lucide.createIcons();
      }
    }
  }
}
window.setDiagramViewType = setDiagramViewType;

function renderCardDiagramCurrent() {
  const ideas = window.state.ideas;
  if (!ideas || !ideas.length) return;
  const idea = ideas[window.state.currentIdeaIndex] || ideas[0];
  if (!idea) return;

  const diagType = window.state.diagramType || 'graph';
  if (diagType === 'stepped') {
    const steppedContainer = document.getElementById("card-stepped-container");
    if (steppedContainer) {
      steppedContainer.innerHTML = renderStyledStepFlow(idea);
      if (window.lucide) lucide.createIcons();
    }
  } else {
    renderIdeaVisualDiagram(idea, 'card-diagram-container');
  }
}

function triggerCurrentCardStressTest() {
  const ideas = window.state.ideas;
  if (!ideas || !ideas.length) return;
  const idea = ideas[window.state.currentIdeaIndex] || ideas[0];
  if (idea) openStressTestModal(idea.id);
}

async function toggleLikeCurrentCard() {
  const ideas = window.state.ideas;
  if (!ideas || !ideas.length) return;
  const idea = ideas[window.state.currentIdeaIndex];
  if (!idea) return;

  try {
    const res = await fetch(`/api/ideas/${idea.id}/like`, { method: "POST" });
    if (res.ok) {
      const updated = await res.json();
      idea.is_liked = updated.is_liked;
      idea.likes = updated.likes;
      updateStitchHeroCard();
    }
  } catch (err) {
    console.error("Like error:", err);
  }
}

async function toggleSaveCurrentCard() {
  const ideas = window.state.ideas;
  if (!ideas || !ideas.length) return;
  const idea = ideas[window.state.currentIdeaIndex];
  if (!idea) return;

  try {
    const res = await fetch(`/api/ideas/${idea.id}/save`, { method: "POST" });
    if (res.ok) {
      const updated = await res.json();
      idea.is_saved = updated.is_saved;
      idea.saved_count = updated.saved_count;
      updateStitchHeroCard();
    }
  } catch (err) {
    console.error("Save error:", err);
  }
}

function playCurrentCardAudio() {
  const ideas = window.state.ideas;
  if (!ideas || !ideas.length) return;
  const idea = ideas[window.state.currentIdeaIndex];
  if (!idea) return;
  
  if (typeof playAudioForIdea === 'function') {
    playAudioForIdea(idea.id);
  } else {
    // Web Speech API fallback
    const utter = new SpeechSynthesisUtterance(`${idea.title}. By ${idea.author}. ${idea.one_liner}. ${idea.summary}`);
    window.speechSynthesis.speak(utter);
  }
}

// Workout screen logic
let currentWorkoutIndex = 0;
let isWorkoutCardFlipped = false;

function renderWorkoutCard() {
  const ideas = window.state.ideas || [];
  if (!ideas.length) return;
  const idea = ideas[currentWorkoutIndex % ideas.length];
  if (!idea) return;

  const topicEl = document.getElementById("workout-card-topic");
  if (topicEl) topicEl.textContent = idea.topic.toUpperCase();

  const titleEl = document.getElementById("workout-card-title");
  if (titleEl) titleEl.textContent = idea.title;

  const bodyEl = document.getElementById("workout-card-body");
  if (bodyEl) {
    bodyEl.textContent = isWorkoutCardFlipped ? (idea.detailed_explanation || idea.summary) : `"${idea.one_liner}"`;
  }

  const statusEl = document.getElementById("workout-card-flip-status");
  if (statusEl) statusEl.textContent = isWorkoutCardFlipped ? "MODEL REVEALED" : "TAP TO REVEAL";
}

function flipWorkoutCard() {
  isWorkoutCardFlipped = !isWorkoutCardFlipped;
  renderWorkoutCard();
}

async function gradeWorkoutCard(grade) {
  const ideas = window.state.ideas || [];
  if (!ideas.length) return;
  const idea = ideas[currentWorkoutIndex % ideas.length];
  if (!idea) return;

  try {
    await fetch(`/api/ideas/${idea.id}/leitner-review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ grade: grade })
    });
  } catch (e) {}

  currentWorkoutIndex++;
  isWorkoutCardFlipped = false;
  renderWorkoutCard();
  loadStats();
}

// Hook into updateSwipeCardDisplay
const originalUpdateSwipe = updateSwipeCardDisplay;
updateSwipeCardDisplay = function() {
  originalUpdateSwipe();
  updateStitchHeroCard();
  renderWorkoutCard();
};

// Stitch tab switcher
const origSwitchTab = switchTab;
switchTab = function(tabId) {
  origSwitchTab(tabId);
  
  // Also update stitch tab contents
  const swipeTab = document.getElementById("tab-swipe-content");
  const notesTab = document.getElementById("tab-notes-content");
  const leitnerTab = document.getElementById("tab-leitner-content");
  const feedTab = document.getElementById("tab-feed-content");
  const stashesTab = document.getElementById("tab-stashes-content");
  const aiTab = document.getElementById("tab-ai-content");

  if (swipeTab) swipeTab.classList.toggle("hidden", tabId !== "swipe");
  if (notesTab) notesTab.classList.toggle("hidden", tabId !== "notes");
  if (leitnerTab) leitnerTab.classList.toggle("hidden", tabId !== "leitner");
  if (feedTab) feedTab.classList.toggle("hidden", tabId !== "feed");
  if (stashesTab) stashesTab.classList.toggle("hidden", tabId !== "stashes");
  if (aiTab) aiTab.classList.toggle("hidden", tabId !== "ai");

  // Stitch bottom nav active state
  ["swipe", "notes", "leitner", "feed", "stashes", "ai"].forEach(t => {
    const btn = document.getElementById(`stitch-nav-${t}`);
    if (btn) {
      if (t === tabId) {
        btn.className = "flex flex-col items-center justify-center text-blue-600 px-2 py-1 font-bold transition";
      } else {
        btn.className = "flex flex-col items-center justify-center text-slate-500 hover:text-blue-600 px-2 py-1 transition";
      }
    }
  });

  if (tabId === "leitner") renderWorkoutCard();
  if (tabId === "notes") {
    if (window.loadSubstackNotes) window.loadSubstackNotes();
    if (window.loadPublicationsCarousel) window.loadPublicationsCarousel();
  }
};

window.triggerCurrentCardStressTest = triggerCurrentCardStressTest;
window.toggleLikeCurrentCard = toggleLikeCurrentCard;
window.toggleSaveCurrentCard = toggleSaveCurrentCard;
window.playCurrentCardAudio = playCurrentCardAudio;
window.flipWorkoutCard = flipWorkoutCard;
window.gradeWorkoutCard = gradeWorkoutCard;


// =========================================================================
// UNIVERSAL GLOBAL BOOK CACHE & COMMUNITY LIBRARY CONTROLLER
// =========================================================================

let globalBooksCache = [];
let bookSearchDebounce = null;

async function loadGlobalBooks() {
  try {
    const res = await fetch('/api/books');
    if (!res.ok) return;
    const books = await res.json();
    globalBooksCache = books;
    renderGlobalBooksShelf(books);

    const badge = document.getElementById("books-count-badge");
    if (badge) badge.textContent = `${books.length} Books Cached`;
  } catch (e) {
    console.error("Failed to load global books:", e);
  }
}

function renderGlobalBooksShelf(books) {
  const container = document.getElementById("books-shelf-container");
  if (!container) return;

  if (!books || !books.length) {
    container.innerHTML = `
      <div class="col-span-full p-6 rounded-2xl bg-surface-container-high/40 border border-outline-variant/30 text-center">
        <span class="material-symbols-outlined text-outline text-[32px] mb-1">menu_book</span>
        <p class="text-xs text-on-surface-variant">No books registered yet. Use the search bar to scan any book into the global cache!</p>
      </div>
    `;
    return;
  }

  container.innerHTML = books.map(book => {
    return `
      <div onclick="openBookDetailModal('${book.id}')" class="cursor-pointer tactile-glass p-4 rounded-2xl border border-outline-variant/30 hover:border-primary/50 transition-all duration-200 flex items-start gap-3.5 group shadow-lg">
        <div class="w-12 h-16 rounded-xl bg-primary/15 border border-primary/30 flex items-center justify-center text-primary flex-shrink-0 group-hover:scale-105 transition-transform shadow-inner">
          <span class="material-symbols-outlined text-[24px]">menu_book</span>
        </div>
        <div class="flex-1 min-w-0">
          <div class="flex items-center justify-between gap-1 mb-1">
            <span class="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider bg-surface-container-highest text-primary">
              ${book.topic || 'Mental Models'}
            </span>
            <span class="text-[10px] text-secondary font-bold flex items-center gap-0.5">
              <span class="material-symbols-outlined text-[12px]">flash_on</span>
              ${book.ideas_count || 0} models
            </span>
          </div>
          <h4 class="text-xs sm:text-sm font-headline font-bold text-slate-900 group-hover:text-blue-600 transition-colors truncate">
            ${book.title}
          </h4>
          <p class="text-[11px] text-slate-500 truncate mt-0.5">
            By <span class="text-slate-700 font-medium">${book.author}</span> • <span class="text-slate-400">${book.publisher || 'Original Publication'}</span>
          </p>
          <div class="mt-2 flex items-center gap-1 text-[10px] text-primary/80 font-semibold">
            <span>⚡ Instant Global Cache</span>
            <span class="material-symbols-outlined text-[13px]">arrow_forward</span>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

function highlightSearchMatch(text, query) {
  if (!text || !query) return text || '';
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escaped})`, 'gi');
  return text.replace(regex, '<mark class="search-highlight">$1</mark>');
}

function handleGlobalBookSearch(val) {
  const query = (val || "").trim();
  const clearBtn = document.getElementById("global-search-clear");
  const dropdown = document.getElementById("global-search-autocomplete");
  if (!dropdown) return;

  if (clearBtn) clearBtn.classList.toggle("hidden", !query);

  if (!query) {
    dropdown.classList.add("hidden");
    dropdown.innerHTML = "";
    return;
  }

  clearTimeout(bookSearchDebounce);
  bookSearchDebounce = setTimeout(async () => {
    try {
      const res = await fetch(`/api/books?search=${encodeURIComponent(query)}`);
      const books = await res.json();
      
      const localMatches = (window.state.ideas || []).filter(i => 
        i.title.toLowerCase().includes(query.toLowerCase()) || 
        i.author.toLowerCase().includes(query.toLowerCase()) || 
        i.source.toLowerCase().includes(query.toLowerCase())
      ).slice(0, 4);

      if (!books.length && !localMatches.length) {
        dropdown.innerHTML = `
          <div class="p-3 text-center">
            <p class="text-xs text-on-surface-variant">No cached books found for "${query}".</p>
            <button onclick="requestNewBookScan('${query.replace(/'/g, "\\'")}')" class="mt-2 px-3 py-1.5 rounded-full bg-primary/20 text-primary border border-primary/40 text-[11px] font-bold hover:bg-primary/30 transition">
              ✨ Scan & Add to Global Library
            </button>
          </div>
        `;
        dropdown.classList.remove("hidden");
        return;
      }

      let html = '';
      if (books.length) {
        html += `<div class="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-blue-700">Globally Cached Books</div>`;
        html += books.map(b => `
          <div onclick="openBookDetailModal('${b.id}'); clearGlobalSearch();" class="p-2.5 rounded-xl hover:bg-slate-50 cursor-pointer transition flex items-center justify-between gap-2 border-b border-slate-100 last:border-0">
            <div class="flex items-center gap-2.5 min-w-0">
              <span class="material-symbols-outlined text-blue-600 text-[18px]">menu_book</span>
              <div class="truncate">
                <p class="text-xs font-bold text-slate-900 truncate">${highlightSearchMatch(b.title, query)}</p>
                <p class="text-[10px] text-slate-500 truncate">${highlightSearchMatch(b.author, query)} • ${b.publisher || 'Original Publication'}</p>
              </div>
            </div>
            <span class="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[9px] font-bold flex-shrink-0">
              ⚡ 0s Scan (${b.ideas_count})
            </span>
          </div>
        `).join('');
      }

      if (localMatches.length) {
        html += `<div class="px-2 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-amber-700">Matching Mental Models</div>`;
        html += localMatches.map(m => `
          <div onclick="jumpToSwipeCard('${m.id}'); clearGlobalSearch();" class="p-2.5 rounded-xl hover:bg-slate-50 cursor-pointer transition flex items-center justify-between gap-2 border-b border-slate-100 last:border-0">
            <div class="flex items-center gap-2.5 min-w-0">
              <span class="material-symbols-outlined text-amber-600 text-[18px]">psychology</span>
              <div class="truncate">
                <p class="text-xs font-bold text-slate-900 truncate">${highlightSearchMatch(m.title, query)}</p>
                <p class="text-[10px] text-slate-500 truncate">${highlightSearchMatch(m.author, query)} • ${m.source}</p>
              </div>
            </div>
            <span class="text-[10px] text-blue-600 font-bold">Study →</span>
          </div>
        `).join('');
      }

      dropdown.innerHTML = html;
      dropdown.classList.remove("hidden");
    } catch (e) {
      console.error("Search error:", e);
    }
  }, 180);
}

function clearGlobalSearch() {
  const input = document.getElementById("global-book-search-input");
  if (input) input.value = "";
  const clearBtn = document.getElementById("global-search-clear");
  if (clearBtn) clearBtn.classList.add("hidden");
  const dropdown = document.getElementById("global-search-autocomplete");
  if (dropdown) {
    dropdown.classList.add("hidden");
    dropdown.innerHTML = "";
  }
}

async function requestNewBookScan(bookTitle) {
  clearGlobalSearch();
  switchTab('ai');
  const textarea = document.getElementById("ai-input-text");
  if (textarea) {
    textarea.value = `Extract all core chapters, decision frameworks, and mental models from the book: ${bookTitle}`;
    runAiExtraction();
  }
}

async function openBookDetailModal(bookSlug) {
  const modal = document.getElementById("book-detail-modal");
  if (!modal) return;

  try {
    const res = await fetch(`/api/books/${bookSlug}`);
    if (!res.ok) return;
    const book = await res.json();

    const bTitle = document.getElementById("book-modal-title");
    if (bTitle) bTitle.textContent = book.title;
    const bAuthor = document.getElementById("book-modal-author-pub");
    if (bAuthor) bAuthor.textContent = `By ${book.author} • Published by ${book.publisher || 'Original Publication'}`;
    const bTopic = document.getElementById("book-modal-topic");
    if (bTopic) bTopic.textContent = (book.topic || 'Mental Models').toUpperCase();
    const bCount = document.getElementById("book-modal-ideas-count");
    if (bCount) bCount.innerHTML = `<span class="material-symbols-outlined text-[13px]">flash_on</span><span>${(book.ideas || []).length} Models</span>`;
    
    const cNotice = book.copyright_notice || `Transformative educational commentary & mental model summary of '${book.title}' by ${book.author}. All original copyrights remain with the author and publisher.`;
    const bNotice = document.getElementById("book-modal-copyright-notice");
    if (bNotice) bNotice.textContent = cNotice;

    const cardsList = document.getElementById("book-modal-cards-list");
    if (cardsList) {
      if (!book.ideas || !book.ideas.length) {
        cardsList.innerHTML = `<p class="text-xs text-on-surface-variant text-center py-6">No cards found for this book.</p>`;
      } else {
        const total = book.ideas.length;
        const journeyHeader = `
          <div class="p-3.5 rounded-2xl bg-blue-50/70 border border-blue-200 flex items-center justify-between gap-3">
            <div>
              <span class="text-[10px] font-extrabold uppercase tracking-wider text-blue-700">Sequenced Book Journey</span>
              <p class="text-xs text-slate-700 font-medium">${total} bite-sized lessons ordered from hook to playbook</p>
            </div>
            <span class="px-2.5 py-1 rounded-full bg-white border border-blue-200 text-[11px] font-bold text-blue-700">${total} Steps</span>
          </div>
        `;
        const cardsHtml = book.ideas.map((card, idx) => `
          <div class="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-[10px] font-bold uppercase text-blue-700 tracking-wider">Lesson ${idx + 1} of ${total}</span>
              <button onclick="openStressTestModal('${card.id}')" class="flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-bold hover:bg-amber-100 transition">
                <span class="material-symbols-outlined text-[13px]">bolt</span>
                <span>Stress-Test</span>
              </button>
            </div>
            <h4 class="text-base font-headline font-bold text-slate-900">${card.title}</h4>
            <p class="text-xs text-blue-600 italic font-semibold">"${card.one_liner}"</p>
            <p class="text-xs text-slate-700 leading-relaxed">${card.summary}</p>
            ${card.if_then_trigger ? `<div class="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-900">⚡ ${card.if_then_trigger}</div>` : ''}
            <div class="pt-1 flex items-center justify-between text-[11px] text-slate-500 border-t border-slate-100 mt-2">
              <span>${card.read_time_mins || 1} min read</span>
              <button onclick="jumpToSwipeCard('${card.id}'); closeBookDetailModal();" class="text-blue-600 hover:underline font-bold">
                Study in Swipe Gym →
              </button>
            </div>
          </div>
        `).join('');
        const cheatSheet = `
          <div class="p-4 rounded-2xl bg-slate-900 text-white space-y-2">
            <div class="text-[10px] font-extrabold uppercase tracking-wider text-amber-400">1-Screen Book Cheat Sheet</div>
            <ul class="space-y-1.5 text-xs text-slate-200">
              ${book.ideas.map((c, i) => `<li><strong class="text-white">${i + 1}. ${c.title}:</strong> ${c.one_liner}</li>`).join('')}
            </ul>
          </div>
        `;
        cardsList.innerHTML = journeyHeader + cardsHtml + cheatSheet;
      }
    }

    modal.classList.remove("hidden");
  } catch (e) {
    console.error("Failed to load book details:", e);
  }
}

function closeBookDetailModal() {
  const modal = document.getElementById("book-detail-modal");
  if (modal) modal.classList.add("hidden");
}

// Hook loadGlobalBooks on init
document.addEventListener("DOMContentLoaded", () => {
  loadGlobalBooks();
});

// Update Stitch Hero Card with publisher attribution
const prevStitchUpdate = updateStitchHeroCard;
updateStitchHeroCard = function() {
  if (typeof prevStitchUpdate === 'function') prevStitchUpdate();
  const ideas = window.state.ideas;
  if (!ideas || !ideas.length) return;
  const idea = ideas[window.state.currentIdeaIndex] || ideas[0];
  if (!idea) return;

  const citeEl = document.getElementById("card-source-citation");
  if (citeEl) {
    citeEl.textContent = `• ${idea.source} (${idea.publisher || 'Original Publication'})`;
  }

  const attribEl = document.getElementById("card-attribution");
  if (attribEl) {
    attribEl.textContent = idea.copyright_notice || `Transformative educational commentary & mental model summary of '${idea.source}' by ${idea.author}. All original copyrights remain with the author and publisher under Fair Use.`;
  }

  const modalNotice = document.getElementById("modal-copyright-notice");
  if (modalNotice) {
    modalNotice.textContent = idea.copyright_notice || `Transformative educational commentary & mental model summary of '${idea.source}' by ${idea.author}. All original copyrights remain with the author and publisher under Fair Use.`;
  }

  // Surface card_format badge on main Swipe Gym hero card
  const fmtBadge = document.getElementById("card-format-badge");
  if (fmtBadge) {
    const fmtMap = {
      contrast: "Trap vs. Shift",
      playbook: "Playbook",
      story: "Story",
      framework: "Framework"
    };
    fmtBadge.textContent = fmtMap[idea.card_format] || "Framework";
  }

  // Surface If-Then Trigger + 1-tap Used It! check-in on main Swipe Gym hero card
  const trigWrap = document.getElementById("card-if-then-wrapper");
  const trigText = document.getElementById("card-if-then-text");
  const trigBtn = document.getElementById("btn-trigger-used");
  if (trigWrap && trigText) {
    if (idea.if_then_trigger) {
      trigText.textContent = idea.if_then_trigger;
      trigWrap.classList.remove("hidden");
    } else {
      trigWrap.classList.add("hidden");
    }
    if (trigBtn) {
      trigBtn.textContent = "Used It!";
      trigBtn.disabled = false;
    }
  }
};

async function markCurrentTriggerUsed() {
  const ideas = window.state.ideas || [];
  const idea = ideas[window.state.currentIdeaIndex] || ideas[0];
  if (!idea) return;
  const btn = document.getElementById("btn-trigger-used");
  try {
    await fetch(`/api/ideas/${encodeURIComponent(idea.id)}/trigger-used`, { method: "POST" });
    if (btn) {
      btn.textContent = "Logged ✓";
      btn.disabled = true;
    }
    if (typeof showToast === "function") showToast("Real-world rep logged! That's how models stick.", "bolt");
  } catch (e) {}
}
window.markCurrentTriggerUsed = markCurrentTriggerUsed;

window.loadGlobalBooks = loadGlobalBooks;
window.handleGlobalBookSearch = handleGlobalBookSearch;
window.clearGlobalSearch = clearGlobalSearch;
window.requestNewBookScan = requestNewBookScan;
window.openBookDetailModal = openBookDetailModal;
window.closeBookDetailModal = closeBookDetailModal;


// =========================================================================
// UNIFIED ACTION CONTROLLERS & LIVE BUTTON HANDLERS
// =========================================================================

// 1. Progressive Disclosure 4-Slide Deep Dive System
function setDeepDiveSlide(slideNum) {
  const target = slideNum === 5 ? 5 : 4;
  [1, 2, 3, 4, 5].forEach(n => {
    const slide = document.getElementById(`modal-slide-${n}`);
    const pill = document.getElementById(`pill-slide-${n}`);
    if (slide) {
      if (n === target) {
        slide.classList.remove("hidden");
      } else {
        slide.classList.add("hidden");
      }
    }
    if (pill) {
      if (n === target) {
        if (n === 5) {
          pill.className = "flex-1 py-2 px-3 rounded-xl text-xs font-bold text-white bg-[#ff6719] shadow-sm transition text-center flex items-center justify-center gap-1.5 cursor-pointer";
        } else {
          pill.className = "flex-1 py-2 px-3 rounded-xl text-xs font-bold text-white bg-blue-600 shadow-2xs transition text-center flex items-center justify-center gap-1.5 cursor-pointer";
        }
      } else {
        if (n === 5) {
          pill.className = "flex-1 py-2 px-3 rounded-xl text-xs font-bold text-[#ff6719] bg-[#ff6719]/10 border border-[#ff6719]/30 transition text-center hover:bg-[#ff6719]/20 flex items-center justify-center gap-1.5 cursor-pointer";
        } else {
          pill.className = "flex-1 py-2 px-3 rounded-xl text-xs font-semibold text-slate-600 bg-slate-50 border border-slate-200 transition text-center hover:bg-slate-100 flex items-center justify-center gap-1.5 cursor-pointer";
        }
      }
    }
  });
}

function closeDeepDiveModal() {
  const modal = document.getElementById("deep-dive-modal");
  if (modal) {
    modal.classList.add("hidden");
    modal.classList.remove("flex");
    modal.style.display = "none";
  }
}

async function openDeepDiveModal(ideaId = null) {
  let idea = null;
  if (ideaId !== null && ideaId !== undefined) {
    idea = (window.state.ideas || []).find(i => String(i.id) === String(ideaId));
    if (!idea && lastExtractedIdeas && lastExtractedIdeas.length) {
      if (typeof ideaId === 'number' || (!isNaN(Number(ideaId)) && Number(ideaId) < lastExtractedIdeas.length)) {
        idea = lastExtractedIdeas[Number(ideaId)];
      } else {
        idea = lastExtractedIdeas.find(i => String(i.id) === String(ideaId));
      }
    }
    if (!idea) {
      try {
        const res = await fetch(`/api/ideas/${ideaId}`);
        if (res.ok) idea = await res.json();
      } catch (e) {
        console.warn("Could not fetch idea detail:", e);
      }
    }
  }

  if (!idea) {
    idea = (window.state.ideas || [])[window.state.currentIdeaIndex];
  }

  if (!idea) return;
  currentDeepDiveIdea = idea;

  const modal = document.getElementById("deep-dive-modal");
  if (!modal) return;
  modal.dataset.ideaId = idea.id || '';

  const topicEl = document.getElementById("modal-topic");
  if (topicEl) {
    topicEl.textContent = (idea.topic || "Mental Model").toUpperCase();
    topicEl.className = "px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-blue-50 text-blue-700 border border-blue-200";
  }

  const authorSourceEl = document.getElementById("modal-author-source");
  if (authorSourceEl) {
    const pub = idea.publisher ? ` • ${idea.publisher}` : '';
    authorSourceEl.textContent = `${idea.author} • ${idea.source}${pub}`;
  }

  const titleEl = document.getElementById("modal-title");
  if (titleEl) titleEl.textContent = idea.title;

  const oneLinerEl = document.getElementById("modal-one-liner");
  if (oneLinerEl) oneLinerEl.textContent = `"${getIdeaText(idea, 'one_liner')}"`;

  // Slide 1: Mechanism & Detailed Explanation
  const detailedEl = document.getElementById("modal-detailed-explanation") || document.getElementById("modal-detailed");
  const exampleEl = document.getElementById("modal-example");
  const modalDetailedText = getIdeaText(idea, 'detailed_explanation');
  const modalSummaryText = getIdeaText(idea, 'summary');
  const modalExampleText = getIdeaText(idea, 'example');

  const hasGenuineDeepDive = modalDetailedText && 
                             modalDetailedText.trim().length >= 80 && 
                             modalDetailedText.trim() !== (modalSummaryText || '').trim();

  if (hasGenuineDeepDive) {
    if (detailedEl) detailedEl.innerHTML = renderMarkdownDetailed(modalDetailedText);
    if (exampleEl) {
      if (modalExampleText && modalExampleText.trim().length > 0) {
        exampleEl.innerHTML = renderMarkdownDetailed(modalExampleText);
      } else {
        exampleEl.innerHTML = "<p class='leading-relaxed text-slate-800'>Real-world example showing how this idea works in practice.</p>";
      }
    }
  } else {
    // High-contrast, light-modal compatible skeleton shimmer loader
    if (detailedEl) {
      detailedEl.innerHTML = `
        <div class="space-y-3 py-2 animate-pulse" id="deep-dive-loader">
          <div class="flex items-center space-x-2 text-indigo-700 font-semibold text-xs">
            <span class="animate-spin text-base">⚙️</span>
            <span>Synthesizing authentic in-depth theoretical mechanics & first principles...</span>
          </div>
          <div class="h-3 bg-slate-200 rounded w-full"></div>
          <div class="h-3 bg-slate-200 rounded w-5/6"></div>
          <div class="h-3 bg-slate-200 rounded w-4/6"></div>
        </div>
      `;
    }
    if (exampleEl) {
      exampleEl.innerHTML = `<span class="text-amber-800 text-xs italic font-medium">Retrieving verified case study...</span>`;
    }

    if (idea.id) {
      fetch(`/api/ideas/${idea.id}/deep-dive`, { method: 'POST' })
        .then(res => res.json())
        .then(updated => {
          if (updated && updated.detailed_explanation) {
            idea.detailed_explanation = updated.detailed_explanation;
            idea.example = updated.example || idea.example;
            const cachedItem = (window.state.ideas || []).find(i => String(i.id) === String(idea.id));
            if (cachedItem) {
              cachedItem.detailed_explanation = updated.detailed_explanation;
              cachedItem.example = updated.example;
            }
            if (detailedEl) detailedEl.innerHTML = renderMarkdownDetailed(updated.detailed_explanation);
            if (exampleEl) exampleEl.innerHTML = renderMarkdownDetailed(updated.example || "Case study synthesized.");
            if (updated.visual_diagram) {
              idea.visual_diagram = updated.visual_diagram;
              renderIdeaVisualDiagram(updated, document.getElementById('modal-diagram-render') ? 'modal-diagram-render' : 'modal-diagram-container');
            }
            if (window.lucide) lucide.createIcons();
          }
        })
        .catch(err => {
          console.warn("[Deep Dive] Auto-synthesis error:", err);
          if (detailedEl) {
            detailedEl.innerHTML = `<p class="leading-relaxed text-slate-800">${idea.summary}</p>`;
          }
        });
    }
  }

  // Diagram rendering into modal Slide 1
  renderIdeaVisualDiagram(idea, document.getElementById('modal-diagram-render') ? 'modal-diagram-render' : 'modal-diagram-container');

  const modalBoundaryText = getIdeaText(idea, 'boundary');
  const modalActionText = getIdeaText(idea, 'action_item');

  // Card Format Badge, If-Then Trigger & Knowledge Graph Model Combos
  const formatBadgeEl = document.getElementById("modal-format-badge");
  if (formatBadgeEl) {
    const fmtMap = {
      contrast: "Trap vs. Shift",
      playbook: "Step-by-Step Playbook",
      story: "Case Story",
      framework: "Mental Model"
    };
    formatBadgeEl.textContent = fmtMap[idea.card_format] || "Mental Model";
  }

  const ifThenEl = document.getElementById("modal-if-then-text");
  if (ifThenEl) {
    ifThenEl.textContent = idea.if_then_trigger || `When facing a ${idea.topic || 'key'} decision -> ${modalActionText || 'Apply this model today.'}`;
  }

  const relBox = document.getElementById("modal-related-box");
  const relChips = document.getElementById("modal-related-chips");
  if (relBox && relChips) {
    const relIds = Array.isArray(idea.related_idea_ids) ? idea.related_idea_ids : [];
    const relIdeas = relIds
      .map(rid => (window.state.ideas || []).find(x => x.id === rid))
      .filter(Boolean);
    if (relIdeas.length > 0) {
      relChips.innerHTML = relIdeas.map(r => `
        <button type="button" onclick="openDeepDiveModal('${r.id}')" class="px-3 py-1.5 rounded-xl bg-white hover:bg-blue-50 border border-slate-200 hover:border-blue-300 text-xs font-bold text-slate-800 transition cursor-pointer flex items-center gap-1">
          <span>${r.title}</span>
          <span class="text-blue-600">→</span>
        </button>
      `).join('');
      relBox.classList.remove("hidden");
    } else {
      relBox.classList.add("hidden");
    }
  }

  // Slide 3: Action & Bounds
  const boundaryEl = document.getElementById("modal-boundary-text");
  if (boundaryEl) {
    boundaryEl.innerHTML = renderMarkdownDetailed(modalBoundaryText || "Don't apply this rule blindly if the core situation has completely changed.");
  }

  const actionEl = document.getElementById("modal-action-item") || document.getElementById("modal-action");
  if (actionEl) {
    if (modalActionText && modalActionText.trim().length > 0) {
      actionEl.innerHTML = renderMarkdownDetailed(modalActionText);
    } else {
      actionEl.innerHTML = "<p class='leading-relaxed text-blue-700 font-medium'>Apply this idea to one decision today.</p>";
    }
  }

  // Slide 4: Full Masterclass Treatise
  const fullMechEl = document.getElementById("modal-full-mechanism");
  if (fullMechEl) {
    fullMechEl.innerHTML = renderMarkdownDetailed(modalDetailedText || modalSummaryText);
  }
  renderIdeaVisualDiagram(idea, 'modal-full-diagram');

  const fullExEl = document.getElementById("modal-full-example");
  if (fullExEl) {
    fullExEl.innerHTML = renderMarkdownDetailed(modalExampleText || "Real-world case example.");
  }

  const fullBoundEl = document.getElementById("modal-full-boundary");
  if (fullBoundEl) {
    fullBoundEl.innerHTML = renderMarkdownDetailed(modalBoundaryText || "Don't apply this rule blindly if the core situation has completely changed.");
  }

  const fullActEl = document.getElementById("modal-full-action");
  if (fullActEl) {
    fullActEl.innerHTML = renderMarkdownDetailed(modalActionText || "Apply this idea to one decision today.");
  }

  // Slide 5: Substack Reader & Publication Mode Population
  const readerTitleEl = document.getElementById("reader-title");
  if (readerTitleEl) readerTitleEl.textContent = idea.title;

  const readerAuthorEl = document.getElementById("reader-author");
  if (readerAuthorEl) readerAuthorEl.textContent = idea.author;

  const readerSourceEl = document.getElementById("reader-source");
  if (readerSourceEl) readerSourceEl.textContent = idea.source;

  const readerTimeEl = document.getElementById("reader-time");
  if (readerTimeEl) readerTimeEl.textContent = `${idea.read_time_mins || 3} min read`;

  const readerPullquoteEl = document.getElementById("reader-pullquote");
  if (readerPullquoteEl) readerPullquoteEl.textContent = `“${(idea.quote || getIdeaText(idea, 'one_liner')).replace(/^[“"]|[”"]$/g, '')}”`;

  const readerDetailedEl = document.getElementById("reader-detailed");
  if (readerDetailedEl) readerDetailedEl.innerHTML = renderMarkdownDetailed(modalDetailedText || modalSummaryText);

  const readerExampleEl = document.getElementById("reader-example");
  if (readerExampleEl) readerExampleEl.innerHTML = renderMarkdownDetailed(modalExampleText || "Real-world example.");

  const readerBoundaryEl = document.getElementById("reader-boundary");
  if (readerBoundaryEl) readerBoundaryEl.innerHTML = renderMarkdownDetailed(modalBoundaryText || "Apply with care.");

  // Load Substack Community Discussions for this Idea
  if (window.loadIdeaComments) {
    window.loadIdeaComments(idea.id);
  }

  const cNoticeEl = document.getElementById("modal-copyright-notice");
  if (cNoticeEl) {
    cNoticeEl.textContent = idea.copyright_notice || `Transformative educational commentary & mental model summary of '${idea.source}' by ${idea.author}. All original copyrights remain with the author and publisher under Fair Use.`;
  }

  // Default to unified Full Guide tab
  setDeepDiveSlide(4);

  modal.style.display = "flex";
  modal.classList.remove("hidden");
  modal.classList.add("flex");
  if (window.lucide) lucide.createIcons();
}

// 2. Socratic Dilemma Stress-Test Modal
function closeStressTestModal() {
  const modal = document.getElementById("stress-test-modal");
  if (modal) {
    modal.classList.add("hidden");
    modal.classList.remove("flex");
  }
}

async function openStressTestModal(ideaId = null) {
  let idea = null;
  if (ideaId) {
    idea = (window.state.ideas || []).find(i => String(i.id) === String(ideaId));
    if (!idea) {
      try {
        const res = await fetch(`/api/ideas/${ideaId}`);
        if (res.ok) idea = await res.json();
      } catch (e) {}
    }
  }
  if (!idea) {
    idea = (window.state.ideas || [])[window.state.currentIdeaIndex];
  }
  if (!idea) return;

  const modal = document.getElementById("stress-test-modal");
  if (!modal) return;

  const scenarioEl = document.getElementById("stress-scenario");
  const questionEl = document.getElementById("stress-question");
  const optionsEl = document.getElementById("stress-options");
  const feedbackBox = document.getElementById("stress-feedback-box");

  if (feedbackBox) feedbackBox.classList.add("hidden");
  if (scenarioEl) scenarioEl.textContent = `Creating a real-life scenario for '${idea.title}'...`;
  if (questionEl) questionEl.textContent = "Which choice best applies this idea?";
  if (optionsEl) optionsEl.innerHTML = `<div class="py-4 text-center text-xs text-on-surface-variant animate-pulse">Loading answer choices...</div>`;

  modal.classList.remove("hidden");
  modal.classList.add("flex");
  if (window.lucide) lucide.createIcons();

  try {
    const res = await fetch(`/api/ai/stress-test/${encodeURIComponent(idea.id)}`);
    if (!res.ok) throw new Error("Stress test synthesis failed");
    const data = await res.json();
    const testData = data.stress_test || data;

    const dilemmaText = testData.scenario || testData.dilemma || idea.summary;
    const questionText = testData.question || "Which response correctly applies the model?";
    const options = testData.options || [];

    if (scenarioEl) scenarioEl.textContent = dilemmaText;
    if (questionEl) questionEl.textContent = questionText;

    if (optionsEl && options.length) {
      optionsEl.innerHTML = options.map((opt, idx) => {
        const feedback = opt.feedback || opt.explanation || '';
        const escapedFeedback = feedback.replace(/'/g, "\\'").replace(/"/g, '&quot;');
        const heuristic = testData.first_principles_takeaway || testData.first_principles_heuristic || idea.one_liner || '';
        const escapedHeuristic = heuristic.replace(/'/g, "\\'").replace(/"/g, '&quot;');
        return `
          <button 
            type="button"
            onclick="handleStressChoice(${idx}, ${opt.is_correct ? 'true' : 'false'}, '${escapedFeedback}', '${escapedHeuristic}')"
            class="stress-option-btn w-full text-left p-3.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 hover:border-blue-300 text-xs text-slate-900 font-medium leading-relaxed transition flex items-start gap-2.5 shadow-2xs cursor-pointer"
          >
            <span class="w-5 h-5 rounded-full bg-white border border-slate-200 flex items-center justify-center text-[10px] font-bold text-blue-600 flex-shrink-0 mt-0.5">
              ${opt.id || String.fromCharCode(65 + idx)}
            </span>
            <span class="flex-1 text-slate-800">${opt.text}</span>
          </button>
        `;
      }).join('');
    } else {
      throw new Error("No options returned from stress test API");
    }
  } catch (err) {
    console.error("Stress test load error:", err);
    if (scenarioEl) scenarioEl.textContent = `Scenario: You face a strategic crossroad involving ${idea.title}.`;
    if (optionsEl) {
      optionsEl.innerHTML = `
        <button onclick="handleStressChoice(0, true, 'Accurate! Applying ${idea.title} directly identifies and eliminates systemic failure traps.', '${idea.one_liner}')" class="w-full text-left p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 font-medium">
          A) Systematically identify and prevent failure vectors before committing capital.
        </button>
        <button onclick="handleStressChoice(1, false, 'Incorrect. This relies on superficial optimism rather than first principles.', '${idea.one_liner}')" class="w-full text-left p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-900 font-medium mt-2">
          B) Maximize short-term leverage and assume positive momentum continues uninterrupted.
        </button>
      `;
    }
  }
}

function handleStressChoice(idx, isCorrect, explanation, heuristic) {
  const feedbackBox = document.getElementById("stress-feedback-box");
  const titleEl = document.getElementById("stress-feedback-title");
  const expEl = document.getElementById("stress-feedback-explanation");
  const heuristicEl = document.getElementById("stress-first-principles");

  if (!feedbackBox) return;

  const buttons = document.querySelectorAll(".stress-option-btn");
  buttons.forEach((btn, i) => {
    if (i === idx) {
      if (isCorrect) {
        btn.classList.add("border-primary", "bg-primary/10");
      } else {
        btn.classList.add("border-error", "bg-error/10");
      }
    }
  });

  if (isCorrect) {
    feedbackBox.className = "p-4 rounded-2xl border border-primary/40 bg-primary/10 leading-relaxed";
    if (titleEl) titleEl.innerHTML = `<span class="material-symbols-outlined text-primary text-[20px]">check_circle</span> <span class="text-primary font-bold">Spot On! (+10 XP)</span>`;
  } else {
    feedbackBox.className = "p-4 rounded-2xl border border-error/40 bg-error/10 leading-relaxed";
    if (titleEl) titleEl.innerHTML = `<span class="material-symbols-outlined text-error text-[20px]">cancel</span> <span class="text-error font-bold">Watch Out — Common Trap</span>`;
  }

  if (expEl) expEl.textContent = explanation;
  if (heuristicEl) {
    heuristicEl.textContent = heuristic ? `💡 Key Takeaway: ${heuristic}` : '';
  }

  feedbackBox.classList.remove("hidden");
}

// 3. Audio & Markdown Export Handlers
function toggleCardAudio() {
  playCurrentCardAudio();
}

function exportCurrentCardMarkdown() {
  const idea = currentDeepDiveIdea || (window.state.ideas || [])[window.state.currentIdeaIndex];
  if (!idea) return;

  const md = `---
title: "${idea.title}"
author: "${idea.author}"
source: "${idea.source}"
publisher: "${idea.publisher || 'Original Publication'}"
topic: "${idea.topic}"
tags: [${(idea.tags || []).map(t => `"${t}"`).join(', ')}]
type: mental-model
---

# ${idea.title}
> *"${idea.one_liner}"* — **${idea.author}** (*${idea.source}*)

## 1. Summary
${idea.summary}

## 2. First-Principles Mechanics & Detailed Treatise
${idea.detailed_explanation || idea.summary}

## 3. Real-World Case Study
${idea.example || 'Applied across strategic planning and system architecture.'}

## 4. Visual Causal Architecture
\`\`\`mermaid
${idea.visual_diagram || 'graph LR\n  A[Challenge] --> B[Model Application] --> C[Robust Outcome]'}
\`\`\`

## 5. Daily Action Item
- ${idea.action_item || 'Integrate this model into decision logs today.'}

---
*${idea.copyright_notice || ''}*
`;

  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${(idea.title || 'mental-model').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.md`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// 4. Deck Navigation Controls & Smooth Transitions
function preloadAdjacentIllustrations(ideas, idx) {
  if (!ideas || !ideas.length) return;
  [idx - 1, idx + 1].forEach(i => {
    const targetIdx = (i + ideas.length) % ideas.length;
    const url = ideas[targetIdx]?.illustration_url;
    if (url) {
      const pre = new Image();
      pre.src = url;
    }
  });
}

function animateCardTransition(direction, updateFn) {
  const card = document.getElementById("stitch-hero-card");
  if (!card) {
    updateFn();
    return;
  }
  const cls = direction === 'prev' ? 'card-transition-out-prev' : 'card-transition-out-next';
  card.classList.add(cls);
  setTimeout(() => {
    updateFn();
    card.classList.remove(cls);
  }, 130);
}

function prevCard() {
  const ideas = window.state.ideas || [];
  if (!ideas.length) return;
  animateCardTransition('prev', () => {
    window.state.currentIdeaIndex = (window.state.currentIdeaIndex - 1 + ideas.length) % ideas.length;
    updateStitchHeroCard();
  });
}

function nextCard() {
  const ideas = window.state.ideas || [];
  if (!ideas.length) return;
  animateCardTransition('next', () => {
    window.state.currentIdeaIndex = (window.state.currentIdeaIndex + 1) % ideas.length;
    updateStitchHeroCard();
  });
}

function jumpToSwipeCard(target) {
  if (typeof target === 'string') {
    const idx = (window.state.ideas || []).findIndex(i => String(i.id) === String(target));
    if (idx !== -1) {
      window.state.currentIdeaIndex = idx;
    }
  } else if (typeof target === 'number') {
    window.state.currentIdeaIndex = target;
  }
  updateStitchHeroCard();
  switchTab('swipe');
}

// 5. Topic Filter & Chip State
function filterByTopic(topic) {
  window.state.selectedTopic = topic;
  window.state.currentIdeaIndex = 0;
  
  document.querySelectorAll(".topic-chip, .topic-pill").forEach(chip => {
    const text = chip.textContent.trim().toLowerCase();
    const isMatch = (topic.toLowerCase() === 'all' && text.includes('all')) || 
                    (topic.toLowerCase() === 'leitner-workout' && text.includes('workout')) ||
                    text === topic.toLowerCase();
    if (isMatch) {
      chip.className = "topic-chip px-3.5 py-1.5 rounded-full bg-primary/20 text-primary border border-primary/50 text-xs font-bold whitespace-nowrap transition flex items-center gap-1 shadow-sm";
    } else {
      chip.className = "topic-chip px-3.5 py-1.5 rounded-full bg-surface-container-high/50 text-on-surface-variant hover:text-white border border-outline-variant/30 text-xs font-medium whitespace-nowrap transition flex items-center gap-1";
    }
  });

  loadIdeas();
}

// 6. Global Library Cards Feed Renderer
function renderFeedGrid() {
  const container = document.getElementById("feed-grid-container") || document.getElementById("feed-grid");
  if (!container) return;

  const ideas = window.state.ideas || [];
  const feedBadge = document.getElementById("feed-count-badge");
  if (feedBadge) feedBadge.textContent = `${ideas.length} Models`;

  if (!ideas.length) {
    container.innerHTML = `
      <div class="col-span-full py-12 text-center text-slate-500">
        <span class="material-symbols-outlined text-4xl opacity-40 mb-2">inbox</span>
        <p class="text-sm font-semibold text-slate-900">No mental model cards match this filter</p>
        <p class="text-xs text-slate-500 mt-1">Try selecting 'All Models' or enter a search query.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = ideas.map((idea, index) => {
    return `
      <div class="bento-card p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 hover:border-blue-400 transition-all duration-200 flex flex-col justify-between group shadow-sm">
        <div>
          <div class="flex items-center justify-between gap-1 mb-2">
            <span class="px-2.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider bg-blue-50 text-blue-700 border border-blue-200">
              ${idea.topic}
            </span>
            <span class="text-[10px] text-slate-500 font-medium flex items-center gap-0.5">
              <span class="material-symbols-outlined text-[13px]">timer</span>
              ${idea.read_time_mins || 1} min
            </span>
          </div>

          <h4 class="text-sm sm:text-base font-headline font-bold text-slate-900 group-hover:text-blue-600 transition-colors mb-1">
            ${idea.title}
          </h4>

          <p class="text-[11px] text-blue-700 font-medium italic mb-2 line-clamp-2">
            "${idea.one_liner}"
          </p>

          <p class="text-xs text-slate-600 leading-relaxed line-clamp-3 mb-3">
            ${idea.summary}
          </p>
        </div>

        <div class="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
          <div class="text-[10px] text-slate-500 truncate max-w-[120px]">
            <span class="text-slate-900 font-semibold block truncate">${idea.author}</span>
            <span class="truncate block text-slate-400">${idea.source}</span>
          </div>

          <div class="flex items-center gap-1.5 flex-shrink-0">
            <button onclick="openStressTestModal('${idea.id}')" class="p-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 transition text-[11px] font-bold flex items-center gap-1" title="Socratic Dilemma Arena">
              <span class="material-symbols-outlined text-[14px]">bolt</span>
              <span class="hidden sm:inline">Stress-Test</span>
            </button>
            <button onclick="openDeepDiveModal('${idea.id}')" class="p-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 transition text-[11px] font-bold flex items-center gap-1" title="Detailed First Principles Treatise">
              <span class="material-symbols-outlined text-[14px]">menu_book</span>
              <span>Deep Dive</span>
            </button>
            <button onclick="jumpToSwipeCard('${idea.id}')" class="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition text-[11px] font-bold flex items-center" title="Study in Gym">
              <span class="material-symbols-outlined text-[14px]">explore</span>
            </button>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

// Global window registrations
window.setDeepDiveSlide = setDeepDiveSlide;
window.closeDeepDiveModal = closeDeepDiveModal;
window.openDeepDiveModal = openDeepDiveModal;
window.openStressTestModal = openStressTestModal;
window.handleStressChoice = handleStressChoice;
window.closeStressTestModal = closeStressTestModal;
window.toggleCardAudio = toggleCardAudio;
window.exportCurrentCardMarkdown = exportCurrentCardMarkdown;
window.nextCard = nextCard;
window.prevCard = prevCard;
window.jumpToSwipeCard = jumpToSwipeCard;
window.filterByTopic = filterByTopic;
window.renderFeedGrid = renderFeedGrid;

// =========================================================================
// USER-FRIENDLY UX CONTROLLERS & INTERACTION SYSTEM
// =========================================================================

// =========================================================================
// READING LEVEL CONTROLLER (CASUAL VS AVID READERS)
// =========================================================================
function getIdeaText(idea, field) {
  if (!idea) return "";
  if (window.state.readingLevel === "avid" && idea.avid_content && idea.avid_content[field]) {
    return idea.avid_content[field];
  }
  return idea[field] || "";
}

function applyReadingLevelUI() {
  const level = window.state.readingLevel || "casual";
  const btnCasual = document.getElementById("btn-level-casual");
  const btnAvid = document.getElementById("btn-level-avid");

  if (btnCasual && btnAvid) {
    if (level === "avid") {
      btnAvid.className = "px-2.5 py-1 rounded-full bg-slate-900 text-white shadow-2xs font-bold transition cursor-pointer";
      btnCasual.className = "px-2.5 py-1 rounded-full text-slate-600 hover:text-slate-900 transition cursor-pointer";
    } else {
      btnCasual.className = "px-2.5 py-1 rounded-full bg-white text-slate-900 shadow-2xs font-bold transition cursor-pointer";
      btnAvid.className = "px-2.5 py-1 rounded-full text-slate-600 hover:text-slate-900 transition cursor-pointer";
    }
  }

  const labels = level === "avid"
    ? {
        mech: "Foundational Mechanism & Principles",
        bound: "Boundary Condition (When NOT to apply)",
        summary: "Executive Summary",
        diagram: "Visual System Architecture",
        guide: "Read Full Treatise"
      }
    : {
        mech: "How It Works",
        bound: "When Not to Use This",
        summary: "Quick Summary",
        diagram: "Visual Flowchart",
        guide: "Read Full Guide"
      };

  const mechEl = document.getElementById("card-hdr-mechanism");
  if (mechEl) mechEl.textContent = labels.mech;
  const boundEl = document.getElementById("card-hdr-boundary");
  if (boundEl) boundEl.textContent = labels.bound;
  const sumEl = document.getElementById("card-hdr-summary");
  if (sumEl) sumEl.textContent = labels.summary;
  const diagEl = document.getElementById("card-hdr-diagram");
  if (diagEl) diagEl.textContent = labels.diagram;
  const guideEl = document.getElementById("btn-label-full-guide");
  if (guideEl) guideEl.textContent = labels.guide;
}

function setReadingLevel(level) {
  const normalized = level === "avid" ? "avid" : "casual";
  window.state.readingLevel = normalized;
  try {
    localStorage.setItem("microstash_reading_level", normalized);
  } catch (e) {}

  applyReadingLevelUI();
  updateStitchHeroCard();

  const modal = document.getElementById("deep-dive-modal");
  if (modal && !modal.classList.contains("hidden") && currentDeepDiveIdea) {
    openDeepDiveModal(currentDeepDiveIdea.id);
  }
  if (window.state.activeTab === "feed" && typeof renderFeedGrid === "function") {
    renderFeedGrid();
  }
}

// 0. Cloud Automation Banner System
function dismissCloudAutomationBanner() {
  const banner = document.getElementById("cloud-automation-banner");
  if (banner) {
    banner.classList.add("opacity-0", "-translate-y-2");
    setTimeout(() => {
      banner.classList.add("hidden");
    }, 200);
  }
}

// 1. Onboarding Banner System
function dismissOnboardingBanner() {
  const banner = document.getElementById("welcome-onboarding-banner");
  if (banner) banner.classList.add("hidden");
  try {
    localStorage.setItem("microstash_onboarding_dismissed", "true");
  } catch (e) {
    console.warn("Could not save onboarding status", e);
  }
}

function toggleOnboardingBanner() {
  const banner = document.getElementById("welcome-onboarding-banner");
  if (!banner) return;
  banner.classList.toggle("hidden");
}

function checkOnboardingStatus() {
  try {
    const banner = document.getElementById("welcome-onboarding-banner");
    if (!banner) return;
    if (localStorage.getItem("microstash_onboarding_dismissed") !== "true") {
      banner.classList.remove("hidden");
    }
  } catch (e) {
    console.warn("Could not read onboarding status", e);
  }
}

// 2. Progressive Disclosure Accordions
function toggleCardAccordion(sectionId) {
  const body = document.getElementById(`accordion-body-${sectionId}`);
  const icon = document.getElementById(`accordion-icon-${sectionId}`);
  if (!body) return;
  const isHidden = body.classList.contains("hidden");
  if (isHidden) {
    body.classList.remove("hidden");
    if (icon) icon.textContent = "expand_less";
  } else {
    body.classList.add("hidden");
    if (icon) icon.textContent = "expand_more";
  }
}

function toggleAllCardAccordions() {
  const sections = ['case-study', 'boundary', 'action'];
  const btn = document.getElementById("btn-toggle-all-accordions");
  const anyHidden = sections.some(s => {
    const el = document.getElementById(`accordion-body-${s}`);
    return el && el.classList.contains("hidden");
  });

  sections.forEach(s => {
    const body = document.getElementById(`accordion-body-${s}`);
    const icon = document.getElementById(`accordion-icon-${s}`);
    if (!body) return;
    if (anyHidden) {
      body.classList.remove("hidden");
      if (icon) icon.textContent = "expand_less";
    } else {
      body.classList.add("hidden");
      if (icon) icon.textContent = "expand_more";
    }
  });

  if (btn) {
    btn.textContent = anyHidden ? "Collapse All" : "Expand All";
  }
}

// 3. Diagram Fullscreen Modal & Zoom
let diagramFullscreenZoom = 1.0;

function openDiagramFullscreenModal() {
  const modal = document.getElementById("diagram-fullscreen-modal");
  if (!modal) return;
  const ideas = window.state.ideas || [];
  const idea = ideas[window.state.currentIdeaIndex] || ideas[0];
  if (!idea) return;

  const titleEl = document.getElementById("diagram-fullscreen-title");
  if (titleEl) titleEl.textContent = `${idea.title} — System Flowchart`;
  const subEl = document.getElementById("diagram-fullscreen-subtitle");
  if (subEl) subEl.textContent = `${idea.author} • ${idea.source || 'Causal System Architecture'}`;

  const contentEl = document.getElementById("diagram-fullscreen-content");
  if (contentEl) {
    contentEl.innerHTML = "";
    diagramFullscreenZoom = 1.0;
    contentEl.style.transform = "scale(1)";
    const zoomLvl = document.getElementById("diagram-fullscreen-zoom-level");
    if (zoomLvl) zoomLvl.textContent = "100%";

    const diagType = window.state.diagramType || 'graph';
    if (diagType === 'stepped') {
      contentEl.innerHTML = `<div class="bg-white rounded-2xl p-6 sm:p-8 shadow-2xl max-w-2xl w-full text-slate-900 border border-slate-200 my-auto text-left">${renderStyledStepFlow(idea)}</div>`;
      if (window.lucide) lucide.createIcons();
    } else {
      renderIdeaVisualDiagram(idea, 'diagram-fullscreen-content');
    }
  }

  modal.classList.remove("hidden");
}

function closeDiagramFullscreenModal() {
  const modal = document.getElementById("diagram-fullscreen-modal");
  if (modal) modal.classList.add("hidden");
}

function zoomFullscreenDiagram(delta) {
  const contentEl = document.getElementById("diagram-fullscreen-content");
  const zoomLvl = document.getElementById("diagram-fullscreen-zoom-level");
  if (!contentEl) return;

  if (delta === 0) {
    diagramFullscreenZoom = 1.0;
  } else {
    diagramFullscreenZoom = Math.max(0.4, Math.min(3.0, parseFloat((diagramFullscreenZoom + delta).toFixed(2))));
  }

  contentEl.style.transform = `scale(${diagramFullscreenZoom})`;
  if (zoomLvl) zoomLvl.textContent = `${Math.round(diagramFullscreenZoom * 100)}%`;
}

// 4. Keyboard Shortcuts Modal
function openKeyboardShortcutsModal() {
  const modal = document.getElementById("keyboard-shortcuts-modal");
  if (modal) modal.classList.remove("hidden");
}

function closeKeyboardShortcutsModal() {
  const modal = document.getElementById("keyboard-shortcuts-modal");
  if (modal) modal.classList.add("hidden");
}

// 5. Touch Swipe Navigation Gestures
function initTouchSwipe() {
  const card = document.getElementById("stitch-hero-card");
  if (!card) return;
  let startX = 0;
  let startY = 0;

  card.addEventListener("touchstart", (e) => {
    if (!e.touches || e.touches.length !== 1) return;
    startX = e.touches[0].clientX;
    startY = e.touches[0].clientY;
  }, { passive: true });

  card.addEventListener("touchend", (e) => {
    if (!e.changedTouches || e.changedTouches.length !== 1) return;
    const deltaX = e.changedTouches[0].clientX - startX;
    const deltaY = e.changedTouches[0].clientY - startY;

    if (Math.abs(deltaX) > 60 && Math.abs(deltaX) > 1.5 * Math.abs(deltaY)) {
      if (deltaX < 0) {
        nextCard();
      } else {
        prevCard();
      }
    }
  }, { passive: true });
}

// 6. Gamification Confetti Celebration
function triggerCelebrationConfetti() {
  const existing = document.querySelector(".confetti-container");
  if (existing) existing.remove();

  const container = document.createElement("div");
  container.className = "confetti-container";
  document.body.appendChild(container);
  const colors = ["#2563eb", "#f59e0b", "#10b981", "#8b5cf6", "#ec4899", "#06b6d4"];
  for (let i = 0; i < 40; i++) {
    const p = document.createElement("div");
    p.className = "confetti-particle";
    p.style.left = Math.random() * 100 + "vw";
    p.style.backgroundColor = colors[Math.floor(Math.random() * colors.length)];
    p.style.animationDuration = (Math.random() * 1.5 + 1.2) + "s";
    p.style.animationDelay = (Math.random() * 0.3) + "s";
    p.style.width = (Math.random() * 8 + 6) + "px";
    p.style.height = (Math.random() * 8 + 6) + "px";
    p.style.transform = `rotate(${Math.random() * 360}deg)`;
    container.appendChild(p);
  }
  setTimeout(() => {
    container.remove();
  }, 2600);
}

// Global window registrations
window.setReadingLevel = setReadingLevel;
window.getIdeaText = getIdeaText;
window.dismissCloudAutomationBanner = dismissCloudAutomationBanner;
window.dismissOnboardingBanner = dismissOnboardingBanner;
window.toggleOnboardingBanner = toggleOnboardingBanner;
window.checkOnboardingStatus = checkOnboardingStatus;
window.toggleCardAccordion = toggleCardAccordion;
window.toggleAllCardAccordions = toggleAllCardAccordions;
window.openDiagramFullscreenModal = openDiagramFullscreenModal;
window.closeDiagramFullscreenModal = closeDiagramFullscreenModal;
window.zoomFullscreenDiagram = zoomFullscreenDiagram;
window.openKeyboardShortcutsModal = openKeyboardShortcutsModal;
window.closeKeyboardShortcutsModal = closeKeyboardShortcutsModal;
window.initTouchSwipe = initTouchSwipe;
window.triggerCelebrationConfetti = triggerCelebrationConfetti;
window.highlightSearchMatch = highlightSearchMatch;

