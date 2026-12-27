import { defineServerModule } from "@aihot/backend/modules";
import { registerEditorial } from "./api/routes.ts";
export default defineServerModule({
  name: "editorial-workbench",
  http: registerEditorial,
  // User-owned research records and their edit history have no time-based expiry.
  tables: { editorial_topics: "core", editorial_evidence: "core", editorial_history: "core" },
});
