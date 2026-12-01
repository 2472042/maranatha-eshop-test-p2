import { Hono } from "hono";
import type { AppDeps } from "./routes/products";
import { productRoutes } from "./routes/products";
import { adminAuthRoutes } from "./routes/admin-auth";
import { requireAdmin } from "./lib/auth";

export function buildApp(deps: AppDeps): Hono {
  const app = new Hono();

  app.get("/health", (c) => c.json({ ok: true }));
  app.route("/api", productRoutes(deps));

  // login/logout/me dilindungi middleware, tapi /api/admin/login harus tetap terbuka:
  // middleware dipasang di app utama, sedangkan login/logout/me didaftarkan SEBELUM middleware dijalankan
  app.route("/api", adminAuthRoutes(deps));

  app.use("/api/admin/*", requireAdmin(deps.env));

  return app;
}
