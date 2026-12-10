import { resolveText } from '@excalibur-form/core';
import type { ReactNode } from 'react';

import { ConditionEditor } from './condition-editor.tsx';
import { displayText, useBuilderUI } from './context.ts';
import {
	CheckboxControl,
	PlainTextControl,
	SelectControl,
	TextControl,
} from './controls.tsx';
import type { Patch } from './draft.ts';
import { keyFromLabel } from './ids.ts';
import { issueMessage, issuePlace, issuesUnder } from './messages.ts';

/** Properties the field editor itself shows problems for. */
const COMMON_PROPS: ReadonlySet<unknown> = new Set([
	'type',
	'label',
	'description',
	'required',
	'showIf',
	'key',
]);

/** Everything about one field: common properties, its type's editor, visibility. */
export function FieldEditor({ index }: { readonly index: number }): ReactNode {
	const ui = useBuilderUI();
	const { builder, messages, languages } = ui;
	const field = builder.draft.fields[index];
	if (field === undefined) return null;
	const fieldIssues = builder.issues.fields.get(index) ?? [];
	const issues = (prop: string) =>
		issuesUnder(fieldIssues, [prop]).map((issue) =>
			issueMessage(issue, messages),
		);
	const update = (patch: Patch) => builder.updateField(index, patch);
	const descriptor = builder.fieldTypes.find((t) => t.type === field.type);
	const answerable = builder.registry.get(field.type)?.answerable ?? true;
	const Editor = descriptor?.Editor;
	const shown = new Set([
		...COMMON_PROPS,
		...(descriptor?.editorProps ?? []),
	]);
	const other = fieldIssues.filter((issue) => !shown.has(issue.path[2]));

	const typeOptions = builder.fieldTypes.map((t) => ({
		value: t.type,
		label: resolveText(t.label, builder.locale, 'en'),
	}));
	if (descriptor === undefined) {
		typeOptions.unshift({ value: field.type, label: field.type });
	}

	// Keys come from the main language, whatever the interface shows.
	const mainLabel = displayText(field['label'], languages?.[0]);
	const takenKeys = new Set(
		builder.draft.fields
			.filter((_, i) => i !== index)
			.map((sibling) =>
				typeof sibling['key'] === 'string'
					? sibling['key']
					: sibling.id,
			),
	);

	return (
		<div className="efb-field-editor">
			<SelectControl
				label={messages.fieldType}
				value={field.type}
				options={typeOptions}
				onChange={(type) => builder.changeFieldType(index, type)}
				issues={issues('type')}
			/>
			<TextControl
				label={answerable ? messages.props.label : messages.props.title}
				value={field['label']}
				onChange={(label) => update({ label })}
				issues={issues('label')}
			/>
			<TextControl
				label={messages.props.description}
				multiline
				value={field['description']}
				onChange={(description) => update({ description })}
				issues={issues('description')}
			/>
			{answerable && (
				<CheckboxControl
					label={messages.props.required}
					value={field['required']}
					onChange={(required) => update({ required })}
					issues={issues('required')}
				/>
			)}
			{Editor !== undefined && (
				<Editor
					field={field}
					index={index}
					update={update}
					builder={builder}
					issues={issues}
				/>
			)}
			<ConditionEditor index={index} />
			{answerable && (
				<PlainTextControl
					label={messages.props.key}
					hint={messages.keyHint}
					value={field['key']}
					placeholder={field.id}
					onChange={(key) => update({ key })}
					issues={issues('key')}
					addon={
						<button
							type="button"
							className="efb-button"
							disabled={mainLabel === ''}
							onClick={() =>
								update({
									key: keyFromLabel(mainLabel, takenKeys),
								})
							}
						>
							{messages.keyFromLabel}
						</button>
					}
				/>
			)}
			<p className="efb-meta">
				{messages.fieldId}: <code>{field.id}</code>
			</p>
			{other.length > 0 && (
				<div className="efb-other-issues" role="status">
					<strong>{messages.otherProblems}</strong>
					<ul>
						{other.map((issue) => {
							const place = issuePlace(
								issue.path.slice(2),
								messages,
							);
							return (
								<li
									key={`${issue.path.join('.')}:${issue.code}`}
								>
									{place === undefined ? '' : `${place}: `}
									{issueMessage(issue, messages)}
								</li>
							);
						})}
					</ul>
				</div>
			)}
		</div>
	);
}
