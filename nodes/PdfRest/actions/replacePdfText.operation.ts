import {
	NodeOperationError,
	type IDataObject,
	type IExecuteSingleFunctions,
	type INodeProperties,
} from 'n8n-workflow';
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

const operation = 'replacePdfText';

function applyReplacementDefaults(
	this: IExecuteSingleFunctions,
	value: IDataObject | IDataObject[],
): IDataObject {
	const selections = value as IDataObject;
	if (!Array.isArray(selections.matches)) {
		throw new NodeOperationError(this.getNode(), 'Selections must contain a matches array.');
	}

	// An added but blank optional field is an explicit deletion. An omitted field is null.
	const replacementText = this.getNodeParameter('options.replacementText', null);
	const layoutMode = this.getNodeParameter('options.layoutMode', '');
	const matches = selections.matches.map((match, index) => {
		if (match === null || typeof match !== 'object' || Array.isArray(match)) {
			throw new NodeOperationError(this.getNode(), `Match ${index + 1} must be an object.`);
		}
		const replacement = match.replacement === undefined ? replacementText : match.replacement;
		if (typeof replacement !== 'string') {
			throw new NodeOperationError(
				this.getNode(),
				`Match ${index + 1} needs replacement text. Add Replacement Text or set replacement on the match.`,
			);
		}

		return {
			...match,
			replacement,
			...(match.layout_mode === undefined && layoutMode ? { layout_mode: layoutMode } : {}),
		};
	});
	return { ...selections, matches };
}

const selectedMatchOptions: INodeProperties[] = [
	{
		displayName: 'Layout Mode',
		name: 'layoutMode',
		type: 'options',
		default: 'reflow',
		description: 'How replacement text fits for matches without their own layout mode',
		displayOptions: { show: { '/matchSource': ['selections'] } },
		options: [
			{ name: 'Clip', value: 'clip', description: 'Keep the part of the new text that fits' },
			{
				name: 'Overwrite',
				value: 'overwrite',
				description: 'Allow the replacement to overwrite following text',
			},
			{ name: 'Reflow', value: 'reflow', description: 'Rearrange surrounding text to make room' },
			{ name: 'Reject', value: 'reject', description: 'Fail if the new text does not fit' },
			{
				name: 'Shrink to Fit',
				value: 'shrink_to_fit',
				description: 'Reduce the font size when needed',
			},
			{
				name: 'Wrap',
				value: 'wrap',
				description: 'Continue onto additional lines if there is room',
			},
		],
	},
	{
		displayName: 'Replacement Text',
		name: 'replacementText',
		type: 'string',
		default: '',
		placeholder: 'e.g. Updated project name',
		description: 'The text to use for every match that has no replacement of its own',
		hint: 'Use this text for every match without its own replacement. Add this field and leave it blank to remove the matched text.',
		displayOptions: { show: { '/matchSource': ['selections'] } },
	},
];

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
		example: searchSelectionsExample,
		defaultExpression: '={{ $json.matches }}',
		description:
			'Unmasked matches from the same PDF, with optional replacement text and layout for each match',
		formatNotice: (documentationLink) =>
			`Connect Search PDF or AI Search PDF and use the same PDF you searched. Add Replacement Text to use the same text for every match without its own replacement. To override replacement or layout_mode per match, copy the matches list into Selections and edit it, or use Split Out, Edit Fields, and Aggregate to pass back one array. ${documentationLink}`,
		documentationUrl:
			'https://docs.pdfrest.com/pdfrest-api-toolkit-cloud/api-reference-guide/tool/replace-pdf-text/POST/pdf-with-replaced-text/',
		show: { operation: [operation], matchSource: ['selections'] },
		transform: applyReplacementDefaults,
	}),
	createSearchModifyOptions(operation, [
		...selectedMatchOptions,
		createSearchOutputNameField(
			'The name of the modified PDF without an extension',
			'e.g. updated-document',
		),
		{ ...createSearchPagesField(), displayOptions: { show: { '/matchSource': ['findText'] } } },
	]),
];
