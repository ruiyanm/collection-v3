// 升版本号：让旧的「6 条示例」缓存自动失效，首次加载改从 sites.json 读取完整资料库。
const STORAGE_KEY = "inspire-collection-sites-v2";
const CONTENT_MIGRATION_KEY = "inspire-collection-content-v4";
const API_BASE = window.location.protocol === "file:" ? "http://127.0.0.1:4173" : "";
const VERIFIED_AUTO_SAVE_BATCH_SIZE = 20;
// 「批量描述」时同时并发处理的网站数量。调大更快，但会同时占用更多本地 AI 进程/额度。
const ANALYZE_CONCURRENCY = 5;
const CORE_TAXONOMY = ["AI", "3D/动效", "字体", "配色", "图标", "案例/参考", "求职", "交易", "工具"];
const CATEGORY_RULES = [
  ["AI", ["ai", "gpt", "chatgpt", "openai", "claude", "midjourney", "stable diffusion", "runway", "prompt", "生成", "智能", "大脑"]],
  ["3D/动效", ["3d", "spline", "cobe", "webgl", "model", "mesh", "blend", "render", "three", "shader", "motion", "animation", "animate", "lottie", "lottiefiles", "video", "模型", "渲染", "空间", "动效", "动画"]],
  ["字体", ["font", "type", "typeface", "typography", "variable font", "字體", "字体", "排版"]],
  ["配色", ["color", "colour", "palette", "gradient", "scheme", "配色", "色彩", "颜色"]],
  ["图标", ["icon", "icons", "svg", "symbol", "glyph", "图标"]],
  ["案例/参考", ["case", "reference", "inspiration", "gallery", "portfolio", "brand", "branding", "logo", "dribbble", "behance", "mobbin", "awwwards", "pinterest", "xiaohongshu", "x.com", "twitter", "arena", "案例", "参考", "灵感", "品牌", "小红书"]],
  ["求职", ["job", "jobs", "career", "salary", "levels.fyi", "linkedin", "indeed", "greenhouse", "lever", "recruit", "interview", "薪资", "求职", "招聘", "面试"]],
  ["交易", ["debank", "wallet", "web3", "defi", "portfolio tracker", "trdr", "trading", "trade", "trader", "orderbook", "order book", "bookmap", "chart", "ticker", "stock", "stocks", "market", "nasdaq", "nyse", "crypto", "bitcoin", "btc", "btcusdt", "eth", "forex", "invest", "finance", "钱包", "资产", "链上", "美股", "股票", "交易", "行情", "订单簿", "盘口", "加密货币", "期权", "投资"]],
  ["工具", ["tool", "tools", "app", "platform", "compressor", "converter", "markdown", "word", "docs", "documentation", "guide", "course", "github", "shipping", "工具", "平台", "转换", "压缩", "文档", "教程"]],
];
const LEGACY_CATEGORY_MAP = new Map([
  ["3D", "3D/动效"],
  ["动效", "3D/动效"],
  ["案例", "案例/参考"],
  ["参考", "案例/参考"],
  ["素材", "案例/参考"],
  ["前端", "工具"],
  ["生成素材", "AI"],
  ["做概念", "AI"],
  ["找灵感", "案例/参考"],
  ["做项目", "工具"],
  ["建立资料库", "工具"],
  ["美股", "交易"],
  ["股票", "交易"],
  ["Trend", "交易"],
  ["trend", "交易"],
]);

const starterSites = [
  {
    id: crypto.randomUUID(),
    name: "Google Fonts",
    url: "https://fonts.google.com/",
    description: "查找、预览并组合网页字体，适合快速建立字体方向。",
    type: "字体",
    tags: ["字体"],
    scenarios: ["做网页", "找字体", "品牌探索"],
    notes: "可直接按语言、字重、分类筛选。",
    favorite: true,
    createdAt: Date.now() - 700000,
  },
  {
    id: crypto.randomUUID(),
    name: "Spline",
    url: "https://spline.design/",
    description: "在线创建 3D 场景和交互模型，适合网页视觉与产品展示。",
    type: "3D/动效",
    tags: ["3D/动效"],
    scenarios: ["做网页", "产品展示", "3D 灵感"],
    notes: "轻量 3D 原型很方便。",
    favorite: true,
    createdAt: Date.now() - 600000,
  },
  {
    id: crypto.randomUUID(),
    name: "Color Hunt",
    url: "https://colorhunt.co/",
    description: "浏览配色组合，适合在项目初期快速确定色彩情绪。",
    type: "配色",
    tags: ["配色"],
    scenarios: ["做海报", "网页配色", "品牌探索"],
    notes: "",
    favorite: false,
    createdAt: Date.now() - 500000,
  },
  {
    id: crypto.randomUUID(),
    name: "LottieFiles",
    url: "https://lottiefiles.com/",
    description: "搜索、预览和下载 Lottie 动效资源。",
    type: "3D/动效",
    tags: ["3D/动效"],
    scenarios: ["空状态", "加载动画", "产品细节"],
    notes: "",
    favorite: false,
    createdAt: Date.now() - 400000,
  },
  {
    id: crypto.randomUUID(),
    name: "Mobbin",
    url: "https://mobbin.com/",
    description: "查看真实产品界面案例，适合移动端和 SaaS 流程参考。",
    type: "案例/参考",
    tags: ["案例/参考"],
    scenarios: ["做页面", "找交互", "竞品参考"],
    notes: "适合看完整流程，而不是孤立截图。",
    favorite: false,
    createdAt: Date.now() - 300000,
  },
  {
    id: crypto.randomUUID(),
    name: "Iconify",
    url: "https://icon-sets.iconify.design/",
    description: "跨图标库搜索图标，适合快速找到一致的符号语言。",
    type: "图标",
    tags: ["图标"],
    scenarios: ["做工具栏", "设计系统", "找图标"],
    notes: "",
    favorite: false,
    createdAt: Date.now() - 200000,
  },
];

const state = {
  sites: loadSites().map(normalizeSiteTaxonomy),
  query: "",
  selectedTag: "全部",
  favoritesOnly: false,
  sort: "recent",
  deleteMode: false,
  pendingDeleteIds: new Set(),
  regenerationPreview: [],
  regenerationPreviewTab: "needs",
  regenerationAutoSavedIds: new Set(),
  regenerationRunStatus: { label: "等待开始", tone: "idle" },
  regenerationCancelled: false,
};

const elements = {
  totalCount: document.querySelector("#totalCount"),
  favoriteCount: document.querySelector("#favoriteCount"),
  tagFilters: document.querySelector("#tagFilters"),
  clearFiltersButton: document.querySelector("#clearFiltersButton"),
  searchInput: document.querySelector("#searchInput"),
  toggleFavoritesButton: document.querySelector("#toggleFavoritesButton"),
  aiFillButton: document.querySelector("#aiFillButton"),
  deleteModeButton: document.querySelector("#deleteModeButton"),
  saveDeleteButton: document.querySelector("#saveDeleteButton"),
  exportButton: document.querySelector("#exportButton"),
  addButton: document.querySelector("#addButton"),
  emptyAddButton: document.querySelector("#emptyAddButton"),
  sortSelect: document.querySelector("#sortSelect"),
  resultTitle: document.querySelector("#resultTitle"),
  cards: document.querySelector("#cards"),
  emptyState: document.querySelector("#emptyState"),
  dialog: document.querySelector("#siteDialog"),
  form: document.querySelector("#siteForm"),
  modeChooser: document.querySelector("#modeChooser"),
  manualPanel: document.querySelector("#manualPanel"),
  bookmarkPanel: document.querySelector("#bookmarkPanel"),
  manualModeButton: document.querySelector("#manualModeButton"),
  bookmarkModeButton: document.querySelector("#bookmarkModeButton"),
  backToModesButton: document.querySelector("#backToModesButton"),
  bookmarkBackButton: document.querySelector("#bookmarkBackButton"),
  bookmarkCancelButton: document.querySelector("#bookmarkCancelButton"),
  bookmarkContinueButton: document.querySelector("#bookmarkContinueButton"),
  dialogTitle: document.querySelector("#dialogTitle"),
  closeDialogButton: document.querySelector("#closeDialogButton"),
  cancelButton: document.querySelector("#cancelButton"),
  deleteButton: document.querySelector("#deleteButton"),
  editingId: document.querySelector("#editingId"),
  nameInput: document.querySelector("#nameInput"),
  urlInput: document.querySelector("#urlInput"),
  aiParseButton: document.querySelector("#aiParseButton"),
  parseStatus: document.querySelector("#parseStatus"),
  bookmarkImportInput: document.querySelector("#bookmarkImportInput"),
  bookmarkImportStatus: document.querySelector("#bookmarkImportStatus"),
  descriptionInput: document.querySelector("#descriptionInput"),
  typeInput: document.querySelector("#typeInput"),
  regenerateDialog: document.querySelector("#regenerateDialog"),
  regenerateDialogTitle: document.querySelector("#regenerateDialogTitle"),
  batchModeChooser: document.querySelector("#batchModeChooser"),
  batchPreviewPanel: document.querySelector("#batchPreviewPanel"),
  batchAllModeButton: document.querySelector("#batchAllModeButton"),
  batchBlankModeButton: document.querySelector("#batchBlankModeButton"),
  backToBatchChooserButton: document.querySelector("#backToBatchChooserButton"),
  closeRegenerateDialogButton: document.querySelector("#closeRegenerateDialogButton"),
  cancelRegenerateButton: document.querySelector("#cancelRegenerateButton"),
  applyRegenerateButton: document.querySelector("#applyRegenerateButton"),
  regeneratePreviewList: document.querySelector("#regeneratePreviewList"),
  regeneratePreviewStatus: document.querySelector("#regeneratePreviewStatus"),
  regenerateRunStatus: document.querySelector("#regenerateRunStatus"),
  previewNeedsTab: document.querySelector("#previewNeedsTab"),
  previewVerifiedTab: document.querySelector("#previewVerifiedTab"),
  toast: document.querySelector("#toast"),
  gitHubSaveButton: document.querySelector("#gitHubSaveButton"),
};

// localStorage 在隐私模式 / 禁用站点数据 / 部分自动化环境下会抛 SecurityError。
// 用安全包装避免整页崩溃：读不到就当作空，写不进就静默跳过（数据仍可从 sites.json 加载）。
function safeStorageGet(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeStorageSet(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // 存储被禁用：放弃持久化，本次会话仍可正常浏览。
  }
}

function safeStorageRemove(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    // 存储被禁用：静默跳过。
  }
}

function loadSites() {
  const saved = safeStorageGet(STORAGE_KEY);
  if (!saved) {
    return starterSites;
  }

  try {
    const parsed = JSON.parse(saved);
    return Array.isArray(parsed) ? parsed : starterSites;
  } catch {
    return starterSites;
  }
}

function hasSavedSites() {
  const saved = safeStorageGet(STORAGE_KEY);
  if (!saved) return false;
  try {
    const parsed = JSON.parse(saved);
    return Array.isArray(parsed) && parsed.length > 0;
  } catch {
    return false;
  }
}

// GITHUB_TOKEN 从本地 localStorage 读取，用户首次使用时设置。
function getGitHubToken() {
  try {
    return localStorage.getItem("gh_token") || "";
  } catch {
    return "";
  }
}

// GitHub 仓库信息
const GITHUB_OWNER = "ruiyanm";
const GITHUB_REPO = "inspire-collection";
const GITHUB_BRANCH = "main";
const SITES_JSON_PATH = "sites.json";

// 始终从 GitHub 原始文件加载（解决 localStorage 缓存干扰问题）。
// 线上版：先从 jsDelivr CDN 加载，失败则 fallback 到 GitHub raw。
// 本地版：从 ./sites.json 加载。
async function bootstrapSites() {
  try {
    const isOnline = window.location.protocol !== "file:";
    let data = null;
    if (isOnline) {
      // 尝试 jsDelivr CDN（更快更稳定）
      try {
        const resp = await fetch(`https://cdn.jsdelivr.net/gh/${GITHUB_OWNER}/${GITHUB_REPO}@${GITHUB_BRANCH}/${SITES_JSON_PATH}`, { cache: "no-store" });
        if (resp.ok) data = await resp.json();
      } catch {}
      // fallback: GitHub raw
      if (!data) {
        try {
          const resp = await fetch(`https://raw.githubusercontent.com/${GITHUB_OWNER}/${GITHUB_REPO}/refs/heads/${GITHUB_BRANCH}/${SITES_JSON_PATH}`, { cache: "no-store" });
          if (resp.ok) data = await resp.json();
        } catch {}
      }
      // fallback 2: 本地 Vercel 部署的 sites.json
      if (!data) {
        try {
          const resp = await fetch(`./${SITES_JSON_PATH}`, { cache: "no-store" });
          if (resp.ok) data = await resp.json();
        } catch {}
      }
    } else {
      const resp = await fetch(`./${SITES_JSON_PATH}`, { cache: "no-store" });
      if (resp.ok) data = await resp.json();
    }
    if (data && Array.isArray(data) && data.length) {
      state.sites = data.map(normalizeSiteTaxonomy);
    }
  } catch {
    // 加载失败时保留默认 starterSites
  }
  // 清掉 localStorage 旧缓存，确保不受干扰
  safeStorageRemove(STORAGE_KEY);
  render();
}

function persist() {
  safeStorageSet(STORAGE_KEY, JSON.stringify(state.sites));
}

// 把当前资料库导出成 sites.json：替换文件夹里的同名文件即可永久保存 / 推到 GitHub。
function exportSites() {
  const payload = JSON.stringify(state.sites, null, 2) + "\n";
  const blob = new Blob([payload], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "sites.json";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  showToast(`已导出 ${state.sites.length} 个网站到 sites.json`);
}

// 把当前资料库保存到 GitHub 仓库（线上版直接写入，触发 Vercel 重新部署）。
async function saveToGitHub() {
  let token = getGitHubToken();
  if (!token) {
    token = prompt("首次使用需要设置 GitHub Token。\n请在 https://github.com/settings/tokens 生成一个 classic token（勾 repo 权限）后粘贴到这里：");
    if (!token) {
      showToast("已取消保存到 GitHub。");
      return;
    }
    safeStorageSet("gh_token", token);
  }

  const payload = JSON.stringify(state.sites, null, 2) + "\n";
  const btn = elements.gitHubSaveButton;
  const originalText = btn.textContent;
  btn.textContent = "保存中...";
  btn.disabled = true;

  try {
    // 先获取当前文件 SHA（更新需要它）
    const getResponse = await fetch(
      `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/${SITES_JSON_PATH}?ref=${GITHUB_BRANCH}`,
      {
        headers: {
          Authorization: `token ${token}`,
          Accept: "application/vnd.github.v3+json",
        },
      }
    );

    if (!getResponse.ok) {
      throw new Error(`GitHub API 返回 ${getResponse.status}，请确认 Token 有效且有仓库权限。`);
    }

    const fileInfo = await getResponse.json();
    const sha = fileInfo.sha;

    // 写入新内容
    const putResponse = await fetch(
      `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/${SITES_JSON_PATH}`,
      {
        method: "PUT",
        headers: {
          Authorization: `token ${token}`,
          Accept: "application/vnd.github.v3+json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: `save: ${state.sites.length} sites (${new Date().toISOString().slice(0, 10)})`,
          content: btoa(new TextEncoder().encode(payload).reduce((s, b) => s + String.fromCharCode(b), "")),
          sha,
          branch: GITHUB_BRANCH,
        }),
      }
    );

    if (!putResponse.ok) {
      throw new Error(`GitHub 写入失败：${putResponse.status}`);
    }

    // 成功：清 localStorage、刷新页面
    safeStorageRemove(STORAGE_KEY);
    safeStorageRemove("gh_token"); // token 也清掉，因为等下刷新后 bootstrapSites 会重新从 GitHub raw 加载
    // 但等一下刷新后还需要 token，所以在下一个 bootstrap 里再次提示用户？不合理。
    // 实际上 token 应该保留，但 localStorage 中只有 gh_token 需要保留
    // 重新设置 token（因为上一行删了）
    safeStorageSet("gh_token", token);
    showToast(`✅ 已保存到 GitHub！Vercel 自动部署中...`);
    setTimeout(() => location.reload(), 1500);
  } catch (error) {
    showToast(`❌ 保存失败：${error.message}`);
    btn.textContent = originalText;
    btn.disabled = false;
  }
}

function normalizeUrl(url) {
  const trimmed = url.trim();
  if (!trimmed) return "";
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

function splitList(value) {
  return value
    .split(/[,，]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function unique(values) {
  return [...new Set(values.filter(Boolean))];
}

function domainFromUrl(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

function faviconFor(url) {
  return `https://icons.duckduckgo.com/ip3/${encodeURIComponent(domainFromUrl(url))}.ico`;
}

function faviconFallbackFor(url) {
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domainFromUrl(url))}&sz=64`;
}

function faviconLetterFor(site) {
  const source = cleanTitle(site.name || domainFromUrl(site.url), site.url).replace(/^www\./, "");
  return source.slice(0, 1).toUpperCase() || "?";
}

function localScreenshotFor(url) {
  const host = domainFromUrl(url).replace(/^www\./, "").toLowerCase();
  const safe = host.replace(/[^a-z0-9.-]/g, "_");
  return `./assets/screenshots/${safe}.jpg`;
}

function remoteScreenshotFor(url) {
  return `https://s.wordpress.com/mshots/v1/${encodeURIComponent(url)}?w=720&h=540`;
}

const inferenceRules = [
  {
    type: "AI",
    scenarios: ["生成素材", "写提示词", "整理信息"],
    keywords: ["ai", "gpt", "chatgpt", "openai", "claude", "generate", "generator", "prompt", "midjourney", "stable diffusion", "runway", "大脑"],
    purpose: "用 AI 生成内容、整理信息或辅助创意推演",
  },
  {
    type: "3D/动效",
    scenarios: ["建模", "产品展示", "3D 灵感"],
    keywords: ["3d", "model", "spline", "blend", "mesh", "scene", "render", "asset", "webgl", "shader", "motion", "animation", "animate", "lottie", "lottiefiles", "video"],
    purpose: "查找、制作或参考 3D、WebGL 与动效视觉",
  },
  {
    type: "字体",
    scenarios: ["找字体", "做网页", "品牌探索"],
    keywords: ["font", "typeface", "typography", "字體", "字体", "variable font"],
    purpose: "查找、预览和组合字体",
  },
  {
    type: "配色",
    scenarios: ["网页配色", "做海报", "品牌探索"],
    keywords: ["color", "palette", "gradient", "配色", "色彩"],
    purpose: "寻找配色方案和视觉情绪参考",
  },
  {
    type: "图标",
    scenarios: ["做工具栏", "设计系统", "找图标"],
    keywords: ["icon", "icons", "svg", "symbol", "图标"],
    purpose: "搜索和下载图标素材",
  },
  {
    type: "案例/参考",
    scenarios: ["找灵感", "做页面", "竞品参考"],
    keywords: ["ui", "ux", "interface", "screen", "app design", "case study", "inspiration", "gallery", "portfolio", "brand", "branding", "dribbble", "behance", "mobbin", "awwwards", "xiaohongshu", "x.com", "twitter", "小红书"],
    purpose: "浏览设计案例、品牌资料或视觉参考",
  },
  {
    type: "求职",
    scenarios: ["看薪资", "找机会", "准备面试"],
    keywords: ["job", "jobs", "career", "salary", "levels.fyi", "linkedin", "indeed", "greenhouse", "lever", "recruit", "interview", "薪资", "求职", "招聘", "面试"],
    purpose: "查看职位、薪资、招聘或面试相关信息",
  },
  {
    type: "交易",
    scenarios: ["看行情", "看订单簿", "做交易研究"],
    keywords: ["trdr", "trading", "trade", "trader", "orderbook", "order book", "bookmap", "chart", "ticker", "stock", "stocks", "market", "nasdaq", "nyse", "crypto", "bitcoin", "btc", "btcusdt", "eth", "forex", "invest", "finance", "美股", "股票", "交易", "行情", "订单簿", "盘口", "加密货币", "期权", "投资"],
    purpose: "查看行情、股票、美股或订单簿交易信息",
  },
  {
    type: "工具",
    scenarios: ["处理文件", "查资料", "建立流程"],
    keywords: ["tool", "tools", "app", "platform", "compressor", "converter", "markdown", "word", "docs", "documentation", "tutorial", "learn", "guide", "course", "github", "shipping"],
    purpose: "完成文件处理、资料查询或工作流辅助",
  },
];

function getAllTags() {
  return ["全部", ...CORE_TAXONOMY];
}

function normalizeSiteTaxonomy(site) {
  const rankText = [
    site.name,
    site.url,
    site.description,
    ...(site.scenarios || []),
    site.notes,
  ]
    .join(" ")
    .toLowerCase();
  const rankedNames = rankTaxonomy(rankText).map((item) => item.name);
  const explicit = [site.type, ...(site.tags || [])].map(normalizeCategory).filter(Boolean);
  const tags = unique([...explicit, ...rankedNames]).slice(0, 1);
  const finalTags = tags.length ? tags : ["工具"];

  return {
    ...site,
    type: finalTags[0],
    tags: finalTags,
  };
}

function rankTaxonomy(text) {
  return CATEGORY_RULES.map(([name, keywords]) => ({
    name,
    score:
      keywords.reduce((score, keyword) => score + (keywordMatches(text, keyword) ? 2 : 0), 0) +
      (keywordMatches(text, name) ? 3 : 0),
  }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || CORE_TAXONOMY.indexOf(a.name) - CORE_TAXONOMY.indexOf(b.name));
}

function keywordMatches(text, keyword) {
  const normalizedKeyword = String(keyword).trim().toLowerCase();
  if (!normalizedKeyword) return false;
  if (/[\u4e00-\u9fa5/]/.test(normalizedKeyword) || normalizedKeyword.includes(".")) {
    return text.includes(normalizedKeyword);
  }
  const escaped = normalizedKeyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, "i").test(text);
}

function normalizeCategory(value) {
  if (!value) return "";
  const text = String(value).trim();
  if (CORE_TAXONOMY.includes(text)) return text;
  if (LEGACY_CATEGORY_MAP.has(text)) return LEGACY_CATEGORY_MAP.get(text);
  return rankTaxonomy(text.toLowerCase())[0]?.name || "";
}

function matchesSite(site) {
  const query = state.query.trim().toLowerCase();
  const searchable = [
    site.name,
    site.url,
    site.description,
    site.type,
    site.notes,
    ...(site.tags || []),
    ...(site.scenarios || []),
  ]
    .join(" ")
    .toLowerCase();

  return (
    (!query || searchable.includes(query)) &&
    (state.selectedTag === "全部" || site.tags.includes(state.selectedTag)) &&
    (!state.favoritesOnly || site.favorite)
  );
}

function getFilteredSites() {
  const sites = state.sites.filter((site) => matchesSite(site) && !state.pendingDeleteIds.has(site.id));
  return sites.sort((a, b) => {
    if (state.sort === "name") return a.name.localeCompare(b.name, "zh-CN");
    if (state.sort === "favorite") return Number(b.favorite) - Number(a.favorite) || b.createdAt - a.createdAt;
    return b.createdAt - a.createdAt;
  });
}

function renderChips(container, values, activeValue, onSelect) {
  container.replaceChildren(
    ...values.map((value) => {
      const button = document.createElement("button");
      button.className = `chip${value === activeValue ? " active" : ""}`;
      button.type = "button";
      button.textContent = value;
      button.addEventListener("click", () => onSelect(value));
      return button;
    }),
  );
}

function renderFilters() {
  renderChips(elements.tagFilters, getAllTags(), state.selectedTag, (value) => {
    state.selectedTag = value;
    render();
  });
}

function renderCards(sites) {
  elements.cards.replaceChildren(
    ...sites.map((site) => {
      const card = document.createElement("article");
      card.className = `site-card${state.deleteMode ? " is-delete-mode" : ""}`;
      card.dataset.id = site.id;
      card.innerHTML = `
        ${
          state.deleteMode
            ? `<button class="delete-card-button" type="button" title="删除 ${escapeAttribute(site.name)}" aria-label="删除 ${escapeAttribute(site.name)}">×</button>`
            : ""
        }
        <div class="card-top">
          <div class="site-id">
            <span class="favicon-wrap" data-letter="${escapeAttribute(faviconLetterFor(site))}">
              <img class="favicon" src="${faviconFor(site.url)}" data-fallback="${faviconFallbackFor(site.url)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="if(this.dataset.fallback){this.src=this.dataset.fallback;this.removeAttribute('data-fallback');}else{this.style.display='none';}" />
            </span>
            <div>
              <h3 class="site-title">${escapeHtml(site.name)}</h3>
              <div class="site-url">${escapeHtml(domainFromUrl(site.url))}</div>
            </div>
          </div>
          <button class="icon-button favorite-action ${site.favorite ? "is-active" : ""}" type="button" title="收藏" aria-label="收藏">
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <path d="m12 3 2.83 5.73 6.32.92-4.58 4.46 1.08 6.29L12 17.43 6.35 20.4l1.08-6.29-4.58-4.46 6.32-.92L12 3Z" />
            </svg>
          </button>
        </div>
        <p class="description">${escapeHtml(site.description || "还没有描述。")}</p>
        <div class="meta-row">
          ${(site.tags || []).map((tag, index) => `<span class="tag ${index === 0 ? "type-tag" : ""}">${escapeHtml(tag)}</span>`).join("")}
        </div>
        <div class="site-screenshot" aria-hidden="true">
          <img src="${escapeAttribute(localScreenshotFor(site.url))}" data-fallback="${escapeAttribute(remoteScreenshotFor(site.url))}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="if(this.dataset.fallback){this.src=this.dataset.fallback;this.removeAttribute('data-fallback');}else{this.parentElement.classList.add('screenshot-failed');}" />
        </div>
        <div class="card-actions">
          <a class="secondary-button card-open" href="${escapeAttribute(site.url)}" target="_blank" rel="noreferrer">
            打开网站
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <path d="M7 17 17 7" />
              <path d="M7 7h10v10" />
            </svg>
          </a>
          <button class="text-button edit-action" type="button">编辑</button>
        </div>
      `;

      card.querySelector(".favorite-action").addEventListener("click", () => toggleFavorite(site.id));
      card.querySelector(".edit-action").addEventListener("click", () => openDialog(site));
      card.querySelector(".delete-card-button")?.addEventListener("click", () => markSiteForDeletion(site.id));
      return card;
    }),
  );
}

async function parseSiteFromUrl() {
  const url = normalizeUrl(elements.urlInput.value);
  if (!url) {
    showToast("先粘贴一个网址。");
    elements.urlInput.focus();
    return;
  }

  setParseState(true, "正在识别产品身份和核心用途...");
  try {
    const inferred = await getInferredSiteDetails(url);
    applyInferredDetails(inferred);
    const message = inferred.status === "verified"
      ? "已由 Gemini 结合网页内容和产品知识生成名称、用途和标签。"
      : `Gemini 未能完全确认：${inferred.reason || "请手动完善后保存。"}`;
    setParseState(false, message);
  } catch {
    setParseState(false, "Gemini 解析失败，请手动填写或稍后重试。");
  }
}

function setParseState(isLoading, message) {
  elements.aiParseButton.setAttribute("aria-busy", String(isLoading));
  elements.aiParseButton.textContent = isLoading ? "解析中..." : "AI 解析网址";
  elements.parseStatus.textContent = message;
}

async function getInferredSiteDetails(url) {
  const serverInferred = await getServerAnalyzedSiteDetails(url);
  if (serverInferred) return serverInferred;
  throw new Error("Gemini service did not return a usable result.");
}

async function getServerAnalyzedSites(sites) {
  try {
    const response = await apiFetch("/api/analyze-sites", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sites }),
    });
    if (!response.ok) return null;
    const data = await response.json();
    if (!Array.isArray(data.results)) return null;
    return new Map(data.results.map((item) => [item.id || normalizeUrl(item.url), item]));
  } catch {
    return null;
  }
}

async function getServerAnalyzedSite(site) {
  try {
    const response = await apiFetch("/api/analyze-site", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(site),
    });
    if (!response.ok) {
      throw new Error(`本地分析服务返回 ${response.status}`);
    }
    return await response.json();
  } catch (error) {
    throw new Error(error.message || "本地分析服务不可用");
  }
}

async function getServerAnalyzedSiteDetails(url) {
  try {
    const response = await apiFetch("/api/analyze-site", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
    });
    if (!response.ok) return null;
    const data = await response.json();
    const tag = normalizeCategory(data.tag || data.type) || "工具";
    if (!data.name && !data.description) return null;
    return {
      name: cleanTitle(data.name || titleFromDomain(domainFromUrl(url)), url),
      description: trimDescription(data.description || ""),
      type: tag,
      tags: [tag],
      scenarios: [],
      status: data.status === "verified" ? "verified" : "needs_review",
      reason: data.reason || "",
      source: data.source || "gemini",
      fromAI: Boolean((data.source || "").startsWith("gemini")),
    };
  } catch {
    return null;
  }
}

function apiFetch(path, options) {
  return fetch(`${API_BASE}${path}`, options);
}

async function ensureAnalyzerAvailable() {
  try {
    const healthResponse = await apiFetch("/api/health", { cache: "no-store" });
    if (!healthResponse.ok) throw new Error(`本地分析服务返回 ${healthResponse.status}`);
    return await healthResponse.json();
  } catch (error) {
    throw new Error(error.message || "本地分析服务未启动，请确认 node server.mjs 正在运行。");
  }
}

function applyInferredDetails(inferred) {
  elements.nameInput.value = inferred.name;
  elements.descriptionInput.value = inferred.description;
  elements.typeInput.value = inferred.type;
}

function inferSiteDetails(url, readerText) {
  const domain = domainFromUrl(url);
  const title = extractReaderTitle(readerText) || titleFromDomain(domain);
  const content = `${title} ${domain} ${readerText}`.toLowerCase();
  const forcedCategory = categoryOverrideFor(domain);
  const ranked = inferenceRules
    .map((rule) => ({
      ...rule,
      score: rule.keywords.reduce((score, keyword) => score + (keywordMatches(content, keyword) ? 1 : 0), 0),
    }))
    .sort((a, b) => b.score - a.score);
  const best = forcedCategory
    ? inferenceRules.find((rule) => rule.type === forcedCategory)
    : ranked[0].score > 0
      ? ranked[0]
      : fallbackRuleForDomain(domain);
  const extraTags = inferExtraTags(content);
  const tags = unique([best.type, ...extraTags].map(normalizeCategory).filter(Boolean)).slice(0, 1);
  const description = makeDescription(title, best, domain, readerText);

  return {
    name: cleanTitle(title, url),
    description,
    type: best.type,
    tags,
    scenarios: best.scenarios,
  };
}

function categoryOverrideFor() {
  return "";
}

function extractReaderTitle(readerText) {
  return readerText.match(/^Title:\s*(.+)$/im)?.[1]?.trim();
}

function titleFromDomain(domain) {
  return domain
    .replace(/^www\./, "")
    .split(".")[0]
    .split(/[-_]/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function cleanTitle(title, url = "") {
  const domain = url ? domainFromUrl(url).replace(/^www\./, "").toLowerCase() : "";
  const normalized = String(title || "")
    .replace(/^\(\d+\)\s*/, "")
    .replace(/\s+on\s+X:\s*.+$/i, " on X")
    .replace(/^首页$/i, "")
    .replace(/^home$/i, "")
    .replace(/\s*[|｜]\s*.+$/, "")
    .replace(/\s+[-–—]\s+.+$/, "")
    .replace(/:\s*.+$/, "")
    .replace(/\s*-\s*(Read More|Free|Private|No Signup).*$/i, "")
    .replace(/\b(BTCUSDT|ETHUSDT|BTCUSD|ETHUSD)\b.*$/i, "")
    .replace(/\s+/g, " ")
    .trim();

  return normalized || titleFromDomain(domain || "untitled");
}

function fallbackRuleForDomain(domain) {
  const text = domain.toLowerCase();
  return (
    inferenceRules.find((rule) => rule.keywords.some((keyword) => keywordMatches(text, keyword))) || {
      type: "工具",
      scenarios: ["找灵感", "做项目", "建立资料库"],
      purpose: "完成资料收集、内容处理或日常工作流辅助",
      score: 0,
    }
  );
}

function inferExtraTags(content) {
  const candidates = [
    ["案例/参考", ["design system", "component", "components", "brand", "branding", "logo"]],
    ["工具", ["frontend", "css", "html", "javascript", "react", "github"]],
    ["案例/参考", ["photo", "photography", "image library", "asset", "resource", "download"]],
    ["3D/动效", ["video", "film", "footage", "webgl", "shader"]],
  ];

  return candidates.filter(([, words]) => words.some((word) => keywordMatches(content, word))).map(([tag]) => tag);
}

function makeDescription(title, rule, domain, readerText = "") {
  const extracted = extractSiteSummary(readerText);
  if (extracted) return extracted;

  const name = cleanTitle(title, domain);
  const siteName = name && name !== "Untitled" ? name : domain.replace(/^www\./, "");
  const fallbacks = {
    AI: `${siteName} 的页面内容读取不完整，请用本地 AI 解析服务重新生成准确介绍。`,
    "3D/动效": `${siteName} 的页面内容读取不完整，请用本地 AI 解析服务重新生成准确介绍。`,
    字体: `${siteName} 的页面内容读取不完整，请用本地 AI 解析服务重新生成准确介绍。`,
    配色: `${siteName} 的页面内容读取不完整，请用本地 AI 解析服务重新生成准确介绍。`,
    图标: `${siteName} 的页面内容读取不完整，请用本地 AI 解析服务重新生成准确介绍。`,
    "案例/参考": `${siteName} 的页面内容读取不完整，请用本地 AI 解析服务重新生成准确介绍。`,
    求职: `${siteName} 的页面内容读取不完整，请用本地 AI 解析服务重新生成准确介绍。`,
    交易: `${siteName} 的页面内容读取不完整，请用本地 AI 解析服务重新生成准确介绍。`,
    工具: `${siteName} 的页面内容读取不完整，请用本地 AI 解析服务重新生成准确介绍。`,
  };
  return fallbacks[rule.type] || `${siteName} 的页面内容读取不完整，请用本地 AI 解析服务重新生成准确介绍。`;
}

function extractSiteSummary(readerText) {
  if (!readerText) return "";
  const body = readerText
    .replace(/^Title:.*$/gim, "")
    .replace(/^URL Source:.*$/gim, "")
    .replace(/^Markdown Content:\s*/gim, "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[#>*_`]+/g, " ")
    .replace(/\s+/g, " ");

  const candidates = body
    .split(/(?<=[。！？!?])\s*|(?<=\.)\s+(?=[A-Z])/)
    .map((line) => line.trim())
    .filter((line) => line.length >= 26 && line.length <= 150)
    .filter((line) => !/^https?:\/\//i.test(line))
    .filter((line) => !/^(Skip|Menu|Sign in|Log in|Subscribe|Cookie|Loading|Home|Search|Toggle|Navigation|Warning)/i.test(line))
    .filter((line) => !isPromotionalNoise(line))
    .filter((line) => /[一-龥a-zA-Z]/.test(line));

  const best = candidates.find((line) =>
    /(design|tool|create|compress|convert|salary|portfolio|interactive|font|icon|color|trading|order|行情|设计|工具|转换|压缩|薪资|案例|字体|图标|配色|交易)/i.test(line),
  ) || candidates[0];

  return best ? trimDescription(best) : "";
}

function isPromotionalNoise(value) {
  return /🔥|win\s*\$|winner|sign\s*up.+get\s*\$|get\s*\$\d+|usdt|airdrop reward|giveaway|limited time|login bonus|注册登录|登录有奖|抽奖|领券|优惠|限时/i.test(value);
}

function trimDescription(value) {
  const normalized = value.replace(/\s+/g, " ").replace(/[()（）[\]]/g, "").trim();
  return normalized.length > 96 ? `${normalized.slice(0, 96)}...` : normalized;
}

function isWeakDescription(value) {
  return !value || /具体任务型工具|处理文件|转换内容|补齐日常工作流|视觉参考入口|观察真实案例|页面组织方式|可复用的网站资源|继续解析官网信息|Designed by|https?:\/\/|www\.|ref=|All of the icons are free|free for both|non-commercial|commercial use|You can use this icon|privacy policy|terms of service/i.test(value);
}

function hasChineseText(value) {
  return /[一-龥]/.test(String(value || ""));
}

function standardizeSiteContent(site) {
  const readerSeed = [`Title: ${site.name || titleFromDomain(domainFromUrl(site.url))}`, site.url, site.notes || ""].join("\n");
  const inferred = inferSiteDetails(site.url, readerSeed);
  return normalizeSiteTaxonomy({
    ...site,
    name: inferred.name,
    description: inferred.description,
    type: inferred.type,
    tags: inferred.tags,
    scenarios: inferred.scenarios,
  });
}

function runOneTimeContentMigration() {
  if (localStorage.getItem(CONTENT_MIGRATION_KEY) === "done") return;
  state.sites = state.sites.map(standardizeSiteContent);
  localStorage.setItem(CONTENT_MIGRATION_KEY, "done");
}

function trimSentence(value) {
  const normalized = value.replace(/\[|\]|\(|\)/g, "").replace(/\s+/g, " ");
  return normalized.length > 110 ? `${normalized.slice(0, 110)}...` : normalized;
}

function extractMeaningfulSentence(readerText) {
  if (!readerText) return "";
  const body = readerText
    .replace(/^Title:.*$/gim, "")
    .replace(/^URL Source:.*$/gim, "")
    .replace(/^Markdown Content:\s*/gim, "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[#>*_`]+/g, " ")
    .replace(/\|/g, " ");

  const lines = body
    .split(/\n+/)
    .map((line) => line.trim())
    .filter((line) => line.length >= 24 && line.length <= 220)
    .filter((line) => !/^(Skip|Menu|Sign in|Log in|Subscribe|Cookie|Loading|Home|Search|Toggle|Navigation)\b/i.test(line))
    .filter((line) => /[一-龥a-zA-Z]/.test(line));

  for (const line of lines) {
    const composed = composeFromSentences(splitSentences(line));
    if (composed) return composed;
  }
  return "";
}

function splitSentences(text) {
  return text
    .split(/(?<=[。！？!?])\s*|(?<=\.)\s+(?=[A-Z])/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function composeFromSentences(sentences) {
  let out = "";
  for (const sentence of sentences) {
    if (sentence.length < 8) continue;
    const next = out ? `${out} ${sentence}` : sentence;
    if (next.length > 140) break;
    out = next;
    if (countSentences(out) >= 2) break;
  }
  if (!out) return "";
  if (!/[。！？.!?]$/.test(out)) out += "。";
  return out;
}

function countSentences(text) {
  return (text.match(/[。！？.!?]/g) || []).length;
}

function renderTitle(count) {
  if (state.favoritesOnly) {
    elements.resultTitle.textContent = `收藏资源 (${count})`;
  } else if (state.query || state.selectedTag !== "全部") {
    elements.resultTitle.textContent = `筛选结果 (${count})`;
  } else {
    elements.resultTitle.textContent = "全部资源";
  }
}

function render() {
  const filtered = getFilteredSites();
  elements.totalCount.textContent = state.sites.length;
  elements.favoriteCount.textContent = state.sites.filter((site) => site.favorite).length;
  elements.toggleFavoritesButton.classList.toggle("is-active", state.favoritesOnly);
  elements.deleteModeButton.textContent = state.deleteMode ? "取消" : "删除";
  elements.saveDeleteButton.hidden = !state.deleteMode;
  elements.addButton.hidden = state.deleteMode;
  renderTitle(filtered.length);
  renderFilters();
  renderCards(filtered);
  elements.emptyState.hidden = filtered.length > 0;
}

function showModeChooser() {
  elements.modeChooser.hidden = false;
  elements.manualPanel.hidden = true;
  elements.bookmarkPanel.hidden = true;
  elements.dialogTitle.textContent = "添加网站";
}

function showManualPanel({ isEditing = false } = {}) {
  elements.modeChooser.hidden = true;
  elements.manualPanel.hidden = false;
  elements.bookmarkPanel.hidden = true;
  elements.dialogTitle.textContent = isEditing ? "编辑网站" : "手动添加";
  elements.backToModesButton.hidden = isEditing;
  elements.deleteButton.hidden = !isEditing;
  elements.urlInput.focus();
}

function showBookmarkPanel() {
  elements.modeChooser.hidden = true;
  elements.manualPanel.hidden = true;
  elements.bookmarkPanel.hidden = false;
  elements.dialogTitle.textContent = "导入书签 JSON";
  elements.bookmarkImportStatus.textContent = "选择浏览器导出的 JSON 书签文件，然后点击继续导入。";
}

function openDialog(site) {
  const isEditing = Boolean(site);
  elements.form.reset();
  elements.editingId.value = site?.id || "";
  elements.nameInput.value = site?.name || "";
  elements.urlInput.value = site?.url || "";
  elements.descriptionInput.value = site?.description || "";
  elements.typeInput.value = site?.type || "工具";
  elements.bookmarkImportInput.value = "";
  setParseState(false, "粘贴网址后自动补全名称、用途和标签；也可以直接保存。");
  if (isEditing) {
    showManualPanel({ isEditing: true });
  } else {
    showModeChooser();
  }
  elements.dialog.showModal();
}

function closeDialog() {
  elements.dialog.close();
}

async function buildRegenerationPreview(mode) {
  const preview = [];
  const targetSites = mode === "blank"
    ? state.sites.filter((site) => !site.description || !site.description.trim())
    : state.sites;
  for (const site of targetSites) {
    preview.push(makePendingPreviewItem(site));
  }
  return preview;
}

function makePendingPreviewItem(site) {
  return {
    before: site,
    after: normalizeSiteTaxonomy({ ...site, description: "" }),
    source: "gemini-pending",
    status: "needs",
    issues: ["等待 Gemini 处理"],
  };
}

function previewItemFromServer(site, serverItem) {
  const tag = normalizeCategory(serverItem?.tag || serverItem?.type) || site.type || "工具";
  const acceptedDescription = serverItem?.status === "verified" ? serverItem?.description || "" : "";
  const next = normalizeSiteTaxonomy({
    ...site,
    name: cleanTitle(serverItem?.name || site.name, site.url),
    description: acceptedDescription,
    type: tag,
    tags: [tag],
    scenarios: [],
  });
  const localIssues = getPreviewIssues(next);
  const serverIssues = Array.isArray(serverItem?.issues) ? serverItem.issues.filter(Boolean) : [];
  const source = serverItem?.source || "gemini-missing";
  const canVerify = serverItem?.status === "verified" && !localIssues.length;
  return {
    before: site,
    after: next,
    source,
    status: canVerify ? "verified" : "needs",
    issues: canVerify
      ? []
      : unique([
        serverItem?.reason || "",
        ...serverIssues,
        ...localIssues,
      ].filter(Boolean)),
  };
}

// 并发工作池：同时跑 ANALYZE_CONCURRENCY 条，完成一条立即补下一条。
// 相比原来的逐条串行，整体耗时约缩短到 1/并发数，且任何一条卡住不再阻塞其余。
async function hydrateRegenerationPreview() {
  const total = state.regenerationPreview.length;
  if (!total) return;
  let nextIndex = 0;
  let completed = 0;

  async function worker() {
    while (!state.regenerationCancelled) {
      const index = nextIndex;
      nextIndex += 1;
      if (index >= total) break;
      const item = state.regenerationPreview[index];
      if (!item) continue;

      const serverItem = await getServerAnalyzedSite(item.before);
      if (state.regenerationCancelled) break;

      state.regenerationPreview[index] = previewItemFromServer(item.before, serverItem);
      completed += 1;
      setRegenerationRunStatus(`AI 正在并发核验 ${completed}/${total}`, "running");

      const savedCount = autoSaveVerifiedPreviewItems();
      if (savedCount) {
        setRegenerationRunStatus(`已自动入库 ${savedCount} 条已核验（${completed}/${total}）`, "saved");
      }
      renderRegenerationPreview();
    }
  }

  const poolSize = Math.min(ANALYZE_CONCURRENCY, total);
  await Promise.all(Array.from({ length: poolSize }, () => worker()));
}

function autoSaveVerifiedPreviewItems(force = false) {
  const candidates = state.regenerationPreview.filter((item) => (
    item.status === "verified" &&
    item.before?.id &&
    !state.regenerationAutoSavedIds.has(item.before.id)
  ));
  if (!force && candidates.length < VERIFIED_AUTO_SAVE_BATCH_SIZE) return 0;
  if (!candidates.length) return 0;

  const updates = new Map(candidates.map((item) => [item.before.id, item.after]));
  state.sites = state.sites.map((site) => updates.get(site.id) || site);
  candidates.forEach((item) => state.regenerationAutoSavedIds.add(item.before.id));
  persist();
  render();
  return candidates.length;
}

function setRegenerationRunStatus(label, tone = "idle") {
  state.regenerationRunStatus = { label, tone };
  if (!elements.regenerateRunStatus) return;
  elements.regenerateRunStatus.textContent = label;
  elements.regenerateRunStatus.className = `run-status ${tone}`;
}

function markPreviewAnalyzerUnavailable(message) {
  state.regenerationPreview = state.regenerationPreview.map((item) => ({
    ...item,
    source: item.status === "verified" ? item.source : "analyzer-unavailable",
    status: item.status === "verified" ? "verified" : "needs",
    issues: item.status === "verified" ? item.issues : [message],
    after: item.status === "verified" ? item.after : normalizeSiteTaxonomy({ ...item.after, description: "" }),
  }));
}

function getPreviewIssues(after) {
  const issues = [];
  if (!after.name || after.name.length < 2) issues.push("缺少名称");
  if (after.description) {
    if (after.description.length < 18) issues.push("介绍过短");
    if (!hasChineseText(after.description)) issues.push("需要中文介绍");
    if (isWeakDescription(after.description)) issues.push("介绍仍然模板化");
  }
  if (!after.tags?.length || !normalizeCategory(after.tags[0])) issues.push("缺少标签");
  return issues;
}

function assessManualPreviewItem(after) {
  const issues = getPreviewIssues(after);
  return {
    status: issues.length ? "needs" : "verified",
    issues,
  };
}

async function openRegenerationPreview() {
  state.sites = loadSites().map(normalizeSiteTaxonomy);
  if (!state.sites.length) {
    showToast("还没有任何网站。");
    return;
  }
  elements.regenerateDialog.showModal();
  showBatchModeChooser();
}

function showBatchModeChooser() {
  elements.batchModeChooser.hidden = false;
  elements.batchPreviewPanel.hidden = true;
  elements.regenerateDialogTitle.textContent = "批量描述";
}

async function startBatchRegeneration(mode) {
  elements.batchModeChooser.hidden = true;
  elements.batchPreviewPanel.hidden = false;
  elements.regenerateDialogTitle.textContent = mode === "blank" ? "批量描述：只针对空白卡片" : "批量描述：从头生成";

  elements.regeneratePreviewList.replaceChildren();
  state.regenerationPreviewTab = "needs";
  state.regenerationAutoSavedIds = new Set();
  state.regenerationCancelled = false;
  setRegenerationRunStatus("正在连接后端", "running");
  elements.applyRegenerateButton.disabled = true;

  state.regenerationPreview = await buildRegenerationPreview(mode);

  if (!state.regenerationPreview.length) {
    showToast(mode === "blank" ? "所有网址卡片均已有描述，无须生成。" : "没有符合条件的网址卡片。");
  }

  renderRegenerationPreview();
  try {
    const health = await ensureAnalyzerAvailable();
    const providerText = (health.providers || []).map((provider) => provider.label).join(" / ");
    setRegenerationRunStatus(`已连接 ${providerText || "AI"}`, "running");
    await hydrateRegenerationPreview();

    if (state.regenerationCancelled) return;

    const tailSavedCount = autoSaveVerifiedPreviewItems(true);
    if (tailSavedCount) {
      setRegenerationRunStatus(`尾批已入库 ${tailSavedCount} 条`, "saved");
    } else {
      setRegenerationRunStatus("核验完成", "saved");
    }
    if (!state.regenerationPreview.some((item) => item.status === "needs")) {
      state.regenerationPreviewTab = "verified";
    }
  } catch (error) {
    if (state.regenerationCancelled) return;
    const message = error.message || "重新生成时出错。";
    const savedCount = autoSaveVerifiedPreviewItems(true);
    markPreviewAnalyzerUnavailable(message);
    setRegenerationRunStatus(savedCount ? `已保存 ${savedCount} 条，后端中断` : "后端中断", "error");
    showToast(message);
  } finally {
    if (!state.regenerationCancelled) {
      renderRegenerationPreview();
      elements.applyRegenerateButton.disabled = false;
    }
  }
}

function renderRegenerationPreview() {
  const needsCount = state.regenerationPreview.filter((item) => item.status === "needs").length;
  const verifiedCount = state.regenerationPreview.length - needsCount;
  elements.previewNeedsTab.textContent = `待完善 ${needsCount}`;
  elements.previewVerifiedTab.textContent = `已核验 ${verifiedCount}`;
  elements.previewNeedsTab.classList.toggle("active", state.regenerationPreviewTab === "needs");
  elements.previewVerifiedTab.classList.toggle("active", state.regenerationPreviewTab === "verified");
  elements.regeneratePreviewStatus.textContent = `${verifiedCount} 条已核验，${needsCount} 条待完善`;
  setRegenerationRunStatus(state.regenerationRunStatus.label, state.regenerationRunStatus.tone);
  const visibleItems = state.regenerationPreview
    .map((item, index) => ({ ...item, index }))
    .filter((item) => item.status === state.regenerationPreviewTab);
  if (!visibleItems.length) {
    const empty = document.createElement("div");
    empty.className = "preview-empty";
    empty.textContent = state.regenerationPreviewTab === "needs" ? "没有待完善条目。" : "还没有已核验条目。";
    elements.regeneratePreviewList.replaceChildren(empty);
    return;
  }
  elements.regeneratePreviewList.replaceChildren(
    ...visibleItems.map(({ before, after, issues, status, source, index }) => {
      const item = document.createElement("article");
      item.className = `preview-item ${status === "needs" ? "needs-review" : "verified-review"}`;
      item.dataset.index = index;
      item.innerHTML = `
        <div class="preview-before">
          <span>当前</span>
          <strong>${escapeHtml(before.name)}</strong>
          <small>${escapeHtml((before.tags || [before.type]).join(", "))}</small>
          <div class="preview-status">
            <em>${escapeHtml(status === "needs" ? "待完善" : "已核验")}</em>
            ${issues.map((issue) => `<em>${escapeHtml(issue)}</em>`).join("")}
            <em>${escapeHtml(sourceLabel(source))}</em>
          </div>
        </div>
        <div class="preview-after">
          <span>更新后</span>
          <div class="preview-editor">
            <input class="preview-name-input" value="${escapeAttribute(after.name)}" aria-label="网站名称" />
            <select class="preview-tag-input" aria-label="标签">
              ${CORE_TAXONOMY.map((tag) => `<option value="${escapeAttribute(tag)}" ${tag === after.tags[0] ? "selected" : ""}>${escapeHtml(tag)}</option>`).join("")}
            </select>
            <textarea class="preview-description-input" aria-label="一句话介绍">${escapeHtml(after.description)}</textarea>
            <button class="text-button preview-voice-button" type="button">语音补充</button>
          </div>
        </div>
      `;
      item.querySelector(".preview-name-input").addEventListener("change", (event) => updatePreviewItem(index, { name: event.target.value }));
      item.querySelector(".preview-tag-input").addEventListener("change", (event) => updatePreviewItem(index, { tag: event.target.value }));
      item.querySelector(".preview-description-input").addEventListener("change", (event) => updatePreviewItem(index, { description: event.target.value }));
      item.querySelector(".preview-voice-button").addEventListener("click", () => startPreviewVoiceInput(index));
      return item;
    }),
  );
}

function sourceLabel(source) {
  if (source === "gemini-verified") return "Gemini 已核验";
  if (source === "gemini-needs-review") return "Gemini 待确认";
  if (source === "claude-verified") return "Claude 已核验";
  if (source === "claude-needs-review") return "Claude 待确认";
  if (source === "codex-verified") return "Codex 已核验";
  if (source === "codex-needs-review") return "Codex 待确认";
  if (source === "gemini-failed") return "Gemini 失败";
  if (source === "provider-failed") return "模型失败";
  if (source === "gemini-missing") return "未返回";
  if (source === "gemini-pending") return "处理中";
  if (source === "analyzer-unavailable") return "服务未启动";
  if (source === "manual-review") return "人工修改";
  return "Gemini";
}

function updatePreviewItem(index, patch) {
  const item = state.regenerationPreview[index];
  if (!item) return;
  const nextTag = patch.tag ? normalizeCategory(patch.tag) || patch.tag : item.after.tags[0];
  const after = normalizeSiteTaxonomy({
    ...item.after,
    name: patch.name ?? item.after.name,
    description: patch.description ?? item.after.description,
    type: nextTag,
    tags: [nextTag],
  });
  state.regenerationPreview[index] = {
    ...item,
    after,
    source: "manual-review",
    ...assessManualPreviewItem(after),
  };
  renderRegenerationPreview();
}

function startPreviewVoiceInput(index) {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    showToast("当前浏览器不支持语音识别。");
    return;
  }
  const recognition = new SpeechRecognition();
  recognition.lang = "zh-CN";
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;
  recognition.onresult = (event) => {
    const text = event.results?.[0]?.[0]?.transcript?.trim();
    if (!text) return;
    const current = state.regenerationPreview[index]?.after.description || "";
    updatePreviewItem(index, { description: current ? `${current} ${text}` : text });
  };
  recognition.onerror = () => showToast("语音识别失败，可以直接手动编辑。");
  recognition.start();
  showToast("正在听，请说出你想补充的一句话。");
}

function closeRegenerationPreview() {
  state.regenerationCancelled = true;
  elements.regenerateDialog.close();
}

function applyRegenerationPreview() {
  if (!state.regenerationPreview.length) {
    closeRegenerationPreview();
    return;
  }
  const needsCount = state.regenerationPreview.filter((item) => item.status === "needs").length;
  if (needsCount) {
    state.regenerationPreviewTab = "needs";
    renderRegenerationPreview();
    showToast(`还有 ${needsCount} 条待完善；已核验条目会分批自动入库。`);
    return;
  }
  const updates = new Map(state.regenerationPreview.map((item) => [item.before.id, item.after]));
  state.sites = state.sites.map((site) => updates.get(site.id) || site);
  state.regenerationPreview = [];
  persist();
  render();
  closeRegenerationPreview();
  showToast("已应用重新生成结果。");
}

async function saveFromForm(event) {
  event.preventDefault();
  const id = elements.editingId.value;
  const existing = state.sites.find((site) => site.id === id);
  const url = normalizeUrl(elements.urlInput.value);
  if (!url) {
    showToast("请先填写网站地址。");
    elements.urlInput.focus();
    return;
  }

  let inferred = null;
  const needsInference = !elements.nameInput.value.trim();

  if (needsInference) {
    setParseState(true, "正在自动生成网站信息...");
    try {
      inferred = await getInferredSiteDetails(url);
      setParseState(false, inferred.status === "verified" ? "已由 Gemini 自动补全缺失信息。" : "Gemini 未完全确认，已保留可用字段。");
    } catch {
      setParseState(false, "Gemini 暂时不可用，已先保存基础网址信息。");
    }
  }

  const nextSite = {
    id: id || crypto.randomUUID(),
    name: elements.nameInput.value.trim() || inferred?.name || titleFromDomain(domainFromUrl(url)),
    url,
    description: elements.descriptionInput.value.trim() || inferred?.description || "",
    type: elements.typeInput.value || inferred?.type || "工具",
    tags: [elements.typeInput.value || inferred?.type || "工具"],
    scenarios: [],
    notes: existing?.notes || "",
    favorite: existing?.favorite || false,
    createdAt: existing?.createdAt || Date.now(),
  };
  const normalizedSite = normalizeSiteTaxonomy(nextSite);
  const movedOutOfActiveTag =
    existing &&
    state.selectedTag !== "全部" &&
    !normalizedSite.tags.includes(state.selectedTag);

  const scrollY = window.scrollY;
  if (existing) {
    state.sites = state.sites.map((site) => (site.id === id ? normalizedSite : site));
    if (movedOutOfActiveTag) {
      state.selectedTag = normalizedSite.tags[0] || "全部";
      showToast(`已更新网站，并切到「${state.selectedTag}」。`);
    } else {
      showToast("已更新网站。");
    }
  } else {
    state.sites = [normalizedSite, ...state.sites];
    showToast("已添加到灵感库。");
  }

  persist();
  closeDialog();
  render();

  if (existing) {
    window.scrollTo({ top: scrollY });
    focusCard(normalizedSite.id);
  }
}

function focusCard(id) {
  requestAnimationFrame(() => {
    const cards = elements.cards.querySelectorAll(".site-card");
    const target = [...cards].find((card) => card.dataset.id === id);
    if (!target) return;
    const rect = target.getBoundingClientRect();
    const inView = rect.top >= 0 && rect.bottom <= window.innerHeight;
    if (!inView) {
      target.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    target.classList.add("just-edited");
    setTimeout(() => target.classList.remove("just-edited"), 1400);
  });
}

async function importBookmarks(file) {
  if (!file) return false;

  try {
    const parsed = JSON.parse(await file.text());
    const bookmarks = collectBookmarks(parsed);
    if (!bookmarks.length) {
      showToast("没有在 JSON 中找到可用书签。");
      return false;
    }

    const existingUrls = new Set(state.sites.map((site) => normalizeUrl(site.url)));
    const importedSites = bookmarks
      .map((bookmark) => bookmarkToSite(bookmark))
      .filter((site) => {
        if (!site.url || existingUrls.has(site.url)) return false;
        existingUrls.add(site.url);
        return true;
      });

    if (!importedSites.length) {
      showToast("书签已存在，没有新增资源。");
      return false;
    }

    state.sites = [...importedSites, ...state.sites];
    persist();
    render();
    showToast(`已导入 ${importedSites.length} 个书签。`);
    return true;
  } catch {
    showToast("导入失败，请确认是浏览器导出的 JSON 书签。");
    return false;
  }
}

function handleBookmarkFileChange(event) {
  const file = event.target.files?.[0];
  elements.bookmarkImportStatus.textContent = file
    ? `已选择：${file.name}。点击继续导入。`
    : "选择浏览器导出的 JSON 书签文件，然后点击继续导入。";
}

async function continueBookmarkImport() {
  const file = elements.bookmarkImportInput.files?.[0];
  if (!file) {
    showToast("请先选择书签 JSON 文件。");
    return;
  }

  elements.bookmarkContinueButton.setAttribute("aria-busy", "true");
  elements.bookmarkContinueButton.textContent = "导入中...";
  const imported = await importBookmarks(file);
  elements.bookmarkContinueButton.setAttribute("aria-busy", "false");
  elements.bookmarkContinueButton.textContent = "继续导入";
  if (imported) {
    elements.bookmarkImportInput.value = "";
    closeDialog();
  }
}

function collectBookmarks(node, folderPath = []) {
  if (!node) return [];

  if (Array.isArray(node)) {
    return node.flatMap((item) => collectBookmarks(item, folderPath));
  }

  if (typeof node !== "object") {
    return [];
  }

  const title = node.title || node.name || node.label || "";
  const url = node.url || node.uri || node.href || "";
  const type = String(node.type || "").toLowerCase();
  const looksLikeBookmark = url && /^https?:\/\//i.test(url);
  const currentPath = title && !looksLikeBookmark && type !== "url" ? [...folderPath, title] : folderPath;
  const ownBookmark = looksLikeBookmark ? [{ title: String(title || titleFromDomain(domainFromUrl(url))), url: normalizeUrl(url), folderPath }] : [];

  const childKeys = ["children", "items", "bookmarks"];
  const childBookmarks = childKeys.flatMap((key) => collectBookmarks(node[key], currentPath));
  const rootBookmarks = node.roots ? collectBookmarks(Object.values(node.roots), folderPath) : [];

  return [...ownBookmark, ...childBookmarks, ...rootBookmarks];
}

function bookmarkToSite(bookmark) {
  const folderTags = bookmark.folderPath
    .slice(-2)
    .map((item) => item.trim())
    .filter((item) => item && !["书签栏", "Bookmarks Bar", "Other Bookmarks", "Mobile Bookmarks"].includes(item))
    .map(normalizeCategory)
    .filter(Boolean);

  return normalizeSiteTaxonomy({
    id: crypto.randomUUID(),
    name: cleanTitle(bookmark.title || titleFromDomain(domainFromUrl(bookmark.url)), bookmark.url),
    url: bookmark.url,
    description: "",
    type: folderTags[0] || "工具",
    tags: [folderTags[0] || "工具"],
    scenarios: [],
    notes: "",
    favorite: false,
    createdAt: Date.now(),
  });
}

function deleteCurrentSite() {
  const id = elements.editingId.value;
  if (!id) return;
  state.sites = state.sites.filter((site) => site.id !== id);
  persist();
  closeDialog();
  render();
  showToast("已删除网站。");
}

function toggleFavorite(id) {
  state.sites = state.sites.map((site) => (site.id === id ? { ...site, favorite: !site.favorite } : site));
  persist();
  render();
}

function toggleDeleteMode() {
  state.deleteMode = !state.deleteMode;
  state.pendingDeleteIds.clear();
  render();
  showToast(state.deleteMode ? "已进入删除模式，点击卡片右上角 X 选择删除。" : "已取消删除模式。");
}

function markSiteForDeletion(id) {
  state.pendingDeleteIds.add(id);
  render();
}

function savePendingDeletions() {
  const count = state.pendingDeleteIds.size;
  state.sites = state.sites.filter((site) => !state.pendingDeleteIds.has(site.id));
  state.pendingDeleteIds.clear();
  state.deleteMode = false;
  persist();
  render();
  showToast(count ? `已删除 ${count} 个网站。` : "没有选择要删除的网站。");
}

function clearFilters() {
  state.query = "";
  state.selectedTag = "全部";
  state.favoritesOnly = false;
  elements.searchInput.value = "";
  render();
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add("show");
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => elements.toast.classList.remove("show"), 2200);
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function escapeAttribute(value) {
  return escapeHtml(value);
}

elements.searchInput.addEventListener("input", (event) => {
  state.query = event.target.value;
  render();
});

elements.sortSelect.addEventListener("change", (event) => {
  state.sort = event.target.value;
  render();
});

elements.toggleFavoritesButton.addEventListener("click", () => {
  state.favoritesOnly = !state.favoritesOnly;
  render();
});

elements.aiFillButton.addEventListener("click", openRegenerationPreview);
elements.closeRegenerateDialogButton.addEventListener("click", closeRegenerationPreview);
elements.cancelRegenerateButton.addEventListener("click", closeRegenerationPreview);
elements.applyRegenerateButton.addEventListener("click", applyRegenerationPreview);
elements.batchAllModeButton.addEventListener("click", () => startBatchRegeneration("all"));
elements.batchBlankModeButton.addEventListener("click", () => startBatchRegeneration("blank"));
elements.backToBatchChooserButton.addEventListener("click", () => {
  state.regenerationCancelled = true;
  showBatchModeChooser();
});
elements.previewNeedsTab.addEventListener("click", () => {
  state.regenerationPreviewTab = "needs";
  renderRegenerationPreview();
});
elements.previewVerifiedTab.addEventListener("click", () => {
  state.regenerationPreviewTab = "verified";
  renderRegenerationPreview();
});
elements.deleteModeButton.addEventListener("click", toggleDeleteMode);
elements.saveDeleteButton.addEventListener("click", savePendingDeletions);
elements.clearFiltersButton.addEventListener("click", clearFilters);
elements.addButton.addEventListener("click", () => openDialog());
elements.emptyAddButton.addEventListener("click", () => openDialog());
elements.closeDialogButton.addEventListener("click", closeDialog);
elements.cancelButton.addEventListener("click", closeDialog);
elements.bookmarkCancelButton.addEventListener("click", closeDialog);
elements.manualModeButton.addEventListener("click", () => showManualPanel());
elements.bookmarkModeButton.addEventListener("click", showBookmarkPanel);
elements.backToModesButton.addEventListener("click", showModeChooser);
elements.bookmarkBackButton.addEventListener("click", showModeChooser);
elements.form.addEventListener("submit", saveFromForm);
elements.deleteButton.addEventListener("click", deleteCurrentSite);
elements.aiParseButton.addEventListener("click", parseSiteFromUrl);
elements.bookmarkImportInput.addEventListener("change", handleBookmarkFileChange);
elements.bookmarkContinueButton.addEventListener("click", continueBookmarkImport);
elements.exportButton.addEventListener("click", exportSites);
elements.gitHubSaveButton.addEventListener("click", saveToGitHub);
bootstrapSites();
