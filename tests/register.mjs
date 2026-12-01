// Lets `node --test` run the app's TypeScript as is: extensionless relative imports ("./award") and the
// tsconfig aliases (@server/*, @/*) resolve to the .ts files. Node's own type stripping does the rest.
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(fileURLToPath(new URL("..", import.meta.url)));

registerHooks({
  resolve(specifier, context, nextResolve) {
    let target = null;
    if (specifier.startsWith("@server/")) target = path.join(root, "server", specifier.slice("@server/".length));
    else if (specifier.startsWith("@/")) target = path.join(root, "src", specifier.slice(2));
    else if (specifier.startsWith(".") && context.parentURL?.startsWith("file:")) target = fileURLToPath(new URL(specifier, context.parentURL));
    if (target && !/\.[cm]?[jt]sx?$/.test(target)) {
      for (const ext of [".ts", path.sep + "index.ts"]) {
        if (existsSync(target + ext)) return nextResolve(pathToFileURL(target + ext).href, context);
      }
    }
    if (target && existsSync(target)) return nextResolve(pathToFileURL(target).href, context);
    return nextResolve(specifier, context);
  },
});
