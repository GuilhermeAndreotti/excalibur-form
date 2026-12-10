import type {
	ConditionOperator,
	SchemaIssue,
	SchemaIssueCode,
} from '@excalibur-form/core';

/** Schema properties the builder can name when pointing at a problem. */
export type PropName =
	| 'id'
	| 'version'
	| 'title'
	| 'description'
	| 'fields'
	| 'type'
	| 'key'
	| 'label'
	| 'required'
	| 'showIf'
	| 'placeholder'
	| 'minLength'
	| 'maxLength'
	| 'format'
	| 'min'
	| 'max'
	| 'integer'
	| 'options'
	| 'minSelected'
	| 'maxSelected'
	| 'minLabel'
	| 'maxLabel';

/** Every text the builder's own interface shows. */
export interface BuilderMessages {
	readonly formSettings: string;
	readonly fields: string;
	readonly addField: string;
	readonly noFields: string;
	readonly noSelection: string;
	readonly untitled: string;
	/** Label of a newly added question. */
	readonly newField: string;
	/** Title of a newly added section. */
	readonly newSection: string;
	readonly option: (n: number) => string;

	readonly moveUp: string;
	readonly moveDown: string;
	readonly duplicate: string;
	readonly remove: string;
	readonly undo: string;
	readonly redo: string;
	readonly hasErrors: string;
	readonly conditional: string;
	/** Short badge for fields with a condition. */
	readonly conditionalBadge: string;

	readonly fieldType: string;
	readonly fieldId: string;
	readonly keyHint: string;
	readonly keyFromLabel: string;
	readonly formatAny: string;
	readonly formatEmail: string;
	readonly formatUrl: string;
	readonly addOption: string;
	readonly removeOption: string;
	readonly otherProblems: string;

	readonly visibility: string;
	readonly alwaysShow: string;
	readonly showWhen: string;
	readonly matchAll: string;
	readonly matchAny: string;
	readonly addRule: string;
	readonly removeRule: string;
	readonly ruleField: string;
	readonly ruleOperator: string;
	readonly ruleValue: string;
	readonly listHint: string;
	readonly noEarlierFields: string;
	readonly advancedCondition: string;
	readonly removeCondition: string;
	readonly yes: string;
	readonly no: string;
	readonly operators: Readonly<Record<ConditionOperator, string>>;

	readonly preview: string;
	readonly previewLanguage: string;
	readonly previewOutdated: string;
	readonly previewEmpty: string;

	/** Names of schema properties, used to point at a problem. */
	readonly props: Readonly<Record<PropName, string>>;
	readonly issues: Readonly<Record<SchemaIssueCode, string>>;
}

const en: BuilderMessages = {
	formSettings: 'Form settings',
	fields: 'Fields',
	addField: 'Add field',
	noFields: 'No fields yet. Add the first one below.',
	noSelection: 'Select a field to edit it.',
	untitled: 'Untitled',
	newField: 'Untitled question',
	newSection: 'Untitled section',
	option: (n) => `Option ${n}`,

	moveUp: 'Move up',
	moveDown: 'Move down',
	duplicate: 'Duplicate',
	remove: 'Delete',
	undo: 'Undo',
	redo: 'Redo',
	hasErrors: 'Has errors',
	conditional: 'Shown only under a condition',
	conditionalBadge: 'if',

	fieldType: 'Type',
	fieldId: 'Field ID',
	keyHint: 'Name used in exports. Default: the field ID.',
	keyFromLabel: 'Use the label',
	formatAny: 'Any text',
	formatEmail: 'Email',
	formatUrl: 'URL',
	addOption: 'Add option',
	removeOption: 'Remove option',
	otherProblems: 'Other problems',

	visibility: 'Visibility',
	alwaysShow: 'Always show',
	showWhen: 'Show only when',
	matchAll: 'All rules match',
	matchAny: 'Any rule matches',
	addRule: 'Add rule',
	removeRule: 'Remove rule',
	ruleField: 'Question',
	ruleOperator: 'Comparison',
	ruleValue: 'Value',
	listHint: 'Separate values with commas',
	noEarlierFields:
		'Conditions can only use questions that come before this one.',
	advancedCondition:
		'This condition was written by hand and can only be changed in the JSON.',
	removeCondition: 'Remove condition',
	yes: 'Yes',
	no: 'No',
	operators: {
		eq: 'is',
		neq: 'is not',
		gt: 'is greater than',
		gte: 'is at least',
		lt: 'is less than',
		lte: 'is at most',
		in: 'is one of',
		notIn: 'is none of',
		includes: 'includes',
		answered: 'is answered',
		notAnswered: 'is not answered',
	},

	preview: 'Preview',
	previewLanguage: 'Language',
	previewOutdated: 'Fix the errors to update the preview.',
	previewEmpty: 'Add a field to see the form here.',

	props: {
		id: 'ID',
		version: 'Version',
		title: 'Title',
		description: 'Help text',
		fields: 'Fields',
		type: 'Type',
		key: 'Export key',
		label: 'Question',
		required: 'Required',
		showIf: 'Visibility',
		placeholder: 'Placeholder',
		minLength: 'Minimum length',
		maxLength: 'Maximum length',
		format: 'Format',
		min: 'Minimum',
		max: 'Maximum',
		integer: 'Whole numbers only',
		options: 'Options',
		minSelected: 'Minimum selected',
		maxSelected: 'Maximum selected',
		minLabel: 'Label for the minimum',
		maxLabel: 'Label for the maximum',
	},
	issues: {
		invalid_type: 'Invalid value',
		required: 'Required',
		invalid_value: 'Check this value',
		invalid_id:
			'Use letters, digits, "_" or "-", starting with a letter (max 64)',
		too_long: 'Too long',
		too_many: 'Too many',
		too_few: 'Add at least one',
		duplicate_id: 'This ID is already in use',
		duplicate_key: 'Another field already uses this key',
		unknown_field_type: 'Unknown field type',
		invalid_condition: 'Incomplete or invalid rule',
		unknown_reference: 'The question this refers to no longer exists',
		forward_reference: 'Only questions that come before can be used',
		unsupported_operator: 'This comparison does not fit the question',
	},
};

const pt: BuilderMessages = {
	formSettings: 'Configurações do formulário',
	fields: 'Campos',
	addField: 'Adicionar campo',
	noFields: 'Nenhum campo ainda. Adicione o primeiro abaixo.',
	noSelection: 'Selecione um campo para editar.',
	untitled: 'Sem título',
	newField: 'Pergunta sem título',
	newSection: 'Seção sem título',
	option: (n) => `Opção ${n}`,

	moveUp: 'Mover para cima',
	moveDown: 'Mover para baixo',
	duplicate: 'Duplicar',
	remove: 'Excluir',
	undo: 'Desfazer',
	redo: 'Refazer',
	hasErrors: 'Tem erros',
	conditional: 'Só aparece sob uma condição',
	conditionalBadge: 'se',

	fieldType: 'Tipo',
	fieldId: 'ID do campo',
	keyHint: 'Nome usado nas exportações. Padrão: o ID do campo.',
	keyFromLabel: 'Usar o rótulo',
	formatAny: 'Qualquer texto',
	formatEmail: 'E-mail',
	formatUrl: 'URL',
	addOption: 'Adicionar opção',
	removeOption: 'Remover opção',
	otherProblems: 'Outros problemas',

	visibility: 'Visibilidade',
	alwaysShow: 'Sempre mostrar',
	showWhen: 'Mostrar só quando',
	matchAll: 'Todas as regras valem',
	matchAny: 'Qualquer regra vale',
	addRule: 'Adicionar regra',
	removeRule: 'Remover regra',
	ruleField: 'Pergunta',
	ruleOperator: 'Comparação',
	ruleValue: 'Valor',
	listHint: 'Separe os valores com vírgulas',
	noEarlierFields:
		'As condições só podem usar perguntas que vêm antes desta.',
	advancedCondition:
		'Esta condição foi escrita à mão e só pode ser alterada no JSON.',
	removeCondition: 'Remover condição',
	yes: 'Sim',
	no: 'Não',
	operators: {
		eq: 'é',
		neq: 'não é',
		gt: 'é maior que',
		gte: 'é pelo menos',
		lt: 'é menor que',
		lte: 'é no máximo',
		in: 'é um de',
		notIn: 'não é nenhum de',
		includes: 'inclui',
		answered: 'foi respondida',
		notAnswered: 'não foi respondida',
	},

	preview: 'Pré-visualização',
	previewLanguage: 'Idioma',
	previewOutdated: 'Corrija os erros para atualizar a pré-visualização.',
	previewEmpty: 'Adicione um campo para ver o formulário aqui.',

	props: {
		id: 'ID',
		version: 'Versão',
		title: 'Título',
		description: 'Texto de ajuda',
		fields: 'Campos',
		type: 'Tipo',
		key: 'Chave de exportação',
		label: 'Pergunta',
		required: 'Obrigatório',
		showIf: 'Visibilidade',
		placeholder: 'Placeholder',
		minLength: 'Tamanho mínimo',
		maxLength: 'Tamanho máximo',
		format: 'Formato',
		min: 'Mínimo',
		max: 'Máximo',
		integer: 'Só números inteiros',
		options: 'Opções',
		minSelected: 'Mínimo de seleções',
		maxSelected: 'Máximo de seleções',
		minLabel: 'Rótulo do mínimo',
		maxLabel: 'Rótulo do máximo',
	},
	issues: {
		invalid_type: 'Valor inválido',
		required: 'Obrigatório',
		invalid_value: 'Confira este valor',
		invalid_id:
			'Use letras, dígitos, "_" ou "-", começando com uma letra (máx. 64)',
		too_long: 'Longo demais',
		too_many: 'Itens demais',
		too_few: 'Adicione pelo menos um',
		duplicate_id: 'Este ID já está em uso',
		duplicate_key: 'Outro campo já usa esta chave',
		unknown_field_type: 'Tipo de campo desconhecido',
		invalid_condition: 'Regra incompleta ou inválida',
		unknown_reference: 'A pergunta usada aqui não existe mais',
		forward_reference: 'Só dá para usar perguntas que vêm antes',
		unsupported_operator: 'Esta comparação não serve para a pergunta',
	},
};

const es: BuilderMessages = {
	formSettings: 'Ajustes del formulario',
	fields: 'Campos',
	addField: 'Añadir campo',
	noFields: 'Todavía no hay campos. Añade el primero abajo.',
	noSelection: 'Selecciona un campo para editarlo.',
	untitled: 'Sin título',
	newField: 'Pregunta sin título',
	newSection: 'Sección sin título',
	option: (n) => `Opción ${n}`,

	moveUp: 'Subir',
	moveDown: 'Bajar',
	duplicate: 'Duplicar',
	remove: 'Eliminar',
	undo: 'Deshacer',
	redo: 'Rehacer',
	hasErrors: 'Tiene errores',
	conditional: 'Solo aparece bajo una condición',
	conditionalBadge: 'si',

	fieldType: 'Tipo',
	fieldId: 'ID del campo',
	keyHint: 'Nombre usado en las exportaciones. Por defecto: el ID del campo.',
	keyFromLabel: 'Usar la etiqueta',
	formatAny: 'Cualquier texto',
	formatEmail: 'Correo',
	formatUrl: 'URL',
	addOption: 'Añadir opción',
	removeOption: 'Quitar opción',
	otherProblems: 'Otros problemas',

	visibility: 'Visibilidad',
	alwaysShow: 'Mostrar siempre',
	showWhen: 'Mostrar solo cuando',
	matchAll: 'Se cumplen todas las reglas',
	matchAny: 'Se cumple alguna regla',
	addRule: 'Añadir regla',
	removeRule: 'Quitar regla',
	ruleField: 'Pregunta',
	ruleOperator: 'Comparación',
	ruleValue: 'Valor',
	listHint: 'Separa los valores con comas',
	noEarlierFields:
		'Las condiciones solo pueden usar preguntas anteriores a esta.',
	advancedCondition:
		'Esta condición se escribió a mano y solo se puede cambiar en el JSON.',
	removeCondition: 'Quitar condición',
	yes: 'Sí',
	no: 'No',
	operators: {
		eq: 'es',
		neq: 'no es',
		gt: 'es mayor que',
		gte: 'es al menos',
		lt: 'es menor que',
		lte: 'es como máximo',
		in: 'es uno de',
		notIn: 'no es ninguno de',
		includes: 'incluye',
		answered: 'fue respondida',
		notAnswered: 'no fue respondida',
	},

	preview: 'Vista previa',
	previewLanguage: 'Idioma',
	previewOutdated: 'Corrige los errores para actualizar la vista previa.',
	previewEmpty: 'Añade un campo para ver el formulario aquí.',

	props: {
		id: 'ID',
		version: 'Versión',
		title: 'Título',
		description: 'Texto de ayuda',
		fields: 'Campos',
		type: 'Tipo',
		key: 'Clave de exportación',
		label: 'Pregunta',
		required: 'Obligatorio',
		showIf: 'Visibilidad',
		placeholder: 'Placeholder',
		minLength: 'Longitud mínima',
		maxLength: 'Longitud máxima',
		format: 'Formato',
		min: 'Mínimo',
		max: 'Máximo',
		integer: 'Solo números enteros',
		options: 'Opciones',
		minSelected: 'Mínimo de selecciones',
		maxSelected: 'Máximo de selecciones',
		minLabel: 'Etiqueta del mínimo',
		maxLabel: 'Etiqueta del máximo',
	},
	issues: {
		invalid_type: 'Valor inválido',
		required: 'Obligatorio',
		invalid_value: 'Revisa este valor',
		invalid_id:
			'Usa letras, dígitos, "_" o "-", empezando por una letra (máx. 64)',
		too_long: 'Demasiado largo',
		too_many: 'Demasiados elementos',
		too_few: 'Añade al menos uno',
		duplicate_id: 'Este ID ya está en uso',
		duplicate_key: 'Otro campo ya usa esta clave',
		unknown_field_type: 'Tipo de campo desconocido',
		invalid_condition: 'Regla incompleta o inválida',
		unknown_reference: 'La pregunta usada aquí ya no existe',
		forward_reference: 'Solo se pueden usar preguntas anteriores',
		unsupported_operator: 'Esta comparación no sirve para la pregunta',
	},
};

const TABLES: Readonly<Record<string, BuilderMessages>> = { en, pt, es };

/**
 * The builder's texts in `en`, `pt` or `es` (other languages fall back to
 * `en`), with `overrides` on top.
 */
export function builderMessages(
	locale?: string,
	overrides: Partial<BuilderMessages> = {},
): BuilderMessages {
	const language = locale?.toLowerCase().split(/[-_]/)[0] ?? 'en';
	const base = Object.hasOwn(TABLES, language)
		? (TABLES[language] as BuilderMessages)
		: en;
	return { ...base, ...overrides };
}

/** Text for a schema problem, e.g. `"Required"`. */
export function issueMessage(
	issue: SchemaIssue,
	messages: BuilderMessages,
): string {
	return Object.hasOwn(messages.issues, issue.code)
		? messages.issues[issue.code]
		: issue.message;
}

/**
 * Where a problem is, in words: `"Question"`, `"Option 2"`... `path` starts
 * after the field (or at the form, for form problems).
 */
export function issuePlace(
	path: readonly (string | number)[],
	messages: BuilderMessages,
): string | undefined {
	const [prop, index] = path;
	if (prop === 'options' && typeof index === 'number') {
		return messages.option(index + 1);
	}
	if (typeof prop !== 'string') return undefined;
	return Object.hasOwn(messages.props, prop)
		? messages.props[prop as PropName]
		: prop;
}

/**
 * Problems whose path, after skipping `skip` segments (`['fields', index]`
 * by default), starts with `prefix`.
 */
export function issuesUnder(
	issues: readonly SchemaIssue[],
	prefix: readonly (string | number)[],
	skip = 2,
): readonly SchemaIssue[] {
	return issues.filter((issue) =>
		prefix.every((segment, i) => issue.path[skip + i] === segment),
	);
}
