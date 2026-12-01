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

	it('shows replacement text and its hint in selections mode', () => {
		expect(field('replacementText')).toMatchObject({
			type: 'string',
			default: '',
			displayOptions: { show: { operation: ['replacePdfText'], matchSource: ['selections'] } },
			hint: expect.stringContaining('Enter two double quotes ("")'),
		});
	});

	it('orders the three selection notices and offers the six API layout modes', () => {
		const selectionsMode = replacePdfTextDescription.filter((field) =>
			field.displayOptions?.show?.matchSource?.includes('selections'),
		);
		expect(selectionsMode.map(({ name }) => name)).toEqual([
			'selectionInputNotice',
			'replacementText',
			'layoutMode',
			'selectionOverridesNotice',
			'selections',
			'selectionsNotice',
		]);
		const sourceIndex = replacePdfTextDescription.findIndex(({ name }) => name === 'matchSource');
		expect(replacePdfTextDescription[sourceIndex + 1]).toMatchObject({
			type: 'notice',
			displayName:
				'Connect a previous Search PDF or AI Search PDF node and use the same PDF you searched.',
		});
		expect(field('selectionOverridesNotice')).toMatchObject({
			type: 'notice',
			displayName: expect.stringContaining(
				'<ul><li>Copy the matches list directly into Selections and add "replacement" and/or "layout_mode" per match, or</li><li>Use Split Out, Edit Fields, and Aggregate nodes to pass back one array into Selections.</li></ul>',
			),
		});
		expect(field('layoutMode')).toMatchObject({
			type: 'options',
			default: 'reflow',
			hint: 'Use this field to set the layout mode when replacing all selected text',
		});
		expect(field('layoutMode')?.options).toEqual(
			['clip', 'overwrite', 'reflow', 'reject', 'shrink_to_fit', 'wrap'].map((value) =>
				expect.objectContaining({ value, description: expect.stringMatching(/\S/) }),
			),
		);
	});

	it('retains the legacy option in saved selections', () => {
		const options = field('options')!.options as INodeProperties[];
		expect(options.find(({ name }) => name === 'replacementText')?.type).toBe('hidden');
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
					replacementText: 'Approved',
					layoutMode: 'shrink_to_fit',
				}),
			).toEqual({ selections: inputType === 'inputFile' ? JSON.stringify(expected) : expected });
		});

		it('preserves a saved selection object and defaults to reflow', async () => {
			const selections = { matches: [{ ...match, replacement: '' }] };
			const expected = { matches: [{ ...match, replacement: '', layout_mode: 'reflow' }] };
			expect(await prepareSelections(JSON.stringify(selections))).toEqual({
				selections: inputType === 'inputFile' ? JSON.stringify(expected) : expected,
			});
		});

		it('converts two double quotes in Replacement Text to an explicit deletion', async () => {
			const expected = { matches: [{ ...match, replacement: '', layout_mode: 'reflow' }] };
			expect(await prepareSelections([match], { replacementText: '""' })).toEqual({
				selections: inputType === 'inputFile' ? JSON.stringify(expected) : expected,
			});
		});

		it('continues using the original replacement from a saved optional field', async () => {
			const expected = { matches: [{ ...match, replacement: '', layout_mode: 'reflow' }] };
			expect(await prepareSelections([match], { 'options.replacementText': '' })).toEqual({
				selections: inputType === 'inputFile' ? JSON.stringify(expected) : expected,
			});
		});

		it('uses per-match replacements when Replacement Text is blank', async () => {
			const matches = [
				{ ...match, replacement: 'First' },
				{ ...match, replacement: '""' },
			];
			const expected = { matches: matches.map((match) => ({ ...match, layout_mode: 'reflow' })) };
			expect(await prepareSelections(matches, { replacementText: '' })).toEqual({
				selections: inputType === 'inputFile' ? JSON.stringify(expected) : expected,
			});
		});

		it('reports the first missing replacement when Replacement Text is blank', async () => {
			await expect(
				prepareSelections([{ ...match, replacement: 'First' }, match], { replacementText: '' }),
			).rejects.toThrow('Match 2 needs replacement text');
		});
	});
});
