import {
	NodeOperationError,
	type IDataObject,
	type IHttpRequestOptions,
	type INodeProperties,
	type PreSendAction,
} from 'n8n-workflow';

interface NonEmptyBodyStringFieldOptions {
	displayName: string;
	name: string;
	bodyProperty: string;
	description: string;
	password?: boolean;
	placeholder?: string;
}

export const sendFileOutputName: PreSendAction = async function (request) {
	const body = request.body as IDataObject;
	if (body?.output_type !== 'file') return request;

	// n8n routes collection fields against root parameters. Read the visible
	// sibling from Output Type's hook so the configured value reaches the API.
	const output = this.getNodeParameter('options.output', '');
	if (typeof output !== 'string') {
		throw new NodeOperationError(this.getNode(), 'Output File Name must be a string.');
	}
	if (output.trim()) request.body = { ...body, output };
	return request;
};

function createNonEmptyBodyStringPreSend(
	bodyProperty: string,
	displayName: string,
): PreSendAction {
	return async function validateNonEmptyBodyString(
		requestOptions: IHttpRequestOptions,
	): Promise<IHttpRequestOptions> {
		const body = requestOptions.body;
		const value =
			body && typeof body === 'object' && !Array.isArray(body)
				? (body as IDataObject)[bodyProperty]
				: undefined;

		if (value !== undefined && (typeof value !== 'string' || value.length < 1)) {
			throw new NodeOperationError(
				this.getNode(),
				`${displayName} must contain at least one character.`,
			);
		}

		return requestOptions;
	};
}

export function createNonEmptyBodyStringField({
	displayName,
	name,
	bodyProperty,
	description,
	password = false,
	placeholder,
}: NonEmptyBodyStringFieldOptions): INodeProperties {
	return {
		displayName,
		name,
		type: 'string',
		...(password ? { typeOptions: { password: true } } : {}),
		default: '',
		...(placeholder ? { placeholder } : {}),
		description,
		routing: {
			send: {
				type: 'body',
				property: bodyProperty,
				preSend: [createNonEmptyBodyStringPreSend(bodyProperty, displayName)],
			},
		},
	};
}
