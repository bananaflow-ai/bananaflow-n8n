import type { IDataObject, INodeListSearchResult, INodePropertyOptions } from 'n8n-workflow';

import { apiRequest, type ApiContext } from './transport';

export interface Agent extends IDataObject {
	id: string;
	name: string;
}

export interface CallField {
	name: string;
	required: boolean;
	default: string | null;
}

export interface CallerNumber {
	id: number;
	number: string;
	label: string | null;
	is_default: boolean;
}

export interface ContactField {
	key: string;
	label: string;
	type: 'text' | 'number' | 'date' | 'boolean' | 'select';
	options: string[];
	required: boolean;
}

const AGENTS_PER_PAGE = 100;

/** The published agents by name: the first `limit`, or all of them. */
export async function listAgents(
	context: ApiContext,
	limit = Number.POSITIVE_INFINITY,
	itemIndex?: number,
): Promise<Agent[]> {
	const agents: Agent[] = [];
	for (let page = 1; ; page++) {
		const answer = await apiRequest<Agent[]>(context, {
			method: 'GET',
			path: '/public/agents',
			qs: { page, limit: AGENTS_PER_PAGE },
			itemIndex,
		});
		agents.push(...answer);
		// A page that is not full is the last one.
		if (answer.length < AGENTS_PER_PAGE || agents.length >= limit) break;
	}
	return agents.slice(0, limit);
}

const matches = (name: string, filter: string | undefined): boolean =>
	filter === undefined || name.toLowerCase().includes(filter.toLowerCase());

/** The agents for a "From List" field. */
export async function searchAgents(
	context: ApiContext,
	filter: string | undefined,
): Promise<INodeListSearchResult> {
	const agents = await listAgents(context);
	return {
		results: agents
			.filter(({ name }) => matches(name, filter))
			.map(({ id, name }) => ({ name, value: id })),
	};
}

/** The agents for a filter, with "All Agents" first. */
export async function agentFilterOptions(context: ApiContext): Promise<INodePropertyOptions[]> {
	const agents = await listAgents(context);
	return [
		{ name: 'All Agents', value: 'all' },
		...agents.map(({ id, name }) => ({ name, value: id })),
	];
}
