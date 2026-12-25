// Lists every text on the site that has no French or Arabic yet, and translations nothing uses any more.
// `npm run words` checks. `npm run words -- --todo` also writes the missing English texts to words-todo.json.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import ts from "typescript";

const files = ["components", "views", "app", "lib", "lib/engine", "worker"].flatMap((d) => readdirSync(d, { recursive: d === "app" }).filter((f) => /\.tsx?$/.test(f)).map((f) => `${d}/${f}`));
const keys = new Map(), add = (k, f) => k && !keys.has(k) && keys.set(k, f);
const literals = (e, f) => { // also both sides of a ? b : c
  if (ts.isStringLiteralLike(e)) add(e.text, f);
  else if (ts.isConditionalExpression(e)) { literals(e.whenTrue, f); literals(e.whenFalse, f); }
  else if (ts.isBinaryExpression(e)) { literals(e.left, f); literals(e.right, f); }
};
for (const f of new Set(files)) {
  const visit = (n) => {
    if ((ts.isCallExpression(n) || ts.isNewExpression(n)) && n.arguments?.length) {
      const name = n.expression.getText();
      if (name === "t" || name === "msg") literals(n.arguments[0], f);
      if (name === "Oops" || name === "say") literals(n.arguments[1] ?? n.arguments[0], f); // errors from the server
    }
    if (ts.isJsxAttribute(n) && n.name.getText() === "k" && n.initializer) literals(ts.isJsxExpression(n.initializer) ? n.initializer.expression : n.initializer, f);
    if (f.startsWith("worker/") && ts.isPropertyAssignment(n) && n.name.getText() === "error") literals(n.initializer, f);
    ts.forEachChild(n, visit);
  };
  visit(ts.createSourceFile(f, readFileSync(f, "utf8"), ts.ScriptTarget.Latest, true));
}
const holes = (s) => (s.match(/\{\w+\}|<\/?\w+>/g) ?? []).sort().join();
let bad = 0; const todo = {};
for (const lang of ["fr", "ar"]) {
  const words = JSON.parse(readFileSync(`lib/words/${lang}.json`, "utf8"));
  const missing = [...keys].filter(([k]) => !words[k]), unused = Object.keys(words).filter((k) => !keys.has(k)), broken = Object.entries(words).filter(([k, v]) => keys.has(k) && holes(k) !== holes(v));
  missing.forEach(([k, f]) => (todo[k] = f)); bad += missing.length + broken.length;
  console.log(`${lang}: ${keys.size - missing.length} of ${keys.size} texts, ${missing.length} missing, ${unused.length} unused, ${broken.length} with a lost {name} or <tag>`);
  if (!process.argv.includes("--todo")) for (const [k, f] of missing) console.log(`  missing  ${f}: ${k}`);
  for (const k of unused) console.log(`  unused   ${k}`);
  for (const [k, v] of broken) console.log(`  broken   ${k}\n           ${v}`);
}
if (process.argv.includes("--todo")) writeFileSync("words-todo.json", JSON.stringify(todo, null, 1));
process.exit(bad ? 1 : 0);
