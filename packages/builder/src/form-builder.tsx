import { resolveText } from '@excalibur-form/core';
import { FormRenderer, type FieldComponents } from '@excalibur-form/react';
import { useId, useMemo, useState, type ReactNode } from 'react';

import { referencedFields } from './conditions.ts';
import {
	BuilderUIContext,
	displayText,
	pickLanguage,
	useBuilderUI,
	visuallyHidden,
} from './context.ts';
import { NumberControl, PlainTextControl, TextControl } from './controls.tsx';
import type { DraftField } from './draft.ts';
import { FieldEditor } from './field-editor.tsx';
import { issueMessage, issuesUnder } from './messages.ts';
import {
	useFormBuilder,
	type FormBuilderController,
	type UseFormBuilderOptions,
} from './use-form-builder.ts';

export interface FormBuilderBaseProps {
	/**
	 * Languages the form's texts are written in, e.g. `['en', 'pt']`: every
	 * text gets one input per language. Default: plain strings.
	 */
	readonly languages?: readonly string[] | undefined;
	/** Shows a live preview of the form. Default: `true`. */
	readonly preview?: boolean | undefined;
	/** Components for the preview (same as `<FormRenderer components>`). */
	readonly previewComponents?: FieldComponents | undefined;
	readonly className?: string | undefined;
}

export type FormBuilderProps = FormBuilderBaseProps &
	(
		| {
				/** State from `useFormBuilder` (to read or drive it from outside). */
				readonly controller: FormBuilderController;
		  }
		| UseFormBuilderOptions
	);

/**
 * Visual form builder: add, reorder and configure fields, edit conditions and
 * see a preview. `onChange` only ever receives valid schemas.
 */
export function FormBuilder(props: FormBuilderProps): ReactNode {
	return 'controller' in props ? (
		<BuilderView {...props} />
	) : (
		<UncontrolledFormBuilder {...props} />
	);
}

function UncontrolledFormBuilder(
	props: FormBuilderBaseProps & UseFormBuilderOptions,
): ReactNode {
	const controller = useFormBuilder(props);
	return <BuilderView {...props} controller={controller} />;
}

function BuilderView(
	props: FormBuilderBaseProps & {
		readonly controller: FormBuilderController;
	},
): ReactNode {
	const { controller: builder, languages } = props;
	const { messages } = builder;
	const textLocale = pickLanguage(languages, builder.locale);
	const fallbackLocale = languages?.[0];
	const ui = useMemo(
		() => ({
			builder,
			messages,
			languages,
			text: (value: unknown) =>
				displayText(value, textLocale, fallbackLocale),
		}),
		[builder, messages, languages, textLocale, fallbackLocale],
	);
	return (
		<BuilderUIContext.Provider value={ui}>
			<div className={props.className ?? 'efb'}>
				<div className="efb-toolbar">
					<button
						type="button"
						className="efb-button"
						disabled={!builder.canUndo}
						onClick={builder.undo}
					>
						↶ {messages.undo}
					</button>
					<button
						type="button"
						className="efb-button"
						disabled={!builder.canRedo}
						onClick={builder.redo}
					>
						↷ {messages.redo}
					</button>
				</div>
				<FormSettings />
				<div
					className={`efb-main${props.preview === false ? '' : ' efb-with-preview'}`}
				>
					<FieldList />
					<section
						className="efb-editor"
						aria-label={messages.fieldType}
					>
						{builder.selectedIndex >= 0 ? (
							<FieldEditor
								key={builder.selectedId}
								index={builder.selectedIndex}
							/>
						) : (
							<p className="efb-empty">{messages.noSelection}</p>
						)}
					</section>
					{props.preview !== false && (
						<Preview components={props.previewComponents} />
					)}
				</div>
			</div>
		</BuilderUIContext.Provider>
	);
}

function FormSettings(): ReactNode {
	const { builder, messages } = useBuilderUI();
	const { draft } = builder;
	const issues = (prop: string) =>
		issuesUnder(builder.issues.form, [prop], 0).map((issue) =>
			issueMessage(issue, messages),
		);
	const fieldsIssues = issues('fields');
	return (
		<details className="efb-settings">
			<summary>
				{messages.formSettings}
				{builder.issues.form.length > 0 && (
					<span
						className="efb-flag efb-flag-error"
						title={messages.hasErrors}
					>
						!
						<span style={visuallyHidden}>
							{' '}
							{messages.hasErrors}
						</span>
					</span>
				)}
			</summary>
			<TextControl
				label={messages.props.title}
				value={draft['title']}
				onChange={(title) => builder.updateForm({ title })}
				issues={issues('title')}
			/>
			<TextControl
				label={messages.props.description}
				multiline
				value={draft['description']}
				onChange={(description) => builder.updateForm({ description })}
				issues={issues('description')}
			/>
			<div className="efb-row">
				<PlainTextControl
					label={messages.props.id}
					value={draft.id}
					onChange={(id) => builder.updateForm({ id: id ?? '' })}
					issues={issues('id')}
				/>
				<NumberControl
					label={messages.props.version}
					integer
					value={draft.version}
					onChange={(version) =>
						builder.updateForm({ version: version ?? 0 })
					}
					issues={issues('version')}
				/>
			</div>
			{fieldsIssues.length > 0 && (
				<p className="efb-issue">{fieldsIssues.join(' · ')}</p>
			)}
		</details>
	);
}

function FieldList(): ReactNode {
	const { builder, messages } = useBuilderUI();
	const headingId = useId();
	const { fields } = builder.draft;
	return (
		<section className="efb-fields" aria-labelledby={headingId}>
			<h3 id={headingId} className="efb-heading">
				{messages.fields}
			</h3>
			{fields.length === 0 ? (
				<p className="efb-empty">{messages.noFields}</p>
			) : (
				<ol className="efb-field-list">
					{fields.map((field, index) => (
						<FieldItem key={field.id} field={field} index={index} />
					))}
				</ol>
			)}
			<div
				className="efb-add"
				role="group"
				aria-label={messages.addField}
			>
				<span className="efb-add-label" aria-hidden="true">
					{messages.addField}
				</span>
				{builder.fieldTypes.map((fieldType) => (
					<button
						key={fieldType.type}
						type="button"
						className="efb-button efb-add-button"
						onClick={() => builder.addField(fieldType.type)}
					>
						+ {resolveText(fieldType.label, builder.locale, 'en')}
					</button>
				))}
			</div>
		</section>
	);
}

function FieldItem({
	field,
	index,
}: {
	field: DraftField;
	index: number;
}): ReactNode {
	const { builder, messages, text } = useBuilderUI();
	const selected = builder.selectedId === field.id;
	const bounds = builder.moveBounds(index);
	const descriptor = builder.fieldTypes.find((t) => t.type === field.type);
	const typeLabel =
		descriptor === undefined
			? field.type
			: resolveText(descriptor.label, builder.locale, 'en');
	const label = text(field['label']) || messages.untitled;
	const hasIssues = builder.issues.fields.has(index);
	const conditional = referencedFields(field['showIf']).size > 0;
	const action = (name: string) => `${name}: ${label}`;
	return (
		<li
			className={`efb-field-item${selected ? ' efb-selected' : ''}${hasIssues ? ' efb-invalid' : ''}`}
		>
			<button
				type="button"
				className="efb-field-select"
				aria-current={selected ? 'true' : undefined}
				onClick={() => builder.select(field.id)}
			>
				<span className="efb-field-type">{typeLabel}</span>
				<span className="efb-field-label">
					{label}
					{field['required'] === true && (
						<span className="efb-required" aria-hidden="true">
							{' '}
							*
						</span>
					)}
				</span>
				{conditional && (
					<span
						className="efb-flag efb-flag-condition"
						title={messages.conditional}
					>
						{messages.conditionalBadge}
						<span style={visuallyHidden}>
							{' '}
							{messages.conditional}
						</span>
					</span>
				)}
				{hasIssues && (
					<span
						className="efb-flag efb-flag-error"
						title={messages.hasErrors}
					>
						!
						<span style={visuallyHidden}>
							{' '}
							{messages.hasErrors}
						</span>
					</span>
				)}
			</button>
			<div className="efb-item-actions">
				<button
					type="button"
					className="efb-icon-button"
					aria-label={action(messages.moveUp)}
					title={messages.moveUp}
					disabled={index - 1 < bounds.min}
					onClick={() => builder.moveField(index, index - 1)}
				>
					↑
				</button>
				<button
					type="button"
					className="efb-icon-button"
					aria-label={action(messages.moveDown)}
					title={messages.moveDown}
					disabled={index + 1 > bounds.max}
					onClick={() => builder.moveField(index, index + 1)}
				>
					↓
				</button>
				<button
					type="button"
					className="efb-icon-button"
					aria-label={action(messages.duplicate)}
					title={messages.duplicate}
					onClick={() => builder.duplicateField(index)}
				>
					⧉
				</button>
				<button
					type="button"
					className="efb-icon-button efb-danger"
					aria-label={action(messages.remove)}
					title={messages.remove}
					onClick={() => builder.removeField(index)}
				>
					✕
				</button>
			</div>
		</li>
	);
}

function Preview({
	components,
}: {
	components: FieldComponents | undefined;
}): ReactNode {
	const { builder, messages, languages } = useBuilderUI();
	const headingId = useId();
	const [locale, setLocale] = useState(() =>
		pickLanguage(languages, builder.locale),
	);
	const { form } = builder;
	return (
		<section className="efb-preview" aria-labelledby={headingId}>
			<div className="efb-preview-header">
				<h3 id={headingId} className="efb-heading">
					{messages.preview}
				</h3>
				{languages !== undefined && languages.length > 1 && (
					<select
						className="efb-input"
						aria-label={messages.previewLanguage}
						value={locale}
						onChange={(e) => setLocale(e.target.value)}
					>
						{languages.map((language) => (
							<option key={language} value={language}>
								{language}
							</option>
						))}
					</select>
				)}
			</div>
			{!builder.result.ok && form !== null && (
				<p className="efb-preview-note" role="status">
					{messages.previewOutdated}
				</p>
			)}
			{form === null || form.schema.fields.length === 0 ? (
				<p className="efb-empty">{messages.previewEmpty}</p>
			) : (
				<>
					{form.schema.title !== undefined && (
						<h4 className="efb-preview-title">
							{resolveText(
								form.schema.title,
								locale,
								languages?.[0],
							)}
						</h4>
					)}
					<FormRenderer
						form={form}
						locale={locale}
						fallbackLocale={languages?.[0]}
						{...(components === undefined ? {} : { components })}
					/>
				</>
			)}
		</section>
	);
}
