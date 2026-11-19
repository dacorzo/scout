import path from "node:path";
import { loadEnvConfig } from "@next/env";
import type { NextConfig } from "next";

// Load the monorepo's root .env (Next.js only reads .env files from its own folder).
// In Docker there is no parent .env; variables come from docker-compose instead.
loadEnvConfig(path.resolve(process.cwd(), ".."));

const nextConfig: NextConfig = {};

export default nextConfig;
