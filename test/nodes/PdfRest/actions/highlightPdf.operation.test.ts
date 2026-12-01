import type { IExecuteSingleFunctions } from 'n8n-workflow';
import { describe, expect, it } from 'vitest';
import {
	highlightPdfDescription,
	highlightPdfOperation,
} from '../../../../nodes/PdfRest/actions/highlightPdf.operation';
import { searchSelectionsExample } from '../../../../nodes/PdfRest/helpers/searchModify';

describe('Highlight PDF Text operation', () => {
	const field = (name: string) =>
		highlightPdfDescription.find((property) => property.name === name);
	const option = (name: string) =>
		field('options')!.options!.find((property) => property.name === name);

	it('uses the highlight route and only offers Pages for inline searches', () => {
		expect(highlightPdfOperation.routing?.request?.url).toBe('/pdf-with-highlighted-text');
		expect(field('matchSource')?.default).toBe('findText');
		expect(field('searches')?.displayOptions?.show?.matchSource).toEqual(['findText']);
		expect(field('selections')?.displayOptions?.show?.matchSource).toEqual(['selections']);
		expect(option('pages')?.displayOptions?.show?.['/matchSource']).toEqual(['findText']);
		expect(JSON.parse(field('searches')?.default as string)).toEqual([
			{ type: 'literal', value: 'Project Aurora' },
		]);
		expect(option('opacity')?.default).toEqual(0.4);
		expect(option('locked')?.default).toBe(false);
	});

	it.each([
		['resourceId', 'object'],
		['resourceId', 'array'],
		['inputFile', 'object'],
		['inputFile', 'array'],
	])(
		'preserves selections and converts color with %s input and a matches %s',
		async (inputType, shape) => {
			const selections = searchSelectionsExample;
			expect(selections).toEqual({
				matches: [
					{
						match_id: 'm1',
						text: 'Project Aurora',
						locations: [{ page: 1, rects: [{ x: 72, y: 640, width: 85.2, height: 12 }] }],
					},
				],
			});
			const request = {
				url: '/pdf-with-highlighted-text',
				body: {
					selections: shape === 'array' ? selections.matches : selections,
					rgb_color: '#FFFF00',
				},
			};
			const context = { getNodeParameter: () => inputType } as unknown as IExecuteSingleFunctions;
			await field('selections')!.routing!.send!.preSend![0].call(context, request);
			await option('color')!.routing!.send!.preSend![0].call(context, request);
			expect(request.body).toEqual({
				selections: inputType === 'inputFile' ? JSON.stringify(selections) : selections,
				rgb_color: '255,255,0',
			});
		},
	);
});
