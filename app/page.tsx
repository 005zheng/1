"use client";

import { useEffect, useState } from "react";
import {
  DEFAULT_CHAT_MODEL,
  FALLBACK_CHAT_MODELS,
  type ChatModelOption,
} from "@/lib/chat-models";
import {
  DEFAULT_IMAGE_SIZE,
  FALLBACK_IMAGE_MODELS,
  FREE_IMAGE_MODEL_ID,
  IMAGE_SIZE_OPTIONS,
  type ImageModelOption,
  type ImageSize,
} from "@/lib/image-models";

type Tone = "polite" | "sharp" | "humor";
type WorkMode = "chat" | "image";
type ThemeMode = "dark" | "light";

const THEME_STORAGE_KEY = "zhenfeng-theme-mode";

const toneOptions: { id: Tone; label: string }[] = [
  { id: "polite", label: "礼貌反击" },
  { id: "sharp", label: "犀利压制" },
  { id: "humor", label: "幽默化解" },
];

export default function Home() {
  const [mode, setMode] = useState<WorkMode>("chat");
  const [theme, setTheme] = useState<ThemeMode>("dark");

  const [input, setInput] = useState("");
  const [tone, setTone] = useState<Tone>("polite");
  const [reply, setReply] = useState("");
  const [replyModel, setReplyModel] = useState(DEFAULT_CHAT_MODEL);
  const [selectedChatModel, setSelectedChatModel] = useState(DEFAULT_CHAT_MODEL);
  const [chatModelOptions, setChatModelOptions] =
    useState<ChatModelOption[]>(FALLBACK_CHAT_MODELS);
  const [chatModelTip, setChatModelTip] = useState("正在加载可用对话模型...");
  const [isChatModelLoading, setIsChatModelLoading] = useState(true);
  const [chatError, setChatError] = useState("");
  const [isChatLoading, setIsChatLoading] = useState(false);

  const [imagePrompt, setImagePrompt] = useState("");
  const [imageModel, setImageModel] = useState(FREE_IMAGE_MODEL_ID);
  const [imageModelOptions, setImageModelOptions] =
    useState<ImageModelOption[]>(FALLBACK_IMAGE_MODELS);
  const [imageModelTip, setImageModelTip] = useState("正在加载可用生图模型...");
  const [isImageModelLoading, setIsImageModelLoading] = useState(true);
  const [imageSize, setImageSize] = useState<ImageSize>(DEFAULT_IMAGE_SIZE);
  const [imageUrl, setImageUrl] = useState("");
  const [imageSeed, setImageSeed] = useState<number | null>(null);
  const [imageError, setImageError] = useState("");
  const [isImageLoading, setIsImageLoading] = useState(false);
  const [optimizeImagePrompt, setOptimizeImagePrompt] = useState(true);
  const [optimizedImagePrompt, setOptimizedImagePrompt] = useState("");
  const [promptOptimizerModel, setPromptOptimizerModel] = useState("");
  const [imageWarning, setImageWarning] = useState("");

  useEffect(() => {
    const savedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (savedTheme === "light" || savedTheme === "dark") {
      setTheme(savedTheme);
      return;
    }

    const prefersLight = window.matchMedia("(prefers-color-scheme: light)").matches;
    if (prefersLight) {
      setTheme("light");
    }
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  useEffect(() => {
    let active = true;

    const loadChatModels = async () => {
      setIsChatModelLoading(true);

      try {
        const response = await fetch("/api/models", { cache: "no-store" });
        const data = (await response.json()) as {
          models?: ChatModelOption[];
          selected?: string;
          source?: "remote" | "fallback";
          message?: string;
        };

        if (!response.ok) {
          throw new Error("fetch_chat_models_failed");
        }

        const options =
          Array.isArray(data.models) && data.models.length > 0
            ? data.models
            : FALLBACK_CHAT_MODELS;
        const selected =
          typeof data.selected === "string" && options.some((item) => item.id === data.selected)
            ? data.selected
            : options[0]?.id || DEFAULT_CHAT_MODEL;

        if (!active) {
          return;
        }

        setChatModelOptions(options);
        setSelectedChatModel(selected);
        setReplyModel(selected);

        if (data.source === "remote") {
          setChatModelTip("已同步 SiliconFlow 可用模型。");
        } else {
          setChatModelTip(data.message ?? "模型列表获取失败，已使用内置模型。");
        }
      } catch {
        if (!active) {
          return;
        }

        setChatModelOptions(FALLBACK_CHAT_MODELS);
        setSelectedChatModel(DEFAULT_CHAT_MODEL);
        setReplyModel(DEFAULT_CHAT_MODEL);
        setChatModelTip("模型列表获取失败，已使用内置模型。");
      } finally {
        if (active) {
          setIsChatModelLoading(false);
        }
      }
    };

    loadChatModels();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;

    const loadImageModels = async () => {
      setIsImageModelLoading(true);

      try {
        const response = await fetch("/api/image-models", { cache: "no-store" });
        const data = (await response.json()) as {
          models?: ImageModelOption[];
          selected?: string;
          source?: "remote" | "fallback";
          message?: string;
        };

        if (!response.ok) {
          throw new Error("fetch_image_models_failed");
        }

        const options =
          Array.isArray(data.models) && data.models.length > 0
            ? data.models
            : FALLBACK_IMAGE_MODELS;
        const selected =
          typeof data.selected === "string" && options.some((item) => item.id === data.selected)
            ? data.selected
            : options[0]?.id || FREE_IMAGE_MODEL_ID;

        if (!active) {
          return;
        }

        setImageModelOptions(options);
        setImageModel(selected);

        if (data.source === "remote") {
          setImageModelTip("已同步 SiliconFlow 可用生图模型。");
        } else {
          setImageModelTip(data.message ?? "生图模型获取失败，已使用内置模型。");
        }
      } catch {
        if (!active) {
          return;
        }

        setImageModelOptions(FALLBACK_IMAGE_MODELS);
        setImageModel(FREE_IMAGE_MODEL_ID);
        setImageModelTip("生图模型获取失败，已使用内置模型。");
      } finally {
        if (active) {
          setIsImageModelLoading(false);
        }
      }
    };

    loadImageModels();

    return () => {
      active = false;
    };
  }, []);

  const handleGenerateReply = async () => {
    const message = input.trim();

    if (!message) {
      setChatError("先输入对方的话，再生成回复。");
      setReply("");
      return;
    }

    setIsChatLoading(true);
    setChatError("");

    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input: message, tone, model: selectedChatModel }),
      });

      const data: { reply?: string; model?: string; error?: string } = await response.json();

      if (!response.ok) {
        throw new Error(data.error ?? "生成失败，请稍后再试。");
      }

      if (!data.reply) {
        throw new Error("模型没有返回有效内容，请重试。");
      }

      setReply(data.reply);
      setReplyModel(data.model ?? selectedChatModel);
    } catch (caughtError) {
      const messageText =
        caughtError instanceof Error ? caughtError.message : "生成失败，请稍后再试。";
      setChatError(messageText);
      setReply("");
    } finally {
      setIsChatLoading(false);
    }
  };

  const handleGenerateImage = async () => {
    const prompt = imagePrompt.trim();

    if (!prompt) {
      setImageError("先输入生图提示词，再开始生成。");
      setImageUrl("");
      return;
    }

    setIsImageLoading(true);
    setImageError("");
    setImageWarning("");

    try {
      const response = await fetch("/api/image-generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt,
          model: imageModel,
          imageSize,
          optimizePrompt: optimizeImagePrompt,
        }),
      });

      const data: {
        imageUrl?: string;
        model?: string;
        seed?: number | null;
        promptOptimized?: boolean;
        optimizedPrompt?: string;
        promptModel?: string;
        warning?: string;
        error?: string;
      } = await response.json();

      if (!response.ok) {
        throw new Error(data.error ?? "生图失败，请稍后再试。");
      }

      if (!data.imageUrl) {
        throw new Error("生图结果为空，请重试。");
      }

      setImageUrl(data.imageUrl);
      setImageSeed(typeof data.seed === "number" ? data.seed : null);
      setOptimizedImagePrompt(data.optimizedPrompt?.trim() || prompt);
      setPromptOptimizerModel(data.promptModel?.trim() || "");
      setImageWarning(data.warning?.trim() || "");
      if (data.model) {
        setImageModel(data.model);
      }
    } catch (caughtError) {
      const messageText =
        caughtError instanceof Error ? caughtError.message : "生图失败，请稍后再试。";
      setImageError(messageText);
      setImageUrl("");
      setImageSeed(null);
      setOptimizedImagePrompt("");
      setPromptOptimizerModel("");
      setImageWarning("");
    } finally {
      setIsImageLoading(false);
    }
  };

  const toggleTheme = () => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  };

  const modeDescription =
    mode === "chat"
      ? "输入冲突场景，快速生成更有分寸的高质量回应。"
      : "输入画面关键词，先优化提示词再生成高质感图片。";

  const themeActionText = theme === "dark" ? "切换浅色科技" : "切换深色赛博";

  return (
    <main className="arena">
      <section className="card">
        <div className="fx fxTopLeft" aria-hidden="true" />
        <div className="fx fxBottomRight" aria-hidden="true" />
        <div className="fx fxRing" aria-hidden="true" />
        <div className="fx fxLine" aria-hidden="true" />

        <header className="header">
          <div>
            <p className="wordmark">ZHENFENG</p>
            <h1 className="title">针锋</h1>
            <p className="subtitle">{modeDescription}</p>
            <p className="guideText">使用引导：先选模式，再输入内容，最后点击生成。</p>
          </div>
          <div className="modeBox">
            <div>
              <label htmlFor="mode-select">工作模式</label>
              <select
                id="mode-select"
                className="select"
                value={mode}
                onChange={(event) => setMode(event.target.value as WorkMode)}
              >
                <option value="chat">对话助手</option>
                <option value="image">文生图</option>
              </select>
            </div>

            <div className="themeSwitch">
              <label htmlFor="theme-toggle">界面主题</label>
              <button
                id="theme-toggle"
                type="button"
                className="themeBtn"
                onClick={toggleTheme}
                aria-label={themeActionText}
              >
                {themeActionText}
              </button>
            </div>
          </div>
        </header>

        {mode === "chat" ? (
          <section className="workspace workspaceChat">
            <div className="panel panelFill">
              <label className="label" htmlFor="chat-input">
                对方说了什么？
              </label>
              <textarea
                id="chat-input"
                className="input chatInput"
                value={input}
                onChange={(event) => setInput(event.target.value)}
                placeholder="例如：你每次都临时改需求，导致我这边进度一直被打断。"
                rows={10}
                maxLength={500}
              />
              <p className="counter">{input.length}/500</p>

              <div className="fieldRow">
                <div className="field">
                  <label className="miniLabel" htmlFor="tone-select">
                    回应风格
                  </label>
                  <select
                    id="tone-select"
                    className="select"
                    value={tone}
                    onChange={(event) => setTone(event.target.value as Tone)}
                  >
                    {toneOptions.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label className="miniLabel" htmlFor="chat-model-select">
                    对话模型
                  </label>
                  <select
                    id="chat-model-select"
                    className="select"
                    value={selectedChatModel}
                    onChange={(event) => setSelectedChatModel(event.target.value)}
                    disabled={isChatModelLoading || isChatLoading}
                  >
                    {chatModelOptions.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.label} · {item.id}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <p className="tip">{isChatModelLoading ? "模型加载中..." : chatModelTip}</p>

              <button
                type="button"
                className="primaryBtn"
                onClick={handleGenerateReply}
                disabled={isChatLoading}
              >
                {isChatLoading ? "生成中..." : "生成回复"}
              </button>

              {chatError ? <p className="errorText">{chatError}</p> : null}
            </div>

            <div className="panel resultPanel panelFill">
              <h2 className="resultTitle">对话结果</h2>
              <p className="meta">模型：{replyModel}</p>
              <div className="resultBody">
                {reply ? (
                  <p className="resultContent">{reply}</p>
                ) : (
                  <p className="placeholder">点击“生成回复”后，这里会显示模型输出。</p>
                )}
              </div>
            </div>
          </section>
        ) : (
          <section className="workspace">
            <div className="panel">
              <label className="label" htmlFor="image-input">
                生图提示词
              </label>
              <textarea
                id="image-input"
                className="input"
                value={imagePrompt}
                onChange={(event) => setImagePrompt(event.target.value)}
                placeholder="例如：未来城市夜景，霓虹雨幕，机械少女侧脸，电影级光影，超清细节。"
                rows={6}
                maxLength={600}
              />
              <p className="counter">{imagePrompt.length}/600</p>

              <div className="fieldRow">
                <div className="field">
                  <label className="miniLabel" htmlFor="image-model-select">
                    生图模型
                  </label>
                  <select
                    id="image-model-select"
                    className="select"
                    value={imageModel}
                    onChange={(event) => setImageModel(event.target.value)}
                    disabled={isImageModelLoading || isImageLoading}
                  >
                    {imageModelOptions.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.label} · {item.id}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label className="miniLabel" htmlFor="image-size-select">
                    图片尺寸
                  </label>
                  <select
                    id="image-size-select"
                    className="select"
                    value={imageSize}
                    onChange={(event) => setImageSize(event.target.value as ImageSize)}
                    disabled={isImageLoading}
                  >
                    {IMAGE_SIZE_OPTIONS.map((size) => (
                      <option key={size} value={size}>
                        {size}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <p className="tip">{isImageModelLoading ? "模型加载中..." : imageModelTip}</p>

              <label className="toggleRow" htmlFor="prompt-opt-toggle">
                <input
                  id="prompt-opt-toggle"
                  type="checkbox"
                  checked={optimizeImagePrompt}
                  onChange={(event) => setOptimizeImagePrompt(event.target.checked)}
                  disabled={isImageLoading}
                />
                <span>先用对话模型优化提示词，再生图</span>
              </label>

              <button
                type="button"
                className="primaryBtn"
                onClick={handleGenerateImage}
                disabled={isImageLoading}
              >
                {isImageLoading ? "生图中..." : "生成图片"}
              </button>

              {imageError ? <p className="errorText">{imageError}</p> : null}
            </div>

            <div className="panel resultPanel">
              <h2 className="resultTitle">图片结果</h2>
              <p className="meta">
                模型：{imageModel} · 尺寸：{imageSize}
                {imageSeed !== null ? ` · Seed: ${imageSeed}` : ""}
              </p>
              {optimizedImagePrompt ? (
                <div className="optimizedPromptBox">
                  <p className="optimizedPromptTitle">
                    优化后提示词
                    {promptOptimizerModel ? ` · ${promptOptimizerModel}` : ""}
                  </p>
                  <p className="optimizedPromptText">{optimizedImagePrompt}</p>
                </div>
              ) : null}
              {imageWarning ? <p className="tip warningTip">{imageWarning}</p> : null}
              {imageUrl ? (
                <div className="imageWrap">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={imageUrl} alt="AI 生成图片" loading="lazy" className="imagePreview" />
                  <a href={imageUrl} target="_blank" rel="noopener noreferrer">
                    打开原图
                  </a>
                </div>
              ) : (
                <p className="placeholder">点击“生成图片”后，这里会显示图片。</p>
              )}
            </div>
          </section>
        )}
      </section>
    </main>
  );
}
