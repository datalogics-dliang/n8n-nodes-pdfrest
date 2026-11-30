import {
	NodeOperationError,
	type IDataObject,
	type IHttpRequestOptions,
	type INodeProperties,
	type INodePropertyOptions,
	type PreSendAction,
} from 'n8n-workflow';
import { createIncludeFileInfoField, createResponseTypeField } from '../helpers/headers';
import { createResourceIdField, createResourceIdOperation } from '../helpers/resourceId';

function createOutputFileNamePreSend(): PreSendAction {
	return async function validateOutputFileName(
		requestOptions: IHttpRequestOptions,
	): Promise<IHttpRequestOptions> {
		const body = requestOptions.body;
		const output =
			body && typeof body === 'object' && !Array.isArray(body)
				? (body as IDataObject).output
				: undefined;

		if (output !== undefined && (typeof output !== 'string' || output.length < 1)) {
			throw new NodeOperationError(
				this.getNode(),
				'Output File Name must contain at least one character.',
			);
		}

		return requestOptions;
	};
}

const appendAdditionalLanguages: PreSendAction = async function (request) {
	const body = request.body as IDataObject;
	const extra = String(this.getNodeParameter('options.additionalLanguages', ''))
		.split(',')
		.map((language) => language.trim())
		.filter(Boolean);
	if (extra.length) {
		const selected = typeof body?.languages === 'string' ? body.languages.split(',') : [];
		request.body = { ...body, languages: [...new Set([...selected, ...extra])].join(',') };
	}
	return request;
};

export const ocrOperation: INodePropertyOptions = createResourceIdOperation({
	name: 'OCR PDF to Add Searchable Text',
	value: 'ocr',
	action: 'Extract · OCR PDF (Make Searchable)',
	description: 'Recognize text in PDF images and add searchable, extractable text behind them',
	path: '/pdf-with-ocr-text',
});

export const ocrDescription: INodeProperties[] = [
	createResourceIdField('ocr'),
	{
		displayName: 'Optional Fields',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: {
			show: {
				operation: ['ocr'],
			},
		},
		options: [
			{
				displayName: 'Additional Languages (Container)',
				name: 'additionalLanguages',
				type: 'string',
				default: '',
				placeholder: 'e.g. ukr, pol',
				description:
					'Comma-separated codes for additional OCR language packs installed on your container',
				hint: '<a href="https://docs.pdfrest.com/pdfrest-api-toolkit-container/adding-new-languages-for-ocr/" target="_blank">Add OCR languages to your container</a>',
				routing: { send: { preSend: [appendAdditionalLanguages] } },
			},
			createIncludeFileInfoField('ocr'),
			{
				displayName: 'Languages',
				name: 'languages',
				type: 'multiOptions',
				options: [
					{ name: 'Chinese Simplified', value: 'chi_sim' },
					{ name: 'Chinese Simplified (Vertical, Container)', value: 'chi_sim_vert' },
					{ name: 'Chinese Traditional', value: 'chi_tra' },
					{ name: 'Chinese Traditional (Vertical, Container)', value: 'chi_tra_vert' },
					{ name: 'Dutch', value: 'nld' },
					{ name: 'English', value: 'eng' },
					{ name: 'French', value: 'fra' },
					{ name: 'German', value: 'deu' },
					{ name: 'Italian', value: 'ita' },
					{ name: 'Japanese', value: 'jpn' },
					{ name: 'Japanese (Vertical, Container)', value: 'jpn_vert' },
					{ name: 'Korean', value: 'kor' },
					{ name: 'Portuguese', value: 'por' },
					{ name: 'Spanish', value: 'spa' },
				],
				default: ['eng'],
				description: 'The languages to recognize. Selecting many languages may reduce performance.',
				routing: {
					send: {
						type: 'body',
						property: 'languages',
						value: "={{ $value.join(',') }}",
					},
				},
			},
			{
				displayName: 'Output File Name',
				name: 'output',
				type: 'string',
				default: '',
				description: 'The name of the generated output file without an extension',
				routing: {
					send: {
						type: 'body',
						property: 'output',
						preSend: [createOutputFileNamePreSend()],
					},
				},
			},
			createResponseTypeField('ocr'),
		],
	},
];
