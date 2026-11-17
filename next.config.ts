import type { NextConfig } from 'next';
import { PHASE_DEVELOPMENT_SERVER } from 'next/constants';

const nextConfig = (phase: string): NextConfig => ({
  // Keep dev HMR files separate from production builds. Running `next build`
  // while the dev server is open must not replace modules the browser uses.
  distDir: phase === PHASE_DEVELOPMENT_SERVER ? '.next-dev' : '.next-build',
});

export default nextConfig;
