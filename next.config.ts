import type { NextConfig } from "next";

// Site 100 % statique, publié sur GitHub Pages sous /<nom-du-depot>.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  basePath,
  images: { unoptimized: true },
  // Identifiant de la version publiée : comparé à /version.json pour proposer une mise à jour.
  env: { NEXT_PUBLIC_BUILD_ID: process.env.GITHUB_SHA || "" },
};

export default nextConfig;
