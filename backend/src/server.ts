import type { Server } from "node:http";

import { app } from "./app";
import { connectDB, disconnectDB } from "./config/db";
import { env } from "./config/env";
import { expireDueReservations, startReservationExpiryWorker, stopReservationExpiryWorker } from "./services/stockReservation.service";

const HOST = "0.0.0.0";

let server: Server | undefined;
let shuttingDown = false;

const shutdown = async (signal: string, exitCode = 0): Promise<void> => {
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;
  console.info(`${signal} received; shutting down`);

  const forceExitTimer = setTimeout(() => {
    console.error("Graceful shutdown timed out");
    process.exit(1);
  }, 10_000);
  forceExitTimer.unref();

  if (server) {
    await new Promise<void>((resolve, reject) => {
      server?.close((error) => {
        if (error) {
          reject(error);
          return;
        }
        resolve();
      });
    });
  }

  stopReservationExpiryWorker();
  await disconnectDB();
  process.exit(exitCode);
};

const start = async (): Promise<void> => {
  await connectDB();
  await expireDueReservations().catch((error) => {
    console.error("Startup reservation expiry catch-up failed", error instanceof Error ? error.message : error);
  });
  startReservationExpiryWorker();
  server = app.listen(env.PORT, HOST, () => {
    console.info(`Server listening on ${HOST}:${env.PORT}`);
  });
};

process.on("SIGTERM", () => {
  void shutdown("SIGTERM");
});

process.on("SIGINT", () => {
  void shutdown("SIGINT");
});

process.on("unhandledRejection", (reason: unknown) => {
  console.error("Unhandled rejection", reason);
  void shutdown("unhandledRejection", 1);
});

process.on("uncaughtException", (error: Error) => {
  console.error("Uncaught exception", error);
  void shutdown("uncaughtException", 1);
});

void start().catch((error: unknown) => {
  console.error(
    "Server startup failed",
    error instanceof Error ? error.message : error,
  );
  void shutdown("startup failure", 1);
});


