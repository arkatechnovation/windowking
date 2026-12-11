import type { NextConfig } from "next";
import assets from "./lib/generated/image-assets.json";

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_BUILD_DIR || ".next",
  poweredByHeader: false,
  compress: true,
  // Preserve the server's original loopback host for in-process SEO rewrites.
  // Otherwise Next normalizes 127.0.0.1 to localhost and may proxy HTTPS back to its HTTP port.
  skipProxyUrlNormalize: true,
  experimental: { cpus: 2, optimizePackageImports: ["lucide-react", "framer-motion"] },
  async headers() {
    return [{ source: "/:path*.webp", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] }];
  },
  async rewrites() {
    // Previously saved content can keep its original image URL.
    return { beforeFiles: Object.entries(assets).filter(([src]) => src.startsWith("/")).map(([source, asset]) => ({ source, destination: asset.src })), afterFiles: [], fallback: [] };
  },
  images: {
    formats: ["image/webp"],
    minimumCacheTTL: 86400,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
        port: "",
        pathname: "/**",
      },
    ],
  },
};

export default nextConfig;
