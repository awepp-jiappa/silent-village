import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  outputFileTracingRoot: path.resolve(import.meta.dirname),
  // 공유 카드 이미지가 실행 중에 읽는 픽셀 글꼴을 서버 묶음에 포함한다.
  outputFileTracingIncludes: {
    "/api/**": [
      "./node_modules/galmuri/dist/Galmuri11.ttf",
      "./node_modules/galmuri/dist/Galmuri11-Bold.ttf",
    ],
  },
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
