import type {
	IDataObject,
	IHookFunctions,
	ILoadOptionsFunctions,
	INodePropertyOptions,
	INodeType,
	INodeTypeDescription,
	IWebhookFunctions,
	IWebhookResponseData,
} from 'n8n-workflow';
import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

import { agentFilterOptions } from '../shared/api';
import { apiRequest } from '../shared/transport';

/** Ends the subscription this node made, if it has one. */
const endSubscription = async (context: IHookFunctions): Promise<void> => {
	const staticData = context.getWorkflowStaticData('node');
	if (typeof staticData.subscriptionId !== 'string') return;
	// The API answers the same whether the subscription was there or already gone.
	await apiRequest(context, {
		method: 'DELETE',
		path: `/public/webhook-subscriptions/${encodeURIComponent(staticData.subscriptionId)}`,
	});
	delete staticData.subscriptionId;
};

export class BananaflowTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Bananaflow Trigger',
		name: 'bananaflowTrigger',
		icon: {
			light: 'file:../../icons/bananaflow.svg',
			dark: 'file:../../icons/bananaflow.dark.svg',
		},
		group: ['trigger'],
		version: 1,
		subtitle:
			'={{ { "call.completed": "Call completed", "call.ended": "Call ended", "call.not_connected": "Call not connected" }[$parameter["event"]] }}',
		description: 'Starts the workflow when a phone call of your AI voice agents ends',
		defaults: { name: 'Bananaflow Trigger' },
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'bananaflowApi', required: true }],
		webhooks: [
			{ name: 'default', httpMethod: 'POST', responseMode: 'onReceived', path: 'webhook' },
		],
		properties: [
			{
				displayName: 'Event',
				name: 'event',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Call Completed',
						value: 'call.completed',
						description:
							'A call connected and is over. Sent once its summary and answers are ready.',
					},
					{
						name: 'Call Ended',
						value: 'call.ended',
						description: 'Any call that is over, connected or not',
					},
					{
						name: 'Call Not Connected',
						value: 'call.not_connected',
						description: 'An outbound call was not answered, was busy, failed or expired',
					},
				],
				default: 'call.completed',
			},
			{
				displayName: 'Agent Name or ID',
				name: 'agentId',
				type: 'options',
				typeOptions: { loadOptionsMethod: 'getAgents' },
				default: 'all',
				required: true,
				description:
					'Only calls of this agent. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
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
				required: true,
				// A call that did not connect is always an outbound one.
				displayOptions: { hide: { event: ['call.not_connected'] } },
			},
		],
	};

	methods = {
		loadOptions: {
			async getAgents(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				return await agentFilterOptions(this);
			},
		},
	};

	webhookMethods = {
		default: {
			/**
			 * The API cannot be asked whether a subscription is still there, and someone
			 * can remove one on the Developers page. So the answer is always no, and
			 * `create` replaces the one this node remembers.
			 */
			async checkExists(this: IHookFunctions): Promise<boolean> {
				return false;
			},

			async create(this: IHookFunctions): Promise<boolean> {
				const targetUrl = this.getNodeWebhookUrl('default') as string;
				if (!targetUrl.startsWith('https://')) {
					throw new NodeOperationError(
						this.getNode(),
						'Bananaflow can only send calls to an https address',
						{
							description: `The address of this n8n is ${targetUrl}. Give n8n a public https address (the N8N_WEBHOOK_URL setting, or WEBHOOK_URL in older versions), then try again.`,
						},
					);
				}
				await endSubscription(this);
				const event = this.getNodeParameter('event') as string;
				const subscription = await apiRequest<{ id: string }>(this, {
					method: 'POST',
					path: '/public/webhook-subscriptions',
					body: {
						target_url: targetUrl,
						event,
						agent_id: this.getNodeParameter('agentId'),
						direction: event === 'call.not_connected' ? 'all' : this.getNodeParameter('direction'),
					},
				});
				this.getWorkflowStaticData('node').subscriptionId = subscription.id;
				return true;
			},

			async delete(this: IHookFunctions): Promise<boolean> {
				await endSubscription(this);
				return true;
			},
		},
	};

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		const call: IDataObject = this.getBodyData();
		return { workflowData: [this.helpers.returnJsonArray(call)] };
	}
}
