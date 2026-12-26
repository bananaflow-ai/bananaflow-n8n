import type { IDataObject, IExecuteFunctions } from 'n8n-workflow';
import { NodeOperationError, tryToParseDateTime } from 'n8n-workflow';

import type { Explanation } from '../shared/errors';
import { apiRequest } from '../shared/transport';
import { chosenFilter, filledText, onlyFilled } from './values';

interface CallAnswer {
	workflow_run_id: number;
	workflow_run_name: string;
	status: string;
	deadline: string;
}

/** The rule the API has for the Idempotency-Key header. */
const UNIQUE_ID = /^[\x21-\x7e]{1,255}$/;

const uniqueIdOf = (context: IExecuteFunctions, itemIndex: number): string | undefined => {
	const uniqueId = filledText(context.getNodeParameter('uniqueId', itemIndex, ''));
	if (uniqueId !== undefined && !UNIQUE_ID.test(uniqueId)) {
		throw new NodeOperationError(
			context.getNode(),
			"The 'Unique ID' has a space or a character that is not allowed",
			{
				itemIndex,
				description:
					'Use only English letters, digits and symbols, without spaces, and at most 255 characters. No call was placed.',
			},
		);
	}
	return uniqueId;
};

/** The time with its offset, because the date picker of n8n gives one without. */
const dialByOf = (
	context: IExecuteFunctions,
	itemIndex: number,
	value: unknown,
): string | undefined => {
	if (filledText(value) === undefined) return undefined;
	try {
		return tryToParseDateTime(value, context.getTimezone()).toISO() ?? undefined;
	} catch (error) {
		throw new NodeOperationError(context.getNode(), error as Error, {
			itemIndex,
			message: "'Call No Later Than' is not a date and time",
			description: 'Pick a time, or use one such as 2026-12-31T18:00:00. No call was placed.',
		});
	}
};

/**
 * The call may have been placed, so nothing here asks the user to simply try
 * again: without a unique ID that would call the person twice.
 */
const mayHaveBeenPlaced = (uniqueId: string | undefined): Explanation => ({
	message: 'Bananaflow did not confirm the call, so it may have been placed',
	description:
		uniqueId === undefined
			? "Look for the call in Bananaflow before you run this node again, because that places another call. A 'Unique ID' prevents this."
			: "You can run this node again within 24 hours: the same 'Unique ID' does not place a second call.",
});

export async function makeCall(
	context: IExecuteFunctions,
	itemIndex: number,
): Promise<IDataObject> {
	const agentId = context.getNodeParameter('agent', itemIndex, '', {
		extractValue: true,
	}) as string;
	const values = context.getNodeParameter('agentValues.value', itemIndex, {}) as IDataObject | null;
	const options = context.getNodeParameter('options', itemIndex, {});
	const uniqueId = uniqueIdOf(context, itemIndex);

	const answer = await apiRequest<CallAnswer>(context, {
		method: 'POST',
		path: `/public/agent/workflow/${encodeURIComponent(agentId)}`,
		headers: uniqueId === undefined ? undefined : { 'Idempotency-Key': uniqueId },
		body: onlyFilled({
			phone_number: context.getNodeParameter('phoneNumber', itemIndex),
			initial_context: onlyFilled(values ?? {}),
			from_phone_number_id: options.callerNumberId,
			dial_by: dialByOf(context, itemIndex, options.dialBy),
		}),
		itemIndex,
		whenUnclear: mayHaveBeenPlaced(uniqueId),
	});
	return {
		id: answer.workflow_run_id,
		name: answer.workflow_run_name,
		status: answer.status,
		deadline: answer.deadline,
	};
}

const SIMPLE_LISTED_CALL = [
	'id',
	'status',
	'agent_name',
	'direction',
	'customer_number',
	'started_at',
	'duration_seconds',
	'outcome',
	'summary',
	'answers',
];

const SIMPLE_CALL = [
	'id',
	'status',
	'agent_name',
	'customer_number',
	'started_at',
	'duration_seconds',
	'outcome',
	'summary',
	'answers',
	'transcript',
];

const pick = (source: IDataObject, keys: string[]): IDataObject =>
	Object.fromEntries(keys.map((key) => [key, source[key]]));

export async function getCall(context: IExecuteFunctions, itemIndex: number): Promise<IDataObject> {
	const callId = String(context.getNodeParameter('callId', itemIndex)).trim();
	const call = await apiRequest<IDataObject>(context, {
		method: 'GET',
		path: `/public/calls/${encodeURIComponent(callId)}`,
		itemIndex,
	});
	return context.getNodeParameter('simplify', itemIndex) ? pick(call, SIMPLE_CALL) : call;
}

export async function getCalls(
	context: IExecuteFunctions,
	itemIndex: number,
): Promise<IDataObject[]> {
	const filters = context.getNodeParameter('filters', itemIndex, {});
	const calls = await apiRequest<IDataObject[]>(context, {
		method: 'GET',
		path: '/public/calls',
		qs: onlyFilled({
			limit: context.getNodeParameter('limit', itemIndex),
			outcome: chosenFilter(filters.outcome),
			agent_id: chosenFilter(filters.agentId),
			direction: chosenFilter(filters.direction),
			customer_number: filledText(filters.customerNumber),
		}),
		itemIndex,
	});
	return context.getNodeParameter('simplify', itemIndex)
		? calls.map((call) => pick(call, SIMPLE_LISTED_CALL))
		: calls;
}
