import mongoose from "mongoose";

import { AppError } from "../utils/appError";
import { env } from "./env";

let listenersRegistered = false;

const registerConnectionListeners = (): void => {
  if (listenersRegistered) {
    return;
  }

  mongoose.connection.on("connected", () => {
    console.info("MongoDB connection state: connected");
  });

  mongoose.connection.on("reconnected", () => {
    console.info("MongoDB connection state: reconnected");
  });

  mongoose.connection.on("disconnected", () => {
    console.warn("MongoDB connection state: disconnected");
  });

  mongoose.connection.on("error", (error: Error) => {
    console.error("MongoDB connection state: error", { message: error.message });
  });

  listenersRegistered = true;
};

export const connectDB = async (): Promise<void> => {
  registerConnectionListeners();


  try {
    await mongoose.connect(env.MONGO_URI);
    console.info("MongoDB connected");
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Unknown connection failure";
    throw new AppError(`Unable to connect to MongoDB: ${message}`, 500);
  }
};

export const disconnectDB = async (): Promise<void> => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
};



