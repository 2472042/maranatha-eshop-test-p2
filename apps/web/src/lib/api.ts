import type { Product, Order, CreateOrderInput } from 'shared';

const API_INTERNAL_URL = process.env.API_INTERNAL_URL ?? 'http://localhost:8787';

/** Fetch untuk SSR (server-side): langsung ke API internal. */
export async function loadProducts(): Promise<Product[]> {
	const res = await fetch(`${API_INTERNAL_URL}/api/products`);
	if (!res.ok) return [];
	const body = (await res.json()) as { items: Product[] };
	return body.items;
}

export async function loadProduct(id: number): Promise<Product | null> {
	const res = await fetch(`${API_INTERNAL_URL}/api/products/${id}`);
	if (!res.ok) return null;
	return (await res.json()) as Product;
}

export async function loadOrder(code: string): Promise<Order | null> {
	const res = await fetch(`${API_INTERNAL_URL}/api/orders/${code}`);
	if (!res.ok) return null;
	return (await res.json()) as Order;
}

/** Fetch dari browser: lewat path /api (proxy dev, reverse proxy prod). */
export async function createOrder(
	input: CreateOrderInput
): Promise<{ ok: true; code: string } | { ok: false; error: string; items?: { productId: number; available: number }[] }> {
	const res = await fetch('/api/orders', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(input)
	});
	const body = (await res.json()) as { code?: string; error?: string; items?: { productId: number; available: number }[] };
	if (res.ok && body.code) return { ok: true, code: body.code };
	return { ok: false, error: body.error ?? 'INTERNAL', items: body.items };
}
