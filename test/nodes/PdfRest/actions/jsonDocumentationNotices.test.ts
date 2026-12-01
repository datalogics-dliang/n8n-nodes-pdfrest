import {
	Expression,
	NodeHelpers,
	type INodeProperties,
	type IWorkflowDataProxyData,
} from 'n8n-workflow';
import { describe, expect, it } from 'vitest';
import { pdfRestDescription } from '../../../../nodes/PdfRest/actions';
import { addImageDescription } from '../../../../nodes/PdfRest/actions/addImage.operation';
import { addShapesDescription } from '../../../../nodes/PdfRest/actions/addShapes.operation';
import { addTablesDescription } from '../../../../nodes/PdfRest/actions/addTables.operation';
import { addTextDescription } from '../../../../nodes/PdfRest/actions/addText.operation';
import { aiSearchPdfDescription } from '../../../../nodes/PdfRest/actions/aiSearchPdf.operation';
import { highlightPdfDescription } from '../../../../nodes/PdfRest/actions/highlightPdf.operation';
import { redactionPreviewDescription } from '../../../../nodes/PdfRest/actions/redactionPreview.operation';
import { replacePdfTextDescription } from '../../../../nodes/PdfRest/actions/replacePdfText.operation';
import { searchPdfDescription } from '../../../../nodes/PdfRest/actions/searchPdf.operation';
import { setPageBoxesDescription } from '../../../../nodes/PdfRest/actions/setPageBoxes.operation';
import { signDescription } from '../../../../nodes/PdfRest/actions/sign.operation';
import { searchSelectionsExample } from '../../../../nodes/PdfRest/helpers/searchModify';

interface NoticeCase {
	description: INodeProperties[];
	jsonFieldNames: string[];
	label: string;
	noticeName: string;
	operation: string;
	url: string;
}

const noticeCases: NoticeCase[] = [
	{
		description: signDescription,
		jsonFieldNames: ['signatureConfiguration'],
		label: 'Signature Configuration',
		noticeName: 'signatureConfigurationNotice',
		operation: 'sign',
		url: 'https://docs.pdfrest.com/pdfrest-api-toolkit-cloud/api-reference-guide/tool/sign-pdf/POST/signed-pdf.body.signature_configuration/',
	},
	{
		description: addImageDescription,
		jsonFieldNames: ['imageObjects', 'resourceImageObjects'],
		label: 'Image Objects',
		noticeName: 'imageObjectsNotice',
		operation: 'addImage',
		url: 'https://docs.pdfrest.com/pdfrest-api-toolkit-cloud/api-reference-guide/tool/add-to-pdf/POST/pdf-with-added-image/',
	},
	{
		description: addTextDescription,
		jsonFieldNames: ['textObjects'],
		label: 'Text Objects',
		noticeName: 'textObjectsNotice',
		operation: 'addText',
		url: 'https://docs.pdfrest.com/pdfrest-api-toolkit-cloud/api-reference-guide/tool/add-to-pdf/POST/pdf-with-added-text.body.text_objects/',
	},
	{
		description: addShapesDescription,
		jsonFieldNames: ['shapeObjects'],
		label: 'Shape Objects',
		noticeName: 'shapeObjectsNotice',
		operation: 'addShapes',
		url: 'https://docs.pdfrest.com/pdfrest-api-toolkit-cloud/api-reference-guide/tool/add-to-pdf/POST/pdf-with-added-shapes.body.shape_objects/',
	},
	{
		description: addTablesDescription,
		jsonFieldNames: ['tableObjects'],
		label: 'Table Objects',
		noticeName: 'tableObjectsNotice',
		operation: 'addTables',
		url: 'https://docs.pdfrest.com/pdfrest-api-toolkit-cloud/api-reference-guide/tool/add-to-pdf/POST/pdf-with-added-tables.body.table_objects/',
	},
	{
		description: redactionPreviewDescription,
		jsonFieldNames: ['redactions'],
		label: 'Redactions',
		noticeName: 'redactionsNotice',
		operation: 'redactionPreview',
		url: 'https://docs.pdfrest.com/pdfrest-api-toolkit-cloud/api-reference-guide/tool/redact-pdf/POST/pdf-with-redacted-text-preview.body.redactions/',
	},
	{
		description: setPageBoxesDescription,
		jsonFieldNames: ['pageBoxDefinitions'],
		label: 'Page Box Definitions',
		noticeName: 'pageBoxDefinitionsNotice',
		operation: 'setPageBoxes',
		url: 'https://docs.pdfrest.com/pdfrest-api-toolkit-cloud/api-reference-guide/tool/set-page-boxes/POST/pdf-with-page-boxes-set.body.boxes/',
	},
];

describe('JSON documentation notices', () => {
	it.each(noticeCases)(
		'couples $label documentation to its JSON field',
		({ description, jsonFieldNames, label, noticeName, operation, url }) => {
			const jsonFieldIndexes = jsonFieldNames.map((jsonFieldName) =>
				description.findIndex((field) => field.name === jsonFieldName),
			);
			for (const jsonFieldIndex of jsonFieldIndexes) {
				expect(jsonFieldIndex).toBeGreaterThanOrEqual(0);
				expect(description[jsonFieldIndex]).toMatchObject({ type: 'json' });
			}

			const notice = description[Math.max(...jsonFieldIndexes) + 1];
			expect(notice).toMatchObject({
				displayName: `${label} documentation: <a href="${url}" target="_blank">Learn how to build the object</a>`,
				name: noticeName,
				type: 'notice',
				default: '',
				displayOptions: {
					show: {
						operation: [operation],
						...(operation === 'redactionPreview' ? { matchSource: ['findText'] } : {}),
					},
				},
			});

			const optionalFieldNames = description.flatMap((field) =>
				field.type === 'collection' ? (field.options ?? []).map((option) => option.name) : [],
			);
			expect(optionalFieldNames).not.toContain(noticeName);
		},
	);

	it.each([
		[
			'Search PDF',
			'searches',
			searchPdfDescription,
			'search-pdf/POST/search-results.body.searches/',
		],
		[
			'AI Search PDF',
			'searches',
			aiSearchPdfDescription,
			'ai-search-pdf/POST/ai-search-results.body.searches/',
		],
		[
			'Highlight PDF Text',
			'searches',
			highlightPdfDescription,
			'highlight-pdf/POST/pdf-with-highlighted-text.body.searches/',
		],
		[
			'Highlight PDF Text',
			'selections',
			highlightPdfDescription,
			'highlight-pdf/POST/pdf-with-highlighted-text/',
		],
		[
			'Replace PDF Text',
			'replacements',
			replacePdfTextDescription,
			'replace-pdf-text/POST/pdf-with-replaced-text.body.replacements/',
		],
		[
			'Replace PDF Text',
			'selections',
			replacePdfTextDescription,
			'replace-pdf-text/POST/pdf-with-replaced-text/',
		],
		[
			'Redaction Preview',
			'selections',
			redactionPreviewDescription,
			'redact-pdf/POST/pdf-with-redacted-text-preview/',
		],
	] as const)('links %s %s beside its default', (tool, name, description, path) => {
		const index = description.findIndex((field) => field.name === name);
		expect(index).toBeGreaterThanOrEqual(0);
		const field = description[index];
		const url = `https://docs.pdfrest.com/pdfrest-api-toolkit-cloud/api-reference-guide/tool/${path}`;
		expect(field.type).toBe('json');
		const notice = description[index + 1];
		expect(notice).toMatchObject({
			name: `${name}Notice`,
			type: 'notice',
			displayOptions: field.displayOptions,
		});
		const link = `<a href="${url}" target="_blank">Learn how to build the object</a>`;
		if (name === 'selections' && tool === 'Replace PDF Text') {
			expect(notice.displayName).toMatch(/^Connect Search PDF or AI Search PDF/);
			expect(notice.displayName.endsWith(`. ${link}`)).toBe(true);
			expect(notice.displayName).toContain('copy the matches list into Selections and edit it');
			expect(notice.displayName).toContain('Split Out, Edit Fields, and Aggregate');
		} else if (name === 'selections') {
			expect(notice.displayName).toBe(
				`Connect a previous Search PDF or AI Search PDF node and use the same PDF you searched. ${link}`,
			);
		} else {
			expect(notice.displayName).toBe(`${field.displayName} documentation: ${link}`);
		}
		if (name === 'selections') {
			const operation = field.displayOptions!.show!.operation[0];
			const operationField = pdfRestDescription.find(
				(parameter) => parameter.name === 'operation',
			)!;
			const matchSource = description.find((parameter) => parameter.name === 'matchSource')!;
			const getParameters = (matchSourceValue: string, selections?: string) =>
				NodeHelpers.getNodeParameters(
					[operationField, matchSource, field],
					{ operation, matchSource: matchSourceValue, ...(selections ? { selections } : {}) },
					true,
					false,
					null,
					null,
				);
			expect(getParameters('findText')).not.toHaveProperty('selections');
			const savedSelections = JSON.stringify(searchSelectionsExample);
			expect(getParameters('selections', savedSelections)?.selections).toBe(savedSelections);
			const defaultExpression = getParameters('selections')?.selections as string;
			expect(defaultExpression).toBe('={{ $json.matches }}');
			const data = { $json: searchSelectionsExample } as unknown as IWorkflowDataProxyData;
			expect(new Expression('UTC').resolveSimpleParameterValue(defaultExpression, data)).toEqual(
				searchSelectionsExample.matches,
			);
		} else {
			const example = field.default as string;
			expect(example).toContain('\n  ');
			expect(example).toBe(JSON.stringify(JSON.parse(example), null, 2));
		}
	});

	it('links to redaction padding documentation from the optional field hint', () => {
		const options = redactionPreviewDescription.find(({ name }) => name === 'options')?.options;
		const padding = options?.find(({ name }) => name === 'redactionPadding') as INodeProperties;
		const example = padding.default as string;
		expect(example).toContain('\n  ');
		expect(example).toBe(JSON.stringify(JSON.parse(example), null, 2));
		expect(padding.hint).toContain(
			'href="https://docs.pdfrest.com/pdfrest-api-toolkit-cloud/api-reference-guide/tool/redact-pdf/POST/pdf-with-redacted-text-preview.body.redaction_padding/"',
		);
	});
});
