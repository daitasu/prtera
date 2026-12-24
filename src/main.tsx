#!/usr/bin/env node
import { execFile } from 'node:child_process';
import { parseArgs, promisify } from 'node:util';
import { render } from 'ink';
import { App } from './App.tsx';
import { errorMessage, fetchInbox } from './github.ts';

const USAGE = `Usage: prtera [--org <name>]

  --org <name>  Only show pull requests in this organization or user account.
                "me" means your own account (default: all)
  --help        Show this message`;

const readOptions = () => {
  try {
    return parseArgs({ options: { org: { type: 'string' }, help: { type: 'boolean' } } }).values;
  } catch (error) {
    console.error(`${errorMessage(error)}\n\n${USAGE}`);
    process.exit(1);
  }
};

const { org, help } = readOptions();
if (help) {
  console.log(USAGE);
  process.exit();
}

const load = () => fetchInbox(org);

const openInBrowser = async (url: string): Promise<void> => {
  // gh は OS ごとの開き方の違いを吸収するが、API を呼ぶぶん遅いので、macOS では open を使う。
  const [command, args] = process.platform === 'darwin' ? ['open', [url]] : ['gh', ['pr', 'view', url, '--web']];
  await promisify(execFile)(command, args);
};

process.stderr.write('Loading pull requests from GitHub…\n');

const inbox = await load().catch((error: unknown) => {
  console.error(errorMessage(error));
  process.exit(1);
});

const app = render(<App initialInbox={inbox} onOpen={openInBrowser} onRefresh={load} />, {
  alternateScreen: true,
});
await app.waitUntilExit();
// 更新中に終了したとき、gh の応答を待たずに抜ける。
process.exit();
