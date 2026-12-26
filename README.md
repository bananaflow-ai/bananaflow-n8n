# n8n-nodes-bananaflow

The official [n8n](https://n8n.io) nodes for [Bananaflow](https://bananaflow.ai), a voice AI platform for building phone agents. With them a workflow can have an agent call someone, and start when a call is over.

[Installation](#installation) · [Credentials](#credentials) · [Operations](#operations) · [Trigger](#trigger) · [Example](#example-call-each-new-order-and-save-the-answer) · [Good to know](#good-to-know) · [Compatibility](#compatibility) · [Resources](#resources)

## Installation

Follow the [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) for community nodes. The package name is `@bananaflow/n8n-nodes-bananaflow`.

## Credentials

You need a Bananaflow account with a published agent. To make calls you also need a phone provider set up in Bananaflow, and credit.

1. In Bananaflow, open the account menu at the bottom of the sidebar and click **Developers**.
2. Click **Create New Key**, name it `n8n`, and copy the key. Bananaflow shows it only once.
3. In n8n, create a **Bananaflow API** credential and paste the key.

The key gives full access to your Bananaflow account. Use a separate one for n8n, so that you can archive it without breaking anything else.

## Operations

| Resource | Operation               | What it does                                                                                           |
| -------- | ----------------------- | ------------------------------------------------------------------------------------------------------ |
| Agent    | Get Many                | Lists your published agents.                                                                           |
| Call     | Make                    | Has an agent call a phone number. After you pick the agent, the values it needs appear as fields.      |
| Call     | Get                     | Gets one call with its result and transcript.                                                          |
| Call     | Get Many                | Lists calls, newest first. Filters: agent, direction, result, customer number.                         |
| Contact  | Create or Update        | Finds the contact by phone number and updates it, or creates it. An empty field keeps the saved value. |
| Contact  | Get                     | Gets a contact by phone number.                                                                        |
| Contact  | Add to Do Not Call      | Puts a number on the do-not-call list. Creates the contact when there is none.                         |
| Contact  | Remove From Do Not Call | Takes a contact off the list.                                                                          |

## Trigger

**Bananaflow Trigger** starts a workflow when a phone call is over. n8n connects it for you when you publish the workflow, and disconnects it when you unpublish it.

| Event              | When                                                                       |
| ------------------ | -------------------------------------------------------------------------- |
| Call Completed     | A call connected and is over. Sent once its summary and answers are ready. |
| Call Not Connected | An outbound call was not answered, was busy, failed or expired.            |
| Call Ended         | Either of the two.                                                         |

You can listen to one agent only, and to inbound or outbound calls only. Each call has these fields: `id`, `status`, `reason`, `agent_id`, `agent_name`, `direction`, `customer_number`, `business_number`, `started_at`, `duration_seconds`, `outcome`, `summary`, `answers`, `variables`, `recording_url`, `transcript_url`, `transcript`. The [API reference](https://docs.bananaflow.ai/api-reference/calls) explains each one.

Bananaflow sends calls to a public `https` address. n8n Cloud has one. When you host n8n yourself, set `N8N_WEBHOOK_URL` (`WEBHOOK_URL` in older versions).

## Example: call each new order and save the answer

Asha orders a course. An agent calls her to ask which batch she wants, and her answer goes into a sheet. This takes two workflows.

**1. The order starts the call**

1. Start with the trigger of your shop or payment app.
2. Add **Bananaflow**, resource **Call**, operation **Make**.
3. Pick the agent, map **Phone Number** (`+919822200001`), and fill in **Agent Values**, such as `customer_name`.
4. Set **Unique ID** to the order number, such as `order-4821`. If the order arrives twice, Asha's phone still rings once.

**2. The result goes to the sheet**

1. Start with **Bananaflow Trigger**, event **Call Completed**, and pick the same agent.
2. Add a Google Sheets node that appends a row, and map `customer_number`, `summary` and `answers`.

[`examples/call-and-follow-up.json`](https://github.com/bananaflow-ai/bananaflow-n8n/blob/main/examples/call-and-follow-up.json) has both flows. In n8n, choose **Import from File**, then pick your credential and agent. Its sample order has no phone number, so it calls nobody until you add yours.

## Good to know

- **Running Make places a real, billed call, also when you test the node.** Use your own number while you test.
- **Make does not wait for the call to end.** It returns the call `id` at once. Use the trigger, or **Get**, for the result.
- **Retry On Fail:** set a **Unique ID** when you turn it on for a node that makes calls. The same ID with the same details places one call in 24 hours. Without it, a retry can call the person again.
- **Bananaflow's calling rules still apply:** calling hours, do-not-call list, call limits and balance. A call outside your calling hours is accepted with the status `expired` and is not placed.
- **Phone numbers:** always start with `+` and the country code.
- **The values of the agent do not appear?** n8n loads them only when it can work out every expression in the node. Close the node and open it again, or run the earlier nodes first so that there is data.
- **An agent set by an expression:** n8n can only show the values of an agent picked from the list. Pick one from the list, fill in the values, then switch to an expression. This works when the agents use the same values.
- **Recording and transcript links** can be opened by anyone who has them.
- **If you remove the workflow under Connected apps in Bananaflow,** unpublish and publish it in n8n to connect it again.

## Compatibility

Tested with n8n 2.50.20 and 3.7.5. The package has no runtime dependencies.

## Resources

- [Bananaflow and n8n guide](https://docs.bananaflow.ai/integrations/n8n)
- [Bananaflow API reference](https://docs.bananaflow.ai/api-reference/overview)
- [n8n community nodes](https://docs.n8n.io/integrations/community-nodes/)

## Development

You need Node.js 22 or newer.

```bash
npm install
npm run dev         # n8n with this node in a container, on http://localhost:5678
npm run lint
npm run typecheck
npm test            # the API is mocked, so no call is placed
npm run build
```

To release, change the version in `package.json` and `CHANGELOG.md`, commit, and push a tag with the same version. The `publish.yml` workflow stages it on npm with provenance, and a maintainer approves it on npmjs.com.

## License

[MIT](LICENSE.md)
