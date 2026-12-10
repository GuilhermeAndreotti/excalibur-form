import type {
	ConditionOperator,
	FieldBase,
	FieldRegistry,
	FieldTypeDefinition,
} from '@excalibur-form/core';
import { useId, useState, type ReactNode } from 'react';

import {
	fromRules,
	rulePath,
	toRuleModel,
	type Combinator,
	type DraftRule,
} from './conditions.ts';
import { useBuilderUI } from './context.ts';
import { NumberInput } from './controls.tsx';
import {
	applyPatch,
	isRecord,
	jsonEqual,
	optionsOf,
	type DraftField,
} from './draft.ts';
import { issueMessage, issuesUnder } from './messages.ts';

type Shape = 'none' | 'list' | 'single';
type ValueKind = 'option' | 'boolean' | 'number' | 'text';

function shapeOf(op: unknown): Shape {
	if (op === 'answered' || op === 'notAnswered') return 'none';
	if (op === 'in' || op === 'notIn') return 'list';
	return 'single';
}

function optionIds(field: DraftField): string[] {
	return optionsOf(field)
		.map((option) => (isRecord(option) ? option['id'] : undefined))
		.filter((id): id is string => typeof id === 'string');
}

function accepts(
	definition: FieldTypeDefinition | undefined,
	field: DraftField,
	value: unknown,
): boolean {
	try {
		return (
			definition?.isValidConditionValue?.(
				field as unknown as FieldBase,
				value,
			) ?? false
		);
	} catch {
		return false;
	}
}

/** What kind of value a rule about `field` compares with. */
function valueKind(
	field: DraftField,
	definition: FieldTypeDefinition | undefined,
): ValueKind {
	if (Array.isArray(field['options'])) return 'option';
	if (
		field.type === 'boolean' ||
		(accepts(definition, field, true) &&
			!accepts(definition, field, 'true'))
	) {
		return 'boolean';
	}
	if (definition?.conditionOps.includes('gt') === true) return 'number';
	return 'text';
}

function defaultValue(
	field: DraftField,
	op: string,
	registry: FieldRegistry,
): unknown {
	const shape = shapeOf(op);
	if (shape === 'none') return undefined;
	const kind = valueKind(field, registry.get(field.type));
	const min = field['min'];
	const single =
		kind === 'option'
			? optionIds(field)[0]
			: kind === 'boolean'
				? true
				: kind === 'number'
					? typeof min === 'number'
						? min
						: field.type === 'scale'
							? 1
							: 0
					: '';
	if (shape === 'single') return single;
	return single === undefined || single === '' ? [] : [single];
}

/** A complete rule about `field`, with its first operator. */
function ruleFor(field: DraftField, registry: FieldRegistry): DraftRule {
	const op = registry.get(field.type)?.conditionOps[0] ?? 'answered';
	return applyPatch(
		{ field: field.id, op },
		{ value: defaultValue(field, op, registry) },
	);
}

function withOperator(
	rule: DraftRule,
	op: string,
	target: DraftField | undefined,
	registry: FieldRegistry,
): DraftRule {
	const keep =
		shapeOf(op) === shapeOf(rule['op']) && rule['value'] !== undefined;
	const value = keep
		? rule['value']
		: target === undefined
			? undefined
			: defaultValue(target, op, registry);
	return applyPatch({ field: rule['field'], op }, { value });
}

/** Edits the field's `showIf`: always visible, or a list of rules. */
export function ConditionEditor({
	index,
}: {
	readonly index: number;
}): ReactNode {
	const { builder, messages } = useBuilderUI();
	const id = useId();
	const field = builder.draft.fields[index];
	if (field === undefined) return null;
	const model = toRuleModel(field['showIf']);
	const candidates = builder.draft.fields
		.slice(0, index)
		.filter(
			(other) => builder.registry.get(other.type)?.answerable === true,
		);
	const fieldIssues = issuesUnder(builder.issues.fields.get(index) ?? [], [
		'showIf',
	]);
	const set = (showIf: unknown) => builder.updateField(index, { showIf });
	const first = candidates[0];
	const newRule = () =>
		first === undefined ? undefined : ruleFor(first, builder.registry);

	return (
		<fieldset className="efb-control efb-condition">
			<legend>{messages.visibility}</legend>
			<div className="efb-radio-row">
				<label>
					<input
						type="radio"
						name={`${id}-mode`}
						checked={model.kind === 'none'}
						onChange={() => set(undefined)}
					/>
					{messages.alwaysShow}
				</label>
				<label>
					<input
						type="radio"
						name={`${id}-mode`}
						checked={model.kind !== 'none'}
						disabled={model.kind === 'none' && first === undefined}
						onChange={() => set(newRule())}
					/>
					{messages.showWhen}
				</label>
			</div>
			{model.kind === 'none' && first === undefined && (
				<p className="efb-hint">{messages.noEarlierFields}</p>
			)}
			{model.kind === 'advanced' && (
				<div className="efb-advanced">
					<p className="efb-hint">{messages.advancedCondition}</p>
					<pre className="efb-code">
						{JSON.stringify(field['showIf'], null, 2)}
					</pre>
					<button
						type="button"
						className="efb-button"
						onClick={() => set(undefined)}
					>
						{messages.removeCondition}
					</button>
				</div>
			)}
			{model.kind === 'rules' && (
				<>
					{model.rules.length > 1 && (
						<select
							className="efb-input efb-combinator"
							aria-label={messages.visibility}
							value={model.combinator}
							onChange={(e) =>
								set(
									fromRules(
										e.target.value as Combinator,
										model.rules,
									),
								)
							}
						>
							<option value="all">{messages.matchAll}</option>
							<option value="any">{messages.matchAny}</option>
						</select>
					)}
					<ol className="efb-rules">
						{model.rules.map((rule, i) => (
							<RuleRow
								// Rules have no id; the position is all there is.
								// oxlint-disable-next-line react/no-array-index-key
								key={i}
								rule={rule}
								candidates={candidates}
								issues={issuesUnder(
									fieldIssues,
									rulePath(model, i),
									3,
								).map((issue) => issueMessage(issue, messages))}
								onChange={(next) =>
									set(
										fromRules(
											model.combinator,
											model.rules.map((r, j) =>
												j === i ? next : r,
											),
										),
									)
								}
								onRemove={() =>
									set(
										fromRules(
											model.combinator,
											model.rules.filter(
												(_, j) => j !== i,
											),
										),
									)
								}
							/>
						))}
					</ol>
					{first !== undefined && (
						<button
							type="button"
							className="efb-button"
							onClick={() => {
								const rule = newRule();
								if (rule !== undefined) {
									set(
										fromRules(model.combinator, [
											...model.rules,
											rule,
										]),
									);
								}
							}}
						>
							+ {messages.addRule}
						</button>
					)}
				</>
			)}
		</fieldset>
	);
}

function RuleRow({
	rule,
	candidates,
	issues,
	onChange,
	onRemove,
}: {
	rule: DraftRule;
	candidates: readonly DraftField[];
	issues: readonly string[];
	onChange: (rule: DraftRule) => void;
	onRemove: () => void;
}): ReactNode {
	const { builder, messages, text } = useBuilderUI();
	const { registry } = builder;
	const fieldId = typeof rule['field'] === 'string' ? rule['field'] : '';
	const target = candidates.find((candidate) => candidate.id === fieldId);
	const definition = target && registry.get(target.type);
	const operators: readonly ConditionOperator[] =
		definition?.conditionOps ?? [];
	const op = typeof rule['op'] === 'string' ? rule['op'] : '';
	const known = operators.includes(op as ConditionOperator);

	return (
		<li
			className={`efb-rule${issues.length > 0 ? ' efb-control-invalid' : ''}`}
		>
			<div className="efb-rule-inputs">
				<select
					className="efb-input"
					aria-label={messages.ruleField}
					value={fieldId}
					aria-invalid={issues.length > 0 || undefined}
					onChange={(e) => {
						const next = candidates.find(
							(c) => c.id === e.target.value,
						);
						if (next !== undefined)
							onChange(ruleFor(next, registry));
					}}
				>
					{target === undefined && (
						<option value={fieldId}>{fieldId || '—'}</option>
					)}
					{candidates.map((candidate) => (
						<option key={candidate.id} value={candidate.id}>
							{text(candidate['label']) || messages.untitled}
						</option>
					))}
				</select>
				<select
					className="efb-input"
					aria-label={messages.ruleOperator}
					value={op}
					onChange={(e) =>
						onChange(
							withOperator(
								rule,
								e.target.value,
								target,
								registry,
							),
						)
					}
				>
					{!known && <option value={op}>{op || '—'}</option>}
					{operators.map((operator) => (
						<option key={operator} value={operator}>
							{messages.operators[operator]}
						</option>
					))}
				</select>
				{target !== undefined && shapeOf(op) !== 'none' && (
					<RuleValue
						field={target}
						kind={valueKind(target, definition)}
						shape={shapeOf(op)}
						value={rule['value']}
						onChange={(value) =>
							onChange(applyPatch(rule, { value }))
						}
					/>
				)}
				<button
					type="button"
					className="efb-icon-button"
					aria-label={messages.removeRule}
					title={messages.removeRule}
					onClick={onRemove}
				>
					✕
				</button>
			</div>
			{issues.length > 0 && (
				<p className="efb-issue">{issues.join(' · ')}</p>
			)}
		</li>
	);
}

function RuleValue({
	field,
	kind,
	shape,
	value,
	onChange,
}: {
	field: DraftField;
	kind: ValueKind;
	shape: Shape;
	value: unknown;
	onChange: (value: unknown) => void;
}): ReactNode {
	const { messages, text } = useBuilderUI();
	const label = messages.ruleValue;

	if (kind === 'option') {
		const options = optionsOf(field).filter(isRecord);
		if (shape === 'list') {
			const selected = new Set(Array.isArray(value) ? value : []);
			return (
				<div
					className="efb-rule-options"
					role="group"
					aria-label={label}
				>
					{options.map((option) => {
						const optionId = String(option['id']);
						return (
							<label key={optionId}>
								<input
									type="checkbox"
									checked={selected.has(optionId)}
									onChange={(e) => {
										const next = new Set(selected);
										if (e.target.checked)
											next.add(optionId);
										else next.delete(optionId);
										// Keep the options' order.
										onChange(
											options
												.map((o) => String(o['id']))
												.filter((id) => next.has(id)),
										);
									}}
								/>
								{text(option['label']) || optionId}
							</label>
						);
					})}
				</div>
			);
		}
		return (
			<select
				className="efb-input"
				aria-label={label}
				value={typeof value === 'string' ? value : ''}
				onChange={(e) => onChange(e.target.value)}
			>
				{typeof value !== 'string' && <option value="">—</option>}
				{options.map((option) => (
					<option
						key={String(option['id'])}
						value={String(option['id'])}
					>
						{text(option['label']) || String(option['id'])}
					</option>
				))}
			</select>
		);
	}

	if (kind === 'boolean') {
		return (
			<select
				className="efb-input"
				aria-label={label}
				value={value === false ? 'false' : 'true'}
				onChange={(e) => onChange(e.target.value === 'true')}
			>
				<option value="true">{messages.yes}</option>
				<option value="false">{messages.no}</option>
			</select>
		);
	}

	if (shape === 'list') {
		return (
			<ListInput
				label={label}
				hint={messages.listHint}
				numeric={kind === 'number'}
				value={value}
				onChange={onChange}
			/>
		);
	}

	if (kind === 'number') {
		return (
			<NumberInput aria-label={label} value={value} onChange={onChange} />
		);
	}

	return (
		<input
			className="efb-input"
			type="text"
			aria-label={label}
			value={typeof value === 'string' ? value : ''}
			onChange={(e) => onChange(e.target.value)}
		/>
	);
}

function parseList(text: string, numeric: boolean): unknown[] {
	const parts = text
		.split(',')
		.map((part) => part.trim())
		.filter((part) => part !== '');
	return numeric
		? parts.map(Number).filter((n) => Number.isFinite(n))
		: parts;
}

const listText = (value: unknown): string =>
	Array.isArray(value) ? value.map(String).join(', ') : '';

/** Comma-separated values, keeping what's typed until it parses. */
function ListInput({
	label,
	hint,
	numeric,
	value,
	onChange,
}: {
	label: string;
	hint: string;
	numeric: boolean;
	value: unknown;
	onChange: (value: unknown[]) => void;
}): ReactNode {
	const [text, setText] = useState(() => listText(value));
	const [seen, setSeen] = useState(value);
	if (seen !== value) {
		setSeen(value);
		if (!jsonEqual(parseList(text, numeric), value))
			setText(listText(value));
	}
	return (
		<input
			className="efb-input"
			type="text"
			aria-label={label}
			placeholder={hint}
			title={hint}
			value={text}
			onChange={(e) => {
				setText(e.target.value);
				onChange(parseList(e.target.value, numeric));
			}}
		/>
	);
}
