import { describe, expect, it } from 'vitest';
import { pdfRestDescription } from '../../nodes/PdfRest/actions';
import jsonWorkflow from '../workflows/test-all-endpoints-json-upload.json';
import multipartWorkflow from '../workflows/test-all-endpoints-multipart-upload.json';

type Workflow = {
	nodes: Array<{
		name: string;
		type: string;
		onError?: string;
		parameters: Record<string, unknown>;
	}>;
	connections: Record<string, { main: Array<Array<{ node: string; index: number }>> }>;
};

const replaceUsingRules = 'Replace PDF Text Using Search Rules';
const highlightUsingMatches = 'Highlight PDF Text Using Existing Matches';
const previewUsingMatches = 'Preview Text Redactions Using Existing Matches';
const cases = [
	['Search PDF', 'searchPdf', '/search-results'],
	['AI Search PDF', 'aiSearchPdf', '/ai-search-results'],
	['Highlight PDF Text', 'highlightPdf', '/pdf-with-highlighted-text'],
	['Replace PDF Text', 'replacePdfText', '/pdf-with-replaced-text'],
	[replaceUsingRules, 'replacePdfText', '/pdf-with-replaced-text'],
	[highlightUsingMatches, 'highlightPdf', '/pdf-with-highlighted-text'],
	[previewUsingMatches, 'redactionPreview', '/pdf-with-redacted-text-preview'],
] as const;
const jsonCases = cases.filter(([, operation]) => operation !== 'aiSearchPdf');

const merge = 'Merge Search and Modification Results';
const matchPurposes = new Map([
	['Replace PDF Text', 'Replacement'],
	[highlightUsingMatches, 'Highlighting'],
	[previewUsingMatches, 'Redaction Preview'],
]);
const readSwornDeclaration = 'Read Sworn Declaration for AI Search';
const edge = (target: string, index = 0) => ({ node: target, type: 'main', index });

function verifySearchBranches(
	workflow: Workflow,
	source: string,
	root: string,
	parameters: Record<string, string>,
	replacementLayout: 'reflow' | 'shrink_to_fit',
) {
	const node = (name: string) => workflow.nodes.find((entry) => entry.name === name);
	const workflowCases = parameters.inputType === 'resourceId' ? jsonCases : cases;
	expect(node(merge)?.parameters.numberInputs).toBe(workflowCases.length);
	for (const [index, [name, operation, path]] of workflowCases.entries()) {
		const result = `Record ${name} Result`;
		const matchPurpose = matchPurposes.get(name);
		const findMatches = `Find Matches for ${matchPurpose}`;
		const attachOriginalPdf = `Attach Original PDF to ${matchPurpose} Matches`;
		expect(node(name)).toMatchObject({
			onError: 'continueErrorOutput',
			parameters: {
				...parameters,
				operation,
				...(matchPurpose && parameters.inputType === 'resourceId'
					? { resourceId: "={{ $('pdfRest').first().json.files[0].id }}" }
					: {}),
			},
		});
		const branchSource = operation === 'aiSearchPdf' ? readSwornDeclaration : source;
		expect(workflow.connections[branchSource].main[0]).toContainEqual(
			edge(matchPurpose ? findMatches : name),
		);
		const search = { type: 'literal', value: 'minutes' };
		if (operation === 'searchPdf' || (operation === 'highlightPdf' && !matchPurpose)) {
			expect(JSON.parse(String(node(name)?.parameters.searches))).toEqual([search]);
		}
		if (name === replaceUsingRules) {
			expect(node(name)?.parameters).toMatchObject({
				matchSource: 'findText',
				options: { pages: '1' },
			});
			expect(JSON.parse(String(node(name)?.parameters.replacements))).toEqual([
				{ search, replacement: 'time', layout_mode: replacementLayout },
			]);
			expect(node(name)?.parameters).not.toHaveProperty('selections');
		}
		if (matchPurpose) {
			expect(node(name)?.parameters).toMatchObject({
				matchSource: 'selections',
				selections: '={{ $json.matches }}',
			});
			if (operation === 'replacePdfText') {
				expect(node(name)?.parameters).toMatchObject({
					replacementText: 'time',
					layoutMode: replacementLayout,
				});
				expect(node(name)?.parameters).not.toHaveProperty('replacements');
			}
			if (operation === 'highlightPdf') {
				expect(node(name)?.parameters).not.toHaveProperty('searches');
			}
			if (operation === 'redactionPreview') {
				expect(node(name)?.parameters).not.toHaveProperty('redactions');
				expect(node(name)?.parameters.options).toMatchObject({
					redactionPadding: '{"top":4,"right":0,"bottom":4,"left":0}',
				});
			}
			const find = node(findMatches);
			expect(find).toMatchObject({
				onError: 'continueErrorOutput',
				parameters: {
					...parameters,
					operation: 'searchPdf',
					options: { pages: '1' },
				},
			});
			expect(JSON.parse(String(find?.parameters.searches))).toEqual([search]);
			expect(find?.parameters.options).not.toHaveProperty('outputType');
			const isMultipart = parameters.inputType === 'inputFile';
			expect(workflow.connections[findMatches].main).toEqual([
				[edge(isMultipart ? attachOriginalPdf : name)],
				[edge(result)],
			]);
			if (isMultipart) {
				expect(node(attachOriginalPdf)).toMatchObject({
					type: 'n8n-nodes-base.code',
					onError: 'continueErrorOutput',
					parameters: {
						jsCode: expect.stringContaining(`$('${source}').first().binary`),
					},
				});
				expect(workflow.connections[attachOriginalPdf].main).toEqual([
					[edge(name)],
					[edge(result)],
				]);
			}
		}
		expect(workflow.connections[name].main).toEqual([[edge(result)], [edge(result)]]);
		expect(node(result)?.parameters.jsonOutput).toContain('$prevNode.name');
		expect(workflow.connections[result].main).toEqual([[edge(merge, index)]]);
		const option = pdfRestDescription
			.find(({ name }) => name === 'operation')
			?.options?.find(({ value }) => value === operation);
		expect(option?.routing?.request).toMatchObject({ method: 'POST', url: path });
	}
	const rootIndex = Number(node(root)?.parameters.numberInputs) - 1;
	expect(workflow.connections[merge].main).toEqual([[edge(root, rootIndex)]]);
}

describe('Search and modification live workflows', () => {
	it('uses the existing uploaded resource ID and reports all outcomes', () => {
		verifySearchBranches(
			jsonWorkflow,
			'pdfRest',
			'Merge All Results',
			{
				inputType: 'resourceId',
				resourceId: '={{ $json.files[0].id }}',
			},
			'shrink_to_fit',
		);
		expect(
			jsonWorkflow.nodes.some(({ parameters }) => parameters.operation === 'aiSearchPdf'),
		).toBe(false);
	});
	it('completes every search branch if the shared upload fails', () => {
		for (const [index, [name]] of jsonCases.entries()) {
			const skipped = `Record ${name} Skipped After Shared Upload Failure`;
			expect(jsonWorkflow.connections.pdfRest.main[1]).toContainEqual({
				node: skipped,
				type: 'main',
				index: 0,
			});
			expect((jsonWorkflow as Workflow).connections[skipped].main).toEqual([
				[{ node: merge, type: 'main', index }],
			]);
		}
	});
	it('uses the existing local PDF and downloads the search result file', () => {
		verifySearchBranches(
			multipartWorkflow,
			'Read/Write Files from Disk',
			'Merge All Workflow Results',
			{
				inputType: 'inputFile',
				inputFileDataFieldName: 'data',
			},
			'reflow',
		);
		const read = multipartWorkflow.nodes.find(({ name }) => name === 'Read/Write Files from Disk');
		expect(read?.parameters.fileSelector).toBe('test/fixtures/01-sample-pdf.pdf');
		const search = multipartWorkflow.nodes.find(({ name }) => name === 'Search PDF');
		expect(search?.parameters).toMatchObject({
			options: {
				outputType: 'file',
				downloadOutputFiles: true,
				outputFileDataFieldName: 'searchResults',
			},
		});
	});
	it('reads the sworn declaration for AI Search and records reader failures', () => {
		const { nodes, connections } = multipartWorkflow;
		expect(nodes.find(({ name }) => name === readSwornDeclaration)).toMatchObject({
			type: 'n8n-nodes-base.readWriteFile',
			onError: 'continueErrorOutput',
			parameters: { fileSelector: 'test/fixtures/02-sworn-declaration.pdf' },
		});
		expect(connections['When clicking ‘Execute workflow’'].main[0]).toContainEqual(
			edge(readSwornDeclaration),
		);
		expect(connections['Read/Write Files from Disk'].main[0]).not.toContainEqual(
			edge('AI Search PDF'),
		);
		expect(connections[readSwornDeclaration].main).toEqual([
			[edge('AI Search PDF')],
			[edge('Record AI Search PDF Result')],
		]);
	});
});
