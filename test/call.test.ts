import { NodeApiError, type IDataObject, type IExecuteFunctions } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';

import { Bananaflow } from '../nodes/Bananaflow/Bananaflow.node';
import { call, executeContext, fakeApi, type Reply } from './helpers';

const node = new Bananaflow();
const run = async (context: IExecuteFunctions) => (await node.execute.call(context))[0];

const AGENT = '6f1c2a54-8f0e-4b7c-9d35-2f4f0f6f3a11';
const make = (more: IDataObject = {}) => ({
	resource: 'call',
	operation: 'make',
	agent: AGENT,
	phoneNumber: '+14155550100',
	agentValues: { mappingMode: 'defineBelow', value: null },
	uniqueId: '',
	options: {},
	...more,
});
const placed: Reply = {
	body: {
		workflow_run_id: 48213,
		workflow_run_name: 'WR-API-1',
		status: 'queued',
		deadline: '2026-12-01T11:00:00Z',
	},
};

const failure = async (reply: Reply, more: IDataObject = {}): Promise<NodeApiError> => {
	const api = fakeApi(reply);
	const error = await run(executeContext(api, [make(more)])).catch((e: unknown) => e);
	expect(api.sent).toHaveLength(1);
	expect(error).toBeInstanceOf(NodeApiError);
	return error as NodeApiError;
};

describe('Call: Make', () => {
	it('sends every value and returns the call ID', async () => {
		const api = fakeApi(placed);
		const output = await run(
			executeContext(api, [
				make({
					agentValues: { value: { customer_name: 'Jane', course: 'Spoken English' } },
					uniqueId: ' order-4821 ',
					options: { callerNumberId: 7, dialBy: '2026-12-31T18:00:00' },
				}),
			]),
		);
		expect(api.sent).toEqual([
			{
				method: 'POST',
				path: `/public/agent/workflow/${AGENT}`,
				headers: { 'Idempotency-Key': 'order-4821' },
				body: {
					phone_number: '+14155550100',
					initial_context: { customer_name: 'Jane', course: 'Spoken English' },
					from_phone_number_id: 7,
					// The picker has no offset, so the time zone of the workflow decides.
					dial_by: '2026-12-31T18:00:00.000+05:30',
				},
			},
		]);
		expect(output).toEqual([
			{
				json: { id: 48213, name: 'WR-API-1', status: 'queued', deadline: '2026-12-01T11:00:00Z' },
				pairedItem: { item: 0 },
			},
		]);
	});

	it('sends nothing for the optional fields that are empty', async () => {
		const api = fakeApi(placed);
		await run(
			executeContext(api, [
				make({
					agentValues: { value: { customer_name: 'Jane', note: '', city: null } },
					options: { callerNumberId: '', dialBy: '' },
				}),
			]),
		);
		expect(api.sent[0]).toEqual({
			method: 'POST',
			path: `/public/agent/workflow/${AGENT}`,
			body: { phone_number: '+14155550100', initial_context: { customer_name: 'Jane' } },
		});
	});

	it('leaves an empty phone number out, which the API refuses', async () => {
		const api = fakeApi(placed);
		await run(executeContext(api, [make({ phoneNumber: '' })]));
		expect(api.sent[0].body).not.toHaveProperty('phone_number');
	});

	it('works for an agent without values', async () => {
		const api = fakeApi(placed);
		await run(executeContext(api, [make()]));
		expect(api.sent[0].body).toEqual({ phone_number: '+14155550100', initial_context: {} });
	});

	it('keeps 0 and false as values', async () => {
		const api = fakeApi(placed);
		await run(executeContext(api, [make({ agentValues: { value: { due: 0, vip: false } } })]));
		expect(api.sent[0].body).toMatchObject({ initial_context: { due: 0, vip: false } });
	});

	it('places one call for each input item', async () => {
		const api = fakeApi(placed, placed);
		const output = await run(executeContext(api, [make(), make({ phoneNumber: '+14155550101' })]));
		expect(api.sent.map(({ body }) => (body as IDataObject).phone_number)).toEqual([
			'+14155550100',
			'+14155550101',
		]);
		expect(output.map(({ pairedItem }) => pairedItem)).toEqual([{ item: 0 }, { item: 1 }]);
	});

	it.each(['order 4821', 'ordér', 'x'.repeat(256)])(
		'refuses the unique ID "%s" before anything is sent',
		async (uniqueId) => {
			const api = fakeApi();
			await expect(run(executeContext(api, [make({ uniqueId })]))).rejects.toThrow(
				"The 'Unique ID' has a space or a character that is not allowed",
			);
			expect(api.sent).toEqual([]);
		},
	);

	it('refuses a time it cannot read before anything is sent', async () => {
		const api = fakeApi();
		await expect(run(executeContext(api, [make({ options: { dialBy: 'soon' } })]))).rejects.toThrow(
			"'Call No Later Than' is not a date and time",
		);
		expect(api.sent).toEqual([]);
	});

	it.each<[string, Reply]>([
		['a server fault', { statusCode: 500, body: 'Internal Server Error' }],
		['a bad gateway', { statusCode: 502, body: '<html>' }],
		['a timeout', Object.assign(new Error('timeout of 300000ms exceeded'), { code: 'ETIMEDOUT' })],
		['a lost connection', Object.assign(new Error('socket hang up'), { code: 'ECONNRESET' })],
	])('says after %s that the call may have been placed, and does not retry', async (_, reply) => {
		const error = await failure(reply);
		expect(error.message).toBe('Bananaflow did not confirm the call, so it may have been placed');
		expect(error.description).toContain('places another call');
		expect(error.message + error.description).not.toMatch(/retry on fail/i);
	});

	it('says that a repeat is safe when the call has a unique ID', async () => {
		const error = await failure({ statusCode: 500 }, { uniqueId: 'order-1' });
		expect(error.description).toContain('does not place a second call');
	});

	it('does not warn after a 503, because nothing was placed then', async () => {
		const error = await failure({
			statusCode: 503,
			body: { detail: 'Calls are not available for a moment.' },
		});
		expect(error.message).toBe('Calls are not available for a moment');
		expect(error.description).toBe('Wait a few minutes, then run this node again.');
	});

	it.each<[number, unknown, string, string]>([
		[
			401,
			{ detail: 'Invalid API key' },
			'Bananaflow did not accept the API key',
			'Developers page',
		],
		[402, { detail: "You're out of credit" }, "You're out of credit", 'Open Billing'],
		[
			404,
			{ detail: 'Workflow not found' },
			'Bananaflow could not find this agent',
			"Pick another 'Agent'",
		],
		[
			422,
			{ detail: { code: 'do_not_call', message: 'x' } },
			'This phone number is on your do-not-call list, so no call was placed',
			'Remove From Do Not Call',
		],
		[
			422,
			{
				detail: {
					code: 'missing_template_variables',
					message: 'x',
					missing_variables: ['customer_name', 'course'],
				},
			},
			'This agent needs a value for: customer_name, course. No call was placed',
			"under 'Agent Values'",
		],
		[
			422,
			{ detail: 'dial_by: dial_by must be in the future' },
			'Call No Later Than must be in the future',
			'Check the fields',
		],
		[
			422,
			{
				detail: [
					{
						loc: ['body', 'dial_by'],
						msg: 'Value error, dial_by must be at most 7 days ahead',
					},
				],
			},
			'Call No Later Than must be at most 7 days ahead',
			'Check the fields',
		],
		[
			429,
			{ detail: { code: 'call_now_backlog_full', message: 'x' } },
			'Too many of your calls are waiting already, so no call was placed',
			'Wait until some calls end',
		],
		[
			400,
			{ detail: 'from_phone_number_not_found' },
			"The 'Caller Number' is no longer active, so no call was placed",
			'default number',
		],
		[418, { detail: 'some_new_code' }, 'Bananaflow did not accept this request', 'Check'],
		[429, null, 'Bananaflow is getting too many requests', 'Wait a minute'],
	])('explains a %i in plain words', async (statusCode, body, message, description) => {
		const error = await failure({ statusCode, body });
		expect(error.message).toContain(message);
		expect(error.description).toContain(description);
		expect(error.httpCode).toBe(String(statusCode));
		expect(error.context.itemIndex).toBe(0);
	});

	it('goes on with the other items when the node is set to continue', async () => {
		const api = fakeApi({ statusCode: 422, body: { detail: { code: 'do_not_call' } } }, placed);
		const output = await run(executeContext(api, [make(), make()], { continueOnFail: true }));
		expect(output).toHaveLength(2);
		expect(output[0].json.error).toContain('do-not-call list');
		expect(output[0].json.description).toContain('Remove From Do Not Call');
		expect(output[0].pairedItem).toEqual({ item: 0 });
		expect(output[1].json.id).toBe(48213);
		expect(output[1].pairedItem).toEqual({ item: 1 });
	});
});

describe('Call: Get', () => {
	const get = (more: IDataObject = {}) => ({
		resource: 'call',
		operation: 'get',
		callId: 48213,
		simplify: true,
		...more,
	});

	it('returns at most 10 fields, the transcript included', async () => {
		const api = fakeApi({ body: call });
		const [item] = await run(executeContext(api, [get()]));
		expect(api.sent).toEqual([{ method: 'GET', path: '/public/calls/48213' }]);
		expect(Object.keys(item.json)).toHaveLength(10);
		expect(item.json).toMatchObject({ id: 48213, transcript: 'assistant: Hi Jane' });
	});

	it('returns the raw call when asked', async () => {
		const [item] = await run(executeContext(fakeApi({ body: call }), [get({ simplify: false })]));
		expect(item.json).toEqual(call);
	});

	it('explains a call that is not there', async () => {
		const api = fakeApi({ statusCode: 404, body: { detail: 'Call not found' } });
		await expect(run(executeContext(api, [get()]))).rejects.toThrow(
			'Bananaflow could not find this call',
		);
	});
});

describe('Call: Get Many', () => {
	const getMany = (more: IDataObject = {}) => ({
		resource: 'call',
		operation: 'getAll',
		limit: 50,
		filters: {},
		simplify: true,
		...more,
	});

	it('sends the filters that are set and gives one item for each call', async () => {
		const api = fakeApi({ body: [call, { ...call, id: 2 }] });
		const output = await run(
			executeContext(api, [
				getMany({
					filters: {
						agentId: AGENT,
						customerNumber: '+14155550100',
						direction: 'outbound',
						outcome: 'not_connected',
					},
				}),
			]),
		);
		expect(api.sent).toEqual([
			{
				method: 'GET',
				path: '/public/calls',
				qs: {
					limit: 50,
					agent_id: AGENT,
					customer_number: '+14155550100',
					direction: 'outbound',
					outcome: 'not_connected',
				},
			},
		]);
		expect(output.map(({ json }) => json.id)).toEqual([48213, 2]);
		expect(Object.keys(output[0].json)).toHaveLength(10);
	});

	it('reads "all" and empty as no filter', async () => {
		const api = fakeApi({ body: [] });
		const output = await run(
			executeContext(api, [
				getMany({
					filters: { agentId: 'all', customerNumber: '', direction: 'all', outcome: 'all' },
				}),
			]),
		);
		expect(api.sent[0].qs).toEqual({ limit: 50 });
		expect(output).toEqual([]);
	});

	it('returns raw calls when asked', async () => {
		const [item] = await run(
			executeContext(fakeApi({ body: [call] }), [getMany({ simplify: false })]),
		);
		expect(item.json).toEqual(call);
	});
});
