import { NodeHelpers, type IExecuteSingleFunctions, type INodeProperties } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';
import { pdfRestDescription } from '../../../../nodes/PdfRest/actions';
import { aiSearchPdfDescription } from '../../../../nodes/PdfRest/actions/aiSearchPdf.operation';
import {
	searchPdfDescription,
	searchPdfOperation,
} from '../../../../nodes/PdfRest/actions/searchPdf.operation';
import {
	createDeferredMultipartUploadPreSend,
	createDeferredMultipartUploadsPreSend,
} from '../../../../nodes/PdfRest/helpers/multipart';

describe('Search PDF operation', () => {
	const searches = searchPdfDescription.find(({ name }) => name === 'searches')!;
	const prepare = searches.routing!.send!.preSend![0];
	const example = [{ type: 'literal', value: 'Project Aurora' }];

	it('uses the contract route and default search definition', () => {
		expect(searchPdfOperation.routing?.request).toMatchObject({
			method: 'POST',
			url: '/search-results',
		});
		expect(JSON.parse(searches.default as string)).toEqual(example);
	});

	it.each(['searchPdf', 'aiSearchPdf', 'highlightPdf', 'replacePdfText'])(
		'preserves string examples in the assembled %s fields',
		(operation) => {
			const field = (name: string) =>
				pdfRestDescription.find(
					(field) =>
						field.name === name && field.displayOptions?.show?.operation?.includes(operation),
				);
			const optional = (name: string) =>
				field('options')?.options?.find((field) => field.name === name);
			expect(field('resourceId')).toMatchObject({
				default: '',
				placeholder: expect.stringMatching(/^e\.g\. [\da-f-]{36}$/),
				displayOptions: { show: { inputType: ['resourceId'] } },
			});
			expect(optional('output')).toMatchObject({ default: '', placeholder: expect.any(String) });
			expect(optional('pages')).toMatchObject({ default: '1-last', placeholder: 'e.g. 1,3-5' });
		},
	);

	it('sends parsed arrays in JSON resource ID requests', async () => {
		const context = { getNodeParameter: () => 'resourceId' } as unknown as IExecuteSingleFunctions;
		const request = {
			url: '/search-results',
			body: { id: 'resource-id', searches: searches.default },
		};
		await prepare.call(context, request);
		expect(request.body).toEqual({ id: 'resource-id', searches: example });
	});

	it('sends one JSON-encoded search field alongside the uploaded PDF', async () => {
		const context = {
			getNodeParameter: (name: string) => (name === 'inputType' ? 'inputFile' : 'data'),
			helpers: {
				assertBinaryData: () => ({ fileName: 'sample.pdf', mimeType: 'application/pdf' }),
				getBinaryDataBuffer: async () => Buffer.from('%PDF'),
			},
		} as unknown as IExecuteSingleFunctions;
		const request = { url: '/search-results', body: { searches: example } };
		await prepare.call(context, request);
		await createDeferredMultipartUploadPreSend({
			binaryDataPropertyNameParameter: 'inputFileDataFieldName',
			fileFieldName: 'file',
		}).call(context, request);
		await createDeferredMultipartUploadsPreSend().call(context, request);
		const body = request.body as unknown as FormData;
		expect(body.getAll('searches')).toEqual([JSON.stringify(example)]);
		expect(body.get('file')).toMatchObject({ type: 'application/pdf' });
	});

	it.each([searchPdfDescription, aiSearchPdfDescription].map((definition) => [definition]))(
		'keeps the filename and download options only in file mode',
		(definition) => {
			const collection = definition.find(({ name }) => name === 'options');
			const props = collection?.options as INodeProperties[];
			const selections = {
				output: 'search-results',
				downloadOutputFiles: true,
				outputFileDataFieldName: 'matches',
			};
			const resolve = (outputType: string) =>
				NodeHelpers.getNodeParameters(
					props,
					{ outputType, ...selections },
					false,
					false,
					null,
					undefined,
					{ parentType: 'collection' },
				);
			expect(resolve('file')).toMatchObject(selections);
			expect(resolve('json')).not.toHaveProperty('output');
			expect(resolve('json')).not.toHaveProperty('downloadOutputFiles');
			expect(resolve('json')).not.toHaveProperty('outputFileDataFieldName');
		},
	);
});
