/** @type {import('next').NextConfig} */
const nextConfig = {
  // Permite levantar un segundo servidor de desarrollo sin pisar el .next del primero.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  reactStrictMode: true,
  // Permite levantar un segundo servidor de desarrollo sin pisar la carpeta `.next` del principal.
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
  experimental: {
    // Las fotos y texturas de las muestras se leen del disco en el servidor: van con la función.
    outputFileTracingIncludes: {
      '/api/mockups/generate': ['./public/mockup-scenes/**/*', './public/mockup-textures/**/*'],
      '/api/mockups/product': ['./public/mockup-scenes/**/*'],
    },
  },
  async redirects() {
    return [
      {
        source: '/sellos/personalizados',
        destination: '/productos',
        permanent: true,
      },
      {
        source: '/productos/sello-personalizado-cuero',
        destination: '/sellos/para-cuero',
        permanent: true,
      },
      {
        source: '/productos/sello-personalizado-madera',
        destination: '/sellos/para-madera',
        permanent: true,
      },
      {
        source: '/productos/sello-para-alimentos',
        destination: '/sellos/para-pan',
        permanent: true,
      },
      {
        source: '/productos/sello-personalizado-ceramica',
        destination: '/sellos/para-ceramica',
        permanent: true,
      },
      {
        source: '/productos/sello-personalizado-lacre',
        destination: '/sellos/para-lacre',
        permanent: true,
      },
      {
        source: '/productos/sello-personalizado-universal',
        destination: '/productos',
        permanent: true,
      },
      {
        source: '/productos/abecedario-bronce-completo',
        destination: '/abecedarios',
        permanent: true,
      },
      {
        source: '/productos/abecedario-bronce-numeros',
        destination: '/abecedarios',
        permanent: true,
      },
    ];
  },
};

module.exports = nextConfig;


