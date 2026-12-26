import type { IDataObject, IExecuteFunctions } from 'n8n-workflow';

import { apiRequest } from '../shared/transport';
import { filledText, onlyFilled } from './values';

interface Contact extends IDataObject {
	contact_uuid: string;
	phone_e164: string | null;
	name: string | null;
	email: string | null;
	timezone: string | null;
	tags: string[];
	fields: IDataObject;
	do_not_call: boolean;
	do_not_call_reason: string | null;
	updated_at: string;
}

const phoneOf = (context: IExecuteFunctions, itemIndex: number): string =>
	String(context.getNodeParameter('phone', itemIndex)).trim();

const simplified = (contact: Contact): IDataObject => ({
	contact_uuid: contact.contact_uuid,
	phone_e164: contact.phone_e164,
	name: contact.name,
	email: contact.email,
	timezone: contact.timezone,
	tags: contact.tags,
	fields: contact.fields,
	do_not_call: contact.do_not_call,
	updated_at: contact.updated_at,
});

const output = (
	context: IExecuteFunctions,
	itemIndex: number,
	contact: Contact,
	more: IDataObject,
): IDataObject => ({
	...(context.getNodeParameter('simplify', itemIndex) ? simplified(contact) : contact),
	...more,
});

const lookUp = async (
	context: IExecuteFunctions,
	itemIndex: number,
	phone: string,
): Promise<Contact> =>
	await apiRequest<Contact>(context, {
		method: 'GET',
		path: '/contacts/lookup',
		qs: { phone },
		itemIndex,
	});

const upsert = async (
	context: IExecuteFunctions,
	itemIndex: number,
	body: IDataObject,
): Promise<{ contact: Contact; created: boolean }> =>
	await apiRequest(context, { method: 'PUT', path: '/contacts', body, itemIndex });

export async function createOrUpdateContact(
	context: IExecuteFunctions,
	itemIndex: number,
): Promise<IDataObject> {
	const additional = context.getNodeParameter('additionalFields', itemIndex, {});
	const custom = context.getNodeParameter(
		'customFields.value',
		itemIndex,
		{},
	) as IDataObject | null;
	const { contact, created } = await upsert(context, itemIndex, {
		phone: phoneOf(context, itemIndex),
		...onlyFilled(additional),
		fields: onlyFilled(custom ?? {}),
	});
	return output(context, itemIndex, contact, { created });
}

export async function getContact(
	context: IExecuteFunctions,
	itemIndex: number,
): Promise<IDataObject> {
	const contact = await lookUp(context, itemIndex, phoneOf(context, itemIndex));
	return output(context, itemIndex, contact, {
		do_not_call_reason: contact.do_not_call_reason,
	});
}

export async function addToDoNotCall(
	context: IExecuteFunctions,
	itemIndex: number,
): Promise<IDataObject> {
	// Only a contact can be on the list, so a number that has none gets one. For a
	// number that has one, this changes nothing.
	const { contact } = await upsert(context, itemIndex, { phone: phoneOf(context, itemIndex) });
	const reason =
		filledText(context.getNodeParameter('reason', itemIndex, '')) ?? contact.do_not_call_reason;
	const answer = await apiRequest<{ contact: Contact }>(context, {
		method: 'PUT',
		path: `/contacts/${encodeURIComponent(contact.contact_uuid)}/do-not-call`,
		body: { reason },
		itemIndex,
	});
	return output(context, itemIndex, answer.contact, {
		do_not_call_reason: answer.contact.do_not_call_reason,
	});
}

export async function removeFromDoNotCall(
	context: IExecuteFunctions,
	itemIndex: number,
): Promise<IDataObject> {
	const contact = await lookUp(context, itemIndex, phoneOf(context, itemIndex));
	const answer = await apiRequest<{ contact: Contact }>(context, {
		method: 'DELETE',
		path: `/contacts/${encodeURIComponent(contact.contact_uuid)}/do-not-call`,
		itemIndex,
	});
	return output(context, itemIndex, answer.contact, {
		do_not_call_reason: answer.contact.do_not_call_reason,
	});
}
