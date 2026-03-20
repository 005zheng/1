import { NextResponse } from "next/server";
import {
  DEFAULT_IMAGE_SIZE,
  IMAGE_SIZE_OPTIONS,
  FREE_IMAGE_MODEL_ID,
  type ImageSize,
} from "@/lib/image-models";
import { DEFAULT_CHAT_MODEL } from "@/lib/chat-models";

const IMAGE_API_URL = "https://api.siliconflow.cn/v1/images/generations";
const CHAT_API_URL = "https://api.siliconflow.cn/v1/chat/completions";

function isModelId(value: unknown): value is string {
  if (typeof value !== "string") {
    return false;
  }

  const model = value.trim();

  if (!model || model.length > 120 || model.includes(" ")) {
    return false;
  }

  return /^[a-zA-Z0-9._-]+(?:\/[a-zA-Z0-9._-]+)+$/.test(model);
}

function isImageSize(value: unknown): value is ImageSize {
  return typeof value === "string" && IMAGE_SIZE_OPTIONS.includes(value as ImageSize);
}

async function optimizePromptWithChat(apiKey: string, prompt: string) {
  const promptModel =
    process.env.SILICONFLOW_PROMPT_MODEL?.trim() ||
    process.env.SILICONFLOW_MODEL?.trim() ||
    DEFAULT_CHAT_MODEL;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const response = await fetch(CHAT_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: promptModel,
        stream: false,
        temperature: 0.4,
        max_tokens: 380,
        messages: [
          {
            role: "system",
            content: [
              "你是专业的文生图提示词优化器。",
              "任务：把用户原始提示词优化成更容易生成高质量图片的提示词。",
              "要求：",
              "1. 保留用户核心意图，不要改主题。",
              "2. 补全视觉细节：主体、环境、光线、构图、风格、质量词。",
              "3. 输出单段提示词，不要使用 Markdown，不要解释。",
              "4. 输出语言跟随用户输入语言。",
            ].join("\n"),
          },
          {
            role: "user",
            content: `请优化这个生图提示词：\n${prompt}`,
          },
        ],
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`prompt_opt_failed_${response.status}_${text.slice(0, 120)}`);
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const optimized = data.choices?.[0]?.message?.content?.trim();

    if (!optimized) {
      throw new Error("prompt_opt_empty");
    }

    return {
      optimizedPrompt: optimized,
      promptModel,
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      prompt?: unknown;
      model?: unknown;
      imageSize?: unknown;
      optimizePrompt?: unknown;
    };

    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    if (!prompt) {
      return NextResponse.json({ error: "生图提示词不能为空。" }, { status: 400 });
    }

    if (prompt.length > 600) {
      return NextResponse.json(
        { error: "提示词太长，请控制在 600 字以内。" },
        { status: 400 },
      );
    }

    if (body.model !== undefined && !isModelId(body.model)) {
      return NextResponse.json({ error: "生图模型参数无效。" }, { status: 400 });
    }

    if (body.imageSize !== undefined && !isImageSize(body.imageSize)) {
      return NextResponse.json({ error: "图片尺寸参数无效。" }, { status: 400 });
    }

    if (body.optimizePrompt !== undefined && typeof body.optimizePrompt !== "boolean") {
      return NextResponse.json({ error: "提示词优化参数无效。" }, { status: 400 });
    }

    const apiKey = process.env.SILICONFLOW_API_KEY?.trim();
    if (!apiKey) {
      return NextResponse.json(
        { error: "服务端未配置 SILICONFLOW_API_KEY。" },
        { status: 500 },
      );
    }

    const shouldOptimize =
      typeof body.optimizePrompt === "boolean" ? body.optimizePrompt : true;

    const model =
      (isModelId(body.model) ? body.model.trim() : "") ||
      process.env.SILICONFLOW_IMAGE_MODEL?.trim() ||
      FREE_IMAGE_MODEL_ID;
    const imageSize = isImageSize(body.imageSize) ? body.imageSize : DEFAULT_IMAGE_SIZE;
    let finalPrompt = prompt;
    let optimizedPrompt = prompt;
    let promptModel = "";
    let promptOptimized = false;
    let warning = "";

    if (shouldOptimize) {
      try {
        const optimized = await optimizePromptWithChat(apiKey, prompt);
        optimizedPrompt = optimized.optimizedPrompt;
        finalPrompt = optimized.optimizedPrompt;
        promptModel = optimized.promptModel;
        promptOptimized = true;
      } catch {
        warning = "提示词优化失败，已使用原始提示词生图。";
      }
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    let response: Response;

    try {
      response = await fetch(IMAGE_API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          prompt: finalPrompt,
          image_size: imageSize,
          batch_size: 1,
          num_inference_steps: 20,
          guidance_scale: 7.5,
        }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }

    if (!response.ok) {
      const errorText = await response.text();
      const safeText = errorText.slice(0, 240);
      return NextResponse.json(
        { error: `生图请求失败（${response.status}）：${safeText}` },
        { status: 502 },
      );
    }

    const data = (await response.json()) as {
      images?: Array<{ url?: string }>;
      seed?: number;
    };

    const imageUrl = data.images?.[0]?.url?.trim();
    if (!imageUrl) {
      return NextResponse.json(
        { error: "模型没有返回图片，请稍后重试。" },
        { status: 502 },
      );
    }

    return NextResponse.json({
      imageUrl,
      model,
      imageSize,
      seed: typeof data.seed === "number" ? data.seed : null,
      promptOptimized,
      optimizedPrompt,
      promptModel,
      warning,
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      return NextResponse.json(
        { error: "生图响应超时，请稍后重试。" },
        { status: 504 },
      );
    }

    return NextResponse.json({ error: "服务异常，请稍后再试。" }, { status: 500 });
  }
}
