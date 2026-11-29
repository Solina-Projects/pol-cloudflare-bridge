/**
 * Pol Studio v1.0.9 — Complete 544+ Offline Skills Vault (3,906 Refs), Real Canvas WebM/PNG Export,
 * Dual Split-Tunnel, Inline Muse Browser & Live Interactive Artifacts Studio
 * - Completely stripped Arena 2-model comparison UI/hooks.
 * - Minimalist Sidebar: ONLY ONE native item ("استودیو پل" / "Pol Studio") under Customizations!
 * - Zero extra buttons in the bottom composer bar.
 * - Inline scrollable Muse-style Browser Cards + Live Interactive Studio Artifact Cards with 1-tap PNG & WebM Video Recording.
 * - Complete Offline Skills Vault tab (544+ unabridged SKILL.md + 3,906 reference/shader/playbook files across 20 complete packs + full-folder GitHub installer).
 */
(function () {
  'use strict';
  if (window.__polStudioInstalled) return;
  window.__polStudioInstalled = true;

  const BOOT = window.__POL_STUDIO_BOOT__ || {};
  const TOKEN = String(BOOT.token || '');
  try { delete window.__POL_STUDIO_BOOT__; } catch (_) {}

  const native = () => window.PolStudioNative || null;

  function callNative(method, ...args) {
    const nb = native();
    if (!nb || typeof nb[method] !== 'function') {
      return { ok: false, error: 'PolStudioNative bridge unavailable' };
    }
    try {
      const raw = nb[method](TOKEN, ...args);
      return typeof raw === 'string' ? JSON.parse(raw) : raw;
    } catch (e) {
      return { ok: false, error: e && e.message ? e.message : String(e) };
    }
  }

  function callNativeAsync(startMethod, ...args) {
    return new Promise((resolve) => {
      const init = callNative(startMethod, ...args);
      if (!init || !init.ok || !init.jobId) {
        return resolve(init || { ok: false, error: 'failed to start job' });
      }
      const jobId = init.jobId;
      const started = Date.now();
      const timer = setInterval(() => {
        if (Date.now() - started > 180000) {
          clearInterval(timer);
          return resolve({ ok: false, error: 'زمان عملیات به پایان رسید (Timeout)' });
        }
        const st = callNative('pollJob', jobId);
        if (!st || !st.ok) {
          clearInterval(timer);
          return resolve(st || { ok: false, error: 'job error' });
        }
        if (st.done) {
          clearInterval(timer);
          return resolve(st.result || { ok: false, error: 'empty result' });
        }
      }, 300);
    });
  }

  Object.defineProperty(window, '__polStudioClient', {
    value: Object.freeze({
      exportBegin: (name, mime) => callNative('exportBegin', name, mime),
      exportChunk: (sid, b64) => callNative('exportChunk', sid, b64),
      exportFinish: (sid) => callNative('exportFinish', sid),
      exportAbort: (sid) => callNative('exportAbort', sid)
    }),
    writable: false,
    configurable: false
  });

  // Secure postMessage bridge for sandboxed Live Studio Artifact iframes (/libs/pol-bridge.js)
  let _activeRecBtn = null;
  window.addEventListener('message', (ev) => {
    const msg = ev && ev.data;
    if (!msg || typeof msg !== 'object') return;
    if (msg.__polArtifactToast && typeof msg.text === 'string') {
      toast(msg.text);
      return;
    }
    if (msg.__polArtifactRecState) {
      const rec = !!msg.recording;
      if (_activeRecBtn && _activeRecBtn.isConnected) {
        _activeRecBtn.classList.toggle('rec', rec);
        _activeRecBtn.textContent = rec ? '⏹' : '🎬';
        _activeRecBtn.title = rec ? 'توقف و ذخیره ویدئو WebM' : 'ضبط ویدئو WebM';
      }
      if (rec) { haptic(18); toast('🔴 ضبط ویدئو WebM شروع شد — دوباره بزنید تا ذخیره شود'); }
      return;
    }
    if (msg.__polArtifactCopy && typeof msg.text === 'string') {
      copyText(msg.text, '📋 کپی شد!');
      haptic(12);
      return;
    }
    if (msg.__polArtifactDownload && typeof msg.base64 === 'string') {
      const filename = String(msg.filename || 'pol-export.bin');
      const mime = String(msg.mime || 'application/octet-stream');
      const b64 = msg.base64;
      try {
        const init = callNative('exportBegin', filename, mime);
        if (!init || !init.ok || !init.sessionId) {
          toast('خطا در ذخیره فایل: ' + (init && init.error || 'unknown'));
          return;
        }
        const sid = init.sessionId;
        const CHUNK = 180000; // multiple of 4 for clean base64 chunks
        for (let i = 0; i < b64.length; i += CHUNK) {
          const part = b64.slice(i, i + CHUNK);
          const cr = callNative('exportChunk', sid, part);
          if (!cr || !cr.ok) {
            callNative('exportAbort', sid);
            toast('خطا هنگام نوشتن فایل');
            return;
          }
        }
        const fin = callNative('exportFinish', sid);
        if (fin && fin.ok) {
          haptic(20);
          toast('✓ ذخیره شد در Downloads: ' + (fin.filename || filename));
        } else {
          toast('خطا در اتمام ذخیره فایل');
        }
      } catch (e) {
        toast('خطا در ذخیره: ' + (e && e.message || e));
      }
    }
  });

  const PREFS_KEY = 'pol_v108_prefs';
  function loadPrefs() {
    try {
      return Object.assign({ theme: 'native', haptics: true }, JSON.parse(localStorage.getItem(PREFS_KEY) || localStorage.getItem('pol_v105_prefs') || '{}'));
    } catch (_) {
      return { theme: 'native', haptics: true };
    }
  }
  function savePrefs(p) {
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(p)); } catch (_) {}
  }

  const STATE = {
    open: false,
    studioTab: 'api', // api | skills | mcp | stage | settings
    prefs: loadPrefs(),
    vault: null,
    allModels: [],
    mcpConfig: null,
    doctor: null,
    workspace: [],
    stageUrl: BOOT.stageUrl || '',
    splitTunnelActive: false,
    snapshots: [],
    telemetry: null,
    mission: null,
    missionStartedAt: 0,
    warExpanded: false,
    lastMissionPhase: '',
    // Inline Muse-style Browser & Live Interactive Artifact cards
    browserState: null,
    browserDismissedAt: 0,
    browserCardEl: null,
    browserCardTurn: null,
    browserCardCascadeId: null,
    browserLastSeenAt: 0,
    browserChatBaselineAt: 0,
    lastCascadeId: null,
    inlineEvent: null,
    inlineEventDismissedSeq: 0,
    inlineEventRenderedSeq: 0,
    // Skills Vault state (v1.0.9 — 544+ unabridged offline skills + 3,906 references)
    skillsData: null,
    skillCategory: 'all',
    skillPack: 'all',
    skillLocalQuery: '',
    skillPageLimit: 40,
    skillQuery: '',
    skillSearchBusy: false,
    skillOnlineResults: null,
    skillInstallBusy: '',
    skillPreview: null,
    skillRefPreview: null,
    // Optional keys (OpenRouter / TranscriptAPI)
    optionalKeys: { openrouterKey: '', transcriptApiKey: '' },
    // Settings / Archive data
    watchers: [],
    deliverables: [],
    offlineModels: [],
    editingProviderId: null,
    activeMcpLog: '',
    activeMcpTestRes: null,
    qaResult: null,
    watcherBusyId: null
  };

  const PROVIDER_PRESETS = [
    { key: 'codex_relay', label: 'Codex / Astara / Fable Relay', protocol: 'auto', baseUrl: 'https://codex-relay.codes/v1', routeMode: 'direct', sampleModels: ['gpt-astara', 'claude-fable-2'] },
    { key: 'openai', label: 'OpenAI API (Chat / Responses)', protocol: 'openai_chat', baseUrl: 'https://api.openai.com/v1', routeMode: 'bridge_wss', sampleModels: ['gpt-5', 'gpt-4.1', 'o3'] },
    { key: 'anthropic', label: 'Anthropic Native (/v1/messages + Cache)', protocol: 'anthropic', baseUrl: 'https://api.anthropic.com/v1', routeMode: 'bridge_wss', sampleModels: ['claude-sonnet-4-5', 'claude-opus-4-1'] },
    { key: 'openrouter', label: 'OpenRouter (All Models)', protocol: 'openai_chat', baseUrl: 'https://openrouter.ai/api/v1', routeMode: 'direct', sampleModels: ['anthropic/claude-sonnet-4', 'deepseek/deepseek-r1'] },
    { key: 'deepseek', label: 'DeepSeek (Chat & Reasoner)', protocol: 'openai_chat', baseUrl: 'https://api.deepseek.com/v1', routeMode: 'direct', sampleModels: ['deepseek-reasoner', 'deepseek-chat'] },
    { key: 'gemini_api', label: 'Google Gemini API Key (Native)', protocol: 'gemini_native', baseUrl: 'https://generativelanguage.googleapis.com', routeMode: 'bridge_wss', sampleModels: ['gemini-2.5-pro', 'gemini-2.5-flash'] },
    { key: 'ollama', label: 'Local / LAN (Ollama / vLLM / LM Studio)', protocol: 'openai_chat', baseUrl: 'http://127.0.0.1:11434/v1', routeMode: 'local', allowLocal: true, sampleModels: ['qwen2.5-coder:14b'] },
    { key: 'custom', label: 'Custom Endpoint (دلخواه)', protocol: 'auto', baseUrl: 'https://', routeMode: 'direct', sampleModels: [] }
  ];

  const SKILL_CATEGORIES = [
    { id: 'all', label: 'همه' },
    { id: '3d', label: '🧊 ۳بعدی و بازی' },
    { id: 'design', label: '🎨 طراحی و UI' },
    { id: 'creative', label: '🎬 انیمیشن و آیکون' },
    { id: 'education', label: '📚 آموزش تعاملی' },
    { id: 'social', label: '📱 مارکتینگ و سوشال' },
    { id: 'engineering', label: '⚙️ مهندسی و نمودار' },
    { id: 'security', label: '🛡️ امنیت و APK' },
    { id: 'research', label: '🔬 تحقیق و دانش' },
    { id: 'science', label: '🧬 علمی و آزمایشگاهی' },
    { id: 'interactive', label: '📊 چارت و فیزیک' },
    { id: 'installed', label: '⭐ نصب‌شده' }
  ];

  const ARTIFACT_BADGES = {
    threejs: '🧊 3D Studio',
    game: '🎮 بازی زنده',
    canvas_film: '🎨 انیمیشن دستی',
    audio: '🎵 استودیو صدا',
    papermorph: '📚 کتاب تعاملی',
    archify: '📐 نمودار و اطلس',
    chart: '📊 نمودار زنده',
    physics: '⚡ شبیه‌ساز فیزیک',
    coupons: '🎟 کدهای تخفیف',
    products: '🛍 مقایسه محصولات',
    html: '✨ اپلیکیشن زنده'
  };

  function isFa() {
    try { return (localStorage.getItem('pol-ag-language') || 'fa') !== 'en'; } catch (_) { return true; }
  }

  function haptic(ms) {
    if (!STATE.prefs.haptics) return;
    try { if (navigator.vibrate) navigator.vibrate(ms || 14); } catch (_) {}
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function fmtSize(b) {
    b = Number(b || 0);
    if (b < 1024) return b + ' B';
    if (b < 1048576) return (b / 1024).toFixed(1) + ' KB';
    if (b < 1073741824) return (b / 1048576).toFixed(1) + ' MB';
    return (b / 1073741824).toFixed(2) + ' GB';
  }

  function fmtRelTime(ts) {
    if (!ts) return '—';
    const sec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (sec < 60) return sec + ' ثانیه پیش';
    if (sec < 3600) return Math.floor(sec / 60) + ' دقیقه پیش';
    if (sec < 86400) return Math.floor(sec / 3600) + ' ساعت پیش';
    return new Date(ts).toLocaleDateString();
  }

  function copyText(txt, okMsg) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(() => toast(okMsg || '✓ کپی شد')).catch(() => fallbackCopy(txt, okMsg));
      } else fallbackCopy(txt, okMsg);
    } catch (_) { fallbackCopy(txt, okMsg); }
  }

  function fallbackCopy(txt, okMsg) {
    const ta = document.createElement('textarea');
    ta.value = txt;
    ta.style.cssText = 'position:fixed;left:-9999px;top:0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); toast(okMsg || '✓ کپی شد'); } catch (_) {}
    ta.remove();
  }

  function toast(msg) {
    const t = document.getElementById('pol-st-toast');
    if (t) {
      t.textContent = msg;
      t.classList.add('show');
      clearTimeout(toast._tm);
      toast._tm = setTimeout(() => t.classList.remove('show'), 3200);
    }
  }

  function setLangBtnHidden(hidden) {
    const lb = document.querySelector('[data-pol-lang]');
    if (!lb) return;
    lb.style.visibility = hidden ? 'hidden' : '';
    lb.style.pointerEvents = hidden ? 'none' : '';
  }

  function refreshModelsOnly() {
    const am = callNative('listAllModels');
    if (am && am.ok) STATE.allModels = am.models || [];
  }

  function loadSkillsData() {
    const cat = STATE.skillCategory === 'all' ? '' : STATE.skillCategory;
    const pack = STATE.skillPack === 'all' ? '' : STATE.skillPack;
    const q = (STATE.skillLocalQuery || '').trim();
    const sk = callNative('listSkillsFiltered', cat, pack, q, STATE.skillPageLimit || 40, 0);
    if (sk && sk.ok) STATE.skillsData = sk;
  }

  function loadAll() {
    const v = callNative('getVault');
    if (v && v.ok) {
      STATE.vault = v;
      STATE.stageUrl = v.stageUrl || STATE.stageUrl;
      STATE.offlineModels = v.offlineModels || [];
      STATE.telemetry = v.telemetry || null;
      STATE.splitTunnelActive = !!v.splitTunnelActive;
    } else if (!STATE.vault) {
      STATE.vault = { providers: [], teams: [], mcpSecrets: {}, mcpProfiles: [], settings: {} };
    }
    refreshModelsOnly();
    loadSkillsData();
    const mc = callNative('getMcpConfig');
    if (mc && mc.ok) STATE.mcpConfig = mc.config || { mcpServers: {} };
    const ws = callNative('listWorkspace');
    if (ws && ws.ok) {
      STATE.workspace = ws.entries || [];
      STATE.stageUrl = ws.stageUrl || STATE.stageUrl;
    }
    const sn = callNative('listSnapshots', '');
    if (sn && sn.ok) STATE.snapshots = sn.snapshots || [];
    const dl = callNative('listDeliverables');
    if (dl && dl.ok) STATE.deliverables = dl.items || [];
    const wt = callNative('listWatchers');
    if (wt && wt.ok) STATE.watchers = wt.watchers || [];
    const ok = callNative('getOptionalKeys');
    if (ok && ok.ok) STATE.optionalKeys = { openrouterKey: ok.openrouterKey || '', transcriptApiKey: ok.transcriptApiKey || '' };
  }

  function saveVaultNow(msg) {
    if (!STATE.vault) return;
    const res = callNative('saveVault', JSON.stringify(STATE.vault));
    if (res && res.ok) {
      STATE.vault = Object.assign(STATE.vault, res);
      refreshModelsOnly();
      toast(msg || '✓ ذخیره و اعمال آنی شد!');
      renderBody();
    } else {
      toast('خطا در ذخیره: ' + (res && res.error || 'unknown'));
    }
  }

  // ==================== OLED & CYBER THEME ENGINE ====================

  function applyTheme(mode) {
    STATE.prefs.theme = mode || 'native';
    savePrefs(STATE.prefs);
    let el = document.getElementById('pol-theme-css');
    if (!el) {
      el = document.createElement('style');
      el.id = 'pol-theme-css';
      document.head.appendChild(el);
    }
    if (mode === 'oled') {
      el.textContent = `
        :root, .dark, [data-theme="dark"], html, body {
          --background: #000000 !important;
          --body-background: #000000 !important;
          --sidebar: #040406 !important;
          --sidebar-secondary: #10121a !important;
          --sidebar-muted: #0d0f16 !important;
          --card: #090a0f !important;
          --card-border: rgba(255,255,255,0.085) !important;
          --border: rgba(255,255,255,0.085) !important;
          --secondary: #11131b !important;
          --muted: #0d0f15 !important;
        }
        html, body { background: #000000 !important; }
        pre, pre code { direction: ltr !important; text-align: left !important; unicode-bidi: isolate; }
      `;
    } else if (mode === 'cyber') {
      el.textContent = `
        :root, .dark, [data-theme="dark"], html, body {
          --background: #060812 !important;
          --body-background: #060812 !important;
          --sidebar: #080b18 !important;
          --sidebar-secondary: #141a30 !important;
          --sidebar-muted: #101628 !important;
          --card: #0d1222 !important;
          --card-border: rgba(139,92,246,0.22) !important;
          --border: rgba(139,92,246,0.18) !important;
          --secondary: #13192e !important;
          --muted: #0f1526 !important;
        }
        html, body { background: #060812 !important; }
        pre, pre code { direction: ltr !important; text-align: left !important; unicode-bidi: isolate; }
      `;
    } else {
      el.textContent = `pre, pre code { direction: ltr !important; text-align: left !important; unicode-bidi: isolate; }`;
    }
  }

  // ==================== STYLES ====================

  function injectStyles() {
    if (document.getElementById('pol-studio-css')) return;
    const st = document.createElement('style');
    st.id = 'pol-studio-css';
    st.textContent = `
      .pol-native-sidebar-group{display:flex;flex-direction:column;gap:2px;width:100%}

      /* Muse-Style Inline Scrolling Browser, Live Artifact & Deliverable Cards (NEVER fixed!) */
      .pol-muse-wrap{position:relative;width:100%;max-width:460px;margin:10px 0 12px 0;box-sizing:border-box;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Tahoma,sans-serif}
      .pol-muse-card{background:#1b1c20;border:1px solid rgba(255,255,255,.08);border-radius:20px;padding:14px;color:#f3f4f6;display:flex;flex-direction:column;gap:11px;animation:polFadeUp .2s ease}
      .pol-muse-card.warn{border-color:rgba(245,158,11,.5)}
      .pol-muse-card.art{border-color:rgba(99,102,241,.28);padding:11px;gap:9px}
      .pol-muse-head{display:flex;align-items:center;justify-content:space-between;gap:10px;direction:ltr}
      .pol-muse-left{display:flex;align-items:center;gap:11px;min-width:0;flex:1}
      .pol-muse-ico{width:42px;height:42px;border-radius:999px;background:rgba(37,99,235,.22);color:#3b82f6;display:flex;align-items:center;justify-content:center;flex-shrink:0;transition:background .2s,color .2s}
      .pol-muse-ico.warn{background:rgba(245,158,11,.22);color:#fbbf24}
      .pol-muse-ico.ok{background:rgba(16,185,129,.2);color:#34d399}
      .pol-muse-titles{display:flex;flex-direction:column;min-width:0;text-align:left;gap:1px}
      .pol-muse-t1{font-size:15.5px;font-weight:600;color:#f9fafb;line-height:1.25}
      .pol-muse-t2{font-size:13px;color:#9ca3af;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:255px;line-height:1.3}
      .pol-muse-x{width:26px;height:26px;border-radius:999px;border:0;background:transparent;color:#9ca3af;font-size:13px;cursor:pointer;flex-shrink:0;display:flex;align-items:center;justify-content:center}
      .pol-muse-x:active{background:rgba(255,255,255,.1);color:#f9fafb}
      .pol-muse-shot{width:100%;aspect-ratio:16/10;max-height:220px;border-radius:14px;overflow:hidden;background:#101114;border:1px solid rgba(255,255,255,.06);display:flex;align-items:center;justify-content:center;cursor:pointer}
      .pol-muse-shot img{width:100%;height:100%;object-fit:cover;object-position:top center;display:block}
      .pol-muse-open{width:100%;padding:11px 16px;border-radius:12px;border:0;background:#2c2d32;color:#f9fafb;font:600 14.5px/1.15 -apple-system,BlinkMacSystemFont,'Segoe UI',Tahoma,sans-serif;cursor:pointer;transition:background .15s;text-align:center}
      .pol-muse-open:active{background:#3a3c42}
      .pol-muse-open.warn{background:#b45309;color:#fffbeb}
      .pol-muse-open.pri{background:#2563eb;color:#fff}

      /* Live Interactive Studio Artifact iframe stage inside chat */
      .pol-art-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;direction:rtl}
      .pol-art-meta{display:flex;align-items:center;gap:7px;min-width:0;flex:1}
      .pol-art-pill{font-size:11px;font-weight:700;padding:3px 9px;border-radius:999px;background:rgba(99,102,241,.2);color:#c7d2fe;border:1px solid rgba(129,140,248,.35);white-space:nowrap}
      .pol-art-title{font-size:13.5px;font-weight:700;color:#f8fafc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .pol-art-acts{display:flex;align-items:center;gap:4px;flex-shrink:0}
      .pol-art-icb{width:28px;height:28px;border-radius:9px;border:1px solid rgba(255,255,255,.1);background:#25272e;color:#e5e7eb;font-size:13px;cursor:pointer;display:flex;align-items:center;justify-content:center}
      .pol-art-icb:active{background:#374151}
      .pol-art-icb.rec{background:#991b1b;border-color:#ef4444;color:#fff;animation:polPulse 1s infinite}
      .pol-art-frame-wrap{width:100%;border-radius:14px;overflow:hidden;background:#0a0d16;border:1px solid rgba(255,255,255,.08)}
      .pol-art-frame{width:100%;border:0;display:block;background:#0a0d16}
      /* Pol 1.1.0 Flagship UI Polish */
      [data-pol-lang]{display:none!important;pointer-events:none!important}
      .pol-art-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;direction:rtl;min-height:36px;flex-wrap:nowrap}
      .pol-art-meta{display:flex;align-items:center;gap:6px;min-width:0;flex:1;overflow:hidden}
      .pol-art-pill{font-size:10.5px;font-weight:700;padding:2px 8px;border-radius:999px;background:rgba(99,102,241,.16);color:#c7d2fe;border:1px solid rgba(129,140,248,.3);white-space:nowrap;flex-shrink:0}
      .pol-art-title{font-size:13px;font-weight:700;color:#f8fafc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;flex:1}
      .pol-art-acts{display:flex;align-items:center;gap:4px;flex-shrink:0;direction:ltr}
      .pol-art-icb{width:28px;height:28px;border-radius:9px;border:1px solid rgba(255,255,255,.09);background:rgba(255,255,255,.05);color:#cbd5e1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;padding:0;transition:background .15s,color .15s,border-color .15s}
      .pol-art-icb svg{width:15px;height:15px;stroke:currentColor;fill:none;stroke-width:1.85;stroke-linecap:round;stroke-linejoin:round;display:block}
      .pol-art-icb:active{background:rgba(255,255,255,.15);color:#fff}
      .pol-art-icb.on{background:rgba(59,130,246,.22);border-color:rgba(96,165,250,.55);color:#93c5fd}
      .pol-art-icb.rec{background:#991b1b;border-color:#ef4444;color:#fff;animation:polPulse 1s infinite}
      .pol-art-frame-wrap.locked{touch-action:none;overscroll-behavior:contain}
      .pol-art-resizer{height:16px;display:flex;align-items:center;justify-content:center;cursor:ns-resize;touch-action:none;margin-top:2px;user-select:none}
      .pol-art-resizer::after{content:'';width:40px;height:4px;border-radius:999px;background:rgba(255,255,255,.18);transition:background .15s,width .15s}
      .pol-art-resizer:active::after{background:#60a5fa;width:64px}
      #pol-stage-fs .ps-top{flex-wrap:nowrap!important;gap:8px!important;padding:8px 10px!important;min-height:48px}
      #pol-stage-fs #pfs-title{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13.5px!important}
      #pol-stage-fs .ps-row{flex-shrink:0;gap:5px!important;flex-wrap:nowrap!important;direction:ltr}
      .pol-hydrate-card{margin:10px 0;padding:11px 13px;border-radius:16px;background:linear-gradient(135deg,rgba(30,36,52,.92),rgba(17,20,30,.96));border:1px solid rgba(129,140,248,.28);display:flex;align-items:center;justify-content:space-between;gap:10px;direction:rtl;box-shadow:0 6px 20px rgba(0,0,0,.28)}
      .pol-hydrate-info{min-width:0;flex:1;display:flex;flex-direction:column;gap:2px}
      .pol-hydrate-name{font-size:13px;font-weight:700;color:#f8fafc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .pol-hydrate-sub{font-size:11px;color:#94a3b8}
      .pol-hydrate-btns{display:flex;align-items:center;gap:6px;flex-shrink:0}
      .pol-cr-grid{display:grid;grid-template-columns:1fr;gap:10px;margin-top:10px}
      .pol-cr-card{background:#121520;border:1px solid rgba(255,255,255,.09);border-radius:16px;padding:12px 13px;display:flex;flex-direction:column;gap:9px;direction:rtl}
      .pol-cr-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
      .pol-cr-title{font-size:13.5px;font-weight:700;color:#f8fafc;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;min-width:0}
      .pol-cr-meta{font-size:11.5px;color:#94a3b8;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
      .pol-cr-acts{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
      /* === Pol 1.1.1 Ultra-Sleek Liquid Obsidian & Youthful Vibe Aesthetic === */
      @keyframes polAuroraGlow{0%,100%{opacity:.78;transform:scale(1)}50%{opacity:1;transform:scale(1.04)}}
      @keyframes polCardIn{from{opacity:0;transform:translateY(10px) scale(.985)}to{opacity:1;transform:none}}
      @keyframes polLiveDot{0%,100%{box-shadow:0 0 0 0 rgba(52,211,153,.55)}60%{box-shadow:0 0 0 6px rgba(52,211,153,0)}}
      #pol-st-modal{background:radial-gradient(120% 55% at 15% -10%,rgba(99,102,241,.22),transparent 55%),radial-gradient(100% 45% at 90% 0%,rgba(236,72,153,.14),transparent 52%),rgba(7,9,15,.95)!important;backdrop-filter:blur(28px) saturate(185%)!important;-webkit-backdrop-filter:blur(28px) saturate(185%)!important}
      #pol-st-modal .ps-top{background:rgba(12,15,24,.78)!important;backdrop-filter:blur(20px)!important;border-bottom:1px solid rgba(255,255,255,.08)!important}
      #pol-st-modal .ps-badge{background:linear-gradient(135deg,#6366f1,#a855f7,#ec4899)!important;color:#fff!important;border:0!important;box-shadow:0 4px 14px rgba(139,92,246,.38)!important;font-weight:800!important;letter-spacing:.02em}
      #pol-st-modal .ps-tabs{background:rgba(10,13,21,.68)!important;border-bottom:1px solid rgba(255,255,255,.06)!important;gap:6px!important;padding:8px 10px!important}
      #pol-st-modal .ps-tab{border-radius:999px!important;border:1px solid rgba(255,255,255,.07)!important;background:rgba(255,255,255,.03)!important;color:#94a3b8!important;transition:all .22s cubic-bezier(.22,1,.36,1)!important}
      #pol-st-modal .ps-tab.on{background:linear-gradient(135deg,rgba(99,102,241,.92),rgba(168,85,247,.92))!important;color:#fff!important;border-color:rgba(255,255,255,.22)!important;box-shadow:0 6px 18px rgba(124,58,237,.36)!important;transform:translateY(-1px)}
      #pol-st-modal .ps-card{background:linear-gradient(180deg,rgba(255,255,255,.045),rgba(255,255,255,.018))!important;border:1px solid rgba(255,255,255,.09)!important;border-radius:20px!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.09),0 12px 32px rgba(0,0,0,.32)!important;animation:polCardIn .26s cubic-bezier(.22,1,.36,1)}
      #pol-st-modal .ps-card.glow{background:radial-gradient(120% 90% at 100% 0%,rgba(139,92,246,.16),transparent 60%),radial-gradient(90% 80% at 0% 100%,rgba(6,182,212,.12),transparent 58%),rgba(14,18,29,.86)!important;border-color:rgba(139,92,246,.32)!important}
      #pol-st-modal .ps-stat{background:rgba(255,255,255,.035)!important;border:1px solid rgba(255,255,255,.08)!important;border-radius:14px!important}
      #pol-st-modal .ps-stat b{background:linear-gradient(135deg,#fff,#c4b5fd,#67e8f9);-webkit-background-clip:text;background-clip:text;color:transparent!important}
      #pol-st-modal .ps-btn{border-radius:12px!important;transition:transform .16s cubic-bezier(.22,1,.36,1),background .16s,box-shadow .16s!important}
      #pol-st-modal .ps-btn:active{transform:scale(.95)!important}
      #pol-st-modal .ps-btn.pri{background:linear-gradient(135deg,#6366f1,#8b5cf6)!important;border:1px solid rgba(255,255,255,.16)!important;box-shadow:0 4px 14px rgba(99,102,241,.35)!important}
      #pol-st-modal .ps-btn.ok{background:linear-gradient(135deg,#059669,#10b981)!important;border:1px solid rgba(255,255,255,.16)!important}
      .pol-muse-card.art{background:linear-gradient(180deg,rgba(20,24,36,.94),rgba(11,14,22,.97))!important;border:1px solid rgba(148,163,184,.18)!important;border-radius:20px!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.1),0 14px 36px rgba(0,0,0,.44)!important;padding:10px 10px 4px!important;animation:polCardIn .28s cubic-bezier(.22,1,.36,1)}
      .pol-art-live-dot{width:7px;height:7px;border-radius:999px;background:#34d399;flex-shrink:0;animation:polLiveDot 2.2s infinite}
      .pol-art-pill{background:linear-gradient(135deg,rgba(99,102,241,.22),rgba(168,85,247,.2))!important;color:#e0e7ff!important;border:1px solid rgba(165,180,252,.28)!important}
      .pol-art-icb{border-radius:10px!important;transition:transform .15s cubic-bezier(.22,1,.36,1),background .15s,color .15s!important}
      .pol-art-icb:active{transform:scale(.9)!important}
      .pol-art-frame-wrap{border-radius:15px!important;border:1px solid rgba(255,255,255,.09)!important;box-shadow:0 6px 22px rgba(0,0,0,.35)}
      .pol-hydrate-card{background:radial-gradient(100% 120% at 100% 0%,rgba(99,102,241,.2),transparent 60%),rgba(14,18,28,.94)!important;border:1px solid rgba(139,92,246,.3)!important;border-radius:18px!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.09),0 10px 28px rgba(0,0,0,.34)!important}
      .pol-vibe-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:9px;margin-top:10px}
      .pol-vibe-tile{position:relative;overflow:hidden;text-align:right;direction:rtl;padding:12px 12px 11px;border-radius:16px;border:1px solid rgba(255,255,255,.11);background:linear-gradient(145deg,rgba(255,255,255,.06),rgba(255,255,255,.018));color:#f8fafc;cursor:pointer;display:flex;flex-direction:column;gap:4px;transition:transform .18s cubic-bezier(.22,1,.36,1),border-color .18s}
      .pol-vibe-tile:active{transform:scale(.96);border-color:rgba(167,139,250,.55)}
      .pol-vibe-tile::before{content:'';position:absolute;inset:0;opacity:.22;pointer-events:none;background:var(--vg,linear-gradient(135deg,#6366f1,#ec4899))}
      .pol-vibe-ico{font-size:19px;line-height:1;position:relative}
      .pol-vibe-t{font-size:12.5px;font-weight:800;color:#fff;position:relative;line-height:1.35}
      .pol-vibe-s{font-size:10.5px;color:#cbd5e1;opacity:.88;position:relative;line-height:1.35}
      .pol-cr-card{background:linear-gradient(180deg,rgba(255,255,255,.04),rgba(255,255,255,.015))!important;border:1px solid rgba(255,255,255,.09)!important;border-radius:18px!important;box-shadow:inset 0 1px 0 rgba(255,255,255,.08)}


      .ps-pack-strip{display:flex;gap:6px;overflow-x:auto;padding:2px 0 6px;scrollbar-width:none}
      .ps-pack-strip::-webkit-scrollbar{display:none}
      .ps-pack-pill{padding:5px 11px;border-radius:999px;border:1px solid rgba(255,255,255,.09);background:#0c1120;color:#cbd5e1;font-size:11.5px;font-weight:600;white-space:nowrap;cursor:pointer;display:inline-flex;align-items:center;gap:5px}
      .ps-pack-pill.on{background:linear-gradient(135deg,#7c3aed,#2563eb);border-color:transparent;color:#fff}
      .ps-pack-pill b{font-size:10.5px;opacity:.85}
      .ps-ref-list{display:flex;gap:5px;flex-wrap:wrap;max-height:140px;overflow:auto;padding:2px 0}
      .ps-ref-pill{font-size:11px;padding:4px 9px;border-radius:8px;background:#111827;border:1px solid rgba(99,102,241,.28);color:#c7d2fe;cursor:pointer;font-family:ui-monospace,monospace;direction:ltr}
      .ps-ref-pill.on{background:#4f46e5;color:#fff;border-color:#818cf8}

      /* War Room Dynamic Island (Auto-Team only) */
      #pol-war-island{position:fixed;top:54px;left:50%;transform:translateX(-50%);z-index:2147483644;display:none;flex-direction:column;gap:8px;width:min(94vw,430px);background:rgba(9,11,18,.94);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);border:1px solid rgba(139,92,246,.52);border-radius:20px;padding:10px 14px;color:#f8fafc;font:500 12px/1.4 system-ui,sans-serif;box-shadow:0 14px 44px rgba(0,0,0,.65);direction:rtl}
      #pol-war-island.show{display:flex}
      .pwi-head{display:flex;align-items:center;justify-content:space-between;gap:8px;cursor:pointer}
      .pwi-dot{width:9px;height:9px;border-radius:99px;background:#8b5cf6;box-shadow:0 0 10px #8b5cf6;flex-shrink:0;animation:polPulse 1.4s infinite}
      .pwi-dot.builder{background:#06b6d4;box-shadow:0 0 10px #06b6d4}
      .pwi-dot.verifier{background:#10b981;box-shadow:0 0 10px #10b981}
      .pwi-dot.paused{background:#f59e0b;box-shadow:0 0 10px #f59e0b;animation:none}
      .pwi-steps{display:flex;gap:5px;flex-wrap:wrap}
      .pwi-step{padding:3px 9px;border-radius:99px;font-size:11px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.09);color:#94a3b8}
      .pwi-step.on{background:rgba(139,92,246,.24);border-color:rgba(167,139,250,.5);color:#fff;font-weight:700}
      .pwi-step.done{background:rgba(16,185,129,.18);border-color:rgba(16,185,129,.4);color:#6ee7b7}
      .pwi-steer{display:flex;gap:6px;align-items:center}
      .pwi-steer input{flex:1;background:#05070c;border:1px solid rgba(148,163,184,.25);border-radius:10px;padding:7px 10px;color:#fff;font-size:12px}

      @keyframes polPulse{0%,100%{transform:scale(1);opacity:1}50%{transform:scale(1.35);opacity:.65}}
      @keyframes polFadeUp{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:translateY(0)}}

      /* Settings Modal (Pol Studio) */
      #pol-st-modal{position:fixed;inset:0;z-index:2147483647;display:none;background:rgba(3,5,10,.9);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Tahoma,sans-serif;direction:rtl}
      #pol-st-modal.open{display:flex;flex-direction:column}
      .ps-top{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px;background:#090b12;border-bottom:1px solid rgba(255,255,255,.09)}
      .ps-title{font-weight:800;font-size:14.5px;display:flex;align-items:center;gap:8px;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .ps-badge{font-size:10px;padding:2px 8px;border-radius:999px;background:rgba(139,92,246,.22);color:#ddd6fe;border:1px solid rgba(139,92,246,.38);flex-shrink:0}
      .ps-tabs{display:flex;gap:6px;padding:8px 12px;background:#07090f;border-bottom:1px solid rgba(255,255,255,.07);overflow-x:auto;scrollbar-width:none}
      .ps-tabs::-webkit-scrollbar{display:none}
      .ps-tab{padding:7px 13px;border-radius:999px;border:1px solid rgba(255,255,255,.09);background:#0f1320;color:#94a3b8;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap}
      .ps-tab.on{background:linear-gradient(135deg,#7c3aed,#2563eb);border-color:transparent;color:#fff}
      .ps-body{flex:1;overflow:auto;padding:12px;display:flex;flex-direction:column;gap:12px;background:#05070c}
      .ps-card{background:#0c0f19;border:1px solid rgba(255,255,255,.09);border-radius:16px;padding:14px;display:flex;flex-direction:column;gap:10px}
      .ps-card.glow{border-color:rgba(139,92,246,.42);background:linear-gradient(180deg,rgba(139,92,246,.08),#0c0f19 55%)}
      .ps-card h3{margin:0;font-size:13.5px;color:#f8fafc;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
      .ps-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
      .ps-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px}
      .ps-in,.ps-sel,.ps-ta{width:100%;box-sizing:border-box;background:#05070c;border:1px solid rgba(148,163,184,.22);border-radius:11px;padding:9px 11px;color:#f8fafc;font-size:13px;outline:none}
      .ps-in.ltr,.ps-sel.ltr{direction:ltr;text-align:left}
      .ps-ta{min-height:80px;font-family:inherit;line-height:1.55}
      .ps-ta.mono{font-family:ui-monospace,monospace;font-size:12px;direction:ltr;text-align:left}
      .ps-lbl{font-size:11.5px;color:#94a3b8;margin-bottom:4px;display:block;font-weight:600}
      .ps-btn{padding:8px 13px;border-radius:11px;border:1px solid rgba(148,163,184,.22);background:#131829;color:#f1f5f9;font-size:12.5px;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px}
      .ps-btn:disabled{opacity:.5;cursor:not-allowed}
      .ps-btn.pri{background:linear-gradient(135deg,#7c3aed,#2563eb);border-color:transparent;color:#fff}
      .ps-btn.ok{background:#065f46;border-color:#10b981;color:#ecfdf5}
      .ps-btn.warn{background:#78350f;border-color:#f59e0b;color:#fef3c7}
      .ps-btn.err{background:#7f1d1d;border-color:#ef4444;color:#fee2e2}
      .ps-btn.sm{padding:5px 10px;font-size:11.5px;border-radius:9px}
      .ps-item{background:#070a12;border:1px solid rgba(255,255,255,.08);border-radius:13px;padding:11px;display:flex;flex-direction:column;gap:7px}
      .ps-chip{font-size:11px;padding:3px 9px;border-radius:999px;background:#151b2c;color:#cbd5e1;display:inline-flex;align-items:center;gap:4px;border:1px solid rgba(255,255,255,.06);cursor:default}
      .ps-chip.btn{cursor:pointer}
      .ps-chip.g{background:rgba(16,185,129,.16);color:#6ee7b7;border-color:rgba(16,185,129,.35)}
      .ps-chip.b{background:rgba(59,130,246,.18);color:#93c5fd;border-color:rgba(59,130,246,.35)}
      .ps-chip.p{background:rgba(139,92,246,.2);color:#ddd6fe;border-color:rgba(139,92,246,.4)}
      .ps-chip.r{background:rgba(239,68,68,.18);color:#fca5a5;border-color:rgba(239,68,68,.35)}
      .ps-pre{background:#03050a;border:1px solid rgba(255,255,255,.09);border-radius:11px;padding:10px;font:11.5px/1.55 ui-monospace,monospace;color:#cbd5e1;overflow:auto;max-height:260px;white-space:pre-wrap;direction:ltr;text-align:left;margin:0}
      .ps-stat{background:#070a12;border:1px solid rgba(255,255,255,.08);border-radius:13px;padding:10px;text-align:center}
      .ps-stat b{display:block;font-size:17px;color:#a78bfa}
      .ps-stat small{color:#94a3b8;font-size:11px}
      .ps-hint{font-size:12px;color:#94a3b8;line-height:1.65;margin:0}
      .ps-carousel-strip{display:flex;gap:8px;overflow-x:auto;padding-bottom:4px;scroll-snap-type:x mandatory}
      .ps-carousel-slide{flex:0 0 155px;scroll-snap-align:start;border-radius:11px;overflow:hidden;border:1px solid rgba(139,92,246,.35);background:#000}
      .ps-carousel-slide img{width:100%;height:auto;display:block}
      #pol-st-toast{position:fixed;bottom:22px;left:50%;transform:translateX(-50%) translateY(90px);z-index:2147483647;background:rgba(9,11,18,.96);border:1px solid rgba(139,92,246,.55);color:#f8fafc;padding:10px 18px;border-radius:14px;font-size:12.5px;font-weight:600;box-shadow:0 12px 34px rgba(0,0,0,.6);transition:transform .22s ease;pointer-events:none;max-width:90vw;text-align:center}
      #pol-st-toast.show{transform:translateX(-50%) translateY(0)}
      #pol-stage-fs{position:fixed;inset:0;z-index:2147483647;display:none;flex-direction:column;background:#020617}
      #pol-stage-fs.open{display:flex}
      #pol-stage-fs iframe{flex:1;border:0;width:100%;background:#090d16}
    `;
    document.head.appendChild(st);
  }

  // ==================== MINIMALIST SIDEBAR (ONLY 1 NATIVE ITEM!) ====================

  function findAnchorInContainer(container) {
    const children = Array.from(container.children).filter(ch => !ch.classList.contains('pol-native-sidebar-group'));
    for (const ch of children) {
      const href = ch.getAttribute && (ch.getAttribute('href') || '');
      const txt = (ch.textContent || '').trim();
      if (href.includes('/customizations') || txt === 'Customizations' || txt === 'شخصی‌سازی‌ها') return ch;
    }
    for (const ch of children) {
      if (ch.getAttribute && ch.getAttribute('data-testid') === 'automations-button') return ch;
    }
    return children.length ? children[children.length - 1] : null;
  }

  function cleanNativeClasses(anchor) {
    const raw = (anchor && typeof anchor.className === 'string') ? anchor.className : '';
    if (!raw) return 'flex items-center gap-2 px-2 py-1.5 rounded-lg text-sm';
    const cleaned = raw
      .replace(/\bbg-sidebar-secondary\b/g, 'bg-transparent')
      .replace(/\bbg-sidebar-muted\b/g, 'bg-transparent')
      .replace(/\bbg-card\b/g, 'bg-transparent')
      .replace(/\bborder\b/g, '')
      .replace(/\bborder-border\b/g, '')
      .trim();
    return cleaned.includes('bg-transparent') ? cleaned : (cleaned + ' bg-transparent hover:bg-sidebar-muted');
  }

  function mountSidebarItemAfter(anchor) {
    if (!anchor || !anchor.parentElement) return;
    const parent = anchor.parentElement;
    const fa = isFa();
    let group = parent.querySelector(':scope > .pol-native-sidebar-group');
    if (group && anchor.nextElementSibling === group) {
      if (group.dataset.lang !== (fa ? 'fa' : 'en')) {
        group.dataset.lang = fa ? 'fa' : 'en';
        const lbl = group.querySelector('.pol-sb-label');
        if (lbl) lbl.textContent = fa ? 'استودیو پل' : 'Pol Studio';
      }
      return;
    }
    if (group) { try { group.remove(); } catch (_) {} }

    group = document.createElement('div');
    group.className = 'pol-native-sidebar-group';
    group.setAttribute('data-pol-studio', '1');
    group.dataset.lang = fa ? 'fa' : 'en';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = cleanNativeClasses(anchor);
    btn.setAttribute('data-pol-studio', '1');
    btn.innerHTML = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0"><path d="M12 2v4m0 12v4M4.93 4.93l2.83 2.83m8.48 8.48 2.83 2.83M2 12h4m12 0h4M4.93 19.07l2.83-2.83m8.48-8.48 2.83-2.83"/><circle cx="12" cy="12" r="3"/></svg><span class="truncate pol-sb-label">${fa ? 'استودیو پل' : 'Pol Studio'}</span>`;
    btn.onclick = (e) => { e.preventDefault(); e.stopPropagation(); haptic(10); openStudio('api'); };
    group.appendChild(btn);
    anchor.insertAdjacentElement('afterend', group);
  }

  function ensureSidebarNav() {
    const containers = document.querySelectorAll('[data-testid="sidebar-navigation-items"]');
    if (containers.length > 0) {
      containers.forEach(c => { const a = findAnchorInContainer(c); if (a) mountSidebarItemAfter(a); });
      return;
    }
    const autoBtn = document.querySelector('[data-testid="automations-button"]');
    if (autoBtn && autoBtn.parentElement) {
      const a = findAnchorInContainer(autoBtn.parentElement) || autoBtn;
      mountSidebarItemAfter(a);
    }
  }

  function cleanLegacyElements() {
    document.querySelectorAll('.pol-tb-group, .pol-arena-bar, #pol-arena-stage, [data-pol-arena-item], #pol-st-pill, #pol-inline-dock').forEach(el => {
      try { el.remove(); } catch (_) {}
    });
  }

  // ==================== MUSE-STYLE INLINE SCROLLING BROWSER, ARTIFACT & DELIVERABLE CARDS ====================

  function getActiveChatContext() {
    const conv = document.querySelector('[data-testid="conversation-view"]');
    if (!conv) return null;
    const cascadeId = conv.getAttribute('data-cascade-id') || 'conversation';
    let turn = conv.querySelector('[data-turn-content="latest"]');
    if (!turn) {
      const msgs = conv.querySelectorAll('[data-testid="user-message"]');
      if (msgs.length > 0) turn = msgs[msgs.length - 1].parentElement;
    }
    return { conv, cascadeId, turn };
  }

  function createMuseBrowserCard() {
    const wrap = document.createElement('div');
    wrap.className = 'pol-muse-wrap';
    wrap.setAttribute('data-pol-studio', '1');
    wrap.setAttribute('data-pol-browser-card', '1');

    const card = document.createElement('div');
    card.className = 'pol-muse-card';

    const head = document.createElement('div');
    head.className = 'pol-muse-head';

    const left = document.createElement('div');
    left.className = 'pol-muse-left';

    const ico = document.createElement('div');
    ico.className = 'pol-muse-ico';
    ico.innerHTML = '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>';

    const titles = document.createElement('div');
    titles.className = 'pol-muse-titles';
    const t1 = document.createElement('span');
    t1.className = 'pol-muse-t1';
    t1.textContent = 'Browser';
    const t2 = document.createElement('span');
    t2.className = 'pol-muse-t2';
    t2.setAttribute('dir', 'auto');
    t2.textContent = 'Working';
    titles.appendChild(t1);
    titles.appendChild(t2);

    left.appendChild(ico);
    left.appendChild(titles);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'pol-muse-x';
    closeBtn.title = 'بستن مرورگر';
    closeBtn.textContent = '✕';
    closeBtn.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      STATE.browserDismissedAt = Date.now();
      if (STATE.browserCardEl === wrap) {
        STATE.browserCardEl = null;
        STATE.browserCardTurn = null;
      }
      try { wrap.remove(); } catch (_) {}
      callNative('browserShow', false, true);
    };

    head.appendChild(left);
    head.appendChild(closeBtn);

    const shot = document.createElement('div');
    shot.className = 'pol-muse-shot';
    const placeholder = document.createElement('span');
    placeholder.style.cssText = 'color:#6b7280;font-size:12.5px';
    placeholder.textContent = 'Loading live preview...';
    const img = document.createElement('img');
    img.alt = 'Live browser view';
    img.style.display = 'none';
    shot.appendChild(placeholder);
    shot.appendChild(img);

    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'pol-muse-open';
    openBtn.textContent = 'Open browser';

    const openInteractive = (e) => {
      e.preventDefault();
      e.stopPropagation();
      haptic(12);
      callNative('browserShow', true, false);
    };
    shot.onclick = openInteractive;
    openBtn.onclick = openInteractive;

    card.appendChild(head);
    card.appendChild(shot);
    card.appendChild(openBtn);
    wrap.appendChild(card);

    wrap._card = card;
    wrap._ico = ico;
    wrap._t1 = t1;
    wrap._t2 = t2;
    wrap._img = img;
    wrap._ph = placeholder;
    wrap._openBtn = openBtn;
    wrap._lastShot = '';
    return wrap;
  }

  function updateMuseBrowserCard(wrap, br) {
    if (!wrap || !br) return;
    const needHuman = br.phase === 'takeover' || !!br.takeOver;
    const done = br.phase === 'done' || !br.active;
    const subtitle = br.cardStatus || br.status || (done ? 'Done' : 'Working');
    const titleStr = br.splitTunnelActive ? 'Browser ⚡' : 'Browser';
    const btnLabel = needHuman ? '✋ Open browser (ورود / تایید)' : 'Open browser';

    wrap._card.className = 'pol-muse-card' + (needHuman ? ' warn' : '');
    wrap._ico.className = 'pol-muse-ico' + (needHuman ? ' warn' : (done ? ' ok' : ''));
    if (wrap._t1.textContent !== titleStr) wrap._t1.textContent = titleStr;
    if (wrap._t2.textContent !== subtitle) wrap._t2.textContent = subtitle;
    if (wrap._openBtn.textContent !== btnLabel) wrap._openBtn.textContent = btnLabel;
    wrap._openBtn.className = 'pol-muse-open' + (needHuman ? ' warn' : '');

    if (br.screenshot && wrap._lastShot !== br.screenshot) {
      wrap._lastShot = br.screenshot;
      wrap._img.src = br.screenshot;
      wrap._img.style.display = 'block';
      wrap._ph.style.display = 'none';
    }
  }


  const POL_SVG = {
    cam: '<svg viewBox="0 0 24 24"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>',
    rec: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7" fill="currentColor" stroke="none"/></svg>',
    lock: '<svg viewBox="0 0 24 24"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
    unlock: '<svg viewBox="0 0 24 24"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.6-1.7"/></svg>',
    reload: '<svg viewBox="0 0 24 24"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>',
    dl: '<svg viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>',
    fs: '<svg viewBox="0 0 24 24"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>',
    ext: '<svg viewBox="0 0 24 24"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>',
    close: '<svg viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>'
  };

  function createLiveArtifactCard(d, seq) {
    const wrap = document.createElement('div');
    wrap.className = 'pol-muse-wrap';
    wrap.setAttribute('data-pol-studio', '1');
    wrap.setAttribute('data-pol-ev-seq', String(seq));

    const badge = ARTIFACT_BADGES[d.kind] || ARTIFACT_BADGES.html;
    const h = Math.max(240, Math.min(540, Number(d.height || 360)));
    const url = d.previewUrl || '';
    const autoLock = ['threejs', '3d', 'game', 'archify', 'physics'].includes(String(d.kind || '').toLowerCase());

    wrap.innerHTML = `
      <div class="pol-muse-card art">
        <div class="pol-art-bar">
          <div class="pol-art-meta">
            <span class="pol-art-live-dot" title="زنده"></span>
            <span class="pol-art-pill">${esc(badge)}</span>
            <span class="pol-art-title" dir="auto">${esc(d.title || 'استودیو زنده پل')}</span>
          </div>
          <div class="pol-art-acts">
            <button type="button" class="pol-art-icb ${autoLock ? 'on' : ''}" data-art-lock="1" title="قفل اسکرول (سه‌بعدی/بازی)">${autoLock ? POL_SVG.lock : POL_SVG.unlock}</button>
            <button type="button" class="pol-art-icb" data-art-png="1" title="عکس PNG رتینا">${POL_SVG.cam}</button>
            <button type="button" class="pol-art-icb" data-art-rec="1" title="ضبط ویدئو WebM">${POL_SVG.rec}</button>
            <button type="button" class="pol-art-icb" data-art-dl="1" title="ذخیره HTML">${POL_SVG.dl}</button>
            <button type="button" class="pol-art-icb" data-art-fs="1" title="تمام‌صفحه">${POL_SVG.fs}</button>
            <button type="button" class="pol-art-icb" data-art-x="1" title="بستن">${POL_SVG.close}</button>
          </div>
        </div>
        <div class="pol-art-frame-wrap ${autoLock ? 'locked' : ''}">
          <iframe class="pol-art-frame" style="height:${h}px" src="${esc(url)}"
            sandbox="allow-scripts allow-same-origin allow-downloads allow-pointer-lock"
            allow="fullscreen; accelerometer; gyroscope; autoplay"></iframe>
        </div>
        <div class="pol-art-resizer" data-art-resize="1" title="بکشید برای تغییر ارتفاع کارت"></div>
      </div>
    `;

    const frame = wrap.querySelector('.pol-art-frame');
    const frameWrap = wrap.querySelector('.pol-art-frame-wrap');
    const lockBtn = wrap.querySelector('[data-art-lock]');
    let isLocked = autoLock;
    const applyLock = (locked) => {
      isLocked = !!locked;
      lockBtn.classList.toggle('on', isLocked);
      lockBtn.innerHTML = isLocked ? POL_SVG.lock : POL_SVG.unlock;
      frameWrap.classList.toggle('locked', isLocked);
      try { frame.contentWindow.postMessage({ __polCmd: 'setScrollLock', locked: isLocked }, '*'); } catch (_) {}
    };
    lockBtn.onclick = () => {
      haptic(10);
      applyLock(!isLocked);
      toast(isLocked ? '🔒 قفل اسکرول فعال شد (لمس آزاد در بوم)' : '🔓 قفل اسکرول غیرفعال شد');
    };
    frame.addEventListener('load', () => {
      if (isLocked) {
        try { frame.contentWindow.postMessage({ __polCmd: 'setScrollLock', locked: true }, '*'); } catch (_) {}
      }
    });

    // Smooth vertical drag resize handle (touch + mouse)
    const resizer = wrap.querySelector('[data-art-resize]');
    let dragStartY = 0, dragStartH = h, dragging = false;
    const onMove = (clientY) => {
      if (!dragging) return;
      const nextH = Math.max(220, Math.min(700, Math.round(dragStartH + (clientY - dragStartY))));
      frame.style.height = nextH + 'px';
    };
    const onTouchMove = (e) => { if (dragging && e.touches && e.touches[0]) onMove(e.touches[0].clientY); };
    const onDragEnd = () => { if (dragging) { dragging = false; frame.style.pointerEvents = ''; } };
    const onMouseMove = (e) => { if (dragging) onMove(e.clientY); };
    resizer.addEventListener('touchstart', (e) => {
      if (!e.touches || !e.touches[0]) return;
      dragging = true;
      dragStartY = e.touches[0].clientY;
      dragStartH = frame.getBoundingClientRect().height || h;
      frame.style.pointerEvents = 'none';
    }, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onDragEnd, { passive: true });
    resizer.addEventListener('mousedown', (e) => {
      dragging = true;
      dragStartY = e.clientY;
      dragStartH = frame.getBoundingClientRect().height || h;
      frame.style.pointerEvents = 'none';
      e.preventDefault();
    });
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onDragEnd);
    const cleanupDragListeners = () => {
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onDragEnd);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onDragEnd);
    };

    const safeSlug = String(d.title || 'pol-artifact').replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 32) || 'pol-artifact';
    wrap.querySelector('[data-art-png]').onclick = () => {
      haptic(12);
      try { frame.contentWindow.postMessage({ __polCmd: 'capturePng', filename: safeSlug + '.png', scale: 2 }, '*'); }
      catch (_) { toast('ابتدا صبر کنید کارت کامل بارگذاری شود'); }
    };
    const recBtn = wrap.querySelector('[data-art-rec]');
    recBtn.onclick = () => {
      haptic(14);
      _activeRecBtn = recBtn;
      try { frame.contentWindow.postMessage({ __polCmd: 'toggleRecord', filename: safeSlug + '.webm' }, '*'); }
      catch (_) { toast('ابتدا صبر کنید کارت کامل بارگذاری شود'); }
    };
    wrap.querySelector('[data-art-fs]').onclick = () => {
      haptic(12);
      openFullscreenStage(url, d.title || badge, d.relPath || '');
    };
    wrap.querySelector('[data-art-dl]').onclick = () => {
      haptic(14);
      if (d.relPath) {
        const r = callNative('saveArtifactToDownloads', d.relPath);
        toast(r && r.ok ? ('✓ ذخیره شد در Downloads: ' + r.filename) : ('خطا: ' + (r && r.error)));
      }
    };
    wrap.querySelector('[data-art-x]').onclick = () => {
      cleanupDragListeners();
      STATE.inlineEventDismissedSeq = seq;
      callNative('clearInlineEvent');
      wrap.remove();
    };
    return wrap;
  }

  // Persistent Chat History Artifact Hydration: converts /stage/artifacts/*.html links into Click-to-Run glass cards!
  function hydrateArtifactLinks() {
    try {
      const stageBase = (STATE.stageUrl || '').replace(/\/stage\/?$/, '').replace(/\/+$/, '');
      const links = document.querySelectorAll('a[href*="/stage/artifacts/"], code');
      links.forEach(node => {
        if (node.dataset.polHydrated || node.closest('[data-pol-studio]')) return;
        let url = '';
        let rel = '';
        if (node.tagName === 'A') {
          const href = node.getAttribute('href') || '';
          const m = href.match(/(\/stage\/(artifacts\/[A-Za-z0-9._-]+\.html))/i);
          if (!m) return;
          rel = m[2];
          if (!href.startsWith('http') && !stageBase) return;
          url = href.startsWith('http') ? href : (stageBase + m[1]);
        } else {
          const txt = (node.textContent || '').trim();
          const m = txt.match(/((?:https?:\/\/127\.0\.0\.1:\d+)?\/stage\/(artifacts\/[A-Za-z0-9._-]+\.html))/i);
          if (!m) return;
          rel = m[2];
          if (!m[1].startsWith('http') && !stageBase) return;
          url = m[1].startsWith('http') ? m[1] : (stageBase + m[1]);
        }
        node.dataset.polHydrated = '1';
        const host = node.closest('p, li, div') || node.parentElement;
        if (!host || host.querySelector('.pol-hydrate-card[data-rel="' + rel + '"]')) return;
        const cleanName = rel.replace(/^artifacts\//, '').replace(/-[0-9]{4,6}\.html$/, '').replace(/\.html$/, '').replace(/[-_]+/g, ' ');
        const card = document.createElement('div');
        card.className = 'pol-hydrate-card';
        card.setAttribute('data-pol-studio', '1');
        card.setAttribute('data-rel', rel);
        card.innerHTML = `
          <div class="pol-hydrate-info">
            <div class="pol-hydrate-name" dir="auto">✨ ${esc(cleanName || 'کارت تعاملی ذخیره شده')}</div>
            <div class="pol-hydrate-sub">کارت زنده Pol Studio · آماده اجرا از حافظه محلی</div>
          </div>
          <div class="pol-hydrate-btns">
            <button type="button" class="ps-btn sm pri" data-hy-run="1">▶ اجرا در چت</button>
            <button type="button" class="ps-btn sm" data-hy-fs="1" title="تمام‌صفحه">${POL_SVG.fs}</button>
          </div>
        `;
        card.querySelector('[data-hy-run]').onclick = () => {
          haptic(14);
          const live = createLiveArtifactCard({ title: cleanName, kind: 'html', previewUrl: url, relPath: rel, height: 380 }, Date.now());
          card.replaceWith(live);
        };
        card.querySelector('[data-hy-fs]').onclick = () => {
          haptic(12);
          openFullscreenStage(url, cleanName, rel);
        };
        host.insertAdjacentElement('afterend', card);
      });
    } catch (_) {}
  }

  function renderInlineChatDock() {
    const ctx = getActiveChatContext();
    if (!ctx) return;

    const br = STATE.browserState;
    const updatedAt = Number((br && br.updatedAt) || 0);

    if (STATE.lastCascadeId !== ctx.cascadeId) {
      STATE.lastCascadeId = ctx.cascadeId;
      STATE.browserCardEl = null;
      STATE.browserCardTurn = null;
      STATE.browserCardCascadeId = null;
      STATE.browserChatBaselineAt = (br && (br.phase === 'running' || br.phase === 'takeover')) ? 0 : updatedAt;
    }

    // 1. Live Muse-style Browser Card — mounted INLINE inside the scrolling chat turn
    const isFreshForThisChat = br && br.active && !br.fullscreen &&
      updatedAt > STATE.browserDismissedAt &&
      updatedAt > STATE.browserChatBaselineAt;

    if (isFreshForThisChat && ctx.turn) {
      const cardConnected = !!(STATE.browserCardEl && STATE.browserCardEl.isConnected && ctx.conv.contains(STATE.browserCardEl));
      const newTurnStarted = cardConnected && STATE.browserCardTurn && STATE.browserCardTurn !== ctx.turn &&
        (updatedAt > STATE.browserLastSeenAt);

      if (!cardConnected || newTurnStarted) {
        const card = createMuseBrowserCard();
        const nearBottom = (ctx.conv.scrollHeight - ctx.conv.scrollTop - ctx.conv.clientHeight) < 240;
        ctx.turn.appendChild(card);
        STATE.browserCardEl = card;
        STATE.browserCardTurn = ctx.turn;
        STATE.browserCardCascadeId = ctx.cascadeId;
        updateMuseBrowserCard(card, br);
        if (nearBottom) {
          try { ctx.conv.scrollTo({ top: ctx.conv.scrollHeight, behavior: 'smooth' }); } catch (_) {}
        }
      } else {
        updateMuseBrowserCard(STATE.browserCardEl, br);
      }
      STATE.browserLastSeenAt = updatedAt;
    } else if (STATE.browserCardEl && STATE.browserCardEl.isConnected && br && !br.active) {
      updateMuseBrowserCard(STATE.browserCardEl, br);
    }

    // 2. Inline Live Interactive Artifact / Deliverable / Watcher Card — mounted INLINE inside the active chat turn!
    const ev = STATE.inlineEvent;
    const seq = Number((ev && ev.seq) || 0);
    if (ev && ev.data && seq > STATE.inlineEventDismissedSeq && seq !== STATE.inlineEventRenderedSeq && ctx.turn) {
      STATE.inlineEventRenderedSeq = seq;
      const d = ev.data;
      const nearBottom = (ctx.conv.scrollHeight - ctx.conv.scrollTop - ctx.conv.clientHeight) < 260;

      if (ev.kind === 'artifact') {
        const artCard = createLiveArtifactCard(d, seq);
        ctx.turn.appendChild(artCard);
        haptic(16);
        if (nearBottom) {
          try { ctx.conv.scrollTo({ top: ctx.conv.scrollHeight, behavior: 'smooth' }); } catch (_) {}
        }
        return;
      }

      const wrap = document.createElement('div');
      wrap.className = 'pol-muse-wrap';
      wrap.setAttribute('data-pol-studio', '1');
      wrap.setAttribute('data-pol-ev-seq', String(seq));
      if (ev.kind === 'deliverable') {
        const ico = d.type === 'pptx' ? '📊' : (d.type === 'pdf' ? '📄' : (d.type === 'social' ? '📱' : '🌐'));
        wrap.innerHTML = `
          <div class="pol-muse-card" style="direction:rtl">
            <div class="pol-muse-head" style="direction:rtl">
              <div class="pol-muse-left" style="direction:rtl">
                <div class="pol-muse-ico ok" style="font-size:18px">${ico}</div>
                <div class="pol-muse-titles" style="text-align:right">
                  <span class="pol-muse-t1">${esc(d.title || d.filename || 'فایل آماده شد')}</span>
                  <span class="pol-muse-t2">✓ ذخیره شد در Downloads · ${fmtSize(d.sizeBytes)}</span>
                </div>
              </div>
              <button type="button" class="pol-muse-x" data-ev-x="1">✕</button>
            </div>
            ${d.type === 'social' && Array.isArray(d.slides) && d.slides.length ? `
              <div class="ps-carousel-strip">${d.slides.map(sl => `<div class="ps-carousel-slide"><img src="${sl.dataUri}"></div>`).join('')}</div>
            ` : ''}
            <div class="ps-row">
              ${d.previewUrl ? `<button type="button" class="pol-muse-open pri" style="flex:1" data-ev-prev="1">▶ پیش‌نمایش زنده</button>` : ''}
              ${d.type === 'social' ? `<button type="button" class="pol-muse-open" style="flex:1" data-ev-cap="1">📋 کپی کپشن</button>` : ''}
              ${d.id ? `<button type="button" class="pol-muse-open" style="flex:1" data-ev-dl="1">⬇ دانلود مجدد</button>` : ''}
            </div>
          </div>
        `;
      } else if (ev.kind === 'watcher') {
        wrap.innerHTML = `
          <div class="pol-muse-card" style="direction:rtl">
            <div class="pol-muse-head" style="direction:rtl">
              <div class="pol-muse-left" style="direction:rtl">
                <div class="pol-muse-ico ok" style="font-size:18px">👀</div>
                <div class="pol-muse-titles" style="text-align:right">
                  <span class="pol-muse-t1">دیدبان خودکار فعال شد</span>
                  <span class="pol-muse-t2">${esc(d.name || d.url || '')} · هر ${d.intervalMin || 30} دقیقه</span>
                </div>
              </div>
              <button type="button" class="pol-muse-x" data-ev-x="1">✕</button>
            </div>
          </div>
        `;
      }
      ctx.turn.appendChild(wrap);
      const xBtn = wrap.querySelector('[data-ev-x]');
      if (xBtn) xBtn.onclick = () => { STATE.inlineEventDismissedSeq = seq; callNative('clearInlineEvent'); wrap.remove(); };
      const pBtn = wrap.querySelector('[data-ev-prev]');
      if (pBtn) pBtn.onclick = () => openFullscreenStage(d.previewUrl, d.title || 'پیش‌نمایش زنده');
      const cBtn = wrap.querySelector('[data-ev-cap]');
      if (cBtn) cBtn.onclick = () => copyText(`${d.hook || ''}\n\n${d.caption || ''}\n\n${d.hashtags || ''}`, '✓ قلاب و کپشن کپی شد!');
      const dlBtn = wrap.querySelector('[data-ev-dl]');
      if (dlBtn) dlBtn.onclick = () => {
        const r = callNative('redownloadDeliverable', d.id);
        toast(r && r.ok ? ('✓ ذخیره شد در Downloads: ' + r.filename) : ('خطا: ' + (r && r.error)));
      };
      if (nearBottom) {
        try { ctx.conv.scrollTo({ top: ctx.conv.scrollHeight, behavior: 'smooth' }); } catch (_) {}
      }
    }
  }

  // ==================== MOUNT SHELL & LIVE TELEMETRY ====================

  function mountShell() {
    injectStyles();
    applyTheme(STATE.prefs.theme || 'native');
    cleanLegacyElements();

    // War Room Dynamic Island (ONLY visible when Auto-Team runs)
    if (!document.getElementById('pol-war-island')) {
      const island = document.createElement('div');
      island.id = 'pol-war-island';
      island.setAttribute('data-pol-studio', '1');
      island.innerHTML = `
        <div class="pwi-head" id="pwi-toggle">
          <div style="display:flex;align-items:center;gap:8px;min-width:0">
            <span class="pwi-dot" id="pwi-dot"></span>
            <span id="pwi-txt" style="font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">تیم هوشمند در حال اجرا...</span>
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-shrink:0">
            <span class="ps-chip p" id="pwi-timer">0s</span>
            <span id="pwi-chev" style="color:#94a3b8;font-size:11px">▾</span>
          </div>
        </div>
        <div class="pwi-steps">
          <span class="pwi-step" data-r="architect">🟣 معمار</span>
          <span class="pwi-step" data-r="builder">🔵 سازنده</span>
          <span class="pwi-step" data-r="verifier">🟢 ناظر</span>
        </div>
        <div id="pwi-drawer" style="display:none;flex-direction:column;gap:8px;padding-top:4px;border-top:1px solid rgba(255,255,255,.08)">
          <div class="pwi-steer">
            <input id="pwi-steer-in" placeholder="🎯 اصلاح مسیر وسط کار...">
            <button class="ps-btn sm pri" id="pwi-steer-go">ارسال</button>
          </div>
          <div class="ps-row" style="justify-content:flex-end">
            <button class="ps-btn sm warn" id="pwi-pause">⏸ مکث</button>
            <button class="ps-btn sm ok" id="pwi-resume" style="display:none">▶ ادامه</button>
            <button class="ps-btn sm err" id="pwi-cancel">⏹ توقف</button>
          </div>
        </div>
      `;
      document.body.appendChild(island);
      island.querySelector('#pwi-toggle').onclick = () => {
        STATE.warExpanded = !STATE.warExpanded;
        island.querySelector('#pwi-drawer').style.display = STATE.warExpanded ? 'flex' : 'none';
        island.querySelector('#pwi-chev').textContent = STATE.warExpanded ? '▴' : '▾';
      };
      island.querySelector('#pwi-steer-go').onclick = () => {
        const inp = island.querySelector('#pwi-steer-in');
        const note = (inp.value || '').trim();
        if (!note) return;
        callNative('controlMission', 'steer', note);
        inp.value = '';
        haptic(15);
        toast('🎯 دستور اصلاح مسیر ارسال شد!');
      };
      island.querySelector('#pwi-pause').onclick = () => { callNative('controlMission', 'pause', ''); pollTelemetry(); };
      island.querySelector('#pwi-resume').onclick = () => { callNative('controlMission', 'resume', ''); pollTelemetry(); };
      island.querySelector('#pwi-cancel').onclick = () => { callNative('controlMission', 'cancel', ''); pollTelemetry(); };
    }

    // Settings Modal (Pol Studio)
    if (!document.getElementById('pol-st-modal')) {
      const modal = document.createElement('div');
      modal.id = 'pol-st-modal';
      modal.setAttribute('data-pol-studio', '1');
      modal.innerHTML = `
        <div class="ps-top">
          <div class="ps-title"><span>⚙️ استودیو پل</span><span class="ps-badge">v1.0.3 ✨</span></div>
          <div class="ps-row" style="flex-shrink:0">
            <button class="ps-btn sm" id="ps-lang-toggle" title="تغییر زبان فارسی / English">🌐 FA/EN</button>
            <button class="ps-btn sm" id="ps-refresh" title="به‌روزرسانی">↻</button>
            <button class="ps-btn sm err" id="ps-close" title="بستن">✕</button>
          </div>
        </div>
        <div class="ps-tabs" id="ps-subtabs"></div>
        <div class="ps-body" id="ps-body"></div>
      `;
      document.body.appendChild(modal);
      modal.querySelector('#ps-close').onclick = closeStudio;
      modal.querySelector('#ps-refresh').onclick = () => { loadAll(); renderBody(); toast('به‌روزرسانی شد'); };
      const langBtn = modal.querySelector('#ps-lang-toggle');
      const syncLangLabel = () => {
        let cur = 'fa';
        try { cur = localStorage.getItem('pol-ag-language') || 'fa'; } catch (_) {}
        if (langBtn) langBtn.textContent = cur === 'fa' ? '🌐 فارسی / EN' : '🌐 EN / فارسی';
      };
      syncLangLabel();
      langBtn.onclick = () => {
        haptic(10);
        const lb = document.querySelector('[data-pol-lang]');
        if (lb) lb.click();
        else {
          try {
            const cur = localStorage.getItem('pol-ag-language') || 'fa';
            localStorage.setItem('pol-ag-language', cur === 'fa' ? 'en' : 'fa');
          } catch (_) {}
        }
        syncLangLabel();
        toast('🌐 زبان رابط تغییر کرد');
      };
    }

    // Fullscreen Live Studio / Artifact Preview Modal
    if (!document.getElementById('pol-stage-fs')) {
      const fs = document.createElement('div');
      fs.id = 'pol-stage-fs';
      fs.setAttribute('data-pol-studio', '1');
      fs.innerHTML = `
        <div class="ps-top">
          <div class="ps-title" id="pfs-title" dir="auto">پیش‌نمایش زنده</div>
          <div class="ps-row">
            <button class="pol-art-icb" id="pfs-png" title="عکس PNG رتینا">${POL_SVG.cam}</button>
            <button class="pol-art-icb" id="pfs-rec" title="ضبط ویدئو WebM">${POL_SVG.rec}</button>
            <button class="pol-art-icb" id="pfs-dl" style="display:none" title="ذخیره HTML">${POL_SVG.dl}</button>
            <button class="pol-art-icb" id="pfs-chrome" title="باز کردن در مرورگر">${POL_SVG.ext}</button>
            <button class="pol-art-icb" id="pfs-close" style="color:#fca5a5;border-color:rgba(239,68,68,.35)" title="بستن">${POL_SVG.close}</button>
          </div>
        </div>
        <iframe id="pfs-frame" sandbox="allow-scripts allow-same-origin allow-downloads allow-pointer-lock" allow="fullscreen; accelerometer; gyroscope; autoplay"></iframe>
      `;
      document.body.appendChild(fs);
      fs.querySelector('#pfs-png').onclick = () => {
        haptic(12);
        try { fs.querySelector('#pfs-frame').contentWindow.postMessage({ __polCmd: 'capturePng', filename: 'pol-stage-' + Date.now() + '.png' }, '*'); }
        catch (_) {}
      };
      const fsRec = fs.querySelector('#pfs-rec');
      fsRec.onclick = () => {
        haptic(14);
        _activeRecBtn = fsRec;
        try { fs.querySelector('#pfs-frame').contentWindow.postMessage({ __polCmd: 'toggleRecord', filename: 'pol-stage-' + Date.now() + '.webm' }, '*'); }
        catch (_) {}
      };
      fs.querySelector('#pfs-close').onclick = () => {
        fs.classList.remove('open');
        fs.querySelector('#pfs-frame').src = 'about:blank';
        if (!STATE.open) setLangBtnHidden(false);
      };
      fs.querySelector('#pfs-chrome').onclick = () => {
        const u = fs.querySelector('#pfs-frame').src;
        if (u && u !== 'about:blank') callNative('openExternalUrl', u);
      };
      fs.querySelector('#pfs-dl').onclick = () => {
        const rel = fs.dataset.relPath || '';
        if (!rel) return;
        const r = callNative('saveArtifactToDownloads', rel);
        toast(r && r.ok ? ('✓ ذخیره شد در Downloads: ' + r.filename) : ('خطا: ' + (r && r.error)));
      };
    }

    if (!document.getElementById('pol-st-toast')) {
      const t = document.createElement('div');
      t.id = 'pol-st-toast';
      t.setAttribute('data-pol-studio', '1');
      document.body.appendChild(t);
    }

    ensureSidebarNav();
    let rafPending = false;
    const obs = new MutationObserver(() => {
      if (rafPending) return;
      rafPending = true;
      requestAnimationFrame(() => {
        rafPending = false;
        ensureSidebarNav();
      });
    });
    obs.observe(document.body, { childList: true, subtree: true });
    setInterval(() => { ensureSidebarNav(); cleanLegacyElements(); hydrateArtifactLinks(); }, 1600);
    setInterval(pollTelemetry, 1300);
    setTimeout(pollTelemetry, 700);
  }

  function pollTelemetry() {
    const t = callNative('getTelemetry');
    if (t && t.ok) {
      STATE.telemetry = t.gateway;
      STATE.mission = t.mission;
      STATE.browserState = t.browser || null;
      STATE.inlineEvent = t.inlineEvent || null;
      STATE.splitTunnelActive = !!t.splitTunnelActive;
      if (t.stageUrl) STATE.stageUrl = t.stageUrl;
      updateWarRoomIsland();
      renderInlineChatDock();
    }
  }

  function updateWarRoomIsland() {
    const island = document.getElementById('pol-war-island');
    if (!island) return;
    const m = STATE.mission;
    const phase = m && m.phase ? String(m.phase) : '';
    const active = (phase === 'running' || phase === 'paused');
    if (!active) {
      if (STATE.lastMissionPhase === 'running' && (phase === 'done' || phase === 'completed')) haptic(35);
      STATE.lastMissionPhase = phase;
      STATE.missionStartedAt = 0;
      island.classList.remove('show');
      return;
    }
    if (STATE.lastMissionPhase !== phase) {
      haptic(16);
      if (!STATE.missionStartedAt) STATE.missionStartedAt = Date.now();
      STATE.lastMissionPhase = phase;
    }
    const detail = String(m.detail || 'تیم هوشمند در حال اجرا...');
    const low = detail.toLowerCase();
    let role = 'architect';
    if (low.includes('ناظر') || low.includes('verif')) role = 'verifier';
    else if (low.includes('سازنده') || low.includes('build') || low.includes('تولید') || low.includes('کد')) role = 'builder';
    island.classList.add('show');
    island.querySelector('#pwi-dot').className = 'pwi-dot ' + (phase === 'paused' ? 'paused' : role);
    island.querySelector('#pwi-txt').textContent = (phase === 'paused' ? '⏸ متوقف · ' : '') + detail;
    island.querySelector('#pwi-timer').textContent = Math.max(0, Math.floor((Date.now() - (STATE.missionStartedAt || Date.now())) / 1000)) + 's';
    const order = ['architect', 'builder', 'verifier'];
    const curIdx = order.indexOf(role);
    island.querySelectorAll('.pwi-step').forEach(sp => {
      const idx = order.indexOf(sp.dataset.r);
      sp.className = 'pwi-step' + (idx < curIdx ? ' done' : (idx === curIdx ? ' on' : ''));
    });
    island.querySelector('#pwi-pause').style.display = phase === 'paused' ? 'none' : '';
    island.querySelector('#pwi-resume').style.display = phase === 'paused' ? '' : 'none';
  }

  function openStudio(tab) {
    if (tab) STATE.studioTab = tab;
    STATE.open = true;
    loadAll();
    setLangBtnHidden(true);
    const modal = document.getElementById('pol-st-modal');
    if (modal) { modal.classList.add('open'); renderBody(); }
  }

  function closeStudio() {
    STATE.open = false;
    const modal = document.getElementById('pol-st-modal');
    if (modal) modal.classList.remove('open');
    const fs = document.getElementById('pol-stage-fs');
    if (!fs || !fs.classList.contains('open')) setLangBtnHidden(false);
    renderInlineChatDock();
  }

  function openFullscreenStage(url, title, relPath) {
    const fs = document.getElementById('pol-stage-fs');
    if (!fs) return;
    setLangBtnHidden(true);
    fs.querySelector('#pfs-title').textContent = title || '🚀 پیش‌نمایش زنده (Pol Studio)';
    fs.dataset.relPath = relPath || '';
    const dlBtn = fs.querySelector('#pfs-dl');
    if (dlBtn) dlBtn.style.display = relPath ? '' : 'none';
    fs.querySelector('#pfs-frame').src = url;
    fs.classList.add('open');
  }

  // ==================== SETTINGS MODAL (POL STUDIO: API · SKILLS · MCP · STAGE · SETTINGS) ====================

  function renderBody() {
    const bar = document.getElementById('ps-subtabs');
    const body = document.getElementById('ps-body');
    if (!bar || !body) return;
    const tabs = [
      { id: 'api', label: '🔌 مدل‌ها و API' },
      { id: 'creations', label: '🎨 آثار من' },
      { id: 'skills', label: '🧠 مهارت‌ها (۱۴۰۴+)' },
      { id: 'mcp', label: '🧩 سرورهای MCP' },
      { id: 'stage', label: '🚀 فایل‌ها و استودیو' },
      { id: 'settings', label: '🖤 ظاهر و دیدبان‌ها' }
    ];
    bar.innerHTML = tabs.map(t => `<button class="ps-tab ${t.id === STATE.studioTab ? 'on' : ''}" data-st="${t.id}">${esc(t.label)}</button>`).join('');
    bar.querySelectorAll('.ps-tab').forEach(b => b.onclick = () => { STATE.studioTab = b.dataset.st; renderBody(); });

    if (STATE.studioTab === 'creations') renderCreationsSection(body);
    else if (STATE.studioTab === 'skills') renderSkillsSection(body);
    else if (STATE.studioTab === 'mcp') renderMcpSection(body);
    else if (STATE.studioTab === 'stage') renderStageSection(body);
    else if (STATE.studioTab === 'settings') renderSettingsSection(body);
    else renderApiSection(body);
  }

  // ==================== v1.0.9 COMPLETE OFFLINE AGENT SKILLS VAULT (544+ SKILLS & 3,906 REFS) ====================

  function insertPromptToChat(text) {
    closeStudio();
    try {
      const box = document.querySelector('textarea, [contenteditable="true"][role="textbox"], div[contenteditable="true"]');
      if (box) {
        box.focus();
        if (box.tagName === 'TEXTAREA') {
          const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
          setter.call(box, text);
          box.dispatchEvent(new Event('input', { bubbles: true }));
        } else {
          document.execCommand('selectAll', false, null);
          document.execCommand('insertText', false, text);
        }
        toast('⚡ دستور مهارت در نوار چت آماده شد!');
        return;
      }
    } catch (_) {}
    copyText(text, '📋 دستور مهارت کپی شد — در چت پیست کنید!');
  }

  function renderCreationsSection(el) {
    const res = callNative('listCreations');
    const items = (res && res.ok && Array.isArray(res.items)) ? res.items : [];
    const kindLabels = { '3d': '🧊 سه‌بعدی', 'book': '📖 کتاب تعاملی', 'diagram': '📐 دیاگرام', 'game': '🎮 بازی', 'audio': '🎵 صوت', 'chart': '📊 نمودار', 'app': '✨ اپلیکیشن' };
    const VIBE_PRESETS = [
      { ico: '🧊', t: 'تشریح ایزومتریک زنده', s: 'Anatomy · برش SVG + شیدر WebGL', g: 'linear-gradient(135deg,#06b6d4,#6366f1)', p: 'با مهارت anatomy یک تصویر ایزومتریک زنده و تعاملی با شیدر WebGL از داخل یک موتور جت (یا قلب انسان) بساز که با لمس لایه‌هاش باز بشه و جریان انرژی/گرماش زنده حرکت کنه و در کارت چت نمایش بده!' },
      { ico: '✨', t: 'سایت لوکس Awwwards', s: 'Taste + Impeccable + Emil Motion', g: 'linear-gradient(135deg,#8b5cf6,#ec4899)', p: 'با ترکیب مهارت‌های taste-skill، impeccable و emil-motion یک لندینگ‌پیج فوق‌العاده سکسی، مدرن، جوان‌پسند با گلس‌مورفیسم و انیمیشن‌های فنری سبک اپل برای یک برند هدفون هوشمند بساز و زنده در چت اجرا کن!' },
      { ico: '🌌', t: 'دنیای سه‌بعدی اسکرولی', s: 'Scroll-World + Three.js Bloom', g: 'linear-gradient(135deg,#3b82f6,#a855f7)', p: 'با مهارت scroll-world و threejs-photoreal-studio یک صحنه سه‌بعدی خیره‌کننده با UnrealBloomPass و حرکت دوربین نرم بساز که کاربر با لمس و اسکرول توی فضا بچرخه و زنده در چت نمایش بده!' },
      { ico: '📐', t: 'دیاگرام ژورنالی SVG', s: 'Diagram-Design · ۵۲ سبک تمیز', g: 'linear-gradient(135deg,#10b981,#0ea5e9)', p: 'با مهارت diagram-design یک دیاگرام تعاملی در سطح مجله (SVG خالص و تمیز بدون شلختگی) از معماری هوش مصنوعی مدرن بساز و زنده در چت اجرا کن!' },
      { ico: '🎬', t: 'تیزر موشن ۶۰ فریم', s: 'Remotion + Brag + ضبط WebM', g: 'linear-gradient(135deg,#f59e0b,#ef4444)', p: 'با ترکیب مهارت‌های brag-slim و remotion-best-practices یک تیزر موشن ۱۰ ثانیه‌ای تایپوگرافی سینمایی برای معرفی یک استارتاپ با دکمه ضبط دقیق WebM بساز و زنده در چت اجرا کن!' },
      { ico: '📖', t: 'کتابچه تعاملی مدرن', s: 'Papermorph · فصل‌بندی + آزمایشگاه', g: 'linear-gradient(135deg,#ec4899,#f97316)', p: 'با مهارت papermorph و کیت pol-papermorph یک کتابچه آموزشی تعاملی فارسی درباره شبکه‌های عصبی با شبیه‌ساز زنده، فصل‌بندی و تم شب/روز بساز و در چت نمایش بده!' }
    ];
    el.innerHTML = `
      <div class="ps-card glow">
        <h3>
          <span>✨ استودیو خلق سریع (Vibe Studio)</span>
          <span class="ps-chip g">۱ لمس تا شاهکار</span>
        </h3>
        <div class="pol-vibe-grid">
          ${VIBE_PRESETS.map((v, i) => `
            <button type="button" class="pol-vibe-tile" data-vibe-idx="${i}" style="--vg:${v.g}">
              <span class="pol-vibe-ico">${v.ico}</span>
              <span class="pol-vibe-t">${esc(v.t)}</span>
              <span class="pol-vibe-s">${esc(v.s)}</span>
            </button>
          `).join('')}
        </div>
      </div>
      <div class="ps-card">
        <h3>
          <span>🎨 گالری آثار من (My Creations)</span>
          <span class="ps-chip g">${items.length} اثر ذخیره شده</span>
        </h3>
        <p class="ps-hint">تمام صحنه‌های سه‌بعدی، بازی‌ها، کتاب‌های Papermorph، دیاگرام‌های Archify، انیمیشن‌ها و اپلیکیشن‌هایی که در چت ساخته‌اید اینجاست — هر زمان می‌توانید تمام‌صفحه اجرا کنید، با QA موبایل بررسی کنید، یا با یک لمس به <b>اپلیکیشن آفلاین PWA (.zip)</b> تبدیل و دانلود کنید.</p>
      </div>
      ${items.length === 0 ? `
        <div class="ps-card" style="text-align:center;padding:24px 16px">
          <div style="font-size:28px;margin-bottom:8px">🎨</div>
          <div style="font-size:14px;font-weight:700;color:#f8fafc;margin-bottom:6px">هنوز اثری در گالری نیست</div>
          <div class="ps-hint">در چت از هوش مصنوعی بخواهید یک صحنه سه‌بعدی، بازی، کتاب تعاملی یا اپلیکیشن بسازد — خودکار اینجا ذخیره می‌شود!</div>
        </div>
      ` : `
        <div class="pol-cr-grid">
          ${items.map((it, idx) => {
            const kb = Math.max(1, Math.round((it.sizeBytes || 0) / 1024));
            const dt = it.modifiedAt ? new Date(it.modifiedAt).toLocaleDateString('fa-IR') : '';
            return `
              <div class="pol-cr-card" data-cr-idx="${idx}">
                <div class="pol-cr-head">
                  <span class="pol-cr-title" dir="auto">${esc(it.title || it.filename)}</span>
                  <span class="ps-chip">${esc(kindLabels[it.kind] || '✨ اثر زنده')}</span>
                </div>
                <div class="pol-cr-meta">
                  <span>📦 ${kb} KB</span>
                  ${dt ? `<span>🗓 ${esc(dt)}</span>` : ''}
                  <span dir="ltr" style="opacity:.7">${esc(it.filename)}</span>
                </div>
                <div class="pol-cr-acts">
                  <button class="ps-btn sm pri" data-cr-run="${idx}">▶ اجرای تمام‌صفحه</button>
                  <button class="ps-btn sm ok" data-cr-pwa="${idx}">📦 خروجی PWA</button>
                  <button class="ps-btn sm" data-cr-dl="${idx}">💾 HTML</button>
                  <button class="ps-btn sm" data-cr-qa="${idx}">✓ QA موبایل</button>
                  <button class="ps-btn sm err" data-cr-del="${idx}">🗑</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `}
    `;

    el.querySelectorAll('[data-vibe-idx]').forEach(btn => btn.onclick = () => {
      const vp = VIBE_PRESETS[Number(btn.dataset.vibeIdx)];
      if (!vp) return;
      haptic(16);
      insertPromptToChat(vp.p);
    });
    el.querySelectorAll('[data-cr-run]').forEach(btn => btn.onclick = () => {
      const it = items[Number(btn.dataset.crRun)];
      if (!it) return;
      haptic(12);
      openFullscreenStage(it.previewUrl, it.title, it.relPath);
    });
    el.querySelectorAll('[data-cr-pwa]').forEach(btn => btn.onclick = () => {
      const it = items[Number(btn.dataset.crPwa)];
      if (!it) return;
      haptic(16);
      toast('📦 در حال بسته‌بندی آفلاین PWA...');
      const r = callNative('exportCreationPwa', it.relPath);
      toast(r && r.ok ? ('✓ بسته PWA آفلاین در Downloads ذخیره شد: ' + r.filename) : ('خطا: ' + (r && r.error)));
    });
    el.querySelectorAll('[data-cr-dl]').forEach(btn => btn.onclick = () => {
      const it = items[Number(btn.dataset.crDl)];
      if (!it) return;
      haptic(12);
      const r = callNative('saveArtifactToDownloads', it.relPath);
      toast(r && r.ok ? ('✓ ذخیره شد در Downloads: ' + r.filename) : ('خطا: ' + (r && r.error)));
    });
    el.querySelectorAll('[data-cr-qa]').forEach(btn => btn.onclick = () => {
      const it = items[Number(btn.dataset.crQa)];
      if (!it) return;
      haptic(12);
      toast('🔍 در حال تست زنده در نمایشگر 360px...');
      setTimeout(() => {
        const r = callNative('verifyArtifact', it.relPath);
        if (r && r.ok) {
          toast(r.passed
            ? ('✅ تست موبایل عالی! (0 خطا، سرریز افقی ' + (r.horizontalOverflowPx || 0) + 'px)')
            : ('⚠️ ' + (r.errorCount || 0) + ' خطای JS · سرریز ' + (r.horizontalOverflowPx || 0) + 'px'));
        } else {
          toast('خطا در بررسی QA: ' + (r && r.error));
        }
      }, 40);
    });
    el.querySelectorAll('[data-cr-del]').forEach(btn => btn.onclick = () => {
      const it = items[Number(btn.dataset.crDel)];
      if (!it) return;
      haptic(15);
      const r = callNative('deleteCreation', it.relPath);
      if (r && r.ok) { toast('🗑 اثر حذف شد'); renderCreationsSection(el); }
    });
  }

  function renderSkillsSection(el) {
    if (!STATE.skillsData) loadSkillsData();
    const d = STATE.skillsData || { skills: [], packs: [], installed: [], featuredRemote: [], builtinCount: 1404, totalReferenceFiles: 8680, installedCount: 0, filteredCount: 0, hasMore: false };
    const skills = d.skills || [];
    const packs = d.packs || [];
    const featured = d.featuredRemote || [];

    el.innerHTML = `
      <div class="ps-card glow">
        <h3>
          <span>🧠 خزانه کامل مهارت‌ها (Complete Skills Vault)</span>
          <span class="ps-chip g">۱۰۰٪ آفلاین و بدون خلاصه‌سازی</span>
        </h3>
        <div class="ps-grid" style="grid-template-columns:repeat(3,1fr)">
          <div class="ps-stat"><b>${d.builtinCount || 1404}</b><small>مهارت کامل آفلاین</small></div>
          <div class="ps-stat"><b>${(d.totalReferenceFiles || 8680).toLocaleString()}</b><small>فایل مرجع، شیدر و قالب</small></div>
          <div class="ps-stat"><b>${packs.length || 48}</b><small>پک کامل ریپو + ${d.installedCount || 0} سفارشی</small></div>
        </div>
        <p class="ps-hint">تمام فایل‌های کامل <b>SKILL.md</b> و مراجع (<code>references/</code>، شیدرها، قالب‌ها و پلی‌بوک‌ها) از همه ۴۹ مخزن برتر گیت‌هاب شما به‌صورت کاملاً آفلاین داخل اپلیکیشن هستند و با بارگذاری تنبل (بدون مصرف اضافی توکن) توسط ایجنت خوانده می‌شوند.</p>
        <div class="ps-row">
          <input class="ps-in" id="sk-local-q" value="${esc(STATE.skillLocalQuery)}" placeholder="🔎 فیلتر فوری در ۱۴۰۴+ مهارت آفلاین (مثلاً threejs، papermorph، ig-reel، tdd، liquid-glass)..." style="flex:1">
          ${STATE.skillLocalQuery ? '<button class="ps-btn sm" id="sk-local-clr">✕</button>' : ''}
        </div>
      </div>

      ${STATE.skillPreview ? `
        <div class="ps-card" style="border-color:#7c3aed;background:linear-gradient(180deg,rgba(124,58,237,.1),#0c0f19 35%)">
          <h3>
            <span>📖 ${esc(STATE.skillPreview.title || STATE.skillPreview.id)}</span>
            <div class="ps-row">
              <button class="ps-btn sm pri" id="sk-prev-use">⚡ استفاده در چت</button>
              <button class="ps-btn sm" id="sk-prev-copy">📋 کپی</button>
              <button class="ps-btn sm err" id="sk-prev-close">✕</button>
            </div>
          </h3>
          <div class="ps-row">
            <span class="ps-chip p">${esc(STATE.skillPreview.id || '')}</span>
            ${STATE.skillPreview.pack ? `<span class="ps-chip b">${esc(STATE.skillPreview.pack)}</span>` : ''}
            ${STATE.skillPreview.refCount ? `<span class="ps-chip g">📎 ${STATE.skillPreview.refCount} فایل مرجع آفلاین</span>` : ''}
          </div>
          ${Array.isArray(STATE.skillPreview.references) && STATE.skillPreview.references.length ? `
            <div>
              <span class="ps-lbl">📎 فایل‌های مرجع / شیدر / پلی‌بوک پیوست (روی هرکدام بزنید تا کامل بخوانید):</span>
              <div class="ps-ref-list">
                <span class="ps-ref-pill ${!STATE.skillRefPreview ? 'on' : ''}" data-sk-ref-root="1">SKILL.md (اصلی)</span>
                ${STATE.skillPreview.references.map(rf => `<span class="ps-ref-pill ${STATE.skillRefPreview && STATE.skillRefPreview.ref === rf ? 'on' : ''}" data-sk-ref="${esc(rf)}">${esc(rf)}</span>`).join('')}
              </div>
            </div>
          ` : ''}
          <pre class="ps-pre" style="max-height:320px">${esc(STATE.skillRefPreview ? (STATE.skillRefPreview.content || '') : (STATE.skillPreview.content || ''))}</pre>
        </div>
      ` : ''}

      <div class="ps-card">
        <h3>
          <span>📦 فیلتر بر اساس پک ریپو و دسته‌بندی</span>
          <span class="ps-chip b">${d.filteredCount != null ? d.filteredCount : skills.length} نتیجه</span>
        </h3>
        <div class="ps-pack-strip">
          <button type="button" class="ps-pack-pill ${STATE.skillPack === 'all' ? 'on' : ''}" data-sk-pack="all">همه پک‌ها <b>(${d.builtinCount || 1404})</b></button>
          ${packs.map(p => `<button type="button" class="ps-pack-pill ${STATE.skillPack === p.id ? 'on' : ''}" data-sk-pack="${esc(p.id)}">${esc(isFa() ? (p.label_fa || p.label) : p.label)} <b>(${p.count})</b></button>`).join('')}
        </div>
        <div class="ps-row">
          ${SKILL_CATEGORIES.map(c => `<span class="ps-chip btn ${STATE.skillCategory === c.id ? 'p' : ''}" data-sk-cat="${c.id}">${esc(c.label)}</span>`).join('')}
        </div>
        ${skills.length === 0 ? '<p class="ps-hint">مهارتی با این فیلتر پیدا نشد. فیلترها را روی «همه» بگذارید یا جستجوی دیگری بزنید.</p>' : skills.map(s => `
          <div class="ps-item">
            <div class="ps-row" style="justify-content:space-between;align-items:flex-start">
              <div style="flex:1;min-width:0">
                <div style="font-weight:700;font-size:13px;color:#f8fafc">${esc(isFa() ? (s.title_fa || s.title || s.id) : (s.title || s.id))}</div>
                <div class="ps-row" style="margin-top:4px;gap:5px">
                  <span class="ps-chip ${s.builtin ? 'g' : 'p'}">${esc(s.pack || (s.builtin ? 'آفلاین' : 'نصب‌شده'))}</span>
                  ${s.refCount > 0 ? `<span class="ps-chip b">📎 ${s.refCount} مرجع</span>` : ''}
                  <span class="ps-chip" style="direction:ltr;font-family:ui-monospace,monospace;font-size:10px">${esc(s.id)}</span>
                </div>
              </div>
              <div class="ps-row" style="flex-shrink:0">
                <button class="ps-btn sm" data-sk-view="${esc(s.id)}">👁 مشاهده</button>
                <button class="ps-btn sm pri" data-sk-use="${esc(s.id)}" title="استفاده در چت">⚡</button>
                ${!s.builtin ? `<button class="ps-btn sm err" data-sk-del="${esc(s.id)}">✕</button>` : ''}
              </div>
            </div>
            ${s.description ? `<div class="ps-hint">${esc(s.description)}</div>` : ''}
          </div>
        `).join('')}
        ${d.hasMore ? `<button class="ps-btn pri" id="sk-more" style="width:100%">⬇ نمایش مهارت‌های بیشتر (${skills.length} از ${d.filteredCount})</button>` : ''}
      </div>

      <div class="ps-card">
        <h3><span>🌐 جستجوی آنلاین (+۱۵,۰۰۰ مهارت) و نصب کامل پوشه از GitHub</span></h3>
        <p class="ps-hint">نصاب جدید نسخه ۱.۰.۹ علاوه‌بر <code>SKILL.md</code> کل زیرپوشه‌های <code>references/</code>، <code>playbooks/</code>، <code>templates/</code> و <code>scripts/</code> را مستقیم از GitHub API دانلود می‌کند!</p>
        <div class="ps-row">
          <input class="ps-in" id="sk-online-q" value="${esc(STATE.skillQuery)}" placeholder="جستجو در Linkly · Autogineer · GitHub..." style="flex:1">
          <button class="ps-btn pri" id="sk-online-go" ${STATE.skillSearchBusy ? 'disabled' : ''}>${STATE.skillSearchBusy ? '⏳' : '🔍 آنلاین'}</button>
        </div>
        <div class="ps-row">
          <input class="ps-in ltr" id="sk-gh-src" placeholder="owner/repo/path/to/SKILL.md (نصب کل پوشه بدون npx)" style="flex:1">
          <button class="ps-btn ok" id="sk-gh-go" ${STATE.skillInstallBusy === '__manual__' ? 'disabled' : ''}>${STATE.skillInstallBusy === '__manual__' ? '⏳' : '⬇ نصب پوشه'}</button>
        </div>
        ${STATE.skillOnlineResults ? `
          <div style="margin-top:6px;display:flex;flex-direction:column;gap:7px">
            <div class="ps-row" style="justify-content:space-between"><strong>نتایج آنلاین (${STATE.skillOnlineResults.length})</strong><button class="ps-btn sm" id="sk-res-clr">✕</button></div>
            ${STATE.skillOnlineResults.length === 0 ? '<p class="ps-hint">موردی یافت نشد.</p>' : STATE.skillOnlineResults.slice(0, 18).map(r => `
              <div class="ps-item">
                <div class="ps-row" style="justify-content:space-between">
                  <div><strong>${esc(r.name || r.id || '')}</strong> <span class="ps-chip b">${esc(r.registry || 'Online')}</span> ${r.stars ? `<span class="ps-chip">⭐ ${r.stars}</span>` : ''}</div>
                  ${r.source ? `<button class="ps-btn sm ok" data-sk-inst="${esc(r.source)}" data-sk-name="${esc(r.id || '')}" ${STATE.skillInstallBusy === r.source ? 'disabled' : ''}>${STATE.skillInstallBusy === r.source ? '⏳' : '⬇ نصب'}</button>` : ''}
                </div>
                <div class="ps-hint">${esc((r.description || '').slice(0, 180))}</div>
              </div>
            `).join('')}
          </div>
        ` : ''}
      </div>

      <div class="ps-card">
        <h3><span>🔄 بروزرسانی مستقیم از گیت‌هاب (۱۹ مخزن تاییدشده HTTP 200)</span><span class="ps-chip g">همه آفلاین موجودند</span></h3>
        <p class="ps-hint">همه این مخازن به‌صورت کامل آفلاین داخل اپ هستند؛ اگر در آینده آپدیتی روی گیت‌هاب منتشر شد، با یک کلیک آخرین نسخه پوشه آن را دریافت کنید.</p>
        ${featured.map(f => {
          const src = f.repo + (f.path ? '/' + f.path : '');
          return `
            <div class="ps-item">
              <div class="ps-row" style="justify-content:space-between">
                <div><strong>${esc(f.title)}</strong> <span class="ps-chip">${esc(f.category || 'pack')}</span></div>
                <button class="ps-btn sm" data-sk-inst="${esc(src)}" data-sk-name="${esc(f.id || '')}" ${STATE.skillInstallBusy === src ? 'disabled' : ''}>${STATE.skillInstallBusy === src ? '⏳...' : '🔄 آپدیت'}</button>
              </div>
              <div class="ps-hint">${esc(f.desc || '')}</div>
              <div class="ps-hint" style="direction:ltr;text-align:left;opacity:.65">${esc(src)}</div>
            </div>
          `;
        }).join('')}
      </div>
    `;

    // Instant local vault search (debounced)
    const localIn = el.querySelector('#sk-local-q');
    if (localIn) {
      let dbt = null;
      localIn.oninput = () => {
        STATE.skillLocalQuery = localIn.value;
        STATE.skillPageLimit = 40;
        clearTimeout(dbt);
        dbt = setTimeout(() => {
          const pos = localIn.selectionStart;
          loadSkillsData();
          renderBody();
          const ni = document.getElementById('sk-local-q');
          if (ni) { ni.focus(); try { ni.setSelectionRange(pos, pos); } catch (_) {} }
        }, 160);
      };
    }
    const localClr = el.querySelector('#sk-local-clr');
    if (localClr) localClr.onclick = () => { STATE.skillLocalQuery = ''; STATE.skillPageLimit = 40; loadSkillsData(); renderBody(); };

    el.querySelectorAll('[data-sk-pack]').forEach(b => b.onclick = () => {
      STATE.skillPack = b.dataset.skPack;
      STATE.skillPageLimit = 40;
      loadSkillsData();
      renderBody();
    });
    el.querySelectorAll('[data-sk-cat]').forEach(c => c.onclick = () => {
      STATE.skillCategory = c.dataset.skCat;
      STATE.skillPageLimit = 40;
      loadSkillsData();
      renderBody();
    });
    const moreBtn = el.querySelector('#sk-more');
    if (moreBtn) moreBtn.onclick = () => {
      STATE.skillPageLimit = (STATE.skillPageLimit || 40) + 40;
      loadSkillsData();
      renderBody();
    };

    el.querySelectorAll('[data-sk-view]').forEach(b => b.onclick = () => {
      const r = callNative('loadSkill', b.dataset.skView);
      if (r && r.ok) {
        STATE.skillPreview = r;
        STATE.skillRefPreview = null;
        renderBody();
        const body = document.getElementById('ps-body');
        if (body) body.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        toast('خطا: ' + (r && r.error));
      }
    });
    el.querySelectorAll('[data-sk-use]').forEach(b => b.onclick = () => {
      const sid = b.dataset.skUse;
      insertPromptToChat(`از مهارت آفلاین «${sid}» (با skill_load و در صورت نیاز skill_read_ref) استفاده کن و برام این کار رو انجام بده: `);
    });

    const pClose = el.querySelector('#sk-prev-close');
    if (pClose) pClose.onclick = () => { STATE.skillPreview = null; STATE.skillRefPreview = null; renderBody(); };
    const pUse = el.querySelector('#sk-prev-use');
    if (pUse && STATE.skillPreview) pUse.onclick = () => {
      const sid = STATE.skillPreview.id;
      insertPromptToChat(`از مهارت آفلاین «${sid}» (با skill_load و مراجعش) استفاده کن و برام این کار رو انجام بده: `);
    };
    const pCopy = el.querySelector('#sk-prev-copy');
    if (pCopy && STATE.skillPreview) pCopy.onclick = () => {
      const txt = STATE.skillRefPreview ? (STATE.skillRefPreview.content || '') : (STATE.skillPreview.content || '');
      copyText(txt, '📋 متن مهارت کپی شد!');
    };
    const refRoot = el.querySelector('[data-sk-ref-root]');
    if (refRoot) refRoot.onclick = () => { STATE.skillRefPreview = null; renderBody(); };
    el.querySelectorAll('[data-sk-ref]').forEach(rp => rp.onclick = () => {
      if (!STATE.skillPreview) return;
      const rr = callNative('loadSkillRef', STATE.skillPreview.id, rp.dataset.skRef);
      if (rr && rr.ok) { STATE.skillRefPreview = rr; renderBody(); }
      else toast('خطا در خواندن مرجع: ' + (rr && rr.error));
    });

    const rClr = el.querySelector('#sk-res-clr');
    if (rClr) rClr.onclick = () => { STATE.skillOnlineResults = null; renderBody(); };

    el.querySelectorAll('[data-sk-del]').forEach(b => b.onclick = () => {
      const r = callNative('deleteSkill', b.dataset.skDel);
      if (r && r.ok) { loadSkillsData(); toast('حذف شد'); renderBody(); }
    });

    el.querySelector('#sk-online-go').onclick = async () => {
      const q = (el.querySelector('#sk-online-q').value || '').trim();
      STATE.skillQuery = q;
      STATE.skillSearchBusy = true;
      renderBody();
      const r = await callNativeAsync('startSkillSearchOnline', q);
      STATE.skillSearchBusy = false;
      if (r && r.ok) STATE.skillOnlineResults = r.results || [];
      else toast('خطا در جستجو: ' + (r && r.error));
      renderBody();
    };

    const doInstall = async (source, name, key) => {
      STATE.skillInstallBusy = key;
      renderBody();
      const r = await callNativeAsync('startSkillInstallGithub', source, name || '');
      STATE.skillInstallBusy = '';
      if (r && r.ok) {
        haptic(20);
        loadSkillsData();
        toast('✓ نصب شد: ' + (r.title || r.id) + (r.refCount ? (' (+' + r.refCount + ' مرجع)') : ''));
      } else {
        toast('خطا در نصب: ' + (r && r.error));
      }
      renderBody();
    };

    el.querySelector('#sk-gh-go').onclick = () => {
      const src = (el.querySelector('#sk-gh-src').value || '').trim();
      if (!src) return toast('آدرس گیت‌هاب را وارد کن');
      doInstall(src, '', '__manual__');
    };
    el.querySelectorAll('[data-sk-inst]').forEach(b => b.onclick = () => {
      doInstall(b.dataset.skInst, b.dataset.skName || '', b.dataset.skInst);
    });
  }

  function renderApiSection(el) {
    const provs = (STATE.vault && STATE.vault.providers) || [];
    const editing = provs.find(p => p.id === STATE.editingProviderId) || null;
    const gCount = STATE.allModels.filter(m => m.source === 'google').length;

    let html = `
      <div class="ps-card">
        <h3>
          <span>🔌 مرکز API و مدل‌های سفارشی</span>
          <div class="ps-row">
            <span class="ps-chip g">${gCount} مدل بومی گوگل</span>
            <span class="ps-chip ${STATE.splitTunnelActive ? 'g' : 'b'}">${STATE.splitTunnelActive ? '⚡ تونل دوگانه فعال' : 'اتصال مستقیم'}</span>
          </div>
        </h3>
        <p class="ps-hint">همه قابلیت‌های <b>جستجوی زنده، مرورگر ضد-۴۰۴/۴۰۳ با تونل دوگانه، ۱۸ مهارت بومی آفلاین، استودیو زنده ۳بعدی/بازی/انیمیشن/نمودار در چت، Polyfork 3D، ساخت فایل و دیدبان</b> به‌صورت خودکار داخل <b>چت اصلی</b> کار می‌کنند!</p>
        <div class="ps-row">
          ${PROVIDER_PRESETS.map(p => `<button class="ps-btn sm" data-add-preset="${p.key}">+ ${esc(p.label)}</button>`).join('')}
        </div>
      </div>
    `;
    if (editing) html += renderProviderEditor(editing, provs);
    html += `<div class="ps-card"><h3><span>سرویس‌دهنده‌های ثبت‌شده (${provs.length})</span><span class="ps-chip b">${STATE.offlineModels.length} آفلاین</span></h3>`;
    if (provs.length === 0) html += `<p class="ps-hint">هنوز API سفارشی ثبت نشده است.</p>`;
    else {
      for (const p of provs) {
        html += `
          <div class="ps-item">
            <div class="ps-row" style="justify-content:space-between">
              <div><strong>${esc(p.name)}</strong> <span class="ps-chip ${p.enabled ? 'g' : 'r'}">${p.enabled ? 'فعال' : 'خاموش'}</span> <span class="ps-chip b">${esc(p.protocol)}</span> <span class="ps-chip">${esc(p.routeMode)}</span></div>
              <div class="ps-row">
                <button class="ps-btn sm pri" data-edit-prov="${esc(p.id)}">ویرایش</button>
                <button class="ps-btn sm" data-toggle-prov="${esc(p.id)}">${p.enabled ? 'خاموش' : 'روشن'}</button>
                <button class="ps-btn sm err" data-del-prov="${esc(p.id)}">حذف</button>
              </div>
            </div>
            <div class="ps-hint" style="direction:ltr;text-align:left">${esc(p.baseUrl)} · Keys: ${(p.apiKeys || []).length}</div>
            <div class="ps-row">${(p.models || []).map(m => `<span class="ps-chip ${m.pinned ? 'g' : ''}">${esc(m.id)}</span>`).join('')}</div>
          </div>
        `;
      }
    }
    html += `</div>`;
    el.innerHTML = html;

    el.querySelectorAll('[data-add-preset]').forEach(b => b.onclick = () => {
      const pr = PROVIDER_PRESETS.find(x => x.key === b.dataset.addPreset);
      const id = 'prov_' + Date.now().toString(36);
      STATE.vault.providers.push({
        id, name: pr.label, protocol: pr.protocol, baseUrl: pr.baseUrl, apiKeys: [],
        models: (pr.sampleModels || []).map(mid => ({ id: mid, displayName: mid, contextWindow: 1000000, maxOutputTokens: 65536, supportsImages: true, supportsThinking: true, reasoningEffort: 'medium', pinned: true, protocolOverride: '' })),
        routeMode: pr.routeMode || 'direct', relayUrl: '', relayKey: '', allowLocal: !!pr.allowLocal,
        promptCaching: true, enabled: true, fallbackProviderId: '', fallbackModelId: '', customHeaders: {}
      });
      STATE.editingProviderId = id;
      renderBody();
    });
    el.querySelectorAll('[data-edit-prov]').forEach(b => b.onclick = () => { STATE.editingProviderId = b.dataset.editProv; renderBody(); });
    el.querySelectorAll('[data-toggle-prov]').forEach(b => b.onclick = () => {
      const p = STATE.vault.providers.find(x => x.id === b.dataset.toggleProv);
      if (p) { p.enabled = !p.enabled; saveVaultNow(); }
    });
    el.querySelectorAll('[data-del-prov]').forEach(b => b.onclick = () => {
      if (!confirm('حذف شود؟')) return;
      STATE.vault.providers = STATE.vault.providers.filter(x => x.id !== b.dataset.delProv);
      if (STATE.editingProviderId === b.dataset.delProv) STATE.editingProviderId = null;
      saveVaultNow('حذف شد');
    });
    if (editing) bindProviderEditor(el, editing);
  }

  function renderProviderEditor(p, allProvs) {
    return `
      <div class="ps-card" style="border-color:#7c3aed">
        <h3><span>✏️ ویرایش: ${esc(p.name)}</span><button class="ps-btn sm" id="pe-close">بستن</button></h3>
        <div class="ps-grid">
          <div><label class="ps-lbl">نام</label><input class="ps-in" id="pe-name" value="${esc(p.name)}"></div>
          <div><label class="ps-lbl">پروتکل</label><select class="ps-sel ltr" id="pe-proto">${['auto','openai_chat','openai_responses','anthropic','gemini_native'].map(x => `<option value="${x}" ${p.protocol===x?'selected':''}>${x}</option>`).join('')}</select></div>
          <div><label class="ps-lbl">مسیر اتصال</label><select class="ps-sel ltr" id="pe-route"><option value="direct" ${p.routeMode==='direct'?'selected':''}>Direct</option><option value="bridge_wss" ${p.routeMode==='bridge_wss'?'selected':''}>Cloudflare Bridge WSS</option><option value="custom_relay" ${p.routeMode==='custom_relay'?'selected':''}>Custom Relay</option><option value="local" ${p.routeMode==='local'?'selected':''}>Local / LAN</option></select></div>
        </div>
        <div><label class="ps-lbl">Base URL</label><input class="ps-in ltr" id="pe-url" value="${esc(p.baseUrl)}"></div>
        <div><label class="ps-lbl">API Keys (هر خط یک کلید)</label><textarea class="ps-ta mono" id="pe-keys" style="min-height:56px">${esc((p.apiKeys || []).join('\n'))}</textarea></div>
        <div class="ps-grid">
          <div><label class="ps-lbl">Fallback Provider</label><select class="ps-sel" id="pe-fb-prov"><option value="">ندارد</option>${allProvs.filter(x => x.id !== p.id).map(x => `<option value="${esc(x.id)}" ${p.fallbackProviderId===x.id?'selected':''}>${esc(x.name)}</option>`).join('')}</select></div>
          <div><label class="ps-lbl">Fallback Model ID</label><input class="ps-in ltr" id="pe-fb-mod" value="${esc(p.fallbackModelId || '')}"></div>
        </div>
        <div class="ps-row">
          <label class="ps-chip"><input type="checkbox" id="pe-cache" ${p.promptCaching!==false?'checked':''}> Prompt Caching</label>
          <label class="ps-chip"><input type="checkbox" id="pe-local" ${p.allowLocal?'checked':''}> HTTP محلی</label>
        </div>
        <div class="ps-item">
          <div class="ps-row" style="justify-content:space-between">
            <strong>مدل‌ها (${(p.models || []).length})</strong>
            <div class="ps-row"><button class="ps-btn sm ok" id="pe-fetch">📥 /models</button><button class="ps-btn sm pri" id="pe-add-mod">+ دستی</button></div>
          </div>
          ${(p.models || []).map((m, idx) => `
            <div class="ps-item" style="background:#0d1222">
              <div class="ps-grid">
                <div><label class="ps-lbl">Model ID</label><input class="ps-in ltr pm-id" data-i="${idx}" value="${esc(m.id)}"></div>
                <div><label class="ps-lbl">نام نمایشی</label><input class="ps-in pm-dn" data-i="${idx}" value="${esc(m.displayName || m.id)}"></div>
                <div><label class="ps-lbl">Context</label><input class="ps-in ltr pm-ctx" data-i="${idx}" type="number" value="${m.contextWindow || 1000000}"></div>
                <div><label class="ps-lbl">Max Output</label><input class="ps-in ltr pm-out" data-i="${idx}" type="number" value="${m.maxOutputTokens ?? 65536}"></div>
              </div>
              <div class="ps-row" style="justify-content:space-between">
                <div class="ps-row">
                  <label class="ps-chip"><input type="checkbox" class="pm-pin" data-i="${idx}" ${m.pinned!==false?'checked':''}> سنجاق</label>
                  <label class="ps-chip"><input type="checkbox" class="pm-img" data-i="${idx}" ${m.supportsImages!==false?'checked':''}> Vision</label>
                  <label class="ps-chip"><input type="checkbox" class="pm-thk" data-i="${idx}" ${m.supportsThinking!==false?'checked':''}> Thinking</label>
                  <select class="ps-sel ltr pm-eff" data-i="${idx}" style="width:auto;padding:4px 8px">${['off','low','medium','high'].map(ef => `<option value="${ef}" ${(m.reasoningEffort||'medium')===ef?'selected':''}>${ef}</option>`).join('')}</select>
                </div>
                <div class="ps-row">
                  <button class="ps-btn sm ok pm-test" data-i="${idx}">⚡ تست</button>
                  <button class="ps-btn sm err pm-del" data-i="${idx}">✕</button>
                </div>
              </div>
            </div>
          `).join('')}
        </div>
        <div id="pe-test-out"></div>
        <button class="ps-btn pri" id="pe-save">💾 ذخیره و اعمال آنی</button>
      </div>
    `;
  }

  function syncProviderForm(el, p) {
    p.name = el.querySelector('#pe-name').value.trim() || p.id;
    p.protocol = el.querySelector('#pe-proto').value;
    p.routeMode = el.querySelector('#pe-route').value;
    p.baseUrl = el.querySelector('#pe-url').value.trim();
    p.apiKeys = el.querySelector('#pe-keys').value.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    p.fallbackProviderId = el.querySelector('#pe-fb-prov').value;
    p.fallbackModelId = el.querySelector('#pe-fb-mod').value.trim();
    p.promptCaching = el.querySelector('#pe-cache').checked;
    p.allowLocal = el.querySelector('#pe-local').checked;
    el.querySelectorAll('.pm-id').forEach(inp => {
      const i = Number(inp.dataset.i);
      if (!p.models[i]) return;
      p.models[i].id = inp.value.trim();
      p.models[i].displayName = el.querySelector(`.pm-dn[data-i="${i}"]`).value.trim() || p.models[i].id;
      p.models[i].contextWindow = Math.max(4096, Number(el.querySelector(`.pm-ctx[data-i="${i}"]`).value) || 1000000);
      p.models[i].maxOutputTokens = Math.max(0, Number(el.querySelector(`.pm-out[data-i="${i}"]`).value) || 0);
      p.models[i].pinned = el.querySelector(`.pm-pin[data-i="${i}"]`).checked;
      p.models[i].supportsImages = el.querySelector(`.pm-img[data-i="${i}"]`).checked;
      p.models[i].supportsThinking = el.querySelector(`.pm-thk[data-i="${i}"]`).checked;
      p.models[i].reasoningEffort = el.querySelector(`.pm-eff[data-i="${i}"]`).value;
    });
    p.models = p.models.filter(m => m.id);
  }

  function bindProviderEditor(el, p) {
    el.querySelector('#pe-close').onclick = () => { STATE.editingProviderId = null; renderBody(); };
    el.querySelector('#pe-add-mod').onclick = () => {
      syncProviderForm(el, p);
      p.models.push({ id: '', displayName: '', contextWindow: 1000000, maxOutputTokens: 65536, supportsImages: true, supportsThinking: true, reasoningEffort: 'medium', pinned: true, protocolOverride: '' });
      renderBody();
    };
    el.querySelector('#pe-fetch').onclick = () => {
      syncProviderForm(el, p);
      setTimeout(() => {
        const res = callNative('fetchProviderModels', JSON.stringify(p));
        if (res && res.ok && Array.isArray(res.models)) {
          const ex = new Set(p.models.map(x => x.id));
          let added = 0;
          for (const m of res.models.slice(0, 60)) {
            if (!ex.has(m.id)) {
              p.models.push({ id: m.id, displayName: m.displayName || m.id, contextWindow: m.contextWindow || 1000000, maxOutputTokens: m.maxOutputTokens || 65536, supportsImages: true, supportsThinking: true, reasoningEffort: 'medium', pinned: added < 6, protocolOverride: '' });
              added++;
            }
          }
          toast(`✓ ${res.models.length} مدل یافت شد (${added} جدید)`);
          renderBody();
        } else toast('خطا: ' + (res && res.error));
      }, 25);
    };
    el.querySelectorAll('.pm-del').forEach(b => b.onclick = () => { syncProviderForm(el, p); p.models.splice(Number(b.dataset.i), 1); renderBody(); });
    el.querySelectorAll('.pm-test').forEach(b => b.onclick = () => {
      syncProviderForm(el, p);
      const m = p.models[Number(b.dataset.i)];
      if (!m || !m.id) return toast('Model ID خالی است');
      setTimeout(() => {
        const res = callNative('testProviderLive', JSON.stringify(p), m.id);
        const box = el.querySelector('#pe-test-out');
        if (box) box.innerHTML = `<pre class="ps-pre">${esc(JSON.stringify(res, null, 2))}</pre>`;
        toast(res && res.ok ? `✓ موفق (${res.latencyMs}ms)` : `✕ خطا (HTTP ${res && res.httpStatus || '?'})`);
      }, 25);
    });
    el.querySelector('#pe-save').onclick = () => { syncProviderForm(el, p); saveVaultNow('✓ ذخیره و اعمال آنی شد!'); };
  }

  function renderMcpSection(el) {
    const cfg = STATE.mcpConfig || { mcpServers: {} };
    const servers = cfg.mcpServers || {};
    const names = Object.keys(servers);
    el.innerHTML = `
      <div class="ps-card">
        <h3><span>🧩 سرورهای MCP (۲۶ ابزار بومی + Polyfork 3D)</span><span class="ps-chip g">${names.length} سرور</span></h3>
        <p class="ps-hint">سرور بومی <b>pol-agent</b> شامل جستجوی وب، تحقیق ۳۰روزه، یوتیوب، Hugging Face، مهارت‌ها، Polyfork 3D، استودیو زنده در چت و مرورگر با تونل دوگانه به‌صورت خودکار فعال است.</p>
        <div class="ps-row">
          <button class="ps-btn pri" id="mcp-install-native">⚡ نصب MCPهای بومی پل</button>
          <button class="ps-btn ok" id="mcp-install-polyfork">🧊 نصب Polyfork 3D MCP</button>
          <button class="ps-btn" id="mcp-doctor-fix">🩺 دکتر MCP + تعمیر</button>
        </div>
        ${STATE.doctor ? `<div class="ps-item">${(STATE.doctor.checks || []).map(c => `<div class="ps-row" style="justify-content:space-between"><span>${c.ok ? '✅' : '⚠️'} <b>${esc(c.label)}</b></span><span class="ps-hint" style="direction:ltr">${esc(c.detail)}</span></div>`).join('')}</div>` : ''}
      </div>
      <div class="ps-card">
        <h3><span>سرورهای نصب‌شده (${names.length})</span></h3>
        ${names.map(n => {
          const s = servers[n] || {};
          const disabled = !!s.disabled;
          const target = s.serverUrl || s.url || (s.command + ' ' + (s.args || []).join(' '));
          return `<div class="ps-item"><div class="ps-row" style="justify-content:space-between"><div><strong>${esc(n)}</strong> <span class="ps-chip ${disabled ? 'r' : 'g'}">${disabled ? 'خاموش' : 'فعال'}</span></div><div class="ps-row"><button class="ps-btn sm ok" data-mcp-test="${esc(n)}">🧪 تست</button><button class="ps-btn sm" data-mcp-log="${esc(n)}">📜 لاگ</button><button class="ps-btn sm" data-mcp-toggle="${esc(n)}">${disabled ? 'روشن' : 'خاموش'}</button><button class="ps-btn sm err" data-mcp-del="${esc(n)}">✕</button></div></div><div class="ps-hint" style="direction:ltr;text-align:left;word-break:break-all">${esc(target)}</div></div>`;
        }).join('')}
        ${STATE.activeMcpTestRes ? `<pre class="ps-pre">${esc(JSON.stringify(STATE.activeMcpTestRes, null, 2))}</pre>` : ''}
        ${STATE.activeMcpLog ? `<pre class="ps-pre">${esc(STATE.activeMcpLog)}</pre>` : ''}
      </div>
      <div class="ps-card">
        <h3><span>📝 ویرایش دستی mcp_config.json</span></h3>
        <textarea class="ps-ta mono" id="mcp-raw" style="min-height:140px">${esc(JSON.stringify(cfg, null, 2))}</textarea>
        <button class="ps-btn pri" id="mcp-raw-save">ذخیره JSON</button>
      </div>
    `;
    el.querySelector('#mcp-install-native').onclick = () => {
      const r = callNative('installBuiltinMcps');
      if (r && r.ok) { STATE.mcpConfig = r.config; toast('✓ نصب شد'); renderBody(); }
    };
    el.querySelector('#mcp-install-polyfork').onclick = () => {
      const r = callNative('installPolyforkMcp');
      if (r && r.ok) { STATE.mcpConfig = r.config; haptic(16); toast('🧊 Polyfork 3D MCP با موفقیت اضافه شد!'); renderBody(); }
      else toast('خطا: ' + (r && r.error));
    };
    el.querySelector('#mcp-doctor-fix').onclick = () => { STATE.doctor = callNative('runMcpDoctor', true); renderBody(); };
    el.querySelectorAll('[data-mcp-toggle]').forEach(b => b.onclick = () => {
      const n = b.dataset.mcpToggle; STATE.mcpConfig.mcpServers[n].disabled = !STATE.mcpConfig.mcpServers[n].disabled;
      callNative('saveMcpConfig', JSON.stringify(STATE.mcpConfig)); renderBody();
    });
    el.querySelectorAll('[data-mcp-del]').forEach(b => b.onclick = () => {
      delete STATE.mcpConfig.mcpServers[b.dataset.mcpDel];
      callNative('saveMcpConfig', JSON.stringify(STATE.mcpConfig)); renderBody();
    });
    el.querySelectorAll('[data-mcp-test]').forEach(b => b.onclick = () => {
      setTimeout(() => { STATE.activeMcpTestRes = callNative('testMcpServer', b.dataset.mcpTest, '', '{}'); renderBody(); }, 25);
    });
    el.querySelectorAll('[data-mcp-log]').forEach(b => b.onclick = () => {
      const r = callNative('readMcpLog', b.dataset.mcpLog);
      STATE.activeMcpLog = (r && r.log) || '(خالی)'; renderBody();
    });
    el.querySelector('#mcp-raw-save').onclick = () => {
      try {
        const parsed = JSON.parse(el.querySelector('#mcp-raw').value);
        callNative('saveMcpConfig', JSON.stringify(parsed));
        STATE.mcpConfig = parsed; toast('✓ ذخیره شد'); renderBody();
      } catch (e) { toast('خطای JSON'); }
    };
  }

  function renderStageSection(el) {
    const entries = STATE.workspace || [];
    const dels = STATE.deliverables || [];
    el.innerHTML = `
      <div class="ps-card">
        <h3><span>📦 فایل‌های تولیدشده از چت (${dels.length})</span><span class="ps-chip g">Downloads</span></h3>
        ${dels.length === 0 ? '<p class="ps-hint">هر وقت تو چت اصلی از هوش مصنوعی بخوای برات پاورپوینت، PDF، سایت، کاروسل یا استودیو تعاملی بسازه، آرشیوش هم اینجا ذخیره می‌شه.</p>' : dels.map(it => `
          <div class="ps-item">
            <div class="ps-row" style="justify-content:space-between">
              <div><strong>${esc(it.title)}</strong> <span class="ps-chip p">${esc(it.type)}</span> <span class="ps-chip">${fmtSize(it.sizeBytes)}</span></div>
              <div class="ps-row">
                ${it.previewUrl ? `<button class="ps-btn sm pri" data-del-prev="${esc(it.previewUrl)}" data-del-t="${esc(it.title)}">▶ پیش‌نمایش</button>` : ''}
                <button class="ps-btn sm ok" data-del-dl="${esc(it.id)}">⬇ دانلود</button>
              </div>
            </div>
          </div>
        `).join('')}
      </div>
      <div class="ps-card">
        <h3><span>🚀 پروژه‌ها و استودیوهای Workspace (${entries.length})</span><span class="ps-chip b" style="direction:ltr">${esc(STATE.stageUrl || '')}</span></h3>
        ${STATE.qaResult ? `<div class="ps-item">${STATE.qaResult.imageBase64 ? `<img src="data:image/png;base64,${STATE.qaResult.imageBase64}" style="width:100%;max-height:200px;object-fit:contain;border-radius:10px;background:#000">` : ''}<pre class="ps-pre">${esc(JSON.stringify(STATE.qaResult.logs || [], null, 2))}</pre></div>` : ''}
        ${entries.length === 0 ? '<p class="ps-hint">پروژه‌ای وجود ندارد.</p>' : entries.map(e => `
          <div class="ps-item">
            <div><strong>${e.isDir ? '📁' : '📄'} ${esc(e.path)}</strong> <span class="ps-chip">${fmtSize(e.size)}</span></div>
            <div class="ps-row">
              <button class="ps-btn sm pri" data-st-fs="${esc(e.previewUrl)}" data-st-t="${esc(e.path)}">▶ پیش‌نمایش</button>
              <button class="ps-btn sm ok" data-st-qa="${esc(e.previewUrl)}">🔍 QA</button>
              <button class="ps-btn sm" data-pkg="zip" data-p="${esc(e.path)}">📦 ZIP</button>
              <button class="ps-btn sm" data-pkg="pwa" data-p="${esc(e.path)}">📲 PWA</button>
              <button class="ps-btn sm warn" data-pkg="apk" data-p="${esc(e.path)}">🤖 APK</button>
            </div>
          </div>
        `).join('')}
      </div>
    `;
    el.querySelectorAll('[data-del-prev]').forEach(b => b.onclick = () => openFullscreenStage(b.dataset.delPrev, b.dataset.delT));
    el.querySelectorAll('[data-del-dl]').forEach(b => b.onclick = () => {
      const r = callNative('redownloadDeliverable', b.dataset.delDl);
      toast(r && r.ok ? ('✓ ذخیره شد: ' + r.filename) : ('خطا: ' + (r && r.error)));
    });
    el.querySelectorAll('[data-st-fs]').forEach(b => b.onclick = () => openFullscreenStage(b.dataset.stFs, b.dataset.stT));
    el.querySelectorAll('[data-st-qa]').forEach(b => b.onclick = () => {
      setTimeout(() => { STATE.qaResult = callNative('runVisualQa', b.dataset.stQa, 1080, 720); renderBody(); }, 25);
    });
    el.querySelectorAll('[data-pkg]').forEach(b => b.onclick = () => {
      setTimeout(() => {
        const r = callNative('packageArtifact', b.dataset.pkg, b.dataset.p, b.dataset.p.split('/').pop().replace(/\.[^.]+$/, ''));
        toast(r && r.ok ? ('✓ انجام شد: ' + (r.filename || 'OK')) : ('خطا: ' + (r && r.error)));
      }, 25);
    });
  }

  function renderSettingsSection(el) {
    const s = (STATE.vault && STATE.vault.settings) || {};
    const gw = STATE.telemetry || {};
    const watchers = STATE.watchers || [];
    const snaps = STATE.snapshots || [];

    el.innerHTML = `
      <div class="ps-card glow">
        <h3><span>🖤 ظاهر OLED، ویبره و تونل دوگانه</span><span class="ps-chip p">v1.0.8</span></h3>
        <div class="ps-row">
          <span class="ps-chip ${STATE.splitTunnelActive ? 'g' : 'b'}">${STATE.splitTunnelActive ? '⚡ تونل دوگانه فعال (ایران مستقیم · جهانی/گوگل از کلودفلر)' : '🌐 اتصال مستقیم (برای سایت‌های تحریمی پل کلودفلر را وصل کن)'}</span>
        </div>
        <div class="ps-row">
          <button class="ps-btn ${STATE.prefs.theme === 'oled' ? 'pri' : ''}" data-th="oled">🖤 True OLED Black</button>
          <button class="ps-btn ${STATE.prefs.theme === 'cyber' ? 'pri' : ''}" data-th="cyber">🌌 Cyber Obsidian</button>
          <button class="ps-btn ${STATE.prefs.theme === 'native' ? 'pri' : ''}" data-th="native">⚪ Native</button>
        </div>
        <label class="ps-chip"><input type="checkbox" id="pref-haptic" ${STATE.prefs.haptics ? 'checked' : ''}> 📳 ویبره لمسی نرم (Micro-Haptic)</label>
      </div>

      <div class="ps-card">
        <h3><span>🔑 کلیدهای اختیاری ابزارهای پیشرفته (بدون نیاز به کلید هم کار می‌کنند)</span></h3>
        <div class="ps-grid">
          <div><label class="ps-lbl">TranscriptAPI Key (پشتیبان یوتیوب)</label><input class="ps-in ltr" id="ok-tr" type="password" value="${esc(STATE.optionalKeys.transcriptApiKey || '')}" placeholder="اختیاری..."></div>
          <div><label class="ps-lbl">OpenRouter Key (حالت آیکون 3D تصویری)</label><input class="ps-in ltr" id="ok-or" type="password" value="${esc(STATE.optionalKeys.openrouterKey || '')}" placeholder="اختیاری..."></div>
        </div>
        <button class="ps-btn ok" id="ok-save">💾 ذخیره کلیدهای اختیاری</button>
      </div>

      <div class="ps-card">
        <h3><span>👀 دیدبان‌های خودکار فعال (${watchers.length})</span></h3>
        ${watchers.length === 0 ? '<p class="ps-hint">در چت اصلی بگو مثلاً: «هر ۳۰ دقیقه قیمت این صفحه ترب رو چک کن اگه زیر ۵۰ میلیون اومد خبرم کن».</p>' : watchers.map(w => `
          <div class="ps-item">
            <div class="ps-row" style="justify-content:space-between">
              <div><strong>${esc(w.name)}</strong> <span class="ps-chip ${w.lastStatus === 'triggered' ? 'g' : 'b'}">${esc(w.lastStatus || 'active')}</span> <span class="ps-chip">هر ${w.intervalMin}د</span></div>
              <div class="ps-row">
                <button class="ps-btn sm pri" data-wt-chk="${esc(w.id)}" ${STATE.watcherBusyId === w.id ? 'disabled' : ''}>${STATE.watcherBusyId === w.id ? '⏳' : '⚡ چک'}</button>
                <button class="ps-btn sm" data-wt-tog="${esc(w.id)}" data-en="${w.enabled ? '1' : '0'}">${w.enabled ? 'خاموش' : 'روشن'}</button>
                <button class="ps-btn sm err" data-wt-del="${esc(w.id)}">✕</button>
              </div>
            </div>
            <div class="ps-hint">${esc(w.condition || w.url)} · ${fmtRelTime(w.lastCheckedMs)}</div>
          </div>
        `).join('')}
      </div>

      <div class="ps-card">
        <h3><span>🔐 بکاپ رمزنگاری‌شده (.polbackup · AES-256-GCM)</span></h3>
        <div class="ps-row">
          <input class="ps-in" id="bk-pass" type="password" placeholder="رمز بکاپ (حداقل ۴ کاراکتر)" style="flex:1">
          <button class="ps-btn ok" id="bk-exp">⬇ خروجی بکاپ</button>
        </div>
        <input type="file" id="bk-file" accept=".polbackup,.json,application/json" style="color:#cbd5e1;font-size:12px">
        <textarea class="ps-ta mono" id="bk-in" style="min-height:52px" placeholder='{"format":"polbackup",...}'></textarea>
        <button class="ps-btn warn" id="bk-imp">⬆ بازیابی تنظیمات و کلیدها</button>
      </div>

      <div class="ps-card">
        <h3><span>📊 تله‌متری و موتور رهاشده</span></h3>
        <div class="ps-grid">
          <div class="ps-stat"><b>${gw.requests || 0}</b><small>درخواست‌ها</small></div>
          <div class="ps-stat"><b>${Math.round(((gw.promptTokens||0)+(gw.completionTokens||0))/1000)}K</b><small>توکن‌ها</small></div>
          <div class="ps-stat"><b>${Math.round((gw.firewallSavedTokens||0)/1000)}K</b><small>صرفه‌جویی</small></div>
        </div>
        <div class="ps-grid">
          <div><label class="ps-lbl">GOMEMLIMIT MB</label><input class="ps-in ltr" id="set-gomem" type="number" value="${s.goMemLimitMb ?? 1536}" min="384" max="4096"></div>
          <div><label class="ps-lbl">دورهای Auto-Continue</label><input class="ps-in ltr" id="set-ac-rnd" type="number" value="${s.maxAutoContinueRounds ?? 4}" min="0" max="10"></div>
        </div>
        <div class="ps-row">
          <label class="ps-chip"><input type="checkbox" id="set-unleashed" ${s.unleashedMode!==false?'checked':''}> Unleashed</label>
          <label class="ps-chip"><input type="checkbox" id="set-ac" ${s.autoContinueOnLength!==false?'checked':''}> Auto-Continue</label>
          <label class="ps-chip"><input type="checkbox" id="set-fw" ${s.tokenFirewallEnabled!==false?'checked':''}> Token Firewall</label>
          <label class="ps-chip"><input type="checkbox" id="set-notif" ${s.backgroundNotifications!==false?'checked':''}> اعلان پس‌زمینه</label>
        </div>
        <button class="ps-btn pri" id="set-save">💾 ذخیره موتور</button>
      </div>

      <div class="ps-card">
        <h3><span>⏪ اسنپ‌شات پروژه‌ها (${snaps.length})</span></h3>
        <div class="ps-row">
          <input class="ps-in" id="sn-lbl" placeholder="برچسب اسنپ‌شات" style="flex:1">
          <button class="ps-btn ok" id="sn-create">📸 ثبت</button>
        </div>
        ${snaps.map(sn => `<div class="ps-item"><div class="ps-row" style="justify-content:space-between"><strong>${esc(sn.label)}</strong><button class="ps-btn sm warn" data-sn-rest="${esc(sn.id)}">⏪ بازگشت</button></div></div>`).join('')}
      </div>
    `;

    el.querySelectorAll('[data-th]').forEach(b => b.onclick = () => { haptic(12); applyTheme(b.dataset.th); renderBody(); });
    el.querySelector('#pref-haptic').onchange = (e) => { STATE.prefs.haptics = e.target.checked; savePrefs(STATE.prefs); };
    el.querySelector('#ok-save').onclick = () => {
      const payload = {
        transcriptApiKey: (el.querySelector('#ok-tr').value || '').trim(),
        openrouterKey: (el.querySelector('#ok-or').value || '').trim()
      };
      const r = callNative('saveOptionalKeys', JSON.stringify(payload));
      if (r && r.ok) { STATE.optionalKeys = payload; toast('✓ کلیدهای اختیاری ذخیره شد'); }
      else toast('خطا: ' + (r && r.error));
    };
    el.querySelectorAll('[data-wt-chk]').forEach(b => b.onclick = async () => {
      STATE.watcherBusyId = b.dataset.wtChk; renderBody();
      const r = await callNativeAsync('startWatcherCheck', b.dataset.wtChk);
      STATE.watcherBusyId = null;
      const lst = callNative('listWatchers'); if (lst && lst.ok) STATE.watchers = lst.watchers || [];
      toast(r && r.ok ? (r.triggered ? '🔔 ' + r.reason : '✓ ' + r.reason) : 'خطا');
      renderBody();
    });
    el.querySelectorAll('[data-wt-tog]').forEach(b => b.onclick = () => {
      const r = callNative('toggleWatcher', b.dataset.wtTog, b.dataset.en !== '1');
      if (r && r.ok) { STATE.watchers = r.watchers || []; renderBody(); }
    });
    el.querySelectorAll('[data-wt-del]').forEach(b => b.onclick = () => {
      const r = callNative('deleteWatcher', b.dataset.wtDel);
      if (r && r.ok) { STATE.watchers = r.watchers || []; renderBody(); }
    });
    el.querySelector('#bk-exp').onclick = () => {
      const r = callNative('exportBackup', el.querySelector('#bk-pass').value);
      toast(r && r.ok ? ('🔐 ذخیره شد: ' + r.filename) : ('خطا: ' + (r && r.error)));
    };
    el.querySelector('#bk-file').onchange = (e) => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      const rd = new FileReader(); rd.onload = () => { el.querySelector('#bk-in').value = String(rd.result || ''); }; rd.readAsText(f);
    };
    el.querySelector('#bk-imp').onclick = () => {
      const r = callNative('importBackup', el.querySelector('#bk-in').value.trim(), el.querySelector('#bk-pass').value);
      if (r && r.ok) { loadAll(); toast('✓ بازیابی شد!'); renderBody(); }
      else toast('خطا: ' + (r && r.error));
    };
    el.querySelector('#set-save').onclick = () => {
      STATE.vault.settings = Object.assign(STATE.vault.settings || {}, {
        unleashedMode: el.querySelector('#set-unleashed').checked,
        goMemLimitMb: Math.max(384, Math.min(4096, Number(el.querySelector('#set-gomem').value) || 1536)),
        autoContinueOnLength: el.querySelector('#set-ac').checked,
        maxAutoContinueRounds: Math.max(0, Math.min(10, Number(el.querySelector('#set-ac-rnd').value) || 4)),
        tokenFirewallEnabled: el.querySelector('#set-fw').checked,
        backgroundNotifications: el.querySelector('#set-notif').checked
      });
      saveVaultNow('✓ ذخیره شد');
    };
    el.querySelector('#sn-create').onclick = () => {
      const r = callNative('createSnapshot', '', el.querySelector('#sn-lbl').value.trim());
      if (r && r.ok) { toast('📸 ثبت شد'); loadAll(); renderBody(); }
    };
    el.querySelectorAll('[data-sn-rest]').forEach(b => b.onclick = () => {
      if (!confirm('بازگشت؟')) return;
      const r = callNative('restoreSnapshot', b.dataset.snRest);
      if (r && r.ok) { toast('⏪ بازگردانی شد'); loadAll(); renderBody(); }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountShell, { once: true });
  else mountShell();
})();
