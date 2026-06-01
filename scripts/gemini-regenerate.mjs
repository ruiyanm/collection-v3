#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const inputPath = process.argv[2];
const outputPath = process.argv[3] || "assets/gemini-descriptions.json";

if (!inputPath) {
  console.error("Usage: node scripts/gemini-regenerate.mjs <sites.json> [output.json]");
  process.exit(1);
}

const sites = JSON.parse(readFileSync(inputPath, "utf8"));
const model = process.env.GEMINI_MODEL || "gemini-3-pro-preview";
const allowedTags = ["AI", "3D/动效", "字体", "配色", "图标", "案例/参考", "求职", "交易", "工具"];

const prompt = `
你是一个设计师个人灵感库的信息架构助手。
请逐个分析下面的网站资源，输出严格 JSON 数组，不要 markdown，不要解释。

要求：
1. 每个对象保留 id 和 url。
2. name 只保留品牌名或产品名，不要标题解释、交易对、网页 slogan、括号序号。
3. tag 必须且只能从这个列表选择一个：${allowedTags.join("、")}。
4. description 用中文说明“它是什么网站/产品，提供什么核心能力”，必须具体、独特，避免模板句。
5. 不要复制广告、活动、注册、登录、cookie、奖励、抽奖、优惠、按钮文案；例如“注册登录有奖”“WIN $500 USDT”不是产品介绍。
6. 如果是个人作品集，说明是谁的作品/案例网站；如果是 Web3 产品，说明它是钱包、任务平台、链上数据看板、交易工具或其他真实类型。
7. description 必须是中文；不要输出英文句子，不要保留网页原文，不要只翻译授权声明。
8. 如果网页正文噪音很大、是验证页、授权声明、注册页、子集页面或无法说明产品，请忽略正文，改用主页和公开知识判断。
9. 图标类产品必须说明图标库规模/风格/格式/适用方式，例如线性、彩色、3D、SVG、icon font、开源集合等；不要写“免费商用/个人使用/非盈利授权”这种许可文本。
10. description 控制在 32 到 72 个中文字符左右，不要因为 tag 是“工具”就重复写“这是一个工具”。
11. 严禁输出这些模板句或同义改写：具体任务型工具、处理文件、转换内容、补齐日常工作流、视觉参考入口、观察真实案例、页面组织方式。必须说出该产品独有的对象、内容或场景。

输入：
${JSON.stringify(sites, null, 2)}
`;

const raw = execFileSync("gemini", ["--model", model, "--prompt", prompt, "--output-format", "text"], {
  encoding: "utf8",
  maxBuffer: 1024 * 1024 * 20,
});

const jsonText = raw.match(/\[[\s\S]*\]/)?.[0] || raw.trim();
const parsed = JSON.parse(jsonText);
writeFileSync(outputPath, `${JSON.stringify(parsed, null, 2)}\n`);
console.log(`Wrote ${parsed.length} Gemini descriptions to ${outputPath}`);
