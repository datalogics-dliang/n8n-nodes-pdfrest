import { spawn } from 'node:child_process';
import { closeSync, openSync } from 'node:fs';
import { mkdir, readFile, realpath } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const repository = await realpath(new URL('..', import.meta.url));
// Use the scaffold's existing profile so saved workflows remain available.
const userFolder = resolve(process.env.N8N_USER_FOLDER || join(homedir(), '.n8n-node-cli'));
const npmCli = process.env.npm_execpath;
const nodeCli = join(repository, 'node_modules/@n8n/node-cli/bin/n8n-node.mjs');
const processes = new Set();
const useProcessGroups = process.platform !== 'win32';
let stopping = false;

function start(args, options = {}) {
	const child = spawn(process.execPath, args, {
		cwd: repository,
		stdio: ['ignore', 'inherit', 'inherit'],
		// On Unix, signal the whole group so npm's server subprocess is stopped too.
		detached: useProcessGroups,
		...options,
	});
	processes.add(child);
	return new Promise((resolve, reject) => {
		child.once('error', reject);
		child.once('close', (code, signal) => {
			processes.delete(child);
			resolve(code === 0 ? undefined : (signal ?? `exit code ${code}`));
		});
	});
}

function stop(signal = 'SIGTERM') {
	if (stopping) return;
	stopping = true;
	const terminate = (signalToSend) => {
		for (const child of processes) {
			if (!child.pid) continue;
			try {
				process.kill(useProcessGroups ? -child.pid : child.pid, signalToSend);
			} catch (error) {
				if (error.code !== 'ESRCH') console.error(error.message);
			}
		}
	};
	terminate(signal);
	// Give n8n time to close SQLite and the scaffold watcher time to stop TypeScript.
	setTimeout(() => terminate('SIGKILL'), 12_000).unref();
}

// Preserve the conventional exit status when a terminal or supervisor stops us.
for (const [signal, code] of [
	['SIGINT', 130],
	['SIGTERM', 143],
]) {
	process.on(signal, () => {
		if (!stopping) process.exitCode = code;
		stop(signal);
	});
}

try {
	if (!npmCli) throw new Error('Start this launcher with npm run dev.');
	if (!process.versions.node.startsWith('24.')) {
		throw new Error('Local n8n development requires Node.js 24. Run nvm use.');
	}
	const version = (await readFile(join(repository, '.n8n-version'), 'utf8')).trim();
	if (!/^\d+\.\d+\.\d+$/.test(version)) {
		throw new Error('.n8n-version must contain an exact stable n8n version.');
	}
	const { name } = JSON.parse(await readFile(join(repository, 'package.json'), 'utf8'));
	const watchLog = join(userFolder, 'pdfrest-toolkit-watch.log');
	await mkdir(userFolder, { recursive: true, mode: 0o700 });
	const n8nArgs = [npmCli, 'exec', '--yes', `--package=n8n@${version}`, '--', 'n8n'];

	// Resolve the pinned package before launching either long-running process.
	// This keeps npm installation failures separate from server startup failures.
	console.log(`Preparing n8n ${version}. The first run may take a few minutes.`);
	const installResult = await start([...n8nArgs, '--version'], { cwd: userFolder });
	if (installResult && !stopping) {
		throw new Error(
			`Could not install or run n8n ${version} (${installResult}). See npm output above.`,
		);
	}

	if (!stopping) {
		// Build once so n8n can load current JS and assets as soon as the link appears.
		const buildResult = await start([nodeCli, 'build']);
		if (buildResult && !stopping) throw new Error(`Node build stopped with ${buildResult}.`);
	}

	if (!stopping) {
		// The scaffold manages linking and rebuilds. Keep its terminal UI in a
		// separate log so the n8n server's startup messages stay visible.
		console.log(`TypeScript watcher output: ${watchLog}`);
		const log = openSync(watchLog, 'w', 0o600);
		const watcher = start([nodeCli, 'dev', '--external-n8n', '--custom-user-folder', userFolder], {
			stdio: ['ignore', log, log],
		});
		closeSync(log);
		const requireWatcher = watcher.then((result) => {
			if (!stopping)
				throw new Error(`Node watcher stopped (${result ?? 'exit code 0'}). See ${watchLog}.`);
		});

		// Wait for the scaffold to link this checkout before n8n discovers custom nodes.
		const customNode = join(userFolder, '.n8n', 'custom', 'node_modules', name);
		const deadline = Date.now() + 15_000;
		while (!stopping) {
			const linked = await realpath(customNode).catch((error) => {
				if (error.code !== 'ENOENT') throw error;
			});
			if (linked === repository) break;
			if (Date.now() >= deadline)
				throw new Error(`Node watcher did not link the checkout. See ${watchLog}.`);
			await Promise.race([delay(100), requireWatcher]);
		}

		if (!stopping) {
			const server = start([...n8nArgs, 'start'], {
				cwd: userFolder,
				env: {
					...process.env,
					N8N_USER_FOLDER: userFolder,
					N8N_HOST: process.env.N8N_HOST || 'localhost',
					N8N_LISTEN_ADDRESS: process.env.N8N_LISTEN_ADDRESS || '127.0.0.1',
					N8N_DEV_RELOAD: 'true',
				},
			});
			// If either process exits on its own, the finally block stops its peer.
			const result = await Promise.race([server, requireWatcher]);
			if (!stopping) {
				throw new Error(
					`n8n stopped (${result ?? 'exit code 0'}). Check the server output and local SQLite state in ${userFolder}.`,
				);
			}
		}
	}
} catch (error) {
	process.exitCode = 1;
	console.error(error.message);
} finally {
	stop();
}
