/** @type {import('next').NextConfig} */
const nextConfig = {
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
