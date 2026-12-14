import { selectTestDatabase } from "./helpers/databaseSafety";

const selection = selectTestDatabase();

console.info(`Automated tests database source: ${selection.source}`);