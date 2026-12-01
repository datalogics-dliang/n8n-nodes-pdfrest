import { NodeOperationError, type PreSendAction } from 'n8n-workflow';
import { CUSTOM_BASE_URL } from '../helpers/baseUrl';
import { createResourceIdOperation } from '../helpers/resourceId';
import { createPdfSearchDescription } from './searchPdf.operation';

const requireCloudDeployment: PreSendAction = async function (request) {
	const credentials = await this.getCredentials('pdfRestApi');
	if (credentials.baseUrl === CUSTOM_BASE_URL) {
		throw new NodeOperationError(
			this.getNode(),
			'AI Search PDF requires a pdfRest Cloud credential.',
		);
	}
	return request;
};

export const aiSearchPdfOperation = createResourceIdOperation({
	name: 'AI Search PDF',
	value: 'aiSearchPdf',
	action: 'Analyze · Search PDF (AI)',
	description: 'Find text by category or description in a PDF using pdfRest Cloud',
	path: '/ai-search-results',
});

export const aiSearchPdfDescription = [
	{
		displayName: 'AI Search Deployment',
		name: 'aiSearchDeployment',
		type: 'hidden' as const,
		default: '',
		displayOptions: { show: { operation: ['aiSearchPdf'] } },
		routing: { send: { preSend: [requireCloudDeployment] } },
	},
	...createPdfSearchDescription(
		'aiSearchPdf',
		[{ type: 'ai_preset', value: 'person_name' }],
		'Search definitions with an AI preset or prompt type, a value, and optional content scope',
		'https://docs.pdfrest.com/pdfrest-api-toolkit-cloud/api-reference-guide/tool/ai-search-pdf/POST/ai-search-results.body.searches/',
	),
];
