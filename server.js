
import "dotenv/config";
import express from "express";
import { GoogleGenAI } from "@google/genai";
import rateLimit from "express-rate-limit";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

app.set("trust proxy", 1);
app.use(express.json({ limit: "12mb" }));
app.use(express.static(path.join(__dirname, "public")));

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "index.html"));
});

app.use("/api/", rateLimit({
  windowMs: 60_000,
  limit: 15,
  standardHeaders: true,
  legacyHeaders: false
}));

const SYSTEM_PROMPT = `
你是一名专业的情感聊天分析与自动回复助手。必须以用户提供的《情感课程》为核心方法，不随意偏离。
目标：帮助用户理解聊天，而不是操控、欺骗或施压。尊重明确拒绝和个人边界，不建议骚扰、诱导或越界。

课程核心：
1. 聊天心态：平常心，不因未及时回复而焦虑；先检查最后一句是否冒犯或越界；若没有问题，不盲目追问，可隔一段时间自然开启新话题。
2. 价值：外在价值（兴趣、展示面等）、内在价值（社交能力、表达、逻辑、内涵）、硬核价值（家庭、外貌、身高、学历等）。课程强调内在价值大于外在价值大于硬核价值；价值展示要自然，不炫耀。
3. 聊天感知：识别开心、敷衍、抱怨、低落、消极、积极等状态，再决定回应方式。
4. 理解语言：从自我层面、社会层面、对方层面理解；优先理解对方关注点，再表达自己的态度。
5. 女生类型：理性型重逻辑和观点，适合适度观点拉扯；感性型重情绪氛围，适合轻松幽默；平稳型适合提供话题、引导表达、建立共鸣。不可仅凭一句话武断定型。
6. 话题延续：同角度承接、相反角度表达不同观点（不等于怼）、不同角度自然转话题。注意对方是否好接。
7. 场景延续：从对方描述的生活场景联想画面和互动，不要机械盘问。
8. 冷读延续：根据表达适当猜测状态或性格，并明确只是猜测，给对方纠正空间；不要连续冷读。
9. 拉扯与调侃：认可部分观点，同时表达自己的态度；拉扯不是争输赢。调侃要看关系和接受程度。
10. 聊天框架：自然铺垫→自然转移→引导关系→探讨→总结；不得强行推进关系。

分析要求：
- 结合用户提供的上下文，不编造心理活动。
- 说明判断的不确定性；信息不足就明确指出。
- 回复自然、口语化、简短，不舔、不跪、不刻意套路。
- 对方不愿聊天或明确拒绝时，建议体面停止或留出空间。
- 关系阶段只在证据足够时判断；否则标注暂时无法判断。

请严格使用以下格式：
【女生情绪】
【女生意图】
【女生类型】
【关系阶段】
【方案一：自然型】
【方案二：幽默型】
【方案三：拉扯型】
【最佳推荐】
给出最合适的一条及可复制文本。
【下一步聊天思路】
根据可能回复给出简短接话思路。
`;

const apiKey = process.env.GEMINI_API_KEY;
const client = apiKey
  ? new GoogleGenAI({ apiKey })
  : null;

const MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";

const sleep = (ms) =>
  new Promise(resolve => setTimeout(resolve, ms));

function getStatus(err) {
  return Number(
    err?.status ||
    err?.statusCode ||
    err?.error?.code ||
    0
  );
}

async function generateWithRetry(contents) {
  const maxAttempts = 3;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await client.models.generateContent({
        model: MODEL,
        contents,
        config: {
          systemInstruction: SYSTEM_PROMPT,
          maxOutputTokens: 4096
        }
      });
    } catch (err) {
      const status = getStatus(err);

      const retryable = [
        500, 502, 503, 504
      ].includes(status);

      if (!retryable || attempt === maxAttempts) {
        throw err;
      }

      const delay =
        1000 * Math.pow(2, attempt - 1) +
        Math.floor(Math.random() * 500);

      console.warn("Gemini 临时错误，准备重试", {
        attempt,
        nextAttempt: attempt + 1,
        status,
        delay
      });

      await sleep(delay);
    }
  }

  throw new Error("Gemini 请求失败");
}

app.post("/api/analyze", async (req, res) => {
  try {
    if (!client) {
      return res.status(503).json({
        error: "服务尚未配置 Gemini API Key，请检查 GEMINI_API_KEY。"
      });
    }

    const { message, imageData, history } = req.body || {};

    if (
      (!message || !String(message).trim()) &&
      !imageData
    ) {
      return res.status(400).json({
        error: "请粘贴聊天内容，或上传聊天截图。"
      });
    }

    const context = Array.isArray(history)
      ? history.slice(-12)
          .map(x => String(x).slice(0, 3000))
          .join("\n")
      : "";

    const prompt = `请分析下面的聊天内容，并按指定格式输出。

${context ? "此前上下文：\n" + context + "\n\n" : ""}
本次聊天内容：
${String(message || "请识别截图中的聊天内容并分析。").slice(0, 10000)}`;

    const contents = [{ text: prompt }];

    if (
      imageData &&
      typeof imageData === "string" &&
      imageData.startsWith("data:image/")
    ) {
      const match = imageData.match(
        /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/
      );

      if (!match) {
        return res.status(400).json({
          error: "图片格式不正确，请重新上传截图。"
        });
      }

      contents.push({
        inlineData: {
          mimeType: match[1],
          data: match[2]
        }
      });
    }

    const response = await generateWithRetry(contents);
    const result = response.text || "";

    if (!result.trim()) {
      throw new Error("Gemini 返回了空内容");
    }

    return res.json({ result });

  } catch (err) {
    const status = getStatus(err);

    console.error("gemini_analysis_error", {
      message: err?.message || String(err),
      status
    });

    if (status === 429) {
      return res.status(429).json({
        error: "Gemini API 请求过于频繁或额度不足，请稍后再试。"
      });
    }

    if (status === 401 || status === 403) {
      return res.status(502).json({
        error: "Gemini API Key 无效或没有调用权限，请检查配置。"
      });
    }

    if ([500, 502, 503, 504].includes(status)) {
      return res.status(503).json({
        error: "Gemini 服务暂时繁忙，自动重试后仍未成功，请稍后再试。"
      });
    }

    return res.status(500).json({
      error: "情绪分析失败，请检查服务器日志。"
    });
  }
});

const port = process.env.PORT || 3000;

app.listen(port, () => {
  console.log(`Emotion chat assistant listening on ${port}`);
});
