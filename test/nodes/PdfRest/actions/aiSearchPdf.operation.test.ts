import type { IExecuteSingleFunctions } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';
import {
	aiSearchPdfDescription,
	aiSearchPdfOperation,
} from '../../../../nodes/PdfRest/actions/aiSearchPdf.operation';

describe('AI Search PDF operation', () => {
	it('uses the Cloud search route and the AI preset example', () => {
		const searches = aiSearchPdfDescription.find(({ name }) => name === 'searches');
		expect(aiSearchPdfOperation.routing?.request?.url).toBe('/ai-search-results');
		expect(JSON.parse(searches?.default as string)).toEqual([
			{ type: 'ai_preset', value: 'person_name' },
		]);
	});

	it('routes prompt expressions in JSON and multipart', async () => {
		const searches = aiSearchPdfDescription.find(({ name }) => name === 'searches');
		const prepare = searches!.routing!.send!.preSend![0];
		const rules = [{ type: 'prompt', value: 'Organization names', content_scope: 'body' }];
		for (const inputType of ['resourceId', 'inputFile']) {
			const request = { url: '/ai-search-results', body: { searches: rules } };
			const context = { getNodeParameter: () => inputType } as unknown as IExecuteSingleFunctions;
			await prepare.call(context, request);
			expect(request.body.searches).toEqual(
				inputType === 'inputFile' ? JSON.stringify(rules) : rules,
			);
		}
	});

	it.each(['https://api.pdfrest.com', 'https://eu-api.pdfrest.com', 'custom'])(
		'checks AI Search availability for %s before sending',
		async (baseUrl) => {
			const guard = aiSearchPdfDescription[0].routing!.send!.preSend![0];
			const context = {
				getCredentials: async () => ({ baseUrl }),
				getNode: () => ({ name: 'AI Search PDF', parameters: {} }),
			} as unknown as IExecuteSingleFunctions;
			const request = { url: '/ai-search-results' };
			if (baseUrl === 'custom') {
				await expect(guard.call(context, request)).rejects.toThrow(
					'requires a pdfRest Cloud credential',
				);
			} else {
				await expect(guard.call(context, request)).resolves.toBe(request);
			}
		},
	);
});
