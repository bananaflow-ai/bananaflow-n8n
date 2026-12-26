import type { IExecuteFunctions } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';

import { Bananaflow } from '../nodes/Bananaflow/Bananaflow.node';
import { executeContext, fakeApi, loadOptionsContext } from './helpers';

const { methods, execute } = new Bananaflow();
const run = async (context: IExecuteFunctions) => (await execute.call(context))[0];
const agents = (count: number, from = 0) =>
	Array.from({ length: count }, (_, i) => ({ id: `id-${from + i}`, name: `Agent ${from + i}` }));

describe('Agent: Get Many', () => {
	const parameters = { resource: 'agent', operation: 'getAll' };

	it('stops at the limit', async () => {
		const api = fakeApi({ body: agents(100) });
		const output = await run(executeContext(api, [{ ...parameters, returnAll: false, limit: 2 }]));
		expect(output.map(({ json }) => json.id)).toEqual(['id-0', 'id-1']);
		expect(api.sent).toEqual([
			{ method: 'GET', path: '/public/agents', qs: { page: 1, limit: 100 } },
		]);
	});

	it('reads every page for all', async () => {
		const api = fakeApi({ body: agents(100) }, { body: agents(3, 100) });
		const output = await run(executeContext(api, [{ ...parameters, returnAll: true }]));
		expect(output).toHaveLength(103);
		expect(api.sent.map(({ qs }) => qs?.page)).toEqual([1, 2]);
	});
});

describe('Lists of the fields', () => {
	it('searches the agents by name', async () => {
		const context = loadOptionsContext(fakeApi({ body: agents(12) }));
		expect(await methods.listSearch.searchAgents.call(context, 'agent 1')).toEqual({
			results: [
				{ name: 'Agent 1', value: 'id-1' },
				{ name: 'Agent 10', value: 'id-10' },
				{ name: 'Agent 11', value: 'id-11' },
			],
		});
	});

	it('puts all agents first in a filter', async () => {
		const context = loadOptionsContext(fakeApi({ body: agents(1) }));
		expect(await methods.loadOptions.getAgents.call(context)).toEqual([
			{ name: 'All Agents', value: 'all' },
			{ name: 'Agent 0', value: 'id-0' },
		]);
	});

	it('names the caller numbers', async () => {
		const context = loadOptionsContext(
			fakeApi({
				body: [
					{ id: 1, number: '+911', label: 'Sales', is_default: true },
					{ id: 2, number: '+912', label: null, is_default: false },
				],
			}),
		);
		expect(await methods.loadOptions.getCallerNumbers.call(context)).toEqual([
			{ name: 'Sales (+911) - Default', value: 1 },
			{ name: '+912', value: 2 },
		]);
	});

	it('marks the values an agent cannot do without', async () => {
		const api = fakeApi({
			body: [
				{ name: 'customer_name', label: 'x', required: true, default: null },
				{ name: 'city', label: 'x', required: false, default: 'Pune' },
			],
		});
		const { fields } = await methods.resourceMapping.getAgentValues.call(
			loadOptionsContext(api, { agent: 'a b' }),
		);
		expect(api.sent[0].path).toBe('/public/agents/a%20b/call-fields');
		expect(fields.map(({ id, required, type }) => [id, required, type])).toEqual([
			['customer_name', true, 'string'],
			['city', false, 'string'],
		]);
	});

	it('asks for nothing before an agent is picked', async () => {
		const api = fakeApi();
		expect(
			await methods.resourceMapping.getAgentValues.call(loadOptionsContext(api, { agent: '' })),
		).toEqual({ fields: [] });
		expect(api.sent).toEqual([]);
	});

	it('gives each custom contact field its input', async () => {
		const field = (key: string, type: string, more = {}) => ({
			key,
			label: key,
			type,
			options: [],
			required: false,
			...more,
		});
		const api = fakeApi({
			body: {
				fields: [
					field('City', 'text', { required: true }),
					field('Visits', 'number'),
					field('Member', 'boolean'),
					field('Birthday', 'date'),
					field('Plan', 'select', { options: ['Gold'] }),
				],
			},
		});
		const { fields } = await methods.resourceMapping.getContactFields.call(loadOptionsContext(api));
		expect(fields.map(({ displayName, type, required }) => [displayName, type, required])).toEqual([
			['City (needed for a new contact)', 'string', false],
			['Visits', 'number', false],
			['Member', 'boolean', false],
			['Birthday (YYYY-MM-DD)', 'string', false],
			['Plan', 'options', false],
		]);
		expect(fields[4].options).toEqual([{ name: 'Gold', value: 'Gold' }]);
	});
});
