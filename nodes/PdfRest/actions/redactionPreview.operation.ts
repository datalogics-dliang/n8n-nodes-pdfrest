import {
	NodeOperationError,
	type IDataObject,
	type IHttpRequestOptions,
	type INodeProperties,
	type INodePropertyOptions,
	type PreSendAction,
} from 'n8n-workflow';
import { createNonEmptyBodyStringField } from '../helpers/bodyFields';
import { createIncludeFileInfoField, createResponseTypeField } from '../helpers/headers';
import { createResourceIdField, createResourceIdOperation } from '../helpers/resourceId';
import {
	createMatchSourceField,
	createSearchSelectionFields,
	searchSelectionsExample,
} from '../helpers/searchModify';

const redactionsExample = JSON.stringify(
	[
		{ type: 'preset', value: 'email' },
		{
			type: 'regex',
			value: '(\\+\\d{1,2}\\s)?\\(?\\d{3}\\)?[\\s.-]\\d{3}[\\s.-]\\d{4}',
		},
		{ type: 'literal', value: 'word' },
	],
	null,
	2,
);

const redactionPresets = [
	'email',
	'phone_number',
	'date',
	'us_ssn',
	'url',
	'credit_card',
	'credit_debit_pin',
	'bank_routing_number',
	'international_bank_account_number',
	'swift_bic_number',
	'ipv4',
	'ipv6',
] as const;

function isRedaction(value: unknown): boolean {
	if (!value || typeof value !== 'object' || Array.isArray(value)) {
		return false;
	}

	const entries = Object.entries(value);
	if (entries.length !== 2 || !('type' in value) || !('value' in value)) {
		return false;
	}

	const { type, value: redactionValue } = value as Record<string, unknown>;
	if (typeof redactionValue !== 'string') {
		return false;
	}

	if (type === 'literal' || type === 'regex') {
		return true;
	}

	return type === 'preset' && redactionPresets.includes(redactionValue as never);
}

function createRedactionsPreSend(): PreSendAction {
	return async function serializeRedactions(
		requestOptions: IHttpRequestOptions,
	): Promise<IHttpRequestOptions> {
		const body = requestOptions.body;
		const input =
			body && typeof body === 'object' && !Array.isArray(body)
				? (body as IDataObject).redactions
				: undefined;

		let redactions: unknown = input;
		if (typeof input === 'string') {
			try {
				redactions = JSON.parse(input);
			} catch {
				throw new NodeOperationError(this.getNode(), 'Redactions must contain valid JSON.');
			}
		}

		if (!Array.isArray(redactions) || !redactions.every(isRedaction)) {
			throw new NodeOperationError(
				this.getNode(),
				'Redactions must be an array of valid literal, regex, or preset objects.',
			);
		}

		requestOptions.body = {
			...(body as IDataObject),
			redactions: JSON.stringify(redactions),
		};
		return requestOptions;
	};
}

const paddingExample = { top: 4, right: 0, bottom: 4, left: 0 };
const paddingEdges = new Set(Object.keys(paddingExample));

const prepareRedactionPadding: PreSendAction = async function (request) {
	const body = request.body as IDataObject;
	const raw = body?.redaction_padding;
	if (raw === undefined) return request;

	let padding: unknown = raw;
	try {
		if (typeof raw === 'string') padding = JSON.parse(raw);
	} catch {
		throw new NodeOperationError(this.getNode(), 'Redaction Padding must contain valid JSON.');
	}
	if (
		!padding ||
		typeof padding !== 'object' ||
		Array.isArray(padding) ||
		Object.entries(padding).some(
			([edge, amount]) =>
				!paddingEdges.has(edge) ||
				typeof amount !== 'number' ||
				!Number.isFinite(amount) ||
				amount < 0,
		)
	) {
		throw new NodeOperationError(
			this.getNode(),
			'Redaction Padding must contain nonnegative numbers for the top, right, bottom, or left edges.',
		);
	}

	// A filename-free JSON part is parsed as a field by pdfRest.
	request.body = {
		...body,
		redaction_padding:
			this.getNodeParameter('inputType', 'inputFile') === 'inputFile'
				? new File([JSON.stringify(padding)], '', { type: 'application/json' })
				: padding,
	} as IDataObject;
	return request;
};

export const redactionPreviewOperation: INodePropertyOptions = createResourceIdOperation({
	name: 'Generate Redaction Preview PDF',
	value: 'redactionPreview',
	action: 'Secure · Redact PDF Text (Preview)',
	description:
		'Create a PDF that highlights proposed text redactions for review before applying them',
	path: '/pdf-with-redacted-text-preview',
});

export const redactionPreviewDescription: INodeProperties[] = [
	createResourceIdField('redactionPreview'),
	createMatchSourceField('redactionPreview'),
	{
		displayName: 'Redactions',
		name: 'redactions',
		type: 'json',
		default: redactionsExample,
		required: true,
		displayOptions: {
			show: {
				operation: ['redactionPreview'],
				matchSource: ['findText'],
			},
		},
		description:
			'A JSON array describing the literal, regular expression, or preset matches to redact',
		routing: {
			send: {
				type: 'body',
				property: 'redactions',
				preSend: [createRedactionsPreSend()],
			},
		},
	},
	{
		displayName:
			'Redactions documentation: <a href="https://docs.pdfrest.com/pdfrest-api-toolkit-cloud/api-reference-guide/tool/redact-pdf/POST/pdf-with-redacted-text-preview.body.redactions/" target="_blank">Learn how to build the object here.</a>',
		name: 'redactionsNotice',
		type: 'notice',
		default: '',
		displayOptions: { show: { operation: ['redactionPreview'], matchSource: ['findText'] } },
	},
	...createSearchSelectionFields({
		example: searchSelectionsExample,
		defaultExpression: '={{ $json.matches }}',
		description: 'An array of matches from Search PDF or an object with a matches array',
		documentationUrl:
			'https://docs.pdfrest.com/pdfrest-api-toolkit-cloud/api-reference-guide/tool/redact-pdf/POST/pdf-with-redacted-text-preview/',
		show: { operation: ['redactionPreview'], matchSource: ['selections'] },
	}),
	{
		displayName: 'Optional Fields',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: {
			show: {
				operation: ['redactionPreview'],
			},
		},
		options: [
			createIncludeFileInfoField('redactionPreview'),
			createNonEmptyBodyStringField({
				displayName: 'Output File Name',
				name: 'output',
				bodyProperty: 'output',
				description: 'The name of the generated redaction preview PDF without an extension',
			}),
			{
				displayName: 'Redaction Padding',
				name: 'redactionPadding',
				type: 'json',
				default: JSON.stringify(paddingExample, null, 2),
				description:
					'Extra space around each redaction box in PDF points, where 72 points equal one inch',
				hint: 'Add extra space around the text you’re redacting. For example, {"left": 4, "right": 4} adds 4 points to the left and right (72 points = 1 inch). <a href="https://docs.pdfrest.com/pdfrest-api-toolkit-cloud/api-reference-guide/tool/redact-pdf/POST/pdf-with-redacted-text-preview.body.redaction_padding/" target="_blank">View examples and parameters here.</a>',
				routing: {
					send: { type: 'body', property: 'redaction_padding', preSend: [prepareRedactionPadding] },
				},
			},
			createResponseTypeField('redactionPreview'),
		],
	},
];
