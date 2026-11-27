import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  basePath: '/hackaton',
  trailingSlash: false,
  reactStrictMode: true,
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
