import { resolveText, type LocalizedText } from '@excalibur-form/core';
import {
	createContext,
	useContext,
	type Context,
	type CSSProperties,
} from 'react';

import { isRecord } from './draft.ts';
import type { BuilderMessages } from './messages.ts';
import type { FormBuilderController } from './use-form-builder.ts';

export interface BuilderUI {
	readonly builder: FormBuilderController;
	readonly messages: BuilderMessages;
	/** Languages the form's texts are written in (one input per language). */
	readonly languages: readonly string[] | undefined;
	/**
	 * Shows a text of the form (a label...) in the interface language when
	 * the form has it, else in its first language.
	 */
	readonly text: (value: unknown) => string;
}

export const BuilderUIContext: Context<BuilderUI | null> =
	createContext<BuilderUI | null>(null);

export function useBuilderUI(): BuilderUI {
	const ui = useContext(BuilderUIContext);
	if (ui === null) {
		throw new Error('Builder controls must be used inside <FormBuilder>');
	}
	return ui;
}

/** A draft text as a string: `''` when it isn't a valid `LocalizedText`. */
export function displayText(
	value: unknown,
	locale?: string,
	fallbackLocale?: string,
): string {
	if (typeof value === 'string') return value;
	if (!isRecord(value)) return '';
	const text = resolveText(value as LocalizedText, locale, fallbackLocale);
	return typeof text === 'string' ? text : '';
}

/** Hides content visually but keeps it for screen readers. */
export const visuallyHidden: CSSProperties = {
	position: 'absolute',
	width: 1,
	height: 1,
	margin: -1,
	padding: 0,
	overflow: 'hidden',
	clip: 'rect(0 0 0 0)',
	whiteSpace: 'nowrap',
	border: 0,
};

/**
 * The content language that matches the interface `locale` (`pt-BR` → `pt`),
 * else the first one.
 */
export function pickLanguage(
	languages: readonly string[] | undefined,
	locale: string | undefined,
): string | undefined {
	const wanted = locale?.toLowerCase();
	const base = wanted?.split(/[-_]/)[0];
	return (
		languages?.find((language) => language.toLowerCase() === wanted) ??
		languages?.find((language) => language.toLowerCase() === base) ??
		languages?.[0] ??
		locale
	);
}
