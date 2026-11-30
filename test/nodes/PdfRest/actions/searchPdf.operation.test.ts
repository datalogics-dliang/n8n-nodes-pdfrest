import type { IExecuteSingleFunctions } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';
import { pdfRestDescription } from '../../../../nodes/PdfRest/actions';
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

	it('offers output download only in file mode', () => {
		const download = pdfRestDescription.find(
			(field) =>
				field.name === 'downloadOutputFiles' &&
				field.displayOptions?.show?.operation?.includes('searchPdf'),
		);
		expect(download?.displayOptions?.show).toEqual({
			operation: ['searchPdf'],
			'options.outputType': ['file'],
		});
	});
});
