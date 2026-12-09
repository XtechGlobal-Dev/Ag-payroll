import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Addresses from before single sign-on with Accountant Genie (M3): sign-in pages go to the Accountant
  // Genie sign-in, the old per-role pages to Payroll's start (which opens the last business) or the admin view.
  async redirects() {
    const toLogin = ["/login", "/signup", "/verify-email", "/forgot-password", "/forgot-password/verify", "/reset-password", "/change-password"];
    return [
      ...toLogin.map((source) => ({ source, destination: "/auth/login", permanent: false })),
      { source: "/payroll", destination: "/", permanent: false },
      { source: "/employees", destination: "/", permanent: false },
      { source: "/ca", destination: "/", permanent: false },
      { source: "/ca/:path*", destination: "/", permanent: false },
      { source: "/super-admin", destination: "/admin", permanent: false },
      { source: "/super-admin/:path*", destination: "/admin", permanent: false },
    ];
  },
};

export default nextConfig;
