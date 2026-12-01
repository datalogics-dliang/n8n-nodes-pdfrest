import type { INodeProperties } from 'n8n-workflow';
import { createHexColorToRgbPreSend } from '../helpers/color';
import { createResourceIdOperation } from '../helpers/resourceId';
import {
	createMatchSourceField,
	createSearchJsonFields,
	createSearchModifyOptions,
	createSearchOutputNameField,
	createSearchPagesField,
	createSearchResourceIdField,
	createSearchSelectionFields,
	searchSelectionsExample,
} from '../helpers/searchModify';

const operation = 'highlightPdf';

export const highlightPdfOperation = createResourceIdOperation({
	name: 'Highlight PDF Text',
	value: operation,
	action: 'Modify · Highlight PDF Text',
	description: 'Add editable highlight annotations to text or selected regions in a PDF',
	path: '/pdf-with-highlighted-text',
});

const annotationFields: INodeProperties[] = [
	{
		displayName: 'Author',
		name: 'author',
		type: 'string',
		default: '',
		placeholder: 'e.g. Document Review Team',
		typeOptions: { maxLength: 256 },
		description: 'The author label on every highlight',
		routing: { send: { type: 'body', property: 'author' } },
	},
	{
		displayName: 'Color',
		name: 'color',
		type: 'color',
		default: '#FFFF00',
		description: 'The color of each highlight',
		routing: {
			send: {
				type: 'body',
				property: 'rgb_color',
				preSend: [createHexColorToRgbPreSend('rgb_color', 'Color')],
			},
		},
	},
	{
		displayName: 'Comment',
		name: 'comment',
		type: 'string',
		default: '',
		placeholder: 'e.g. Confirm this clause before signing',
		typeOptions: { maxLength: 4096, rows: 3 },
		description: 'The comment attached to every highlight',
		routing: { send: { type: 'body', property: 'comment' } },
	},
	{
		displayName: 'Lock Highlights',
		name: 'locked',
		type: 'boolean',
		default: false,
		description: 'Whether to lock highlights against accidental edits in supported viewers',
		routing: { send: { type: 'body', property: 'locked' } },
	},
	{
		displayName: 'Opacity',
		name: 'opacity',
		type: 'number',
		default: 0.4,
		typeOptions: { minValue: 0, maxValue: 1 },
		description: 'The opacity of each highlight, from 0 (transparent) to 1 (opaque)',
		routing: { send: { type: 'body', property: 'opacity' } },
	},
	{
		displayName: 'Subject',
		name: 'subject',
		type: 'string',
		default: '',
		placeholder: 'e.g. Contract review',
		typeOptions: { maxLength: 256 },
		description: 'The subject label on every highlight',
		routing: { send: { type: 'body', property: 'subject' } },
	},
];

export const highlightPdfDescription: INodeProperties[] = [
	createSearchResourceIdField(operation),
	createMatchSourceField(operation),
	...createSearchJsonFields({
		displayName: 'Searches',
		name: 'searches',
		example: [{ type: 'literal', value: 'Project Aurora' }],
		description:
			'Search definitions with a literal, regex, or preset type, a value, and optional content scope',
		documentationUrl:
			'https://docs.pdfrest.com/pdfrest-api-toolkit-cloud/api-reference-guide/tool/highlight-pdf/POST/pdf-with-highlighted-text.body.searches/',
		show: { operation: [operation], matchSource: ['findText'] },
	}),
	...createSearchSelectionFields({
		example: searchSelectionsExample,
		defaultExpression: '={{ $json.matches }}',
		description: 'Search results containing the matches to highlight in the original PDF',
		documentationUrl:
			'https://docs.pdfrest.com/pdfrest-api-toolkit-cloud/api-reference-guide/tool/highlight-pdf/POST/pdf-with-highlighted-text/',
		show: { operation: [operation], matchSource: ['selections'] },
	}),
	createSearchModifyOptions(operation, [
		...annotationFields,
		createSearchOutputNameField(
			'The name of the highlighted PDF without an extension',
			'e.g. highlighted-document',
		),
		{ ...createSearchPagesField(), displayOptions: { show: { '/matchSource': ['findText'] } } },
	]),
];
