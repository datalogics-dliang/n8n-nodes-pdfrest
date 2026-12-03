import type { IDataObject, INodeProperties } from 'n8n-workflow';
import { sendFileOutputName } from '../helpers/bodyFields';
import { createOperationOutputDownloadFields } from '../helpers/outputDownload';
import { createResourceIdOperation } from '../helpers/resourceId';
import {
	createSearchJsonFields,
	createSearchModifyOptions,
	createSearchOutputNameField,
	createSearchPagesField,
	createSearchResourceIdField,
} from '../helpers/searchModify';

export const searchPdfOperation = createResourceIdOperation({
	name: 'Search PDF',
	value: 'searchPdf',
	action: 'Extract · Search PDF Text',
	description: 'Find exact text, regular expressions, or predefined patterns in a PDF',
	path: '/search-results',
});

export function createPdfSearchDescription(
	operation: string,
	example: IDataObject[],
	description: string,
	documentationUrl: string,
): INodeProperties[] {
	const output = createSearchOutputNameField(
		'The name of the generated JSON file without an extension',
		'e.g. search-results',
	);
	const [download, outputField] = createOperationOutputDownloadFields(operation);
	return [
		createSearchResourceIdField(operation),
		...createSearchJsonFields({
			displayName: 'Searches',
			name: 'searches',
			example,
			description,
			documentationUrl,
			show: { operation: [operation] },
		}),
		createSearchModifyOptions(operation, [
			download,
			{
				...outputField,
				displayOptions: { show: { outputType: ['file'], downloadOutputFiles: [true] } },
			},
			{ ...output, routing: undefined, displayOptions: { show: { outputType: ['file'] } } },
			{
				displayName: 'Output Type',
				name: 'outputType',
				type: 'options',
				options: [
					{ name: 'File', value: 'file' },
					{ name: 'JSON', value: 'json' },
				],
				default: 'json',
				description: 'Choose whether to return matches inline or as a downloadable JSON file',
				routing: { send: { type: 'body', property: 'output_type', preSend: [sendFileOutputName] } },
			},
			createSearchPagesField(),
		]),
	];
}

export const searchPdfDescription = createPdfSearchDescription(
	'searchPdf',
	[{ type: 'literal', value: 'Project Aurora' }],
	'Search definitions with a literal, regex, or preset type, a value, and optional content scope',
	'https://docs.pdfrest.com/pdfrest-api-toolkit-cloud/api-reference-guide/tool/search-pdf/POST/search-results.body.searches/',
);
