import type { Product } from 'shared';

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
