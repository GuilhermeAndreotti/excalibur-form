import {
	defaultRegistry,
	parseForm,
	parseSchema,
	type FieldRegistry,
	type Form,
	type FormSchema,
	type ParseOptions,
	type ParseResult,
	type SchemaLimits,
} from '@excalibur-form/core';
import { useMemo, useState } from 'react';

import { jsonEqual, optionsOf, type DraftSchema, type Patch } from './draft.ts';
import { builtinBuilderTypes } from './field-types.ts';
import { randomId, uniqueId, type IdGenerator } from './ids.ts';
import { builderMessages, type BuilderMessages } from './messages.ts';
import * as ops from './operations.ts';
import type { GroupedIssues } from './operations.ts';
import type { BuilderFieldType } from './types.ts';

export interface UseFormBuilderOptions {
	/**
	 * The schema to edit. When it changes to something the builder didn't
	 * emit (e.g. another schema was loaded), the builder starts over from it.
	 */
	readonly value: FormSchema | DraftSchema;
	/** Called with every valid version of the schema. Invalid drafts are never sent. */
	readonly onChange?: ((schema: FormSchema) => void) | undefined;
	/** Called on every change, valid or not, with the parse result. */
	readonly onDraftChange?:
		| ((draft: DraftSchema, result: ParseResult<FormSchema>) => void)
		| undefined;
	/** Field types the schema accepts. Default: the built-ins. */
	readonly registry?: FieldRegistry | undefined;
	readonly limits?: Partial<SchemaLimits> | undefined;
	/** Types offered in the builder, in order. Default: the built-ins. */
	readonly fieldTypes?: readonly BuilderFieldType[] | undefined;
	/** Makes ids for new fields and options. Default: random (`f_k3j9x2ma`). */
	readonly generateId?: IdGenerator | undefined;
	/** Language of the builder's interface: `en` (default), `pt` or `es`. */
	readonly locale?: string | undefined;
	/** Replaces some of the builder's texts. */
	readonly messages?: Partial<BuilderMessages> | undefined;
}

export interface FormBuilderController {
	/** The schema being edited, valid or not. */
	readonly draft: DraftSchema;
	/** `parseSchema(draft)`. */
	readonly result: ParseResult<FormSchema>;
	/** Problems of the draft, by field index. */
	readonly issues: GroupedIssues;
	/** The last valid form (for the preview), or `null` if there was none yet. */
	readonly form: Form | null;
	readonly registry: FieldRegistry;
	readonly fieldTypes: readonly BuilderFieldType[];
	readonly messages: BuilderMessages;
	readonly locale: string | undefined;

	readonly selectedId: string | null;
	/** Index of the selected field, or `-1`. */
	readonly selectedIndex: number;
	readonly select: (fieldId: string | null) => void;

	/** Adds a field (default: below the selected one) and selects it. Returns its id. */
	readonly addField: (type: string, index?: number) => string;
	readonly removeField: (index: number) => void;
	readonly duplicateField: (index: number) => void;
	/** Moves a field, as far as `moveBounds` allows. */
	readonly moveField: (from: number, to: number) => void;
	/** Positions a field can move to without breaking conditions. */
	readonly moveBounds: (index: number) => {
		readonly min: number;
		readonly max: number;
	};
	readonly updateField: (index: number, patch: Patch) => void;
	readonly changeFieldType: (index: number, type: string) => void;
	readonly updateForm: (patch: Patch) => void;
	readonly addOption: (fieldIndex: number) => void;
	readonly updateOption: (
		fieldIndex: number,
		optionIndex: number,
		patch: Patch,
	) => void;
	readonly removeOption: (fieldIndex: number, optionIndex: number) => void;
	readonly moveOption: (fieldIndex: number, from: number, to: number) => void;
	/** Replaces the whole draft (one undo step). */
	readonly setDraft: (draft: DraftSchema) => void;

	readonly canUndo: boolean;
	readonly canRedo: boolean;
	readonly undo: () => void;
	readonly redo: () => void;
}

interface History {
	readonly past: readonly DraftSchema[];
	readonly present: DraftSchema;
	readonly future: readonly DraftSchema[];
	/** Last schema sent to `onChange`. */
	readonly emitted: FormSchema | undefined;
	/** Edits with the same key in a row (typing a label) are one undo step. */
	readonly groupKey: string | undefined;
	readonly groupTime: number;
}

const HISTORY_LIMIT = 100;
const GROUP_MS = 1000;

function startHistory(value: FormSchema | DraftSchema): History {
	return {
		past: [],
		present: value as DraftSchema,
		future: [],
		emitted: undefined,
		groupKey: undefined,
		groupTime: 0,
	};
}

/**
 * Builder state without any interface: the draft, its problems, the
 * selection, undo/redo and every editing action. `<FormBuilder>` is built on
 * it; use it directly for your own interface.
 */
export function useFormBuilder(
	options: UseFormBuilderOptions,
): FormBuilderController {
	const { value } = options;
	const registry = options.registry ?? defaultRegistry;
	const fieldTypes = options.fieldTypes ?? builtinBuilderTypes;
	const generateId = options.generateId ?? randomId;
	const messages = builderMessages(options.locale, options.messages);

	// Inline `limits` objects are new on every render: keep one per content.
	const [limits, setLimits] = useState(options.limits);
	if (!jsonEqual(options.limits, limits)) setLimits(options.limits);
	const parseOptions = useMemo<ParseOptions>(
		() => (limits === undefined ? { registry } : { registry, limits }),
		[registry, limits],
	);

	const [history, setHistory] = useState(() => startHistory(value));
	const [selectedId, setSelectedId] = useState<string | null>(
		() => value.fields[0]?.id ?? null,
	);
	const [source, setSource] = useState(value);
	if (value !== source) {
		setSource(value);
		const known =
			jsonEqual(value, history.present) ||
			jsonEqual(value, history.emitted);
		if (!known) {
			setHistory(startHistory(value));
			setSelectedId(value.fields[0]?.id ?? null);
		}
	}
	const draft = history.present;
	const selectedIndex =
		selectedId === null
			? -1
			: draft.fields.findIndex((field) => field.id === selectedId);

	const result = useMemo(
		() => parseSchema(draft, parseOptions),
		[draft, parseOptions],
	);
	const issues = useMemo(
		() => ops.groupIssues(result.ok ? [] : result.issues),
		[result],
	);
	const validForm = useMemo(() => {
		if (!result.ok) return null;
		const parsed = parseForm(result.value, parseOptions);
		return parsed.ok ? parsed.value : null;
	}, [result, parseOptions]);
	const [lastForm, setLastForm] = useState(validForm);
	if (validForm !== null && validForm !== lastForm) setLastForm(validForm);

	/** Records a new state and tells the parent about it. */
	const apply = (next: Omit<History, 'emitted'>) => {
		const parsed = parseSchema(next.present, parseOptions);
		setHistory({
			...next,
			emitted: parsed.ok ? parsed.value : history.emitted,
		});
		options.onDraftChange?.(next.present, parsed);
		if (parsed.ok) options.onChange?.(parsed.value);
	};

	const commit = (next: DraftSchema, groupKey?: string) => {
		if (next === draft) return;
		const now = Date.now();
		const grouped =
			groupKey !== undefined &&
			groupKey === history.groupKey &&
			now - history.groupTime < GROUP_MS;
		apply({
			past: grouped
				? history.past
				: [...history.past, draft].slice(-HISTORY_LIMIT),
			present: next,
			future: [],
			groupKey,
			groupTime: now,
		});
	};

	const undo = () => {
		const previous = history.past.at(-1);
		if (previous === undefined) return;
		apply({
			past: history.past.slice(0, -1),
			present: previous,
			future: [draft, ...history.future],
			groupKey: undefined,
			groupTime: 0,
		});
	};

	const redo = () => {
		const next = history.future[0];
		if (next === undefined) return;
		apply({
			past: [...history.past, draft],
			present: next,
			future: history.future.slice(1),
			groupKey: undefined,
			groupTime: 0,
		});
	};

	const typeConfig = (type: string) => {
		const taken = new Set<string>();
		const optionId = () => {
			const id = uniqueId(generateId, 'option', taken);
			taken.add(id);
			return id;
		};
		return (
			fieldTypes
				.find((fieldType) => fieldType.type === type)
				?.create?.({ messages, optionId }) ?? {}
		);
	};

	return {
		draft,
		result,
		issues,
		form: validForm ?? lastForm,
		registry,
		fieldTypes,
		messages,
		locale: options.locale,
		selectedId,
		selectedIndex,
		select: setSelectedId,

		addField(type, index) {
			const answerable = registry.get(type)?.answerable ?? true;
			const field = ops.createField(type, {
				label: answerable ? messages.newField : messages.newSection,
				config: typeConfig(type),
				generateId,
				taken: ops.fieldIds(draft),
			});
			const at =
				index ??
				(selectedIndex >= 0 ? selectedIndex + 1 : draft.fields.length);
			commit(ops.insertField(draft, field, at));
			setSelectedId(field.id);
			return field.id;
		},
		removeField(index) {
			const removed = draft.fields[index];
			if (removed === undefined) return;
			commit(ops.removeField(draft, index, parseOptions));
			if (removed.id === selectedId) {
				const neighbor =
					draft.fields[index + 1] ?? draft.fields[index - 1];
				setSelectedId(neighbor?.id ?? null);
			}
		},
		duplicateField(index) {
			const next = ops.duplicateField(draft, index, generateId);
			commit(next);
			const copy = next.fields[index + 1];
			if (next !== draft && copy !== undefined) setSelectedId(copy.id);
		},
		moveField: (from, to) => commit(ops.moveField(draft, from, to)),
		moveBounds: (index) => ops.moveBounds(draft, index),
		updateField: (index, patch) =>
			commit(
				ops.updateField(draft, index, patch),
				`field:${index}:${Object.keys(patch).join()}`,
			),
		changeFieldType: (index, type) =>
			commit(
				ops.changeFieldType(draft, index, type, {
					...parseOptions,
					config: typeConfig(type),
				}),
			),
		updateForm: (patch) =>
			commit(
				ops.updateForm(draft, patch),
				`form:${Object.keys(patch).join()}`,
			),
		addOption(fieldIndex) {
			const count = optionsOf(draft.fields[fieldIndex]).length;
			commit(
				ops.addOption(
					draft,
					fieldIndex,
					messages.option(count + 1),
					generateId,
				),
			);
		},
		updateOption: (fieldIndex, optionIndex, patch) =>
			commit(
				ops.updateOption(draft, fieldIndex, optionIndex, patch),
				`option:${fieldIndex}:${optionIndex}:${Object.keys(patch).join()}`,
			),
		removeOption: (fieldIndex, optionIndex) =>
			commit(
				ops.removeOption(draft, fieldIndex, optionIndex, parseOptions),
			),
		moveOption: (fieldIndex, from, to) =>
			commit(ops.moveOption(draft, fieldIndex, from, to)),
		setDraft: (next) => commit(next),

		canUndo: history.past.length > 0,
		canRedo: history.future.length > 0,
		undo,
		redo,
	};
}
