import { NextResponse } from "next/server";
import {
  DEFAULT_CHAT_MODEL,
  FALLBACK_CHAT_MODELS,
  type ChatModelOption,
} from "@/lib/chat-models";

export const dynamic = "force-dynamic";

const API_URL = "https://api.siliconflow.cn/v1/models";

type UpstreamModel = {
  id?: string;
};

type UpstreamResponse = {
  data?: UpstreamModel[];
};

function getFamily(id: string): ChatModelOption["family"] {
  const lower = id.toLowerCase();

  if (lower.includes("qwen")) {
    return "qwen";
  }

  if (lower.includes("deepseek")) {
    return "deepseek";
  }

  if (lower.includes("kimi") || lower.includes("moonshot")) {
    return "kimi";
  }

  return "other";
}

function getHint(family: ChatModelOption["family"]): string {
  if (family === "qwen") {
    return "速度快、成本低";
  }

  if (family === "deepseek") {
    return "综合能力强，质量稳定";
  }

  if (family === "kimi") {
    return "语言风格好，长文本能力强";
  }

  return "通用模型";
}

function normalizeModel(id: string): ChatModelOption {
  const segments = id.split("/");
  const label = segments[segments.length - 1] || id;
  const family = getFamily(id);

  return {
    id,
    label,
    family,
    hint: getHint(family),
  };
}

function sortModels(a: ChatModelOption, b: ChatModelOption): number {
  const rank: Record<ChatModelOption["family"], number> = {
    qwen: 1,
    deepseek: 2,
    kimi: 3,
    other: 9,
  };

  if (rank[a.family] !== rank[b.family]) {
    return rank[a.family] - rank[b.family];
  }

  return a.id.localeCompare(b.id);
}

function pickChatModels(models: string[]): string[] {
  return models.filter((id) => {
    const lower = id.toLowerCase();

    if (lower.includes("embedding") || lower.includes("rerank")) {
      return false;
    }

    if (lower.includes("asr") || lower.includes("tts") || lower.includes("whisper")) {
      return false;
    }

    if (lower.includes("stable-diffusion") || lower.includes("flux")) {
      return false;
    }

    return true;
  });
}

export async function GET() {
  const apiKey = process.env.SILICONFLOW_API_KEY?.trim();

  if (!apiKey) {
    return NextResponse.json(
      {
        models: FALLBACK_CHAT_MODELS,
        selected: DEFAULT_CHAT_MODEL,
        source: "fallback",
        message: "服务端未配置 SILICONFLOW_API_KEY，已使用内置模型列表。",
      },
      { status: 200 },
    );
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);

  try {
    const query = new URLSearchParams({ type: "text", sub_type: "chat" });
    const response = await fetch(`${API_URL}?${query.toString()}`, {
      method: "GET",
      cache: "no-store",
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`upstream_${response.status}`);
    }

    const payload = (await response.json()) as UpstreamResponse;
    const ids = payload.data
      ?.map((item) => item.id?.trim())
      .filter((id): id is string => Boolean(id));

    const chatIds = pickChatModels(Array.from(new Set(ids ?? [])));

    if (chatIds.length === 0) {
      throw new Error("empty_models");
    }

    const models = chatIds.map(normalizeModel).sort(sortModels);
    const selected =
      process.env.SILICONFLOW_MODEL?.trim() || models[0]?.id || DEFAULT_CHAT_MODEL;

    return NextResponse.json({ models, selected, source: "remote" });
  } catch {
    const selected = process.env.SILICONFLOW_MODEL?.trim() || DEFAULT_CHAT_MODEL;

    return NextResponse.json(
      {
        models: FALLBACK_CHAT_MODELS,
        selected,
        source: "fallback",
        message: "拉取模型列表失败，已回退到内置模型。",
      },
      { status: 200 },
    );
  } finally {
    clearTimeout(timeout);
  }
}
