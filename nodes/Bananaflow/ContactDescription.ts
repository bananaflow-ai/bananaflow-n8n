import type { INodeProperties } from 'n8n-workflow';

export const contactOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['contact'] } },
		options: [
			{
				name: 'Add to Do Not Call',
				value: 'addToDoNotCall',
				action: 'Add contact to do not call list',
				description: 'Stop every agent from calling a phone number',
			},
			{
				name: 'Create or Update',
				value: 'upsert',
				action: 'Create or update contact',
				description: 'Create a new record, or update the current one if it already exists (upsert)',
			},
			{
				name: 'Get',
				value: 'get',
				action: 'Get contact',
				description: 'Retrieve a contact by phone number',
			},
			{
				name: 'Remove From Do Not Call',
				value: 'removeFromDoNotCall',
				action: 'Remove contact from do not call list',
				description: 'Let agents call a contact again',
			},
		],
		default: 'upsert',
	},
];

const onUpsert = { show: { resource: ['contact'], operation: ['upsert'] } };

export const contactFields: INodeProperties[] = [
	{
		displayName: 'Phone Number',
		name: 'phone',
		type: 'string',
		default: '',
		required: true,
		placeholder: 'e.g. +14155550100',
		description: 'The number of the contact. Start with + and the country code.',
		displayOptions: { show: { resource: ['contact'] } },
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		description: 'A field you leave empty keeps the value the contact already has',
		displayOptions: onUpsert,
		options: [
			{
				displayName: 'Email',
				name: 'email',
				type: 'string',
				default: '',
				placeholder: 'e.g. nathan@example.com',
			},
			{
				displayName: 'Name',
				name: 'name',
				type: 'string',
				default: '',
				placeholder: 'e.g. Nathan Smith',
			},
			{
				displayName: 'Tags',
				name: 'tags',
				type: 'string',
				default: '',
				placeholder: 'e.g. vip, renewal',
				description: 'Separate tags with commas. They are added to the ones the contact has.',
			},
			{
				displayName: 'Time Zone',
				name: 'timezone',
				type: 'string',
				default: '',
				placeholder: 'e.g. Asia/Kolkata',
			},
		],
	},
	{
		displayName: 'Custom Fields',
		name: 'customFields',
		type: 'resourceMapper',
		noDataExpression: true,
		default: { mappingMode: 'defineBelow', value: null },
		description:
			'The contact fields you set up in Bananaflow. A field you leave empty keeps the value the contact already has.',
		displayOptions: onUpsert,
		typeOptions: {
			resourceMapper: {
				resourceMapperMethod: 'getContactFields',
				mode: 'add',
				fieldWords: { singular: 'field', plural: 'fields' },
				addAllFields: false,
				supportAutoMap: false,
				noFieldsError: 'Your account has no custom contact fields.',
			},
		},
	},
	{
		displayName: 'Reason',
		name: 'reason',
		type: 'string',
		default: '',
		placeholder: 'e.g. Asked not to be called again',
		description: 'Shown on the contact in Bananaflow. At most 500 characters.',
		displayOptions: { show: { resource: ['contact'], operation: ['addToDoNotCall'] } },
	},
	{
		displayName: 'Simplify',
		name: 'simplify',
		type: 'boolean',
		default: true,
		description: 'Whether to return a simplified version of the response instead of the raw data',
		displayOptions: { show: { resource: ['contact'] } },
	},
];
