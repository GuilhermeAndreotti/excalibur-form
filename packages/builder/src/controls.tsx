import type { LocalizedText } from '@excalibur-form/core';
import { useId, useState, type ReactNode } from 'react';

import { useBuilderUI } from './context.ts';
import { isRecord, optionsOf } from './draft.ts';
import { issueMessage, issuesUnder } from './messages.ts';

// Inputs for the field editor. They are exported so custom field types can
// build their `Editor` with the same look and behavior.

interface ControlProps {
	readonly label: string;
	/** Problems to show under the input. */
	readonly issues?: readonly string[];
	readonly hint?: string;
}

const NONE: readonly string[] = [];

function describedBy(
	id: string,
	hint: string | undefined,
	issues: readonly string[],
): string | undefined {
	return (
		[
			hint === undefined ? undefined : `${id}-hint`,
			issues.length > 0 ? `${id}-issues` : undefined,
		]
			.filter((part) => part !== undefined)
			.join(' ') || undefined
	);
}

function Feedback({
	id,
	hint,
	issues,
}: {
	id: string;
	hint: string | undefined;
	issues: readonly string[];
}): ReactNode {
	return (
		<>
			{hint !== undefined && (
				<p id={`${id}-hint`} className="efb-hint">
					{hint}
				</p>
			)}
			{issues.length > 0 && (
				<p id={`${id}-issues`} className="efb-issue">
					{issues.join(' · ')}
				</p>
			)}
		</>
	);
}

function controlClass(issues: readonly string[], extra = ''): string {
	return `efb-control${extra}${issues.length > 0 ? ' efb-control-invalid' : ''}`;
}

export interface TextControlProps extends ControlProps {
	readonly value: unknown;
	/** Gets `undefined` when every input is empty. */
	readonly onChange: (value: LocalizedText | undefined) => void;
	readonly multiline?: boolean;
	readonly placeholder?: string;
}

/**
 * Languages to show inputs for, or `null` for a single plain input. `seen`
 * are languages the text had at some point: clearing a translation keeps
 * its input.
 */
function localesFor(
	seen: readonly string[],
	languages: readonly string[] | undefined,
): readonly string[] | null {
	const locales = [...(languages ?? [])];
	for (const locale of seen) {
		if (!locales.includes(locale)) locales.push(locale);
	}
	return seen.length > 0 || locales.length > 1 ? locales : null;
}

/**
 * Edits a `LocalizedText`: one input, or one per language when the builder
 * has several `languages` (or the text already has translations).
 */
export function TextControl(props: TextControlProps): ReactNode {
	const { languages } = useBuilderUI();
	const id = useId();
	const issues = props.issues ?? NONE;
	const keys = isRecord(props.value) ? Object.keys(props.value) : [];
	const [seen, setSeen] = useState<readonly string[]>(keys);
	const unseen = keys.filter((locale) => !seen.includes(locale));
	if (unseen.length > 0) setSeen([...seen, ...unseen]);
	const locales = localesFor([...seen, ...unseen], languages);
	const Input = props.multiline === true ? 'textarea' : 'input';
	const inputProps = (inputId: string) => ({
		id: inputId,
		className: 'efb-input',
		placeholder: props.placeholder,
		'aria-invalid': issues.length > 0 || undefined,
		'aria-describedby': describedBy(id, props.hint, issues),
		...(props.multiline === true ? { rows: 2 } : { type: 'text' }),
	});

	if (locales === null) {
		return (
			<div className={controlClass(issues)}>
				<label htmlFor={id}>{props.label}</label>
				<Input
					{...inputProps(id)}
					value={typeof props.value === 'string' ? props.value : ''}
					onChange={(e) =>
						props.onChange(
							e.target.value.trim() === ''
								? undefined
								: e.target.value,
						)
					}
				/>
				<Feedback id={id} hint={props.hint} issues={issues} />
			</div>
		);
	}

	const first = locales[0];
	const textIn = (locale: string): string => {
		const { value } = props;
		if (isRecord(value)) {
			const text = Object.hasOwn(value, locale)
				? value[locale]
				: undefined;
			return typeof text === 'string' ? text : '';
		}
		return typeof value === 'string' && locale === first ? value : '';
	};
	const change = (locale: string, text: string) => {
		const { value } = props;
		const next: Record<string, string> = {};
		for (const other of locales) {
			const current = other === locale ? text : textIn(other);
			if (current.trim() !== '') next[other] = current;
		}
		// Keep translations in languages that aren't offered (they'd be lost).
		if (isRecord(value)) {
			for (const [other, current] of Object.entries(value)) {
				if (!locales.includes(other) && typeof current === 'string') {
					next[other] = current;
				}
			}
		}
		props.onChange(Object.keys(next).length === 0 ? undefined : next);
	};
	return (
		<fieldset className={controlClass(issues, ' efb-localized')}>
			<legend>{props.label}</legend>
			{locales.map((locale) => (
				<div key={locale} className="efb-locale">
					<label
						htmlFor={`${id}-${locale}`}
						className="efb-locale-tag"
					>
						{locale}
					</label>
					<Input
						{...inputProps(`${id}-${locale}`)}
						lang={locale}
						value={textIn(locale)}
						onChange={(e) => change(locale, e.target.value)}
					/>
				</div>
			))}
			<Feedback id={id} hint={props.hint} issues={issues} />
		</fieldset>
	);
}

export interface PlainTextControlProps extends ControlProps {
	readonly value: unknown;
	/** Gets `undefined` when the input is empty. */
	readonly onChange: (value: string | undefined) => void;
	readonly placeholder?: string;
	/** Something next to the input, like a button. */
	readonly addon?: ReactNode;
}

/** A plain string (ids, keys): no languages. */
export function PlainTextControl(props: PlainTextControlProps): ReactNode {
	const id = useId();
	const issues = props.issues ?? NONE;
	return (
		<div className={controlClass(issues)}>
			<label htmlFor={id}>{props.label}</label>
			<div className="efb-input-row">
				<input
					id={id}
					className="efb-input"
					type="text"
					spellCheck={false}
					value={typeof props.value === 'string' ? props.value : ''}
					placeholder={props.placeholder}
					aria-invalid={issues.length > 0 || undefined}
					aria-describedby={describedBy(id, props.hint, issues)}
					onChange={(e) =>
						props.onChange(
							e.target.value === '' ? undefined : e.target.value,
						)
					}
				/>
				{props.addon}
			</div>
			<Feedback id={id} hint={props.hint} issues={issues} />
		</div>
	);
}

export interface NumberControlProps extends ControlProps {
	readonly value: unknown;
	/** Gets `undefined` when the input is empty. */
	readonly onChange: (value: number | undefined) => void;
	readonly integer?: boolean;
	readonly placeholder?: string;
}

const numberText = (value: unknown): string =>
	typeof value === 'number' && Number.isFinite(value) ? String(value) : '';

/** A number input that keeps what's typed ("-", "1.") until it's a number. */
export function NumberInput({
	value,
	onChange,
	integer,
	...rest
}: {
	readonly value: unknown;
	readonly onChange: (value: number | undefined) => void;
	readonly integer?: boolean | undefined;
	readonly id?: string;
	readonly placeholder?: string | undefined;
	readonly 'aria-label'?: string;
	readonly 'aria-invalid'?: boolean | undefined;
	readonly 'aria-describedby'?: string | undefined;
}): ReactNode {
	const [text, setText] = useState(() => numberText(value));
	const [seen, setSeen] = useState(value);
	if (!Object.is(seen, value)) {
		setSeen(value);
		const same = text === '' ? value === undefined : Number(text) === value;
		if (!same) setText(numberText(value));
	}
	return (
		<input
			{...rest}
			className="efb-input efb-number"
			type="number"
			inputMode={integer === true ? 'numeric' : 'decimal'}
			step={integer === true ? 1 : 'any'}
			value={text}
			onChange={(e) => {
				setText(e.target.value);
				const parsed = Number(e.target.value);
				onChange(
					e.target.value === '' || Number.isNaN(parsed)
						? undefined
						: parsed,
				);
			}}
		/>
	);
}

export function NumberControl(props: NumberControlProps): ReactNode {
	const id = useId();
	const issues = props.issues ?? NONE;
	return (
		<div className={controlClass(issues)}>
			<label htmlFor={id}>{props.label}</label>
			<NumberInput
				id={id}
				value={props.value}
				onChange={props.onChange}
				integer={props.integer}
				placeholder={props.placeholder}
				aria-invalid={issues.length > 0 || undefined}
				aria-describedby={describedBy(id, props.hint, issues)}
			/>
			<Feedback id={id} hint={props.hint} issues={issues} />
		</div>
	);
}

export interface CheckboxControlProps extends ControlProps {
	readonly value: unknown;
	/** Gets `true`, or `undefined` when unchecked (keeps the JSON short). */
	readonly onChange: (value: true | undefined) => void;
}

export function CheckboxControl(props: CheckboxControlProps): ReactNode {
	const id = useId();
	const issues = props.issues ?? NONE;
	return (
		<div className={controlClass(issues, ' efb-check')}>
			<input
				id={id}
				type="checkbox"
				checked={props.value === true}
				aria-invalid={issues.length > 0 || undefined}
				aria-describedby={describedBy(id, props.hint, issues)}
				onChange={(e) =>
					props.onChange(e.target.checked ? true : undefined)
				}
			/>
			<label htmlFor={id}>{props.label}</label>
			<Feedback id={id} hint={props.hint} issues={issues} />
		</div>
	);
}

export interface SelectControlProps extends ControlProps {
	readonly value: string;
	readonly options: readonly {
		readonly value: string;
		readonly label: string;
	}[];
	readonly onChange: (value: string) => void;
}

export function SelectControl(props: SelectControlProps): ReactNode {
	const id = useId();
	const issues = props.issues ?? NONE;
	return (
		<div className={controlClass(issues)}>
			<label htmlFor={id}>{props.label}</label>
			<select
				id={id}
				className="efb-input"
				value={props.value}
				aria-invalid={issues.length > 0 || undefined}
				aria-describedby={describedBy(id, props.hint, issues)}
				onChange={(e) => props.onChange(e.target.value)}
			>
				{props.options.map((option) => (
					<option key={option.value} value={option.value}>
						{option.label}
					</option>
				))}
			</select>
			<Feedback id={id} hint={props.hint} issues={issues} />
		</div>
	);
}

/** Edits the `options` of the field at `fieldIndex` (add, rename, reorder, remove). */
export function OptionsEditor({
	fieldIndex,
}: {
	readonly fieldIndex: number;
}): ReactNode {
	const { builder, messages } = useBuilderUI();
	const field = builder.draft.fields[fieldIndex];
	const options = optionsOf(field);
	const fieldIssues = builder.issues.fields.get(fieldIndex) ?? [];
	const listIssues = fieldIssues
		.filter(
			(issue) => issue.path.length === 3 && issue.path[2] === 'options',
		)
		.map((issue) => issueMessage(issue, messages));
	return (
		<fieldset className={controlClass(listIssues, ' efb-options')}>
			<legend>{messages.props.options}</legend>
			<ol className="efb-option-list">
				{options.map((option, index) => {
					const optionId =
						isRecord(option) && typeof option['id'] === 'string'
							? option['id']
							: String(index);
					const label = messages.option(index + 1);
					return (
						<li key={optionId} className="efb-option-item">
							<TextControl
								label={label}
								value={
									isRecord(option)
										? option['label']
										: undefined
								}
								onChange={(text) =>
									builder.updateOption(fieldIndex, index, {
										label: text,
									})
								}
								issues={issuesUnder(fieldIssues, [
									'options',
									index,
								]).map((issue) =>
									issueMessage(issue, messages),
								)}
							/>
							<div className="efb-item-actions">
								<button
									type="button"
									className="efb-icon-button"
									aria-label={`${messages.moveUp}: ${label}`}
									title={messages.moveUp}
									disabled={index === 0}
									onClick={() =>
										builder.moveOption(
											fieldIndex,
											index,
											index - 1,
										)
									}
								>
									↑
								</button>
								<button
									type="button"
									className="efb-icon-button"
									aria-label={`${messages.moveDown}: ${label}`}
									title={messages.moveDown}
									disabled={index === options.length - 1}
									onClick={() =>
										builder.moveOption(
											fieldIndex,
											index,
											index + 1,
										)
									}
								>
									↓
								</button>
								<button
									type="button"
									className="efb-icon-button"
									aria-label={`${messages.removeOption}: ${label}`}
									title={messages.removeOption}
									// A choice needs at least one option.
									disabled={options.length <= 1}
									onClick={() =>
										builder.removeOption(fieldIndex, index)
									}
								>
									✕
								</button>
							</div>
						</li>
					);
				})}
			</ol>
			<button
				type="button"
				className="efb-button"
				onClick={() => builder.addOption(fieldIndex)}
			>
				+ {messages.addOption}
			</button>
			{listIssues.length > 0 && (
				<p className="efb-issue">{listIssues.join(' · ')}</p>
			)}
		</fieldset>
	);
}
