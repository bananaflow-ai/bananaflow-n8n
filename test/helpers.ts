import type {
	IDataObject,
	IExecuteFunctions,
	IHookFunctions,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
	INode,
	INodeExecutionData,
} from 'n8n-workflow';

export const BASE_URL = 'https://api.example.test/api/v1';

export interface Answer {
	statusCode?: number;
	body?: unknown;
}

/** An answer of the API, or an error for a request that never got one. */
export type Reply = Answer | Error;

export interface Sent {
	method: string;
	path: string;
	qs?: IDataObject;
	body?: unknown;
	headers?: IDataObject;
}

/** Plays the API: gives the replies in order and keeps what was sent. */
export function fakeApi(...replies: Reply[]) {
	const sent: Sent[] = [];
	const request = async (credential: string, options: IHttpRequestOptions) => {
		if (credential !== 'bananaflowApi') throw new Error(`Wrong credential ${credential}`);
		if (options.baseURL !== BASE_URL) throw new Error(`Wrong base URL ${options.baseURL}`);
		sent.push({
			method: options.method ?? 'GET',
			path: options.url,
			...(options.qs ? { qs: options.qs } : {}),
			...(options.body === undefined ? {} : { body: options.body }),
			...(options.headers ? { headers: options.headers as IDataObject } : {}),
		});
		const reply = replies[sent.length - 1];
		if (reply === undefined) throw new Error(`No reply for request ${sent.length}`);
		if (reply instanceof Error) throw reply;
		return { statusCode: reply.statusCode ?? 200, body: reply.body, headers: {} };
	};
	return { sent, request };
}

type Api = ReturnType<typeof fakeApi>;
type Parameters = Record<string, unknown>;

const NODE: INode = {
	id: 'node-1',
	name: 'Bananaflow',
	type: '@bananaflow/n8n-nodes-bananaflow.bananaflow',
	typeVersion: 1,
	position: [0, 0],
	parameters: {},
};

/** Reads "agentValues.value" as n8n does. */
const read = (parameters: Parameters, name: string): unknown =>
	name
		.split('.')
		.reduce<unknown>(
			(value, key) =>
				typeof value === 'object' && value !== null ? (value as Parameters)[key] : undefined,
			parameters,
		);

const common = {
	getNode: () => NODE,
	getTimezone: () => 'Asia/Kolkata',
	getCredentials: async () => ({ apiKey: 'bnf_test', baseUrl: BASE_URL }),
};

const httpHelpers = (api: Api) => ({
	httpRequestWithAuthentication: async (credential: string, options: IHttpRequestOptions) =>
		await api.request(credential, options),
});

/** The context of `execute`, with one set of parameters for each input item. */
export function executeContext(
	api: Api,
	items: Parameters[],
	{ continueOnFail = false } = {},
): IExecuteFunctions {
	const context = {
		...common,
		getInputData: () => items.map(() => ({ json: {} })),
		continueOnFail: () => continueOnFail,
		getNodeParameter: (name: string, index: number, fallback?: unknown) => {
			const value = read(items[index], name) ?? fallback;
			if (value === undefined) throw new Error(`Could not get parameter ${name}`);
			return value;
		},
		helpers: {
			...httpHelpers(api),
			returnJsonArray: (data: IDataObject | IDataObject[]) =>
				(Array.isArray(data) ? data : [data]).map((json) => ({ json })),
			constructExecutionMetaData: (
				data: INodeExecutionData[],
				{ itemData }: { itemData: { item: number } },
			) => data.map((entry) => ({ ...entry, pairedItem: itemData })),
		},
	};
	return context as unknown as IExecuteFunctions;
}

export function loadOptionsContext(api: Api, parameters: Parameters = {}): ILoadOptionsFunctions {
	const context = {
		...common,
		getCurrentNodeParameter: (name: string) => read(parameters, name),
		helpers: httpHelpers(api),
	};
	return context as unknown as ILoadOptionsFunctions;
}

export function hookContext(
	api: Api,
	parameters: Parameters,
	staticData: IDataObject = {},
	webhookUrl = 'https://n8n.example.test/webhook/abc/webhook',
): IHookFunctions {
	const context = {
		...common,
		getNodeParameter: (name: string) => read(parameters, name),
		getNodeWebhookUrl: () => webhookUrl,
		getWorkflowStaticData: () => staticData,
		helpers: httpHelpers(api),
	};
	return context as unknown as IHookFunctions;
}

export const call = {
	id: 48213,
	status: 'completed',
	reason: null,
	agent_id: '6f1c2a54-8f0e-4b7c-9d35-2f4f0f6f3a11',
	agent_name: 'Appointment Reminder',
	direction: 'outbound',
	customer_number: '+14155550100',
	business_number: '+14155550199',
	started_at: '2026-12-01T10:30:00Z',
	duration_seconds: 94,
	outcome: 'Confirmed',
	summary: 'Jane confirmed the appointment.',
	answers: { slot: 'Thursday' },
	variables: { name: 'Jane' },
	recording_url: 'https://app.example.test/recording',
	transcript_url: 'https://app.example.test/transcript',
	transcript: 'assistant: Hi Jane',
};

export const contact = {
	contact_uuid: '0b9f1f0e-6f0b-4b8b-8a55-5d3b5f6f7c21',
	phone_e164: '+14155550100',
	whatsapp_id: null,
	name: 'Jane Suarez',
	email: 'jane@example.com',
	timezone: 'America/Los_Angeles',
	fields: { city: 'Pune' },
	undeclared_fields: [],
	tags: ['vip'],
	whatsapp_opt_in: false,
	opt_in_source: null,
	opt_in_at: null,
	do_not_call: false,
	do_not_call_reason: null,
	do_not_call_source: null,
	do_not_call_at: null,
	created_at: '2026-12-01T10:30:00Z',
	updated_at: '2026-12-01T10:30:00Z',
};
