import type { LocalizedText } from '@excalibur-form/core';
import type { ComponentType } from 'react';

import type { DraftField, Patch } from './draft.ts';
import type { BuilderMessages } from './messages.ts';
import type { FormBuilderController } from './use-form-builder.ts';

export interface CreateFieldContext {
	/** The builder's texts, for default labels such as "Option 1". */
	readonly messages: BuilderMessages;
	/** A new option id. */
	readonly optionId: () => string;
}

/** Props of the component that edits a type's own properties. */
export interface FieldEditorProps {
	readonly field: DraftField;
	readonly index: number;
	/** Changes properties of the field (`undefined` removes one). */
	readonly update: (patch: Patch) => void;
	readonly builder: FormBuilderController;
	/** Messages of the problems with a property, ready to show. */
	readonly issues: (prop: string) => readonly string[];
}

/**
 * A field type as the builder offers it. The type itself must exist in the
 * registry given to the builder (`createRegistry`).
 */
export interface BuilderFieldType {
	readonly type: string;
	/** Name in the "Add field" menu and the type picker. */
	readonly label: LocalizedText;
	/** Starting configuration of a new field (e.g. two options). */
	readonly create?: (context: CreateFieldContext) => Patch;
	/** Edits the type-specific properties. */
	readonly Editor?: ComponentType<FieldEditorProps>;
	/**
	 * Properties whose problems the `Editor` shows next to its inputs. Problems
	 * with any other property are listed at the end of the field editor.
	 */
	readonly editorProps?: readonly string[];
}
