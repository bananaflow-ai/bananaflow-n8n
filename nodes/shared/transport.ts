import type {
	IDataObject,
	IExecuteFunctions,
	IHookFunctions,
	IHttpRequestMethods,
	ILoadOptionsFunctions,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';

import { explainRefusal, type Explanation } from './errors';

export type ApiContext = IExecuteFunctions | ILoadOptionsFunctions | IHookFunctions;

export interface ApiRequest {
	method: IHttpRequestMethods;
	path: string;
	qs?: IDataObject;
	body?: IDataObject;
	headers?: IDataObject;
	/** The input item the request is for, so the user sees which one did not work. */
	itemIndex?: number;
	/**
	 * What to tell the user when the request may have worked, because the answer
	 * never came or was a fault of the server. Leave it out when a repeat does no harm.
	 */
	whenUnclear?: Explanation;
}

interface FullAnswer {
	statusCode: number;
	body: unknown;
}

const NOT_REACHED: Explanation = {
	message: 'Bananaflow could not be reached',
	description: 'Check the network of your n8n, then run this node again.',
};

/** Sends one request to the Bananaflow API and gives back the body of the answer. */
export async function apiRequest<T>(context: ApiContext, request: ApiRequest): Promise<T> {
	const { method, path, qs, body, headers, itemIndex, whenUnclear } = request;
	const credentials = await context.getCredentials('bananaflowApi');

	let answer: FullAnswer;
	try {
		answer = (await context.helpers.httpRequestWithAuthentication.call(context, 'bananaflowApi', {
			method,
			baseURL: String(credentials.baseUrl),
			url: path,
			qs,
			body,
			headers,
			json: true,
			returnFullResponse: true,
			ignoreHttpStatusErrors: true,
		})) as FullAnswer;
	} catch (error) {
		// Only the text of the error goes along. For a code such as ETIMEDOUT n8n puts
		// its own message first, which tells the user to turn on 'Retry on Fail': for a
		// call that would dial the person again.
		const cause: JsonObject = { message: (error as Error).message };
		throw new NodeApiError(context.getNode(), cause, {
			...(whenUnclear ?? NOT_REACHED),
			itemIndex,
		});
	}

	if (answer.statusCode >= 400) {
		// A 503 means that nothing was done. After any other 5xx nobody can tell.
		const unclear = answer.statusCode >= 500 && answer.statusCode !== 503;
		const explanation = (unclear ? whenUnclear : undefined) ?? explainRefusal(answer);
		throw new NodeApiError(context.getNode(), answer as unknown as JsonObject, {
			...explanation,
			httpCode: String(answer.statusCode),
			itemIndex,
		});
	}
	return answer.body as T;
}
