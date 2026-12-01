import { Hono } from "hono";
import type { AppDeps } from "./routes/products";
import { productRoutes } from "./routes/products";

export function buildApp(deps: AppDeps): Hono {
  const app = new Hono();

  app.get("/health", (c) => c.json({ ok: true }));
  app.route("/api", productRoutes(deps));

  return app;
}
