#!/usr/bin/env node
import { execFile } from 'node:child_process';
import { parseArgs } from 'node:util';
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

process.stderr.write('Loading pull requests from GitHub…\n');

const inbox = await load().catch((error: unknown) => {
  console.error(errorMessage(error));
  process.exit(1);
});

const app = render(<App initialInbox={inbox} onOpen={(url) => execFile('open', [url])} onRefresh={load} />, {
  alternateScreen: true,
});
await app.waitUntilExit();
// 更新中に終了したとき、gh の応答を待たずに抜ける。
process.exit();
