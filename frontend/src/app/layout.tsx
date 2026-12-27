import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Đánh giá nguy cơ tiểu đường",
  description: "Dự đoán tham khảo và phân tích mô hình KNN trên bộ dữ liệu Pima Indians.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="vi" className="h-full antialiased">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
