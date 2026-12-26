import type { IDataObject, IExecuteFunctions } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';

import { Bananaflow } from '../nodes/Bananaflow/Bananaflow.node';
import { contact, executeContext, fakeApi } from './helpers';

const node = new Bananaflow();
const run = async (context: IExecuteFunctions) => (await node.execute.call(context))[0];
const PHONE = '+14155550100';
const DO_NOT_CALL = `/contacts/${contact.contact_uuid}/do-not-call`;

const parameters = (operation: string, more: IDataObject = {}) => ({
	resource: 'contact',
	operation,
	phone: ` ${PHONE} `,
	simplify: true,
	...more,
});

describe('Contact: Create or Update', () => {
	it('sends the values and says whether the contact is new', async () => {
		const api = fakeApi({ statusCode: 201, body: { contact, created: true } });
		const [item] = await run(
			executeContext(api, [
				parameters('upsert', {
					additionalFields: { name: 'Jane Suarez', tags: 'vip, renewal' },
					customFields: { value: { city: 'Pune', visits: 0, member: false } },
				}),
			]),
		);
		expect(api.sent).toEqual([
			{
				method: 'PUT',
				path: '/contacts',
				body: {
					phone: PHONE,
					name: 'Jane Suarez',
					tags: 'vip, renewal',
					fields: { city: 'Pune', visits: 0, member: false },
				},
			},
		]);
		expect(Object.keys(item.json)).toHaveLength(10);
		expect(item.json).toMatchObject({ contact_uuid: contact.contact_uuid, created: true });
	});

	it('never sends an empty value, so nothing saved is wiped', async () => {
		const api = fakeApi({ body: { contact, created: false } });
		await run(
			executeContext(api, [
				parameters('upsert', {
					additionalFields: { name: '', email: ' ', tags: '', timezone: '' },
					customFields: { value: { city: '', visits: null } },
				}),
			]),
		);
		expect(api.sent[0].body).toEqual({ phone: PHONE, fields: {} });
	});

	it('works without custom fields and returns the raw contact when asked', async () => {
		const api = fakeApi({ body: { contact, created: false } });
		const [item] = await run(
			executeContext(api, [
				parameters('upsert', {
					additionalFields: {},
					customFields: { value: null },
					simplify: false,
				}),
			]),
		);
		expect(item.json).toEqual({ ...contact, created: false });
	});

	it('names the custom field that is not right', async () => {
		const api = fakeApi({
			statusCode: 422,
			body: {
				detail: {
					code: 'invalid_value',
					message: 'fields.city is required',
					field: 'fields.city',
				},
			},
		});
		await expect(
			run(executeContext(api, [parameters('upsert', { additionalFields: {} })])),
		).rejects.toThrow('City is required');
	});
});

describe('Contact: Get', () => {
	it('looks the number up', async () => {
		const api = fakeApi({ body: contact });
		const [item] = await run(executeContext(api, [parameters('get')]));
		expect(api.sent).toEqual([{ method: 'GET', path: '/contacts/lookup', qs: { phone: PHONE } }]);
		expect(Object.keys(item.json)).toHaveLength(10);
	});

	it('explains a number that no contact has', async () => {
		const api = fakeApi({ statusCode: 404, body: { detail: 'Contact not found' } });
		await expect(run(executeContext(api, [parameters('get')]))).rejects.toThrow(
			'No contact has this phone number',
		);
	});
});

describe('Contact: do not call', () => {
	const listed = { ...contact, do_not_call: true, do_not_call_reason: 'Asked' };

	it('makes the contact when needed, then puts it on the list', async () => {
		const api = fakeApi(
			{ statusCode: 201, body: { contact, created: true } },
			{ body: { contact: listed, changed: true } },
		);
		const [item] = await run(
			executeContext(api, [parameters('addToDoNotCall', { reason: 'Asked' })]),
		);
		expect(api.sent).toEqual([
			{ method: 'PUT', path: '/contacts', body: { phone: PHONE } },
			{ method: 'PUT', path: DO_NOT_CALL, body: { reason: 'Asked' } },
		]);
		expect(item.json).toMatchObject({ do_not_call: true, do_not_call_reason: 'Asked' });
	});

	it('keeps the saved reason when none is given', async () => {
		const api = fakeApi(
			{ body: { contact: listed, created: false } },
			{ body: { contact: listed, changed: false } },
		);
		await run(executeContext(api, [parameters('addToDoNotCall', { reason: '' })]));
		expect(api.sent[1].body).toEqual({ reason: 'Asked' });
	});

	it('takes the contact off the list', async () => {
		const api = fakeApi({ body: listed }, { body: { contact, changed: true } });
		const [item] = await run(executeContext(api, [parameters('removeFromDoNotCall')]));
		expect(api.sent).toEqual([
			{ method: 'GET', path: '/contacts/lookup', qs: { phone: PHONE } },
			{ method: 'DELETE', path: DO_NOT_CALL },
		]);
		expect(item.json.do_not_call).toBe(false);
	});
});
