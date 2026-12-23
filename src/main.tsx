import { execFile } from 'node:child_process';
import { render } from 'ink';
import { App } from './App.tsx';
import { fetchInbox } from './github.ts';

process.stderr.write('Loading pull requests from GitHub…\n');

const inbox = await fetchInbox(process.argv[2]).catch((error: unknown) => {
  console.error(error instanceof Error && 'stderr' in error && error.stderr ? error.stderr : error);
  process.exit(1);
});

render(<App inbox={inbox} onOpen={(url) => execFile('open', [url])} />, { alternateScreen: true });
