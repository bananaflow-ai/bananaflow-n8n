import type { IDataObject, IWebhookFunctions } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';

import { BananaflowTrigger } from '../nodes/BananaflowTrigger/BananaflowTrigger.node';
import { call, fakeApi, hookContext } from './helpers';

const trigger = new BananaflowTrigger();
const { checkExists, create, delete: remove } = trigger.webhookMethods.default;
const PATH = '/public/webhook-subscriptions';
const parameters = { event: 'call.completed', agentId: 'all', direction: 'all' };

describe('Bananaflow Trigger', () => {
	it('subscribes with the filters and remembers the subscription', async () => {
		const api = fakeApi({ statusCode: 201, body: { id: 'sub-1' } });
		const staticData: IDataObject = {};
		const context = hookContext(
			api,
			{ event: 'call.completed', agentId: 'agent-1', direction: 'inbound' },
			staticData,
		);
		expect(await checkExists.call(context)).toBe(false);
		expect(await create.call(context)).toBe(true);
		expect(api.sent).toEqual([
			{
				method: 'POST',
				path: PATH,
				body: {
					target_url: 'https://n8n.example.test/webhook/abc/webhook',
					event: 'call.completed',
					agent_id: 'agent-1',
					direction: 'inbound',
				},
			},
		]);
		expect(staticData).toEqual({ subscriptionId: 'sub-1' });
	});

	it('leaves out a direction that is hidden for calls that did not connect', async () => {
		const api = fakeApi({ body: { id: 'sub-1' } });
		await create.call(
			hookContext(api, { event: 'call.not_connected', agentId: 'all', direction: 'inbound' }),
		);
		expect(api.sent[0].body).toMatchObject({ direction: 'all' });
	});

	it('replaces the subscription it had, so a restart never sends a call twice', async () => {
		const api = fakeApi({ statusCode: 204 }, { body: { id: 'sub-2' } });
		const staticData: IDataObject = { subscriptionId: 'sub-1' };
		await create.call(hookContext(api, parameters, staticData));
		expect(api.sent.map(({ method, path }) => `${method} ${path}`)).toEqual([
			`DELETE ${PATH}/sub-1`,
			`POST ${PATH}`,
		]);
		expect(staticData).toEqual({ subscriptionId: 'sub-2' });
	});

	it('keeps the old subscription in mind when it could not be ended', async () => {
		const api = fakeApi({ statusCode: 500 });
		const staticData: IDataObject = { subscriptionId: 'sub-1' };
		await expect(create.call(hookContext(api, parameters, staticData))).rejects.toThrow(
			'Bananaflow is not available right now',
		);
		expect(staticData).toEqual({ subscriptionId: 'sub-1' });
	});

	it('explains an address that is not https', async () => {
		const api = fakeApi();
		await expect(
			create.call(hookContext(api, parameters, {}, 'http://localhost:5678/webhook/abc')),
		).rejects.toThrow('Bananaflow can only send calls to an https address');
		expect(api.sent).toEqual([]);
	});

	it('unsubscribes', async () => {
		const api = fakeApi({ statusCode: 204 });
		const staticData: IDataObject = { subscriptionId: 'sub-1' };
		expect(await remove.call(hookContext(api, parameters, staticData))).toBe(true);
		expect(api.sent).toEqual([{ method: 'DELETE', path: `${PATH}/sub-1` }]);
		expect(staticData).toEqual({});
	});

	it('has nothing to unsubscribe before it subscribed', async () => {
		const api = fakeApi();
		expect(await remove.call(hookContext(api, parameters))).toBe(true);
		expect(api.sent).toEqual([]);
	});

	it('passes the call on as it is', async () => {
		const context = {
			getBodyData: () => call,
			helpers: { returnJsonArray: (json: IDataObject) => [{ json }] },
		} as unknown as IWebhookFunctions;
		expect(await trigger.webhook.call(context)).toEqual({ workflowData: [[{ json: call }]] });
	});
});
