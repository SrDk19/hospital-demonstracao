import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { minify } from "terser";
import ts from "typescript";

/**
 * Junta as telas reais, o servidor simulado, o estilo e a fonte em um único HTML que abre sem internet.
 * O TypeScript converte as telas, e o Terser reduz o tamanho.
 */
const demo = import.meta.dirname;
const root = resolve(demo, "..");
const output = resolve(root, "hospital.html");

const library = (path: string) => join(root, "node_modules", path);
const libraries: Record<string, string> = {
  react: library("react/cjs/react.production.js"),
  "react/jsx-runtime": library("react/cjs/react-jsx-runtime.production.js"),
  "react-dom": library("react-dom/cjs/react-dom.production.js"),
  "react-dom/client": library("react-dom/cjs/react-dom-client.production.js"),
  scheduler: library("scheduler/cjs/scheduler.production.js"),
  "qrcode.react": library("qrcode.react/lib/index.js"),
  "next/link": join(demo, "next.tsx"),
  "next/navigation": join(demo, "next.tsx"),
};

/** Trechos das telas que dependem de um site publicado; aberto do disco, "/" seria a raiz do computador. */
const adaptations: [file: string, from: string, to: string][] = [
  ["src/lib/api.ts", 'window.location.replace("/")', 'window.location.replace("#/")'],
  ["src/lib/use-idle-logout.ts", 'window.location.replace("/")', 'window.location.replace("#/")'],
  ["src/components/activation-form.tsx", "window.location.hash.slice(1)", 'require("next/navigation").demoToken()'],
  ["src/components/activation-form.tsx", 'window.history.replaceState(null, "", window.location.pathname);', ""],
  ["src/components/activation-form.tsx", 'href="/"', 'href="/entrar"'],
];

const ids = new Map<string, number>();
const modules: string[] = [];

function locate(name: string, from: string): string {
  if (libraries[name]) return libraries[name];
  const base = name.startsWith("@/") ? join(root, "src", name.slice(2)) : resolve(dirname(from), name);
  const found = ["", ".ts", ".tsx"].map((extension) => base + extension).find((path) => /\.tsx?$/.test(path) && existsSync(path));
  if (!found) throw new Error(`Módulo sem suporte na demonstração: ${name}, em ${from}`);
  return found;
}

function add(path: string): number {
  const known = ids.get(path);
  if (known !== undefined) return known;
  const id = ids.size;
  ids.set(path, id);
  let code = readFileSync(path, "utf8");
  if (/\.tsx?$/.test(path)) {
    for (const [file, from, to] of adaptations) {
      if (relative(root, path).replaceAll("\\", "/") !== file) continue;
      if (!code.includes(from)) throw new Error(`A tela mudou; revise a adaptação de ${file}: ${from}`);
      code = code.replace(from, () => to);
    }
    code = ts.transpileModule(code, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
    }).outputText;
  }
  code = code.replace(/\brequire\("([^"]+)"\)/g, (_, name: string) => `require(${add(locate(name, path))})`);
  modules[id] = `${id}: function (module, exports, require) {\n${code}\n}`;
  return id;
}

const entry = add(join(demo, "main.tsx"));
const bundle = `(() => {
const modules = {${modules.join(",\n")}};
const loaded = {};
const require = (id) => {
  if (!loaded[id]) { loaded[id] = { exports: {} }; modules[id](loaded[id], loaded[id].exports, require); }
  return loaded[id].exports;
};
require(${entry});
})();`;
const { code } = await minify(bundle, { compress: true, mangle: true, format: { comments: false } });

const font = readFileSync(join(demo, "atkinson-latin.woff2")).toString("base64");
const css = [
  `@font-face { font-family: "Atkinson Hyperlegible Next"; font-weight: 200 800; src: url(data:font/woff2;base64,${font}) format("woff2"); }`,
  ':root { --font: "Atkinson Hyperlegible Next"; }',
  readFileSync(join(root, "src/app/globals.css"), "utf8"),
  readFileSync(join(demo, "demo.css"), "utf8"),
].join("\n");
const icon = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="#0b5a61"/><path d="M13 7h6v6h6v6h-6v6h-6v-6H7v-6h6z" fill="#fff"/></svg>');

writeFileSync(output, `<!DOCTYPE html>
<!-- Gerado por demo/build.ts. Inclui React (licença MIT), qrcode.react (ISC) e a fonte Atkinson Hyperlegible Next (SIL OFL 1.1). -->
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'">
<title>Hospital | Demonstração</title>
<link rel="icon" href="${icon}">
<style>
${css.replaceAll("</style", "<\\/style")}
</style>
</head>
<body>
<div id="root"></div>
<noscript>Ative o JavaScript para ver a demonstração.</noscript>
<script>${code!.replaceAll("</script", "<\\/script").replaceAll("<!--", "<\\!--")}</script>
</body>
</html>
`);
console.log(`${relative(root, output)}: ${Math.round(readFileSync(output).length / 1024)} KB, ${modules.length} módulos`);
