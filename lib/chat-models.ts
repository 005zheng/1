export type ChatModelOption = {
  id: string;
  label: string;
  family: "qwen" | "kimi" | "deepseek" | "other";
  hint: string;
};

export const FALLBACK_CHAT_MODELS: ChatModelOption[] = [
  {
    id: "Qwen/Qwen3-8B",
    label: "Qwen3-8B",
    family: "qwen",
    hint: "便宜、速度快，适合日常对话",
  },
  {
    id: "deepseek-ai/DeepSeek-V3",
    label: "DeepSeek-V3",
    family: "deepseek",
    hint: "综合能力强，表达更自然",
  },
  {
    id: "deepseek-ai/DeepSeek-R1",
    label: "DeepSeek-R1",
    family: "deepseek",
    hint: "推理更强，耗时和成本更高",
  },
  {
    id: "moonshotai/Kimi-K2-Instruct",
    label: "Kimi-K2-Instruct",
    family: "kimi",
    hint: "长文本和表达风格较好",
  },
];

export const DEFAULT_CHAT_MODEL = FALLBACK_CHAT_MODELS[0].id;
