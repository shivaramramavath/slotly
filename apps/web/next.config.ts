import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  productionBrowserSourceMaps: true,
  transpilePackages: ['@slotly/contracts', '@slotly/config', '@slotly/ops', '@slotly/validation'],
};

export default nextConfig;
