import type { INodeProperties } from 'n8n-workflow';

export const callOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['call'] } },
		options: [
			{
				name: 'Get',
				value: 'get',
				action: 'Get call',
				description: 'Retrieve a call with its result and transcript',
			},
			{
				name: 'Get Many',
				value: 'getAll',
				action: 'Get many calls',
				description: 'Retrieve a list of calls, newest first',
			},
			{
				name: 'Make',
				value: 'make',
				action: 'Make call',
				description: 'Have an agent call a phone number',
			},
		],
		default: 'make',
	},
];

const onMake = { show: { resource: ['call'], operation: ['make'] } };
const onGet = { show: { resource: ['call'], operation: ['get'] } };
const onGetMany = { show: { resource: ['call'], operation: ['getAll'] } };

export const callFields: INodeProperties[] = [
	{
		displayName:
			'Running this node places a real, billed call, also when you test it. Use your own phone number while you test.',
		name: 'billingNotice',
		type: 'notice',
		default: '',
		displayOptions: onMake,
	},
	{
		displayName: 'Agent',
		name: 'agent',
		type: 'resourceLocator',
		default: { mode: 'list', value: '' },
		required: true,
		description:
			'The agent that makes the call. Only published agents are listed. The values it needs appear below: if they do not, close this node and open it again.',
		displayOptions: onMake,
		modes: [
			{
				displayName: 'From List',
				name: 'list',
				type: 'list',
				placeholder: 'Select an agent...',
				typeOptions: { searchListMethod: 'searchAgents', searchable: true },
			},
			{
				displayName: 'By ID',
				name: 'id',
				type: 'string',
				placeholder: 'e.g. 6f1c2a54-8f0e-4b7c-9d35-2f4f0f6f3a11',
			},
		],
	},
	{
		displayName: 'Phone Number',
		name: 'phoneNumber',
		type: 'string',
		default: '',
		required: true,
		placeholder: 'e.g. +14155550100',
		description: 'The number to call. Start with + and the country code.',
		displayOptions: onMake,
	},
	{
		displayName: 'Agent Values',
		name: 'agentValues',
		type: 'resourceMapper',
		noDataExpression: true,
		default: { mappingMode: 'defineBelow', value: null },
		description:
			'The values this agent uses in its prompt, such as the name of the customer. Leave an optional one empty to use the default of the agent.',
		displayOptions: onMake,
		typeOptions: {
			loadOptionsDependsOn: ['agent.value'],
			resourceMapper: {
				resourceMapperMethod: 'getAgentValues',
				mode: 'add',
				fieldWords: { singular: 'value', plural: 'values' },
				addAllFields: true,
				supportAutoMap: false,
				noFieldsError: 'This agent needs no values.',
			},
		},
	},
	{
		displayName: 'Unique ID',
		name: 'uniqueId',
		type: 'string',
		default: '',
		placeholder: 'e.g. order-4821',
		description:
			"Stops a second call for the same thing: the same ID with the same details places only one call in 24 hours. Use something like an order number, without spaces. Always set it when you turn on 'Retry On Fail'.",
		displayOptions: onMake,
	},
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add option',
		default: {},
		displayOptions: onMake,
		options: [
			{
				displayName: 'Call No Later Than',
				name: 'dialBy',
				type: 'dateTime',
				default: '',
				description:
					'If all your lines are busy until this time, the call expires and is not placed. At most 7 days ahead.',
			},
			{
				displayName: 'Caller Number Name or ID',
				name: 'callerNumberId',
				type: 'options',
				typeOptions: { loadOptionsMethod: 'getCallerNumbers' },
				default: '',
				description:
					'The number the person sees. Without this option, your default number is used. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			},
		],
	},
	{
		displayName: 'Call ID',
		name: 'callId',
		type: 'string',
		default: '',
		required: true,
		placeholder: 'e.g. 48213',
		description: "The ID of the call, from the output of 'Make' or of the Bananaflow Trigger",
		displayOptions: onGet,
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 100 },
		default: 50,
		description: 'Max number of results to return',
		displayOptions: onGetMany,
	},
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add filter',
		default: {},
		displayOptions: onGetMany,
		options: [
			{
				displayName: 'Agent Name or ID',
				name: 'agentId',
				type: 'options',
				typeOptions: { loadOptionsMethod: 'getAgents' },
				default: 'all',
				description:
					'Only calls of this agent. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
			},
			{
				displayName: 'Customer Number',
				name: 'customerNumber',
				type: 'string',
				default: '',
				placeholder: 'e.g. +14155550100',
				description: 'Only calls with this person. Start with + and the country code.',
			},
			{
				displayName: 'Direction',
				name: 'direction',
				type: 'options',
				options: [
					{ name: 'Inbound and Outbound', value: 'all' },
					{ name: 'Inbound', value: 'inbound', description: 'They called you' },
					{ name: 'Outbound', value: 'outbound', description: 'You called them' },
				],
				default: 'all',
			},
			{
				displayName: 'Result',
				name: 'outcome',
				type: 'options',
				options: [
					{ name: 'Any', value: 'all', description: 'Also calls that are not over yet' },
					{ name: 'Completed', value: 'completed', description: 'The call connected and is over' },
					{
						name: 'Not Connected',
						value: 'not_connected',
						description: 'An outbound call that was not answered, was busy, failed or expired',
					},
				],
				default: 'all',
			},
		],
	},
	{
		displayName: 'Simplify',
		name: 'simplify',
		type: 'boolean',
		default: true,
		description: 'Whether to return a simplified version of the response instead of the raw data',
		displayOptions: { show: { resource: ['call'], operation: ['get', 'getAll'] } },
	},
];
