import type { INodeProperties } from 'n8n-workflow';
import { createResourceIdOperation } from '../helpers/resourceId';
import {
	createMatchSourceField,
	createSearchJsonFields,
	createSearchModifyOptions,
	createSearchOutputNameField,
	createSearchPagesField,
	createSearchResourceIdField,
	createSearchSelectionFields,
} from '../helpers/searchModify';

const operation = 'replacePdfText';

export const replacePdfTextOperation = createResourceIdOperation({
	name: 'Replace PDF Text',
	value: operation,
	action: 'Modify · Replace PDF Text',
	description: 'Replace text in a PDF using search rules or previously selected matches',
	path: '/pdf-with-replaced-text',
});

export const replacePdfTextDescription: INodeProperties[] = [
	createSearchResourceIdField(operation),
	createMatchSourceField(operation),
	...createSearchJsonFields({
		displayName: 'Replacements',
		name: 'replacements',
		example: [
			{
				search: { type: 'literal', value: 'Project Aurora' },
				replacement: 'Project Borealis',
				layout_mode: 'reflow',
			},
		],
		description: 'Find-and-replace rules with optional page ranges and layout modes',
		documentationUrl:
			'https://docs.pdfrest.com/pdfrest-api-toolkit-cloud/api-reference-guide/tool/replace-pdf-text/POST/pdf-with-replaced-text.body.replacements/',
		show: { operation: [operation], matchSource: ['findText'] },
		validate: (value, body) => {
			if (
				typeof body.pages === 'string' &&
				body.pages.trim() &&
				Array.isArray(value) &&
				value.some((rule) => rule?.pages !== undefined)
			) {
				return 'Specify Pages for the request or in the replacement rules, but not both.';
			}
			return undefined;
		},
	}),
	...createSearchSelectionFields({
		example: {
			matches: [
				{
					match_id: 'm1',
					text: 'Project Aurora',
					locations: [{ page: 1, rects: [{ x: 72, y: 640, width: 85.2, height: 12 }] }],
					replacement: 'Project Borealis',
				},
			],
		},
		description:
			'Unmasked search results with replacement text added to each retained match. Use an empty string to remove text.',
		formatNotice: (documentationLink) =>
			`Use matches from Search PDF or AI Search PDF with the same PDF. In Expression mode, add replacement text to each match with {{ $json.matches.map(match => ({ ...match, replacement: "new text" })) }}. ${documentationLink}`,
		documentationUrl:
			'https://docs.pdfrest.com/pdfrest-api-toolkit-cloud/api-reference-guide/tool/replace-pdf-text/POST/pdf-with-replaced-text/',
		show: { operation: [operation], matchSource: ['selections'] },
	}),
	createSearchModifyOptions(operation, [
		createSearchOutputNameField(
			'The name of the modified PDF without an extension',
			'e.g. updated-document',
		),
		{ ...createSearchPagesField(), displayOptions: { show: { '/matchSource': ['findText'] } } },
	]),
];
