import {
	Expression,
	NodeHelpers,
	type IHttpRequestOptions,
	type IExecuteSingleFunctions,
	type INodeProperties,
	type IWorkflowDataProxyData,
} from 'n8n-workflow';
import { describe, expect, it } from 'vitest';
import {
	replacePdfTextDescription,
	replacePdfTextOperation,
} from '../../../../nodes/PdfRest/actions/replacePdfText.operation';
import { createPdfRestRequestSanitizer } from '../../../../nodes/PdfRest/helpers/requestSanitizer';

const match = {
	match_id: 'm1',
	text: 'Project Aurora',
	locations: [{ page: 1, rects: [{ x: 72, y: 640, width: 85.2, height: 12 }] }],
};

describe('Replace PDF Text operation', () => {
	const field = (name: string) =>
		replacePdfTextDescription.find((property) => property.name === name);
	const prepare = (name: string) => field(name)!.routing!.send!.preSend![0];

	it('uses the replacement route and prefills existing matches', () => {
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
		expect(field('selections')?.default).toBe('={{ $json.matches }}');
	});

	it('keeps added blank replacement text distinct from an omitted field', () => {
		const options = field('options')!.options as INodeProperties[];
		const parameters = (values: Record<string, string>, matchSource: string) =>
			NodeHelpers.getNodeParameters(options, values, false, false, null, null, {
				parentType: 'collection',
				nodeValuesRoot: { operation: 'replacePdfText', matchSource },
			});
		expect(parameters({}, 'selections')).toEqual({});
		expect(parameters({ replacementText: '' }, 'selections')).toEqual({ replacementText: '' });
		expect(parameters({ replacementText: '', layoutMode: 'wrap' }, 'findText')).toEqual({});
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

	describe.each(['resourceId', 'inputFile'])('selected matches with %s input', (inputType) => {
		async function prepareSelections(selections: unknown, options: Record<string, string> = {}) {
			const context = {
				getNode: () => ({ name: 'Replace Test', parameters: {} }),
				getNodeParameter: (name: string, fallback: unknown) =>
					name === 'inputType' ? inputType : (options[name] ?? fallback),
			} as unknown as IExecuteSingleFunctions;
			const request = {
				url: '/pdf-with-replaced-text',
				body: { selections },
			} as IHttpRequestOptions;

			await prepare('selections').call(context, request);
			await createPdfRestRequestSanitizer().call(context, request);
			return request.body;
		}

		it('uses outer defaults for incoming matches and preserves independent overrides', async () => {
			const replacementMatch = { ...match, match_id: 'm2', replacement: 'Pending' };
			const layoutMatch = { ...match, match_id: 'm3', layout_mode: 'reflow' };
			const deletionMatch = { ...match, match_id: 'm4', replacement: '', layout_mode: 'clip' };
			const data = {
				$json: { matches: [match, replacementMatch, layoutMatch, deletionMatch] },
			} as unknown as IWorkflowDataProxyData;
			const selections = new Expression('UTC').resolveSimpleParameterValue(
				field('selections')!.default as string,
				data,
			);
			const expected = {
				matches: [
					{ ...match, replacement: 'Approved', layout_mode: 'shrink_to_fit' },
					{ ...replacementMatch, layout_mode: 'shrink_to_fit' },
					{ ...layoutMatch, replacement: 'Approved' },
					deletionMatch,
				],
			};
			expect(
				await prepareSelections(selections, {
					'options.replacementText': 'Approved',
					'options.layoutMode': 'shrink_to_fit',
				}),
			).toEqual({ selections: inputType === 'inputFile' ? JSON.stringify(expected) : expected });
		});

		it('preserves a saved selection object and leaves the API layout default in effect', async () => {
			const selections = { matches: [{ ...match, replacement: '' }] };
			expect(await prepareSelections(JSON.stringify(selections))).toEqual({
				selections: inputType === 'inputFile' ? JSON.stringify(selections) : selections,
			});
		});

		it('sends a blank outer replacement as an explicit deletion', async () => {
			const expected = { matches: [{ ...match, replacement: '' }] };
			expect(await prepareSelections([match], { 'options.replacementText': '' })).toEqual({
				selections: inputType === 'inputFile' ? JSON.stringify(expected) : expected,
			});
		});

		it('reports which match needs text if neither replacement is supplied', async () => {
			await expect(prepareSelections([{ ...match, replacement: 'First' }, match])).rejects.toThrow(
				'Match 2 needs replacement text',
			);
		});
	});
});
