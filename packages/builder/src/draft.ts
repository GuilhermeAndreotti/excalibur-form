/**
 * A field while it's being edited. It may be incomplete or invalid (an empty
 * label, `min > max`...) until `parseSchema` accepts it.
 */
export interface DraftField {
	readonly id: string;
	readonly type: string;
	readonly [prop: string]: unknown;
}

/** The schema while it's being edited. `parseSchema` turns it into a `FormSchema`. */
export interface DraftSchema {
	readonly id: string;
	readonly version: number;
	readonly fields: readonly DraftField[];
	readonly [prop: string]: unknown;
}

/** Properties to change. `undefined` removes the property. */
export type Patch = Readonly<Record<string, unknown>>;

export function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Copy of `target` with the patch applied (`undefined` removes the key). */
export function applyPatch<T extends object>(target: T, patch: Patch): T {
	const next: Record<string, unknown> = { ...(target as object) };
	for (const [key, value] of Object.entries(patch)) {
		if (value === undefined) Reflect.deleteProperty(next, key);
		else {
			// defineProperty: a key like "__proto__" becomes an own property.
			Object.defineProperty(next, key, {
				value,
				enumerable: true,
				writable: true,
				configurable: true,
			});
		}
	}
	return next as T;
}

/** Deep equality for JSON values (key order doesn't matter). */
export function jsonEqual(a: unknown, b: unknown): boolean {
	if (Object.is(a, b)) return true;
	if (Array.isArray(a)) {
		return (
			Array.isArray(b) &&
			a.length === b.length &&
			a.every((item: unknown, i) => jsonEqual(item, b[i]))
		);
	}
	if (isRecord(a) && isRecord(b)) {
		const keys = Object.keys(a);
		return (
			keys.length === Object.keys(b).length &&
			keys.every(
				(key) => Object.hasOwn(b, key) && jsonEqual(a[key], b[key]),
			)
		);
	}
	return false;
}

/** The `options` array of a field, or `[]`. */
export function optionsOf(field: DraftField | undefined): readonly unknown[] {
	const options = field?.['options'];
	return Array.isArray(options) ? options : [];
}

/** Moves an item, returning a new array. */
export function moveItem<T>(
	list: readonly T[],
	from: number,
	to: number,
): readonly T[] {
	if (from === to || list[from] === undefined) return list;
	const next = [...list];
	const [item] = next.splice(from, 1);
	next.splice(to, 0, item as T);
	return next;
}
