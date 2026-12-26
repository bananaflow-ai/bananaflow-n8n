import type { IDataObject } from 'n8n-workflow';

/** A field the user left empty arrives as undefined, null or blank text. */
export const isFilled = (value: unknown): boolean =>
	value !== undefined && value !== null && !(typeof value === 'string' && value.trim() === '');

/** Text without the spaces around it, or undefined when there is none. */
export const filledText = (value: unknown): string | undefined =>
	isFilled(value) ? String(value).trim() : undefined;

/** The entries that have a value. 0 and false are values. */
export const onlyFilled = (values: IDataObject): IDataObject =>
	Object.fromEntries(Object.entries(values).filter(([, value]) => isFilled(value)));

/** A filter, or undefined for "all", which is how the API reads "no filter". */
export const chosenFilter = (value: unknown): string | undefined => {
	const text = filledText(value);
	return text === 'all' ? undefined : text;
};
