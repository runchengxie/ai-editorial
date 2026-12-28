import { en } from "./shared/locales/en.ts";
import { defineModule } from "@aihot/contracts/modules";
export default defineModule({
  name: "editorial-workbench",
  pages: [
    { path: "editorial", file: "web/board.tsx", admin: true, nav: en.nav },
    { path: "company-evidence", file: "web/review.tsx", admin: true, nav: en.evidenceNav },
    {
      path: "editorial/:id",
      file: "web/topic.tsx",
      admin: true,
      nav: en.topicNav,
    },
  ],
  apiPaths: [/^\/api\/admin\/editorial\//],
});
