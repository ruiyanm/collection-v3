# Inspire Collection · 个人灵感库

一个收集设计 / AI / 3D / 字体 / 配色 / 图标 / 交易 / 求职等网站的私人资料库。
纯静态前端 + 一个可选的本地 AI 描述服务，无需数据库、无需构建步骤。

---

## 快速开始

```bash
# 在项目根目录
node server.mjs
# 打开 http://127.0.0.1:4173
```

> 只想浏览的话，直接双击 `index.html` 也能用（添加 / 收藏 / 导出都正常）。
> `server.mjs` 只是多提供了「批量描述」用的本地 AI 接口（见下文）。

---

## 数据存在哪里（重要）

资料库有两层数据来源，按优先级：

| 顺序 | 来源 | 说明 |
| --- | --- | --- |
| 1 | 浏览器 `localStorage` | 你在页面里的增删改实时存在这里，仅限当前浏览器 |
| 2 | `sites.json` | 仓库里的**正式数据文件**，全新环境 / 清缓存 / 别人访问时从这里加载 |
| 3 | 内置示例 | 前两者都没有时的兜底 |

**`sites.json` 是这个库的"真身"。** 它让你的收藏沉淀成一份文件，
而不是只活在某台电脑的浏览器缓存里——换电脑、清缓存、发布上线都不会丢。

### 日常更新流程

1. 在页面里添加 / 编辑 / 收藏网站（自动存进 localStorage）。
2. 点工具栏 **「导出 JSON」**，下载得到新的 `sites.json`。
3. 用它替换项目根目录里的同名文件。
4. （如果用 Git）`git add sites.json && git commit && git push`。

> 想强制丢弃浏览器缓存、改用 `sites.json` 重新加载：
> 在浏览器控制台执行 `localStorage.clear()` 后刷新即可。

---

## 发布到 GitHub Pages（公开分享）

因为是纯静态站，公开分享几乎零成本：

```bash
git init
git add .
git commit -m "init inspire collection"
# 在 GitHub 新建仓库后：
git remote add origin <你的仓库地址>
git push -u origin main
```

然后在仓库 **Settings → Pages** 里把分支设为 `main`、目录设为根目录，
几分钟后就能得到一个公开网址，任何人访问看到的就是你 `sites.json` 里的整库。

> 注意：GitHub Pages 上**没有** `node server.mjs`，所以「批量描述」按钮在
> 线上不可用——它本来就是你本地整理时才用的工具。线上只负责展示。

---

## 批量描述（本地 AI 服务）

`server.mjs` 提供 `/api/analyze-site` 接口，给网址自动生成中文介绍和分类标签。
它依赖你本机安装并登录了以下任一命令行工具（按顺序尝试）：

- `gemini`（默认 `gemini-3-pro-preview`）
- `claude`
- `codex`

可用环境变量覆盖模型：

```bash
GEMINI_MODEL=gemini-3-pro-preview CLAUDE_MODEL=... CODEX_MODEL=... node server.mjs
```

> 没装这些 CLI 时，页面照常浏览，只是「批量描述」不可用。
> 一次性给一批网址生成描述，也可以用脚本：
> `node scripts/gemini-regenerate.mjs sites.json`

---

## 文件结构

```
index.html        页面结构
styles.css        样式
app.js            前端逻辑（加载 / 渲染 / 增删改 / 导入导出）
sites.json        ★ 正式数据文件（你的整库）
server.mjs        本地静态服务 + AI 描述接口
scripts/          批量描述脚本
tools/            截图抓取等辅助脚本
assets/           图片、截图素材
Dia-Bookmarks.json  原始浏览器书签导出（数据来源备份）
```
