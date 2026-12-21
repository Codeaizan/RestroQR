import type { NextConfig } from "next";

const config: NextConfig = {
  distDir: process.env.RESTROQR_TEST_PORT ? ".next-browser" : ".next",
};

export default config;
