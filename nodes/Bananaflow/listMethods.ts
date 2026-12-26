import type {
	ILoadOptionsFunctions,
	INodeListSearchResult,
	INodePropertyOptions,
	ResourceMapperField,
	ResourceMapperFields,
} from 'n8n-workflow';

import {
	agentFilterOptions,
	searchAgents as search,
	type CallerNumber,
	type CallField,
	type ContactField,
} from '../shared/api';
import { apiRequest } from '../shared/transport';
import { isFilled } from './values';

export async function searchAgents(
	this: ILoadOptionsFunctions,
	filter?: string,
): Promise<INodeListSearchResult> {
	return await search(this, filter);
}

export async function getAgents(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
	return await agentFilterOptions(this);
}

export async function getCallerNumbers(
	this: ILoadOptionsFunctions,
): Promise<INodePropertyOptions[]> {
	const numbers = await apiRequest<CallerNumber[]>(this, {
		method: 'GET',
		path: '/public/caller-numbers',
	});
	return numbers.map(({ id, number, label, is_default }) => ({
		name: `${label ? `${label} (${number})` : number}${is_default ? ' - Default' : ''}`,
		value: id,
	}));
}

const mapperField = (
	field: Pick<ResourceMapperField, 'id' | 'displayName' | 'required' | 'type'> &
		Partial<ResourceMapperField>,
): ResourceMapperField => ({
	defaultMatch: false,
	canBeUsedToMatch: false,
	display: true,
	...field,
});

export async function getAgentValues(this: ILoadOptionsFunctions): Promise<ResourceMapperFields> {
	const agentId = this.getCurrentNodeParameter('agent', { extractValue: true });
	if (!isFilled(agentId)) return { fields: [] };
	const fields = await apiRequest<CallField[]>(this, {
		method: 'GET',
		path: `/public/agents/${encodeURIComponent(String(agentId))}/call-fields`,
	});
	return {
		fields: fields.map(({ name, required }) =>
			mapperField({ id: name, displayName: name, required, type: 'string' }),
		),
	};
}

const contactMapperField = (field: ContactField): ResourceMapperField => {
	// Only a new contact needs its required fields, so none is mandatory here: the
	// node also updates contacts.
	const label = field.required ? `${field.label} (needed for a new contact)` : field.label;
	const base = { id: field.key, displayName: label, required: false };
	switch (field.type) {
		case 'select':
			return mapperField({
				...base,
				type: 'options',
				options: field.options.map((option) => ({ name: option, value: option })),
			});
		case 'date':
			// The API takes a day without a time, which a date and time picker cannot give.
			return mapperField({ ...base, displayName: `${label} (YYYY-MM-DD)`, type: 'string' });
		case 'number':
		case 'boolean':
			return mapperField({ ...base, type: field.type });
		default:
			return mapperField({ ...base, type: 'string' });
	}
};

export async function getContactFields(this: ILoadOptionsFunctions): Promise<ResourceMapperFields> {
	const { fields } = await apiRequest<{ fields: ContactField[] }>(this, {
		method: 'GET',
		path: '/contacts/fields',
	});
	return { fields: fields.map(contactMapperField) };
}
