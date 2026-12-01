import {
	Expression,
	type IExecuteSingleFunctions,
	type IWorkflowDataProxyData,
} from 'n8n-workflow';
import { describe, expect, it } from 'vitest';
import {
	replacePdfTextDescription,
	replacePdfTextOperation,
} from '../../../../nodes/PdfRest/actions/replacePdfText.operation';

describe('Replace PDF Text operation', () => {
	const field = (name: string) =>
		replacePdfTextDescription.find((property) => property.name === name);
	const prepare = (name: string) => field(name)!.routing!.send!.preSend![0];

	it('uses the replacement route and OpenAPI examples for both modes', () => {
		expect(replacePdfTextOperation.routing?.request?.url).toBe('/pdf-with-replaced-text');
		expect(field('replacements')?.displayOptions?.show?.matchSource).toEqual(['findText']);
		expect(field('selections')?.displayOptions?.show?.matchSource).toEqual(['selections']);
		expect(JSON.parse(field('replacements')?.default as string)).toEqual([
			{
				search: { type: 'literal', value: 'Project Aurora' },
				replacement: 'Project Borealis',
				layout_mode: 'reflow',
			},
		]);
		expect(JSON.parse(field('selections')?.default as string)).toEqual({
			matches: [
				{
					match_id: 'm1',
					text: 'Project Aurora',
					locations: [{ page: 1, rects: [{ x: 72, y: 640, width: 85.2, height: 12 }] }],
					replacement: 'Project Borealis',
				},
			],
		});
	});

	it('rejects a page range set at both levels', async () => {
		const context = {
			getNode: () => ({ name: 'Replace Test', parameters: {} }),
		} as unknown as IExecuteSingleFunctions;
		const request = {
			url: '/pdf-with-replaced-text',
			body: {
				pages: '1-last',
				replacements: [
					{ search: { type: 'literal', value: 'test' }, replacement: 'new', pages: '1' },
				],
			},
		};
		await expect(prepare('replacements').call(context, request)).rejects.toThrow('but not both');
	});

	it.each(['resourceId', 'inputFile'])(
		'preserves empty replacements with %s input',
		async (inputType) => {
			const context = { getNodeParameter: () => inputType } as unknown as IExecuteSingleFunctions;
			const selections = JSON.parse(field('selections')?.default as string);
			selections.matches[0].replacement = '';
			const request = { url: '/pdf-with-replaced-text', body: { selections } };
			await prepare('selections').call(context, request);
			expect(request.body.selections).toEqual(
				inputType === 'inputFile' ? JSON.stringify(selections) : selections,
			);
		},
	);

	it.each(['resourceId', 'inputFile'])(
		'wraps matches with replacement text from a search expression for %s input',
		async (inputType) => {
			const selections = JSON.parse(field('selections')?.default as string);
			const { match_id, text, locations } = selections.matches[0];
			const match = { match_id, text, locations };
			const data = { $json: { matches: [match] } } as unknown as IWorkflowDataProxyData;
			const expression =
				'={{ $json.matches.map(match => ({ ...match, replacement: "new text" })) }}';
			const request = {
				url: '/pdf-with-replaced-text',
				body: { selections: new Expression('UTC').resolveSimpleParameterValue(expression, data) },
			};
			const context = { getNodeParameter: () => inputType } as unknown as IExecuteSingleFunctions;

			await prepare('selections').call(context, request);

			const expected = { matches: [{ ...match, replacement: 'new text' }] };
			expect(request.body.selections).toEqual(
				inputType === 'inputFile' ? JSON.stringify(expected) : expected,
			);
		},
	);
});
