import type { CorsOptions } from "cors";

import { env } from "./env";

const developmentOrigins = [
  "http://localhost:5173",
  "http://localhost:3000",
  "http://localhost:8081",
  "exp://localhost:8081",
];

const productionOrigins = [
  "https://agi-gold-website.vercel.app",
];

export const allowedOrigins = new Set([
  env.CLIENT_ADMIN_URL,
  ...productionOrigins,
  ...(env.NODE_ENV === "development" ? developmentOrigins : []),
]);

export const corsOptions: CorsOptions = {
  credentials: true,
  origin(origin, callback) {
    if (!origin || allowedOrigins.has(origin)) {
      callback(null, true);
      return;
    }

    callback(new Error("Origin is not allowed by CORS"));
  },
};
