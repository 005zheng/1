import { NextResponse } from "next/server";
import { DEFAULT_CHAT_MODEL } from "@/lib/chat-models";

type Tone = "polite" | "sharp" | "humor";

const API_URL = "https://api.siliconflow.cn/v1/chat/completions";

const toneGuideMap: Record<Tone, string> = {
  polite: "礼貌但坚定，强调事实和边界",
  sharp: "犀利简短，直接指出逻辑问题，但不爆粗口",
  humor: "幽默化解，带一点机智感，但不阴阳怪气",
};

function isTone(value: unknown): value is Tone {
  return value === "polite" || value === "sharp" || value === "humor";
}

function isModelId(value: unknown): value is string {
  if (typeof value !== "string") {
    return false;
  }

  const model = value.trim();

  if (!model || model.length > 100 || model.includes(" ")) {
    return false;
  }

  return /^[a-zA-Z0-9._-]+(?:\/[a-zA-Z0-9._-]+)+$/.test(model);
}

function buildSystemPrompt(tone: Tone): string {
  return [
    "你是一个中文沟通教练，帮用户生成可以直接发送的回应文案。",
    `风格要求：${toneGuideMap[tone]}。`,
    "输出要求：",
    "1. 2-4 句，简洁有力。",
    "2. 聚焦事件，不做人身攻击。",
    "3. 不要脏话，不要仇恨或侮辱性称呼。",
    "4. 保留边界感和掌控感。",
  ].join("\n");
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      input?: unknown;
      tone?: unknown;
      model?: unknown;
    };

    const input = typeof body.input === "string" ? body.input.trim() : "";

    if (!input) {
      return NextResponse.json({ error: "输入内容不能为空。" }, { status: 400 });
    }

    if (input.length > 500) {
      return NextResponse.json(
        { error: "输入内容太长，请控制在 500 字以内。" },
        { status: 400 },
      );
    }

    if (!isTone(body.tone)) {
      return NextResponse.json({ error: "风格参数无效。" }, { status: 400 });
    }

    if (body.model !== undefined && !isModelId(body.model)) {
      return NextResponse.json({ error: "模型参数无效。" }, { status: 400 });
    }

    const apiKey = process.env.SILICONFLOW_API_KEY?.trim();
    if (!apiKey) {
      return NextResponse.json(
        { error: "服务端未配置 SILICONFLOW_API_KEY。" },
        { status: 500 },
      );
    }

    const model =
      (isModelId(body.model) ? body.model.trim() : "") ||
      process.env.SILICONFLOW_MODEL?.trim() ||
      DEFAULT_CHAT_MODEL;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    let response: Response;

    try {
      response = await fetch(API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          stream: false,
          temperature: 0.8,
          max_tokens: 220,
          messages: [
            { role: "system", content: buildSystemPrompt(body.tone) },
            {
              role: "user",
              content: `对方说：${input}\n\n请按要求生成一句到几句可直接发送的回复。`,
            },
          ],
        }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }

    if (!response.ok) {
      const errorText = await response.text();
      const safeText = errorText.slice(0, 200);
      return NextResponse.json(
        { error: `模型请求失败（${response.status}）：${safeText}` },
        { status: 502 },
      );
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };

    const reply = data.choices?.[0]?.message?.content?.trim();

    if (!reply) {
      return NextResponse.json(
        { error: "模型没有返回有效内容，请稍后再试。" },
        { status: 502 },
      );
    }

    return NextResponse.json({ reply, model });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      return NextResponse.json(
        { error: "模型响应超时，请稍后重试。" },
        { status: 504 },
      );
    }

    return NextResponse.json({ error: "服务异常，请稍后再试。" }, { status: 500 });
  }
}
