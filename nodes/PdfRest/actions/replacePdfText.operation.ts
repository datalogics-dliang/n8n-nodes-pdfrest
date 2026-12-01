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
const selectedMatchDisplayOptions = {
	show: { operation: [operation], matchSource: ['selections'] },
};

function applyReplacementDefaults(
	this: IExecuteSingleFunctions,
	value: IDataObject | IDataObject[],
): IDataObject {
	const selections = value as IDataObject;
	if (!Array.isArray(selections.matches)) {
		throw new NodeOperationError(this.getNode(), 'Selections must contain a matches array.');
	}

	const replacementText = this.getNodeParameter('replacementText', '');
	// Keep the original value, including an empty deletion, in workflows saved with the optional field.
	let replacementDefault = replacementText;
	if (replacementText === '') {
		replacementDefault = this.getNodeParameter('options.replacementText', null);
	} else if (replacementText === '""') {
		replacementDefault = '';
	}
	const layoutMode = this.getNodeParameter('layoutMode', 'reflow');
	const matches = selections.matches.map((match, index) => {
		if (match === null || typeof match !== 'object' || Array.isArray(match)) {
			throw new NodeOperationError(this.getNode(), `Match ${index + 1} must be an object.`);
		}
		const replacement = match.replacement === undefined ? replacementDefault : match.replacement;
		if (typeof replacement !== 'string') {
			throw new NodeOperationError(
				this.getNode(),
				`Match ${index + 1} needs replacement text. Enter Replacement Text or set replacement on the match.`,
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

export const replacePdfTextOperation = createResourceIdOperation({
	name: 'Replace PDF Text',
	value: operation,
	action: 'Modify · Replace PDF Text',
	description: 'Replace text in a PDF using search rules or previously selected matches',
	path: '/pdf-with-replaced-text',
});

const [selectionsField, selectionsNotice] = createSearchSelectionFields({
	example: searchSelectionsExample,
	defaultExpression: '={{ $json.matches }}',
	description:
		'Unmasked matches from the same PDF, with optional replacement text and layout for each match',
	formatNotice: (documentationLink) => `Selections documentation: ${documentationLink}`,
	documentationUrl:
		'https://docs.pdfrest.com/pdfrest-api-toolkit-cloud/api-reference-guide/tool/replace-pdf-text/POST/pdf-with-replaced-text/',
	show: selectedMatchDisplayOptions.show,
	transform: applyReplacementDefaults,
});

export const replacePdfTextDescription: INodeProperties[] = [
	createSearchResourceIdField(operation),
	createMatchSourceField(operation),
	{
		displayName:
			'Connect a previous Search PDF or AI Search PDF node and use the same PDF you searched.',
		name: 'selectionInputNotice',
		type: 'notice',
		default: '',
		displayOptions: selectedMatchDisplayOptions,
	},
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
	{
		displayName: 'Replacement Text',
		name: 'replacementText',
		type: 'string',
		default: '',
		placeholder: 'e.g. Updated project name',
		description: 'The text to use for every match that has no replacement of its own',
		hint: 'Use this field to replace all selected text. Enter two double quotes ("") to remove all selected text.',
		displayOptions: selectedMatchDisplayOptions,
	},
	{
		displayName: 'Layout Mode',
		name: 'layoutMode',
		type: 'options',
		default: 'reflow',
		description: 'How replacement text fits for matches without their own layout mode',
		hint: 'Use this field to set the layout mode when replacing all selected text',
		displayOptions: selectedMatchDisplayOptions,
		options: [
			{
				name: 'Clip',
				value: 'clip',
				description: 'Keep the original font size and cut off text that does not fit',
			},
			{
				name: 'Overwrite',
				value: 'overwrite',
				description: 'Allow the replacement to overwrite following text in the same text block',
			},
			{
				name: 'Reflow',
				value: 'reflow',
				description:
					'Rearrange text within the same block to make room without overlapping other content',
			},
			{
				name: 'Reject',
				value: 'reject',
				description:
					'Keep the original font size and fail if the complete replacement does not fit',
			},
			{
				name: 'Shrink to Fit',
				value: 'shrink_to_fit',
				description:
					'Reduce the font size as needed and fail if it must go below half the original size',
			},
			{
				name: 'Wrap',
				value: 'wrap',
				description:
					'Continue onto empty lines when there is room, while leaving the surrounding text in place',
			},
		],
	},
	{
		displayName:
			'To customize Replacement Text or Layout Mode for individual matches, choose one of these approaches.' +
			'<ul>' +
			'<li>Edit the matches directly. Copy the “matches” list from Search PDF or AI Search PDF into Selections. Add “replacement”, “layout_mode”, or both to the matches you want to customize.</li>' +
			'<li>Build the list in n8n. Use a Split Out node to split “matches” into items and an Edit Fields node to set “replacement”, “layout_mode”, or both. Use an Aggregate node to combine the items into one list for Selections.</li>' +
			'</ul>',
		name: 'selectionOverridesNotice',
		type: 'notice',
		default: '',
		displayOptions: selectedMatchDisplayOptions,
	},
	selectionsField,
	selectionsNotice,
	createSearchModifyOptions(operation, [
		{
			displayName: 'Legacy Replacement Text',
			name: 'replacementText',
			type: 'hidden',
			default: '',
			displayOptions: { show: { '/matchSource': ['selections'] } },
		},
		createSearchOutputNameField(
			'The name of the modified PDF without an extension',
			'e.g. updated-document',
		),
		{ ...createSearchPagesField(), displayOptions: { show: { '/matchSource': ['findText'] } } },
	]),
];
