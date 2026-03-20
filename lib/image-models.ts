export type ImageModelOption = {
  id: string;
  label: string;
  hint: string;
};

// Assume the commonly free image model on SiliconFlow.
export const FREE_IMAGE_MODEL_ID = "Kwai-Kolors/Kolors";

export const FALLBACK_IMAGE_MODELS: ImageModelOption[] = [
  {
    id: FREE_IMAGE_MODEL_ID,
    label: "Kolors",
    hint: "免费优先，适合通用文生图",
  },
  {
    id: "black-forest-labs/FLUX.1-schnell",
    label: "FLUX.1-schnell",
    hint: "生成较快，细节表现稳定",
  },
  {
    id: "stabilityai/stable-diffusion-xl-base-1.0",
    label: "SDXL Base",
    hint: "经典模型，风格泛化好",
  },
];

export const IMAGE_SIZE_OPTIONS = [
  "512x512",
  "768x768",
  "1024x1024",
  "768x1024",
  "1024x768",
] as const;

export type ImageSize = (typeof IMAGE_SIZE_OPTIONS)[number];

export const DEFAULT_IMAGE_SIZE: ImageSize = "1024x1024";
