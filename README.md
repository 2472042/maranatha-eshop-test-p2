# Maranatha — Toko Online Sederhana

Toko online monorepo: API Hono + MySQL (Drizzle) dan frontend SvelteKit.
Pembayaran **manual**: checkout → order `pending` dengan instruksi transfer → admin approve/cancel.

## Struktur

```
apps/api    Hono API (port 8787), Drizzle + MySQL, admin & member auth, presign upload S3
apps/web    SvelteKit 3 (port 5173), SSR + cart localStorage, proxy /api di dev
packages/shared  Tipe & schema zod bersama
scripts/smoke.sh  E2E smoke (order → approve → paid)
```

## Jalankan dev

```bash
docker compose up -d mysql          # + --profile dev untuk MinIO
cp .env.example .env                # sesuaikan
bun install
bun run db:migrate && bun run db:seed
bun run dev                         # api :8787, web :5173
```

Admin: `/admin`, password dari `ADMIN_PASSWORD` (default `admin123`).
Member demo: `demo@maranatha.dev` / `demo1234`.

## Smoke E2E

```bash
scripts/smoke.sh http://localhost:5173   # atau URL deploy
```

## Deploy Docker

```bash
docker compose --profile deploy build
docker compose --profile deploy up -d         # mysql + api + web + migrate-seed
docker compose --profile dev up -d minio minio-init   # jika pakai upload gambar
```

Web di :3000, API di :8787. `migrate-seed` berjalan sekali saat start.

## Alur order

1. Belanja → cart (localStorage) → checkout → `POST /api/orders`
2. Stok dikurangi saat order dibuat; status `pending`, instruksi transfer muncul di `/order/:code`
3. Admin approve → `paid`; cancel → stok dikembalikan
