import assert from 'node:assert/strict';
import { existsSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { delimiter, join } from 'node:path';
import { PdfRest } from '../../dist/nodes/PdfRest/PdfRest.node.js';

// npm exec adds the pinned n8n package's bin directory to PATH.
const n8nBin = process.env.PATH.split(delimiter)
	.map((directory) => join(directory, 'n8n'))
	.find(existsSync);
assert(n8nBin, 'Run the routing check with the pinned n8n package on PATH.');
const requireN8n = createRequire(realpathSync(n8nBin));
const { RoutingNode } = requireN8n('n8n-core');
const { Workflow } = requireN8n('n8n-workflow');
const nodeType = new PdfRest();

async function routeOptions(operation, options, parameters = {}) {
	const { description } = nodeType;
	const node = {
		name: 'pdfRest',
		typeVersion: 1,
		parameters: { operation, inputType: 'resourceId', options, ...parameters },
	};
	const workflow = new Workflow({
		nodes: [node],
		connections: {},
		nodeTypes: { getByNameAndVersion: () => nodeType },
	});
	const collection = description.properties.find(
		(field) =>
			field.name === 'options' && field.displayOptions?.show?.operation?.includes(operation),
	);
	assert(collection, `Missing Optional Fields for ${operation}`);
	const routing = new RoutingNode({ node, nodeType, workflow, mode: 'manual' }, nodeType);
	const context = {
		getNode: () => node,
		getExecuteData: () => undefined,
		getNodeParameter: (path, fallback) =>
			path.split('.').reduce((value, key) => value?.[key], node.parameters) ?? fallback,
	};
	const route = routing.getRequestOptionsFromParameters(context, collection, 0, 0, '', {});
	for (const field of description.properties) {
		if (!Object.hasOwn(parameters, field.name) || !field.routing) continue;
		const fieldRoute = routing.getRequestOptionsFromParameters(context, field, 0, 0, '', {});
		if (fieldRoute) routing.mergeOptions(route, fieldRoute);
	}
	let request = route.options;
	for (const prepare of route.preSend) request = await prepare.call(context, request);
	return request.body;
}

for (const operation of [
	'searchPdf',
	'aiSearchPdf',
	'convertMarkdown',
	'extractText',
	'summarize',
	'translate',
]) {
	assert.deepEqual(
		await routeOptions(operation, { outputType: 'file', output: 'search-results' }),
		{
			output_type: 'file',
			output: 'search-results',
		},
	);
	assert.deepEqual(await routeOptions(operation, { outputType: 'file', output: '' }), {
		output_type: 'file',
	});
	assert.deepEqual(
		await routeOptions(operation, { outputType: 'json', output: 'search-results' }),
		{
			output_type: 'json',
		},
	);
}

for (const operation of ['addImage', 'addText', 'addTables']) {
	const parameters =
		operation === 'addImage'
			? {
					imageInputType: 'resourceId',
					resourceImageObjects: '[{"image_id":"fixture-image","page":1,"x":0,"y":0}]',
				}
			: {};
	for (const tagEnabled of [true, false]) {
		const body = await routeOptions(operation, { tagEnabled, tagLanguage: 'fr-CA' }, parameters);
		assert.equal(body.tag_enabled, tagEnabled, operation);
		assert.equal(body.tag_language, tagEnabled ? 'fr-CA' : undefined, operation);
	}
}
const watermarkOptions = { font: 'Courier', pages: '1', textSize: 35, watermarkFileScale: 0.75 };
for (const watermarkType of ['rgbText', 'cmykText', 'pdfResource']) {
	const body = await routeOptions('watermark', watermarkOptions, {
		watermarkType,
		watermarkText: 'Fixture watermark',
	});
	assert.equal(body.pages, '1', watermarkType);
	assert.equal(body.font, watermarkType === 'pdfResource' ? undefined : 'Courier', watermarkType);
	assert.equal(body.text_size, watermarkType === 'pdfResource' ? undefined : 35, watermarkType);
	assert.equal(
		body.watermark_file_scale,
		watermarkType === 'pdfResource' ? 0.75 : undefined,
		watermarkType,
	);
}

for (const [operation, option, fileProperty, idProperty, parameters] of [
	[
		'sign',
		'logo',
		'logo_file',
		'logo_id',
		{
			credentialType: 'pfx',
			pfxCredentialInputType: 'resourceId',
			pfxCredentialId: 'fixture-pfx',
			pfxPassphraseInputType: 'resourceId',
			pfxPassphraseId: 'fixture-passphrase',
		},
	],
	[
		'convertToPdf',
		'jobOptions',
		'job_options',
		'job_options_id',
		{ conversionType: 'postscript', resourceId: 'fixture-postscript' },
	],
]) {
	const resourceBody = await routeOptions(
		operation,
		{ [option]: { source: { inputType: 'resourceId', resourceId: 'fixture-resource' } } },
		parameters,
	);
	assert.equal(resourceBody[idProperty], 'fixture-resource', operation);
	assert.equal(resourceBody[fileProperty], undefined, operation);

	const fileBody = await routeOptions(
		operation,
		{ [option]: { source: { inputType: 'inputFile', fileDataFieldName: 'fixture-file' } } },
		parameters,
	);
	assert.equal(fileBody[idProperty], undefined, operation);
	assert.equal(fileBody[fileProperty], 'fixture-file', operation);
}

console.log('Pinned n8n routing checks passed.');
