/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Database drivers run as plain Node modules rather than being bundled.
  serverExternalPackages: ["pg", "@electric-sql/pglite"],
}

module.exports = nextConfig
