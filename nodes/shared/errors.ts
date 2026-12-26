import type { IDataObject } from 'n8n-workflow';

/** An answer of the API with a status of 400 or more. */
export interface RefusedAnswer {
	statusCode: number;
	body: unknown;
}

/** What n8n shows for a request that did not work: what happened, and what to do next. */
export interface Explanation {
	message: string;
	description: string;
}

/** What the user sees for the names the API uses in its answers. */
const FIELD_LABELS: Record<string, string> = {
	from_phone_number_id: 'Caller Number',
	telephony_configuration_id: 'Caller Number',
	phone_number: 'Phone Number',
	customer_number: 'Customer Number',
	phone: 'Phone Number',
	dial_by: 'Call No Later Than',
	'Idempotency-Key': 'Unique ID',
	'idempotency-key': 'Unique ID',
	agent_id: 'Agent',
	do_not_call_reason: 'Reason',
};

/** Answers that need other words to help someone who is building a workflow. */
const EXPLANATIONS: Record<string, Explanation> = {
	do_not_call: {
		message: 'This phone number is on your do-not-call list, so no call was placed',
		description:
			"To call it, take the contact off the list first. The 'Contact' resource has 'Remove From Do Not Call'.",
	},
	agent_has_errors: {
		message: 'This agent is not ready to call, so no call was placed',
		description:
			'Open the agent in Bananaflow, fix what the editor marks, publish it, then try again.',
	},
	call_now_backlog_full: {
		message: 'Too many of your calls are waiting already, so no call was placed',
		description: 'Wait until some calls end, then run this node again.',
	},
	from_phone_number_not_found: {
		message: "The 'Caller Number' is no longer active, so no call was placed",
		description: "Pick another 'Caller Number', or remove the option to use your default number.",
	},
	'Telephony provider not configured for this organization': {
		message: 'Your Bananaflow account has no phone provider that can place calls',
		description: 'Set up a phone provider in Bananaflow, then try again. No call was placed.',
	},
	'Workflow not found': {
		message: 'Bananaflow could not find this agent',
		description: "Pick another 'Agent' from the list.",
	},
	'Agent not found': {
		message: 'Bananaflow could not find this agent',
		description: "Pick another 'Agent' from the list.",
	},
	'Workflow is not active': {
		message: 'This agent is not active',
		description: "Pick another 'Agent', or restore this one in Bananaflow.",
	},
	'Workflow has no published definition': {
		message: 'This agent is not published',
		description: 'Publish it in Bananaflow, then try again.',
	},
	'Agent is not published': {
		message: 'This agent is not published',
		description: 'Publish it in Bananaflow, then try again.',
	},
	'Call not found': {
		message: 'Bananaflow could not find this call',
		description:
			"Check the 'Call ID'. Only live phone calls of this account can be read. Test calls from the agent editor cannot.",
	},
	'Contact not found': {
		message: 'No contact has this phone number',
		description:
			"Check the 'Phone Number', with the country code. To add the person, use 'Create or Update'.",
	},
};

const isRecord = (value: unknown): value is IDataObject =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

const isText = (value: unknown): value is string =>
	typeof value === 'string' && value.trim() !== '';

const isMachineCode = (text: string): boolean => /^[a-z0-9]+(_[a-z0-9]+)+$/.test(text);

/** Turns "dial_by: dial_by must be in the future" into words from the node. */
const inPlainWords = (text: string): string => {
	let plain = text.replace(/^([^\s:]+): (?=\1 )/, '').replace(/\bfields\.(?=\w)/g, '');
	for (const [name, label] of Object.entries(FIELD_LABELS)) {
		// "phone" is an ordinary word as well as a field name.
		if (name !== 'phone') plain = plain.split(name).join(label);
	}
	plain = plain.trim().replace(/\.$/, '');
	return plain.charAt(0).toUpperCase() + plain.slice(1);
};

/** One entry of the list FastAPI answers for a value of the wrong shape. */
const issueText = (issue: unknown): string | undefined => {
	if (!isRecord(issue) || !isText(issue.msg)) return undefined;
	const said = inPlainWords(issue.msg.replace(/^Value error, /, ''));
	const names = Array.isArray(issue.loc) ? issue.loc.filter(isText) : [];
	const name = names[names.length - 1];
	if (name === undefined) return said;
	const label = FIELD_LABELS[name] ?? name;
	return said.startsWith(label) ? said : `${label}: ${said}`;
};

const CHECK_FIELDS = 'Check the fields of this node, then run it again.';

const describedText = (text: string): Explanation | undefined => {
	const known = EXPLANATIONS[text];
	if (known) return known;
	return isMachineCode(text)
		? undefined
		: { message: inPlainWords(text), description: CHECK_FIELDS };
};

const describedDetail = (detail: unknown): Explanation | undefined => {
	if (isText(detail)) return describedText(detail);
	if (Array.isArray(detail)) {
		const issues = detail.map(issueText).filter(isText);
		return issues.length > 0
			? { message: issues.join('. '), description: CHECK_FIELDS }
			: undefined;
	}
	if (!isRecord(detail)) return undefined;
	const missing = Array.isArray(detail.missing_variables)
		? detail.missing_variables.filter(isText)
		: [];
	if (missing.length > 0) {
		return {
			message: `This agent needs a value for: ${missing.join(', ')}. No call was placed`,
			description: "Fill in each one under 'Agent Values', then run this node again.",
		};
	}
	const known = isText(detail.code) ? EXPLANATIONS[detail.code] : undefined;
	if (known) return known;
	return isText(detail.message) ? describedText(detail.message) : undefined;
};

const describedStatus = (status: number): Explanation => {
	if (status === 403) {
		return {
			message: 'Your Bananaflow account does not have access to this',
			description: 'Check that the API key belongs to the right account.',
		};
	}
	if (status === 404) {
		return {
			message: 'Bananaflow could not find what this node asks for',
			description: 'It may have been deleted. Check the IDs in this node.',
		};
	}
	if (status === 429) {
		return {
			message: 'Bananaflow is getting too many requests from your account right now',
			description: 'Wait a minute, then run this node again.',
		};
	}
	if (status >= 500) {
		return {
			message: 'Bananaflow is not available right now',
			description: 'Wait a few minutes, then run this node again.',
		};
	}
	return { message: 'Bananaflow did not accept this request', description: CHECK_FIELDS };
};

/** Explains a refused request in the words the user sees in the node. */
export function explainRefusal({ statusCode, body }: RefusedAnswer): Explanation {
	if (statusCode === 401) {
		return {
			message: 'Bananaflow did not accept the API key',
			description:
				'The key is wrong or was archived. Create a key on the Developers page in Bananaflow, then put it in your Bananaflow credential.',
		};
	}
	// The API words its 503 answers for customers. The text of any other 5xx
	// ("Internal Server Error") helps nobody.
	const hasUsefulDetail = statusCode < 500 || statusCode === 503;
	const detail = hasUsefulDetail && isRecord(body) ? body.detail : undefined;
	const described = describedDetail(detail);
	if (statusCode === 402) {
		return {
			message: described?.message ?? 'Your Bananaflow plan or balance does not allow this',
			description:
				'Open Billing in Bananaflow to add credit or change your plan. No call was placed.',
		};
	}
	if (statusCode === 503 && described) {
		return { ...described, description: 'Wait a few minutes, then run this node again.' };
	}
	return described ?? describedStatus(statusCode);
}
