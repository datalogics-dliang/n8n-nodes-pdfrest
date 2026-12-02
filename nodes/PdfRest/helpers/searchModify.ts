import {
	NodeOperationError,
	type IDataObject,
	type IExecuteSingleFunctions,
	type INodeProperties,
	type PreSendAction,
} from 'n8n-workflow';
import { createNonEmptyBodyStringField } from './bodyFields';
import { createIncludeFileInfoField, createResponseTypeField } from './headers';
import { createResourceIdField } from './resourceId';

interface StructuredField {
	displayName: string;
	name: string;
	example: IDataObject | IDataObject[];
	defaultExpression?: string;
	description: string;
	documentationUrl: string;
	formatNotice?: (documentationLink: string) => string;
	show: NonNullable<INodeProperties['displayOptions']>['show'];
	wrapArrayAs?: string;
	validate?: (value: IDataObject | IDataObject[], body: IDataObject) => string | undefined;
	transform?: (
		this: IExecuteSingleFunctions,
		value: IDataObject | IDataObject[],
	) => IDataObject | IDataObject[];
}

export function createSearchJsonFields({
	displayName,
	name,
	example,
	defaultExpression,
	description,
	documentationUrl,
	formatNotice,
	show,
	wrapArrayAs,
	validate,
	transform,
}: StructuredField): INodeProperties[] {
	const isArray = Array.isArray(example);
	const prepare: PreSendAction = async function (request) {
		const body = { ...(request.body as IDataObject) };
		const raw = body[name];
		let value: unknown = raw;
		try {
			if (typeof raw === 'string') value = JSON.parse(raw);
		} catch {
			throw new NodeOperationError(this.getNode(), `${displayName} must contain valid JSON.`);
		}

		if (wrapArrayAs && Array.isArray(value)) {
			value = { [wrapArrayAs]: value };
		}

		if (
			!value ||
			typeof value !== 'object' ||
			Array.isArray(value) !== isArray ||
			(isArray && !(value as unknown[]).length)
		) {
			const shape = isArray ? 'a non-empty array' : 'an object';
			throw new NodeOperationError(this.getNode(), `${displayName} must contain ${shape}.`);
		}

		const structured = value as IDataObject | IDataObject[];
		const error = validate?.(structured, body);
		if (error) throw new NodeOperationError(this.getNode(), error);
		const prepared = transform ? transform.call(this, structured) : structured;

		body[name] =
			this.getNodeParameter('inputType', 'inputFile') === 'inputFile'
				? JSON.stringify(prepared)
				: prepared;
		request.body = body;
		return request;
	};

	const displayOptions = { show };
	const defaultValue = defaultExpression ?? JSON.stringify(example, null, 2);
	const documentationLink = `<a href="${documentationUrl}" target="_blank">Learn how to build the object here.</a>`;
	return [
		{
			displayName,
			name,
			type: 'json',
			required: true,
			default: defaultValue,
			description,
			displayOptions,
			routing: { send: { type: 'body', property: name, preSend: [prepare] } },
		},
		{
			displayName:
				formatNotice?.(documentationLink) ?? `${displayName} documentation: ${documentationLink}`,
			name: `${name}Notice`,
			type: 'notice',
			default: '',
			displayOptions,
		},
	];
}

export function createSearchSelectionFields({
	formatNotice = (documentationLink) =>
		`Connect a previous Search PDF or AI Search PDF node and use the same PDF you searched. ${documentationLink}`,
	...field
}: Omit<StructuredField, 'displayName' | 'name' | 'wrapArrayAs'>): INodeProperties[] {
	return createSearchJsonFields({
		...field,
		displayName: 'Selections',
		name: 'selections',
		formatNotice,
		wrapArrayAs: 'matches',
	});
}

export function createSearchResourceIdField(operation: string): INodeProperties {
	return createResourceIdField(operation, {
		placeholder: 'e.g. 0950b9bd-f046-4d3f-8ea3-d2894f1ae839',
	});
}

export function createSearchPagesField(): INodeProperties {
	return {
		displayName: 'Pages',
		name: 'pages',
		type: 'string',
		default: '1-last',
		placeholder: 'e.g. 1,3-5',
		description: 'The pages to search, using page numbers, ranges, and last',
		routing: { send: { type: 'body', property: 'pages' } },
	};
}

export function createSearchModifyOptions(
	operation: string,
	fields: INodeProperties[],
): INodeProperties {
	return {
		displayName: 'Optional Fields',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: { operation: [operation] } },
		options: [...fields, createIncludeFileInfoField(operation), createResponseTypeField(operation)],
	};
}

export function createSearchOutputNameField(
	description: string,
	placeholder: string,
): INodeProperties {
	return createNonEmptyBodyStringField({
		displayName: 'Output File Name',
		name: 'output',
		bodyProperty: 'output',
		description,
		placeholder,
	});
}

export const searchSelectionsExample: IDataObject = {
	matches: [
		{
			match_id: 'm1',
			text: 'Project Aurora',
			locations: [{ page: 1, rects: [{ x: 72, y: 640, width: 85.2, height: 12 }] }],
		},
	],
};

export function createMatchSourceField(operation: string): INodeProperties {
	return {
		displayName: 'Match Source',
		name: 'matchSource',
		type: 'options',
		options: [
			{
				name: 'Enter Search Rules',
				value: 'findText',
				description: 'Enter text, a pattern, or a preset to find matches in the PDF',
			},
			{
				name: 'Use Existing Matches',
				value: 'selections',
				description:
					'Use results from Search PDF or AI Search PDF, or provide page coordinates for the same PDF',
			},
		],
		default: 'findText',
		displayOptions: { show: { operation: [operation] } },
		description: 'How to choose which text or page regions the operation affects',
	};
}
