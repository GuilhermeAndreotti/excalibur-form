import type { PathSegment } from '@excalibur-form/core';

import { isRecord } from './draft.ts';

/** A comparison being edited (`{ field, op, value }`), possibly incomplete. */
export type DraftRule = Readonly<Record<string, unknown>>;

export type Combinator = 'all' | 'any';

/**
 * What the condition editor can show: no condition, or a flat list of rules
 * joined by `all` / `any`. Anything else (nesting, `not`) is `advanced`.
 */
export type RuleModel =
	| { readonly kind: 'none' }
	| {
			readonly kind: 'rules';
			readonly combinator: Combinator;
			readonly rules: readonly DraftRule[];
			/** The condition is the rule itself, not a group around it. */
			readonly single: boolean;
	  }
	| { readonly kind: 'advanced' };

const GROUP_KEYS = ['all', 'any', 'not'] as const;

function groupKeyOf(node: Record<string, unknown>) {
	return GROUP_KEYS.find((key) => Object.hasOwn(node, key));
}

export function isRule(node: unknown): node is DraftRule {
	return isRecord(node) && groupKeyOf(node) === undefined;
}

export function toRuleModel(condition: unknown): RuleModel {
	if (condition === undefined) return { kind: 'none' };
	if (isRule(condition)) {
		return {
			kind: 'rules',
			combinator: 'all',
			rules: [condition],
			single: true,
		};
	}
	if (isRecord(condition) && Object.keys(condition).length === 1) {
		const key = groupKeyOf(condition);
		const list = key === undefined ? undefined : condition[key];
		if (
			(key === 'all' || key === 'any') &&
			Array.isArray(list) &&
			list.length > 0 &&
			list.every(isRule)
		) {
			return {
				kind: 'rules',
				combinator: key,
				rules: list,
				single: false,
			};
		}
	}
	return { kind: 'advanced' };
}

/** Back to a condition: nothing, the rule itself, or an `all`/`any` group. */
export function fromRules(
	combinator: Combinator,
	rules: readonly DraftRule[],
): unknown {
	if (rules.length === 0) return undefined;
	if (rules.length === 1) return rules[0];
	return combinator === 'all' ? { all: rules } : { any: rules };
}

/** Path of a rule inside the condition, as schema issues report it. */
export function rulePath(
	model: Extract<RuleModel, { kind: 'rules' }>,
	index: number,
): readonly PathSegment[] {
	return model.single ? [] : [model.combinator, index];
}

/** Ids of every field the condition refers to. */
export function referencedFields(
	condition: unknown,
	out: Set<string> = new Set(),
): Set<string> {
	if (!isRecord(condition)) return out;
	const key = groupKeyOf(condition);
	if (key === 'not') referencedFields(condition['not'], out);
	else if (key !== undefined) {
		const list = condition[key];
		if (Array.isArray(list)) {
			for (const child of list as unknown[]) referencedFields(child, out);
		}
	} else if (typeof condition['field'] === 'string') {
		out.add(condition['field']);
	}
	return out;
}

/** Applies `fn` to every rule of the condition. */
export function mapRules(
	condition: unknown,
	fn: (rule: DraftRule) => DraftRule,
): unknown {
	if (!isRecord(condition)) return condition;
	const key = groupKeyOf(condition);
	if (key === undefined) return fn(condition);
	if (key === 'not') {
		return { ...condition, not: mapRules(condition['not'], fn) };
	}
	const list = condition[key];
	return Array.isArray(list)
		? {
				...condition,
				[key]: list.map((child: unknown) => mapRules(child, fn)),
			}
		: condition;
}

export const pathKey = (path: readonly PathSegment[]): string =>
	JSON.stringify(path);

/**
 * Removes the nodes at the given paths (keys from `pathKey`). A group left
 * empty and a `not` left without its condition go too; `undefined` means the
 * whole condition is gone.
 */
export function removeNodes(
	node: unknown,
	marked: ReadonlySet<string>,
	path: readonly PathSegment[] = [],
): unknown {
	if (marked.has(pathKey(path))) return undefined;
	if (!isRecord(node)) return node;
	const key = groupKeyOf(node);
	if (key === 'not') {
		const inner = removeNodes(node['not'], marked, [...path, 'not']);
		return inner === undefined ? undefined : { ...node, not: inner };
	}
	if (key === undefined) return node;
	const list = node[key];
	if (!Array.isArray(list)) return node;
	const children = list
		.map((child: unknown, i) =>
			removeNodes(child, marked, [...path, key, i]),
		)
		.filter((child) => child !== undefined);
	if (children.length === list.length) return node;
	return children.length === 0 ? undefined : { ...node, [key]: children };
}

/** The node at `path`, or `undefined`. */
export function nodeAt(node: unknown, path: readonly PathSegment[]): unknown {
	let current = node;
	for (const segment of path) {
		if (typeof segment === 'number') {
			current = Array.isArray(current) ? current[segment] : undefined;
		} else {
			current =
				isRecord(current) && Object.hasOwn(current, segment)
					? current[segment]
					: undefined;
		}
	}
	return current;
}
