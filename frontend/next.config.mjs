/** @type {import('next').NextConfig} */
const nextConfig = {
  eslint: { ignoreDuringBuilds: true },
  typescript: { ignoreBuildErrors: true },

  async rewrites() {
    // BACKEND_URL is set in Vercel env vars to point at the Railway backend.
    // Falls back to localhost for local dev.
    const backend = process.env.BACKEND_URL || "http://localhost:8001";
    return [
      { source: "/api/:path*",  destination: `${backend}/api/:path*` },
      { source: "/health",      destination: `${backend}/health` },
    ];
  },
};

export default nextConfig;
