import { NextResponse } from "next/server";
import {
  FALLBACK_IMAGE_MODELS,
  FREE_IMAGE_MODEL_ID,
  type ImageModelOption,
} from "@/lib/image-models";

export const dynamic = "force-dynamic";

const API_URL = "https://api.siliconflow.cn/v1/models";

type UpstreamModel = {
  id?: string;
};

type UpstreamResponse = {
  data?: UpstreamModel[];
};

function normalizeModel(id: string): ImageModelOption {
  const segments = id.split("/");
  const label = segments[segments.length - 1] || id;
  const lower = id.toLowerCase();

  let hint = "可用于文生图";
  if (lower.includes("kolors")) {
    hint = "免费优先，适合通用文生图";
  } else if (lower.includes("flux")) {
    hint = "细节表现好，速度快";
  } else if (lower.includes("stable-diffusion") || lower.includes("sdxl")) {
    hint = "经典模型，风格泛化好";
  }

  return { id, label, hint };
}

function pickImageModels(models: string[]): string[] {
  return models.filter((id) => {
    const lower = id.toLowerCase();

    if (lower.includes("embedding") || lower.includes("rerank")) {
      return false;
    }

    if (lower.includes("asr") || lower.includes("tts") || lower.includes("whisper")) {
      return false;
    }

    if (lower.includes("inpaint") || lower.includes("controlnet")) {
      return false;
    }

    return true;
  });
}

function pickDefaultModel(ids: string[]): string {
  const envSelected = process.env.SILICONFLOW_IMAGE_MODEL?.trim();
  if (envSelected && ids.includes(envSelected)) {
    return envSelected;
  }

  if (ids.includes(FREE_IMAGE_MODEL_ID)) {
    return FREE_IMAGE_MODEL_ID;
  }

  const nonPro = ids.find((id) => !id.startsWith("Pro/"));
  return nonPro || ids[0] || FREE_IMAGE_MODEL_ID;
}

export async function GET() {
  const apiKey = process.env.SILICONFLOW_API_KEY?.trim();

  if (!apiKey) {
    return NextResponse.json(
      {
        models: FALLBACK_IMAGE_MODELS,
        selected: FREE_IMAGE_MODEL_ID,
        source: "fallback",
        message: "服务端未配置 SILICONFLOW_API_KEY，已使用内置生图模型。",
      },
      { status: 200 },
    );
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);

  try {
    const query = new URLSearchParams({ type: "image", sub_type: "text-to-image" });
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

    const imageIds = pickImageModels(Array.from(new Set(ids ?? [])));
    if (!imageIds.length) {
      throw new Error("empty_models");
    }

    const selected = pickDefaultModel(imageIds);
    const models = imageIds.map(normalizeModel);

    return NextResponse.json({ models, selected, source: "remote" });
  } catch {
    return NextResponse.json(
      {
        models: FALLBACK_IMAGE_MODELS,
        selected: process.env.SILICONFLOW_IMAGE_MODEL?.trim() || FREE_IMAGE_MODEL_ID,
        source: "fallback",
        message: "拉取生图模型失败，已回退到内置模型。",
      },
      { status: 200 },
    );
  } finally {
    clearTimeout(timeout);
  }
}
