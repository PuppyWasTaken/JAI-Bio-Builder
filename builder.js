const CSS_URL = 'https://raw.githubusercontent.com/PuppyWasTaken/JAI-Bio-Builder/main/jai_site_stylesheet.css';


// Allow the builder to edit the iframe DOM, but never run scripts from the markup.
const richEditorFrame = document.getElementById('rich-editor-frame');
function initBuilder() {
const editorDoc = richEditorFrame.contentDocument;
const richEditor = editorDoc?.getElementById('rich-editor');
if (!richEditor) return;
richEditorFrame.removeEventListener('load', initBuilder);
const editorWindow = editorDoc.defaultView;

// Load the catalog's web fonts for the builder only; exports use JanitorAI's fonts.
const FONT_STYLESHEETS = [
  'https://tigerdropped.github.io/tigerfonts/fonts.css',
  'https://fonts.googleapis.com/css2?family=Press+Start+2P&display=swap'
];
const fontStylesheetLinks = FONT_STYLESHEETS.map(href => `<link rel="stylesheet" href="${href}">`).join('');
editorDoc.head.insertAdjacentHTML('beforeend', fontStylesheetLinks);

// An editable link should not navigate away from the editor document.
function preventEditorLinkNavigation(event) {
  if (event.target.closest?.('a[href], area[href], a[*|href]')) event.preventDefault();
}
richEditor.addEventListener('click', preventEditorLinkNavigation);
richEditor.addEventListener('auxclick', preventEditorLinkNavigation);
richEditor.addEventListener('dragover', event => {
  if (event.dataTransfer?.types.includes('Files')) event.preventDefault();
});
richEditor.addEventListener('drop', event => {
  if (event.dataTransfer?.types.includes('Files')) event.preventDefault();
});
const sourceEditor = document.getElementById('source-editor');
const previewFrame = document.getElementById('preview-frame');
const editorPane = document.getElementById('editor-pane');
const htmlPane = document.getElementById('html-pane');
const previewPane = document.getElementById('preview-pane');
const statusEl     = document.getElementById('status');
const colorSwatch  = document.getElementById('color-swatch');
const colorInput   = document.getElementById('color-input');
const colorNativePicker = document.getElementById('color-native-picker');
const fontSizeDisp = document.getElementById('font-size-display');
const classSearch  = document.getElementById('class-search');
const classCategory = document.getElementById('class-category');
const classSort     = document.getElementById('class-sort');
const classListEl  = document.getElementById('class-list');
const panelStatus  = document.getElementById('panel-status-text');
const classPanel   = document.getElementById('class-panel');


const THEME_KEY = 'jaiBioBuilder_theme';
const themeSelect = document.getElementById('theme-select');
const BUILDER_THEMES = new Set([
  'brown', 'midnight', 'cream', 'white', 'green-pink', 'retro', 'forest', 'charcoal',
  'synthwave', 'pastel-cute', 'holiday-light', 'holiday-dark'
]);

function applyTheme(theme, persist = true) {
  const nextTheme = BUILDER_THEMES.has(theme) ? theme : 'brown';
  document.body.dataset.theme = nextTheme;
  // Read the theme tokens directly; computed colours on the iframe can still be transitioning.
  const frameStyle = getComputedStyle(richEditorFrame);
  editorDoc.body.style.backgroundColor = frameStyle.getPropertyValue('--ui-bg').trim();
  editorDoc.body.style.color = frameStyle.getPropertyValue('--ui-text').trim();
  if (themeSelect) themeSelect.value = nextTheme;
  if (persist) {
    try { localStorage.setItem(THEME_KEY, nextTheme); } catch (e) {}
  }
}

let initialTheme = 'brown';
try {
  const savedTheme = localStorage.getItem(THEME_KEY);
  if (BUILDER_THEMES.has(savedTheme)) initialTheme = savedTheme;
} catch (e) {}
applyTheme(initialTheme, false);
if (themeSelect) themeSelect.addEventListener('change', () => applyTheme(themeSelect.value));

const HEADER_COLLAPSED_KEY = 'jaiBioBuilder_headerCollapsed';
const topbar = document.getElementById('topbar');
const headerCollapseBtn = document.getElementById('header-collapse-btn');
function setHeaderCollapsed(collapsed, persist = true) {
  if (!topbar || !headerCollapseBtn) return;
  topbar.classList.toggle('collapsed', collapsed);
  headerCollapseBtn.setAttribute('aria-expanded', String(!collapsed));
  headerCollapseBtn.setAttribute('aria-label', collapsed ? 'Expand header' : 'Collapse header');
  headerCollapseBtn.title = collapsed ? 'Expand header' : 'Collapse header';
  if (persist) {
    try { localStorage.setItem(HEADER_COLLAPSED_KEY, collapsed ? '1' : '0'); } catch (e) {}
  }
}
let initialHeaderCollapsed = false;
try { initialHeaderCollapsed = localStorage.getItem(HEADER_COLLAPSED_KEY) === '1'; } catch (e) {}
setHeaderCollapsed(initialHeaderCollapsed, false);
if (headerCollapseBtn) {
  headerCollapseBtn.addEventListener('click', () => setHeaderCollapsed(!topbar.classList.contains('collapsed')));
}

const pageInfoEl     = document.getElementById('page-info');
const pagePrevBtn    = document.getElementById('page-prev');
const pageNextBtn    = document.getElementById('page-next');
const pageSizeSelect = document.getElementById('page-size-select');
let pageSize        = parseInt(pageSizeSelect.value, 10); 
let currentPage      = 1;
let filteredClasses  = []; 

let savedRange = null;
let colorMode  = 'text';
let allClasses = [];
let rawCSS     = '';
let previewBg  = 'rgb(29,12,49)';
previewFrame.style.background = previewBg;

const FAV_KEY = 'jaiBioBuilder_favClasses';
let favClasses = new Set();
try { favClasses = new Set(JSON.parse(localStorage.getItem(FAV_KEY) || '[]')); } catch(e) {}
let activeTab = 'all';

function saveFavorites() {
  try { localStorage.setItem(FAV_KEY, JSON.stringify([...favClasses])); } catch(e) {}
}
function isFavorite(name) { return favClasses.has(name); }
function toggleFavorite(name) {
  const nowFavorite = !favClasses.has(name);
  if (nowFavorite) favClasses.add(name); else favClasses.delete(name);
  saveFavorites();
  updateFavCount();

  if (activeTab === 'all') {
    classListEl.querySelectorAll('.fav-btn').forEach(btn => {
      if (btn.dataset.className !== name) return;
      btn.classList.toggle('faved', nowFavorite);
      btn.textContent = nowFavorite ? '★' : '☆';
      btn.title = nowFavorite ? 'Remove from favorites' : 'Add to favorites';
      btn.setAttribute('aria-pressed', String(nowFavorite));
    });
    return;
  }

  const scrollTop = classListEl.scrollTop;
  recomputeFilteredClasses();
  renderPage();
  classListEl.scrollTop = scrollTop;
  requestAnimationFrame(() => { classListEl.scrollTop = scrollTop; });
}
function updateFavCount() {
  const el = document.getElementById('fav-count');
  const count = allClasses.filter(c => favClasses.has(c.name)).length;
  if (el) el.textContent = `(${count})`;
}
function getBaseClasses() {
  return activeTab === 'favorites'
    ? allClasses.filter(c => favClasses.has(c.name))
    : allClasses;
}
function recomputeFilteredClasses() {
  const q = classSearch.value.trim().toLowerCase();
  const base = getBaseClasses();
  filteredClasses = base.filter(c =>
    (classCategory.value === 'all' || c.categories.has(classCategory.value)) &&
    (!q || c.nameLower.includes(q) || c.cssLower.includes(q))
  );
  if (classSort.value !== 'source') {
    const direction = classSort.value === 'desc' ? -1 : 1;
    filteredClasses.sort((a, b) => direction * a.name.localeCompare(b.name, undefined, { numeric: true }));
  }
}
function applyTabFilter() {
  if (activeTab === 'custom') return;
  recomputeFilteredClasses();
  currentPage = 1;
  renderPage();
  classListEl.scrollTop = 0;
}


function debounce(fn, wait) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), wait);
  };
}
const debouncedApplyTabFilter = debounce(applyTabFilter, 150);

colorSwatch.style.background = colorInput.value;

const ROOT_VARS = `:root {
  --colour-black: #000;
  --colour-black-a05: #0000000d;
  --colour-black-a10: #0000001a;
  --colour-black-a15: #00000026;
  --colour-black-a20: #0003;
  --colour-black-a30: #0000004d;
  --colour-black-a40: #0006;
  --colour-black-a50: #00000080;
  --colour-black-a70: #000000b3;
  --colour-black-a80: #000c;
  --colour-white: #fff;
  --colour-white-a02: #ffffff05;
  --colour-white-a05: #ffffff0d;
  --colour-white-a08: #ffffff14;
  --colour-white-a10: #ffffff1a;
  --colour-white-a15: #ffffff26;
  --colour-white-a20: #fff3;
  --colour-white-a25: #ffffff40;
  --colour-white-a30: #ffffff4d;
  --colour-white-a35: #ffffff59;
  --colour-white-a40: #fff6;
  --colour-white-a45: #ffffff73;
  --colour-white-a50: #ffffff80;
  --colour-white-a60: #fff9;
  --colour-white-a70: #ffffffb3;
  --colour-white-a80: #fffc;
  --colour-white-a90: #ffffffe6;
  --colour-white-a95: #fffffff2;
  --colour-grey-900: #1c1c1e;
  --colour-grey-800: #202123;
  --colour-grey-700: #252629;
  --colour-grey-600: #2a2b2e;
  --colour-grey-550: #313338;
  --colour-grey-500: #4c4e53;
  --colour-grey-450: #5a5c63;
  --colour-grey-400: #6e7179;
  --colour-grey-300: #93959c;
  --colour-grey-200: #b8b9be;
  --colour-grey-100: #dddee0;
  --colour-grey-50: #fafafa;
  --colour-zinc-600: #52525b;
  --colour-zinc-700: #3f3f46;
  --colour-pink-900: #251425;
  --colour-pink-800: #3e213d;
  --colour-pink-700: #7b437a;
  --colour-pink-600: #b964b7;
  --colour-pink-500: #f786f4;
  --colour-pink-500-a30: #f786f44d;
  --colour-pink-500-a40: #f786f466;
  --colour-pink-500-a50: #f786f480;
  --colour-pink-400: #f9a4f7;
  --colour-pink-300: #fbc3fa;
  --colour-pink-200: #fde0fc;
  --colour-purple-950: #2a2429;
  --colour-purple-900: #1a1726;
  --colour-purple-800: #2b2640;
  --colour-purple-700: #574c7f;
  --colour-purple-600: #8273bf;
  --colour-purple-500: #ae99ff;
  --colour-purple-500-a20: #ae99ff33;
  --colour-purple-500-a30: #ae99ff4d;
  --colour-purple-500-a50: #ae99ff80;
  --colour-purple-400: #c2b3ff;
  --colour-purple-300: #d7ccff;
  --colour-purple-200: #eae5ff;
  --colour-purple-100: #f3f0ff;
  --colour-purple-badge: #8400ff;
  --colour-purple-vivid: #a0f;
  --colour-purple-dim: #796ab1;
  --colour-purple-dim-a40: #796ab166;
  --colour-purple-50: #eae4f5;
  --colour-red-900: #9b2c2c;
  --colour-red-900-a40: #9b2c2c66;
  --colour-red-800: #c53030;
  --colour-red-700: #e53e3e;
  --colour-red-600: #dc2626;
  --colour-red-500: #ef4444;
  --colour-red-500-a30: #ef44444d;
  --colour-red-500-a50: #ef444480;
  --colour-red-400: #f87171;
  --colour-red-300: #fca5a5;
  --colour-coral-500: #ff6464;
  --colour-coral-500-a60: #ff646499;
  --colour-amber-400: #fbbf24;
  --colour-gold-300: #d4af37;
  --colour-gold-500: #ffd900;
  --colour-gold-500-a60: #ffd90099;
  --colour-blue-500: #0af;
  --colour-blue-400: #60a5fa;
  --colour-blue-300: #8cb4dc;
  --colour-blue-200: #8cbef0;
  --colour-blurple-700: #4752c4;
  --colour-blurple-500: #5865f2;
  --colour-blurple-500-a05: #5865f20d;
  --colour-blurple-500-a10: #5865f21a;
  --colour-blurple-500-a20: #5865f233;
  --colour-blurple-500-a30: #5865f24d;
  --colour-blurple-500-a40: #5865f266;
  --colour-blurple-400: #667eea;
  --colour-blurple-300: #7289da;
  --colour-green-500: #38a169;
  --colour-green-500-a10: #38a1691a;
  --colour-green-500-a30: #38a1694d;
  --colour-green-lime: #37ff00;
  --colour-green-neon: #92ff77;
  --colour-green-neon-a10: #92ff771a;
  --colour-green-neon-a20: #92ff7733;
  --colour-green-neon-a30: #92ff774d;
  --colour-green-neon-a50: #92ff7780;
  --colour-green-neon-a90: #92ff77e6;
  --colour-cyan-500: #00d4ff;
  --colour-cyan-400: #00f0ff;
  --colour-mint-400: #84ddb0;
  --colour-grey-950-a60: #12121299;
  --backdrop-overlay: var(--colour-black-a50);
  --backdrop-primary: var(--colour-black-a80);
  --backdrop-secondary: var(--colour-black-a40);
  --backdrop-tertiary: var(--colour-black-a70);
  --backdrop-panel: var(--colour-grey-950-a60);
  --bg-black: var(--colour-black);
  --bg-dark: var(--colour-grey-900);
  --bg-inverse: var(--colour-white-a05);
  --bg-primary: var(--colour-grey-550);
  --bg-secondary: var(--colour-grey-600);
  --bg-tertiary: var(--colour-grey-550);
  --bg-purple: var(--colour-purple-700);
  --bg-purple-dark: var(--colour-purple-950);
  --bg-shimmer: var(--colour-purple-800);
  --text-primary: var(--colour-white);
  --text-secondary: var(--colour-white-a50);
  --text-tertiary: var(--colour-white-a90);
  --text-accent: var(--colour-pink-500);
  --text-accent-second: var(--colour-purple-500);
  --text-accent-second-light: var(--colour-purple-300);
  --text-muted: var(--colour-white-a70);
  --text-muted-light: var(--colour-white-a60);
  --text-muted-lighter: var(--colour-white-a50);
  --text-faint: var(--colour-white-a25);
  --text-placeholder: var(--colour-purple-400);
  --text-link: var(--colour-purple-400);
  --text-error: var(--colour-red-500);
  --text-error-light: var(--colour-red-400);
  --text-info: var(--colour-blue-400);
  --text-gold: var(--colour-amber-400);
  --text-subscription: var(--colour-blue-500);
  --text-danger-muted: var(--colour-coral-500-a60);
  --text-inverted: var(--colour-grey-600);
  --text-menu-label: var(--colour-grey-200);
  --border-primary: var(--colour-white-a10);
  --border-secondary: var(--colour-white-a08);
  --border-tertiary: var(--colour-white-a05);
  --border-color: var(--colour-white-a15);
  --border-active: var(--colour-pink-500);
  --border-error: var(--colour-red-600);
  --border-focus: var(--colour-purple-400);
  --border-focus-vivid: var(--colour-purple-vivid);
  --border-purple: var(--colour-purple-600);
  --border-purple-light: var(--colour-purple-500);
  --border-gold: var(--colour-amber-400);
  --icon-locked: var(--colour-gold-500-a60);
  --icon-public: var(--colour-mint-400);
  --icon-like: var(--colour-green-lime);
  --accent-primary: var(--colour-purple-500);
  --accent-primary-bright: var(--colour-purple-400);
  --accent-primary-dim: var(--colour-purple-dim);
  --accent-cyan: var(--colour-cyan-500);
  --brand-primary: var(--colour-pink-500);
  --button-primary: var(--colour-pink-500);
  --button-secondary: var(--colour-grey-500);
  --error-bg: var(--colour-red-600);
  --error-bg-dark: var(--colour-red-800);
  --error-bg-darker: var(--colour-red-900);
  --error-text: var(--colour-red-600);
  --color-error-primary: var(--colour-red-500);
  --success-bg: var(--colour-green-500);
  --success-text: var(--colour-white);
  --text-success: var(--colour-green-500);
  --warning-bg: var(--colour-amber-400);
  --warning-text: var(--colour-white);
  --info-bg: var(--colour-blue-400);
  --info-text: var(--colour-white-a80);
  --shadow-primary: var(--colour-black-a15);
  --markdown-bold: var(--colour-white);
  --markdown-code: var(--colour-white);
  --markdown-dialogue: var(--colour-white);
  --markdown-edit: var(--colour-purple-300);
  --markdown-italic: #8f8e8e;
  --markdown-text: var(--colour-white);
  --scripts-bg-primary: #36393f;
  --scripts-border-color: #40444b;
  --scripts-accent: var(--colour-blurple-500);
  --scripts-accent-light: var(--colour-blurple-300);
  --scripts-accent-dark: var(--colour-blurple-700);
  --scripts-theme-purple: #4a3570;
  --scripts-theme-purple-light: #8b5cf6;
  --scripts-theme-teal: #0e5a70;
  --scripts-theme-teal-light: #14b8a6;
  --scripts-theme-green: #0f5940;
  --scripts-theme-green-light: #10b981;
  --scripts-theme-orange: #8b3a1a;
  --scripts-theme-orange-light: #f97316;
  --scripts-theme-pink: #8b2c50;
  --scripts-theme-pink-light: #ec4899;
  --scripts-theme-red: #8b2929;
  --scripts-theme-red-light: #ef4444;
  --scripts-theme-cyan: #164e63;
  --scripts-theme-cyan-light: #06b6d4;
  --scripts-theme-candy: #d10056;
  --scripts-theme-candy-light: #ff6b6b;
  --scripts-theme-mint: #00826f;
  --scripts-theme-mint-light: #4ade80;
  --scripts-theme-sunset: #dc2626;
  --scripts-theme-sunset-light: #fbbf24;
  --scripts-theme-grape: #6366f1;
  --scripts-theme-grape-light: #a78bfa;
  --scripts-theme-coral: #f87171;
  --scripts-theme-coral-light: #fde047;
  --scripts-theme-sky: #60a5fa;
  --scripts-theme-sky-light: #38bdf8;
  --scripts-theme-peach: #fed7aa;
  --scripts-theme-peach-light: #fdba74;
  --scripts-theme-lavender: #c7d2fe;
  --scripts-theme-lavender-light: #f9a8d4;
  --scripts-theme-aqua: #1e5f88;
  --scripts-theme-aqua-light: #67e8f9;
  --scripts-theme-cherry: #dc2626;
  --scripts-theme-cherry-light: #fb7185;
  --scripts-theme-lime: #65a30d;
  --scripts-theme-lime-light: #bef264;
  --scripts-theme-plum: #6366f1;
  --scripts-theme-plum-light: #a5b4fc;
  --scripts-theme-midnight: #1e1b4b;
  --scripts-theme-midnight-light: #6366f1;
  --scripts-theme-shadow: #2d2f32;
  --scripts-theme-shadow-light: #6b7280;
  --scripts-theme-storm: #3f4451;
  --scripts-theme-storm-light: #60a5fa;
  --scripts-theme-obsidian: #1a1a1a;
  --scripts-theme-obsidian-light: #525252;
  --scripts-theme-forest: #14532d;
  --scripts-theme-forest-light: #22c55e;
  --scripts-theme-wine: #4a1040;
  --scripts-theme-wine-light: #a855f7;
  --scripts-theme-steel: #3f3f46;
  --scripts-theme-steel-light: #a1a1aa;
  --scripts-theme-cosmos: #1e1b4b;
  --scripts-theme-cosmos-light: #3b82f6;
  --scripts-theme-raven: #1f1f1f;
  --scripts-theme-raven-light: #525252;
  --scripts-theme-thunder: #312e81;
  --scripts-theme-thunder-light: #6366f1;
  --white-100: var(--colour-white);
  --white-90: var(--colour-white-a90);
  --white-80: var(--colour-white-a80);
  --white-70: var(--colour-white-a70);
  --white-60: var(--colour-white-a60);
  --white-50: var(--colour-white-a50);
  --white-40: var(--colour-white-a40);
  --white-30: var(--colour-white-a30);
  --white-20: var(--colour-white-a20);
  --white-16: #ffffff29;
  --white-10: var(--colour-white-a10);
  --white-opacity-75: #ffffffbf;
  --white-opacity-50: var(--colour-white-a50);
  --white-opacity-25: var(--colour-white-a25);
  --white-opacity-15: var(--colour-white-a15);
  --white-opacity-10: var(--colour-white-a10);
  --white-opacity-5: var(--colour-white-a05);
  --colour-base-white: var(--colour-white);
  --purple-badge: var(--colour-purple-badge);
  --jn-bg: #1a1a2e;
  --jn-bg-surface: #16162a;
  --jn-bg-raised: #1e1e38;
  --jn-bg-input: #14142a;
  --jn-bg-hover: #2a2a4a;
  --jn-bg-active: #302e54;
  --jn-bg-pill: #212140;
  --jn-border-subtle: #ffffff14;
  --jn-border-mid: #ffffff1f;
  --jn-border-hover: #ffffff29;
  --jn-text-100: #f2f3f5;
  --jn-text-200: #d5d8dc;
  --jn-text-300: #a9aeb5;
  --jn-text-400: #7a8087;
  --jn-text-500: #5d6269;
  --jn-text-900: #1a1a2e;
  --jn-accent: #9b7aed;
  --jn-accent-hover: #b194f5;
  --jn-accent-dim: #7c5cc7;
  --jn-accent-bg: #9b7aed1a;
  --jn-accent-bg-hover: #9b7aed2e;
  --jn-pink: #f786f4;
  --jn-pink-soft: #f786f4d9;
  --jn-pink-bg: #f786f414;
  --jn-pink-bg-hover: #f786f41f;
  --jn-pink-border: #f786f44d;
  --jn-card-bg: #ffffff05;
  --jn-card-bg-hover: #ffffff09;
  --jn-card-border: #ffffff12;
  --jn-success: #48bb78;
  --jn-error: #f56565;
  --jn-error-bg: #f5656514;
  --jn-error-border: #f5656540;
  --jn-error-border-hover: #f5656566;
  --jn-font-cjk-sc: "Noto Sans SC", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif;
  --jn-font-cjk-jp: "Noto Sans JP", "Hiragino Sans", "Hiragino Kaku Gothic ProN", "Yu Gothic", "YuGothic", Meiryo, "Noto Sans CJK JP", sans-serif;
  --jn-font-cjk-kr: "Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans CJK KR", sans-serif;
  --jn-font-cjk: var(--jn-font-cjk-sc);
  --jn-font-heading: "Jura", "Jura Fallback", var(--jn-font-cjk);
  --jn-font-serif: "Fraunces", "Fraunces Fallback", Georgia, "Tiempos Text", var(--jn-font-cjk);
  --jn-font-body: "Inter", "Inter Fallback", -apple-system, BlinkMacSystemFont, "Segoe UI", var(--jn-font-cjk);
  --jn-r-sm: .375rem;
  --jn-r-md: .6rem;
  --jn-r-lg: .75rem;
  --jn-r-pill: 9999px;
  --plus-bg: #050a18;
  --plus-text-bright: #f8f6ff;
  --plus-text: #e8e6f5e0;
  --plus-text-muted: #e8e6f5b8;
  --plus-text-faint: #e8e6f599;
  --plus-line-faint: #ffffff14;
  --plus-line: #ffffff24;
  --plus-line-strong: #ffffff38;
  --plus-line-bright: #ffffff52;
  --plus-vibe-bg: #16171b;
  --plus-vibe-card: #0e0f14bd;
  --plus-vibe-cta-top: #fca2f9;
  --library-accent: #c45a3b;
  --library-accent-a10: #c45a3b1a;
  --library-accent-a12: #c45a3b1f;
  --library-accent-a40: #c45a3b66;
  --library-accent-a75: #c45a3bbf;
  --library-accent-a82: #c45a3bd1;
  --library-accent-soft: #e07a5b;
  --library-accent-tint: #fff2ec;
  --library-gold: #d9a441;
  --library-gold-a10: #d9a4411a;
  --library-gold-a35: #d9a44159;
  --library-gold-a70: #d9a441b3;
  --library-gold-a82: #d9a441d1;
  --library-teal: #5fa39a;
  --library-teal-a10: #5fa39a1a;
  --library-teal-a82: #5fa39ad1;
  --library-sand: #a89f8a;
  --library-slate: #7a8a93;
  --library-ink-a15: #0c0f1826;
  --library-ink-a25: #0c0f1840;
  --library-ink-a40: #0c0f1866;
  --library-ink-a50: #0c0f1880;
  --library-ink-a55: #0c0f188c;
  --library-ink-a62: #0c0f189e;
  --library-ink-a65: #0c0f18a6;
  --library-ink-a75: #0c0f18bf;
  --library-ink-deep-a55: #11141c8c;
  --library-ink-deep-a92: #11141ceb;
  --library-surface-100: #3a3c41;
  --library-surface-200: #44474c;
  --library-surface-300: #4d5158;
  --library-card-scrim: #313338d1;
  --library-text-strong: #f3f4f6;
  --library-text-strong-a55: #f3f4f68c;
  --library-text-strong-a80: #f3f4f6cc;
  --library-text: #d8dade;
  --library-text-muted: #a8abb2;
  --jn-ease: cubic-bezier(.22, .61, .36, 1);
  --jn-font-janifont-sans: "janifont-sans", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, var(--jn-font-cjk,sans-serif), sans-serif;
  --jn-font-janifont-serif: "janifont-serif", "Janifont Serif Fallback Georgia", "Janifont Serif Fallback Times", "Janifont Serif Fallback DejaVu", "Janifont Serif Fallback Noto", Georgia, "Times New Roman", Times, var(--jn-font-cjk,serif), serif;
  --creator-bg: #191919;
  --creator-panel: #1f1f1f;
  --creator-raised: #2a2a2a;
  --creator-dialog: #262626;
  --creator-text: #ffffffed;
  --creator-text-muted: #c2c2c2;
  --creator-text-faint: #959595;
  --creator-hairline-strong: #ffffff24;
  --creator-accent: var(--colour-pink-500);
  --creator-accent-strong: var(--colour-pink-600);
  --creator-accent-fill: var(--colour-pink-700);
  --creator-accent-fill-hover: color-mix(in srgb, var(--colour-pink-700) 82%, black);
  --creator-accent-a14: #f786f424;
  --creator-accent-a35: #f786f459;
  --creator-danger: #ef6b6b;
  --creator-danger-solid: #d64545;
  --creator-danger-solid-hover: #c03a3a;
  --creator-danger-a08: #ef444414;
  --creator-danger-a14: #ef444424;
  --creator-danger-a28: #ef444447;
  --creator-knob: #f5f5f5;
  --creator-scrim: #0000008c;
  --persona-placeholder-gradient: linear-gradient(140deg, #f786f4 0%, #1d0c31 40%, #60538f 90%, #a897f4 100%);
  --font-family-primary: "Poppins", "Poppins Fallback", var(--jn-font-cjk,sans-serif);
  --font-family-jura: "Jura", "Jura Fallback", monospace;
  --font-weight-light: 300;
  --font-weight-regular: 400;
  --font-weight-medium: 500;
  --font-weight-semibold: 600;
  --font-weight-bold: 700;
  --fontsize-heading-h4: 1.3125rem;
  --fontsize-body-lg: 1.125rem;
  --fontsize-body-md: 1rem;
  --fontsize-body-sm: .875rem;
  --fontsize-body-ty: .75rem;
  --line-height-heading-h4: 1.75rem;
  --line-height-body-lg: 1.5rem;
  --line-height-body-md: 1.3125rem;
  --line-height-body-sm: 1.125rem;
  --line-height-body-ty: .9375rem;
  --radius-5: 5px;
  --radius-10: 10px;
  --chakra-ring-inset: var(--chakra-empty, );
  --chakra-ring-offset-width: 0px;
  --chakra-ring-offset-color: #fff;
  --chakra-ring-color: #4299e199;
  --chakra-ring-offset-shadow: 0 0 #0000;
  --chakra-ring-shadow: 0 0 #0000;
  --chakra-space-x-reverse: 0;
  --chakra-space-y-reverse: 0;
  --chakra-colors-transparent: transparent;
  --chakra-colors-current: currentColor;
  --chakra-colors-black: #000;
  --chakra-colors-white: #fff;
  --chakra-colors-whiteAlpha-50: #ffffff0a;
  --chakra-colors-whiteAlpha-100: #ffffff0f;
  --chakra-colors-whiteAlpha-200: #ffffff14;
  --chakra-colors-whiteAlpha-300: #ffffff29;
  --chakra-colors-whiteAlpha-400: #ffffff3d;
  --chakra-colors-whiteAlpha-500: #ffffff5c;
  --chakra-colors-whiteAlpha-600: #ffffff7a;
  --chakra-colors-whiteAlpha-700: #ffffffa3;
  --chakra-colors-whiteAlpha-800: #fffc;
  --chakra-colors-whiteAlpha-900: #ffffffeb;
  --chakra-colors-blackAlpha-50: #0000000a;
  --chakra-colors-blackAlpha-100: #0000000f;
  --chakra-colors-blackAlpha-200: #00000014;
  --chakra-colors-blackAlpha-300: #00000029;
  --chakra-colors-blackAlpha-400: #0000003d;
  --chakra-colors-blackAlpha-500: #0000005c;
  --chakra-colors-blackAlpha-600: #0000007a;
  --chakra-colors-blackAlpha-700: #000000a3;
  --chakra-colors-blackAlpha-800: #000c;
  --chakra-colors-blackAlpha-900: #000000eb;
  --chakra-colors-gray-50: #f7fafc;
  --chakra-colors-gray-100: #edf2f7;
  --chakra-colors-gray-200: #e2e8f0;
  --chakra-colors-gray-300: #cbd5e0;
  --chakra-colors-gray-400: #a0aec0;
  --chakra-colors-gray-500: #718096;
  --chakra-colors-gray-600: #4a5568;
  --chakra-colors-gray-700: #2d3748;
  --chakra-colors-gray-800: #1a202c;
  --chakra-colors-gray-900: #171923;
  --chakra-colors-red-50: #fff5f5;
  --chakra-colors-red-100: #fed7d7;
  --chakra-colors-red-200: #feb2b2;
  --chakra-colors-red-300: #fc8181;
  --chakra-colors-red-400: #f56565;
  --chakra-colors-red-500: #e53e3e;
  --chakra-colors-red-600: #c53030;
  --chakra-colors-red-700: var(--error-bg-darker);
  --chakra-colors-red-800: #822727;
  --chakra-colors-red-900: #63171b;
  --chakra-colors-red-700a40: var(--colour-red-900-a40);
  --chakra-colors-orange-50: #fffaf0;
  --chakra-colors-orange-100: #feebc8;
  --chakra-colors-orange-200: #fbd38d;
  --chakra-colors-orange-300: #f6ad55;
  --chakra-colors-orange-400: #ed8936;
  --chakra-colors-orange-500: #dd6b20;
  --chakra-colors-orange-600: #c05621;
  --chakra-colors-orange-700: #9c4221;
  --chakra-colors-orange-800: #7b341e;
  --chakra-colors-orange-900: #652b19;
  --chakra-colors-yellow-50: ivory;
  --chakra-colors-yellow-100: #fefcbf;
  --chakra-colors-yellow-200: #faf089;
  --chakra-colors-yellow-300: #f6e05e;
  --chakra-colors-yellow-400: #ecc94b;
  --chakra-colors-yellow-500: #d69e2e;
  --chakra-colors-yellow-600: #b7791f;
  --chakra-colors-yellow-700: #975a16;
  --chakra-colors-yellow-800: #744210;
  --chakra-colors-yellow-900: #5f370e;
  --chakra-colors-green-50: #f0fff4;
  --chakra-colors-green-100: #c6f6d5;
  --chakra-colors-green-200: #9ae6b4;
  --chakra-colors-green-300: #68d391;
  --chakra-colors-green-400: #48bb78;
  --chakra-colors-green-500: #38a169;
  --chakra-colors-green-600: #2f855a;
  --chakra-colors-green-700: #276749;
  --chakra-colors-green-800: #22543d;
  --chakra-colors-green-900: #1c4532;
  --chakra-colors-teal-50: #e6fffa;
  --chakra-colors-teal-100: #b2f5ea;
  --chakra-colors-teal-200: #81e6d9;
  --chakra-colors-teal-300: #4fd1c5;
  --chakra-colors-teal-400: #38b2ac;
  --chakra-colors-teal-500: #319795;
  --chakra-colors-teal-600: #2c7a7b;
  --chakra-colors-teal-700: #285e61;
  --chakra-colors-teal-800: #234e52;
  --chakra-colors-teal-900: #1d4044;
  --chakra-colors-blue-50: #ebf8ff;
  --chakra-colors-blue-100: #bee3f8;
  --chakra-colors-blue-200: #90cdf4;
  --chakra-colors-blue-300: #63b3ed;
  --chakra-colors-blue-400: #4299e1;
  --chakra-colors-blue-500: #3182ce;
  --chakra-colors-blue-600: #2b6cb0;
  --chakra-colors-blue-700: #2c5282;
  --chakra-colors-blue-800: #2a4365;
  --chakra-colors-blue-900: #1a365d;
  --chakra-colors-cyan-50: #edfdfd;
  --chakra-colors-cyan-100: #c4f1f9;
  --chakra-colors-cyan-200: #9decf9;
  --chakra-colors-cyan-300: #76e4f7;
  --chakra-colors-cyan-400: #0bc5ea;
  --chakra-colors-cyan-500: #00b5d8;
  --chakra-colors-cyan-600: #00a3c4;
  --chakra-colors-cyan-700: #0987a0;
  --chakra-colors-cyan-800: #086f83;
  --chakra-colors-cyan-900: #065666;
  --chakra-colors-purple-50: var(--colour-purple-50);
  --chakra-colors-purple-100: #e9d8fd;
  --chakra-colors-purple-200: var(--accent-primary-bright);
  --chakra-colors-purple-300: #b794f4;
  --chakra-colors-purple-400: var(--accent-primary);
  --chakra-colors-purple-500: #805ad5;
  --chakra-colors-purple-600: var(--accent-primary-dim);
  --chakra-colors-purple-700: #553c9a;
  --chakra-colors-purple-800: #44337a;
  --chakra-colors-purple-900: #322659;
  --chakra-colors-purple-600a40: var(--colour-purple-dim-a40);
  --chakra-colors-pink-50: #fff5f7;
  --chakra-colors-pink-100: #fed7e2;
  --chakra-colors-pink-200: #fbb6ce;
  --chakra-colors-pink-300: #f687b3;
  --chakra-colors-pink-400: #ed64a6;
  --chakra-colors-pink-500: #d53f8c;
  --chakra-colors-pink-600: #b83280;
  --chakra-colors-pink-700: #97266d;
  --chakra-colors-pink-800: #702459;
  --chakra-colors-pink-900: #521b41;
  --chakra-colors-linkedin-50: #e8f4f9;
  --chakra-colors-linkedin-100: #cfedfb;
  --chakra-colors-linkedin-200: #9bdaf3;
  --chakra-colors-linkedin-300: #68c7ec;
  --chakra-colors-linkedin-400: #34b3e4;
  --chakra-colors-linkedin-500: #00a0dc;
  --chakra-colors-linkedin-600: #008cc9;
  --chakra-colors-linkedin-700: #0077b5;
  --chakra-colors-linkedin-800: #005e93;
  --chakra-colors-linkedin-900: #004471;
  --chakra-colors-facebook-50: #e8f4f9;
  --chakra-colors-facebook-100: #d9dee9;
  --chakra-colors-facebook-200: #b7c2da;
  --chakra-colors-facebook-300: #6482c0;
  --chakra-colors-facebook-400: #4267b2;
  --chakra-colors-facebook-500: #385898;
  --chakra-colors-facebook-600: #314e89;
  --chakra-colors-facebook-700: #29487d;
  --chakra-colors-facebook-800: #223b67;
  --chakra-colors-facebook-900: #1e355b;
  --chakra-colors-messenger-50: #d0e6ff;
  --chakra-colors-messenger-100: #b9daff;
  --chakra-colors-messenger-200: #a2cdff;
  --chakra-colors-messenger-300: #7ab8ff;
  --chakra-colors-messenger-400: #2e90ff;
  --chakra-colors-messenger-500: #0078ff;
  --chakra-colors-messenger-600: #0063d1;
  --chakra-colors-messenger-700: #0052ac;
  --chakra-colors-messenger-800: #003c7e;
  --chakra-colors-messenger-900: #002c5c;
  --chakra-colors-whatsapp-50: #dffeec;
  --chakra-colors-whatsapp-100: #b9f5d0;
  --chakra-colors-whatsapp-200: #90edb3;
  --chakra-colors-whatsapp-300: #65e495;
  --chakra-colors-whatsapp-400: #3cdd78;
  --chakra-colors-whatsapp-500: #22c35e;
  --chakra-colors-whatsapp-600: #179848;
  --chakra-colors-whatsapp-700: #0c6c33;
  --chakra-colors-whatsapp-800: #01421c;
  --chakra-colors-whatsapp-900: #001803;
  --chakra-colors-twitter-50: #e5f4fd;
  --chakra-colors-twitter-100: #c8e9fb;
  --chakra-colors-twitter-200: #a8dcfa;
  --chakra-colors-twitter-300: #83cdf7;
  --chakra-colors-twitter-400: #57bbf5;
  --chakra-colors-twitter-500: #1da1f2;
  --chakra-colors-twitter-600: #1a94da;
  --chakra-colors-twitter-700: #1681bf;
  --chakra-colors-twitter-800: #136b9e;
  --chakra-colors-twitter-900: #0d4d71;
  --chakra-colors-telegram-50: #e3f2f9;
  --chakra-colors-telegram-100: #c5e4f3;
  --chakra-colors-telegram-200: #a2d4ec;
  --chakra-colors-telegram-300: #7ac1e4;
  --chakra-colors-telegram-400: #47a9da;
  --chakra-colors-telegram-500: #08c;
  --chakra-colors-telegram-600: #007ab8;
  --chakra-colors-telegram-700: #006ba1;
  --chakra-colors-telegram-800: #005885;
  --chakra-colors-telegram-900: #003f5e;
  --chakra-colors-brand: var(--brand-primary);
  --chakra-colors-main: var(--accent-primary);
  --chakra-colors-mainBright: var(--accent-primary-bright);
  --chakra-colors-mainDark: var(--accent-primary-dim);
  --chakra-colors-neutral-200: var(--colour-grey-50);
  --chakra-colors-neutral-600: var(--bg-primary);
  --chakra-colors-neutral-900: var(--colour-grey-800);
  --chakra-colors-zinc-600: var(--colour-zinc-600);
  --chakra-colors-zinc-700: var(--colour-zinc-700);
  --chakra-borders-none: 0;
  --chakra-borders-1px: 1px solid;
  --chakra-borders-2px: 2px solid;
  --chakra-borders-4px: 4px solid;
  --chakra-borders-8px: 8px solid;
  --chakra-fonts-heading: "Jura", "Jura Fallback", var(--jn-font-cjk), sans-serif;
  --chakra-fonts-body: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol";
  --chakra-fonts-mono: SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
  --chakra-fontSizes-3xs: .45rem;
  --chakra-fontSizes-2xs: .625rem;
  --chakra-fontSizes-xs: .75rem;
  --chakra-fontSizes-sm: .875rem;
  --chakra-fontSizes-md: 1rem;
  --chakra-fontSizes-lg: 1.125rem;
  --chakra-fontSizes-xl: 1.25rem;
  --chakra-fontSizes-2xl: 1.5rem;
  --chakra-fontSizes-3xl: 1.875rem;
  --chakra-fontSizes-4xl: 2.25rem;
  --chakra-fontSizes-5xl: 3rem;
  --chakra-fontSizes-6xl: 3.75rem;
  --chakra-fontSizes-7xl: 4.5rem;
  --chakra-fontSizes-8xl: 6rem;
  --chakra-fontSizes-9xl: 8rem;
  --chakra-fontWeights-hairline: 100;
  --chakra-fontWeights-thin: 200;
  --chakra-fontWeights-light: 300;
  --chakra-fontWeights-normal: 400;
  --chakra-fontWeights-medium: 500;
  --chakra-fontWeights-semibold: 600;
  --chakra-fontWeights-bold: 700;
  --chakra-fontWeights-extrabold: 800;
  --chakra-fontWeights-black: 900;
  --chakra-letterSpacings-tighter: -.05em;
  --chakra-letterSpacings-tight: -.025em;
  --chakra-letterSpacings-normal: 0;
  --chakra-letterSpacings-wide: .025em;
  --chakra-letterSpacings-wider: .05em;
  --chakra-letterSpacings-widest: .1em;
  --chakra-lineHeights-3: .75rem;
  --chakra-lineHeights-4: 1rem;
  --chakra-lineHeights-5: 1.25rem;
  --chakra-lineHeights-6: 1.5rem;
  --chakra-lineHeights-7: 1.75rem;
  --chakra-lineHeights-8: 2rem;
  --chakra-lineHeights-9: 2.25rem;
  --chakra-lineHeights-10: 2.5rem;
  --chakra-lineHeights-normal: normal;
  --chakra-lineHeights-none: 1;
  --chakra-lineHeights-shorter: 1.25;
  --chakra-lineHeights-short: 1.375;
  --chakra-lineHeights-base: 1.5;
  --chakra-lineHeights-tall: 1.625;
  --chakra-lineHeights-taller: 2;
  --chakra-radii-none: 0;
  --chakra-radii-sm: .125rem;
  --chakra-radii-base: .25rem;
  --chakra-radii-md: .375rem;
  --chakra-radii-lg: .5rem;
  --chakra-radii-xl: .75rem;
  --chakra-radii-2xl: 1rem;
  --chakra-radii-3xl: 1.5rem;
  --chakra-radii-full: 9999px;
  --chakra-space-1: .25rem;
  --chakra-space-2: .5rem;
  --chakra-space-3: .75rem;
  --chakra-space-4: 1rem;
  --chakra-space-5: 1.25rem;
  --chakra-space-6: 1.5rem;
  --chakra-space-7: 1.75rem;
  --chakra-space-8: 2rem;
  --chakra-space-9: 2.25rem;
  --chakra-space-10: 2.5rem;
  --chakra-space-12: 3rem;
  --chakra-space-14: 3.5rem;
  --chakra-space-16: 4rem;
  --chakra-space-20: 5rem;
  --chakra-space-24: 6rem;
  --chakra-space-28: 7rem;
  --chakra-space-32: 8rem;
  --chakra-space-36: 9rem;
  --chakra-space-40: 10rem;
  --chakra-space-44: 11rem;
  --chakra-space-48: 12rem;
  --chakra-space-52: 13rem;
  --chakra-space-56: 14rem;
  --chakra-space-60: 15rem;
  --chakra-space-64: 16rem;
  --chakra-space-72: 18rem;
  --chakra-space-80: 20rem;
  --chakra-space-96: 24rem;
  --chakra-space-px: 1px;
  --chakra-space-0-5: .125rem;
  --chakra-space-1-5: .375rem;
  --chakra-space-2-5: .625rem;
  --chakra-space-3-5: .875rem;
  --chakra-shadows-xs: 0 0 0 1px #0000000d;
  --chakra-shadows-sm: 0 1px 2px 0 #0000000d;
  --chakra-shadows-base: 0 1px 3px 0 #0000001a, 0 1px 2px 0 #0000000f;
  --chakra-shadows-md: 0 4px 6px -1px #0000001a, 0 2px 4px -1px #0000000f;
  --chakra-shadows-lg: 0 10px 15px -3px #0000001a, 0 4px 6px -2px #0000000d;
  --chakra-shadows-xl: 0 20px 25px -5px #0000001a, 0 10px 10px -5px #0000000a;
  --chakra-shadows-2xl: 0 25px 50px -12px #00000040;
  --chakra-shadows-outline: 0 0 0 3px #4299e199;
  --chakra-shadows-inner: inset 0 2px 4px 0 #0000000f;
  --chakra-shadows-none: none;
  --chakra-shadows-dark-lg: #0000001a 0px 0px 0px 1px, #0003 0px 5px 10px, #0006 0px 15px 40px;
  --chakra-sizes-1: .25rem;
  --chakra-sizes-2: .5rem;
  --chakra-sizes-3: .75rem;
  --chakra-sizes-4: 1rem;
  --chakra-sizes-5: 1.25rem;
  --chakra-sizes-6: 1.5rem;
  --chakra-sizes-7: 1.75rem;
  --chakra-sizes-8: 2rem;
  --chakra-sizes-9: 2.25rem;
  --chakra-sizes-10: 2.5rem;
  --chakra-sizes-12: 3rem;
  --chakra-sizes-14: 3.5rem;
  --chakra-sizes-16: 4rem;
  --chakra-sizes-20: 5rem;
  --chakra-sizes-24: 6rem;
  --chakra-sizes-28: 7rem;
  --chakra-sizes-32: 8rem;
  --chakra-sizes-36: 9rem;
  --chakra-sizes-40: 10rem;
  --chakra-sizes-44: 11rem;
  --chakra-sizes-48: 12rem;
  --chakra-sizes-52: 13rem;
  --chakra-sizes-56: 14rem;
  --chakra-sizes-60: 15rem;
  --chakra-sizes-64: 16rem;
  --chakra-sizes-72: 18rem;
  --chakra-sizes-80: 20rem;
  --chakra-sizes-96: 24rem;
  --chakra-sizes-px: 1px;
  --chakra-sizes-0-5: .125rem;
  --chakra-sizes-1-5: .375rem;
  --chakra-sizes-2-5: .625rem;
  --chakra-sizes-3-5: .875rem;
  --chakra-sizes-max: max-content;
  --chakra-sizes-min: min-content;
  --chakra-sizes-full: 100%;
  --chakra-sizes-3xs: 14rem;
  --chakra-sizes-2xs: 16rem;
  --chakra-sizes-xs: 20rem;
  --chakra-sizes-sm: 24rem;
  --chakra-sizes-md: 28rem;
  --chakra-sizes-lg: 32rem;
  --chakra-sizes-xl: 36rem;
  --chakra-sizes-2xl: 42rem;
  --chakra-sizes-3xl: 48rem;
  --chakra-sizes-4xl: 56rem;
  --chakra-sizes-5xl: 64rem;
  --chakra-sizes-6xl: 72rem;
  --chakra-sizes-7xl: 80rem;
  --chakra-sizes-8xl: 90rem;
  --chakra-sizes-prose: 60ch;
  --chakra-sizes-container-sm: 640px;
  --chakra-sizes-container-md: 768px;
  --chakra-sizes-container-lg: 1024px;
  --chakra-sizes-container-xl: 1280px;
  --chakra-zIndices-hide: -1;
  --chakra-zIndices-auto: auto;
  --chakra-zIndices-base: 0;
  --chakra-zIndices-docked: 10;
  --chakra-zIndices-dropdown: 1000;
  --chakra-zIndices-sticky: 1100;
  --chakra-zIndices-banner: 1200;
  --chakra-zIndices-overlay: 1300;
  --chakra-zIndices-modal: 1400;
  --chakra-zIndices-popover: 1500;
  --chakra-zIndices-skipLink: 1600;
  --chakra-zIndices-toast: 1700;
  --chakra-zIndices-tooltip: 1800;
  --chakra-transition-property-common: background-color, border-color, color, fill, stroke, opacity, box-shadow, transform;
  --chakra-transition-property-colors: background-color, border-color, color, fill, stroke;
  --chakra-transition-property-dimensions: width, height;
  --chakra-transition-property-position: left, right, top, bottom;
  --chakra-transition-property-background: background-color, background-image, background-position;
  --chakra-transition-easing-ease-in: cubic-bezier(.4, 0, 1, 1);
  --chakra-transition-easing-ease-out: cubic-bezier(0, 0, .2, 1);
  --chakra-transition-easing-ease-in-out: cubic-bezier(.4, 0, .2, 1);
  --chakra-transition-duration-ultra-fast: 50ms;
  --chakra-transition-duration-faster: .1s;
  --chakra-transition-duration-fast: .15s;
  --chakra-transition-duration-normal: .2s;
  --chakra-transition-duration-slow: .3s;
  --chakra-transition-duration-slower: .4s;
  --chakra-transition-duration-ultra-slow: .5s;
  --chakra-blur-none: 0;
  --chakra-blur-sm: 4px;
  --chakra-blur-base: 8px;
  --chakra-blur-md: 12px;
  --chakra-blur-lg: 16px;
  --chakra-blur-xl: 24px;
  --chakra-blur-2xl: 40px;
  --chakra-blur-3xl: 64px;
  --chakra-breakpoints-base: 0em;
  --chakra-breakpoints-sm: 30em;
  --chakra-breakpoints-md: 48em;
  --chakra-breakpoints-lg: 62em;
  --chakra-breakpoints-xl: 80em;
  --chakra-breakpoints-2xl: 96em;
  --chakra-breakpoints-smd: 42rem;
  --chakra-vh: 100vh;
  --color-bg-primary: var(--bg-secondary);
  --color-bg-secondary: var(--bg-dark);
  --color-bg-tertiary: var(--colour-grey-500);
  --color-border: var(--colour-grey-500);
  --color-text-primary: var(--colour-grey-50);
  --color-text-secondary: var(--colour-grey-100);
  --color-text-muted: var(--colour-grey-300);
  --color-accent: var(--colour-grey-400);
  --color-error: var(--text-error);
  --color-success: var(--success-bg);
  --border-radius: 8px;
  --border-radius-lg: 12px;
  --shadow: 0 4px 6px var(--colour-black-a10);
  --shadow-lg: 0 10px 15px var(--colour-black-a30);
  --transition: all .2s ease;
  --font-heading: "Jura", sans-serif;
  --script-chat-bg: #313338;
  --script-chat-surface: #2b2d31;
  --script-chat-elevated: #383a40;
  --script-chat-hover: #404249;
  --script-chat-selected: #454851;
  --script-chat-text: #ffffffed;
  --script-chat-muted: #ffffff91;
  --script-chat-border: var(--colour-white-a10);
  --script-chat-accent: var(--colour-white-a90);
}`;


function isSafeURL(value, imageContext) {
  const url = (value || '').trim();
  if (!url) return true;
  if (/^#/.test(url)) return true;
  try {
    const parsed = new URL(url, document.baseURI);
    const okProtocols = imageContext ? ['https:', 'http:', 'data:', 'blob:'] : ['https:', 'http:', 'mailto:'];
    return okProtocols.includes(parsed.protocol);
  } catch (e) { return false; }
}

const BIO_OVERLAY_CSS = '.overlay{position:absolute;inset:0;border:3px solid var(--border-color);border-radius:10px;pointer-events:none}';

let _docCSSSource = null, _docCSS = '';
function getDocCSS() {
  if (_docCSSSource !== rawCSS) {
    const importLines = [];
    const cleanCSS = rawCSS.replace(/@import\s*(?:"[^"]*"|'[^']*'|url\([^)]*\))[^;]*;/g, match => {
      importLines.push(match.trim());
      return '';
    });

    const noRootCSS = cleanCSS.replace(/:root\s*\{[^}]*\}/, '');
    _docCSS = [...importLines, ROOT_VARS, BIO_OVERLAY_CSS, noRootCSS].join('\n');
    _docCSSSource = rawCSS;
  }
  return _docCSS;
}

function buildDoc(bodyHTML, bodyCSS, extraCSS = '') {
  const fullCSS = getDocCSS();
  // Paint the background once, across the preview document rather than on each content layer.
  const canvasCSS = `html,body{margin:0;width:100%;min-height:100%;}
    html{background:${previewBg};background-repeat:no-repeat;background-size:100% 100%;}
    body{width:auto;max-width:100%;min-width:0;min-height:100vh;background:transparent;}`;

  return `<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">${fontStylesheetLinks}<style>${fullCSS}</style><style>${canvasCSS}body{${bodyCSS || ''}}img{max-width:100%;}${extraCSS}</style></head><body>${bodyHTML}</body></html>`;
}
const BIO_FONT_STACK = `-apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol"`;
function buildBioPreviewDoc(html) {
  return buildDoc(
    `<div class="bio-preview-card _description_isbad_514"><div class="_flush_1el12_33">${html}</div></div>`,
    `font-family:${BIO_FONT_STACK};line-height:var(--chakra-lineHeights-base);color:#fff;`,
    `.bio-preview-card{width:100%;background:transparent;text-align:left;}
     html:not([data-preview-size="desktop"]){overflow-x:hidden;}
     html[data-preview-size="fit"] .bio-preview-card{overflow-wrap:anywhere;}
     @media (width<768px){.bio-preview-card{padding-inline:var(--chakra-space-3);}}`
  );
}

const livePreviewToggle = document.getElementById('live-preview-toggle');
const LIVE_PREVIEW_KEY = 'jaiBioBuilder_livePreview';
try { livePreviewToggle.checked = localStorage.getItem(LIVE_PREVIEW_KEY) !== '0'; } catch (e) {}

let _previewTimer = null;
let pendingPreviewScroll = null;

function capturePreviewScroll() {
  const doc = previewFrame.contentDocument;
  if (doc?.URL !== 'about:srcdoc') return null;
  const view = doc.defaultView;
  const anchor = view.scrollY > 0
    ? doc.elementFromPoint(view.innerWidth / 2, 16)?.closest(`[id^="${BIO_ID_PREFIX}"]`)
    : null;
  return {
    left: view.scrollX,
    top: view.scrollY,
    anchorId: anchor?.id,
    anchorTop: anchor?.getBoundingClientRect().top
  };
}

previewFrame.addEventListener('load', () => {
  const doc = previewFrame.contentDocument;
  if (doc?.URL !== 'about:srcdoc') return;
  doc.documentElement.dataset.previewSize = previewSizeSelect.value;
  if (!pendingPreviewScroll) return;
  const { left, top, anchorId, anchorTop } = pendingPreviewScroll;
  pendingPreviewScroll = null;
  const anchor = anchorId && doc.getElementById(anchorId);
  const view = doc.defaultView;
  const nextTop = anchor?.getClientRects().length
    ? view.scrollY + anchor.getBoundingClientRect().top - anchorTop
    : top;
  view.scrollTo({ left: previewSizeSelect.value === 'desktop' ? left : 0, top: nextTop, behavior: 'instant' });
});

function updatePreview() {
  clearTimeout(_previewTimer);
  if (previewPane.hidden || !livePreviewToggle.checked) return;
  _previewTimer = setTimeout(() => {
    // Keep the original position if another edit arrives before the preview finishes loading.
    pendingPreviewScroll ??= capturePreviewScroll();
    previewFrame.srcdoc = buildBioPreviewDoc(richEditor.innerHTML);
  }, 300);
}

livePreviewToggle.addEventListener('change', () => {
  updatePreview();
  if (!livePreviewToggle.checked) {
    pendingPreviewScroll = null;
    previewFrame.removeAttribute('srcdoc');
  }
  try { localStorage.setItem(LIVE_PREVIEW_KEY, livePreviewToggle.checked ? '1' : '0'); } catch (e) {}
});

const previewViewport = document.getElementById('preview-viewport');
const previewSizeSelect = document.getElementById('preview-size');
const previewWidthControls = document.getElementById('preview-width-controls');
const previewWidthInput = document.getElementById('preview-width');

function applyPreviewWidth() {
  previewFrame.style.setProperty('--preview-width', `${previewWidthInput.value}px`);
}

function applyPreviewSize() {
  const size = previewSizeSelect.value;
  previewViewport.dataset.size = size;
  previewWidthControls.hidden = size !== 'narrow';
  previewViewport.scrollLeft = 0;

  const doc = previewFrame.contentDocument;
  if (doc?.URL === 'about:srcdoc') {
    doc.documentElement.dataset.previewSize = size;
    if (size !== 'desktop') doc.defaultView.scrollTo({ left: 0, top: doc.defaultView.scrollY, behavior: 'instant' });
  }
}

previewSizeSelect.addEventListener('change', applyPreviewSize);
previewWidthInput.addEventListener('input', () => {
  if (previewWidthInput.validity.valid) applyPreviewWidth();
});
previewWidthInput.addEventListener('change', () => {
  const width = previewWidthInput.valueAsNumber;
  previewWidthInput.value = Number.isFinite(width)
    ? Math.min(Number(previewWidthInput.max), Math.max(Number(previewWidthInput.min), Math.round(width)))
    : previewWidthInput.defaultValue;
  applyPreviewWidth();
});
applyPreviewSize();
applyPreviewWidth();

const previewBgSelect = document.getElementById('preview-background');
const bgCustomIn      = document.getElementById('preview-bg-custom');

const PREVIEW_BACKGROUNDS = {
  purple: 'rgb(29,12,49)',
  holiday: '#2A292B',
  spring: 'linear-gradient(to bottom, #1E1D1D, #1F2420)',
  passport: 'linear-gradient(45deg, #516763, #776155)',
  valentine: '#2B0F1A',
  christmas: '#1D0C0C',
  green: '#062506',
  black: '#000000',
  grey: '#2A2A2A',
  white: '#ffffff'
};

function backgroundKeyForColor(color) {
  return Object.entries(PREVIEW_BACKGROUNDS).find(([, value]) => value === color)?.[0] || 'custom';
}

function setPreviewBg(color, key = backgroundKeyForColor(color)) {
  previewBg = color;
  previewFrame.style.background = previewBg;
  previewBgSelect.value = key;
  if (/^#[0-9a-f]{6}$/i.test(color)) bgCustomIn.value = color;
  updatePreview();
  if (typeof refreshTemplatePreviews === 'function') refreshTemplatePreviews();
  queueCustomClassPreview();
  saveDraft();
}

previewBgSelect.addEventListener('change', () => {
  const key = previewBgSelect.value;
  if (key === 'custom') {
    setPreviewBg(bgCustomIn.value, 'custom');
  } else {
    setPreviewBg(PREVIEW_BACKGROUNDS[key] || PREVIEW_BACKGROUNDS.purple, key);
  }
});

bgCustomIn.addEventListener('input', () => setPreviewBg(bgCustomIn.value, 'custom'));

const SAMPLE_DEFAULT = '';
const SAMPLE_TEXT_KEY = 'jaiBioBuilder_sampleText';
const SAMPLE_TAG_KEY = 'jaiBioBuilder_sampleTag';
const sampleTextEl = document.getElementById('sample-text');
const sampleTagEl = document.getElementById('sample-tag');
const sampleResetBtn = document.getElementById('sample-reset');
let sampleTimer = null;

try {
  const savedSample = localStorage.getItem(SAMPLE_TEXT_KEY);
  const savedTag = localStorage.getItem(SAMPLE_TAG_KEY);
  if (savedSample !== null) sampleTextEl.value = savedSample.slice(0, 160);
  if (['p','span','a','div'].includes(savedTag)) sampleTagEl.value = savedTag;
} catch (e) {}

function escapeHTML(value) {
  const el = document.createElement('div');
  el.textContent = String(value ?? '');
  return el.innerHTML;
}

function getClassSampleHTML(clsName, resetMargin = true, sampleTag = sampleTagEl.value) {
  const tag = ['p', 'span', 'a', 'div'].includes(sampleTag) ? sampleTag : 'p';
  const rawText = sampleTextEl.value;
  const text = rawText.trim() ? escapeHTML(rawText) : escapeHTML('.' + clsName);
  return `<${tag} class="${clsName}"${tag === 'a' ? ' href="#"' : ''}${resetMargin ? ' style="margin:0"' : ''}>${text}</${tag}>`;
}

function saveSamplePreferences() {
  try {
    localStorage.setItem(SAMPLE_TEXT_KEY, sampleTextEl.value);
    localStorage.setItem(SAMPLE_TAG_KEY, sampleTagEl.value);
  } catch (e) {}
}

sampleTextEl.addEventListener('input', () => {
  clearTimeout(sampleTimer);
  saveSamplePreferences();
  sampleTimer = setTimeout(refreshClassSamples, 220);
});
sampleTagEl.addEventListener('change', () => { saveSamplePreferences(); refreshClassSamples(); });
sampleResetBtn.addEventListener('click', () => {
  clearTimeout(sampleTimer);
  sampleTextEl.value = SAMPLE_DEFAULT;
  sampleTagEl.value = 'p';
  saveSamplePreferences();
  refreshClassSamples();
});

function refreshClassSamples() {
  renderPage();
  queueCustomClassPreview();
}

const editorSection = document.getElementById('editor-section');
let widePaneWidth = 55;
let topPaneHeight = 55;
try {
  const savedLayout = JSON.parse(localStorage.getItem('jaiBioBuilder_layout') || '{}');
  widePaneWidth = Math.min(70, Math.max(30, Number(savedLayout.column) || 55));
  topPaneHeight = Math.min(75, Math.max(25, Number(savedLayout.row) || 55));
} catch (e) {}
function applyLayoutRatios() {
  editorSection.style.setProperty('--wide-pane-width', widePaneWidth + '%');
  editorSection.style.setProperty('--top-pane-height', topPaneHeight + '%');
  document.getElementById('column-resize').setAttribute('aria-valuenow', Math.round(widePaneWidth));
  document.getElementById('row-resize').setAttribute('aria-valuenow', Math.round(topPaneHeight));
}
function saveLayout() {
  try { localStorage.setItem('jaiBioBuilder_layout', JSON.stringify({ column: widePaneWidth, row: topPaneHeight })); } catch (e) {}
}
applyLayoutRatios();

for (const axis of ['column', 'row']) {
  const handle = document.getElementById(axis + '-resize');
  const direction = () => axis === 'column' && editorSection.dataset.mode === 'wide-right' ? -1 : 1;
  const setRatio = value => {
    if (axis === 'column') widePaneWidth = Math.min(70, Math.max(30, value));
    else topPaneHeight = Math.min(75, Math.max(25, value));
    applyLayoutRatios();
  };
  handle.addEventListener('pointerdown', event => {
    handle.setPointerCapture(event.pointerId);
    document.body.classList.add('resizing');
  });
  handle.addEventListener('pointermove', event => {
    if (!handle.hasPointerCapture(event.pointerId)) return;
    const rect = editorSection.getBoundingClientRect();
    const columnPosition = direction() === 1 ? event.clientX - rect.left : rect.right - event.clientX;
    setRatio(axis === 'column'
      ? columnPosition / rect.width * 100
      : (event.clientY - rect.top) / rect.height * 100);
  });
  handle.addEventListener('lostpointercapture', () => { document.body.classList.remove('resizing'); saveLayout(); });
  handle.addEventListener('keydown', event => {
    const negative = axis === 'column' ? 'ArrowLeft' : 'ArrowUp';
    const positive = axis === 'column' ? 'ArrowRight' : 'ArrowDown';
    if (![negative, positive, 'Home'].includes(event.key)) return;
    event.preventDefault();
    const ratio = axis === 'column' ? widePaneWidth : topPaneHeight;
    const step = (event.key === negative ? -2 : 2) * direction();
    setRatio(event.key === 'Home' ? 55 : ratio + step);
    saveLayout();
  });
  handle.addEventListener('dblclick', () => { setRatio(55); saveLayout(); });
}

const BEAUTIFY_KEY = 'jaiBioBuilder_beautify';
let beautifyOutput = false;
try { beautifyOutput = localStorage.getItem(BEAUTIFY_KEY) === '1'; } catch (e) {}

const BEAUTIFY_WIDTH = 100;
const BEAUTIFY_INDENT = '  ';
const BLOCK_TAGS = new Set(['address','article','aside','blockquote','details','dialog','div','dl','fieldset','figure','footer','form','h1','h2','h3','h4','h5','h6','header','hgroup','hr','li','main','menu','nav','ol','p','pre','search','section','table','ul']);
const BLOCK_SELECTOR = [...BLOCK_TAGS].join(',');
const RAW_TAGS = new Set(['pre','style','script','textarea']);

function isBlockish(node) {
  return !!node && node.nodeType === 1 &&
    (BLOCK_TAGS.has(node.tagName.toLowerCase()) || !!node.querySelector(BLOCK_SELECTOR));
}

function escapeTextForOutput(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\u00a0/g, '&nbsp;');
}

function tokenizeRun(nodes) {
  const tokens = [];
  let space = false;
  for (const n of nodes) {
    if (n.nodeType === 3) {
      for (const part of n.data.split(/([ \t\r\n\f]+)/)) {
        if (part === '') continue;
        if (/^[ \t\r\n\f]+$/.test(part)) space = true;
        else { tokens.push({ s: escapeTextForOutput(part), space }); space = false; }
      }
    } else if (n.nodeType === 8) {
      tokens.push({ s: '<!--' + n.data + '-->', space }); space = false;
    } else if (n.nodeType === 1 && n.tagName === 'BR') {
      tokens.push({ s: n.outerHTML, br: true }); space = false;
    } else if (n.nodeType === 1) {
      tokens.push({ s: n.outerHTML, space, link: n.tagName === 'A' }); space = false;
    }
  }
  return tokens;
}

function layoutTokens(tokens, pad) {

  const mixed = tokens.some(t => !t.link && !t.br);
  const linkPad = mixed ? pad + BEAUTIFY_INDENT : pad;
  const lines = [];
  let line = '', linePad = pad, prev = null;
  for (const t of tokens) {
    if (t.br) { lines.push(linePad + line + t.s); line = ''; linePad = pad; prev = t; continue; }
    if (!line) { line = t.s; linePad = t.link ? linkPad : pad; }
    else if (t.space && (t.link || (prev && prev.link) ||
             linePad.length + line.length + 1 + t.s.length > BEAUTIFY_WIDTH)) {
      lines.push(linePad + line);
      line = t.s; linePad = t.link ? linkPad : pad;
    }
    else line += (t.space ? ' ' : '') + t.s;
    prev = t;
  }
  if (line) lines.push(linePad + line);
  return lines;
}

function formatBlock(el, depth) {
  const pad = BEAUTIFY_INDENT.repeat(depth);
  const tag = el.tagName.toLowerCase();
  if (tag === 'hr' || RAW_TAGS.has(tag)) return [pad + el.outerHTML];

  const shallow = el.cloneNode(false).outerHTML;
  const close = '</' + tag + '>';
  const open = shallow.slice(0, shallow.length - close.length);
  const kids = [...el.childNodes];

  if (kids.some(isBlockish)) {
    return [pad + open, ...formatChildren(el, depth + 1), pad + close];
  }
  const tokens = tokenizeRun(kids);
  if (!tokens.length) return [pad + open + close];
  const inner = layoutTokens(tokens, '');
  const hasBr = tokens.some(t => t.br);
  if (inner.length === 1 && (!hasBr || tokens.length === 1) &&
      pad.length + open.length + inner[0].length + close.length <= BEAUTIFY_WIDTH) {
    return [pad + open + inner[0] + close];
  }
  return [pad + open, ...layoutTokens(tokens, pad + BEAUTIFY_INDENT), pad + close];
}

function formatChildren(parent, depth) {
  const pad = BEAUTIFY_INDENT.repeat(depth);
  const items = [];
  let run = null;
  for (const node of parent.childNodes) {
    if (isBlockish(node)) { run = null; items.push({ block: node }); }
    else if (node.nodeType === 1 || node.nodeType === 3 || node.nodeType === 8) {
      if (!run) { run = []; items.push({ run }); }
      run.push(node);
    }
  }
  const isList = parent.nodeType === 1 && /^(ul|ol)$/i.test(parent.tagName);
  const lines = [];
  for (const item of items) {
    const chunk = item.block
      ? formatBlock(item.block, depth)
      : layoutTokens(tokenizeRun(item.run), pad);
    if (!chunk.length) continue;
    if (lines.length && !isList) lines.push('');
    lines.push(...chunk);
  }
  return lines;
}

function beautifyHTML(html) {
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  for (const el of tpl.content.querySelectorAll('[style]')) {
    const style = el.getAttribute('style');
    if (style.length <= BEAUTIFY_WIDTH) continue;
    const declarations = splitCSSList(style, ';', false);
    if (declarations.length < 2) continue;

    let indent = BEAUTIFY_INDENT;
    for (let parent = el.parentElement; parent; parent = parent.parentElement) indent += BEAUTIFY_INDENT;
    const formatted = declarations.map(declaration => declaration.replace(
      /^[ \t\r\n\f]*(?=[^ \t\r\n\f])/,
      '\n' + indent
    )).join(';');
    el.setAttribute('style', formatted);
  }
  return formatChildren(tpl.content, 0).join('\n');
}

const MINIFY_RAW_TAGS = new Set([...RAW_TAGS, 'iframe', 'listing', 'noembed', 'noframes', 'noscript', 'plaintext', 'xmp']);

function isMinifyBoundary(node, style) {
  if (node?.nodeType !== Node.ELEMENT_NODE) return false;
  if (node.localName === 'br') return true;
  const display = style?.display;
  return display
    ? /^(block|flow-root|list-item|flex|grid|table)( |$)/.test(display)
    : BLOCK_TAGS.has(node.localName);
}

function minifyChildren(parent, original, style, trimEdges) {
  const collapse = style?.whiteSpaceCollapse;
  if (collapse ? collapse !== 'collapse' : /^(pre|break-spaces|var\()/.test(style?.whiteSpace || '')) return;

  const nodes = [...parent.childNodes];
  // Use the live editor's styles to honor CSS that gives text significant whitespace
  // or changes whether an element acts as a block.
  const styles = nodes.map((node, index) => {
    if (node.nodeType !== Node.ELEMENT_NODE) return null;
    return original ? editorWindow.getComputedStyle(original.childNodes[index]) : node.style;
  });
  nodes.forEach((node, index) => {
    if (node.nodeType === Node.TEXT_NODE) {
      let text = node.data.replace(/[ \t\r\n\f]+/g, ' ');
      if (index === 0 ? trimEdges : isMinifyBoundary(nodes[index - 1], styles[index - 1])) text = text.replace(/^ /, '');
      if (index === nodes.length - 1 ? trimEdges : isMinifyBoundary(nodes[index + 1], styles[index + 1])) text = text.replace(/ $/, '');
      if (text) node.data = text;
      else node.remove();
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE || node.namespaceURI !== 'http://www.w3.org/1999/xhtml') return;

    const inlineStyle = node.getAttribute('style');
    if (inlineStyle && /[\r\n]/.test(inlineStyle)) {
      node.setAttribute('style', splitCSSList(inlineStyle, ';', false)
        .map(declaration => declaration.replace(/^[ \t\r\n\f]+/, '')).join(';'));
    }
    if (MINIFY_RAW_TAGS.has(node.localName)) return;
    if (node.localName === 'template') {
      minifyChildren(node.content, null, null, true);
    } else {
      minifyChildren(node, original?.childNodes[index], styles[index], isMinifyBoundary(node, styles[index]));
    }
  });
}

function getOutputHTML() {
  if (beautifyOutput) return beautifyHTML(richEditor.innerHTML);
  const clone = richEditor.cloneNode(true);
  minifyChildren(clone, richEditor, editorWindow.getComputedStyle(richEditor), true);
  return clone.innerHTML;
}

let bundledJaiClassNames;

function splitCSSList(text, separator, trimParts = true) {
  const parts = [];
  let start = 0, depth = 0, quote = '';
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '\\') { i++; continue; }
    if (quote) { if (char === quote) quote = ''; continue; }
    if (char === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2);
      if (end < 0) break;
      i = end + 1;
    } else if (char === '"' || char === "'") quote = char;
    else if (char === '(' || char === '[' || char === '{') depth++;
    else if (char === ')' || char === ']' || char === '}') depth--;
    else if (char === separator && depth === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return trimParts ? parts.map(part => part.trim()) : parts;
}

function isStaticBioSelector(selector) {
  const syntax = selector.replace(/\[(?:[^\]"']|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')*\]/g, '');
  const staticPseudos = /^(?:is|where|not|has|empty|first-child|last-child|only-child|first-of-type|last-of-type|only-of-type|nth-child|nth-last-child|nth-of-type|nth-last-of-type|lang|dir)$/i;
  return !syntax.includes('::') && [...syntax.matchAll(/:([\w-]+)/g)].every(match => staticPseudos.test(match[1]));
}

function removeExportStyles(parent) {
  for (const style of parent.querySelectorAll('style')) style.remove();
  for (const template of parent.querySelectorAll('template')) removeExportStyles(template.content);
}

function getExportHTML() {
  if (!inlineStyling) return getOutputHTML();
  const clone = richEditor.cloneNode(true);
  const sheets = [...richEditor.querySelectorAll('style')];
  if (sheets.length) {
    bundledJaiClassNames ??= new Set(parseCSSClasses(BUNDLED_CSS).map(item => item.name));
    const jaiClasses = new Set([...bundledJaiClassNames, ...allClasses.map(item => item.name)]);
    inlineBioStyles(clone, sheets, jaiClasses);
  }
  if (!beautifyOutput) minifyChildren(clone, richEditor, editorWindow.getComputedStyle(richEditor), true);
  removeExportStyles(clone);
  return beautifyOutput ? beautifyHTML(clone.innerHTML) : clone.innerHTML;
}

function inlineBioStyles(clone, sheets, jaiClasses) {
  const userClasses = new Set();
  const properties = new Map();
  const choices = [];
  const css = [];
  const prefix = '--bio-export-' + Math.random().toString(36).slice(2) + '-';
  function collectUserClasses(rules) {
    for (const rule of rules) {
      if (rule.selectorText) {
        for (const name of selectorClasses(rule.selectorText)) {
          if (!jaiClasses.has(name)) userClasses.add(name);
        }
      }
      if (rule.cssRules) collectUserClasses(rule.cssRules);
    }
  }

  for (const style of sheets) {
    const isCustomClassStyle = style.hasAttribute('data-custom-class');
    const media = style.getAttribute('media')?.trim().toLowerCase();
    const type = style.getAttribute('type')?.trim().toLowerCase();
    if (type && type !== 'text/css') continue;
    const sheet = new editorWindow.CSSStyleSheet();
    sheet.replaceSync(stripAtImports(style.textContent));
    collectUserClasses(sheet.cssRules);
    if (media && media !== 'all') continue;
    for (const rule of sheet.cssRules) {
      if (rule.type !== CSSRule.STYLE_RULE) continue;
      const selectors = splitCSSList(rule.selectorText, ',').filter(selector => {
        const classes = selectorClasses(selector);
        return (isCustomClassStyle || !classes.length || classes.some(name => !jaiClasses.has(name))) && isStaticBioSelector(selector);
      });
      if (!selectors.length) continue;

      const markers = [];
      const declarations = new Set(rule.style);
      for (const declaration of splitCSSList(rule.style.cssText, ';')) {
        const property = declaration.slice(0, declaration.indexOf(':')).trim();
        if (property && !declarations.has(property) && /\bvar\(/i.test(rule.style.getPropertyValue(property))) {
          declarations.add(property);
        }
      }
      for (const property of declarations) {
        const value = rule.style.getPropertyValue(property);
        if (!value) continue;
        if (!properties.has(property)) properties.set(property, prefix + properties.size);
        const important = rule.style.getPropertyPriority(property) === 'important';
        const choice = choices.push({ property, value, important }) - 1;
        markers.push(`${properties.get(property)}: c${choice}${important ? ' !important' : ''};`);
      }
      if (markers.length) css.push(`${selectors.join(', ')} { ${markers.join(' ')} }`);
    }
  }

  const cloneNodes = clone.querySelectorAll('*');
  if (css.length) {
    // Let the browser resolve selector specificity, order and !important using
    // marker properties, not computed CSS values (which would include JAI CSS
    // and turn authored units such as em/% into pixels).
    const sheet = new editorWindow.CSSStyleSheet();
    const resets = [...properties.values()].map(marker => `${marker}: initial;`).join(' ');
    sheet.replaceSync(`:where(*) { ${resets} }\n${css.join('\n')}`);
    const previousSheets = editorDoc.adoptedStyleSheets;
    editorDoc.adoptedStyleSheets = [...previousSheets, sheet];
    try {
      const originals = richEditor.querySelectorAll('*');
      originals.forEach((original, index) => {
        const output = cloneNodes[index];
        if (!original.style || original.localName === 'style') return;
        const computed = editorWindow.getComputedStyle(original);
        const winners = [];
        for (const marker of properties.values()) {
          const encoded = computed.getPropertyValue(marker).trim();
          if (/^c\d+$/.test(encoded)) winners.push(+encoded.slice(1));
        }
        // Compare against the original inline style, not newly written winners.
        for (const index of winners.sort((a, b) => a - b)) {
          const { property, value, important } = choices[index];
          if (original.style.getPropertyValue(property) &&
              (!important || original.style.getPropertyPriority(property) === 'important')) continue;
          output.style.setProperty(property, value, important ? 'important' : '');
        }
      });
    } finally {
      editorDoc.adoptedStyleSheets = previousSheets;
    }
  }
  for (const node of cloneNodes) {
    if (!node.hasAttribute('class')) continue;
    const custom = [...node.classList].filter(name => userClasses.has(name));
    if (!custom.length) continue;
    node.classList.remove(...custom);
    if (!node.classList.length) node.removeAttribute('class');
  }
}

let sourceNeedsRefresh = false;

function refreshOutputPane() {
  if (htmlPane.hidden) return;
  if (sourceNeedsRefresh) {
    sourceEditor.value = getOutputHTML();
    sourceNeedsRefresh = false;
  }
  refreshSourceLines();
  queueLinkedHighlight();
}

function syncOutput(keepSource = false, { autosave = true } = {}) {
  sanitizeBioNodes(richEditor);
  if (keepSource !== true && document.activeElement !== sourceEditor) {
    sourceNeedsRefresh = true;
  }
  refreshOutputPane();
  updatePreview();

  if (autosave) saveDraft();
}


function useParagraphSeparator() {
  try { editorDoc.execCommand('defaultParagraphSeparator', false, 'p'); } catch (e) {}
}
useParagraphSeparator();
richEditor.addEventListener('focus', useParagraphSeparator);


function insertLineBreak() {
  const sel = editorDoc.getSelection();
  if (!sel || !sel.rangeCount) return;
  const range = sel.getRangeAt(0);
  if (!richEditor.contains(range.commonAncestorContainer)) return;
  range.deleteContents();
  const br = editorDoc.createElement('br');
  range.insertNode(br);

  let block = br.parentNode;
  while (block !== richEditor && !/^(P|DIV|LI|H[1-6]|BLOCKQUOTE|PRE)$/.test(block.nodeName)) block = block.parentNode;
  const after = editorDoc.createRange();
  after.setStartAfter(br);
  after.setEnd(block, block.childNodes.length);
  const rest = after.cloneContents();
  if (!rest.textContent.length && !rest.querySelector('br,img')) br.after(editorDoc.createElement('br'));
  const caret = editorDoc.createRange();
  caret.setStartAfter(br);
  caret.collapse(true);
  sel.removeAllRanges();
  sel.addRange(caret);
  richEditor.dispatchEvent(new Event('input', { bubbles: true }));
}
richEditor.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || !e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
  e.preventDefault();
  pushUndo();
  insertLineBreak();
});


richEditor.addEventListener('input', () => syncOutput());

const BIO_DROP_TAGS = new Set([
  'title', 'iframe', 'svg', 'meta', 'base', 'basefont', 'link',
  'script', 'noscript', 'embed', 'param'
]);
const BIO_UNWRAP_TAGS = new Set(['html', 'head', 'body', 'frameset', 'applet', 'object']);
const BIO_ID_PREFIX = 'user-content-';

function sanitizeBioNodes(parent) {
  for (let node of [...parent.childNodes]) {
    // Doctypes are normally discarded by fragment parsing; strip comments too.
    if (node.nodeType === Node.COMMENT_NODE || node.nodeType === Node.DOCUMENT_TYPE_NODE) {
      node.remove();
      continue;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) continue;
    // The HTML parser treats a stray quote in <span"> as part of the tag name.
    if (node.localName === 'span"') {
      const span = editorDoc.createElement('span');
      for (const attr of node.attributes) span.setAttributeNode(attr.cloneNode());
      span.append(...node.childNodes);
      node.replaceWith(span);
      node = span;
    }
    const tag = node.localName.toLowerCase();
    if (BIO_DROP_TAGS.has(tag)) {
      node.remove();
      continue;
    }

    sanitizeBioNodes(tag === 'template' && node.content ? node.content : node);

    if (BIO_UNWRAP_TAGS.has(tag)) {
      node.replaceWith(...node.childNodes);
      continue;
    }

    if (tag === 'a') {
      node.setAttribute('target', '_blank');
      node.setAttribute('rel', 'noopener noreferrer');
    } else if (tag === 'map') {
      node.removeAttribute('name');
    }
    const id = node.getAttribute('id');
    if (id !== null && !id.startsWith(BIO_ID_PREFIX)) node.setAttribute('id', BIO_ID_PREFIX + id);
  }
}

function parseBioHTML(html) {
  const holder = editorDoc.createElement('template');
  holder.innerHTML = html;
  sanitizeBioNodes(holder.content);
  return holder;
}

richEditor.addEventListener('copy', e => {
  const selection = editorDoc.getSelection();
  if (!e.clipboardData || !selection?.rangeCount || selection.isCollapsed) return;
  if (!richEditor.contains(selection.getRangeAt(0).commonAncestorContainer)) return;

  // The browser's rich copy includes computed editor styles in the clipboard HTML.
  const text = selection.toString();
  if (!text) return;
  e.clipboardData.setData('text/plain', text);
  e.preventDefault();
});

richEditor.addEventListener('paste', e => {
  e.preventDefault();
  const cd = e.clipboardData;
  const rawHTML = cd && cd.getData('text/html');
  const plain = cd ? cd.getData('text/plain') : '';
  const html = rawHTML || (
    plain.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r?\n/g, '<br>'));
  const fragment = parseBioHTML(html).content;
  const last = fragment.lastChild;
  const selection = editorDoc.getSelection();
  if (!last || !selection?.rangeCount) return;
  const range = selection.getRangeAt(0);
  if (!richEditor.contains(range.commonAncestorContainer)) return;
  pushUndo();
  range.deleteContents();
  const container = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
  const paragraph = container.closest('p');
  if (paragraph && richEditor.contains(paragraph) && [...fragment.childNodes].some(isBlockish)) {
    // Split the current paragraph rather than nesting block markup inside it.
    const rest = editorDoc.createRange();
    rest.setStart(range.startContainer, range.startOffset);
    rest.setEnd(paragraph, paragraph.childNodes.length);
    const trailing = paragraph.cloneNode(false);
    trailing.removeAttribute('id');
    trailing.append(rest.extractContents());
    paragraph.after(fragment);
    if (trailing.hasChildNodes()) last.after(trailing);
    if (!paragraph.textContent.trim() && !paragraph.querySelector(':not(br)')) paragraph.remove();
  } else {
    range.insertNode(fragment);
  }
  selection.collapse(last.parentNode, [...last.parentNode.childNodes].indexOf(last) + 1);
  richEditor.dispatchEvent(new Event('input', { bubbles: true }));
});


let _htmlEditTimer = null;
let lastEditorPane = '';
sourceEditor.addEventListener('focus', () => { lastEditorPane = 'source'; });
richEditor.addEventListener('focus', () => { lastEditorPane = 'visual'; });

function applySourceEdit() {
  if (sourceEditor.dataset.userEdited !== '1') return;
  sourceEditor.dataset.userEdited = '';
  pushUndo();
  richEditor.replaceChildren(parseBioHTML(sourceEditor.value).content);
  syncOutput(true);
  statusEl.textContent = 'Sanitized HTML applied to editor';
}

function replaceSourceRange(start, end, html) {
  sourceEditor.focus({ preventScroll: true });
  sourceEditor.setSelectionRange(start, end);
  if (!document.execCommand('insertText', false, html)) {
    sourceEditor.setRangeText(html, start, end, 'end');
    sourceEditor.dispatchEvent(new Event('input', { bubbles: true }));
  }
  clearTimeout(_htmlEditTimer);
  applySourceEdit();
}

sourceEditor.addEventListener('input', () => {
  sourceEditor.dataset.userEdited = '1';
  linkedEditorRange = null;
  paintLinkedLines(null);
  refreshSourceLines();
  clearTimeout(_htmlEditTimer);
  _htmlEditTimer = setTimeout(applySourceEdit, 400);
});


sourceEditor.addEventListener('blur', () => {
  clearTimeout(_htmlEditTimer);
  applySourceEdit();
  // Keep selected source unchanged when focus moves to a toolbar control.
  if (sourceWarnings.size || sourceEditor.selectionStart !== sourceEditor.selectionEnd) return;
  const cleanedHTML = getOutputHTML();
  if (sourceEditor.value !== cleanedHTML) {
    sourceEditor.value = cleanedHTML;
    refreshSourceLines();
    queueLinkedHighlight();
  }
});


function openManualCopyModal(text) {
  const modal = document.getElementById('manual-copy-modal');
  const box = document.getElementById('manual-copy-text');
  box.value = text;
  modal.style.display = 'flex';
  box.focus();
  box.select();
}
function closeManualCopyModal() { document.getElementById('manual-copy-modal').style.display = 'none'; }
document.getElementById('manual-copy-close').addEventListener('click', closeManualCopyModal);
document.getElementById('manual-copy-done').addEventListener('click', closeManualCopyModal);
document.getElementById('manual-copy-modal').addEventListener('click', e => {
  if (e.target === document.getElementById('manual-copy-modal')) closeManualCopyModal();
});

const beautifyBtn = document.getElementById('beautify-html-btn');
function refreshBeautifyBtn() {
  beautifyBtn.classList.toggle('active', beautifyOutput);
  beautifyBtn.textContent = beautifyOutput ? 'Minify' : 'Beautify';
  beautifyBtn.title = beautifyOutput ? 'Compact the HTML output' : 'Indent and space out the HTML output';
}
refreshBeautifyBtn();
beautifyBtn.addEventListener('click', () => {
  clearTimeout(_htmlEditTimer);
  applySourceEdit();
  beautifyOutput = !beautifyOutput;
  try { localStorage.setItem(BEAUTIFY_KEY, beautifyOutput ? '1' : '0'); } catch (e) {}
  refreshBeautifyBtn();
  sourceEditor.value = getOutputHTML();
  refreshSourceLines();
  updateLinkedHighlight();
  statusEl.textContent = beautifyOutput ? 'HTML output beautified' : 'HTML output minified';
});


const sourceGutter = document.getElementById('source-gutter');
const sourceMeasure = document.getElementById('source-measure');
const sourceLineHighlight = document.getElementById('source-line-highlight');
const sourceWarningLayer = document.getElementById('source-warning-layer');
const sourceWarningTooltip = document.createElement('div');
sourceWarningTooltip.id = 'source-warning-tooltip';
sourceWarningTooltip.setAttribute('role', 'tooltip');
sourceWarningTooltip.hidden = true;
document.body.append(sourceWarningTooltip);
const jumpSectionBtn = document.getElementById('jump-section-btn');
const autocompleteHtmlBtn = document.getElementById('autocomplete-html-btn');
const inlineStylingBtn = document.getElementById('inline-styling-btn');
const AUTO_CLOSE_KEY = 'jaiBioBuilder_autoCloseTags';
const INLINE_STYLING_KEY = 'jaiBioBuilder_inlineStyling';
const SOURCE_VOID_TAGS = new Set(['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr']);
const SOURCE_RAW_TAG = /^(iframe|noembed|noframes|noscript|script|style|textarea|title|xmp|plaintext)$/;
const SOURCE_ATTRIBUTES = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
const SOURCE_SYNTAX_TOKENS = /<!--[\s\S]*?(?:--!?>|$)|<![a-z][^>]*>?|(<\/?)([a-z][\w:.-]*)(?=[\s/>]|$)((?:[^<>"']|"[^"]*(?:"|$)|'[^']*(?:'|$))*)(>)?|&(?:#\d+|#x[\da-f]+|[a-z][\da-z]*);/gi;

function findRawSourceClosingTag(html, tag, start) {
  if (tag === 'plaintext') return null;
  const close = new RegExp('</' + tag + '[\\t\\n\\f\\r ]*>', 'ig');
  close.lastIndex = start;
  return close.exec(html);
}
const sourceViewport = sourceEditor.parentElement;
const sourceSyntax = typeof Highlight === 'function' && CSS.highlights
  ? Object.fromEntries(['tag', 'attribute', 'value', 'comment', 'entity'].map(kind => {
      const highlight = new Highlight();
      CSS.highlights.set('jai-source-' + kind, highlight);
      return [kind, highlight];
    }))
  : null;
let linkedEditorRange = null;
let linkedSourceLines = null;
let measuredSource = null;
let measuredSourceWidth = 0;
let sourceLineLayout = [];
let sourcePaddingTop = 0;
let sourcePaddingLeft = 0;
let sourceLineHeight = 0;
let sourceWarnings = new Map();
let warningTooltipAnchor = null;
let linkedHighlightQueued = false;
let autoCloseTags = true;
try { autoCloseTags = localStorage.getItem(AUTO_CLOSE_KEY) !== '0'; } catch (e) {}
let inlineStyling = true;
try { inlineStyling = localStorage.getItem(INLINE_STYLING_KEY) !== '0'; } catch (e) {}

// Inspect the source rather than the parsed DOM: the browser drops some markup
// (such as document wrappers and doctypes) before the sanitizer can see it.
function findSourceWarnings(html, rows) {
  const warnings = new Map();
  const starts = [];
  let offset = 0;
  for (const row of rows) { starts.push(offset); offset += row.length + 1; }
  function lineAt(position) {
    let lo = 0, hi = starts.length;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >>> 1;
      if (starts[mid] <= position) lo = mid;
      else hi = mid;
    }
    return lo;
  }
  function warn(start, end, reason) {
    const last = lineAt(Math.max(start, end - 1));
    for (let line = lineAt(start); line <= last; line++) {
      if (!warnings.has(line)) warnings.set(line, new Set());
      warnings.get(line).add(reason);
    }
  }

  const tokens = /<!--[\s\S]*?(?:--!?>|$)|<!doctype\b[^>]*>|<(\/?)([a-z][\w:.-]*)(?=[\s/>])((?:[^<>"']|"[^"]*"|'[^']*')*)>/gi;
  const decoder = document.createElement('textarea');
  let removed = null;
  let match;
  while ((match = tokens.exec(html))) {
    const [text, slash, name, attributes] = match;
    const start = match.index;
    const end = tokens.lastIndex;
    if (!name) {
      if (!removed) warn(start, end, text.startsWith('<!--')
        ? 'HTML comments are stripped in the final bio.'
        : '<!DOCTYPE> is stripped in the final bio.');
      continue;
    }
    const tag = name.toLowerCase();
    const closing = slash === '/';
    const isVoid = SOURCE_VOID_TAGS.has(tag) || tag === 'basefont';
    const selfClosedSVG = tag === 'svg' && /\/\s*>$/.test(text);
    if (!closing && SOURCE_RAW_TAG.test(tag)) {
      const ending = findRawSourceClosingTag(html, tag, end);
      tokens.lastIndex = ending ? ending.index + ending[0].length : html.length;
      if (!removed && (BIO_DROP_TAGS.has(tag) || (tag === 'style' && inlineStyling))) {
        warn(start, tokens.lastIndex, tag === 'style'
          ? '<style> stays in the editor. Copy and Download move supported rules inline and remove the stylesheet; hover, pseudo-elements, and conditional rules are not exported.'
          : `<${tag}> is stripped in the final bio, including its contents.`);
      }
      continue;
    }
    if (removed) {
      if (tag === removed.tag) {
        if (closing) removed.depth--;
        else if (!selfClosedSVG) removed.depth++;
        if (removed.depth === 0) {
          warn(removed.start, end, removed.reason);
          removed = null;
        }
      }
      continue;
    }
    if (BIO_DROP_TAGS.has(tag)) {
      const reason = `<${tag}> is stripped in the final bio${isVoid || closing ? '.' : ', including its contents.'}`;
      if (closing || isVoid || selfClosedSVG) warn(start, end, reason);
      else removed = { tag, start, depth: 1, reason };
      continue;
    }
    if (BIO_UNWRAP_TAGS.has(tag)) {
      warn(start, end, `<${tag}> tags are stripped in the final bio; their contents are kept.`);
    }
    if (closing) continue;

    const attrs = new Map();
    for (const attr of attributes.matchAll(SOURCE_ATTRIBUTES)) {
      const key = attr[1].toLowerCase();
      if (!attrs.has(key)) attrs.set(key, attr[2] ?? attr[3] ?? attr[4] ?? '');
    }
    function attrValue(key) {
      const value = attrs.get(key);
      if (!value?.includes('&')) return value;
      decoder.innerHTML = value.replace(/</g, '&lt;');
      return decoder.value;
    }
    if (attrs.has('id') && !attrValue('id').startsWith(BIO_ID_PREFIX)) {
      warn(start, end, `The id gets the ${BIO_ID_PREFIX} prefix in the final bio.`);
    }
    if (tag === 'map' && attrs.has('name')) {
      warn(start, end, 'The name attribute on <map> is stripped in the final bio.');
    }
    if (tag === 'a' && (attrValue('target') !== '_blank' || attrValue('rel') !== 'noopener noreferrer')) {
      warn(start, end, '<a> gets target="_blank" and rel="noopener noreferrer" in the final bio.');
    }
  }
  if (removed) warn(removed.start, html.length, removed.reason);
  return warnings;
}

function hideSourceWarningTooltip() {
  sourceWarningTooltip.hidden = true;
  warningTooltipAnchor = null;
}

function positionSourceWarningTooltip() {
  if (!warningTooltipAnchor) return;
  const anchor = warningTooltipAnchor.getBoundingClientRect();
  const gutter = sourceGutter.getBoundingClientRect();
  if (anchor.bottom <= gutter.top || anchor.top >= gutter.bottom) {
    hideSourceWarningTooltip();
    return;
  }
  const width = sourceWarningTooltip.offsetWidth;
  const height = sourceWarningTooltip.offsetHeight;
  const top = anchor.bottom + height + 5 <= window.innerHeight ? anchor.bottom + 5 : anchor.top - height - 5;
  sourceWarningTooltip.style.left = Math.max(8, Math.min(anchor.right + 3, window.innerWidth - width - 8)) + 'px';
  sourceWarningTooltip.style.top = Math.max(0, top) + 'px';
}

function showSourceWarningTooltip(button, reasons) {
  warningTooltipAnchor = button;
  sourceWarningTooltip.textContent = [...reasons].join('\n');
  sourceWarningTooltip.hidden = false;
  positionSourceWarningTooltip();
}

document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && warningTooltipAnchor) hideSourceWarningTooltip();
});
document.addEventListener('pointerdown', event => {
  if (warningTooltipAnchor && event.target !== warningTooltipAnchor && !sourceWarningTooltip.contains(event.target)) {
    hideSourceWarningTooltip();
  }
});

function refreshSourceSyntax(html, rows) {
  if (!sourceSyntax) return;
  Object.values(sourceSyntax).forEach(highlight => highlight.clear());

  // Colour the existing plain-text mirror, so no spans can change where the textarea wraps.
  let offset = 0;
  const starts = rows.map(row => {
    const start = offset;
    offset += row.length + 1;
    return start;
  });
  function endpoint(position) {
    let lo = 0, hi = starts.length;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >>> 1;
      if (starts[mid] <= position) lo = mid;
      else hi = mid;
    }
    const row = sourceMeasure.children[lo];
    return [row.firstChild || row, position - starts[lo]];
  }
  function paint(kind, start, end) {
    const range = new Range();
    range.setStart(...endpoint(start));
    range.setEnd(...endpoint(end));
    sourceSyntax[kind].add(range);
  }

  // Match source text rather than parsing it as markup; incomplete tags are normal while typing.
  const tokens = new RegExp(SOURCE_SYNTAX_TOKENS);
  let token;
  while ((token = tokens.exec(html))) {
    const [text, opener, name, attributes, closer] = token;
    const start = token.index, end = tokens.lastIndex;
    if (!name) {
      paint(text.startsWith('<!--') ? 'comment' : text[0] === '&' ? 'entity' : 'tag', start, end);
      continue;
    }
    const attributeStart = start + opener.length + name.length;
    paint('tag', start, attributeStart);
    if (closer) paint('tag', end - 1, end);
    const namesAndValues = /([^\s"'<>/=]+)(?:\s*=\s*("[^"]*(?:"|$)|'[^']*(?:'|$)|[^\s"'\x60=<>]+)?)?/g;
    for (const attr of attributes.matchAll(namesAndValues)) {
      const attrStart = attributeStart + attr.index;
      paint('attribute', attrStart, attrStart + attr[1].length);
      if (attr[2]) {
        const valueEnd = attrStart + attr[0].length;
        paint('value', valueEnd - attr[2].length, valueEnd);
      }
    }
    // Angle brackets inside these elements are text, not HTML tags.
    if (opener === '<' && closer && /^(script|style|textarea|title)$/i.test(name)) {
      const closing = new RegExp('</' + name + '(?=[\\s/>])', 'ig');
      closing.lastIndex = end;
      const match = closing.exec(html);
      if (!match) break;
      tokens.lastIndex = match.index;
    }
  }
  sourceViewport.classList.add('source-syntax');
}

function refreshSourceLines() {
  if (htmlPane.hidden) return;
  const html = sourceEditor.value;
  if (html !== measuredSource) {
    const rows = html.split('\n');
    const mirror = document.createDocumentFragment();
    const gutter = document.createDocumentFragment();
    const marks = document.createDocumentFragment();
    hideSourceWarningTooltip();
    sourceWarnings = findSourceWarnings(html, rows);
    for (let i = 0; i < rows.length; i++) {
      const row = document.createElement('div');
      row.textContent = rows[i];
      mirror.append(row);
      const gutterRow = document.createElement('div');
      gutterRow.className = 'source-gutter-row';
      const reasons = sourceWarnings.get(i);
      if (reasons) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'source-warning-icon';
        button.textContent = 'ⓘ';
        button.setAttribute('aria-label', `Line ${i + 1}. ${[...reasons].join(' ')}`);
        const show = () => showSourceWarningTooltip(button, reasons);
        button.addEventListener('pointerenter', show);
        button.addEventListener('focus', show);
        button.addEventListener('click', show);
        button.addEventListener('pointerleave', event => {
          if (warningTooltipAnchor === button && document.activeElement !== button &&
              !sourceWarningTooltip.contains(event.relatedTarget)) hideSourceWarningTooltip();
        });
        button.addEventListener('blur', () => {
          if (warningTooltipAnchor === button) hideSourceWarningTooltip();
        });
        gutterRow.append(button);

        const mark = document.createElement('div');
        mark.className = 'source-warning-line';
        mark.dataset.line = i;
        marks.append(mark);
      }
      const number = document.createElement('span');
      number.textContent = i + 1;
      number.setAttribute('aria-hidden', 'true');
      gutterRow.append(number);
      gutter.append(gutterRow);
    }
    sourceMeasure.replaceChildren(mirror);
    refreshSourceSyntax(html, rows);
    sourceGutter.replaceChildren(gutter);
    sourceWarningLayer.replaceChildren(marks);
    sourceGutter.style.minWidth = Math.max(44, String(rows.length).length * 7 + 37) + 'px';
    measuredSource = html;
    measuredSourceWidth = 0;
    sourceLineLayout = [];
  }

  // Match the textarea's content width, excluding its padding and scrollbar.
  const style = getComputedStyle(sourceEditor);
  const scrollbar = sourceEditor.offsetWidth - sourceEditor.clientWidth;
  sourcePaddingLeft = parseFloat(style.paddingLeft);
  const width = sourceEditor.getBoundingClientRect().width - scrollbar - sourcePaddingLeft - parseFloat(style.paddingRight);
  if (width > 0 && width !== measuredSourceWidth) {
    measuredSourceWidth = width;
    sourcePaddingTop = parseFloat(style.paddingTop);
    sourceLineHeight = parseFloat(style.lineHeight);
    sourceMeasure.style.width = width + 'px';
    sourceLineLayout = Array.from(sourceMeasure.children, row => ({ top: row.offsetTop, height: row.offsetHeight }));
    sourceLineLayout.forEach(({ height }, i) => { sourceGutter.children[i].style.height = height + 'px'; });
    for (const mark of sourceWarningLayer.children) {
      const { top, height } = sourceLineLayout[mark.dataset.line];
      mark.style.top = (sourcePaddingTop + top) + 'px';
      mark.style.height = height + 'px';
    }
  }

  paintLinkedLines(linkedSourceLines);
}

function paintLinkedLines(lines) {
  linkedSourceLines = lines;
  sourceGutter.querySelectorAll('.linked-line').forEach(line => line.classList.remove('linked-line'));
  const first = lines && sourceLineLayout[lines.first];
  const last = lines && sourceLineLayout[lines.last];
  sourceLineHighlight.hidden = !first || !last;
  if (first && last) {
    sourceLineHighlight.style.height = (last.top + last.height - first.top) + 'px';
    for (let i = lines.first; i <= lines.last; i++) sourceGutter.children[i]?.classList.add('linked-line');
  }
  syncSourceScroll();
}

function syncSourceScroll() {
  const scrollTop = sourceEditor.scrollTop;
  sourceGutter.scrollTop = scrollTop;
  sourceWarningLayer.style.transform = `translateY(${-scrollTop}px)`;
  positionSourceWarningTooltip();
  if (sourceSyntax) {
    sourceMeasure.style.transform = `translate(${sourcePaddingLeft - sourceEditor.scrollLeft}px, ${sourcePaddingTop - scrollTop}px)`;
  }
  if (!sourceLineHighlight.hidden) {
    sourceLineHighlight.style.top = (sourcePaddingTop + sourceLineLayout[linkedSourceLines.first].top - scrollTop) + 'px';
  }
}

sourceEditor.addEventListener('scroll', syncSourceScroll);
if (sourceSyntax) {
  sourceEditor.addEventListener('compositionstart', () => sourceViewport.classList.add('source-composing'));
  sourceEditor.addEventListener('compositionend', () => sourceViewport.classList.remove('source-composing'));
}
new ResizeObserver(refreshSourceLines).observe(sourceEditor);
document.fonts?.addEventListener('loadingdone', () => {
  measuredSourceWidth = 0;
  refreshSourceLines();
});

function getSourcePositionTop(lineIndex, column) {
  const row = sourceMeasure.children[lineIndex];
  const layout = sourceLineLayout[lineIndex];
  if (!layout || !column || !row?.firstChild) return layout?.top || 0;
  // A selection can start partway through a wrapped logical line.
  const range = document.createRange();
  range.setStart(row.firstChild, column);
  range.setEnd(row.firstChild, Math.min(column + 1, row.textContent.length));
  const rect = range.getClientRects()[0];
  const wrappedRow = rect ? Math.round((rect.top - row.getBoundingClientRect().top) / sourceLineHeight) : 0;
  return layout.top + wrappedRow * sourceLineHeight;
}

function indexSourceHTML(html) {
  const elements = [], characters = [], stack = [];
  let rawOpen = false;
  const decoder = document.createElement('textarea');
  const token = /<!--[\s\S]*?(?:-->|$)|<![^>]*>|<\/?[a-zA-Z][\w:.-]*(?:[^>"']|"[^"]*"|'[^']*')*>/g;
  function addText(start, end) {
    for (let i = start; i < end;) {
      const entity = html[i] === '&' && html.slice(i, end).match(/^&(?:#x[\da-f]+|#\d+|[a-z][\da-z]+);/i);
      const raw = entity ? entity[0] : html[i];
      let text = raw;
      if (entity) { decoder.innerHTML = raw; text = decoder.value; }
      for (let j = 0; j < text.length; j++) {
        if (!/\s/.test(text[j])) characters.push({ start: i, end: i + raw.length });
      }
      i += raw.length;
    }
  }
  let cursor = 0, match;
  while ((match = token.exec(html))) {
    addText(cursor, match.index);
    const text = match[0], name = text.match(/^<\/?([\w:.-]+)/)?.[1].toLowerCase();
    cursor = token.lastIndex;
    if (!name) continue;
    if (text.startsWith('</')) {
      const index = stack.map(el => el.tag).lastIndexOf(name);
      if (index !== -1) {
        for (const el of stack.splice(index)) el.end = cursor;
      }
    } else {
      const el = { tag: name, start: match.index, end: cursor };
      elements.push(el);
      if (!SOURCE_VOID_TAGS.has(name) && !/\/\s*>$/.test(text)) {
        stack.push(el);
        // Raw-text elements may contain angle brackets that are not HTML tags.
        if (/^(script|style|textarea|title)$/.test(name)) {
          const close = new RegExp('</' + name + '\\s*>', 'ig');
          close.lastIndex = cursor;
          const ending = close.exec(html);
          rawOpen = !ending;
          const end = ending ? ending.index : html.length;
          addText(cursor, end);
          el.end = ending ? close.lastIndex : html.length;
          stack.pop();
          cursor = token.lastIndex = el.end;
        }
      }
    }
  }
  addText(cursor, html.length);
  stack.forEach(el => { el.end = html.length; });
  return { elements, characters, rawOpen, tailStart: cursor };
}

function sourceRangeForEditorRange(range) {
  if (!range || !richEditor.contains(range.startContainer) || !richEditor.contains(range.endContainer)) return null;
  const html = sourceEditor.value;
  const index = indexSourceHTML(html);

  if (range.collapsed || !range.toString().replace(/\s/g, '')) {
    let el = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
    if (el === richEditor) el = richEditor.childNodes[range.startOffset] || richEditor.lastChild;
    if (el?.nodeType !== 1) el = el?.parentElement;
    const block = el?.closest('p,li,h1,h2,h3,h4,h5,h6,blockquote,pre');
    if (block && richEditor.contains(block)) el = block;
    const nodes = [...richEditor.querySelectorAll('*')];
    const ordinal = nodes.filter(node => node.tagName === el?.tagName).indexOf(el);
    const section = index.elements.filter(node => node.tag === el?.tagName.toLowerCase())[ordinal];
    if (section) return { start: section.start, end: section.end };
    return html ? { start: 0, end: html.length } : null;
  }

  const prefix = editorDoc.createRange();
  prefix.selectNodeContents(richEditor);
  prefix.setEnd(range.startContainer, range.startOffset);
  const start = prefix.cloneContents().textContent.replace(/\s/g, '').length;
  prefix.setEnd(range.endContainer, range.endOffset);
  const end = prefix.cloneContents().textContent.replace(/\s/g, '').length;
  if (!index.characters[start] || !index.characters[end - 1]) return null;
  return { start: index.characters[start].start, end: index.characters[end - 1].end };
}

function updateLinkedHighlight() {
  if (htmlPane.hidden) return null;
  if (editorPane.inert) { paintLinkedLines(null); return null; }
  const mapped = sourceRangeForEditorRange(linkedEditorRange);
  if (!mapped) { paintLinkedLines(null); return null; }
  const html = sourceEditor.value;
  paintLinkedLines({
    first: html.slice(0, mapped.start).split('\n').length - 1,
    last: html.slice(0, Math.max(mapped.start, mapped.end - 1)).split('\n').length - 1
  });
  return mapped;
}

function queueLinkedHighlight() {
  if (htmlPane.hidden || linkedHighlightQueued) return;
  linkedHighlightQueued = true;
  queueMicrotask(() => {
    linkedHighlightQueued = false;
    updateLinkedHighlight();
  });
}

editorDoc.addEventListener('selectionchange', () => {
  if (document.activeElement === sourceEditor) return;
  const selection = editorDoc.getSelection();
  if (!selection?.rangeCount) return;
  const range = selection.getRangeAt(0);
  if (!richEditor.contains(range.commonAncestorContainer)) return;
  linkedEditorRange = range.cloneRange();
  queueLinkedHighlight();
});


jumpSectionBtn.addEventListener('mousedown', event => event.preventDefault());
jumpSectionBtn.addEventListener('click', () => {
  refreshSourceLines();
  const mapped = updateLinkedHighlight();
  if (!mapped) { statusEl.textContent = 'Select text or place the caret in Edit first.'; return; }
  const column = mapped.start - (sourceEditor.value.slice(0, mapped.start).lastIndexOf('\n') + 1);
  sourceEditor.focus({ preventScroll: true });
  sourceEditor.setSelectionRange(mapped.start, mapped.end);
  sourceEditor.scrollTop = Math.max(0, sourcePaddingTop + getSourcePositionTop(linkedSourceLines.first, column) - sourceEditor.clientHeight / 3);
  sourceEditor.scrollLeft = 0;
  syncSourceScroll();
  statusEl.textContent = 'HTML line ' + (linkedSourceLines.first + 1) +
    (linkedSourceLines.last > linkedSourceLines.first ? '–' + (linkedSourceLines.last + 1) : '');
});

function refreshAutoCloseButton() {
  autocompleteHtmlBtn.textContent = 'Auto-close: ' + (autoCloseTags ? 'On' : 'Off');
  autocompleteHtmlBtn.setAttribute('aria-pressed', String(autoCloseTags));
}
autocompleteHtmlBtn.addEventListener('click', () => {
  autoCloseTags = !autoCloseTags;
  try { localStorage.setItem(AUTO_CLOSE_KEY, autoCloseTags ? '1' : '0'); } catch (e) {}
  refreshAutoCloseButton();
});
refreshAutoCloseButton();

function refreshInlineStylingButton() {
  inlineStylingBtn.textContent = 'Inline Style: ' + (inlineStyling ? 'On' : 'Off');
  inlineStylingBtn.setAttribute('aria-pressed', String(inlineStyling));
}
inlineStylingBtn.addEventListener('click', () => {
  inlineStyling = !inlineStyling;
  try { localStorage.setItem(INLINE_STYLING_KEY, inlineStyling ? '1' : '0'); } catch (e) {}
  refreshInlineStylingButton();
  measuredSource = null;
  refreshSourceLines();
});
refreshInlineStylingButton();

sourceEditor.addEventListener('beforeinput', event => {
  if (!autoCloseTags || event.isComposing || event.inputType !== 'insertText' || event.data !== '>' ||
      sourceEditor.selectionStart !== sourceEditor.selectionEnd) return;
  const pos = sourceEditor.selectionStart;
  const before = sourceEditor.value.slice(0, pos);
  const opening = before.match(/<([a-zA-Z][\w:.-]*)(?:[^<>"']|"[^"]*"|'[^']*')*$/);
  if (!opening || /\/\s*$/.test(opening[0])) return;
  const tag = opening[1], lower = tag.toLowerCase();
  if (SOURCE_VOID_TAGS.has(lower)) return;
  const preceding = before.slice(0, opening.index);
  // Do not complete apparent tags inside comments or raw script/style content.
  if (preceding.lastIndexOf('<!--') > preceding.lastIndexOf('-->')) return;
  const context = indexSourceHTML(preceding);
  if (context.rawOpen || /<\/?[a-zA-Z]/.test(preceding.slice(context.tailStart))) return;
  const after = sourceEditor.value.slice(pos);
  if (new RegExp('^\\s*</' + tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*>', 'i').test(after)) return;
  event.preventDefault();
  const insertion = '></' + tag + '>';
  // execCommand preserves the textarea's native undo history as one edit.
  if (!document.execCommand('insertText', false, insertion)) {
    sourceEditor.setRangeText(insertion, pos, pos, 'end');
    sourceEditor.dispatchEvent(new Event('input', { bubbles: true }));
  }
  sourceEditor.setSelectionRange(pos + 1, pos + 1);
});

const downloadHtmlBtn = document.getElementById('download-html-btn');
function downloadFile(text, type, filename) {
  const blob = new Blob([text], { type: `${type};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

if (downloadHtmlBtn) {
  downloadHtmlBtn.addEventListener('click', () => {
    applySourceEdit();
    downloadFile(getExportHTML(), 'text/html', 'jai-bio-builder-output.html');
  });
}

document.getElementById('copy-html-btn').addEventListener('click', () => {
  applySourceEdit();
  const text = getExportHTML();
  const btn = document.getElementById('copy-html-btn');
  const showCopied = () => {
    btn.textContent = 'Copied!';
    setTimeout(() => { btn.textContent = 'Copy'; }, 1500);
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(showCopied).catch(() => openManualCopyModal(text));
  } else {
    openManualCopyModal(text);
  }
});

async function copyClassName(className, button) {
  const originalLabel = 'Copy';
  const showCopied = () => {
    button.textContent = 'Copied!';
    setTimeout(() => { button.textContent = originalLabel; }, 1500);
  };
  try {
    if (!navigator.clipboard || !navigator.clipboard.writeText) throw new Error('Clipboard unavailable');
    await navigator.clipboard.writeText(className);
    showCopied();
  } catch (e) {
    openManualCopyModal(className);
  }
}


const AUTOSAVE_KEY   = 'jai-bio-builder-draft';
const AUTOSAVE_DELAY = 600; 

const autosaveIndicator = document.getElementById('autosave-indicator');
const restoreModal      = document.getElementById('restore-modal');

let _autosaveTimer = null;
let lastSavedAt     = null;
let pendingDraft     = null; 

function saveDraft() {
  clearTimeout(_autosaveTimer);
  _autosaveTimer = setTimeout(() => {
    try {
      const draft = {
        html: richEditor.innerHTML,
        previewBg: previewBg,
        savedAt: Date.now()
      };
      localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(draft));
      lastSavedAt = draft.savedAt;
      updateAutosaveIndicator();
    } catch (e) {
      console.warn('Autosave failed:', e);
      if (autosaveIndicator) autosaveIndicator.textContent = 'Autosave failed';
    }
  }, AUTOSAVE_DELAY);
}

function updateAutosaveIndicator() {
  if (!autosaveIndicator) return;
  if (!lastSavedAt) { autosaveIndicator.textContent = ''; return; }
  const secs = Math.round((Date.now() - lastSavedAt) / 1000);
  let label;
  if (secs < 3) label = 'Draft saved';
  else if (secs < 60) label = `Draft saved ${secs}s ago`;
  else label = `Draft saved ${Math.round(secs / 60)}m ago`;
  autosaveIndicator.textContent = label;
}
setInterval(updateAutosaveIndicator, 3000);

function applyDraft(draft) {

  richEditor.replaceChildren(parseBioHTML(draft.html).content);
  const key = backgroundKeyForColor(draft.previewBg);
  if (key !== 'custom' || /^#[0-9a-f]{6}$/i.test(draft.previewBg)) setPreviewBg(draft.previewBg, key);
  syncOutput();
  statusEl.textContent = 'Draft restored';
}

function clearDraft() {

  clearTimeout(_autosaveTimer);
  localStorage.removeItem(AUTOSAVE_KEY);
}

function checkForDraft() {
  try {
    const raw = localStorage.getItem(AUTOSAVE_KEY);
    if (!raw) return;
    const draft = JSON.parse(raw);
    if (typeof draft?.html !== 'string' || !draft.html.trim()) return;

    pendingDraft = draft;

    const mins = Math.round((Date.now() - (draft.savedAt || 0)) / 60000);
    const timeLabel = mins < 1 ? 'moments ago' : mins < 60 ? `${mins} min ago` : 'a while ago';
    document.getElementById('restore-modal-info').textContent =
      `We found an autosaved bio from ${timeLabel}.`;
    document.getElementById('restore-draft-section').hidden = false;
    document.getElementById('recent-projects-draft-note').hidden = false;
  } catch (e) {
    console.warn('Failed to check for draft:', e);
  }
}

function handleDiscard() {
  clearDraft();
  restoreModal.close();
  pendingDraft = null;
  statusEl.textContent = 'Started with a fresh bio';
}

document.getElementById('restore-confirm-btn').addEventListener('click', () => {
  restoreModal.close();
  if (pendingDraft) applyDraft(pendingDraft);
  pendingDraft = null;
});
document.getElementById('restore-discard-btn').addEventListener('click', handleDiscard);
restoreModal.addEventListener('close', () => { pendingDraft = null; });

document.getElementById('clear-draft-btn').addEventListener('click', () => {
  clearDraft();
  lastSavedAt = null;
  autosaveIndicator.textContent = 'Draft cleared';
  statusEl.textContent = 'Cleared saved draft (current editor content untouched)';
  setTimeout(() => {
    if (!lastSavedAt) autosaveIndicator.textContent = '';
  }, 2500);
});





function saveSelection() {
  const sel = editorDoc.getSelection();
  if (sel && sel.rangeCount > 0) {
    savedRange = sel.getRangeAt(0).cloneRange();
    const txt = savedRange.toString();
    statusEl.textContent = txt
      ? `Selected: "${txt.slice(0, 70)}${txt.length > 70 ? '…' : ''}"`
      : 'Cursor placed';
    updateFontSizeDisplay();
  }
}

function restoreSelection() {
  if (!savedRange) return false;
  richEditor.focus();
  const sel = editorDoc.getSelection();
  sel.removeAllRanges();
  sel.addRange(savedRange);
  return true;
}

// Tigerfonts catalog, grouped by its original categories.
const fontGroups = [
  ['Sans-Serif', 'sans-serif', 'Aldrich|Alegreya Sans SC|DM Sans|Inter|Jua|Jura|Lato|Lexend|Mitr|Montserrat|Montserrat Alternates|Noto Sans JP|Noto Sans KR|Noto Sans SC|Pangolin|Playpen Sans Hebrew|Poppins|Raleway|Roboto|Roboto Condensed|Share Tech'],
  ['Serif', 'serif', 'Abril Fatface|Aladin|Berkshire Swash|Cardo|Cinzel|Crimson Text|DM Serif Text|Fraunces|Tagesschrift'],
  ['Display', 'sans-serif', 'Black Ops One|Chango|Cherry Bomb One|Graduate|Fascinate|Lobster|Monoton|Notable|Orbitron|Pirata One|Rubik Glitch|Sigmar One'],
  ['Cursive', 'cursive', 'Dancing Script|Oleo Script|Pacifico|Petit Formal Script'],
  ['Decorative', 'fantasy', 'Cinzel Decorative|Caveat|Caveat Brush|Courgette|Grenze Gotisch|Jim Nightshade|Lacquer|Rock Salt|Sunshiney'],
  ['Monospace', 'monospace', 'Courier Prime|Cutive Mono|Special Elite'],
  ['Pixel', 'monospace', 'DotGothic16|Jacquard 12|Jacquard 24|Silkscreen|Pixelify Sans|Press Start 2P|VT323'],
  ['System', '', 'cursive|fangsong|fantasy|math|monospace|sans-serif|serif|system-ui|ui-monospace|ui-rounded|ui-sans-serif|ui-serif'],
  ['Do Not Use', 'sans-serif', 'Linefont']
];
const fontFamilies = new Map();
const fontsToggle = document.getElementById('fonts-toggle');
const fontDialog = document.getElementById('font-dialog');
const fontSearch = document.getElementById('font-search');
const fontList = document.getElementById('font-list');
const fontSample = document.getElementById('font-sample');
const fontApply = document.getElementById('font-apply');
let fontRange = null;
let fontPreviewLoaded = false;

function updateFontSample() {
  const family = fontFamilies.get(fontList.value);
  fontSample.style.fontFamily = family || '';
  fontSample.textContent = family
    ? fontRange?.toString().trim().slice(0, 120) || 'The quick brown fox jumps over the lazy dog.'
    : 'No matching fonts.';
  document.getElementById('font-note').textContent = fontList.value === 'Linefont'
    ? 'Tigerfonts marks Linefont “Do Not Use”: it displays line symbols instead of normal text.' : '';
  fontApply.disabled = !family || !fontRange;
}

function filterFonts() {
  const previous = fontList.value;
  const query = fontSearch.value.trim().toLowerCase();
  fontList.replaceChildren();
  for (const [category, fallback, names] of fontGroups) {
    const group = document.createElement('optgroup');
    group.label = category;
    for (const name of names.split('|')) {
      const family = fallback ? `"${name}", ${fallback}` : name;
      fontFamilies.set(name, family);
      if (`${name} ${category}`.toLowerCase().includes(query)) group.append(new Option(name));
    }
    if (group.children.length) fontList.append(group);
  }
  if ([...fontList.options].some(option => option.value === previous)) fontList.value = previous;
  else if (fontList.options.length) fontList.selectedIndex = 0;
  updateFontSample();
}

fontsToggle.addEventListener('mousedown', event => {
  const selection = editorDoc.getSelection();
  if (selection?.rangeCount && richEditor.contains(selection.getRangeAt(0).commonAncestorContainer)) saveSelection();
  event.preventDefault();
});
fontsToggle.addEventListener('click', () => {
  fontRange = savedRange && richEditor.contains(savedRange.commonAncestorContainer) && savedRange.toString().trim()
    ? savedRange.cloneRange() : null;
  document.getElementById('font-help').textContent = fontRange
    ? 'Choose a font for the selected text.' : 'Select text in the editor first to apply a font. You can still browse and preview fonts here.';
  if (!fontPreviewLoaded) {
    document.head.insertAdjacentHTML('beforeend', fontStylesheetLinks);
    fontPreviewLoaded = true;
  }
  fontSearch.value = '';
  filterFonts();
  fontDialog.showModal();
});
fontSearch.addEventListener('input', filterFonts);
fontList.addEventListener('change', updateFontSample);
document.getElementById('font-cancel').addEventListener('click', () => fontDialog.close());
fontDialog.addEventListener('close', () => {
  if (!fontDialog.open) fontRange = null;
});
document.getElementById('font-form').addEventListener('submit', event => {
  event.preventDefault();
  const family = fontFamilies.get(fontList.value);
  if (!family || !fontRange || !richEditor.contains(fontRange.commonAncestorContainer)) return;
  savedRange = fontRange;
  fontDialog.close();
  if (!restoreSelection()) return;
  pushUndo();
  editorDoc.execCommand('styleWithCSS', false, true);
  try {
    editorDoc.execCommand('fontName', false, family);
  } finally {
    editorDoc.execCommand('styleWithCSS', false, false);
  }
  syncOutput();
  saveSelection();
});

function updateFontSizeDisplay() {
  if (!savedRange || savedRange.collapsed) { fontSizeDisp.value = '—'; return; }
  const node = savedRange.startContainer;
  const el   = node.nodeType === 3 ? node.parentElement : node;
  fontSizeDisp.value = editorWindow.getComputedStyle(el).fontSize || '—';
}


function applyFontSizeFromInput() {
  const raw = fontSizeDisp.value.trim().replace(/px$/i, '');
  const px  = parseInt(raw, 10);
  if (!px || px < 1) { updateFontSizeDisplay(); return; }  
  const clamped = Math.max(8, Math.min(200, px));
  if (!restoreSelection()) { updateFontSizeDisplay(); return; }
  const sel = editorDoc.getSelection();
  if (!sel || sel.isCollapsed) { updateFontSizeDisplay(); return; }
  pushUndo();
  const range = sel.getRangeAt(0);

  let node = range.startContainer;
  while (node && node !== richEditor) {
    if (node.nodeType === 1 && node.tagName === 'SPAN' && node.dataset.fsManaged) {
      node.style.fontSize = clamped + 'px';
      fontSizeDisp.value  = clamped + 'px';
      syncOutput();
      return;
    }
    node = node.parentNode;
  }

  const extracted = range.extractContents();
  const span = document.createElement('span');
  span.style.fontSize    = clamped + 'px';
  span.dataset.fsManaged = '1';
  span.appendChild(extracted);
  range.insertNode(span);

  const newRange = editorDoc.createRange();
  newRange.selectNodeContents(span);
  newRange.collapse(false);
  sel.removeAllRanges();
  sel.addRange(newRange);
  savedRange = newRange.cloneRange();

  fontSizeDisp.value = clamped + 'px';
  syncOutput();
}

fontSizeDisp.addEventListener('keydown', e => {
  if (e.key === 'Enter') { e.preventDefault(); applyFontSizeFromInput(); richEditor.focus(); }
  if (e.key === 'Escape') { updateFontSizeDisplay(); richEditor.focus(); }
});


fontSizeDisp.addEventListener('focus', () => { fontSizeDisp.select(); });


fontSizeDisp.addEventListener('mousedown', () => {
  const sel = editorDoc.getSelection();
  if (sel && sel.rangeCount && richEditor.contains(sel.getRangeAt(0).commonAncestorContainer)) {
    savedRange = sel.getRangeAt(0).cloneRange();
  }
});

let suppressSelectionStatus = false;
let suppressSelectionTimer = null;
editorDoc.addEventListener('selectionchange', () => {
  const sel = editorDoc.getSelection();
  if (!sel || !sel.rangeCount) return;
  const range = sel.getRangeAt(0);
  if (richEditor.contains(range.commonAncestorContainer)) {
    savedRange = range.cloneRange();
    if (!suppressSelectionStatus) {
      const txt = savedRange.toString();
      statusEl.textContent = txt
        ? 'Selected: "' + txt.slice(0, 70) + (txt.length > 70 ? '…' : '') + '"'
        : 'Cursor placed';
    }
    updateFontSizeDisplay();
  }
});


document.getElementById('font-inc').addEventListener('click', () => { pushUndo(); adjustFontSize(2); });
document.getElementById('font-dec').addEventListener('click', () => { pushUndo(); adjustFontSize(-2); });

function adjustFontSize(delta) {
  if (!restoreSelection()) { statusEl.textContent = 'Click in the editor first'; return; }
  const sel = editorDoc.getSelection();
  if (!sel || sel.isCollapsed) { statusEl.textContent = 'Select some text first'; return; }
  const range = sel.getRangeAt(0);

  let node = range.startContainer;
  while (node && node !== richEditor) {
    if (node.nodeType === 1 && node.tagName === 'SPAN' && node.dataset.fsManaged) {
      const next = Math.max(8, (parseInt(node.style.fontSize) || 16) + delta);
      node.style.fontSize = next + 'px';
      fontSizeDisp.value = next + 'px';
      syncOutput(); return;
    }
    node = node.parentNode;
  }

  const startEl = range.startContainer.nodeType === 3
    ? range.startContainer.parentElement : range.startContainer;
  const newPx = Math.max(8, (parseInt(editorWindow.getComputedStyle(startEl).fontSize) || 16) + delta);

  const extracted = range.extractContents();
  const span = document.createElement('span');
  span.style.fontSize    = newPx + 'px';
  span.dataset.fsManaged = '1';
  span.appendChild(extracted);
  range.insertNode(span);

  const newRange = editorDoc.createRange();
  newRange.selectNodeContents(span);
  newRange.collapse(false);
  sel.removeAllRanges();
  sel.addRange(newRange);
  savedRange = newRange.cloneRange();

  fontSizeDisp.value = newPx + 'px';
  syncOutput();
}


const ALIGN_BLOCK_SELECTOR = `${BLOCK_SELECTOR},td,th,dt,dd,figcaption,summary`;

function getAlignmentBlocks(range) {
  const blocks = new Set();
  const addBlock = node => {
    const element = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
    const block = element?.closest(ALIGN_BLOCK_SELECTOR);
    if (block && block !== richEditor) blocks.add(block);
  };
  const container = range.commonAncestorContainer;
  if (range.collapsed || container.nodeType === Node.TEXT_NODE) {
    addBlock(container);
    return blocks;
  }

  // Resolve the selected content to its own blocks, even across sibling paragraphs.
  const walker = editorDoc.createTreeWalker(container, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, node => {
    if (!range.intersectsNode(node)) return NodeFilter.FILTER_REJECT;
    if (node.nodeType === Node.TEXT_NODE) {
      const start = node === range.startContainer ? range.startOffset : 0;
      const end = node === range.endContainer ? range.endOffset : node.length;
      return node.data.slice(start, end).trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
    }
    if (node.matches('style,script')) return NodeFilter.FILTER_REJECT;
    return node.matches('br,img') || (node.matches(ALIGN_BLOCK_SELECTOR) && !node.hasChildNodes())
      ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
  });
  while (walker.nextNode()) addBlock(walker.currentNode);
  if (!blocks.size) addBlock(container);
  return blocks;
}

function applyAlign(align) {
  if (!restoreSelection()) return;
  const sel = editorDoc.getSelection();
  if (!sel || !sel.rangeCount) return;
  pushUndo();

  let blocks = getAlignmentBlocks(sel.getRangeAt(0));
  if (!blocks.size) {
    editorDoc.execCommand('formatBlock', false, 'p');
    if (sel.rangeCount) blocks = getAlignmentBlocks(sel.getRangeAt(0));
  }
  for (const block of blocks) block.style.textAlign = align;

  ['align-left','align-center','align-right'].forEach(id => document.getElementById(id).classList.remove('active'));
  const map = { left:'align-left', center:'align-center', right:'align-right' };
  if (map[align]) document.getElementById(map[align]).classList.add('active');

  syncOutput(); saveSelection();
}

document.getElementById('align-left').addEventListener('click',   () => applyAlign('left'));
document.getElementById('align-center').addEventListener('click', () => applyAlign('center'));
document.getElementById('align-right').addEventListener('click',  () => applyAlign('right'));


colorSwatch.addEventListener('click', () => {
  const hex = normalizePaletteHex(colorInput.value);
  if (hex) colorNativePicker.value = hex;
  colorNativePicker.click();
});
colorNativePicker.addEventListener('input', () => {
  colorInput.value = colorNativePicker.value;
  colorInput.dispatchEvent(new Event('input', { bubbles: true }));
});
colorInput.addEventListener('input', () => {
  const hex = normalizePaletteHex(colorInput.value);
  colorInput.setAttribute('aria-invalid', String(!hex));
  colorInput.setCustomValidity(hex ? '' : 'Enter a valid 3- or 6-digit hex colour.');
  if (hex) {
    colorSwatch.style.background = hex;
    colorNativePicker.value = hex;
  }
});
colorInput.addEventListener('blur', () => {
  const hex = normalizePaletteHex(colorInput.value);
  if (hex) colorInput.value = hex;
});
colorInput.addEventListener('keydown', e => {
  if (e.key === 'Enter') { e.preventDefault(); applyCurrentColor(); }
});

function setColorMode(mode) {
  colorMode = mode;
  document.getElementById('btn-text-color').classList.toggle('active', mode === 'text');
  document.getElementById('btn-bg-color').classList.toggle('active', mode === 'bg');
  document.getElementById('palette-text-mode').setAttribute('aria-pressed', String(mode === 'text'));
  document.getElementById('palette-bg-mode').setAttribute('aria-pressed', String(mode === 'bg'));
}
document.getElementById('btn-text-color').addEventListener('click', () => setColorMode('text'));
document.getElementById('btn-bg-color').addEventListener('click', () => setColorMode('bg'));

function colorSelection(range, property, hex) {
  // Treat a selection at the edge of a text node as reaching the edge of its wrapper.
  const coverage = range.cloneRange();
  while (coverage.startContainer !== richEditor && coverage.startOffset === 0) {
    coverage.setStartBefore(coverage.startContainer);
  }
  while (coverage.endContainer !== richEditor &&
      coverage.endOffset === (coverage.endContainer.length ?? coverage.endContainer.childNodes.length)) {
    coverage.setEndAfter(coverage.endContainer);
  }

  const elements = new Set();
  const textRuns = [];
  const walker = editorDoc.createTreeWalker(richEditor, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, node => {
    if (!range.intersectsNode(node)) return NodeFilter.FILTER_REJECT;
    if (node.nodeType === Node.TEXT_NODE) return NodeFilter.FILTER_ACCEPT;
    return node.matches('script,style,textarea,template,[contenteditable="false" i]')
      ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP;
  });
  for (let text = walker.nextNode(); text; text = walker.nextNode()) {
    const start = text === range.startContainer ? range.startOffset : 0;
    const end = text === range.endContainer ? range.endOffset : text.length;
    if (start === end) continue;
    // Leave ordinary spaces and indentation between inline elements alone.
    if (/^[\t\n\f\r ]+$/.test(text.data.slice(start, end)) &&
        editorWindow.getComputedStyle(text.parentElement).whiteSpaceCollapse === 'collapse') continue;

    let target = null;
    for (let element = text.parentElement; element !== richEditor; element = element.parentElement) {
      if (element.localName === 'a') break;
      if (!element.style || !element.matches('span,[style]') ||
          coverage.comparePoint(element, 0) !== 0 ||
          coverage.comparePoint(element, element.childNodes.length) !== 0 ||
          isBlockish(element) || editorWindow.getComputedStyle(element).display !== 'inline') continue;
      target = element;
      break;
    }
    if (target) elements.add(target);
    else textRuns.push({ text, start, end });
  }

  for (const element of elements) {
    element.style.setProperty(property, hex, element.style.getPropertyPriority(property));
  }

  const { startContainer, endContainer } = range;
  let wrappedStart, wrappedEnd;
  for (const { text, start, end } of textRuns) {
    if (end < text.length) text.splitText(end);
    const selected = start ? text.splitText(start) : text;
    const span = editorDoc.createElement('span');
    span.style.setProperty(property, hex);
    selected.before(span);
    span.append(selected);
    if (text === startContainer) wrappedStart = selected;
    if (text === endContainer) wrappedEnd = selected;
  }
  if (wrappedStart) range.setStart(wrappedStart, 0);
  if (wrappedEnd) range.setEnd(wrappedEnd, wrappedEnd.length);
}

function applyCurrentColor() {
  const hex = normalizePaletteHex(colorInput.value);
  if (!hex) {
    statusEl.textContent = 'Enter a valid hex colour, such as #fff or #e05c94';
    colorInput.setAttribute('aria-invalid', 'true');
    colorInput.reportValidity();
    return false;
  }
  colorInput.value = hex;
  if (!savedRange || !richEditor.contains(savedRange.commonAncestorContainer)) {
    statusEl.textContent = 'Select text in the editor first';
    return false;
  }

  const targetRange = savedRange.cloneRange();
  richEditor.focus();
  const sel = editorDoc.getSelection();
  sel.removeAllRanges();
  sel.addRange(targetRange);
  if (sel.isCollapsed) { statusEl.textContent = 'Select text first'; return false; }
  pushUndo();
  const property = colorMode === 'text' ? 'color' : 'background-color';
  colorSelection(sel.getRangeAt(0), property, hex);
  syncOutput(); saveSelection();
  return true;
}
document.getElementById('apply-color-btn').addEventListener('click', applyCurrentColor);


const PALETTES_KEY = 'jaiBioBuilder_palettes_v1';
const palettePanel = document.getElementById('palette-panel');
const paletteToggle = document.getElementById('palette-toggle');
const paletteSelect = document.getElementById('palette-select');
const paletteName = document.getElementById('palette-name');
const paletteGrid = document.getElementById('palette-grid');
const paletteHex = document.getElementById('palette-hex');
const palettePicker = document.getElementById('palette-picker');
const paletteMessage = document.getElementById('palette-message');
let paletteState = { active: 0, palettes: [{ name: 'My palette', colours: [] }] };
let paletteStorageWarning = '';

function normalizePaletteHex(value) {
  const hex = String(value).trim().replace(/^#/, '');
  if (!/^(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(hex)) return null;
  return '#' + (hex.length === 3 ? [...hex].map(c => c + c).join('') : hex).toLowerCase();
}
try {
  const stored = JSON.parse(localStorage.getItem(PALETTES_KEY) || 'null');
  if (stored && Array.isArray(stored.palettes)) {
    const palettes = stored.palettes.filter(p => p && typeof p.name === 'string' && Array.isArray(p.colours))
      .map(p => ({ name: p.name.trim().slice(0, 60) || 'Untitled palette',
        colours: [...new Set(p.colours.map(normalizePaletteHex).filter(Boolean))].slice(0, 24) }));
    if (palettes.length) paletteState = { palettes, active: Number.isInteger(stored.active) && stored.active >= 0 && stored.active < palettes.length ? stored.active : 0 };
  }
} catch (e) {
  paletteStorageWarning = 'Saved palettes could not be loaded. Browser storage may be unavailable.';
}
function activePalette() { return paletteState.palettes[paletteState.active]; }
function persistPalettes(message) {
  try {
    localStorage.setItem(PALETTES_KEY, JSON.stringify(paletteState));
    paletteStorageWarning = '';
    paletteMessage.textContent = message || 'Saved locally in this browser.';
  } catch (e) {
    paletteStorageWarning = 'Browser storage is unavailable or full. Changes will only last for this visit.';
    paletteMessage.textContent = paletteStorageWarning;
  }
}
function renderPalettes() {
  paletteSelect.replaceChildren();
  paletteState.palettes.forEach((palette, index) => {
    const option = document.createElement('option');
    option.value = String(index);
    option.textContent = palette.name;
    paletteSelect.appendChild(option);
  });
  paletteSelect.value = String(paletteState.active);
  const palette = activePalette();
  paletteName.value = palette.name;
  document.getElementById('palette-count').textContent = palette.colours.length + ' / 24';
  document.getElementById('palette-empty').hidden = palette.colours.length > 0;
  document.getElementById('palette-add').disabled = palette.colours.length >= 24;
  document.getElementById('palette-save-current').disabled = palette.colours.length >= 24;
  paletteGrid.replaceChildren();
  palette.colours.forEach((hex, index) => {
    const cell = document.createElement('div');
    cell.className = 'palette-cell';
    const swatch = document.createElement('button');
    swatch.type = 'button';
    swatch.className = 'palette-colour';
    swatch.style.setProperty('--swatch', hex);
    swatch.title = 'Apply ' + hex;
    swatch.setAttribute('aria-label', 'Apply ' + hex);
    swatch.addEventListener('click', () => {
      colorInput.value = hex;
      colorInput.setAttribute('aria-invalid', 'false');
      colorInput.setCustomValidity('');
      colorSwatch.style.background = hex;
      palettePicker.value = hex;
      paletteMessage.textContent = applyCurrentColor()
        ? 'Applied ' + hex + ' as ' + (colorMode === 'text' ? 'text colour.' : 'highlight colour.')
        : 'Colour selected. Select text in the editor, then tap the colour again.';
    });
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'palette-remove';
    remove.textContent = '×';
    remove.title = 'Remove ' + hex;
    remove.setAttribute('aria-label', 'Remove ' + hex);
    remove.addEventListener('click', () => {
      palette.colours.splice(index, 1);
      persistPalettes('Removed ' + hex + '.');
      renderPalettes();
      const remaining = paletteGrid.querySelectorAll('.palette-remove');
      (remaining[Math.min(index, remaining.length - 1)] || paletteHex).focus();
    });
    const label = document.createElement('span');
    label.className = 'palette-hex-label';
    label.textContent = hex;
    cell.append(swatch, remove, label);
    paletteGrid.appendChild(cell);
  });
}
let palettePosition = null;
let paletteDrag = null;
const paletteDragHandle = document.getElementById('palette-drag-handle');

function setPalettePosition(left, top) {
  const margin = 8;
  const panelWidth = palettePanel.offsetWidth || 350;
  const panelHeight = palettePanel.offsetHeight || 320;
  const maxLeft = Math.max(margin, window.innerWidth - panelWidth - margin);
  const maxTop = Math.max(margin, window.innerHeight - panelHeight - margin);
  const clampedLeft = Math.min(Math.max(margin, left), maxLeft);
  const clampedTop = Math.min(Math.max(margin, top), maxTop);
  palettePanel.style.left = clampedLeft + 'px';
  palettePanel.style.right = 'auto';
  palettePanel.style.top = clampedTop + 'px';
  palettePosition = { left: clampedLeft, top: clampedTop };
}

function positionPalettePanel() {
  if (palettePanel.hidden) return;
  palettePanel.style.maxHeight = Math.max(120, window.innerHeight - 24) + 'px';
  if (palettePosition) {
    setPalettePosition(palettePosition.left, palettePosition.top);
    return;
  }
  const toolbarBottom = document.getElementById('toolbar').getBoundingClientRect().bottom;
  const panelWidth = palettePanel.offsetWidth || 350;
  setPalettePosition(window.innerWidth - panelWidth - 12, toolbarBottom + 8);
}

paletteDragHandle.addEventListener('pointerdown', e => {
  if (e.button !== 0 || e.target.closest('button, input, select, textarea, a')) return;
  const rect = palettePanel.getBoundingClientRect();
  paletteDrag = {
    pointerId: e.pointerId,
    offsetX: e.clientX - rect.left,
    offsetY: e.clientY - rect.top
  };
  palettePanel.classList.add('is-dragging');
  paletteDragHandle.setPointerCapture(e.pointerId);
  e.preventDefault();
});

paletteDragHandle.addEventListener('pointermove', e => {
  if (!paletteDrag || e.pointerId !== paletteDrag.pointerId) return;
  setPalettePosition(e.clientX - paletteDrag.offsetX, e.clientY - paletteDrag.offsetY);
});

function stopPaletteDragging(e) {
  if (!paletteDrag || (e && e.pointerId !== paletteDrag.pointerId)) return;
  paletteDrag = null;
  palettePanel.classList.remove('is-dragging');
}
paletteDragHandle.addEventListener('pointerup', stopPaletteDragging);
paletteDragHandle.addEventListener('pointercancel', stopPaletteDragging);
paletteDragHandle.addEventListener('lostpointercapture', stopPaletteDragging);

function closePalettePanel() {
  palettePanel.hidden = true;
  paletteToggle.setAttribute('aria-expanded', 'false');
  paletteToggle.focus();
}
paletteToggle.addEventListener('click', () => {
  if (!palettePanel.hidden) { closePalettePanel(); return; }
  palettePanel.hidden = false;
  paletteToggle.setAttribute('aria-expanded', 'true');
  palettePicker.value = normalizePaletteHex(colorInput.value) || palettePicker.value;
  paletteMessage.textContent = paletteStorageWarning || 'Up to 24 colours per palette. Changes save automatically.';
  positionPalettePanel();
  paletteSelect.focus();
});
document.getElementById('palette-close').addEventListener('click', closePalettePanel);
function handlePaletteEscape(e) {
  if (e.key === 'Escape' && !palettePanel.hidden) { e.preventDefault(); closePalettePanel(); }
}
document.addEventListener('keydown', handlePaletteEscape);
editorDoc.addEventListener('keydown', handlePaletteEscape);
window.addEventListener('resize', () => {
  if (!palettePanel.hidden) positionPalettePanel();
});

[palettePanel, paletteToggle].forEach(el => el.addEventListener('mousedown', e => {
  if (e.target.closest('button')) e.preventDefault();
}));
document.getElementById('palette-text-mode').addEventListener('click', () => setColorMode('text'));
document.getElementById('palette-bg-mode').addEventListener('click', () => setColorMode('bg'));
colorInput.addEventListener('input', () => {
  const hex = normalizePaletteHex(colorInput.value);
  if (hex) palettePicker.value = hex;
});
paletteSelect.addEventListener('change', () => {
  paletteState.active = Number(paletteSelect.value);
  paletteHex.value = '';
  persistPalettes();
  renderPalettes();
});
document.getElementById('palette-new').addEventListener('click', () => {
  let number = paletteState.palettes.length + 1;
  while (paletteState.palettes.some(p => p.name === 'Palette ' + number)) number++;
  paletteState.palettes.push({ name: 'Palette ' + number, colours: [] });
  paletteState.active = paletteState.palettes.length - 1;
  paletteHex.value = '';
  persistPalettes('New palette created. Give it a name below.');
  renderPalettes();
  paletteName.focus();
  paletteName.select();
});
document.getElementById('palette-name-form').addEventListener('submit', e => {
  e.preventDefault();
  const name = paletteName.value.trim();
  if (!name) { paletteMessage.textContent = 'Enter a palette name.'; paletteName.focus(); return; }
  activePalette().name = name.slice(0, 60);
  persistPalettes('Palette renamed.');
  renderPalettes();
});
document.getElementById('palette-delete').addEventListener('click', () => {
  if (!window.confirm('Delete palette "' + activePalette().name + '" and its saved colours?')) return;
  paletteState.palettes.splice(paletteState.active, 1);
  if (!paletteState.palettes.length) paletteState.palettes.push({ name: 'My palette', colours: [] });
  paletteState.active = Math.min(paletteState.active, paletteState.palettes.length - 1);
  paletteHex.value = '';
  persistPalettes('Palette deleted.');
  renderPalettes();
});
function addPaletteColours(values) {
  const colours = values.map(normalizePaletteHex);
  if (!colours.length || colours.some(hex => !hex)) {
    paletteMessage.textContent = 'Use valid 3- or 6-digit hex codes, such as #fff or #e05c94. Nothing was added.';
    return false;
  }
  const palette = activePalette();
  const additions = [...new Set(colours)].filter(hex => !palette.colours.includes(hex));
  if (palette.colours.length + additions.length > 24) {
    paletteMessage.textContent = 'Each palette holds 24 colours. You have ' + (24 - palette.colours.length) + ' spaces left. Nothing was added.';
    return false;
  }
  palette.colours.push(...additions);
  persistPalettes(additions.length ? 'Saved ' + additions.length + ' colour(s) locally.' : 'These colours are already in this palette.');
  renderPalettes();
  return true;
}
document.getElementById('palette-add-form').addEventListener('submit', e => {
  e.preventDefault();
  if (addPaletteColours(paletteHex.value.trim().split(/[\s,;]+/).filter(Boolean))) paletteHex.value = '';
});
document.getElementById('palette-save-current').addEventListener('click', () => addPaletteColours([palettePicker.value]));
renderPalettes();


const undoStack = [];
const redoStack = [];
let lastHTML = richEditor.innerHTML;
let undoPushTimer = null;


function pushUndo() {
  clearTimeout(undoPushTimer);
  const current = richEditor.innerHTML;
  if (current === lastHTML) return;
  undoStack.push(lastHTML);
  if (undoStack.length > 100) undoStack.shift();
  redoStack.length = 0; 
  lastHTML = current;
}

function scheduleUndoPush() {
  clearTimeout(undoPushTimer);
  undoPushTimer = setTimeout(pushUndo, 400);
}

function performUndo() {
  pushUndo(); 
  if (!undoStack.length) { statusEl.textContent = 'Nothing to undo'; return; }
  redoStack.push(richEditor.innerHTML);
  const prev = undoStack.pop();
  richEditor.innerHTML = prev;
  lastHTML = prev;
  syncOutput();
  statusEl.textContent = 'Undo applied';
}

function performRedo() {
  if (!redoStack.length) { statusEl.textContent = 'Nothing to redo'; return; }
  undoStack.push(richEditor.innerHTML);
  const next = redoStack.pop();
  richEditor.innerHTML = next;
  lastHTML = next;
  syncOutput();
  statusEl.textContent = 'Redo applied';
}

document.getElementById('undo-btn').addEventListener('click', performUndo);
document.getElementById('redo-btn').addEventListener('click', performRedo);

richEditor.addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
  const key = e.key.toLowerCase();
  if (key === 'z' || key === 'y') {
    e.preventDefault();
    if (key === 'y' || e.shiftKey) performRedo();
    else performUndo();
  }
});

richEditor.addEventListener('input', scheduleUndoPush);


[['bold-btn','bold'],['italic-btn','italic'],['under-btn','underline'],['strike-btn','strikeThrough']].forEach(([id, cmd]) => {
  document.getElementById(id).addEventListener('click', () => {
    pushUndo();
    if (!restoreSelection()) return;
    editorDoc.execCommand(cmd);
    syncOutput(); saveSelection();
  });
});


function findAppliedCustomClassStyle(className) {
  return [...richEditor.querySelectorAll('style[data-custom-class]')]
    .find(node => node.dataset.customClass === className);
}

function* sourceTags(html) {
  const tokens = new RegExp(SOURCE_SYNTAX_TOKENS);
  let match;
  while ((match = tokens.exec(html))) {
    const [text, opener, name, attributes, closer] = match;
    if (!name || !closer) continue;

    const tag = name.toLowerCase();
    const closing = opener === '</';
    const start = match.index;
    const end = tokens.lastIndex;
    let rawClose = null;
    if (!closing && SOURCE_RAW_TAG.test(tag)) {
      rawClose = findRawSourceClosingTag(html, tag, end);
      tokens.lastIndex = rawClose ? rawClose.index + rawClose[0].length : html.length;
    }
    yield { text, tag, closing, start, end, attributes, attributeStart: opener.length + name.length, rawClose };
  }
}

function selectedSourceOpeningTag(html, start, end) {
  const selected = html.slice(start, end);
  const trimmed = selected.trim();
  start += selected.length - selected.trimStart().length;
  end = start + trimmed.length;
  if (!trimmed.startsWith('<')) return null;

  let opening;
  let depth = 0;
  for (const token of sourceTags(html)) {
    if (token.start < start) continue;
    if (token.start >= end) break;
    if (!opening) {
      const { tag } = token;
      if (token.start !== start || token.closing || BIO_DROP_TAGS.has(tag) || BIO_UNWRAP_TAGS.has(tag)) return null;
      if (token.end === end) return token;
      if (token.end > end || SOURCE_VOID_TAGS.has(tag)) return null;
      if (SOURCE_RAW_TAG.test(tag)) {
        const close = token.rawClose;
        return close && close.index + close[0].length === end ? token : null;
      }
      opening = token;
      depth = 1;
    } else if (token.tag === opening.tag) {
      depth += token.closing ? -1 : 1;
      if (!depth) return token.end === end ? opening : null;
    }
  }
  return null;
}

function openingTagWithClass(token, className) {
  const { text, attributes, attributeStart } = token;
  const attr = [...attributes.matchAll(SOURCE_ATTRIBUTES)].find(match => match[1].toLowerCase() === 'class');
  if (!attr) return text.slice(0, attributeStart) + ` class="${className}"` + text.slice(attributeStart);

  const holder = editorDoc.createElement('template');
  holder.innerHTML = `<div ${attr[0]}></div>`;
  if (holder.content.firstElementChild.classList.contains(className)) return text;

  const oldValue = attr[2] ?? attr[3] ?? attr[4] ?? '';
  const quote = attr[3] === undefined ? '"' : "'";
  const separator = oldValue && !/[\t\n\f\r ]$/.test(oldValue) ? ' ' : '';
  const value = oldValue + separator + className;
  const start = attributeStart + attr.index;
  return text.slice(0, start) + `${attr[1]}=${quote}${value}${quote}` + text.slice(start + attr[0].length);
}

const classApplyMessage = document.getElementById('class-apply-message');
function applyClassToSource(className, css) {
  const { value: html, selectionStart, selectionEnd, scrollTop, scrollLeft } = sourceEditor;
  const opening = selectedSourceOpeningTag(html, selectionStart, selectionEnd);
  if (!opening) {
    classApplyMessage.textContent = 'In HTML Output, select a complete opening tag or one whole element before applying a class.';
    return;
  }

  const tag = openingTagWithClass(opening, className);
  const edits = [{ start: opening.start, end: opening.end, text: tag }];
  if (css) {
    const style = [...sourceTags(html)].find(token => token.tag === 'style' && token.rawClose &&
      [...token.attributes.matchAll(SOURCE_ATTRIBUTES)].some(attr =>
        attr[1].toLowerCase() === 'data-custom-class' && (attr[2] ?? attr[3] ?? attr[4]) === className));
    if (!style) {
      edits.push({ start: html.length, end: html.length, text: `\n<style data-custom-class="${className}">${css}</style>` });
    } else if (html.slice(style.end, style.rawClose.index) !== css) {
      edits.push({ start: style.end, end: style.rawClose.index, text: css });
    }
  }

  edits.sort((a, b) => a.start - b.start);
  const start = edits[0].start;
  const end = edits.at(-1).end;
  let replacement = '';
  let cursor = start;
  for (const edit of edits) {
    replacement += html.slice(cursor, edit.start) + edit.text;
    cursor = edit.end;
  }
  if (replacement !== html.slice(start, end)) replaceSourceRange(start, end, replacement);
  const shift = edits[0].start < opening.start ? edits[0].text.length - (edits[0].end - edits[0].start) : 0;
  const tagStart = opening.start + shift;
  sourceEditor.setSelectionRange(tagStart, tagStart + tag.length);
  sourceEditor.scrollTo(scrollLeft, scrollTop);
  classApplyMessage.textContent = `Applied .${className} to <${opening.tag}>.`;
}

function applyClass(className, css = '') {
  classApplyMessage.textContent = '';
  if (lastEditorPane === 'source') {
    applyClassToSource(className, css);
    return;
  }
  if (!savedRange || savedRange.collapsed || !richEditor.contains(savedRange.commonAncestorContainer)) {
    statusEl.textContent = 'Select text in Edit first';
    return;
  }
  if (!restoreSelection()) return;
  const sel = editorDoc.getSelection();
  if (!sel || sel.isCollapsed) { statusEl.textContent = 'Select text first'; return; }
  const range = sel.getRangeAt(0);
  const inlineTag = css ? customClassInlineTag(className, css) : '';
  pushUndo();
  if (css) {
    // Keep the rule in the bio itself so source, drafts, and export are self-contained.
    let style = findAppliedCustomClassStyle(className);
    if (!style) {
      style = editorDoc.createElement('style');
      style.dataset.customClass = className;
      richEditor.append(style);
    }
    if (style.textContent !== css) style.textContent = css;
  }

  const blockTags = new Set(['P','DIV','H1','H2','H3','H4','H5','H6','LI','BLOCKQUOTE']);
  let container = range.commonAncestorContainer;
  if (container.nodeType === Node.TEXT_NODE) container = container.parentElement;


  let anchor = container;
  while (anchor && anchor !== richEditor) {
    if (anchor.tagName === 'A' && inlineTag !== 'span') {
      anchor.classList.add(className);
      syncOutput(); saveSelection();
      statusEl.textContent = `Applied class "${className}" to link`;
      return;
    }
    anchor = anchor.parentElement;
  }

  let block = container;
  while (block && block !== richEditor && !blockTags.has(block.tagName)) {
    block = block.parentElement;
  }

  const insideP = !!(block && block !== richEditor && block.tagName === 'P');

  const isWholeBlock =
    (insideP || (css && block && block !== richEditor)) && !inlineTag &&
    range.toString().trim() === block.textContent.trim();

  if (isWholeBlock) {

    block.classList.add(className);
    syncOutput(); saveSelection();
    statusEl.textContent = `Added class "${className}" to existing element`;
    return;
  }


  const extracted = range.extractContents();
  const wrapper = editorDoc.createElement(css ? inlineTag || 'span' : insideP ? 'a' : 'p');
  wrapper.className = className;
  if (wrapper.tagName === 'A') wrapper.href = '#';
  wrapper.appendChild(extracted);
  range.insertNode(wrapper);


  const newRange = editorDoc.createRange();
  newRange.selectNodeContents(wrapper);
  sel.removeAllRanges();
  sel.addRange(newRange);
  savedRange = newRange.cloneRange();

  syncOutput(); saveSelection();
  statusEl.textContent = `Applied class "${className}"`;
}


const panelToggleBtn = document.getElementById('panel-toggle');
function setClassPanelOpen(open) {
  if (open && typeof setTemplatesPanelOpen === 'function') setTemplatesPanelOpen(false);
  if (!open) classApplyMessage.textContent = '';
  classPanel.classList.toggle('open', open);
  panelToggleBtn.classList.toggle('active', open);
  panelToggleBtn.setAttribute('aria-expanded', String(open));
}
panelToggleBtn.addEventListener('click', () => setClassPanelOpen(!classPanel.classList.contains('open')));
document.getElementById('panel-close').addEventListener('click',  () => setClassPanelOpen(false));
document.getElementById('refresh-btn').addEventListener('click',  loadCSS);

classSearch.addEventListener('input', debouncedApplyTabFilter);
classCategory.addEventListener('change', applyTabFilter);
classSort.addEventListener('change', applyTabFilter);

const classTabs = classPanel.querySelectorAll('.panel-tab');
classTabs.forEach(tab => {
  tab.addEventListener('click', () => {
    activeTab = tab.dataset.tab;
    classTabs.forEach(t => {
      t.classList.toggle('active', t === tab);
      t.setAttribute('aria-pressed', String(t === tab));
    });
    const custom = activeTab === 'custom';
    classPanel.classList.toggle('show-custom', custom);
    document.getElementById('custom-classes').hidden = !custom;
    if (custom) renderCustomClasses();
    else applyTabFilter();
  });
});

pageSizeSelect.addEventListener('change', () => {
  pageSize = parseInt(pageSizeSelect.value, 10);
  currentPage = 1;
  renderPage();
});

pagePrevBtn.addEventListener('click', () => {
  if (currentPage > 1) { currentPage--; renderPage(); classListEl.scrollTop = 0; }
});

pageNextBtn.addEventListener('click', () => {
  const totalPages = Math.max(1, Math.ceil(filteredClasses.length / pageSize));
  if (currentPage < totalPages) { currentPage++; renderPage(); classListEl.scrollTop = 0; }
});


function renderPage() {
  const totalItems  = filteredClasses.length;
  const totalPages  = Math.max(1, Math.ceil(totalItems / pageSize));
  if (currentPage > totalPages) currentPage = totalPages;

  const start = (currentPage - 1) * pageSize;
  const end   = Math.min(start + pageSize, totalItems);
  const slice = filteredClasses.slice(start, end);

  renderClassList(slice);

  pageInfoEl.textContent = totalItems
    ? `${start + 1}–${end} of ${totalItems}`
    : 'No classes';
  pagePrevBtn.disabled = currentPage <= 1;
  pageNextBtn.disabled = currentPage >= totalPages;
}


function selectorClasses(selector) {
  const names = new Set();
  let quote = '', bracket = 0;
  for (let i = 0; i < selector.length; i++) {
    const char = selector[i];
    if (quote) { if (char === '\\') i++; else if (char === quote) quote = ''; continue; }
    if (char === '"' || char === "'") { quote = char; continue; }
    if (char === '[') bracket++;
    if (char === ']') bracket--;
    if (char === '.' && !bracket) {
      const match = selector.slice(i + 1).match(/^-?[a-zA-Z_][\w-]*/);
      if (match) { names.add(match[0]); i += match[0].length; }
    }
  }
  return [...names];
}

function stripAtImports(cssText) {

  return cssText
    .replace(/@charset\s+["'][^"']*["']\s*;/gi, '')
    .replace(/@import\s*(?:url\(\s*(?:"[^"]*"|'[^']*'|[^)]*)\s*\)|"[^"]*"|'[^']*')[^;]*;/gi, '');
}

const CLASS_CATEGORIES = [
  ['background', /^background(?:-|$)/],
  ['border', /^(?:border|outline)(?:-|$)/],
  ['color', /^(?:color|(?:-webkit-)?text-fill-color|(?:-webkit-)?text-stroke(?:-color)?)$/],
  ['font-family', /^font(?:-family)?$/],
  ['typography', /^(?:font(?:-|$)|line-height$|letter-spacing$|word-spacing$|text(?:-|$)|white-space$|word-break$|overflow-wrap$|hyphens$|list-style(?:-|$))/],
  ['layout', /^(?:display$|position$|top$|right$|bottom$|left$|inset(?:-|$)|z-index$|float$|clear$|overflow(?:-|$)|flex(?:-|$)|grid(?:-|$)|align(?:-|$)|justify(?:-|$)|place(?:-|$)|order$|columns?$|column-(?:count|width|fill|span)$)/],
  ['spacing', /^(?:margin|padding|gap|row-gap|column-gap)(?:-|$)/],
  ['sizing', /^(?:(?:min-|max-)?(?:width|height|inline-size|block-size)|aspect-ratio|box-sizing)$/],
  ['effects', /^(?:box-shadow|text-shadow|opacity|(?:-webkit-)?(?:backdrop-)?filter|mix-blend-mode|background-blend-mode|visibility|clip-path|(?:-webkit-)?mask(?:-.*)?)$/],
  ['transform', /^(?:(?:-webkit-)?transform(?:-|$)|translate$|rotate$|scale$|perspective(?:-|$)|backface-visibility$)/],
  ['transition', /^(?:-webkit-)?transition(?:-|$)/],
];

function hoverSelectorClasses(selector) {
  const names = new Set();
  let start = 0, depth = 0, bracket = 0, quote = '', hasHover = false;
  for (let i = 0; i <= selector.length; i++) {
    const char = selector[i];
    if (char === '\\') { i++; continue; }
    if (quote) { if (char === quote) quote = ''; continue; }
    if (char === '"' || char === "'") { quote = char; continue; }
    if (char === '[') bracket++;
    if (char === ']') bracket--;
    if (bracket) continue;
    if (char === '(') depth++;
    if (char === ')') depth--;
    if (char === ':' && /^:hover(?![\w-])/i.test(selector.slice(i))) hasHover = true;
    if (i === selector.length || (char === ',' && !depth)) {
      if (hasHover) selectorClasses(selector.slice(start, i)).forEach(name => names.add(name));
      start = i + 1;
      hasHover = false;
    }
  }
  return names;
}

function hasClassAnimation(style, keyframeNames) {
  for (const prefix of ['', '-webkit-']) {
    const shorthand = style.getPropertyValue(prefix + 'animation').trim();
    const names = style.getPropertyValue(prefix + 'animation-name').split(',')
      .map(name => name.trim().replace(/^(["'])(.*)\1$/, '$2'))
      .filter(name => name && !/^(?:none|initial|inherit|unset|revert|revert-layer)$/i.test(name));
    if (names.length && (shorthand || names.some(name => keyframeNames.has(name)))) return true;
  }
  return false;
}

function makeClassRecord(name, css, properties, hasHover = false, hasAnimation = false) {
  const categories = new Set();
  for (const [category, pattern] of CLASS_CATEGORIES) {
    if ([...properties].some(property => pattern.test(property))) categories.add(category);
  }
  if (hasAnimation) categories.add('animation');
  if (!categories.size) categories.add('other');
  if (hasHover) categories.add('hover');
  return { name, css, nameLower: name.toLowerCase(), cssLower: css.toLowerCase(), categories };
}

function parseCSSClassesFallback(cssText) {

  const records = new Map();
  const keyframeNames = new Set([...cssText.replace(/\/\*[\s\S]*?\*\//g, '')
    .matchAll(/@(?:-webkit-)?keyframes\s+(?:"([^"]+)"|'([^']+)'|([^\s{]+))/gi)]
    .map(match => match[1] || match[2] || match[3]));
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(cssText)) !== null) {
    const selector = m[1].replace(/\/\*[\s\S]*?\*\//g, '').trim();
    const css = m[2].trim().replace(/\s+/g, ' ');
    const style = document.createElement('div').style;
    style.cssText = css;
    const hoverNames = hoverSelectorClasses(selector);
    for (const name of selectorClasses(selector)) {
      const record = makeClassRecord(name, `${selector} { ${css} }`, Array.from(style), hoverNames.has(name), hasClassAnimation(style, keyframeNames));
      if (records.has(name)) {
        const previous = records.get(name);
        record.css = previous.css + ' ' + record.css;
        record.cssLower = record.css.toLowerCase();
        previous.categories.forEach(category => record.categories.add(category));
      }
      records.set(name, record);
    }
  }
  return [...records.values()];
}

function parseCSSClasses(cssText) {
  let sheet;
  try {
    sheet = new CSSStyleSheet();
    sheet.replaceSync(stripAtImports(cssText));
  } catch (e) {
    return parseCSSClassesFallback(cssText);
  }

  const classRules = new Map(); 
  const classProperties = new Map(); 
  const hoverClasses = new Set();
  const animationClasses = new Set();
  const keyframeNames = new Set();
  function collectKeyframes(rules) {
    for (const rule of rules) {
      if (rule.type === CSSRule.KEYFRAMES_RULE) keyframeNames.add(rule.name);
      else if (rule.cssRules) collectKeyframes(rule.cssRules);
    }
  }
  collectKeyframes(sheet.cssRules);

  function walk(rules, context) {
    for (const rule of rules) {
      if (rule.selectorText) {
        hoverSelectorClasses(rule.selectorText).forEach(name => hoverClasses.add(name));
        for (const name of selectorClasses(rule.selectorText)) {
          if (!classRules.has(name)) {
            classRules.set(name, []);
            classProperties.set(name, new Set());
          }
          if (rule.style) {
            for (const property of Array.from(rule.style)) classProperties.get(name).add(property);
            if (hasClassAnimation(rule.style, keyframeNames)) animationClasses.add(name);
          }
          let text = rule.cssText;
          for (const group of [...context].reverse()) text = group + ' {\n' + text + '\n}';
          classRules.get(name).push(text);
        }
      } else if (rule.cssRules && !rule.name) {

        const header = rule.cssText.slice(0, rule.cssText.indexOf('{')).trim();
        walk(rule.cssRules, [...context, header]);
      }
    }
  }
  walk(sheet.cssRules, []);

  if (!classRules.size) return parseCSSClassesFallback(cssText);

  const results = [];
  for (const [name, rules] of classRules) {
    const css = rules.join('\n').replace(/[ \t]+/g, ' ').replace(/\n\s*/g, ' ').trim();
    results.push(makeClassRecord(name, css, classProperties.get(name), hoverClasses.has(name), animationClasses.has(name)));
  }
  return results;
}
let classObserver = null;
const classCardCache = new Map();  
let cardCacheKey  = '';          
let cardSampleKey = '';        
let cssVersion    = 0;

function getClassObserver() {
  if (!classObserver) {
    classObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        const iframe = entry.target;
        if (!iframe.dataset.loaded) {
          iframe.dataset.loaded = '1';
          iframe.srcdoc = buildClassPreviewDoc(iframe.dataset.clsName);
        }
        classObserver.unobserve(iframe);
      });
    }, { root: classListEl, rootMargin: '600px 0px', threshold: 0.01 });
  }
  return classObserver;
}

function buildClassPreviewDoc(clsName) {
  return buildDoc(
    getClassSampleHTML(clsName),
    `font-family:system-ui,sans-serif;font-size:12px;padding:8px 10px;color:${previewBg === '#ffffff' ? '#202024' : '#ffffff'};overflow-wrap:anywhere;`
  );
}

function fitPreviewIframe(iframe) {
  try {
    const h = iframe.contentDocument.body.scrollHeight;
    iframe.style.height = Math.max(36, h + 6) + 'px';
  } catch(e) {}
}

function dropClassCards() {
  if (classObserver) classObserver.disconnect();
  classCardCache.clear();
  classListEl.innerHTML = '';
}


function refreshCardSamples() {
  classCardCache.forEach(({ iframe }) => {
    if (!iframe.dataset.loaded) return;                      
    if (iframe.classList.contains('is-ready')) {
      try {
        iframe.contentDocument.body.innerHTML = getClassSampleHTML(iframe.dataset.clsName);
        fitPreviewIframe(iframe);
        return;
      } catch(e) { }
    }
    iframe.srcdoc = buildClassPreviewDoc(iframe.dataset.clsName); 
  });
}

function buildClassCard(cls) {
  const item = document.createElement('div');
  item.className = 'class-item';

  const header = document.createElement('div');
  header.className = 'class-item-header';

  const nameEl = document.createElement('span');
  nameEl.className   = 'class-name';
  nameEl.title       = '.' + cls.name;
  nameEl.textContent = '.' + cls.name;

  const favBtn = document.createElement('button');
  const favoriteState = isFavorite(cls.name);
  favBtn.className = 'fav-btn' + (favoriteState ? ' faved' : '');
  favBtn.dataset.className = cls.name;
  favBtn.textContent = favoriteState ? '★' : '☆';
  favBtn.title = favoriteState ? 'Remove from favorites' : 'Add to favorites';
  favBtn.setAttribute('aria-pressed', String(favoriteState));
  favBtn.setAttribute('aria-label', favoriteState ? 'Remove from favorites' : 'Add from favorites');
  favBtn.addEventListener('click', e => { e.stopPropagation(); toggleFavorite(cls.name); });

  const actionWrap = document.createElement('div');
  actionWrap.className = 'class-actions';

  const copyBtn = document.createElement('button');
  copyBtn.className = 'copy-class-btn';
  copyBtn.textContent = 'Copy';
  copyBtn.title = 'Copy class name';
  copyBtn.setAttribute('aria-label', 'Copy class name');
  copyBtn.addEventListener('click', e => {
    e.stopPropagation();
    copyClassName(cls.name, copyBtn);
  });

  const btn = document.createElement('button');
  btn.className   = 'apply-btn';
  btn.textContent = 'Apply';
  btn.addEventListener('click', e => { e.stopPropagation(); applyClass(cls.name); });

  actionWrap.appendChild(copyBtn);
  actionWrap.appendChild(btn);
  header.appendChild(nameEl);
  header.appendChild(favBtn);
  header.appendChild(actionWrap);

  const iframe = document.createElement('iframe');
  iframe.className = 'class-preview-iframe';
  iframe.setAttribute('sandbox', 'allow-same-origin');
  iframe.setAttribute('referrerpolicy', 'no-referrer');
  iframe.dataset.clsName = cls.name;
  iframe.addEventListener('load', () => {
    fitPreviewIframe(iframe);

    let isPreviewDoc = false;
    try { isPreviewDoc = iframe.contentDocument.URL === 'about:srcdoc'; } catch(e) { isPreviewDoc = !!iframe.dataset.loaded; }
    if (!isPreviewDoc) return;

    requestAnimationFrame(() => requestAnimationFrame(() => iframe.classList.add('is-ready')));
  });

  const previewWrap = document.createElement('div');
  previewWrap.className = 'class-preview-wrap';
  previewWrap.style.background = previewBg;
  previewWrap.appendChild(iframe);

  const details = document.createElement('details');
  details.className = 'class-css-details';
  const summary = document.createElement('summary');
  summary.textContent = 'View Properties';
  const pre = document.createElement('pre');
  pre.textContent = cls.css;
  details.appendChild(summary);
  details.appendChild(pre);

  item.appendChild(header);
  item.appendChild(previewWrap);
  item.appendChild(details);
  return { item, iframe };
}

function renderClassList(classes) {
  const cacheKey = cssVersion + '|' + previewBg;
  if (cacheKey !== cardCacheKey) { dropClassCards(); cardCacheKey = cacheKey; }
  const sampleKey = sampleTagEl.value + '\u0000' + sampleTextEl.value;
  if (sampleKey !== cardSampleKey) { cardSampleKey = sampleKey; refreshCardSamples(); }

  if (!classes.length) {
    dropClassCards();
    const msg = activeTab === 'favorites' && !getBaseClasses().length
       ? 'No favorites yet — click the ☆ on a class to save it here.'
      : 'No classes match your search and category filter.';
    classListEl.innerHTML = `<div style="padding:14px 6px;font-size:12px;color:#7a7a6a">${msg}</div>`;
    return;
  }

  const observer = getClassObserver();
  const wanted = new Set(classes.map(c => c.name));

  Array.from(classListEl.children).forEach(el => { if (!el.classList.contains('class-item')) el.remove(); });
  classCardCache.forEach((card, name) => {
    if (wanted.has(name)) return;
    observer.unobserve(card.iframe);
    card.item.remove();
    classCardCache.delete(name);
  });
  let ref = classListEl.firstElementChild;
  classes.forEach(cls => {
    let card = classCardCache.get(cls.name);
    if (!card) {
      card = buildClassCard(cls);
      classCardCache.set(cls.name, card);
      classListEl.insertBefore(card.item, ref);
      observer.observe(card.iframe);
    } else if (card.item === ref) {
      ref = ref.nextElementSibling;
    } else {
      classListEl.insertBefore(card.item, ref);   
    }
  });
}

const CUSTOM_CLASSES_KEY = 'jaiBioBuilder_customClasses';
const customClassDialog = document.getElementById('custom-class-dialog');
const customClassForm = document.getElementById('custom-class-form');
const customClassName = document.getElementById('custom-class-name');
const customClassType = document.getElementById('custom-class-type');
const customClassCode = document.getElementById('custom-class-code');
const customClassPreview = document.getElementById('custom-class-preview');
const customClassMessage = document.getElementById('custom-class-message');
const customClassList = document.getElementById('custom-class-list');
const customClassListMessage = document.getElementById('custom-class-list-message');
const customClassNamePattern = /^-?[a-zA-Z_][\w-]*$/;
let customClasses = [];
let editingCustomClass = -1;
let customClassPreviewTimer;

try {
  const saved = JSON.parse(localStorage.getItem(CUSTOM_CLASSES_KEY) || '[]');
  if (Array.isArray(saved)) customClasses = saved.filter(entry => entry &&
    typeof entry.name === 'string' && typeof entry.code === 'string' &&
    (entry.type === 'html' || (entry.type === 'css' && customClassNamePattern.test(entry.name))));
} catch (e) {
  customClassListMessage.textContent = 'Could not read the custom classes saved in this browser.';
}

function storeCustomClasses(entries) {
  try {
    localStorage.setItem(CUSTOM_CLASSES_KEY, JSON.stringify(entries));
    customClasses = entries;
    return true;
  } catch (e) {
    return false;
  }
}

function renderCustomClasses() {
  customClassList.replaceChildren();
  if (!customClasses.length) {
    const empty = document.createElement('p');
    empty.className = 'custom-class-note';
    empty.textContent = 'No custom classes yet. Save a CSS class or an HTML snippet to reuse here.';
    customClassList.append(empty);
  }
  customClasses.forEach((entry, index) => {
    const card = document.createElement('div');
    card.className = 'class-item';
    const header = document.createElement('div');
    header.className = 'class-item-header';
    const name = document.createElement('span');
    name.className = 'class-name';
    name.title = name.textContent = entry.type === 'css' ? '.' + entry.name : entry.name;
    const kind = document.createElement('span');
    kind.className = 'custom-class-kind';
    kind.textContent = entry.type.toUpperCase();
    const actions = document.createElement('div');
    actions.className = 'class-actions';
    function addAction(label, callback) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'apply-btn';
      button.textContent = label;
      button.setAttribute('aria-label', `${label} ${entry.name}`);
      button.addEventListener('click', callback);
      actions.append(button);
    }
    addAction('Edit', () => openCustomClassDialog(index));
    addAction('Delete', () => {
      if (!window.confirm(`Delete "${entry.name}" from your custom classes?`)) return;
      if (storeCustomClasses(customClasses.filter((_, i) => i !== index))) {
        renderCustomClasses();
        document.getElementById('custom-class-add').focus();
        customClassListMessage.textContent = `Deleted ${entry.name}.`;
      } else {
        customClassListMessage.textContent = 'Could not save the change in this browser.';
      }
    });
    if (entry.type === 'css') {
      addAction('Apply', () => applyClass(entry.name, customClassCSS(entry.name, entry.code)));
    } else {
      addAction('Insert', () => insertTemplate({ name: entry.name, codeDisplay: customClassHTML(entry.code) }, null, 'custom snippet'));
    }
    header.append(name, kind, actions);
    const preview = document.createElement('iframe');
    preview.className = 'custom-class-card-preview';
    preview.title = `Preview of ${name.textContent}`;
    preview.loading = 'lazy';
    preview.setAttribute('sandbox', '');
    preview.referrerPolicy = 'no-referrer';
    card.append(header, preview);
    customClassList.append(card);
    setCustomClassPreview(preview, entry);
  });
}

function customClassCSS(name, code) {
  const styleBlock = code.match(/^<style\s*>([\s\S]*)<\/style\s*>$/i);
  if (styleBlock) code = styleBlock[1];
  // Use the browser's parser to distinguish complete rules from declarations.
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(stripAtImports(code));
  if (sheet.cssRules.length) return code.replace(/<(?=\/style[\s/>])/gi, '\\3c ');
  const style = document.createElement('div').style;
  style.cssText = code;
  if (!style.length) return '';
  return `.${name} {\n${style.cssText}\n}`.replace(/<(?=\/style[\s/>])/gi, '\\3c ');
}

function customClassInlineTag(name, css) {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(stripAtImports(css));
  const selectorPattern = new RegExp(`^([a-zA-Z]+)\\.${name}(?![\\w-])`);
  function findTag(rules) {
    for (const rule of rules) {
      for (const selector of splitCSSList(rule.selectorText || '', ',')) {
        const tag = selector.match(selectorPattern)?.[1].toLowerCase();
        if (tag === 'span' || tag === 'a') return tag;
      }
      const nestedTag = rule.cssRules && findTag(rule.cssRules);
      if (nestedTag) return nestedTag;
    }
    return '';
  }
  return findTag(sheet.cssRules);
}

function customClassHTML(code) {
  const holder = parseBioHTML(code);
  function clean(fragment) {
    for (const element of fragment.querySelectorAll('*')) {
      for (const { name, value } of [...element.attributes]) {
        if (/^on/i.test(name) || ['autofocus', 'ping', 'srcdoc'].includes(name) ||
            (['href', 'xlink:href', 'src', 'action', 'formaction', 'poster', 'background'].includes(name) &&
             !isSafeURL(value, !['href', 'xlink:href', 'action', 'formaction'].includes(name)))) {
          element.removeAttribute(name);
        }
      }
      if (element.localName === 'template' && element.content) clean(element.content);
    }
  }
  clean(holder.content);
  return holder.innerHTML;
}

function updateCustomClassFields() {
  const isCSS = customClassType.value === 'css';
  document.getElementById('custom-class-name-label').textContent = isCSS ? 'Class name' : 'Snippet name';
  document.getElementById('custom-class-code-label').textContent = isCSS ? 'CSS code' : 'HTML code';
  document.getElementById('custom-class-hint').textContent = isCSS
    ? 'Enter declarations like color: gold; or a rule like .my-class { color: gold; }. Use Apply on selected text in Edit or a complete tag in HTML Output.'
    : 'Paste an HTML fragment. Use Insert to add it to your bio.';
  customClassName.placeholder = isCSS ? 'my-class' : 'My bio card';
  customClassCode.placeholder = isCSS ? 'color: gold;\nfont-weight: bold;' : '<div>My bio card</div>';
}

function setCustomClassPreview(frame, { name, type, code }) {
  const sampleName = customClassNamePattern.test(name) ? name : 'custom-class';
  const css = type === 'css' ? customClassCSS(sampleName, code) : '';
  const html = type === 'css'
    ? `<style>:where(p) { margin: 0; }\n${css}</style>${getClassSampleHTML(sampleName, false, customClassInlineTag(sampleName, css) || undefined)}`
    : customClassHTML(code) || '<p>Your HTML preview will appear here.</p>';
  frame.style.background = previewBg;
  frame.srcdoc = buildTemplatePreviewDoc(html);
}

function renderCustomClassPreview() {
  document.getElementById('custom-class-background').textContent = previewBgSelect.selectedOptions[0]?.textContent || 'Custom';
  setCustomClassPreview(customClassPreview, {
    name: customClassName.value.trim().replace(/^\./, ''),
    type: customClassType.value,
    code: customClassCode.value.trim()
  });
}

function queueCustomClassPreview() {
  clearTimeout(customClassPreviewTimer);
  if (!customClassDialog.open && activeTab !== 'custom') return;
  customClassPreviewTimer = setTimeout(() => {
    if (customClassDialog.open) renderCustomClassPreview();
    if (activeTab === 'custom') {
      customClassList.querySelectorAll('.custom-class-card-preview').forEach((frame, index) => {
        setCustomClassPreview(frame, customClasses[index]);
      });
    }
  }, 150);
}

function openCustomClassDialog(index = -1) {
  editingCustomClass = index;
  const entry = customClasses[index];
  document.getElementById('custom-class-title').textContent = entry ? 'Edit custom class' : 'Create a new custom class';
  customClassName.value = entry?.name || '';
  customClassType.value = entry?.type || 'css';
  customClassCode.value = entry?.code || '';
  customClassMessage.hidden = true;
  updateCustomClassFields();
  renderCustomClassPreview();
  customClassDialog.showModal();
}

document.getElementById('custom-class-add').addEventListener('click', () => openCustomClassDialog());
document.getElementById('custom-class-cancel').addEventListener('click', () => customClassDialog.close());
customClassDialog.addEventListener('close', () => {
  if (customClassDialog.open) return;
  customClassPreview.removeAttribute('srcdoc');
});
const queueCustomClassDialogPreview = debounce(() => {
  if (customClassDialog.open) renderCustomClassPreview();
}, 150);
customClassForm.addEventListener('input', () => { customClassMessage.hidden = true; queueCustomClassDialogPreview(); });
customClassType.addEventListener('change', updateCustomClassFields);
customClassForm.addEventListener('submit', event => {
  event.preventDefault();
  const type = customClassType.value;
  const inputName = customClassName.value.trim();
  const name = type === 'css' ? inputName.replace(/^\./, '') : inputName;
  const code = customClassCode.value.trim();
  function showError(message, field) {
    customClassMessage.textContent = message;
    customClassMessage.hidden = false;
    field?.focus();
  }
  if (!name || (type === 'css' && !customClassNamePattern.test(name))) {
    return showError(type === 'css' ? 'Enter a CSS class name like my-class.' : 'Enter a snippet name.', customClassName);
  }
  if (customClasses.some((entry, index) => index !== editingCustomClass && entry.type === type && entry.name === name)) {
    return showError('That name is already saved for this code type.', customClassName);
  }
  let css = '';
  if (type === 'css') {
    css = customClassCSS(name, code);
    if (!css || !parseCSSClasses(css).some(entry => entry.name === name)) {
      return showError(`Enter CSS declarations or a rule that targets .${name}.`, customClassCode);
    }
  } else if (!customClassHTML(code).trim()) {
    return showError('Enter an HTML snippet with content to insert.', customClassCode);
  }
  const previousEntry = customClasses[editingCustomClass];
  const appliedStyle = type === 'css' && previousEntry?.type === 'css' && previousEntry.name === name
    ? findAppliedCustomClassStyle(name)
    : null;
  const entries = [...customClasses];
  entries[editingCustomClass < 0 ? entries.length : editingCustomClass] = { name, type, code };
  if (!storeCustomClasses(entries)) {
    return showError('Could not save locally. Check that browser storage is available and try again.');
  }
  if (appliedStyle && appliedStyle.textContent !== css) {
    pushUndo();
    appliedStyle.textContent = css;
    syncOutput();
  }
  customClassDialog.close();
  renderCustomClasses();
  document.getElementById('custom-class-add').focus();
  customClassListMessage.textContent = `Saved ${name} in this browser.`;
});



function applyLoadedCSS(css, sourceLabel) {
  rawCSS     = css;
  cssVersion++;
  allClasses = parseCSSClasses(rawCSS);
  currentPage = 1;
  const count = allClasses.length;
  panelStatus.innerHTML = count
    ? `<span style="color:#75845c">${count} classes loaded (${sourceLabel})</span>`
    : '<span style="color:#b0b7bf">No classes found yet</span>';
  updateFavCount();
  applyTabFilter();
  updatePreview();
  if (typeof refreshTemplatePreviews === 'function') refreshTemplatePreviews();
  queueCustomClassPreview();
}

function loadBundledCSS() {
  applyLoadedCSS(BUNDLED_CSS, 'bundled');
}

async function loadCSS() {
  panelStatus.innerHTML = '<span class="spinner"></span> Refreshing from GitHub...';
  try {
    const res = await fetch(CSS_URL + '?t=' + Date.now());
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const css = await res.text();
    applyLoadedCSS(css, 'GitHub');
  } catch (e) {
    const count = allClasses.length;
    panelStatus.innerHTML = count
      ? `<span style="color:#f87171">Refresh failed — keeping ${count} previously loaded classes</span>`
      : `<span style="color:#f87171">Refresh failed: ${e.message}</span>`;
  }
}

const PANEL_VISIBILITY_KEY = 'jaiBioBuilder_panelVisibility';
const PANEL_ARRANGEMENT_KEY = 'jaiBioBuilder_panelArrangement';
const panelVisibilityDialog = document.getElementById('panel-visibility-dialog');
const panelVisibilityInputs = [...panelVisibilityDialog.querySelectorAll('.panel-visibility-options input')];
const layoutMode = document.getElementById('panel-layout-mode');
const layoutMap = document.getElementById('panel-layout-map');
const layoutTiles = [...layoutMap.querySelectorAll('.panel-layout-tile')];
const layoutStatus = document.getElementById('panel-layout-status');
const dragPreview = document.getElementById('panel-layout-drag');
const defaultPanelOrder = [editorPane.id, previewPane.id, htmlPane.id];
const panelNames = new Map(panelVisibilityInputs.map(input =>
  [input.getAttribute('aria-controls'), input.closest('label').textContent.trim()]));
let panelOrder = [...defaultPanelOrder];
layoutMode.value = 'wide-left';
try {
  const saved = JSON.parse(localStorage.getItem(PANEL_ARRANGEMENT_KEY));
  if ([...layoutMode.options].some(option => option.value === saved?.mode)) layoutMode.value = saved.mode;
  if (Array.isArray(saved?.order) && saved.order.length === defaultPanelOrder.length &&
      defaultPanelOrder.every(id => saved.order.includes(id))) panelOrder = saved.order;
} catch (e) {}

const projectActions = document.getElementById('save-project-btn').parentElement;
const editorActionsHome = projectActions.parentElement;
const collapsedEditorActions = document.getElementById('collapsed-editor-actions');
const workspaceEmpty = document.getElementById('workspace-empty');
let panelVisibility = {};
try { panelVisibility = JSON.parse(localStorage.getItem(PANEL_VISIBILITY_KEY)) || {}; } catch (e) {}

function refreshPanelLayout() {
  editorSection.dataset.mode = layoutMap.dataset.mode = layoutMode.value;
  const [wideVisible, topVisible, bottomVisible] = panelOrder.map((id, index) => {
    const pane = document.getElementById(id);
    const tile = layoutTiles[index];
    const name = panelNames.get(id);
    const visible = !pane.hidden && !pane.inert;
    pane.dataset.slot = tile.dataset.slot;
    tile.querySelector('strong').textContent = name;
    tile.classList.toggle('is-hidden', !visible);
    tile.setAttribute('aria-label', `${name}, slot ${tile.dataset.slot}${visible ? '' : ', hidden'}`);
    return visible;
  });
  const stackVisible = topVisible || bottomVisible;
  editorSection.dataset.columns = wideVisible && stackVisible ? 'both' : wideVisible ? 'wide' : 'stack';
  editorSection.dataset.rows = topVisible && bottomVisible ? 'two' : 'one';
  workspaceEmpty.hidden = wideVisible || stackVisible;
}

function savePanelArrangement() {
  refreshPanelLayout();
  try {
    localStorage.setItem(PANEL_ARRANGEMENT_KEY, JSON.stringify({ mode: layoutMode.value, order: panelOrder }));
  } catch (e) {}
}

let selectedTile = null;
function selectLayoutTile(tile) {
  selectedTile?.setAttribute('aria-pressed', 'false');
  selectedTile = tile;
  selectedTile?.setAttribute('aria-pressed', 'true');
}

function swapLayoutTiles(from, to) {
  const fromIndex = Number(from.dataset.slot) - 1;
  const toIndex = Number(to.dataset.slot) - 1;
  [panelOrder[fromIndex], panelOrder[toIndex]] = [panelOrder[toIndex], panelOrder[fromIndex]];
  selectLayoutTile(null);
  savePanelArrangement();
  layoutStatus.textContent = `${panelNames.get(panelOrder[toIndex])} moved to slot ${to.dataset.slot}. ` +
    `${panelNames.get(panelOrder[fromIndex])} moved to slot ${from.dataset.slot}.`;
  to.focus({ preventScroll: true });
}

let layoutDrag = null;
let dropTile = null;
let suppressTileClick = false;

layoutMap.addEventListener('click', event => {
  const tile = event.target.closest('.panel-layout-tile');
  if (!tile || (event.detail && suppressTileClick)) return;
  if (selectedTile && selectedTile !== tile) swapLayoutTiles(selectedTile, tile);
  else selectLayoutTile(selectedTile === tile ? null : tile);
});

layoutMap.addEventListener('pointerdown', event => {
  const tile = event.target.closest('.panel-layout-tile');
  if (!tile || !event.isPrimary || event.button !== 0) return;
  suppressTileClick = false;
  layoutDrag = { tile, pointerId: event.pointerId, x: event.clientX, y: event.clientY };
  tile.setPointerCapture(event.pointerId);
});

function layoutTileAt(x, y) {
  const tile = document.elementFromPoint(x, y)?.closest('.panel-layout-tile');
  return tile && tile !== layoutDrag.tile ? tile : null;
}

layoutMap.addEventListener('pointermove', event => {
  if (layoutDrag?.pointerId !== event.pointerId) return;
  if (dragPreview.hidden) {
    if (Math.hypot(event.clientX - layoutDrag.x, event.clientY - layoutDrag.y) < 6) return;
    selectLayoutTile(layoutDrag.tile);
    dragPreview.textContent = layoutDrag.tile.querySelector('strong').textContent;
    dragPreview.hidden = false;
  }
  dragPreview.style.left = `${event.clientX}px`;
  dragPreview.style.top = `${event.clientY}px`;
  dropTile?.classList.remove('is-drop-target');
  dropTile = layoutTileAt(event.clientX, event.clientY);
  dropTile?.classList.add('is-drop-target');
});

function clearLayoutDrag() {
  layoutDrag = null;
  dragPreview.hidden = true;
  dropTile?.classList.remove('is-drop-target');
  dropTile = null;
}

layoutMap.addEventListener('pointerup', event => {
  if (layoutDrag?.pointerId !== event.pointerId) return;
  if (!dragPreview.hidden) {
    suppressTileClick = true;
    const target = layoutTileAt(event.clientX, event.clientY);
    if (target) swapLayoutTiles(layoutDrag.tile, target);
    else selectLayoutTile(null);
  }
  clearLayoutDrag();
});

layoutMap.addEventListener('lostpointercapture', event => {
  if (layoutDrag?.pointerId !== event.pointerId) return;
  if (!dragPreview.hidden) selectLayoutTile(null);
  clearLayoutDrag();
});

layoutMode.addEventListener('change', () => {
  selectLayoutTile(null);
  savePanelArrangement();
});
document.getElementById('reset-panel-layout').addEventListener('click', () => {
  layoutMode.value = 'wide-left';
  panelOrder = [...defaultPanelOrder];
  widePaneWidth = topPaneHeight = 55;
  applyLayoutRatios();
  saveLayout();
  selectLayoutTile(null);
  savePanelArrangement();
  layoutStatus.textContent = 'Default layout restored.';
});

function setPanelVisibility(pane, visible) {
  if (pane === editorPane) {
    editorPane.inert = !visible;
    jumpSectionBtn.disabled = !visible;
    collapsedEditorActions.hidden = visible;
    (visible ? editorActionsHome : collapsedEditorActions).append(projectActions);
    queueLinkedHighlight();
  } else if (pane === htmlPane) {
    if (!visible) {
      clearTimeout(_htmlEditTimer);
      applySourceEdit();
      hideSourceWarningTooltip();
    }
    htmlPane.hidden = !visible;
    if (visible) refreshOutputPane();
  } else {
    if (!visible) pendingPreviewScroll ??= capturePreviewScroll();
    previewPane.hidden = !visible;
    updatePreview();
    if (!visible) previewFrame.removeAttribute('srcdoc');
  }
  refreshPanelLayout();
}

for (const input of panelVisibilityInputs) {
  const pane = document.getElementById(input.getAttribute('aria-controls'));
  input.checked = panelVisibility[pane.id] !== false;
  if (!input.checked) setPanelVisibility(pane, false);
  input.addEventListener('change', () => {
    setPanelVisibility(pane, input.checked);
    const preferences = Object.fromEntries(panelVisibilityInputs.map(option =>
      [option.getAttribute('aria-controls'), option.checked]));
    try { localStorage.setItem(PANEL_VISIBILITY_KEY, JSON.stringify(preferences)); } catch (e) {}
  });
}
refreshPanelLayout();
document.getElementById('panel-visibility-btn').addEventListener('click', () => panelVisibilityDialog.showModal());
panelVisibilityDialog.addEventListener('close', () => {
  selectLayoutTile(null);
  clearLayoutDrag();
  layoutStatus.textContent = '';
});

loadCSS();
syncOutput(false, { autosave: false });


const imageModal  = document.getElementById('image-modal');
const imageUrlIn  = document.getElementById('image-url-input');
const imageAltIn  = document.getElementById('image-alt-input');

function openImageModal() {

  const sel = editorDoc.getSelection();
  if (sel && sel.rangeCount && !sel.isCollapsed) {
    imageAltIn.value = sel.toString();
    pushUndo();
    savedRange = sel.getRangeAt(0).cloneRange();
  }
  imageUrlIn.value = '';
  imageModal.style.display = 'flex';
  imageUrlIn.focus();
}

function closeImageModal() { imageModal.style.display = 'none'; }

document.getElementById('insert-image-btn').addEventListener('click', openImageModal);
document.getElementById('image-modal-close').addEventListener('click', closeImageModal);
document.getElementById('image-modal-cancel').addEventListener('click', closeImageModal);
imageModal.addEventListener('click', e => { if (e.target === imageModal) closeImageModal(); });

document.getElementById('image-modal-insert').addEventListener('click', () => {
  const url = imageUrlIn.value.trim();
  if (!url) { imageUrlIn.focus(); return; }
  if (!isSafeURL(url, true)) { statusEl.textContent = 'Enter a valid HTTPS/HTTP image URL'; imageUrlIn.focus(); return; }
  pushUndo();
  if (!restoreSelection()) { richEditor.focus(); }
  const img = document.createElement('img');
  img.src = url;
  img.alt = imageAltIn.value.trim();

  const sel2 = editorDoc.getSelection();
  if (sel2 && sel2.rangeCount) {
    const r = sel2.getRangeAt(0);
    r.deleteContents();
    r.insertNode(img);
    r.setStartAfter(img);
    r.collapse(true);
    sel2.removeAllRanges();
    sel2.addRange(r);
  } else {
    richEditor.appendChild(img);
  }
  closeImageModal();
  syncOutput();
});

const linkModal  = document.getElementById('link-modal');
const linkTextIn = document.getElementById('link-text-input');
const linkUrlIn  = document.getElementById('link-url-input');
const linkTextField = document.getElementById('link-text-field');
let linkSourceSelection = null;

function openLinkModal() {
  const { value, selectionStart: start, selectionEnd: end } = sourceEditor;
  linkSourceSelection = !htmlPane.hidden && lastEditorPane === 'source' && start !== end ? { value, start, end } : null;
  linkTextField.hidden = !!linkSourceSelection;

  const sel = linkSourceSelection ? null : editorDoc.getSelection();
  if (sel && sel.rangeCount && !sel.isCollapsed) {
    linkTextIn.value = sel.toString();
    pushUndo();
    savedRange = sel.getRangeAt(0).cloneRange();
  } else {
    linkTextIn.value = '';
  }
  linkUrlIn.value = '';
  linkModal.style.display = 'flex';
  linkUrlIn.focus();
}

function closeLinkModal() {
  linkModal.style.display = 'none';
  if (linkSourceSelection) sourceEditor.focus({ preventScroll: true });
  linkSourceSelection = null;
}

document.getElementById('insert-link-btn').addEventListener('click', openLinkModal);
document.getElementById('link-modal-close').addEventListener('click', closeLinkModal);
document.getElementById('link-modal-cancel').addEventListener('click', closeLinkModal);
linkModal.addEventListener('click', e => { if (e.target === linkModal) closeLinkModal(); });

function insertLink() {
  const url = linkUrlIn.value.trim();
  if (!url) { linkUrlIn.focus(); return; }
  if (!isSafeURL(url, false)) { statusEl.textContent = 'Enter a valid HTTP(S) or mailto link'; linkUrlIn.focus(); return; }
  if (linkSourceSelection) {
    const { value, start, end } = linkSourceSelection;
    closeLinkModal();
    if (sourceEditor.value !== value) {
      statusEl.textContent = 'HTML changed. Select the HTML again to add a link.';
      return;
    }
    const href = url.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
    const html = `<a href="${href}">${value.slice(start, end)}</a>`;
    replaceSourceRange(start, end, html);
    statusEl.textContent = 'Linked the selected HTML';
    return;
  }

  const text = linkTextIn.value.trim() || url;
  pushUndo();
  if (!restoreSelection()) { richEditor.focus(); }
  const a = document.createElement('a');
  a.href = url;
  a.textContent = text;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  const sel2 = editorDoc.getSelection();
  if (sel2 && sel2.rangeCount) {
    const r = sel2.getRangeAt(0);
    r.deleteContents();
    r.insertNode(a);
    r.setStartAfter(a);
    r.collapse(true);
    sel2.removeAllRanges();
    sel2.addRange(r);
  } else {
    richEditor.appendChild(a);
  }
  closeLinkModal();
  syncOutput();
}
document.getElementById('link-modal-insert').addEventListener('click', insertLink);
linkModal.addEventListener('keydown', event => {
  if (event.key === 'Escape') closeLinkModal();
  if (event.key === 'Enter' && event.target.matches('input')) insertLink();
});

const disclaimerModal = document.getElementById('disclaimer-modal');
function openDisclaimer()  { disclaimerModal.style.display = 'flex'; }
function closeDisclaimer() { disclaimerModal.style.display = 'none'; }

document.getElementById('disclaimer-btn').addEventListener('click', openDisclaimer);
document.getElementById('disclaimer-modal-x').addEventListener('click', closeDisclaimer);
document.getElementById('disclaimer-close-btn').addEventListener('click', closeDisclaimer);
disclaimerModal.addEventListener('click', e => { if (e.target === disclaimerModal) closeDisclaimer(); });

const templatesPanel        = document.getElementById('templates-panel');
const templatesToggleBtn    = document.getElementById('templates-toggle');
const templatesCloseBtn     = document.getElementById('templates-close');
const templatesStatusEl     = document.getElementById('templates-status-text');
const templatesRefreshBtn   = document.getElementById('templates-refresh-btn');
const templatesSearch       = document.getElementById('templates-search');
const templatesCategoryWrap = document.getElementById('templates-category-wrap');
const templatesCategory     = document.getElementById('templates-category');
const templatesListEl       = document.getElementById('templates-list');
const templatesPagination   = document.getElementById('templates-pagination');
const templatesPageInfo      = document.getElementById('templates-page-info');
const templatesPagePrev      = document.getElementById('templates-page-prev');
const templatesPageNext      = document.getElementById('templates-page-next');
const templatesPageSize      = document.getElementById('templates-page-size');

let allTemplates = [];
let filteredTemplates = [];
let templatesPage = 1;
let templatesObserver = null;
let templatesPreviewKey = '';
const templatePreviews = new WeakMap();

function normalizeTemplateCode(rawCode) {
  return String(rawCode ?? '').replace(/^\s*\n/, '').replace(/\n\s*$/, '');
}

function normalizeTemplates(raw) {
  if (!Array.isArray(raw)) return [];
  const results = [];
  raw.forEach((entry, index) => {
    if (!entry || typeof entry !== 'object') return;
    const name = typeof entry.name === 'string' ? entry.name.trim() : '';
    const codeRaw = typeof entry.code === 'string' ? entry.code : '';
    if (!name || !codeRaw.trim()) return;
    const labels = Array.isArray(entry.categories) ? entry.categories : [];
    const categories = [...new Set([...labels, entry.category]
      .filter(label => typeof label === 'string')
      .map(label => label.trim())
      .filter(Boolean))];
    const description = typeof entry.description === 'string' ? entry.description.trim() : '';
    const codeDisplay = parseBioHTML(normalizeTemplateCode(codeRaw)).innerHTML;
    results.push({
      id: index,
      name,
      categories,
      description,
      codeDisplay,
      nameLower: name.toLowerCase(),
      categoriesLower: categories.map(label => label.toLowerCase()),
      descLower: description.toLowerCase(),
      codeLower: codeDisplay.toLowerCase()
    });
  });
  return results;
}

function getTemplatesObserver() {
  if (!templatesObserver) {
    templatesObserver = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        const preview = entry.target;
        if (!entry.isIntersecting || !preview.isConnected || preview.firstElementChild) return;
        templatesObserver.unobserve(preview);
        mountTemplatePreview(preview, templatePreviews.get(preview));
      });
    }, { root: templatesListEl, rootMargin: '100px 0px', threshold: 0.01 });
  }
  return templatesObserver;
}

function buildTemplatePreviewDoc(bodyHTML) {
  return buildDoc(
    bodyHTML,
    `font-family:system-ui,sans-serif;font-size:13px;line-height:1.6;padding:10px 12px;color:${previewBg === '#ffffff' ? '#202024' : '#ffffff'};overflow-wrap:anywhere;`
  );
}

function mountTemplatePreview(preview, tpl) {
  const iframe = document.createElement('iframe');
  iframe.className = 'template-preview-iframe';
  iframe.setAttribute('sandbox', 'allow-same-origin');
  iframe.setAttribute('referrerpolicy', 'no-referrer');
  iframe.title = tpl.name + ' preview';
  iframe.addEventListener('load', () => {
    if (iframe.contentDocument?.URL !== 'about:srcdoc') return;
    fitPreviewIframe(iframe);
    requestAnimationFrame(() => requestAnimationFrame(() => iframe.classList.add('is-ready')));
  });
  iframe.srcdoc = buildTemplatePreviewDoc(tpl.codeDisplay);
  preview.appendChild(iframe);
}

function updateTemplateCategories() {
  const prev = templatesCategory.value;
  const categories = [...new Set(allTemplates.flatMap(tpl => tpl.categories))];
  templatesCategory.replaceChildren();
  const allOpt = document.createElement('option');
  allOpt.value = '';
  allOpt.textContent = 'All categories';
  templatesCategory.appendChild(allOpt);
  categories.forEach(cat => {
    const opt = document.createElement('option');
    opt.value = cat;
    opt.textContent = cat;
    templatesCategory.appendChild(opt);
  });
  templatesCategory.value = categories.includes(prev) ? prev : '';
  templatesCategoryWrap.hidden = categories.length === 0;
}

async function copyTemplateCode(code, button) {
  const originalLabel = 'Copy';
  const showCopied = () => {
    button.textContent = 'Copied!';
    setTimeout(() => { button.textContent = originalLabel; }, 1500);
  };
  try {
    if (!navigator.clipboard || !navigator.clipboard.writeText) throw new Error('Clipboard unavailable');
    await navigator.clipboard.writeText(code);
    showCopied();
  } catch (e) {
    openManualCopyModal(code);
  }
}

const TEMPLATE_BLOCK_PARENT = 'address,article,aside,blockquote,body,dd,details,dialog,div,dt,fieldset,figcaption,figure,footer,form,header,li,main,nav,search,section,td,th';

function insertBlockTemplate(range, fragment) {
  const container = range.startContainer;
  if (container.childNodes.length === 1 && container.firstChild.nodeName === 'BR') {
    container.firstChild.remove();
  }

  // Lift the insertion point out of paragraphs and inline formatting. Split
  // only the ancestors at the caret, keeping existing flow containers intact.
  const marker = editorDoc.createComment('');
  range.insertNode(marker);
  while (marker.parentElement !== richEditor && !marker.parentElement.matches(TEMPLATE_BLOCK_PARENT)) {
    const parent = marker.parentElement;
    const before = marker.previousSibling;
    const after = marker.nextSibling;
    if (before?.nodeType === Node.TEXT_NODE && before.length === 0) before.remove();
    if (after?.nodeType === Node.TEXT_NODE && after.length === 0) after.remove();

    if (!marker.nextSibling) {
      parent.after(marker);
      if (!parent.hasChildNodes()) parent.remove();
    } else if (!marker.previousSibling) {
      parent.before(marker);
    } else {
      const trailing = parent.cloneNode(false);
      trailing.removeAttribute('id');
      while (marker.nextSibling) trailing.appendChild(marker.nextSibling);
      parent.after(marker, trailing);
    }
  }
  marker.replaceWith(fragment);
}

function insertTemplate(tpl, button, kind = 'template') {
  const frag = parseBioHTML(tpl.codeDisplay).content;
  const lastInserted = frag.lastChild;
  if (!lastInserted) {
    statusEl.textContent = `No insertable HTML in ${kind} "${tpl.name}"`;
    return;
  }

  pushUndo();
  suppressSelectionStatus = true;
  clearTimeout(suppressSelectionTimer);
  suppressSelectionTimer = setTimeout(() => { suppressSelectionStatus = false; }, 150);

  const sel = editorDoc.getSelection();
  const liveRange = document.activeElement === richEditorFrame && sel?.rangeCount ? sel.getRangeAt(0) : null;
  const target = liveRange && richEditor.contains(liveRange.commonAncestorContainer) ? liveRange : savedRange;
  if (target && richEditor.contains(target.commonAncestorContainer)) {
    const range = target.cloneRange();
    range.deleteContents();
    range.collapse(true);
    if ([...frag.childNodes].some(isBlockish)) insertBlockTemplate(range, frag);
    else range.insertNode(frag);
  } else {
    richEditor.appendChild(frag);
  }

  richEditor.focus();
  const caret = editorDoc.createRange();
  caret.setStartAfter(lastInserted);
  caret.collapse(true);
  sel.removeAllRanges();
  sel.addRange(caret);

  if (lastInserted.nodeType === 1 && typeof lastInserted.scrollIntoView === 'function') {
    lastInserted.scrollIntoView({ block: 'nearest' });
  }

  syncOutput();
  saveSelection();
  statusEl.textContent = `Inserted ${kind} "${tpl.name}"`;

  if (button) {
    button.textContent = 'Inserted!';
    setTimeout(() => { button.textContent = 'Insert'; }, 1400);
  }
}

function buildTemplateCard(tpl) {
  const item = document.createElement('div');
  item.className = 'template-item';

  const header = document.createElement('div');
  header.className = 'template-item-header';

  const titleWrap = document.createElement('div');
  titleWrap.className = 'template-title-wrap';

  const nameEl = document.createElement('span');
  nameEl.className = 'template-name';
  nameEl.title = tpl.name;
  nameEl.textContent = tpl.name;
  titleWrap.appendChild(nameEl);

  for (const category of tpl.categories) {
    const badge = document.createElement('span');
    badge.className = 'template-badge';
    badge.textContent = category;
    titleWrap.appendChild(badge);
  }

  const actions = document.createElement('div');
  actions.className = 'template-actions';

  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.className = 'template-copy-btn';
  copyBtn.textContent = 'Copy';
  copyBtn.title = 'Copy template HTML';
  copyBtn.addEventListener('click', e => {
    e.stopPropagation();
    copyTemplateCode(tpl.codeDisplay, copyBtn);
  });

  const insertBtn = document.createElement('button');
  insertBtn.type = 'button';
  insertBtn.className = 'template-insert-btn';
  insertBtn.textContent = 'Insert';
  insertBtn.title = 'Insert template into bio';
  insertBtn.addEventListener('mousedown', e => e.preventDefault());
  insertBtn.addEventListener('click', e => {
    e.stopPropagation();
    insertTemplate(tpl, insertBtn);
  });

  actions.appendChild(copyBtn);
  actions.appendChild(insertBtn);
  header.appendChild(titleWrap);
  header.appendChild(actions);
  item.appendChild(header);

  if (tpl.description) {
    const desc = document.createElement('div');
    desc.className = 'template-desc';
    desc.textContent = tpl.description;
    item.appendChild(desc);
  }

  const previewWrap = document.createElement('div');
  previewWrap.className = 'template-preview-wrap';
  previewWrap.style.background = previewBg;
  templatePreviews.set(previewWrap, tpl);
  item.appendChild(previewWrap);

  const details = document.createElement('details');
  details.className = 'class-css-details';
  const summary = document.createElement('summary');
  summary.textContent = 'View HTML';
  const pre = document.createElement('pre');
  pre.textContent = tpl.codeDisplay;
  details.appendChild(summary);
  details.appendChild(pre);
  item.appendChild(details);

  return { item, previewWrap };
}

function filterTemplates() {
  const q = templatesSearch.value.trim().toLowerCase();
  const cat = templatesCategory.value;
  filteredTemplates = allTemplates.filter(tpl =>
    (!cat || tpl.categories.includes(cat)) &&
    (!q || tpl.nameLower.includes(q) || tpl.descLower.includes(q) || tpl.categoriesLower.some(label => label.includes(q)) || tpl.codeLower.includes(q))
  );
  resetTemplatesPage();
}

function resetTemplatesPage() {
  templatesPage = 1;
  templatesPreviewKey = '';
  refreshTemplatePreviews();
}

function renderTemplatesList() {
  if (templatesObserver) templatesObserver.disconnect();
  templatesListEl.replaceChildren();
  templatesPreviewKey = cssVersion + '|' + previewBg;

  const total = filteredTemplates.length;
  const pageSize = Number(templatesPageSize.value);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  templatesPage = Math.min(templatesPage, totalPages);
  const start = (templatesPage - 1) * pageSize;
  const end = Math.min(start + pageSize, total);
  templatesPagination.hidden = allTemplates.length === 0;
  templatesPageInfo.textContent = total ? `${start + 1}–${end} of ${total}` : 'No results';
  templatesPagePrev.disabled = templatesPage === 1;
  templatesPageNext.disabled = templatesPage === totalPages;

  if (!total) {
    const empty = document.createElement('div');
    empty.className = 'templates-empty';
    empty.innerHTML = allTemplates.length
      ? 'No templates match your search or category filter.'
      : 'No templates added yet. Add entries to <code>templates.js</code> and click <strong>Reload</strong>.';
    templatesListEl.appendChild(empty);
    return;
  }

  const observer = getTemplatesObserver();
  const frag = document.createDocumentFragment();
  for (const tpl of filteredTemplates.slice(start, end)) {
    const { item, previewWrap } = buildTemplateCard(tpl);
    frag.appendChild(item);
    observer.observe(previewWrap);
  }
  templatesListEl.appendChild(frag);
  templatesListEl.scrollTop = 0;
}

function refreshTemplatePreviews() {
  if (!templatesPanel.classList.contains('open')) return;
  const nextKey = cssVersion + '|' + previewBg;
  if (nextKey !== templatesPreviewKey) renderTemplatesList();
}

function applyLoadedTemplates(rawList, sourceLabel) {
  allTemplates = normalizeTemplates(rawList);
  const count = allTemplates.length;
  templatesStatusEl.innerHTML = count
    ? `<span style="color:var(--ui-accent)">${count} template${count === 1 ? '' : 's'} loaded (${sourceLabel})</span>`
    : `<span style="color:var(--ui-muted)">No templates in ${sourceLabel}</span>`;
  updateTemplateCategories();
  filterTemplates();
}

function reloadTemplates() {
  templatesStatusEl.innerHTML = '<span class="spinner"></span> Reloading templates.js...';
  const prevTemplates = window.JAI_BIO_TEMPLATES;
  const existing = document.getElementById('templates-data-script');
  if (existing) existing.remove();
  const script = document.createElement('script');
  script.id = 'templates-data-script';
  script.src = 'templates.js?t=' + Date.now();
  script.onload = () => {
    applyLoadedTemplates(window.JAI_BIO_TEMPLATES, 'templates.js');
  };
  script.onerror = () => {
    window.JAI_BIO_TEMPLATES = prevTemplates;
    const count = allTemplates.length;
    templatesStatusEl.innerHTML = count
      ? `<span style="color:#f87171">Reload failed — keeping ${count} loaded template${count === 1 ? '' : 's'}</span>`
      : '<span style="color:#f87171">Could not load templates.js</span>';
  };
  document.head.appendChild(script);
}

function setTemplatesPanelOpen(open) {
  if (open) setClassPanelOpen(false);
  templatesPanel.classList.toggle('open', open);
  templatesToggleBtn.classList.toggle('active', open);
  templatesToggleBtn.setAttribute('aria-expanded', String(open));
  if (open) refreshTemplatePreviews();
}

templatesToggleBtn.addEventListener('click', () => setTemplatesPanelOpen(!templatesPanel.classList.contains('open')));
templatesCloseBtn.addEventListener('click', () => setTemplatesPanelOpen(false));
templatesRefreshBtn.addEventListener('click', reloadTemplates);
templatesSearch.addEventListener('input', debounce(filterTemplates, 150));
templatesCategory.addEventListener('change', filterTemplates);
templatesPageSize.addEventListener('change', resetTemplatesPage);
templatesPagePrev.addEventListener('click', () => {
  templatesPage--;
  renderTemplatesList();
});
templatesPageNext.addEventListener('click', () => {
  templatesPage++;
  renderTemplatesList();
});
function handleTemplatesEscape(e) {
  if (e.key === 'Escape' && palettePanel.hidden && templatesPanel.classList.contains('open')) {
    setTemplatesPanelOpen(false);
  }
}
document.addEventListener('keydown', handleTemplatesEscape);
editorDoc.addEventListener('keydown', handleTemplatesEscape);

if (Array.isArray(window.JAI_BIO_TEMPLATES)) {
  applyLoadedTemplates(window.JAI_BIO_TEMPLATES, 'templates.js');
} else {
  templatesStatusEl.innerHTML = '<span style="color:#f87171">Could not load templates.js</span>';
}

const renderRecentProjects = initProjects({
  readStartupDraft() {
    if (!pendingDraft) return null;
    const { html, previewBg } = pendingDraft;
    const key = backgroundKeyForColor(previewBg);
    if (key !== 'custom') return { html, background: key };
    return { html, background: /^#[0-9a-f]{6}$/i.test(previewBg) ? previewBg : 'purple' };
  },
  readProject() {
    clearTimeout(_htmlEditTimer);
    applySourceEdit();
    const background = previewBgSelect.value === 'custom' ? previewBg : previewBgSelect.value;
    return { html: sourceNeedsRefresh ? getOutputHTML() : sourceEditor.value, background };
  },
  openProject(project) {
    clearTimeout(_htmlEditTimer);
    clearTimeout(undoPushTimer);
    editorDoc.getSelection()?.removeAllRanges();
    savedRange = linkedEditorRange = null;
    lastEditorPane = '';
    richEditor.replaceChildren(parseBioHTML(project.html).content);
    undoStack.length = redoStack.length = 0;
    lastHTML = richEditor.innerHTML;
    sourceEditor.dataset.userEdited = '';
    sourceEditor.value = project.html;
    sourceNeedsRefresh = false;
    sourceEditor.setSelectionRange(0, 0);
    sourceEditor.scrollTop = sourceEditor.scrollLeft = 0;
    editorWindow.scrollTo(0, 0);
    pendingPreviewScroll = { left: 0, top: 0 };

    const preset = PREVIEW_BACKGROUNDS[project.background];
    setPreviewBg(preset ?? project.background, preset ? project.background : 'custom');
    syncOutput(true);
    statusEl.textContent = `Opened “${project.name}” from Projects`;
  },
  onRecentOpen() {
    if (!restoreModal.open) return false;
    restoreModal.close();
    return true;
  },
  isValidBackground(background) {
    return typeof background === 'string' &&
      (Object.hasOwn(PREVIEW_BACKGROUNDS, background) || /^#[0-9a-f]{6}$/i.test(background));
  },
  defaultBackground: 'purple',
  escapeHTML,
  downloadFile
});

checkForDraft();
const hasRecentProjects = renderRecentProjects();
if (pendingDraft || hasRecentProjects) restoreModal.showModal();
}

richEditorFrame.addEventListener('load', initBuilder);
initBuilder();
