#!/usr/bin/env node
// Which message keys can client components read through next-intl?
//
// The root layout passes only these to NextIntlClientProvider
// (src/i18n/client-messages.ts); the server keeps the full catalog.
// Output: src/i18n/client-message-keys.generated.json, a sorted list of key
// paths; a path keeps its whole subtree.
//
// A key is kept when
//  1. a translator from useTranslations(ns) is called with a key we can read
//     statically (string/template literal, either side of ?:, ??, ||, a local
//     const holding one), or
//  2. a translator from useTranslations("ns") is called with a key we cannot
//     read, or is passed around: the whole "ns" subtree is kept, or
//  4. every "errors" subtree (codes returned by server actions), and
//  3. a string literal anywhere in src/ or vendor/backend/src/ (outside
//     getTranslations calls) spells a full key or a "prefix." of one, or a
//     template literal starts with one: keys passed as data, error codes
//     returned by server actions, `status.${value}` maps…
// Root translators (useTranslations()) called with a key we cannot read rely
// on rule 3; every such call is listed in rootDynamicCalls so a reviewer can
// check it. `--check` fails when the file is out of date.
//
//   node scripts/client-message-keys.mjs [--check] [--report]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outFile = path.join(root, "src/i18n/client-message-keys.generated.json");
const OWN_CATALOG_HELPERS = new Set(["catalogText", "catalogTextByFlag", "legacyText", "legacyTextByFlag", "settingsText", "settingsTextByFlag"]);
const OWN_CATALOG_FILES = new Set(["src/lib/i18n/catalog-text.ts", "src/lib/i18n/settings-text.ts"]);

function sourceFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "node_modules" ? [] : sourceFiles(full);
    return /\.(tsx?|jsx?|mjs)$/.test(entry.name) && !/\.test\.\w+$/.test(entry.name) && !entry.name.endsWith(".d.ts") ? [full] : [];
  });
}

function messageNodes(messages) {
  const nodes = new Set();
  (function walk(value, prefix) {
    if (prefix) nodes.add(prefix);
    if (value && typeof value === "object") {
      for (const [key, child] of Object.entries(value)) walk(child, prefix ? `${prefix}.${key}` : key);
    }
  })(messages, "");
  return nodes;
}

function isTranslatorInit(node, hookName) {
  let expr = node;
  if (expr && ts.isAwaitExpression(expr)) expr = expr.expression;
  if (!expr || !ts.isCallExpression(expr) || !ts.isIdentifier(expr.expression) || expr.expression.text !== hookName) return null;
  const arg = expr.arguments[0];
  if (!arg) return { namespace: "" };
  if (ts.isStringLiteralLike(arg)) return { namespace: arg.text };
  if (ts.isObjectLiteralExpression(arg)) {
    const ns = arg.properties.find((p) => ts.isPropertyAssignment(p) && p.name.getText() === "namespace");
    if (!ns) return { namespace: "" };
    if (ts.isStringLiteralLike(ns.initializer)) return { namespace: ns.initializer.text };
  }
  return { namespace: null }; // unknown namespace
}

const HOOKS_WITH_DEPENDENCIES = new Set(["useMemo", "useCallback", "useEffect", "useLayoutEffect", "useInsertionEffect", "useImperativeHandle"]);

export function collect() {
  const messages = JSON.parse(fs.readFileSync(path.join(root, "messages/en.json"), "utf8"));
  const nodes = messageNodes(messages);
  const files = [...sourceFiles(path.join(root, "src")), ...sourceFiles(path.join(root, "vendor/backend/src"))];
  const kept = new Set();
  const rootDynamicCalls = [];
  const unknownNamespace = [];
  const wholeNamespaces = [];
  // Which files keep each key (route-scoped messages must stay in their screen).
  const keySources = new Map();
  let currentFile = null;
  const keepIfNode = (candidate) => {
    const trimmed = candidate.endsWith(".") ? candidate.slice(0, -1) : candidate;
    if (!nodes.has(trimmed)) return;
    kept.add(trimmed);
    if (currentFile) {
      if (!keySources.has(trimmed)) keySources.set(trimmed, new Set());
      keySources.get(trimmed).add(currentFile);
    }
  };
  const join = (ns, key) => (ns ? `${ns}.${key}` : key);
  const keepHarvested = (candidate) => {
    const trimmed = candidate.endsWith(".") ? candidate.slice(0, -1) : candidate;
    if (trimmed.includes(".")) keepIfNode(trimmed);
  };

  for (const file of files) {
    // These read their own generated subset, not the provider's messages.
    if (OWN_CATALOG_FILES.has(path.relative(root, file))) continue;
    const text = fs.readFileSync(file, "utf8");
    const relative = path.relative(root, file);
    currentFile = relative;
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const serverCallArgs = new Set();
    const translatorArgs = new Set();

    // The declaration an identifier refers to: nearest enclosing scope that
    // declares the name (several components in one file each have their own
    // `const t = useTranslations(…)`).
    const declarationOf = (identifier) => {
      const name = identifier.text;
      for (let scope = identifier.parent; scope; scope = scope.parent) {
        if (ts.isFunctionLike(scope)) {
          if (scope.parameters?.some((param) => ts.isIdentifier(param.name) && param.name.text === name)) return { parameter: true };
        }
        const statements = ts.isSourceFile(scope) || ts.isBlock(scope) || ts.isModuleBlock(scope) || ts.isCaseClause(scope) || ts.isDefaultClause(scope) ? scope.statements : null;
        if (statements) {
          for (const statement of statements) {
            if (!ts.isVariableStatement(statement)) continue;
            for (const declaration of statement.declarationList.declarations) {
              if (ts.isIdentifier(declaration.name) && declaration.name.text === name) return { declaration };
            }
          }
        }
      }
      return null;
    };
    const translatorOf = (identifier) => {
      const found = declarationOf(identifier);
      const init = found?.declaration?.initializer;
      if (!init) return null;
      const client = isTranslatorInit(init, "useTranslations");
      if (client) return { ...client, server: false };
      const server = isTranslatorInit(init, "getTranslations");
      return server ? { ...server, server: true } : null;
    };
    const constInit = (identifier) => {
      const found = declarationOf(identifier);
      const declaration = found?.declaration;
      return declaration && (declaration.parent.flags & ts.NodeFlags.Const) ? declaration.initializer : null;
    };

    // Resolve a key expression to exact keys / prefixes; null = unknown.
    const resolveKey = (expr, depth = 0) => {
      if (!expr || depth > 6) return null;
      if (ts.isParenthesizedExpression(expr) || ts.isAsExpression(expr) || ts.isNonNullExpression(expr) || ts.isSatisfiesExpression?.(expr) || ts.isTypeAssertionExpression(expr)) return resolveKey(expr.expression, depth + 1);
      if (ts.isStringLiteralLike(expr)) return { exact: [expr.text], prefixes: [] };
      if (ts.isTemplateExpression(expr)) return { exact: [], prefixes: [expr.head.text] };
      if (ts.isConditionalExpression(expr)) return merge(resolveKey(expr.whenTrue, depth + 1), resolveKey(expr.whenFalse, depth + 1));
      if (ts.isBinaryExpression(expr) && [ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.BarBarToken].includes(expr.operatorToken.kind)) {
        return merge(resolveKey(expr.left, depth + 1), resolveKey(expr.right, depth + 1));
      }
      if (ts.isIdentifier(expr)) {
        const init = constInit(expr);
        return init ? resolveKey(init, depth + 1) : null;
      }
      return null;
    };
    const markLiterals = (expr, into) => {
      if (!expr) return;
      (function mark(n) {
        if (ts.isStringLiteralLike(n) || ts.isTemplateHead(n)) into.add(n);
        ts.forEachChild(n, mark);
      })(expr);
    };
    const merge = (a, b) => (a && b ? { exact: [...a.exact, ...b.exact], prefixes: [...a.prefixes, ...b.prefixes] } : null);

    // `[t]` as a hook's dependency list only names the translator.
    const inDependencyList = (identifier) => {
      const list = identifier.parent;
      if (!ts.isArrayLiteralExpression(list) || !ts.isCallExpression(list.parent)) return false;
      const hook = list.parent.expression;
      const name = ts.isIdentifier(hook) ? hook.text : ts.isPropertyAccessExpression(hook) ? hook.name.text : "";
      return HOOKS_WITH_DEPENDENCIES.has(name) && list.parent.arguments.at(-1) === list;
    };

    // Pass 2: calls, escapes and literals.
    (function visit(node) {
      if (ts.isCallExpression(node)) {
        let callee = node.expression;
        if (ts.isPropertyAccessExpression(callee) && ["rich", "raw", "markup", "has"].includes(callee.name.text)) callee = callee.expression;
        if (ts.isIdentifier(callee) && OWN_CATALOG_HELPERS.has(callee.text)) markLiterals(node.arguments[1], serverCallArgs);
        const translator = ts.isIdentifier(callee) ? translatorOf(callee) : null;
        if (translator) {
          const { namespace, server } = translator;
          if (server) {
            if (node.arguments[0]) serverCallArgs.add(node.arguments[0]);
          } else if (namespace === null) {
            unknownNamespace.push(`${relative}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}`);
          } else {
            const resolved = resolveKey(node.arguments[0]);
            markLiterals(node.arguments[0], translatorArgs);
            if (resolved) {
              for (const key of resolved.exact) keepIfNode(join(namespace, key));
              for (const head of resolved.prefixes) {
                const full = join(namespace, head);
                const cut = full.lastIndexOf(".");
                if (cut > 0) keepIfNode(full.slice(0, cut));
                else if (namespace) keepIfNode(namespace);
                else rootDynamicCalls.push(`${relative}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}: ${node.arguments[0].getText().slice(0, 80)}`);
              }
            } else if (namespace) {
              keepIfNode(namespace);
              wholeNamespaces.push(`${namespace} ← ${relative}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}: t(${node.arguments[0]?.getText().slice(0, 60)})`);
            } else {
              rootDynamicCalls.push(`${relative}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}: ${node.arguments[0]?.getText().slice(0, 80)}`);
            }
          }
        }
      }
      // A namespaced client translator used other than by calling it.
      const escaping = ts.isIdentifier(node) ? translatorOf(node) : null;
      if (escaping && !escaping.server) {
        const parent = node.parent;
        const called = (ts.isCallExpression(parent) && parent.expression === node)
          || (ts.isPropertyAccessExpression(parent) && parent.expression === node)
          || (ts.isVariableDeclaration(parent) && parent.name === node)
          || inDependencyList(node);
        if (!called && escaping.namespace) {
          keepIfNode(escaping.namespace);
          wholeNamespaces.push(`${escaping.namespace} ← ${relative}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}: ${parent.getText().slice(0, 60)}`);
        }
      }
      // Rule 3. Never a whole top-level namespace from a bare literal: "einvoice."
      // in error.message.startsWith("einvoice.") or a tableId is not a key read.
      if ((ts.isStringLiteralLike(node) || ts.isTemplateHead(node)) && !serverCallArgs.has(node) && !translatorArgs.has(node)) {
        const value = node.text;
        if (ts.isTemplateHead(node)) {
          const cut = value.lastIndexOf(".");
          if (cut > 0) keepHarvested(value.slice(0, cut));
        } else if (value.length < 200 && /^[A-Za-z][\w-]*(\.[\w-]+)+\.?$/.test(value)) {
          keepHarvested(value);
        }
      }
      ts.forEachChild(node, visit);
    })(source);
  }

  currentFile = null;
  // Rule 4: error-code subtrees ("errors", "orders.errors"…) stay whole; server
  // actions return those codes and the client shows t(result.error).
  for (const node of nodes) if (node === "errors" || node.endsWith(".errors")) kept.add(node);

  // Drop paths already covered by a kept ancestor.
  const sorted = [...kept].sort();
  const minimal = sorted.filter((key) => !sorted.some((other) => other !== key && key.startsWith(`${other}.`)));
  return { keys: minimal, rootDynamicCalls, unknownNamespace, wholeNamespaces, keySources };
}

function render(keys) {
  return `${JSON.stringify(keys, null, 1)}\n`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { keys, rootDynamicCalls, unknownNamespace, wholeNamespaces } = collect();
  if (process.argv.includes("--report")) {
    console.log(`kept paths: ${keys.length}`);
    console.log(`root translator calls with a key read at run time: ${rootDynamicCalls.length}`);
    console.log(rootDynamicCalls.join("\n"));
    console.log(`translators with unknown namespace: ${unknownNamespace.length}`);
    console.log(`namespaces kept whole (key read at run time, or translator passed on): ${wholeNamespaces.length}`);
    console.log(wholeNamespaces.join("\n"));
  }
  if (process.argv.includes("--check")) {
    const current = fs.existsSync(outFile) ? fs.readFileSync(outFile, "utf8") : "";
    if (current !== render(keys)) {
      console.error("client-message-keys.generated.json is out of date: run `bun run i18n:client-keys`.");
      process.exit(1);
    }
  } else if (!process.argv.includes("--report")) {
    fs.writeFileSync(outFile, render(keys));
    console.log(`Wrote ${path.relative(root, outFile)} (${keys.length} paths)`);
  }
}
