import {
	NodeOperationError,
	type INodeProperties,
	type INodePropertyOptions,
	type PreSendAction,
} from 'n8n-workflow';
import { createNonEmptyBodyStringField } from '../helpers/bodyFields';
import { createIncludeFileInfoField, createResponseTypeField } from '../helpers/headers';
import { createResourceIdField, createResourceIdOperation } from '../helpers/resourceId';

const validateResolution: PreSendAction = async function (request) {
	const body = request.body;
	const resolution =
		body && typeof body === 'object' && 'resolution' in body ? body.resolution : undefined;
	if (
		resolution !== undefined &&
		(typeof resolution !== 'number' ||
			!Number.isInteger(resolution) ||
			resolution < 12 ||
			resolution > 2400)
	) {
		throw new NodeOperationError(
			this.getNode(),
			'Resolution must be a whole number from 12 to 2400 DPI.',
		);
	}
	return request;
};

export const rasterizeOperation: INodePropertyOptions = createResourceIdOperation({
	name: 'Rasterize PDF',
	value: 'rasterize',
	action: 'Optimize · Rasterize PDF',
	description: 'Convert each PDF page to a flattened image for consistent rendering and printing',
	path: '/rasterized-pdf',
});

export const rasterizeDescription: INodeProperties[] = [
	createResourceIdField('rasterize'),
	{
		displayName: 'Optional Fields',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: {
			show: {
				operation: ['rasterize'],
			},
		},
		options: [
			{
				displayName: 'Color Model',
				name: 'colorModel',
				type: 'options',
				options: [
					{ name: 'RGB', value: 'rgb' },
					{ name: 'CMYK', value: 'cmyk' },
				],
				default: 'rgb',
				description: 'The color model used for the rasterized pages',
				routing: { send: { type: 'body', property: 'color_model' } },
			},
			createIncludeFileInfoField('rasterize'),
			createNonEmptyBodyStringField({
				displayName: 'Output File Name',
				name: 'output',
				bodyProperty: 'output',
				description: 'The name of the generated rasterized PDF without an extension',
			}),
			{
				displayName: 'Resolution',
				name: 'resolution',
				type: 'number',
				default: 300,
				typeOptions: { minValue: 12, maxValue: 2400, numberPrecision: 0 },
				description: 'The resolution in dots per inch (DPI), from 12 to 2400 in whole numbers',
				routing: { send: { type: 'body', property: 'resolution', preSend: [validateResolution] } },
			},
			createResponseTypeField('rasterize'),
		],
	},
];
