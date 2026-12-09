import type { NextConfig } from "next";

// O RachaTrip roda inteiro no navegador nesta etapa: os dados ficam no
// localStorage e não há servidor. `output: "export"` gera a pasta `out/`,
// que pode ser publicada em qualquer hospedagem de arquivos estáticos.
// Cache Components e Partial Prefetching ficam desligados porque ainda
// não funcionam com exportação estática.
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
