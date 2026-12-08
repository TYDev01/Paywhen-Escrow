/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@escrow/core"],
  // In production the browser talks to /api on this site and Next forwards it to
  // the API service, so the refresh cookie stays first-party.
  async rewrites() {
    const target = process.env.API_INTERNAL_URL;
    if (!target) return [];
    return [{ source: "/api/:path*", destination: `${target.replace(/\/$/, "")}/api/:path*` }];
  },
  // One canonical host (e.g. paywhenyousee.com -> www.paywhenyousee.com), so the
  // login cookie isn't split across two hostnames.
  async redirects() {
    const canonical = process.env.CANONICAL_HOST;
    const aliases = (process.env.REDIRECT_HOSTS ?? "").split(",").map((h) => h.trim()).filter(Boolean);
    if (!canonical) return [];
    return aliases.map((host) => ({
      source: "/:path*",
      has: [{ type: "host", value: host.replace(/\./g, "\\.") }],
      destination: `https://${canonical}/:path*`,
      permanent: true,
    }));
  },
  images: {
    formats: ["image/avif", "image/webp"],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
      {
        // Static brand assets rarely change; let browsers/CDN cache them instead
        // of re-validating on every page load. Served stale while revalidating.
        source: "/:file(logo.png|favicon.png)",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=86400, stale-while-revalidate=604800",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
