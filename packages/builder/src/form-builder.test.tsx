import {
	accept,
	builtinFieldTypes,
	createRegistry,
	defineFieldType,
	type FieldBase,
	type FormSchema,
} from '@excalibur-form/core';
import {
	act,
	cleanup,
	render,
	renderHook,
	screen,
	within,
} from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { TextControl } from './controls.tsx';
import type { DraftSchema } from './draft.ts';
import { builtinBuilderTypes } from './field-types.ts';
import { FormBuilder } from './form-builder.tsx';
import type { IdGenerator } from './ids.ts';
import type { BuilderFieldType } from './types.ts';
import { useFormBuilder } from './use-form-builder.ts';

afterEach(cleanup);

/** The button that selects a field in the list (not its "Move up: …" actions). */
const fieldButton = (label: string) =>
	screen.getByRole('button', {
		name: new RegExp(`(?<!: )${label.replace(/[?*]/g, '\\$&')}`),
	});

function counter(): IdGenerator {
	const next = { field: 0, option: 0 };
	return (kind) => {
		next[kind] += 1;
		return `${kind === 'field' ? 'f' : 'o'}_${next[kind]}`;
	};
}

const schema: DraftSchema = {
	id: 'inspection',
	version: 1,
	title: 'Inspection',
	fields: [
		{ id: 'has_fines', type: 'boolean', label: 'Any fines?' },
		{
			id: 'fuel',
			type: 'choice',
			label: 'Fuel',
			options: [
				{ id: 'flex', label: 'Flex' },
				{ id: 'diesel', label: 'Diesel' },
			],
		},
		{
			id: 'amount',
			type: 'number',
			label: 'Fines amount',
			showIf: { field: 'has_fines', op: 'eq', value: true },
		},
	],
};

function setup(props: Partial<Parameters<typeof FormBuilder>[0]> = {}) {
	const onChange = vi.fn<(schema: FormSchema) => void>();
	const user = userEvent.setup();
	const view = render(
		<FormBuilder
			value={schema}
			onChange={onChange}
			generateId={counter()}
			{...props}
		/>,
	);
	const last = () => onChange.mock.lastCall?.[0];
	const fieldList = () =>
		within(screen.getByRole('region', { name: 'Fields' }));
	const editor = () => within(screen.getByRole('region', { name: 'Type' }));
	const preview = () =>
		within(screen.getByRole('region', { name: 'Preview' }));
	return { onChange, user, last, fieldList, editor, preview, ...view };
}

describe('<FormBuilder>', () => {
	it('lists the fields, edits the first one and previews the form', () => {
		const { fieldList, editor, preview } = setup();
		const items = fieldList().getAllByRole('listitem');
		expect(items.map((item) => item.textContent)).toEqual([
			expect.stringContaining('Any fines?'),
			expect.stringContaining('Fuel'),
			expect.stringContaining('Fines amount'),
		]);
		expect(editor().getByLabelText('Question')).toHaveProperty(
			'value',
			'Any fines?',
		);
		expect(preview().getByText('Inspection')).toBeDefined();
		expect(preview().getByRole('radio', { name: 'Yes' })).toBeDefined();
	});

	it('adds a field below the selected one and selects it', async () => {
		const { user, last, editor, fieldList } = setup();
		await user.click(screen.getByRole('button', { name: '+ Short text' }));
		expect(last()?.fields.map((f) => f.id)).toEqual([
			'has_fines',
			'f_1',
			'fuel',
			'amount',
		]);
		expect(last()?.fields[1]).toEqual({
			id: 'f_1',
			type: 'text',
			label: 'Untitled question',
		});
		expect(editor().getByLabelText('Question')).toHaveProperty(
			'value',
			'Untitled question',
		);
		const current = fieldList()
			.getAllByRole('button')
			.find((b) => b.getAttribute('aria-current') === 'true');
		expect(current?.textContent).toContain('Untitled question');
	});

	it('adds choice fields with two options', async () => {
		const { user, last } = setup();
		await user.click(
			screen.getByRole('button', { name: '+ Single choice' }),
		);
		expect(last()?.fields[1]).toMatchObject({
			type: 'choice',
			options: [
				{ id: 'o_1', label: 'Option 1' },
				{ id: 'o_2', label: 'Option 2' },
			],
		});
	});

	it('never emits an invalid schema and shows what is wrong', async () => {
		const { user, onChange, editor, fieldList, preview } = setup();
		const label = editor().getByLabelText('Question');
		await user.clear(label);
		expect(onChange).not.toHaveBeenCalled();
		expect(
			editor().getByText('Required', { selector: '.efb-issue' }),
		).toBeDefined();
		expect(label.getAttribute('aria-invalid')).toBe('true');
		expect(fieldList().getByTitle('Has errors')).toBeDefined();
		expect(
			preview().getByText('Fix the errors to update the preview.'),
		).toBeDefined();

		await user.type(label, 'Fines?');
		expect(onChange).toHaveBeenLastCalledWith(
			expect.objectContaining({
				fields: expect.arrayContaining([
					expect.objectContaining({
						id: 'has_fines',
						label: 'Fines?',
					}),
				]),
			}),
		);
		expect(preview().getByText('Fines?')).toBeDefined();
	});

	it('removes a field and the conditions that used it', async () => {
		const { user, last } = setup();
		await user.click(
			screen.getByRole('button', { name: 'Delete: Any fines?' }),
		);
		expect(last()?.fields.map((f) => f.id)).toEqual(['fuel', 'amount']);
		expect(last()?.fields[1]).not.toHaveProperty('showIf');
	});

	it('disables moves that would break a condition', async () => {
		const { user, last } = setup();
		const up = (label: string) =>
			screen.getByRole('button', { name: `Move up: ${label}` });
		const down = (label: string) =>
			screen.getByRole('button', { name: `Move down: ${label}` });
		expect(up('Any fines?')).toHaveProperty('disabled', true);
		// amount depends on has_fines: it can't go above it.
		expect(up('Fines amount')).toHaveProperty('disabled', false);
		await user.click(up('Fines amount'));
		expect(last()?.fields.map((f) => f.id)).toEqual([
			'has_fines',
			'amount',
			'fuel',
		]);
		expect(up('Fines amount')).toHaveProperty('disabled', true);
		expect(down('Any fines?')).toHaveProperty('disabled', true);
		expect(down('Fuel')).toHaveProperty('disabled', true);
	});

	it('duplicates a field', async () => {
		const { user, last } = setup();
		await user.click(
			screen.getByRole('button', { name: 'Duplicate: Fuel' }),
		);
		expect(last()?.fields[2]).toMatchObject({
			id: 'f_1',
			type: 'choice',
			label: 'Fuel',
		});
	});

	it('edits the visibility rules of a field', async () => {
		const { user, last, editor } = setup();
		await user.click(fieldButton('Fuel'));
		await user.click(
			editor().getByRole('radio', { name: 'Show only when' }),
		);
		expect(last()?.fields[1]?.showIf).toEqual({
			field: 'has_fines',
			op: 'eq',
			value: true,
		});
		await user.selectOptions(editor().getByLabelText('Value'), 'No');
		expect(last()?.fields[1]?.showIf).toEqual({
			field: 'has_fines',
			op: 'eq',
			value: false,
		});
		await user.selectOptions(
			editor().getByLabelText('Comparison'),
			'is answered',
		);
		expect(last()?.fields[1]?.showIf).toEqual({
			field: 'has_fines',
			op: 'answered',
		});
		await user.click(editor().getByRole('radio', { name: 'Always show' }));
		expect(last()?.fields[1]).not.toHaveProperty('showIf');
	});

	it('combines several rules with all / any', async () => {
		const { user, last, editor } = setup();
		await user.click(fieldButton('Fines amount'));
		await user.click(editor().getByRole('button', { name: '+ Add rule' }));
		const fields = editor().getAllByRole('combobox', { name: 'Question' });
		await user.selectOptions(fields[1] as HTMLElement, 'Fuel');
		expect(last()?.fields[2]?.showIf).toEqual({
			all: [
				{ field: 'has_fines', op: 'eq', value: true },
				{ field: 'fuel', op: 'eq', value: 'flex' },
			],
		});
		await user.selectOptions(
			editor().getByLabelText('Visibility'),
			'Any rule matches',
		);
		expect(last()?.fields[2]?.showIf).toMatchObject({ any: [{}, {}] });

		const operators = editor().getAllByLabelText('Comparison');
		await user.selectOptions(operators[1] as HTMLElement, 'is one of');
		await user.click(editor().getByRole('checkbox', { name: 'Diesel' }));
		expect(last()?.fields[2]?.showIf).toEqual({
			any: [
				{ field: 'has_fines', op: 'eq', value: true },
				{ field: 'fuel', op: 'in', value: ['flex', 'diesel'] },
			],
		});

		await user.click(
			editor().getAllByRole('button', {
				name: 'Remove rule',
			})[0] as HTMLElement,
		);
		expect(last()?.fields[2]?.showIf).toEqual({
			field: 'fuel',
			op: 'in',
			value: ['flex', 'diesel'],
		});
	});

	it('edits number and list values in rules', async () => {
		const { user, last, editor } = setup({
			value: {
				id: 'f',
				version: 1,
				fields: [
					{ id: 'km', type: 'number', label: 'KM' },
					{ id: 'plate', type: 'text', label: 'Plate' },
					{ id: 'notes', type: 'longText', label: 'Notes' },
				],
			},
		});
		await user.click(fieldButton('Notes'));
		await user.click(
			editor().getByRole('radio', { name: 'Show only when' }),
		);
		const value = editor().getByLabelText('Value');
		await user.clear(value);
		await user.type(value, '150');
		expect(last()?.fields[2]?.showIf).toEqual({
			field: 'km',
			op: 'eq',
			value: 150,
		});
		await user.selectOptions(
			editor().getByLabelText('Comparison'),
			'is one of',
		);
		const list = editor().getByLabelText('Value');
		await user.clear(list);
		await user.type(list, '1, 2,');
		expect(last()?.fields[2]?.showIf).toEqual({
			field: 'km',
			op: 'in',
			value: [1, 2],
		});
		expect(list).toHaveProperty('value', '1, 2,');

		await user.selectOptions(
			editor().getByRole('combobox', { name: 'Question' }),
			'Plate',
		);
		await user.type(editor().getByLabelText('Value'), 'ABC');
		expect(last()?.fields[2]?.showIf).toEqual({
			field: 'plate',
			op: 'eq',
			value: 'ABC',
		});
	});

	it('explains why the first field has no conditions', () => {
		const { editor } = setup();
		expect(
			editor().getByText(
				'Conditions can only use questions that come before this one.',
			),
		).toBeDefined();
		expect(
			editor().getByRole('radio', { name: 'Show only when' }),
		).toHaveProperty('disabled', true);
	});

	it('shows hand-written conditions without breaking them', async () => {
		const showIf = { not: { field: 'has_fines', op: 'answered' } };
		const { user, last, editor } = setup({
			value: {
				...schema,
				fields: [
					schema.fields[0] as DraftSchema['fields'][number],
					{ id: 'why', type: 'text', label: 'Why not?', showIf },
				],
			},
		});
		await user.click(fieldButton('Why not?'));
		expect(editor().getByText(/written by hand/)).toBeDefined();
		await user.click(
			editor().getByRole('button', { name: 'Remove condition' }),
		);
		expect(last()?.fields[1]).not.toHaveProperty('showIf');
	});

	it('changes the type, keeping what fits', async () => {
		const { user, last, editor } = setup();
		await user.click(fieldButton('Fuel'));
		await user.selectOptions(
			editor().getByLabelText('Type'),
			'Multiple choice',
		);
		expect(last()?.fields[1]).toEqual({
			id: 'fuel',
			type: 'multiChoice',
			label: 'Fuel',
			options: [
				{ id: 'flex', label: 'Flex' },
				{ id: 'diesel', label: 'Diesel' },
			],
		});
		expect(editor().getByLabelText('Minimum selected')).toBeDefined();
	});

	it('edits options', async () => {
		const { user, last, editor } = setup();
		await user.click(fieldButton('Fuel'));
		await user.click(
			editor().getByRole('button', { name: '+ Add option' }),
		);
		const third = editor().getByLabelText('Option 3');
		await user.clear(third);
		await user.type(third, 'Electric');
		await user.click(
			editor().getByRole('button', { name: 'Move up: Option 3' }),
		);
		await user.click(
			editor().getByRole('button', { name: 'Remove option: Option 1' }),
		);
		expect(last()?.fields[1]).toMatchObject({
			options: [
				{ id: 'o_1', label: 'Electric' },
				{ id: 'diesel', label: 'Diesel' },
			],
		});
	});

	it('edits type settings and shows their problems', async () => {
		const { user, last, editor } = setup({
			value: {
				id: 'f',
				version: 1,
				fields: [{ id: 'name', type: 'text', label: 'Name' }],
			},
		});
		await user.selectOptions(editor().getByLabelText('Format'), 'Email');
		await user.type(editor().getByLabelText('Minimum length'), '10');
		await user.type(editor().getByLabelText('Maximum length'), '5');
		expect(last()?.fields[0]).toEqual({
			id: 'name',
			type: 'text',
			label: 'Name',
			format: 'email',
			minLength: 10,
		});
		expect(editor().getByText('Check this value')).toBeDefined();
		await user.click(editor().getByLabelText('Required'));
		await user.type(editor().getByLabelText('Placeholder'), 'you@');
		expect(editor().getByLabelText('Required')).toHaveProperty(
			'checked',
			true,
		);
	});

	it('edits number, scale, long text and multiple choice settings', async () => {
		const { user, last, editor } = setup({
			value: {
				id: 'f',
				version: 1,
				fields: [
					{ id: 'km', type: 'number', label: 'KM' },
					{ id: 'mood', type: 'scale', label: 'Mood' },
					{ id: 'notes', type: 'longText', label: 'Notes' },
					{
						id: 'extras',
						type: 'multiChoice',
						label: 'Extras',
						options: [
							{ id: 'ac', label: 'A/C' },
							{ id: 'roof', label: 'Sunroof' },
						],
					},
				],
			},
		});
		await user.type(editor().getByLabelText('Minimum'), '-1.5');
		await user.type(editor().getByLabelText('Maximum'), '9');
		await user.click(editor().getByLabelText('Whole numbers only'));
		expect(last()?.fields[0]).toEqual({
			id: 'km',
			type: 'number',
			label: 'KM',
			min: -1.5,
			max: 9,
			integer: true,
		});

		await user.click(fieldButton('Mood'));
		expect(editor().getByLabelText('Minimum')).toHaveProperty(
			'placeholder',
			'1',
		);
		await user.type(editor().getByLabelText('Maximum'), '10');
		await user.type(
			editor().getByLabelText('Label for the minimum'),
			'Bad',
		);
		await user.type(
			editor().getByLabelText('Label for the maximum'),
			'Great',
		);
		expect(last()?.fields[1]).toEqual({
			id: 'mood',
			type: 'scale',
			label: 'Mood',
			max: 10,
			minLabel: 'Bad',
			maxLabel: 'Great',
		});

		await user.click(fieldButton('Notes'));
		await user.type(editor().getByLabelText('Maximum length'), '500');
		expect(last()?.fields[2]).toMatchObject({ maxLength: 500 });

		await user.click(fieldButton('Extras'));
		await user.type(editor().getByLabelText('Minimum selected'), '1');
		await user.type(editor().getByLabelText('Maximum selected'), '2');
		expect(last()?.fields[3]).toMatchObject({
			minSelected: 1,
			maxSelected: 2,
		});
	});

	it('compares with options of a multiple choice and with scales', async () => {
		const { user, last, editor } = setup({
			value: {
				id: 'f',
				version: 1,
				fields: [
					{
						id: 'extras',
						type: 'multiChoice',
						label: 'Extras',
						options: [
							{ id: 'ac', label: 'A/C' },
							{ id: 'roof', label: 'Sunroof' },
						],
					},
					{ id: 'mood', type: 'scale', label: 'Mood', min: 0 },
					{ id: 'why', type: 'text', label: 'Why?' },
				],
			},
		});
		await user.click(fieldButton('Why?'));
		await user.click(
			editor().getByRole('radio', { name: 'Show only when' }),
		);
		expect(last()?.fields[2]?.showIf).toEqual({
			field: 'extras',
			op: 'includes',
			value: 'ac',
		});
		await user.selectOptions(editor().getByLabelText('Value'), 'Sunroof');
		expect(last()?.fields[2]?.showIf).toMatchObject({ value: 'roof' });
		await user.selectOptions(
			editor().getByRole('combobox', { name: 'Question' }),
			'Mood',
		);
		expect(last()?.fields[2]?.showIf).toEqual({
			field: 'mood',
			op: 'eq',
			value: 0,
		});
		await user.selectOptions(
			editor().getByLabelText('Comparison'),
			'is at least',
		);
		expect(last()?.fields[2]?.showIf).toEqual({
			field: 'mood',
			op: 'gte',
			value: 0,
		});
	});

	it('shows rules about questions that are gone or come later', async () => {
		const { user, editor } = setup({
			value: {
				id: 'f',
				version: 1,
				fields: [
					{ id: 'plate', type: 'text', label: 'Plate' },
					{
						id: 'why',
						type: 'text',
						label: 'Why?',
						showIf: {
							any: [
								{ field: 'ghost', op: 'eq', value: 'x' },
								{ field: 'plate', op: 'bogus' },
							],
						},
					},
				],
			},
		});
		await user.click(fieldButton('Why?'));
		const [ghost] = editor().getAllByRole('combobox', { name: 'Question' });
		expect(ghost).toHaveProperty('value', 'ghost');
		expect(
			editor().getByText('The question this refers to no longer exists'),
		).toBeDefined();
		const operators = editor().getAllByRole('combobox', {
			name: 'Comparison',
		});
		expect(operators[1]).toHaveProperty('value', 'bogus');
		await user.selectOptions(operators[1] as HTMLElement, 'is one of');
		const list = editor().getByLabelText('Value');
		await user.type(list, 'ABC1234, XYZ9876');
		expect(list).toHaveProperty('value', 'ABC1234, XYZ9876');
	});

	it('keeps translations the builder does not offer', async () => {
		const { user, last, editor } = setup({
			value: {
				id: 'f',
				version: 1,
				fields: [
					{
						id: 'plate',
						type: 'text',
						label: { en: 'Plate', es: 'Matrícula' },
					},
				],
			},
		});
		// Without `languages`, existing translations get one input each.
		const es = editor().getByLabelText('es');
		await user.clear(es);
		await user.type(es, 'Placa');
		expect(last()?.fields[0]?.label).toEqual({ en: 'Plate', es: 'Placa' });
		cleanup();

		const second = setup({
			languages: ['en', 'pt'],
			value: {
				id: 'f',
				version: 1,
				fields: [
					{
						id: 'plate',
						type: 'text',
						label: { en: 'Plate', es: 'Matrícula' },
					},
				],
			},
		});
		const pt = second.editor().getAllByLabelText('pt')[0] as HTMLElement;
		await second.user.type(pt, 'Placa');
		expect(second.last()?.fields[0]?.label).toEqual({
			en: 'Plate',
			pt: 'Placa',
			es: 'Matrícula',
		});
		const en = second.editor().getAllByLabelText('en')[0] as HTMLElement;
		await second.user.clear(en);
		await second.user.clear(pt);
		await second.user.clear(second.editor().getByLabelText('es'));
		expect(
			second.editor().getByText('Required', { selector: '.efb-issue' }),
		).toBeDefined();
	});

	it('updates inputs when undo changes their value', async () => {
		const { user, editor } = setup({
			value: {
				id: 'f',
				version: 1,
				fields: [{ id: 'km', type: 'number', label: 'KM', min: 5 }],
			},
		});
		const min = editor().getByLabelText('Minimum');
		await user.clear(min);
		await user.type(min, '7');
		expect(min).toHaveProperty('value', '7');
		await user.click(screen.getByRole('button', { name: '↶ Undo' }));
		expect(min).toHaveProperty('value', '5');
	});

	it('suggests an export key from the label', async () => {
		const { user, last, editor } = setup();
		await user.click(
			editor().getByRole('button', { name: 'Use the label' }),
		);
		expect(last()?.fields[0]).toMatchObject({ key: 'any_fines' });
		await user.clear(editor().getByLabelText('Export key'));
		expect(last()?.fields[0]).not.toHaveProperty('key');
	});

	it('undoes and redoes changes', async () => {
		const { user, last } = setup();
		const undo = screen.getByRole('button', { name: '↶ Undo' });
		expect(undo).toHaveProperty('disabled', true);
		await user.click(screen.getByRole('button', { name: 'Delete: Fuel' }));
		expect(last()?.fields).toHaveLength(2);
		await user.click(undo);
		expect(last()?.fields).toHaveLength(3);
		await user.click(screen.getByRole('button', { name: '↷ Redo' }));
		expect(last()?.fields).toHaveLength(2);
	});

	it('groups typing into one undo step', async () => {
		const { user, last, editor } = setup();
		const label = editor().getByLabelText('Question');
		await user.type(label, ' now');
		expect(last()?.fields[0]?.label).toBe('Any fines? now');
		await user.click(screen.getByRole('button', { name: '↶ Undo' }));
		expect(last()?.fields[0]?.label).toBe('Any fines?');
	});

	it('edits the form settings', async () => {
		const { user, last } = setup();
		const title = screen.getByLabelText('Title');
		await user.clear(title);
		await user.type(title, 'Car check');
		expect(last()?.title).toBe('Car check');
		await user.clear(screen.getByLabelText('ID'));
		expect(screen.getByText('Form settings').textContent).toContain('!');
	});

	it('writes one text per language', async () => {
		const { user, last, editor, preview } = setup({
			languages: ['en', 'pt'],
		});
		const pt = editor()
			.getAllByLabelText('pt')
			.find((input) =>
				input.closest('fieldset')?.textContent?.startsWith('Question'),
			);
		await user.type(pt as HTMLElement, 'Possui multas?');
		expect(last()?.fields[0]?.label).toEqual({
			en: 'Any fines?',
			pt: 'Possui multas?',
		});
		await user.selectOptions(preview().getByLabelText('Language'), 'pt');
		expect(preview().getByText('Possui multas?')).toBeDefined();
		expect(preview().getByRole('radio', { name: 'Sim' })).toBeDefined();
	});

	it('speaks Portuguese', () => {
		setup({ locale: 'pt-BR' });
		expect(
			screen.getByRole('button', { name: '+ Texto curto' }),
		).toBeDefined();
		expect(screen.getByText('Configurações do formulário')).toBeDefined();
	});

	it('hides the preview when asked', () => {
		setup({ preview: false });
		expect(screen.queryByRole('region', { name: 'Preview' })).toBeNull();
	});

	it('starts over when another schema is loaded, but not on its own echo', async () => {
		function Host() {
			const [value, setValue] = useState<FormSchema | DraftSchema>(
				schema,
			);
			return (
				<>
					<button
						type="button"
						onClick={() =>
							setValue({
								id: 'other',
								version: 1,
								fields: [
									{ id: 'name', type: 'text', label: 'Name' },
								],
							})
						}
					>
						load
					</button>
					<FormBuilder
						value={value}
						onChange={setValue}
						generateId={counter()}
					/>
				</>
			);
		}
		const user = userEvent.setup();
		render(<Host />);
		await user.click(screen.getByRole('button', { name: '+ Short text' }));
		// The echo of our own change keeps the undo history.
		expect(screen.getByRole('button', { name: '↶ Undo' })).toHaveProperty(
			'disabled',
			false,
		);
		await user.click(screen.getByRole('button', { name: 'load' }));
		expect(fieldButton('Name')).toBeDefined();
		expect(screen.getByLabelText('Question')).toHaveProperty(
			'value',
			'Name',
		);
		expect(screen.queryByText('Fuel')).toBeNull();
		expect(screen.getByRole('button', { name: '↶ Undo' })).toHaveProperty(
			'disabled',
			true,
		);
	});
});

describe('custom field types', () => {
	interface RatingField extends FieldBase {
		readonly type: 'rating';
		readonly stars?: number;
	}
	const ratingType = defineFieldType<RatingField, number>({
		type: 'rating',
		answerable: true,
		conditionOps: ['gte', 'answered'],
		parseConfig: (reader) => {
			const stars = reader.number('stars', { integer: true, min: 3 });
			return stars === undefined ? {} : { stars };
		},
		isEmpty: (value) => value === undefined,
		validate: (value) => accept(value as number),
	});
	const registry = createRegistry([...builtinFieldTypes, ratingType]);
	const builderTypes: readonly BuilderFieldType[] = [
		...builtinBuilderTypes,
		{
			type: 'rating',
			label: 'Rating',
			create: () => ({ stars: 5 }),
		},
	];

	it('adds custom types and lists problems without an input', async () => {
		const { user, last, editor } = setup({
			registry,
			fieldTypes: builderTypes,
			preview: false,
		});
		await user.click(screen.getByRole('button', { name: '+ Rating' }));
		expect(last()?.fields[1]).toEqual({
			id: 'f_1',
			type: 'rating',
			label: 'Untitled question',
			stars: 5,
		});
		expect(editor().getByLabelText('Type')).toHaveProperty(
			'value',
			'rating',
		);
	});

	it('shows problems of properties no input covers', () => {
		const { editor } = setup({
			registry,
			fieldTypes: builderTypes,
			value: {
				id: 'f',
				version: 1,
				fields: [{ id: 'r', type: 'rating', label: 'Rate', stars: 1 }],
			},
		});
		expect(editor().getByText('Other problems')).toBeDefined();
		expect(editor().getByText('stars: Check this value')).toBeDefined();
	});

	it('shows unknown types as they are', () => {
		const { editor } = setup({
			value: {
				id: 'f',
				version: 1,
				fields: [{ id: 'x', type: 'mystery', label: 'X' }],
			},
		});
		expect(editor().getByLabelText('Type')).toHaveProperty(
			'value',
			'mystery',
		);
		expect(editor().getByText('Unknown field type')).toBeDefined();
	});
});

describe('useFormBuilder', () => {
	it('drives the builder without an interface', () => {
		const onChange = vi.fn<(schema: FormSchema) => void>();
		const onDraftChange = vi.fn<(draft: DraftSchema) => void>();
		const { result } = renderHook(() =>
			useFormBuilder({
				value: schema,
				onChange,
				onDraftChange,
				generateId: counter(),
				limits: { maxFields: 4 },
			}),
		);
		expect(result.current.selectedId).toBe('has_fines');
		act(() => {
			result.current.addField('scale', 3);
		});
		expect(result.current.draft.fields[3]).toMatchObject({
			id: 'f_1',
			type: 'scale',
		});
		expect(result.current.selectedIndex).toBe(3);
		act(() => {
			result.current.addField('boolean');
		});
		// A fifth field goes over maxFields: not emitted.
		expect(result.current.result.ok).toBe(false);
		expect(onChange).toHaveBeenCalledTimes(1);
		expect(onDraftChange).toHaveBeenCalledTimes(2);
		expect(result.current.form?.schema.fields).toHaveLength(4);

		act(() => {
			result.current.removeField(4);
		});
		expect(result.current.selectedId).toBe('f_1');
		act(() => {
			result.current.removeField(3);
		});
		expect(result.current.selectedId).toBe('amount');
		act(() => {
			result.current.select(null);
		});
		expect(result.current.selectedIndex).toBe(-1);
		act(() => {
			result.current.setDraft({ ...result.current.draft, version: 2 });
		});
		expect(onChange).toHaveBeenLastCalledWith(
			expect.objectContaining({ version: 2 }),
		);
		// Nothing to redo; undo goes back one step.
		act(() => {
			result.current.redo();
		});
		act(() => {
			result.current.undo();
		});
		expect(result.current.draft.version).toBe(1);
	});

	it('tells when a control is used outside of the builder', () => {
		const error = vi.spyOn(console, 'error').mockImplementation(() => {});
		expect(() =>
			render(<TextControl label="x" value="" onChange={() => {}} />),
		).toThrow('inside <FormBuilder>');
		error.mockRestore();
	});
});
