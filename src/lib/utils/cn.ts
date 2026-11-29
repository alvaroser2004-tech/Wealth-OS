/** Joins class names, skipping falsy values. */
export const cn = (...classes: readonly (string | false | null | undefined)[]): string => classes.filter(Boolean).join(" ");
