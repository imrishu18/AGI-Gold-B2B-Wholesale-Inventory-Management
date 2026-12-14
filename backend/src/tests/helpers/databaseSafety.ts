import dotenv from "dotenv";

dotenv.config({ quiet: true });

export type TestDatabaseSelection = {
  source: "MONGO_URI";
  uri: string;
  databaseName: string;
};

const dangerousDatabaseNames = /(^|[_-])(prod|production|live)([_-]|$)/i;

const databaseNameFromUri = (uri: string): string => {
  const withoutQuery = uri.split("?")[0] ?? "";
  const authorityStart = withoutQuery.indexOf("://");
  const pathStart = authorityStart >= 0 ? withoutQuery.indexOf("/", authorityStart + 3) : withoutQuery.lastIndexOf("/");
  const databaseName = decodeURIComponent(pathStart >= 0 ? withoutQuery.slice(pathStart + 1) : "").trim();
  if (!databaseName) {
    throw new Error("Refusing to run tests against a URI with missing or empty database name.");
  }
  return databaseName;
};

export const selectTestDatabase = (
  environment: NodeJS.ProcessEnv = process.env,
): TestDatabaseSelection => {
  if (environment.NODE_ENV?.trim().toLowerCase() === "production") {
    throw new Error("Refusing to run tests in production environment.");
  }

  const uri = environment.MONGO_URI?.trim();
  if (!uri) {
    throw new Error("MONGO_URI is required for automated integration tests.");
  }

  const databaseName = databaseNameFromUri(uri);
  if (dangerousDatabaseNames.test(databaseName)) {
    throw new Error(
      "Refusing to run tests against a production-like database name.",
    );
  }

  if (
    !databaseName.toLowerCase().includes("test") &&
    !databaseName.toLowerCase().includes("mock")
  ) {
    throw new Error(
      "Refusing to run tests against a database without a safe test marker.",
    );
  }

  return {
    source: "MONGO_URI",
    uri,
    databaseName,
  };
};