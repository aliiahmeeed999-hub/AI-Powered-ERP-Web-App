declare module "../../server/routes/auth.js" {
  import type { Router } from "express";
  const router: Router;
  export default router;
}

declare module "../../../server/routes/auth.js" {
  import type { Router } from "express";
  const router: Router;
  export default router;
}

declare module "../../../server/routes/clients.js" {
  import type { Router } from "express";
  const router: Router;
  export default router;
}

declare module "../../../server/routes/products.js" {
  import type { Router } from "express";
  const router: Router;
  export default router;
}

declare module "../../../server/routes/documents.js" {
  import type { Router } from "express";
  const router: Router;
  export default router;
}

declare module "../../../server/routes/ai.js" {
  import type { Router } from "express";
  const router: Router;
  export default router;
}

declare module "../../../server/routes/dashboard.js" {
  import type { Router } from "express";
  const router: Router;
  export default router;
}

declare module "../../../server/routes/analytics.js" {
  import type { Router } from "express";
  const router: Router;
  export default router;
}

declare module "../../../server/routes/settings.js" {
  import type { Router } from "express";
  const router: Router;
  export default router;
}

declare module "../../../server/routes/search.js" {
  import type { Router } from "express";
  const router: Router;
  export default router;
}

declare module "../../../server/routes/notifications.js" {
  import type { Router } from "express";
  const router: Router;
  export default router;
}

declare module "../../../server/routes/users.js" {
  import type { Router } from "express";
  const router: Router;
  export default router;
}

declare module "../../../server/db/database.js" {
  export const db: unknown;
}

declare module "../../../server/middleware/auth.js" {
  import type { RequestHandler } from "express";
  export const requireAuth: RequestHandler;
}
