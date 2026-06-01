#!/usr/bin/env node
import { execFile } from "node:child_process";
import { createReadStream, existsSync, readFileSync, statSync, unlinkSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";

const ROOT = resolve(fileURLToPath(new URL(".", import.meta.url)));
const PORT = Number(process.env.PORT || 4173);
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3-pro-preview";
const CLAUDE_MODEL = process.env.CLAUDE_MODEL || "";
const CODEX_MODEL = process.env.CODEX_MODEL || "gpt-5.4-mini";
const ALLOWED_TAGS = ["AI", "3D/动效", "字体", "配色", "图标", "案例/参考", "求职", "交易", "工具"];
const PROVIDERS = [
  { id: "gemini", label: "Gemini", model: GEMINI_MODEL },
  { id: "claude", label: "Claude", model: CLAUDE_MODEL, displayModel: CLAUDE_MODEL || "Claude Code current model" },
  { id: "codex", label: "Codex", model: CODEX_MODEL },
];

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".otf": "font/otf",
  ".pdf": "application/pdf",
};

createServer(async (request, response) => {
  try {
    if (request.method === "POST" && request.url === "/api/analyze-site") {
      await handleAnalyzeSite(request, response);
      return;
    }
    if (request.method === "POST" && request.url === "/api/analyze-sites") {
      await handleAnalyzeSites(request, response);
      return;
    }
    if (request.method === "GET" && request.url === "/api/health") {
      sendJson(response, 200, {
        ok: true,
        providers: PROVIDERS.map((provider) => ({
          provider: provider.id,
          label: provider.label,
          model: provider.displayModel || provider.model,
        })),
      });
      return;
    }
    if (request.method === "GET" && request.url === "/api/model-check") {
      await handleModelCheck(response);
      return;
    }
    serveStatic(request, response);
  } catch (error) {
    sendJson(response, 500, { error: error.message || "Internal server error" });
  }
}).listen(PORT, () => {
  console.log(`Collection app running at http://127.0.0.1:${PORT}`);
  console.log(`Analyzer providers: ${PROVIDERS.map((provider) => `${provider.label}=${provider.displayModel || provider.model}`).join(", ")}`);
});

async function handleAnalyzeSite(request, response) {
  const body = await readJsonBody(request);
  const site = {
    id: body.id || "",
    name: body.name || "",
    url: normalizeUrl(body.url || ""),
    description: body.description || "",
  };
  if (!site.url) {
    sendJson(response, 400, { error: "Missing url" });
    return;
  }

  sendJson(response, 200, await analyzeSite(site));
}

async function handleAnalyzeSites(request, response) {
  const body = await readJsonBody(request);
  const sites = Array.isArray(body.sites) ? body.sites : [];
  const results = [];

  for (const site of sites) {
    const normalized = {
      id: site.id || "",
      name: site.name || "",
      url: normalizeUrl(site.url || ""),
      description: site.description || "",
    };
    if (!normalized.url) continue;
    results.push(await analyzeSite(normalized));
  }

  sendJson(response, 200, { model: GEMINI_MODEL, results });
}

async function handleModelCheck(response) {
  const checks = [];
  let firstAvailable = null;
  for (const provider of PROVIDERS) {
    const check = await checkProvider(provider);
    checks.push(check);
    if (!firstAvailable && check.ok) firstAvailable = check;
  }
  if (firstAvailable) {
    sendJson(response, 200, {
      ok: true,
      provider: firstAvailable.provider,
      model: firstAvailable.model,
      checks,
    });
    return;
  }
  sendJson(response, 503, {
    ok: false,
    reason: checks.map((check) => `${check.label}: ${check.reason || "不可用"}`).join("；"),
    checks,
  });
}

async function checkProvider(provider) {
  try {
    const raw = await execProvider(provider, "只输出严格 JSON：{\"ok\":true}", 25000);
    const parsed = parseGeminiJson(raw);
    return {
      ok: parsed?.ok === true,
      provider: provider.id,
      label: provider.label,
      model: provider.displayModel || provider.model,
      reason: parsed?.ok === true ? "" : "模型未返回 ok=true",
    };
  } catch (error) {
    return {
      ok: false,
      provider: provider.id,
      label: provider.label,
      model: provider.displayModel || provider.model,
      reason: compactError(error),
    };
  }
}

async function analyzeSite(site) {
  const homepage = homepageFromUrl(site.url);
  const [pageText, homepageText] = await Promise.all([
    readPageText(site.url),
    homepage === site.url ? Promise.resolve("") : readPageText(homepage),
  ]);

  try {
    return await analyzeWithProviders(site, pageText, homepageText);
  } catch (error) {
    return needsReviewResult(site, compactError(error));
  }
}

async function analyzeWithProviders(site, pageText, homepageText) {
  const prompt = buildAnalyzePrompt(site, pageText, homepageText);
  const failures = [];
  for (const provider of PROVIDERS) {
    try {
      const raw = await execProvider(provider, prompt, 60000);
      const parsed = parseGeminiJson(raw);
      return normalizeModelResult(site, parsed, provider);
    } catch (error) {
      failures.push(`${provider.label} ${provider.model}: ${compactError(error)}`);
    }
  }
  throw new Error(`所有模型均不可用：${failures.join("；")}`);
}

function execProvider(provider, prompt, timeout) {
  if (provider.id === "gemini") {
    return execFileText(
      "gemini",
      ["--model", provider.model, "--prompt", prompt, "--output-format", "text"],
      timeout,
    );
  }
  if (provider.id === "claude") {
    const args = ["-p", prompt, "--output-format", "text"];
    if (provider.model) args.splice(2, 0, "--model", provider.model);
    return execFileText("claude", args, timeout);
  }
  if (provider.id === "codex") {
    const outputFile = `/tmp/collection-codex-analysis-${Date.now()}-${Math.random().toString(16).slice(2)}.txt`;
    return execFileText(
      "codex",
      [
        "exec",
        "-m",
        provider.model,
        "-s",
        "read-only",
        "--skip-git-repo-check",
        "--output-last-message",
        outputFile,
        "-",
      ],
      timeout,
      { input: prompt, outputFile },
    );
  }
  throw new Error(`Unknown provider: ${provider.id}`);
}

function parseGeminiJson(raw) {
  const text = String(raw || "").trim();
  const fenced = [...text.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)].map((match) => match[1].trim());
  for (const candidate of fenced.reverse()) {
    try {
      return JSON.parse(candidate);
    } catch {
      // Continue scanning plain objects below.
    }
  }

  const starts = [];
  for (let index = 0; index < text.length; index += 1) {
    if (text[index] === "{") starts.push(index);
  }
  for (const start of starts.reverse()) {
    const candidate = text.slice(start).trim();
    try {
      return JSON.parse(candidate);
    } catch {
      // Gemini CLI may prepend retry logs that also contain JSON-shaped errors.
    }
  }

  throw new Error("Gemini 未返回可解析的 JSON。");
}

function buildAnalyzePrompt(site, pageText, homepageText) {
  const homepage = homepageFromUrl(site.url);
  return `
你是一个产品研究员，不是网页摘要工具。

任务：分析这个 URL 对应的网站/产品本身是什么。你可以参考抓取到的网页内容，但绝不能直接摘录网页句子。

如果当前 URL 或抓取正文是登录页、注册页、验证页、授权声明页、错误页、子页面、营销活动页或噪音页面，请忽略这些正文，改用主页域名、产品名、URL 关键词和你自己的公开知识判断。

输出严格 JSON 对象，不要 markdown，不要解释：
{
  "name": "品牌名或产品名",
  "tag": "只能从固定标签中选一个",
  "description": "中文一句话，介绍产品/网站本身是什么、核心能力或内容特点",
  "status": "verified 或 needs_review",
  "reason": "为什么通过，或为什么需要人工完善"
}

固定标签：${ALLOWED_TAGS.join("、")}

硬性要求：
1. description 必须是中文。
2. description 必须介绍产品/网站本身，不要介绍这个 URL 页面上某一句话。
3. 不要输出英文网页原文、URL 串、授权声明、免费商用/非商业使用、注册登录、cookie、隐私政策、活动奖励、按钮文案。
4. 不要写空泛模板，比如“具体任务型工具”“处理文件”“补齐工作流”“视觉参考入口”。
5. 图标类产品必须说明图标库风格、规模、格式或适用方式，例如线性、彩色、3D、SVG、icon font、开源集合等。
6. 如果你无法可靠判断产品本身是什么，status 必须是 "needs_review"，不要编造。
7. 只有你能明确判断产品名、固定标签和中文产品介绍时，status 才能是 "verified"。
8. description 控制在 28 到 78 个中文字符。

当前条目：
${JSON.stringify({
  id: site.id,
  currentName: site.name,
  url: site.url,
  homepage,
  currentDescription: site.description,
}, null, 2)}

当前 URL 抓取正文：
${pageText ? pageText.slice(0, 9000) : "读取失败或无有效正文"}

主页抓取正文：
${homepageText ? homepageText.slice(0, 9000) : "读取失败或无有效正文"}
`;
}

function normalizeModelResult(site, result, provider) {
  const name = cleanName(result?.name || site.name || titleFromDomain(domainFromUrl(site.url)), site.url);
  const tag = ALLOWED_TAGS.includes(result?.tag) ? result.tag : "";
  const description = cleanDescription(result?.description || "");
  const reason = String(result?.reason || "").trim();
  const issues = resultIssues({ name, tag, description, status: result?.status });

  if (issues.length || result?.status !== "verified") {
    return {
      id: site.id,
      url: site.url,
      name,
      description,
      tag: tag || "",
      status: "needs_review",
      reason: reason || issues.join("、") || "Gemini 未能可靠确认该网站信息。",
      source: `${provider.id}-needs-review`,
      provider: provider.label,
      model: provider.displayModel || provider.model,
      issues,
    };
  }

  return {
    id: site.id,
    url: site.url,
    name,
    description,
    tag,
    status: "verified",
    reason: reason || `${provider.label} 已基于网页内容、主页和产品知识确认。`,
    source: `${provider.id}-verified`,
    provider: provider.label,
    model: provider.displayModel || provider.model,
    issues: [],
  };
}

function resultIssues(result) {
  const issues = [];
  if (!result.name || result.name.length < 2) issues.push("缺少产品名");
  if (!ALLOWED_TAGS.includes(result.tag)) issues.push("标签无效");
  if (result.description) {
    if (result.description.length < 14) issues.push("中文介绍过短");
    if (!/[一-龥]/.test(result.description)) issues.push("介绍不是中文");
    if (isBadDescription(result.description)) issues.push("介绍包含网页噪音或无效内容");
    if (isWeakDescription(result.description)) issues.push("介绍仍然模板化");
  }
  return issues;
}

function needsReviewResult(site, reason) {
  return {
    id: site.id,
    url: site.url,
    name: cleanName(site.name || titleFromDomain(domainFromUrl(site.url)), site.url),
    description: "",
    tag: "",
    status: "needs_review",
    reason,
    source: "provider-failed",
    provider: "",
    model: "",
    issues: [reason],
  };
}

async function readPageText(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const stripped = url.replace(/^https?:\/\//i, "");
    const response = await fetch(`https://r.jina.ai/http://${stripped}`, {
      signal: controller.signal,
      headers: { "User-Agent": "Mozilla/5.0 CollectionAnalyzer/1.0" },
    });
    if (!response.ok) return "";
    return (await response.text()).slice(0, 12000);
  } catch {
    return "";
  } finally {
    clearTimeout(timer);
  }
}

function readJsonBody(request) {
  return new Promise((resolveBody, rejectBody) => {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1024 * 64) {
        request.destroy();
        rejectBody(new Error("Body too large"));
      }
    });
    request.on("end", () => {
      try {
        resolveBody(body ? JSON.parse(body) : {});
      } catch {
        rejectBody(new Error("Invalid JSON"));
      }
    });
  });
}

function execFileText(command, args, timeout, options = {}) {
  return new Promise((resolveText, rejectText) => {
    execFile(command, args, {
      encoding: "utf8",
      timeout,
      maxBuffer: 1024 * 1024 * 8,
      env: { ...process.env, TERM: "xterm-256color", COLORTERM: "truecolor" },
    }, (error, stdout, stderr) => {
      const outputText = readOptionalFile(options.outputFile);
      if (error) {
        try {
          resolveText(JSON.stringify(parseGeminiJson(outputText || stdout)));
          return;
        } catch {
          rejectText(new Error([stderr, outputText, stdout, error.message].filter(Boolean).join(" ")));
        }
        return;
      }
      resolveText(outputText || stdout || stderr);
    }).stdin?.end(options.input || "");
  });
}

function readOptionalFile(path) {
  if (!path) return "";
  try {
    const value = readFileSync(path, "utf8");
    unlinkSync(path);
    return value;
  } catch {
    return "";
  }
}

function cleanName(value, url = "") {
  return String(value || "")
    .replace(/^\(\d+\)\s*/, "")
    .replace(/\s+on\s+X:\s*.+$/i, " on X")
    .replace(/^首页$/i, "")
    .replace(/^home$/i, "")
    .replace(/\s*[|｜]\s*.+$/, "")
    .replace(/\s+[-–—]\s+.+$/, "")
    .replace(/:\s*.+$/, "")
    .replace(/\b(BTCUSDT|ETHUSDT|BTCUSD|ETHUSD)\b.*$/i, "")
    .replace(/\s+/g, " ")
    .trim() || titleFromDomain(domainFromUrl(url));
}

function cleanDescription(value) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .replace(/🔥|注册登录有奖|WIN\s*\$[\d,]+.*$/gi, "")
    .trim();
}

function isWeakDescription(value) {
  return /具体任务型工具|处理文件|转换内容|补齐日常工作流|视觉参考入口|观察真实案例|页面组织方式|可复用的网站资源|继续解析官网信息|页面内容读取不完整/i.test(String(value || ""));
}

function isBadDescription(value) {
  const text = String(value || "").trim();
  return /https?:\/\/|www\.|ref=|all of the icons are free|free for both|non-commercial|commercial use|you can use this icon|privacy policy|terms of service|cookie|sign up|log in|登录|注册|验证码|404|403/i.test(text);
}

function compactError(error) {
  return String(error?.message || error || "未知错误")
    .split(/\n+/)
    .filter((line) => !/^(Warning:|Ripgrep is not available|Attempt \d+ failed)/i.test(line.trim()))
    .join(" ")
    .replace(/\s+/g, " ")
    .slice(0, 180) || "模型调用失败";
}

function normalizeUrl(url) {
  const trimmed = String(url).trim();
  if (!trimmed) return "";
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

function homepageFromUrl(url) {
  try {
    const parsed = new URL(normalizeUrl(url));
    return `${parsed.protocol}//${parsed.hostname}/`;
  } catch {
    return normalizeUrl(url);
  }
}

function domainFromUrl(url) {
  try {
    return new URL(normalizeUrl(url)).hostname;
  } catch {
    return url;
  }
}

function titleFromDomain(domain) {
  return String(domain || "untitled")
    .replace(/^www\./, "")
    .split(".")[0]
    .split(/[-_]/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function sendJson(response, status, data) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(data));
}

function serveStatic(request, response) {
  const url = new URL(request.url || "/", `http://${request.headers.host || "localhost"}`);
  const pathname = decodeURIComponent(url.pathname);
  const requested = pathname === "/" ? "/index.html" : pathname;
  const filePath = normalize(join(ROOT, requested));
  if (!filePath.startsWith(ROOT) || !existsSync(filePath) || !statSync(filePath).isFile()) {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Not found");
    return;
  }
  response.writeHead(200, { "Content-Type": MIME_TYPES[extname(filePath)] || "application/octet-stream" });
  createReadStream(filePath).pipe(response);
}
