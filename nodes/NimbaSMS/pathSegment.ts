export function pathSegment(id: string): string {
	const value = String(id).trim();

	if (['', '.', '..'].includes(value)) {
		throw new Error(`Invalid identifier "${value}"`);
	}

	return encodeURIComponent(value);
}
