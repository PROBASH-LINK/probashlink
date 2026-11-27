import {copyFileSync, lstatSync, mkdirSync, realpathSync, rmSync, watch} from 'node:fs';
import {dirname, isAbsolute, join, relative, sep} from 'node:path';

// Mirror edits into the credential-free Next root, including editors' atomic saves.
// The private cache can be rebuilt at startup. Fail closed on a symlink or watcher failure.
export function watchSources(root, directory, stop) {
  const watchers = [];
  const failed = () => {
    console.error('Local source synchronization stopped. Restart npm run dev.');
    for (const watcher of watchers) watcher.close();
    stop();
  };
  try {
    for (const name of ['src', 'public', 'hooks', 'types']) {
      const source = realpathSync(join(root, name));
      const dest = realpathSync(join(directory, name));
      const watcher = watch(source, {recursive: true}, (_event, file) => {
        try {
          if (!file) return failed();
          const parts = file.split(sep);
          if (isAbsolute(file) || parts.some(part => !part || part === '..' || /^\.env(?:$|\.)/i.test(part))) return;
          const input = join(source, file);
          const output = join(dest, file);
          const info = lstatSync(input, {throwIfNoEntry: false});
          if (!info) { rmSync(output, {recursive: true, force: true}); return; }
          if (relative(source, realpathSync(input)) !== file || info.isSymbolicLink()) return failed();
          if (info.isDirectory()) mkdirSync(output, {recursive: true});
          else if (info.isFile()) {
            mkdirSync(dirname(output), {recursive: true});
            copyFileSync(input, output);
          }
        } catch { failed(); }
      });
      watcher.on('error', failed);
      watchers.push(watcher);
    }
  } catch { failed(); }
  return watchers;
}
