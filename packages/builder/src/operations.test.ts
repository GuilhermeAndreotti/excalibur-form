import { parseSchema } from '@excalibur-form/core';
import { describe, expect, it } from 'vitest';

import {
	fromRules,
	referencedFields,
	removeNodes,
	pathKey,
	toRuleModel,
} from './conditions.ts';
import { applyPatch, jsonEqual, type DraftSchema } from './draft.ts';
import { keyFromLabel, randomId, uniqueId, type IdGenerator } from './ids.ts';
import { builderMessages, issueMessage, issuePlace } from './messages.ts';
import {
	addOption,
	changeFieldType,
	createField,
	duplicateField,
	groupIssues,
	insertField,
	moveBounds,
	moveField,
	moveOption,
	pruneConditions,
	removeField,
	removeOption,
	updateField,
	updateForm,
	updateOption,
} from './operations.ts';

/** Deterministic ids: f_1, f_2... / o_1, o_2... */
function counter(): IdGenerator {
	const next = { field: 0, option: 0 };
	return (kind) => {
		next[kind] += 1;
		return `${kind === 'field' ? 'f' : 'o'}_${next[kind]}`;
	};
}

const base: DraftSchema = {
	id: 'inspection',
	version: 1,
	fields: [
		{ id: 'has_fines', type: 'boolean', label: 'Any fines?' },
		{
			id: 'fuel',
			type: 'choice',
			label: 'Fuel',
			options: [
				{ id: 'flex', label: 'Flex' },
				{ id: 'diesel', label: 'Diesel' },
				{ id: 'electric', label: 'Electric' },
			],
		},
		{ id: 'km', type: 'number', label: 'KM', min: 0 },
		{
			id: 'notes',
			type: 'longText',
			label: 'Notes',
			showIf: {
				all: [
					{ field: 'has_fines', op: 'eq', value: true },
					{ field: 'fuel', op: 'in', value: ['flex', 'diesel'] },
				],
			},
		},
		{
			id: 'battery',
			type: 'scale',
			label: 'Battery health',
			showIf: { field: 'fuel', op: 'eq', value: 'electric' },
		},
	],
};

const valid = (draft: DraftSchema) => parseSchema(draft).ok;

describe('ids', () => {
	it('makes random ids that are valid schema ids', () => {
		const field = randomId('field');
		const option = randomId('option');
		expect(field).toMatch(/^f_[a-z0-9]{8}$/);
		expect(option).toMatch(/^o_[a-z0-9]{8}$/);
		expect(randomId('field')).not.toBe(field);
	});

	it('skips ids that are taken, even with a generator that repeats', () => {
		expect(uniqueId(counter(), 'field', new Set(['f_1']))).toBe('f_2');
		const stuck: IdGenerator = () => 'same';
		expect(uniqueId(stuck, 'field', new Set(['same', 'same_2']))).toBe(
			'same_3',
		);
	});

	it('turns labels into export keys', () => {
		const none = new Set<string>();
		expect(keyFromLabel('Plate number?', none)).toBe('plate_number');
		expect(keyFromLabel('Possui multas?', none)).toBe('possui_multas');
		expect(keyFromLabel('Ação & Reação', none)).toBe('acao_reacao');
		expect(keyFromLabel('2nd owner', none)).toBe('f_2nd_owner');
		expect(keyFromLabel('???', none)).toBe('field');
		expect(keyFromLabel('KM', new Set(['km', 'km_2']))).toBe('km_3');
		expect(keyFromLabel('x'.repeat(100), none)).toHaveLength(48);
	});
});

describe('draft helpers', () => {
	it('applies patches, removing undefined keys', () => {
		const patched = applyPatch({ a: 1, b: 2 }, { a: undefined, c: 3 });
		expect(patched).toEqual({ b: 2, c: 3 });
		const proto = applyPatch({}, { ['__proto__']: 1 });
		expect(Object.hasOwn(proto, '__proto__')).toBe(true);
	});

	it('compares JSON values deeply, ignoring key order', () => {
		expect(jsonEqual({ a: [1, { b: 2 }] }, { a: [1, { b: 2 }] })).toBe(
			true,
		);
		expect(jsonEqual({ a: 1, b: 2 }, { b: 2, a: 1 })).toBe(true);
		expect(jsonEqual({ a: 1 }, { a: 1, b: 2 })).toBe(false);
		expect(jsonEqual([1, 2], [2, 1])).toBe(false);
		expect(jsonEqual([1], { 0: 1 })).toBe(false);
		expect(jsonEqual(undefined, null)).toBe(false);
	});
});

describe('conditions', () => {
	it('reads conditions as a flat list of rules', () => {
		const rule = { field: 'a', op: 'answered' };
		expect(toRuleModel(undefined)).toEqual({ kind: 'none' });
		expect(toRuleModel(rule)).toEqual({
			kind: 'rules',
			combinator: 'all',
			rules: [rule],
			single: true,
		});
		expect(toRuleModel({ any: [rule, rule] })).toMatchObject({
			kind: 'rules',
			combinator: 'any',
			single: false,
		});
		expect(toRuleModel({ not: rule })).toEqual({ kind: 'advanced' });
		expect(toRuleModel({ all: [{ any: [rule] }] })).toEqual({
			kind: 'advanced',
		});
		expect(toRuleModel({ all: [] })).toEqual({ kind: 'advanced' });
		expect(toRuleModel('nonsense')).toEqual({ kind: 'advanced' });
	});

	it('writes rules back as the simplest condition', () => {
		const a = { field: 'a', op: 'answered' };
		const b = { field: 'b', op: 'answered' };
		expect(fromRules('all', [])).toBeUndefined();
		expect(fromRules('any', [a])).toBe(a);
		expect(fromRules('all', [a, b])).toEqual({ all: [a, b] });
		expect(fromRules('any', [a, b])).toEqual({ any: [a, b] });
	});

	it('lists the fields a condition uses', () => {
		const condition = {
			all: [
				{ field: 'a', op: 'answered' },
				{ not: { any: [{ field: 'b', op: 'answered' }] } },
			],
		};
		expect([...referencedFields(condition)]).toEqual(['a', 'b']);
		expect(referencedFields(undefined).size).toBe(0);
	});

	it('removes nodes, dropping groups left empty', () => {
		const a = { field: 'a', op: 'answered' };
		const condition = { all: [a, { not: a }] };
		expect(
			removeNodes(condition, new Set([pathKey(['all', 1, 'not'])])),
		).toEqual({ all: [a] });
		expect(
			removeNodes(
				condition,
				new Set([pathKey(['all', 0]), pathKey(['all', 1])]),
			),
		).toBeUndefined();
		expect(removeNodes(condition, new Set())).toBe(condition);
	});
});

describe('adding and removing fields', () => {
	it('creates fields with a unique id and the type defaults', () => {
		const field = createField('choice', {
			label: 'Color',
			config: { options: [{ id: 'o_1', label: 'Red' }] },
			generateId: counter(),
			taken: new Set(['f_1']),
		});
		expect(field).toEqual({
			id: 'f_2',
			type: 'choice',
			label: 'Color',
			options: [{ id: 'o_1', label: 'Red' }],
		});
		const draft = insertField(base, field, 1);
		expect(draft.fields[1]).toBe(field);
		expect(insertField(base, field).fields.at(-1)).toBe(field);
		expect(valid(draft)).toBe(true);
	});

	it('removes a field and the rules that use it', () => {
		const draft = removeField(base, 1);
		expect(draft.fields.map((f) => f.id)).toEqual([
			'has_fines',
			'km',
			'notes',
			'battery',
		]);
		expect(draft.fields[2]?.['showIf']).toEqual({
			all: [{ field: 'has_fines', op: 'eq', value: true }],
		});
		expect(draft.fields[3]).not.toHaveProperty('showIf');
		expect(valid(draft)).toBe(true);
		expect(removeField(base, 99)).toBe(base);
	});

	it('leaves rules about other fields alone, even incomplete ones', () => {
		const draft = updateField(base, 3, {
			showIf: {
				all: [
					{ field: 'has_fines', op: 'eq' },
					{ field: 'km', op: 'gt', value: 10 },
				],
			},
		});
		const next = removeField(draft, 2);
		expect(next.fields[2]?.['showIf']).toEqual({
			all: [{ field: 'has_fines', op: 'eq' }],
		});
	});

	it('duplicates a field below it, with a new id and no key', () => {
		const draft = updateField(base, 2, { key: 'odometer' });
		const next = duplicateField(draft, 2, counter());
		expect(next.fields[3]).toEqual({
			id: 'f_1',
			type: 'number',
			label: 'KM',
			min: 0,
		});
		expect(valid(next)).toBe(true);
		expect(duplicateField(base, 99)).toBe(base);
	});
});

describe('moving fields', () => {
	it('keeps fields between what they use and what uses them', () => {
		// has_fines and fuel are used by notes; fuel is used by battery.
		expect(moveBounds(base, 0)).toEqual({ min: 0, max: 2 });
		expect(moveBounds(base, 1)).toEqual({ min: 0, max: 2 });
		expect(moveBounds(base, 2)).toEqual({ min: 0, max: 4 });
		expect(moveBounds(base, 3)).toEqual({ min: 2, max: 4 });
		expect(moveBounds(base, 4)).toEqual({ min: 2, max: 4 });
		expect(moveBounds(base, 99)).toEqual({ min: 99, max: 99 });
	});

	it('clamps moves to the allowed range', () => {
		const ids = (draft: DraftSchema) => draft.fields.map((f) => f.id);
		expect(ids(moveField(base, 2, 0))).toEqual([
			'km',
			'has_fines',
			'fuel',
			'notes',
			'battery',
		]);
		// notes can't go above has_fines/fuel: it stops at index 2.
		expect(ids(moveField(base, 3, 0))).toEqual([
			'has_fines',
			'fuel',
			'notes',
			'km',
			'battery',
		]);
		expect(moveField(base, 0, 0)).toBe(base);
		expect(valid(moveField(base, 4, 2))).toBe(true);
	});
});

describe('changing a field type', () => {
	it('keeps the options between choice types', () => {
		const next = changeFieldType(base, 1, 'multiChoice');
		expect(next.fields[1]).toMatchObject({
			id: 'fuel',
			type: 'multiChoice',
			label: 'Fuel',
		});
		expect(next.fields[1]?.['options']).toHaveLength(3);
		// "eq" doesn't exist for multiChoice; "in" doesn't either.
		expect(next.fields[3]?.['showIf']).toEqual({
			all: [{ field: 'has_fines', op: 'eq', value: true }],
		});
		expect(next.fields[4]).not.toHaveProperty('showIf');
		expect(valid(next)).toBe(true);
	});

	it('carries over what the new type accepts and drops the rest', () => {
		const draft = updateField(
			insertField(base, {
				id: 'email',
				type: 'text',
				label: 'Email',
				format: 'email',
				maxLength: 80,
				placeholder: 'you@example.com',
				required: true,
				key: 'contact',
			}),
			2,
			{ min: 0.5, max: 3 },
		);
		const longText = changeFieldType(draft, 5, 'longText');
		expect(longText.fields[5]).toEqual({
			id: 'email',
			type: 'longText',
			label: 'Email',
			maxLength: 80,
			placeholder: 'you@example.com',
			required: true,
			key: 'contact',
		});
		const scale = changeFieldType(draft, 2, 'scale');
		// 0.5 isn't an integer: dropped. max carries over.
		expect(scale.fields[2]).toEqual({
			id: 'km',
			type: 'scale',
			label: 'KM',
			max: 3,
		});
	});

	it('removes rules that no longer fit the new type', () => {
		const draft = updateField(base, 3, {
			showIf: { field: 'km', op: 'gt', value: 100 },
		});
		const next = changeFieldType(draft, 2, 'boolean');
		expect(next.fields[3]).not.toHaveProperty('showIf');
		expect(valid(next)).toBe(true);
	});

	it('drops answer properties when the field becomes a section', () => {
		const draft = updateField(base, 0, { required: true, key: 'fines' });
		const next = changeFieldType(draft, 0, 'section');
		expect(next.fields[0]).toEqual({
			id: 'has_fines',
			type: 'section',
			label: 'Any fines?',
		});
		expect(next.fields[3]?.['showIf']).toEqual({
			all: [{ field: 'fuel', op: 'in', value: ['flex', 'diesel'] }],
		});
		expect(valid(next)).toBe(true);
	});

	it('uses the defaults of the new type', () => {
		const next = changeFieldType(base, 2, 'choice', {
			config: { options: [{ id: 'o_1', label: 'One' }] },
		});
		expect(next.fields[2]).toEqual({
			id: 'km',
			type: 'choice',
			label: 'KM',
			options: [{ id: 'o_1', label: 'One' }],
		});
		expect(changeFieldType(base, 2, 'number')).toBe(base);
		expect(changeFieldType(base, 99, 'text')).toBe(base);
	});
});

describe('options', () => {
	it('adds, renames and moves options', () => {
		let draft = addOption(base, 1, 'Hybrid', counter());
		expect(draft.fields[1]?.['options']).toContainEqual({
			id: 'o_1',
			label: 'Hybrid',
		});
		draft = updateOption(draft, 1, 3, { label: 'Hybrid car' });
		draft = moveOption(draft, 1, 3, 0);
		expect(draft.fields[1]?.['options']).toEqual([
			{ id: 'o_1', label: 'Hybrid car' },
			{ id: 'flex', label: 'Flex' },
			{ id: 'diesel', label: 'Diesel' },
			{ id: 'electric', label: 'Electric' },
		]);
		expect(moveOption(draft, 1, 0, 0)).toBe(draft);
		expect(updateOption(draft, 1, 99, { label: 'x' })).toBe(draft);
	});

	it('removes an option from the rules that compare with it', () => {
		const withoutDiesel = removeOption(base, 1, 1);
		expect(withoutDiesel.fields[3]?.['showIf']).toEqual({
			all: [
				{ field: 'has_fines', op: 'eq', value: true },
				{ field: 'fuel', op: 'in', value: ['flex'] },
			],
		});
		const withoutElectric = removeOption(base, 1, 2);
		expect(withoutElectric.fields[4]).not.toHaveProperty('showIf');
		const withoutBoth = removeOption(removeOption(base, 1, 0), 1, 0);
		expect(withoutBoth.fields[3]?.['showIf']).toEqual({
			all: [{ field: 'has_fines', op: 'eq', value: true }],
		});
		expect(valid(withoutBoth)).toBe(true);
		expect(removeOption(base, 1, 99)).toBe(base);
	});
});

describe('form and issues', () => {
	it('updates form properties but never the fields', () => {
		const next = updateForm(base, {
			title: 'Inspection',
			fields: [],
		});
		expect(next.title).toBe('Inspection');
		expect(next.fields).toBe(base.fields);
		expect(updateForm(next, { title: undefined })).not.toHaveProperty(
			'title',
		);
	});

	it('groups issues by field', () => {
		const draft = updateField(updateForm(base, { id: '' }), 2, {
			label: '',
		});
		const result = parseSchema(draft);
		expect(result.ok).toBe(false);
		if (result.ok) return;
		const grouped = groupIssues(result.issues);
		expect(grouped.form.map((issue) => issue.path)).toEqual([['id']]);
		expect([...grouped.fields.keys()]).toEqual([2]);
	});

	it('does nothing to valid drafts when pruning', () => {
		expect(pruneConditions(base, new Set(['fuel']))).toBe(base);
	});
});

describe('messages', () => {
	it('falls back to English and accepts overrides', () => {
		expect(builderMessages().addField).toBe('Add field');
		expect(builderMessages('pt-BR').addField).toBe('Adicionar campo');
		expect(builderMessages('es').addField).toBe('Añadir campo');
		expect(builderMessages('fr').addField).toBe('Add field');
		expect(builderMessages('en', { addField: 'New' }).addField).toBe('New');
	});

	it('describes issues and where they are', () => {
		const messages = builderMessages();
		expect(
			issueMessage(
				{ path: ['id'], code: 'required', message: 'dev' },
				messages,
			),
		).toBe('Required');
		expect(
			issueMessage(
				{ path: [], code: 'made_up' as never, message: 'dev text' },
				messages,
			),
		).toBe('dev text');
		expect(issuePlace(['options', 1, 'label'], messages)).toBe('Option 2');
		expect(issuePlace(['maxLength'], messages)).toBe('Maximum length');
		expect(issuePlace(['custom'], messages)).toBe('custom');
		expect(issuePlace([], messages)).toBeUndefined();
	});
});
