import type {
	IDataObject,
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

import { listAgents } from '../shared/api';
import { agentFields, agentOperations } from './AgentDescription';
import { getCall, getCalls, makeCall } from './callActions';
import { callFields, callOperations } from './CallDescription';
import {
	addToDoNotCall,
	createOrUpdateContact,
	getContact,
	removeFromDoNotCall,
} from './contactActions';
import { contactFields, contactOperations } from './ContactDescription';
import {
	getAgents,
	getAgentValues,
	getCallerNumbers,
	getContactFields,
	searchAgents,
} from './listMethods';

type Action = (
	context: IExecuteFunctions,
	itemIndex: number,
) => Promise<IDataObject | IDataObject[]>;

const getManyAgents: Action = async (context, itemIndex) =>
	await listAgents(
		context,
		context.getNodeParameter('returnAll', itemIndex)
			? undefined
			: (context.getNodeParameter('limit', itemIndex) as number),
		itemIndex,
	);

const ACTIONS: Record<string, Action> = {
	'agent.getAll': getManyAgents,
	'call.get': getCall,
	'call.getAll': getCalls,
	'call.make': makeCall,
	'contact.addToDoNotCall': addToDoNotCall,
	'contact.get': getContact,
	'contact.removeFromDoNotCall': removeFromDoNotCall,
	'contact.upsert': createOrUpdateContact,
};

export class Bananaflow implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Bananaflow',
		name: 'bananaflow',
		icon: {
			light: 'file:../../icons/bananaflow.svg',
			dark: 'file:../../icons/bananaflow.dark.svg',
		},
		group: ['output'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Place phone calls with your AI voice agents and work with calls and contacts',
		defaults: { name: 'Bananaflow' },
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'bananaflowApi', required: true }],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Agent', value: 'agent' },
					{ name: 'Call', value: 'call' },
					{ name: 'Contact', value: 'contact' },
				],
				default: 'call',
			},
			...agentOperations,
			...callOperations,
			...contactOperations,
			...agentFields,
			...callFields,
			...contactFields,
		],
	};

	methods = {
		listSearch: { searchAgents },
		loadOptions: { getAgents, getCallerNumbers },
		resourceMapping: { getAgentValues, getContactFields },
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const resource = this.getNodeParameter('resource', i) as string;
				const operation = this.getNodeParameter('operation', i) as string;
				const action = ACTIONS[`${resource}.${operation}`];
				if (!action) {
					throw new NodeOperationError(
						this.getNode(),
						`'${operation}' is not an operation of '${resource}'`,
						{ itemIndex: i, description: "Pick an 'Operation' from the list." },
					);
				}
				const answer = await action(this, i);
				returnData.push(
					...this.helpers.constructExecutionMetaData(this.helpers.returnJsonArray(answer), {
						itemData: { item: i },
					}),
				);
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: { error: error.message, description: error.description },
						pairedItem: { item: i },
					});
					continue;
				}
				// Each of the two classes gives back an error of its own kind as it is, with
				// what happened and what to do next.
				if (error instanceof NodeApiError) {
					throw new NodeApiError(this.getNode(), error as unknown as JsonObject);
				}
				throw new NodeOperationError(this.getNode(), error as Error, { itemIndex: i });
			}
		}

		return [returnData];
	}
}
