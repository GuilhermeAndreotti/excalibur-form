import {
	ChoiceEditor,
	LongTextEditor,
	MultiChoiceEditor,
	NumberEditor,
	ScaleEditor,
	TextEditor,
} from './type-editors.tsx';
import type { BuilderFieldType } from './types.ts';

const twoOptions: BuilderFieldType['create'] = ({ messages, optionId }) => ({
	options: [
		{ id: optionId(), label: messages.option(1) },
		{ id: optionId(), label: messages.option(2) },
	],
});

/** The built-in types as the builder offers them. */
export const builtinBuilderTypes: readonly BuilderFieldType[] = Object.freeze([
	{
		type: 'text',
		label: { en: 'Short text', pt: 'Texto curto', es: 'Texto corto' },
		Editor: TextEditor,
		editorProps: ['format', 'minLength', 'maxLength', 'placeholder'],
	},
	{
		type: 'longText',
		label: { en: 'Long text', pt: 'Texto longo', es: 'Texto largo' },
		Editor: LongTextEditor,
		editorProps: ['minLength', 'maxLength', 'placeholder'],
	},
	{
		type: 'number',
		label: { en: 'Number', pt: 'Número', es: 'Número' },
		Editor: NumberEditor,
		editorProps: ['min', 'max', 'integer', 'placeholder'],
	},
	{
		type: 'boolean',
		label: { en: 'Yes / No', pt: 'Sim / Não', es: 'Sí / No' },
	},
	{
		type: 'choice',
		label: { en: 'Single choice', pt: 'Escolha única', es: 'Opción única' },
		create: twoOptions,
		Editor: ChoiceEditor,
		editorProps: ['options'],
	},
	{
		type: 'multiChoice',
		label: {
			en: 'Multiple choice',
			pt: 'Múltipla escolha',
			es: 'Opción múltiple',
		},
		create: twoOptions,
		Editor: MultiChoiceEditor,
		editorProps: ['options', 'minSelected', 'maxSelected'],
	},
	{
		type: 'scale',
		label: { en: 'Scale', pt: 'Escala', es: 'Escala' },
		Editor: ScaleEditor,
		editorProps: ['min', 'max', 'minLabel', 'maxLabel'],
	},
	{
		type: 'section',
		label: { en: 'Section', pt: 'Seção', es: 'Sección' },
	},
]);
