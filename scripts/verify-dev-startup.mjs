import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { closeSync, openSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

// Use ephemeral ports for the editor and task runner broker to avoid local conflicts.
async function freePort() {
	const server = createServer();
	return await new Promise((resolve, reject) => {
		server.once('error', reject);
		server.listen(0, '127.0.0.1', () => {
			const { port } = server.address();
			server.close((error) => (error ? reject(error) : resolve(port)));
		});
	});
}

// Give the contributor command a clean SQLite profile for each run.
const userFolder = await mkdtemp(join(tmpdir(), 'pdfrest-dev-startup-'));
const logFile = join(userFolder, 'startup.log');
const port = await freePort();
let brokerPort = await freePort();
while (brokerPort === port) brokerPort = await freePort();
const origin = `http://127.0.0.1:${port}`;
const log = openSync(logFile, 'w', 0o600);
const child = spawn('npm', ['run', 'dev'], {
	detached: true,
	stdio: ['ignore', log, log],
	env: {
		...process.env,
		N8N_USER_FOLDER: userFolder,
		N8N_HOST: 'localhost',
		N8N_LISTEN_ADDRESS: '127.0.0.1',
		N8N_PORT: String(port),
		N8N_RUNNERS_BROKER_PORT: String(brokerPort),
		N8N_DIAGNOSTICS_ENABLED: 'false',
		N8N_VERSION_NOTIFICATIONS_ENABLED: 'false',
		N8N_TEMPLATES_ENABLED: 'false',
		N8N_SECURE_COOKIE: 'false',
	},
});
closeSync(log);
let exitResult;
const exited = new Promise((resolve) => {
	child.once('error', (error) => {
		exitResult = error.message;
		resolve();
	});
	child.once('close', (code, signal) => {
		exitResult = signal ?? `exit code ${code}`;
		resolve();
	});
});

function stop(signal) {
	if (!child.pid) return;
	try {
		// Signal the npm process group so the dev launcher also receives the signal.
		process.kill(-child.pid, signal);
	} catch (error) {
		if (error.code !== 'ESRCH') throw error;
	}
}

async function request(path, options) {
	return await fetch(origin + path, { ...options, signal: AbortSignal.timeout(2000) }).catch(
		() => undefined,
	);
}

try {
	// Include the first-run npm install and database migrations in the startup deadline.
	const deadline = Date.now() + 8 * 60_000;
	let ready = false;
	while (Date.now() < deadline) {
		if (exitResult) throw new Error(`npm run dev stopped before readiness (${exitResult}).`);
		if ((await request('/healthz/readiness'))?.ok) {
			ready = true;
			break;
		}
		await delay(500);
	}
	if (!ready) throw new Error('n8n did not report readiness.');

	// n8n requires an owner session to read the actual version and node registry.
	const owner = await request('/rest/owner/setup', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({
			email: 'pdfrest-smoke@example.invalid',
			firstName: 'Startup',
			lastName: 'Check',
			password: `A1!${randomBytes(18).toString('hex')}`,
		}),
	});
	const cookie = owner?.headers
		.getSetCookie()
		.map((header) => header.split(';', 1)[0])
		.join('; ');
	if (!owner?.ok || !cookie) throw new Error('Could not create the temporary n8n owner.');

	const settings = await request('/rest/settings', { headers: { Cookie: cookie } });
	const version = (await readFile('.n8n-version', 'utf8')).trim();
	if (!settings?.ok || (await settings.json()).data?.versionCli !== version) {
		throw new Error(`The development server is not running n8n ${version}.`);
	}
	const registryDeadline = Date.now() + 15_000;
	let loaded = false;
	while (Date.now() < registryDeadline) {
		const registry = await request('/types/nodes.json', { headers: { Cookie: cookie } });
		// The development server can regenerate the registry while serving it.
		const nodes = registry?.ok ? await registry.json().catch(() => []) : [];
		if (nodes.some(({ displayName }) => displayName === 'pdfRest API Toolkit')) {
			loaded = true;
			break;
		}
		await delay(250);
	}
	if (!loaded) {
		throw new Error('n8n did not load pdfRest API Toolkit.');
	}

	// The npm wrapper exiting is only one part of shutdown. Also check the
	// server port and the scaffold watcher's shutdown message.
	stop('SIGTERM');
	await Promise.race([exited, delay(15_000, undefined, { ref: false })]);
	if (!exitResult) throw new Error('npm run dev did not exit on SIGTERM.');
	for (let attempt = 0; attempt < 20; attempt++) {
		if (!(await request('/healthz/readiness'))) break;
		if (attempt === 19) throw new Error('n8n kept listening after npm run dev stopped.');
		await delay(250);
	}
	const watcherLog = await readFile(join(userFolder, 'pdfrest-toolkit-watch.log'), 'utf8');
	if (!watcherLog.includes('Shutting down gracefully')) {
		throw new Error('The TypeScript watcher did not report a graceful shutdown.');
	}
	console.log('npm run dev reached readiness, loaded pdfRest API Toolkit, and stopped cleanly.');
} catch (error) {
	console.error(error.message);
	for (const file of [logFile, join(userFolder, 'pdfrest-toolkit-watch.log')]) {
		console.error(await readFile(file, 'utf8').catch(() => '(Log unavailable)'));
	}
	process.exitCode = 1;
} finally {
	// Clean up even if installation, startup, or a verification step fails.
	stop('SIGTERM');
	await Promise.race([exited, delay(15_000, undefined, { ref: false })]);
	stop('SIGKILL');
	await rm(userFolder, { recursive: true, force: true });
}
