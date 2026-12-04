# Testing — Maranatha

Panduan menjalankan dan menulis test di repo ini. Semua perintah di dokumen ini sudah dicoba dan sesuai dengan kode saat ini.

Ringkasan:

| Jenis | Lokasi | Framework | Jumlah | Butuh |
|---|---|---|---|---|
| Unit | `apps/api/tests/unit/*.test.ts` | `bun:test` | 43 test | tidak butuh DB / jaringan |
| Integration | `apps/api/tests/*.test.ts` | `bun:test` | 57 test | MySQL test di port **3308** |
| E2E | `apps/web/e2e/*.spec.ts` | Playwright | 11 test | MySQL dev di port **3306** (sudah migrate + seed), API + web jalan |

Piramida: unit paling banyak dan paling cepat, integration menguji API + database nyata, E2E hanya skenario utama lewat browser.

---

## 1. Peta test

### Unit — `apps/api/tests/unit/`

| File | Yang diuji | Jumlah | DB? | Jaringan? |
|---|---|---|---|---|
| `order-code.test.ts` | `generateOrderCode()`: format `ORD-` + 8 karakter, tanpa `I/O/0/1`, hasil acak | 3 | – | – |
| `auth.test.ts` | `adminToken` stabil per secret; `adminPasswordMatches` benar/salah, panjang berbeda tidak throw | 5 | – | – |
| `member-session.test.ts` | `memberToken` konsisten; `memberIdFromCookie` → id benar / `null` (tanpa cookie, cookie palsu, secret lain) | 7 | – | – |
| `s3.test.ts` | `createS3Presigner`: tolak non-gambar (`INVALID_CONTENT_TYPE`), key `products/<uuid>-<nama>`, `publicUrl` | 8 | – | – (presign ditandatangani lokal) |
| `env.test.ts` | `envFromProcess()`: env lengkap → objek `Env`, default env opsional, env wajib hilang → `env <KEY> is required` | 12 | – | – |
| `shared-schema.test.ts` | `createOrderSchema` (package `shared`): email, qty 1–99, alamat ≥ 10, `productId` > 0, field harga di-strip | 8 | – | – |

### Integration — `apps/api/tests/`

| File | Yang diuji | Jumlah | DB? | Jaringan? |
|---|---|---|---|---|
| `db.test.ts` | schema + seed: 8 produk aktif, seed idempotent, `orders.code` unik, member demo | 4 | ✔ | – |
| `products.test.ts` | `GET /api/products` (hanya aktif), `GET /api/products/:id` (404 untuk tidak ada/nonaktif), `GET /health` | 5 | ✔ | – |
| `orders.test.ts` | `POST /api/orders`: total dihitung server, snapshot item, `PRODUCT_UNAVAILABLE`, `OUT_OF_STOCK`, `VALIDATION`, retry kode duplikat, `memberId` member vs guest, qty 99/100, `GET /api/orders/:code` (tanpa PII, tanggal ISO) | 17 | ✔ | – |
| `admin-auth.test.ts` | login admin, cookie HttpOnly + SameSite, endpoint terlindungi, logout | 6 | ✔ | – |
| `admin-orders.test.ts` | approve (stok berkurang, `paidAt`), approve ulang `INVALID_STATE`, stok kurang `OUT_OF_STOCK`, cancel, list + filter, format tanggal | 9 | ✔ | – |
| `admin-products.test.ts` | CRUD produk admin, arsip/aktif terlihat di endpoint publik, presign upload | 10 | ✔ | – (presign lokal) |
| `member-auth.test.ts` | register (auto-login), login, `me`, logout | 6 | ✔ | – |
| `setup.ts` | **bukan test** — helper `setupTestDb`, `getTestPool`, `resetToSeed`, `teardownTestDb` | – | | |

### E2E — `apps/web/e2e/`

| File | Skenario | Jumlah |
|---|---|---|
| `storefront.spec.ts` | home & `/products` menampilkan kartu produk dengan **JavaScript dimatikan** (membuktikan SSR); klik kartu → detail | 3 |
| `cart.spec.ts` | tambah ke cart → badge bertambah → tetap setelah reload (localStorage) → hapus | 1 |
| `checkout.spec.ts` | checkout → `/order/:code` → "Menunggu Pembayaran" + instruksi transfer; cart kosong | 2 |
| `admin.spec.ts` | password salah; login admin → Approve → order "Sudah Dibayar" | 2 |
| `member.spec.ts` | register → logout → login → logout; password salah; email sudah dipakai | 3 |
| `helpers.ts` | **bukan test** — `open`, `productCards`, `addFirstProductToCart`, `checkout` | – |

---

## 2. Cara menjalankan

### Prasyarat (sekali)

```bash
bun install                              # dari root repo
docker compose up -d mysql-test          # MySQL test :3308 (untuk integration)
```

### Unit + integration (API)

Jalankan **dari folder `apps/api`** (lihat [Pemecahan masalah](#6-pemecahan-masalah-umum) kenapa):

```bash
cd apps/api
bun test                                  # semua: unit + integration (100 test, ±5 detik)
bun test ./tests/unit                     # unit saja — tidak butuh Docker/MySQL
bun test ./tests/*.test.ts                # integration saja
bun test ./tests/orders.test.ts           # satu file
bun test -t "memberId"                    # hanya test yang namanya mengandung "memberId"
bun test --watch ./tests/unit             # jalan ulang otomatis saat file berubah
```

Tidak perlu migrate/seed manual: `setupTestDb()` di `tests/setup.ts` menjalankan migrasi + seed ke `maranatha_test` setiap kali file test dimulai.

### Typecheck

```bash
bun run typecheck                         # tsc --noEmit untuk apps/api (termasuk file test)
bun run --filter web check                # svelte-check untuk apps/web
```

> `bun run check --filter web` (yang tertulis di beberapa tempat) **tidak** jalan di Bun — flag `--filter` harus sebelum nama script.

### E2E (Playwright)

Prasyarat tambahan:

```bash
docker compose up -d mysql                # MySQL dev :3306
cd apps/api
bun --env-file=../../.env run src/db/migrate.ts   # sekali, membuat tabel
bun --env-file=../../.env run src/seed.ts         # sekali, isi 8 produk + member demo
cd ../web
bunx playwright install chromium          # sekali per laptop, download browser
```

Menjalankan:

```bash
cd apps/web
bunx playwright test                      # semua (11 test, ±30 detik)
bunx playwright test e2e/cart.spec.ts     # satu file
bunx playwright test -g "approve"         # filter berdasarkan nama test
bunx playwright test --headed             # browser terlihat
bunx playwright test --ui                 # mode UI interaktif (debug)
bunx playwright test --reporter=html      # buat laporan HTML (lokal default-nya reporter "list")
bunx playwright show-report               # buka laporan HTML terakhir
```

`playwright.config.ts` otomatis menyalakan API (:8787) dan web (:5173) lewat `bun run dev` jika belum jalan; jika sudah jalan (`bun --env-file=.env run dev`), server itu dipakai ulang. Config juga membaca `.env` di root; tanpa `.env` dipakai nilai default `.env.example`.

> ⚠️ E2E menulis ke **database dev** (:3306): membuat order, meng-approve (stok berkurang), dan mendaftarkan member `e2e-…@example.com`. Jika stok habis setelah banyak run, kosongkan tabel lalu seed ulang.

### Variabel environment yang relevan

| Variabel | Dipakai oleh | Catatan |
|---|---|---|
| — (hardcoded) | integration test | DSN `mysql://root:root@localhost:3308/maranatha_test` ditulis langsung di `tests/setup.ts` (`TEST_URL`). |
| `DATABASE_URL_TEST` | **tidak dipakai** | Ada di `.env.example`, tapi tidak dibaca kode mana pun. Mengubahnya tidak berpengaruh. |
| `DATABASE_URL` | E2E (API dev), migrate/seed | Default `mysql://root:root@localhost:3306/maranatha`. `setupTestDb()` menimpanya ke `TEST_URL` saat integration test. |
| `ADMIN_PASSWORD`, `BANK_NAME`, `BANK_ACCOUNT_NUMBER` | E2E | Dibaca test untuk login admin & cek instruksi transfer. |
| `CI` | Playwright | Jika di-set: retry 2×, tidak memakai ulang server, reporter HTML. |

Unit & integration test **tidak** membaca `.env`: setiap file membuat objek `Env` sendiri.

---

## 3. Cara menulis test baru

### 3a. Unit test

Untuk fungsi murni di `src/lib/`, `src/env.ts`, atau schema di `packages/shared`. Aturan: **jangan** sentuh DB/jaringan, **jangan** impor `src/index.ts` (butuh env) atau `tests/setup.ts`.

```ts
// apps/api/tests/unit/<modul>.test.ts
import { describe, expect, test } from "bun:test";
import { generateOrderCode } from "../../src/lib/order-code";

describe("generateOrderCode", () => {
  test("format ORD- + 8 karakter", () => {
    expect(generateOrderCode()).toMatch(/^ORD-[A-Z2-9]{8}$/);
  });
});
```

- Butuh `Context` Hono (mis. fungsi yang membaca cookie)? Buat app kecil tanpa DB — lihat `tests/unit/member-session.test.ts`.
- Mengubah `process.env`? Simpan salinan di `beforeEach` dan kembalikan di `afterEach` — lihat `tests/unit/env.test.ts`.

### 3b. Integration test (API + MySQL)

Pola wajib (jangan buat pola kedua): `buildApp({ pool, env })` + `app.request(...)` **in-process** — tidak ada server/port yang dinyalakan. Contoh lengkap berdasarkan `tests/admin-auth.test.ts` (setup, env, dan test pertama sama persis):

```ts
import { describe, test, expect, beforeAll, afterAll } from "bun:test";
import { setupTestDb, getTestPool, teardownTestDb, resetToSeed } from "./setup";
import { buildApp } from "../src/app";
import { adminToken, ADMIN_COOKIE } from "../src/lib/auth";
import { memberToken, MEMBER_COOKIE } from "../src/lib/member-session";
import type { Env } from "../src/env";

let pool: ReturnType<typeof getTestPool>;

beforeAll(async () => {
  await setupTestDb();   // migrate + seed ke maranatha_test, buat pool
  pool = getTestPool();
});

afterAll(async () => {
  await teardownTestDb(); // tutup pool
});

// env literal milik test — jangan baca process.env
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

// login dipalsukan: buat cookie langsung, tanpa request /login
const adminCookie = `${ADMIN_COOKIE}=${adminToken(env.adminSessionSecret)}`;

describe("admin auth", () => {
  test("wrong password -> 401 without cookie", async () => {
    const app = buildApp({ pool, env });
    const res = await app.request("/api/admin/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ password: "wrong" }),
    });
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "WRONG_PASSWORD" }); // assert kode persis
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  test("endpoint admin dengan cookie valid -> 200", async () => {
    const app = buildApp({ pool, env });
    const res = await app.request("/api/admin/orders", { headers: { cookie: adminCookie } });
    expect(res.status).toBe(200);
  });

  test("order member tersimpan dengan memberId", async () => {
    const demoId = await resetToSeed(); // isolasi: DB kembali ke kondisi seed, return id member demo
    const memberCookie = `${MEMBER_COOKIE}=${memberToken(env.adminSessionSecret, demoId)}`;
    // ... app.request("/api/orders", { method: "POST", headers: { cookie: memberCookie, ... }, body })
  });
});
```

Tips:

- **Isolasi data**: panggil `await resetToSeed()` di awal test yang bergantung pada jumlah/isi data (stok, jumlah produk, urutan order). Jangan dipanggil di setiap test — tiap panggilan menghapus & mengisi ulang semua tabel. Semua file test memakai **satu** database `maranatha_test`, jadi jangan berasumsi DB kosong.
- **Query langsung ke DB** untuk verifikasi: beri tipe `RowDataPacket` agar lolos typecheck:
  ```ts
  import type { RowDataPacket } from "mysql2/promise";
  const [[row]] = await pool.query<(RowDataPacket & { stock: number })[]>(
    "SELECT stock FROM products WHERE id = ?", [id]
  );
  ```
- **Upload/S3**: `buildApp` otomatis membuat presigner dari `env`; untuk mengontrolnya kirim `uploads` sendiri (`buildApp({ pool, env, uploads: createS3Presigner(env) })` atau objek mock `UploadPresigner`).
- **Fungsi acak** (mis. `generateOrderCode`): pakai `spyOn(module, "fungsi").mockReturnValueOnce(...)` dan **selalu** `mockRestore()` di `finally` — lihat test retry di `tests/orders.test.ts`.

### 3c. E2E (Playwright)

```ts
// apps/web/e2e/<fitur>.spec.ts
import { expect, test } from '@playwright/test';
import { addFirstProductToCart, checkout, open } from './helpers';

test('checkout menampilkan instruksi transfer', async ({ page }) => {
  await addFirstProductToCart(page, 1);
  const code = await checkout(page);
  await expect(page.getByText('Menunggu Pembayaran')).toBeVisible();
});
```

Aturan:

- Interaksi seperti pengguna: klik, isi form, cek teks yang **terlihat**. Jangan assert isi DB/localStorage/state internal.
- Selector berdasarkan peran/label/teks: `getByRole`, `getByLabel`, `getByText`. `data-testid` hanya jika tidak ada alternatif (contoh: `cart-badge`).
- Buka halaman lewat `open(page, url)` (menunggu `networkidle`) sebelum mengklik tombol Svelte — kalau JS belum selesai dimuat (hydration), klik tidak diproses.
- Data unik per run (mis. email `e2e-${Date.now()}@example.com`) karena DB dev tidak di-reset.
- Selalu pakai `expect(...).toBeVisible()` / `toHaveText()` (auto-wait), bukan `waitForTimeout`.

---

## 4. Konvensi penamaan & struktur

| Pola | Jenis | Contoh |
|---|---|---|
| `apps/api/tests/unit/<modul>.test.ts` | unit — satu file per modul sumber | `tests/unit/s3.test.ts` ↔ `src/lib/s3.ts` |
| `apps/api/tests/<route>.test.ts` | integration — satu file per modul route | `tests/orders.test.ts` ↔ `src/routes/orders.ts` |
| `apps/web/e2e/<fitur>.spec.ts` | E2E Playwright — satu file per alur pengguna | `e2e/checkout.spec.ts` |
| `tests/setup.ts`, `e2e/helpers.ts` | helper (bukan test) | — |

- `bun test` (dari `apps/api`) mengambil file berakhiran `.test.ts`, `_test.ts`, `.spec.ts`, atau `_spec.ts`; file helper (`setup.ts`) tidak ikut dijalankan. Playwright hanya membaca folder `apps/web/e2e` (`testDir`).
- Nama test menjelaskan **kondisi → hasil**, contoh: `"qty 100 ditolak -> 400 VALIDATION"`, `"unknown code -> 404"`.
- Kelompokkan dengan `describe("<METHOD> <path>", ...)` untuk test endpoint.

---

## 5. Kontrak error

Semua error API berbentuk persis:

```json
{ "error": "KODE" }
```

Satu-satunya tambahan: `OUT_OF_STOCK` saat membuat order membawa `items`. Di test, **assert kode persisnya** (`expect(await res.json()).toEqual({ error: "VALIDATION" })` atau `expect(body.error).toBe("...")`), bukan hanya status HTTP.

| Kode | Status | Kapan |
|---|---|---|
| `VALIDATION` | 400 | body tidak lolos schema zod (order, register/login member, produk admin, presign) |
| `PRODUCT_UNAVAILABLE` | 400 | `POST /api/orders` berisi produk yang tidak ada atau nonaktif |
| `INVALID_CONTENT_TYPE` | 400 | presign upload dengan content-type selain jpeg/png/webp |
| `UNAUTHORIZED` | 401 | endpoint `/api/admin/*` tanpa cookie admin valid; `/api/auth/me` tanpa sesi member |
| `WRONG_PASSWORD` | 401 | `POST /api/admin/login` password salah |
| `WRONG_CREDENTIALS` | 401 | `POST /api/auth/login` email/password member salah |
| `NOT_FOUND` | 404 | produk/order tidak ada (produk nonaktif di endpoint publik juga 404) |
| `EMAIL_TAKEN` | 409 | register dengan email yang sudah terdaftar |
| `OUT_OF_STOCK` | 409 | order: `{ "error": "OUT_OF_STOCK", "items": [{ "productId", "available" }] }`; approve: stok tidak cukup |
| `INVALID_STATE` | 409 | approve/cancel order yang bukan `pending` |
| `INTERNAL` | 500 | kode order gagal dibuat unik (praktis tidak terjadi) |

Catatan: jika kode order tabrakan 3× berturut-turut, error dilempar ulang dan Hono membalas **500 dengan teks** `Internal Server Error` (bukan JSON) — test retry memang hanya meng-assert status 500.

---

## 6. Pemecahan masalah umum

| Gejala | Penyebab | Solusi |
|---|---|---|
| `Error: Can't find meta/_journal.json file` | Test integration dijalankan dari root (`bun run test` / `bun test apps/api/tests`). Migrasi mencari `./drizzle` relatif ke folder aktif. | Jalankan dari `apps/api`: `cd apps/api && bun test`. (Unit test saja aman dari root.) |
| `ECONNREFUSED ...:3308` | Container `mysql-test` belum jalan atau Docker Desktop mati. | Buka Docker Desktop, `docker compose up -d mysql-test`, tunggu status `healthy` (`docker ps`). |
| `ER_ACCESS_DENIED_ERROR` | Port 3308 dipakai MySQL lain dengan password berbeda, atau volume lama dibuat dengan password lain. Test selalu memakai `root:root`. | Cek `docker ps` / proses lain di port 3308; hentikan, atau hapus container+volume test lalu buat ulang. |
| `port is already allocated` saat `docker compose up` | Port 3308 (atau 3306) sudah dipakai proses lain. | Matikan proses tersebut. Port test **hardcoded** di `tests/setup.ts`, jadi mengganti port berarti mengubah `TEST_URL` juga. |
| Test lolos sendirian tapi gagal saat semua dijalankan (flaky) | Data sisa dari file test lain di DB yang sama (contoh: jumlah produk bukan 8). | Panggil `await resetToSeed()` di awal test yang bergantung pada data; jangan berasumsi urutan file. |
| `bun test` gagal setelah test `spyOn` | Mock tidak dikembalikan. | Selalu `spy.mockRestore()` di blok `finally`. |
| Playwright: `Executable doesn't exist ... chromium` | Browser belum di-download. | `cd apps/web && bunx playwright install chromium`. |
| Playwright: halaman produk kosong / `500` | MySQL dev (:3306) mati, atau tabel belum di-migrate/seed. | `docker compose up -d mysql`, lalu migrate + seed (lihat bagian 2). |
| Playwright: klik "Tambah ke Cart" tidak berefek | Klik sebelum hydration selesai. | Buka halaman dengan `open(page, url)` (menunggu `networkidle`). |
| Playwright: login admin gagal | `ADMIN_PASSWORD` di `.env` berbeda dengan server yang sedang jalan. | Restart `bun --env-file=.env run dev` agar memakai `.env` yang sama dengan test. |
| `bun run db:migrate` / `db:seed` error `Invalid URL` di Windows | Script memakai sintaks bash `${DATABASE_URL:-...}` yang tidak diterjemahkan di Windows. | Jalankan langsung: `cd apps/api && bun --env-file=../../.env run src/db/migrate.ts` (lalu `src/seed.ts`). Di Linux/macOS/CI script normal. |

Melihat test yang gagal di Playwright: `bunx playwright show-trace test-results/<folder>/trace.zip` (trace disimpan otomatis untuk test yang gagal).

---

## 7. Test di CI

`.github/workflows/ci.yml` menjalankan semua jenis test pada setiap pull request dan push ke `main`:

- job `api`: `bun run typecheck` → `bun test ./tests/unit` → `bun test ./tests/*.test.ts` (MySQL service di :3308)
- job `web`: `bun run --filter web check`
- job `e2e`: MySQL service :3306 → `db:migrate` + `db:seed` → `bunx playwright test`; laporan & trace di-upload sebagai artifact `playwright-report` jika gagal

Sebelum push, jalankan perintah yang sama secara lokal agar CI tidak merah.
