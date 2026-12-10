---
'@excalibur-form/builder': minor
'@excalibur-form/core': patch
'@excalibur-form/react': patch
---

New `@excalibur-form/builder` package: `<FormBuilder>` (visual form builder with field list, field editor, condition editor and live preview), the headless `useFormBuilder` hook, and pure schema operations (`removeField`, `changeFieldType`, `pruneConditions`…). It only emits valid schemas, generates random never-reused ids, keeps conditions consistent when fields move, change type or are deleted, and ships an optional `styles.css`. Interface in English (default), Portuguese and Spanish. In the core, `isValidId` is exported. In the React package, optional props of `<FormRenderer>` and `useExcaliburForm` accept explicit `undefined`.
