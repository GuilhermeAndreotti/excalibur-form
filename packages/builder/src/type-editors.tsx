import type { ReactNode } from 'react';

import {
	CheckboxControl,
	NumberControl,
	OptionsEditor,
	SelectControl,
	TextControl,
} from './controls.tsx';
import type { FieldEditorProps } from './types.ts';

function Lengths({ field, update, issues, builder }: FieldEditorProps) {
	const { props } = builder.messages;
	return (
		<div className="efb-row">
			<NumberControl
				label={props.minLength}
				integer
				value={field['minLength']}
				onChange={(minLength) => update({ minLength })}
				issues={issues('minLength')}
			/>
			<NumberControl
				label={props.maxLength}
				integer
				value={field['maxLength']}
				onChange={(maxLength) => update({ maxLength })}
				issues={issues('maxLength')}
			/>
		</div>
	);
}

function Placeholder({ field, update, issues, builder }: FieldEditorProps) {
	return (
		<TextControl
			label={builder.messages.props.placeholder}
			value={field['placeholder']}
			onChange={(placeholder) => update({ placeholder })}
			issues={issues('placeholder')}
		/>
	);
}

export function TextEditor(props: FieldEditorProps): ReactNode {
	const { field, update, issues, builder } = props;
	const { messages } = builder;
	const format = field['format'];
	return (
		<>
			<SelectControl
				label={messages.props.format}
				value={typeof format === 'string' ? format : ''}
				options={[
					{ value: '', label: messages.formatAny },
					{ value: 'email', label: messages.formatEmail },
					{ value: 'url', label: messages.formatUrl },
				]}
				onChange={(value) => update({ format: value || undefined })}
				issues={issues('format')}
			/>
			<Lengths {...props} />
			<Placeholder {...props} />
		</>
	);
}

export function LongTextEditor(props: FieldEditorProps): ReactNode {
	return (
		<>
			<Lengths {...props} />
			<Placeholder {...props} />
		</>
	);
}

export function NumberEditor(props: FieldEditorProps): ReactNode {
	const { field, update, issues, builder } = props;
	const { props: names } = builder.messages;
	return (
		<>
			<div className="efb-row">
				<NumberControl
					label={names.min}
					value={field['min']}
					onChange={(min) => update({ min })}
					issues={issues('min')}
				/>
				<NumberControl
					label={names.max}
					value={field['max']}
					onChange={(max) => update({ max })}
					issues={issues('max')}
				/>
			</div>
			<CheckboxControl
				label={names.integer}
				value={field['integer']}
				onChange={(integer) => update({ integer })}
				issues={issues('integer')}
			/>
			<Placeholder {...props} />
		</>
	);
}

export function ChoiceEditor({ index }: FieldEditorProps): ReactNode {
	return <OptionsEditor fieldIndex={index} />;
}

export function MultiChoiceEditor(props: FieldEditorProps): ReactNode {
	const { field, update, issues, builder, index } = props;
	const { props: names } = builder.messages;
	return (
		<>
			<OptionsEditor fieldIndex={index} />
			<div className="efb-row">
				<NumberControl
					label={names.minSelected}
					integer
					value={field['minSelected']}
					onChange={(minSelected) => update({ minSelected })}
					issues={issues('minSelected')}
				/>
				<NumberControl
					label={names.maxSelected}
					integer
					value={field['maxSelected']}
					onChange={(maxSelected) => update({ maxSelected })}
					issues={issues('maxSelected')}
				/>
			</div>
		</>
	);
}

export function ScaleEditor({
	field,
	update,
	issues,
	builder,
}: FieldEditorProps): ReactNode {
	const { props: names } = builder.messages;
	return (
		<>
			<div className="efb-row">
				<NumberControl
					label={names.min}
					integer
					placeholder="1"
					value={field['min']}
					onChange={(min) => update({ min })}
					issues={issues('min')}
				/>
				<NumberControl
					label={names.max}
					integer
					placeholder="5"
					value={field['max']}
					onChange={(max) => update({ max })}
					issues={issues('max')}
				/>
			</div>
			<TextControl
				label={names.minLabel}
				value={field['minLabel']}
				onChange={(minLabel) => update({ minLabel })}
				issues={issues('minLabel')}
			/>
			<TextControl
				label={names.maxLabel}
				value={field['maxLabel']}
				onChange={(maxLabel) => update({ maxLabel })}
				issues={issues('maxLabel')}
			/>
		</>
	);
}
