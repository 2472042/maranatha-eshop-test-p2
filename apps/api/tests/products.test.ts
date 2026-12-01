import { describe, test, expect, beforeAll, afterAll } from "bun:test";
import type { Pool } from "mysql2/promise";
import { createPool } from "mysql2/promise";
import { runMigrations } from "../src/db/migrate";
import { seed } from "../src/seed";
import { buildApp } from "../src/app";
import type { Env } from "../src/env";

const TEST_URL = "mysql://root:root@localhost:3308/maranatha_test";

let pool: Pool;

beforeAll(async () => {
  process.env.DATABASE_URL = TEST_URL;
  await runMigrations();
  await seed();
  pool = createPool({ uri: TEST_URL, allowPublicKeyRetrieval: true });
});

afterAll(async () => {
  await pool.end();
});

const env: Env = {
  adminPassword: "secret-admin",
  adminSessionSecret: "test-secret",
  shippingFlatFee: 15000,
  bankName: "BCA",
  bankAccountNumber: "1234567890",
  bankAccountHolder: "PT Test",
  s3Bucket: "maranatha",
  s3Region: "us-east-1",
  s3PublicBaseUrl: "http://localhost:9000/maranatha",
  awsAccessKeyId: "test",
  awsSecretAccessKey: "test",
};

describe("GET /api/products", () => {
  test("returns only active products", async () => {
    const app = buildApp({ pool, env });
    const res = await app.request("/api/products");
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      items: { id: number; name: string; price: number; stock: number; imageUrl: string; isActive: boolean }[];
    };
    expect(body.items.length).toBe(8);
    for (const p of body.items) {
      expect(p.isActive).toBe(true);
      expect(p.price).toBeGreaterThan(0);
      expect(typeof p.imageUrl).toBe("string");
    }
  });
});

describe("GET /api/products/:id", () => {
  test("returns product detail by id", async () => {
    const app = buildApp({ pool, env });
    const list = (await (await app.request("/api/products")).json()) as { items: { id: number }[] };
    const first = list.items[0]!;
    const res = await app.request(`/api/products/${first.id}`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { id: number; name: string; description: string };
    expect(body.id).toBe(first.id);
    expect(typeof body.name).toBe("string");
    expect(typeof body.description).toBe("string");
  });

  test("404 for unknown id", async () => {
    const app = buildApp({ pool, env });
    const res = await app.request("/api/products/9999");
    expect(res.status).toBe(404);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("NOT_FOUND");
  });

  test("404 for inactive product", async () => {
    const app = buildApp({ pool, env });
    // arsipkan satu produk langsung di db
    const [rows] = await pool.query<{ id: number }[]>("SELECT id FROM products LIMIT 1");
    const id = rows[0]!.id;
    await pool.query("UPDATE products SET is_active = 0 WHERE id = ?", [id]);
    const res = await app.request(`/api/products/${id}`);
    expect(res.status).toBe(404);
    await pool.query("UPDATE products SET is_active = 1 WHERE id = ?", [id]);
  });
});

describe("GET /health", () => {
  test("returns ok", async () => {
    const app = buildApp({ pool, env });
    const res = await app.request("/health");
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean };
    expect(body.ok).toBe(true);
  });
});
