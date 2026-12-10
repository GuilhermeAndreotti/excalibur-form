export type IdKind = 'field' | 'option';

/** Makes a new id for a field or an option. */
export type IdGenerator = (kind: IdKind) => string;

const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyz';

/**
 * Random ids like `f_k3j9x2ma` (fields) and `o_0c7hd1qz` (options). They are
 * never reused, so answers saved for a deleted field can't be mistaken for a
 * new one. For readable export names, set the field's `key`.
 */
export const randomId: IdGenerator = (kind) => {
	const bytes = crypto.getRandomValues(new Uint8Array(8));
	let suffix = '';
	for (const byte of bytes) suffix += ALPHABET.charAt(byte % ALPHABET.length);
	return `${kind === 'field' ? 'f' : 'o'}_${suffix}`;
};

/** An id from `generate` that isn't in `taken`. */
export function uniqueId(
	generate: IdGenerator,
	kind: IdKind,
	taken: ReadonlySet<string>,
): string {
	for (let attempt = 0; attempt < 20; attempt++) {
		const id = generate(kind);
		if (!taken.has(id)) return id;
	}
	// A deterministic generator keeps repeating itself: add a counter.
	return withSuffix(generate(kind), taken);
}

function withSuffix(base: string, taken: ReadonlySet<string>): string {
	if (!taken.has(base)) return base;
	let n = 2;
	while (taken.has(`${base}_${n}`)) n += 1;
	return `${base}_${n}`;
}

/**
 * A readable export key from a label: `"Plate number?"` → `plate_number`,
 * `"Possui multas?"` → `possui_multas`. Gets a `_2`, `_3`... suffix when the
 * key is in `taken`.
 */
export function keyFromLabel(
	label: string,
	taken: ReadonlySet<string>,
): string {
	const slug = label
		.normalize('NFD')
		.replace(/\p{M}/gu, '') // accents split off by NFD
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '_')
		.slice(0, 48)
		.replace(/^_+/, '')
		.replace(/_+$/, '');
	const base =
		slug === '' ? 'field' : /^[a-z]/.test(slug) ? slug : `f_${slug}`;
	return withSuffix(base, taken);
}
