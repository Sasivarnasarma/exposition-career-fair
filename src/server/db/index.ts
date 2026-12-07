import "server-only";
import { createDatabase } from "./factory";

const shared = globalThis as unknown as {
  industrialWeekDb?: ReturnType<typeof createDatabase>;
};
export function getDatabase() {
  shared.industrialWeekDb ??= createDatabase();
  return shared.industrialWeekDb;
}
