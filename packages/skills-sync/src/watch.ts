import fs from "node:fs";

/**
 * Watch `root` recursively and call `settled` once events stop for `delay` ms. An event whose path (relative, /
 * separators) `accept` turns down never starts the wait; one without a path (the platform did not say) always does.
 * Returns the function that stops watching.
 */
export function watchSource(
  root: string,
  accept: (name: string) => boolean,
  settled: () => void,
  error: (error: unknown) => void,
  delay = 200,
): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const watcher = fs.watch(root, { recursive: true }, (_event, filename) => {
    const name = filename?.toString().replaceAll("\\", "/");
    if (name && !accept(name)) return;
    clearTimeout(timer);
    timer = setTimeout(settled, delay);
  });
  watcher.on("error", error);
  return () => {
    clearTimeout(timer);
    watcher.close();
  };
}
