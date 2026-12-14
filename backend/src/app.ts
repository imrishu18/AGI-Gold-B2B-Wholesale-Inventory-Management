import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import morgan from "morgan";

import { corsOptions } from "./config/cors";
import { env } from "./config/env";
import { errorHandler } from "./middleware/error.middleware";
import { notFound } from "./middleware/notFound.middleware";
import { apiRateLimiter } from "./middleware/rateLimit.middleware";
import { apiRouter } from "./routes";
import { healthRouter } from "./routes/health.routes";

export const app = express();
app.set("trust proxy", 1);

app.use(helmet());
app.use(cors(corsOptions));
app.use(morgan(env.NODE_ENV === "development" ? "dev" : "combined"));
app.use("/healthz", healthRouter);
app.use("/api/v1/health", healthRouter); // Retained for Render Health Check until dashboard is updated to /healthz
app.use("/api/v1", apiRateLimiter);
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));
app.use(cookieParser());

app.use("/api/v1", apiRouter);

app.use(notFound);
app.use(errorHandler);





