import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@slotly/contracts', '@slotly/config', '@slotly/ops', '@slotly/validation'],
};

export default nextConfig;
