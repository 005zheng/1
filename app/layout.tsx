import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "针锋",
  description: "未来感 AI 工具：对话生成与提示词优化生图。",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
