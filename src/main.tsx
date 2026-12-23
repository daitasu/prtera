import { execFile } from 'node:child_process';
import { render } from 'ink';
import { App } from './App.tsx';
import { errorMessage, fetchInbox } from './github.ts';

const load = () => fetchInbox(process.argv[2]);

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
