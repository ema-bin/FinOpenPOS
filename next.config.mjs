const isDev = process.env.NODE_ENV !== "production";

/**
 * Next inserta scripts inline sin nonce, por eso script-src lleva 'unsafe-inline'.
 * Las imágenes y los fliers que se exportan pueden venir de cualquier origen HTTPS.
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  `connect-src 'self' data: blob: https: wss:${isDev ? " http: ws:" : ""}`,
  "worker-src 'self' blob:",
  "frame-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

const commonHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  async headers() {
    return [
      {
        source: "/((?!tv/).*)",
        headers: [
          ...commonHeaders,
          { key: "Content-Security-Policy", value: `${contentSecurityPolicy}; frame-ancestors 'self'` },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
        ],
      },
      {
        // Las pantallas no usan sesión y pueden estar embebidas en un reproductor.
        source: "/tv/:path*",
        headers: [...commonHeaders, { key: "Content-Security-Policy", value: contentSecurityPolicy }],
      },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "wzwdmxpifdaihvvuhmwz.supabase.co",
      },
      {
        protocol: "https",
        hostname: "hafmbknsmdooywavlfib.supabase.co",
      },
    ],
  },
  async redirects() {
    return [
      { source: "/producto", destination: "/home", permanent: true },
      { source: "/producto/:path*", destination: "/home", permanent: true },
    ];
  },
  // Configuración para mejorar el hot-reload y evitar problemas de cache
  webpack: (config, { dev, isServer }) => {
    if (dev && !isServer) {
      // Mejorar el hot-reload con polling
      config.watchOptions = {
        poll: 1000,
        aggregateTimeout: 300,
      };
    }
    
    // Asegurar resolución correcta de módulos (importante para case sensitivity en Linux)
    config.resolve = {
      ...config.resolve,
      extensions: ['.js', '.jsx', '.ts', '.tsx', '.json'],
    };
    
    return config;
  },
};

export default nextConfig;
