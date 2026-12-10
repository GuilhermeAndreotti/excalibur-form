import {
	defaultRegistry,
	parseSchema,
	type LocalizedText,
	type ParseOptions,
	type SchemaIssue,
} from '@excalibur-form/core';

import {
	mapRules,
	nodeAt,
	pathKey,
	referencedFields,
	removeNodes,
} from './conditions.ts';
import {
	applyPatch,
	isRecord,
	moveItem,
	optionsOf,
	type DraftField,
	type DraftSchema,
	type Patch,
} from './draft.ts';
import { randomId, uniqueId, type IdGenerator } from './ids.ts';

// Pure functions over a draft: each returns a new draft and never mutates.
// They keep conditions consistent (removing a field also removes the rules
// that refer to it), so the only problems left are the ones a person has to
// fix, like an empty label.

/** Properties every field has; the rest is type-specific configuration. */
const BASE_PROPS: ReadonlySet<string> = new Set([
	'id',
	'type',
	'key',
	'label',
	'description',
	'required',
	'showIf',
]);

export function fieldIds(draft: DraftSchema): Set<string> {
	return new Set(draft.fields.map((field) => field.id));
}

export interface CreateFieldOptions {
	readonly label: LocalizedText;
	/** Type-specific defaults (e.g. the first options of a `choice`). */
	readonly config?: Patch;
	readonly generateId?: IdGenerator;
	/** Ids already in use. */
	readonly taken?: ReadonlySet<string>;
}

export function createField(
	type: string,
	options: CreateFieldOptions,
): DraftField {
	const id = uniqueId(
		options.generateId ?? randomId,
		'field',
		options.taken ?? new Set(),
	);
	return applyPatch({ id, type, label: options.label }, options.config ?? {});
}

/** Inserts a field at `index` (default: the end). */
export function insertField(
	draft: DraftSchema,
	field: DraftField,
	index: number = draft.fields.length,
): DraftSchema {
	const fields = [...draft.fields];
	fields.splice(index, 0, field);
	return { ...draft, fields };
}

/** Removes a field and the condition rules that refer to it. */
export function removeField(
	draft: DraftSchema,
	index: number,
	options: ParseOptions = {},
): DraftSchema {
	const field = draft.fields[index];
	if (field === undefined) return draft;
	const next = {
		...draft,
		fields: draft.fields.filter((_, i) => i !== index),
	};
	return pruneConditions(next, new Set([field.id]), options);
}

/** Copies a field right below it, with a new id and no `key`. */
export function duplicateField(
	draft: DraftSchema,
	index: number,
	generateId: IdGenerator = randomId,
): DraftSchema {
	const field = draft.fields[index];
	if (field === undefined) return draft;
	const copy = applyPatch(field, {
		id: uniqueId(generateId, 'field', fieldIds(draft)),
		key: undefined,
	});
	return insertField(draft, copy, index + 1);
}

/**
 * Where a field can go without breaking conditions: below every field its
 * `showIf` uses and above every field whose `showIf` uses it.
 */
export function moveBounds(
	draft: DraftSchema,
	index: number,
): { readonly min: number; readonly max: number } {
	const field = draft.fields[index];
	if (field === undefined) return { min: index, max: index };
	const uses = referencedFields(field['showIf']);
	let min = 0;
	let max = draft.fields.length - 1;
	draft.fields.forEach((other, i) => {
		if (i < index && uses.has(other.id)) min = Math.max(min, i + 1);
		if (i > index && referencedFields(other['showIf']).has(field.id)) {
			max = Math.min(max, i - 1);
		}
	});
	return { min, max };
}

/** Moves a field, staying inside `moveBounds`. */
export function moveField(
	draft: DraftSchema,
	from: number,
	to: number,
): DraftSchema {
	const { min, max } = moveBounds(draft, from);
	const target = Math.min(Math.max(to, min), max);
	const fields = moveItem(draft.fields, from, target);
	return fields === draft.fields ? draft : { ...draft, fields };
}

/** Changes properties of a field (`undefined` removes one). */
export function updateField(
	draft: DraftSchema,
	index: number,
	patch: Patch,
): DraftSchema {
	const field = draft.fields[index];
	if (field === undefined) return draft;
	const fields = [...draft.fields];
	fields[index] = applyPatch(field, patch);
	return { ...draft, fields };
}

/** Changes form properties (`title`, `description`, `id`...). */
export function updateForm(draft: DraftSchema, patch: Patch): DraftSchema {
	const { fields: _ignored, ...rest } = patch;
	return applyPatch(draft, rest);
}

export interface ChangeTypeOptions extends ParseOptions {
	/** Defaults of the new type (e.g. the first options of a `choice`). */
	readonly config?: Patch;
}

/**
 * Changes the type of a field. The label, description, visibility and any
 * configuration the new type accepts (options, lengths, placeholder...) carry
 * over. Rules in other fields that no longer fit are removed.
 */
export function changeFieldType(
	draft: DraftSchema,
	index: number,
	type: string,
	options: ChangeTypeOptions = {},
): DraftSchema {
	const field = draft.fields[index];
	if (field === undefined || field.type === type) return draft;
	const registry = options.registry ?? defaultRegistry;
	const answerable = registry.get(type)?.answerable ?? true;
	const defaults = options.config ?? {};

	const next = applyPatch(
		{ id: field.id, type },
		{
			key: answerable ? field['key'] : undefined,
			label: field['label'],
			description: field['description'],
			required: answerable ? field['required'] : undefined,
			showIf: field['showIf'],
			...defaults,
			...carryConfig(field, type, defaults, options),
		},
	);
	const fields = [...draft.fields];
	fields[index] = next;
	return pruneConditions({ ...draft, fields }, new Set([field.id]), options);
}

/**
 * The configuration of `field` that a field of `type` accepts. Found by
 * parsing a probe field and dropping whatever it rejects or ignores.
 */
function carryConfig(
	field: DraftField,
	type: string,
	defaults: Patch,
	options: ParseOptions,
): Patch {
	const candidate: Record<string, unknown> = {};
	for (const [prop, value] of Object.entries(field)) {
		if (!BASE_PROPS.has(prop)) candidate[prop] = value;
	}
	for (let attempt = 0; attempt < 5; attempt++) {
		const probe = applyPatch(
			{ ...defaults },
			{ ...candidate, id: 'probe', type, label: 'probe' },
		);
		const result = parseSchema(
			{ id: 'probe', version: 1, fields: [probe] },
			options,
		);
		if (result.ok) {
			const accepted = result.value.fields[0] ?? {};
			const carried: Record<string, unknown> = {};
			for (const prop of Object.keys(candidate)) {
				if (Object.hasOwn(accepted, prop))
					carried[prop] = candidate[prop];
			}
			return carried;
		}
		const rejected = result.issues
			.map((issue) => issue.path[2])
			.filter(
				(prop): prop is string =>
					typeof prop === 'string' && Object.hasOwn(candidate, prop),
			);
		if (rejected.length === 0) return {};
		for (const prop of rejected) Reflect.deleteProperty(candidate, prop);
	}
	return {};
}

/** Adds an option to a `choice` / `multiChoice` field. */
export function addOption(
	draft: DraftSchema,
	fieldIndex: number,
	label: LocalizedText,
	generateId: IdGenerator = randomId,
): DraftSchema {
	const options = optionsOf(draft.fields[fieldIndex]);
	const taken = new Set(
		options
			.map((option) => (isRecord(option) ? option['id'] : undefined))
			.filter((id): id is string => typeof id === 'string'),
	);
	const option = { id: uniqueId(generateId, 'option', taken), label };
	return updateField(draft, fieldIndex, { options: [...options, option] });
}

export function updateOption(
	draft: DraftSchema,
	fieldIndex: number,
	optionIndex: number,
	patch: Patch,
): DraftSchema {
	const options = [...optionsOf(draft.fields[fieldIndex])];
	const option = options[optionIndex];
	if (!isRecord(option)) return draft;
	options[optionIndex] = applyPatch(option, patch);
	return updateField(draft, fieldIndex, { options });
}

/**
 * Removes an option. Rules that compare against it lose it (`in` lists) or
 * are removed (`eq`, `includes`...).
 */
export function removeOption(
	draft: DraftSchema,
	fieldIndex: number,
	optionIndex: number,
	parseOptions: ParseOptions = {},
): DraftSchema {
	const field = draft.fields[fieldIndex];
	const options = optionsOf(field);
	const option = options[optionIndex];
	if (field === undefined || option === undefined) return draft;
	const optionId = isRecord(option) ? option['id'] : undefined;
	let next = updateField(draft, fieldIndex, {
		options: options.filter((_, i) => i !== optionIndex),
	});
	next = {
		...next,
		fields: next.fields.map((other) =>
			other['showIf'] === undefined
				? other
				: applyPatch(other, {
						showIf: mapRules(other['showIf'], (rule) =>
							rule['field'] === field.id &&
							Array.isArray(rule['value'])
								? {
										...rule,
										value: rule['value'].filter(
											(value: unknown) =>
												value !== optionId,
										),
									}
								: rule,
						),
					}),
		),
	};
	return pruneConditions(next, new Set([field.id]), parseOptions);
}

export function moveOption(
	draft: DraftSchema,
	fieldIndex: number,
	from: number,
	to: number,
): DraftSchema {
	const options = optionsOf(draft.fields[fieldIndex]);
	const moved = moveItem(options, from, to);
	return moved === options
		? draft
		: updateField(draft, fieldIndex, { options: moved });
}

/** Issue codes that mean "this rule no longer makes sense". */
const BROKEN_RULE_CODES: ReadonlySet<string> = new Set([
	'unknown_reference',
	'forward_reference',
	'unsupported_operator',
	'invalid_value',
	'invalid_condition',
]);

const RULE_PROPS: ReadonlySet<unknown> = new Set(['field', 'op', 'value']);

/**
 * Removes the condition rules that refer to one of `ids` and that the schema
 * no longer accepts (the field is gone, changed type, lost an option...).
 * Rules about other fields are left alone, even incomplete ones.
 */
export function pruneConditions(
	draft: DraftSchema,
	ids: ReadonlySet<string>,
	options: ParseOptions = {},
): DraftSchema {
	const result = parseSchema(draft, options);
	if (result.ok) return draft;
	const marked = new Map<number, Set<string>>();
	for (const issue of result.issues) {
		const [root, index, prop, ...rest] = issue.path;
		if (
			root !== 'fields' ||
			typeof index !== 'number' ||
			prop !== 'showIf' ||
			!BROKEN_RULE_CODES.has(issue.code)
		) {
			continue;
		}
		const path = RULE_PROPS.has(rest.at(-1)) ? rest.slice(0, -1) : rest;
		const rule = nodeAt(draft.fields[index]?.['showIf'], path);
		if (!isRecord(rule) || !ids.has(rule['field'] as string)) continue;
		const set = marked.get(index) ?? new Set();
		set.add(pathKey(path));
		marked.set(index, set);
	}
	if (marked.size === 0) return draft;
	return {
		...draft,
		fields: draft.fields.map((field, index) => {
			const paths = marked.get(index);
			return paths === undefined
				? field
				: applyPatch(field, {
						showIf: removeNodes(field['showIf'], paths),
					});
		}),
	};
}

export interface GroupedIssues {
	/** Problems of the form itself (id, title...). */
	readonly form: readonly SchemaIssue[];
	/** Problems by field index. */
	readonly fields: ReadonlyMap<number, readonly SchemaIssue[]>;
}

export function groupIssues(issues: readonly SchemaIssue[]): GroupedIssues {
	const form: SchemaIssue[] = [];
	const fields = new Map<number, SchemaIssue[]>();
	for (const issue of issues) {
		const [root, index] = issue.path;
		if (root === 'fields' && typeof index === 'number') {
			const list = fields.get(index);
			if (list === undefined) fields.set(index, [issue]);
			else list.push(issue);
		} else {
			form.push(issue);
		}
	}
	return { form, fields };
}
