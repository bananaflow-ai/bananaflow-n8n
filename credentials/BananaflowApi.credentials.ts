import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class BananaflowApi implements ICredentialType {
	name = 'bananaflowApi';

	displayName = 'Bananaflow API';

	icon: Icon = { light: 'file:../icons/bananaflow.svg', dark: 'file:../icons/bananaflow.dark.svg' };

	documentationUrl = 'https://docs.bananaflow.ai/integrations/n8n';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			required: true,
			default: '',
			description:
				'Create a key on the Developers page in Bananaflow. The key gives full access to your account, so use a separate one for n8n.',
		},
		{
			displayName: 'Base URL',
			name: 'baseUrl',
			type: 'hidden',
			default: 'https://app.bananaflow.ai/api/v1',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				'X-API-Key': '={{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.baseUrl}}',
			url: '/public/account',
			method: 'GET',
		},
	};
}
