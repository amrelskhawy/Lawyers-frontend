import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const frontend = fileURLToPath(new URL('../', import.meta.url));
const backend = path.resolve(frontend, '../backend/src');
const keys = new Map();
const codePattern = /^[A-Z][A-Z0-9_]*$/;

function files(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const name = path.join(directory, entry.name);
    return entry.isDirectory() ? files(name) : [name];
  }).filter(name => name.endsWith('.ts') && !/\.(test|spec)\.ts$/.test(name));
}

// Read response expressions rather than every uppercase string: roles, enums,
// activity actions and internal event names are not API message keys.
for (const filename of files(backend)) {
  const source = ts.createSourceFile(filename, fs.readFileSync(filename, 'utf8'), ts.ScriptTarget.Latest, true);
  const declarations = new Map();
  function index(node) {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      declarations.set(node.name.text, node.initializer);
    }
    ts.forEachChild(node, index);
  }
  index(source);

  function collect(expression, visited = new Set()) {
    if (!expression || visited.has(expression)) return;
    visited.add(expression);
    if (ts.isStringLiteralLike(expression) && codePattern.test(expression.text)) {
      const line = source.getLineAndCharacterOfPosition(expression.getStart()).line + 1;
      keys.set(expression.text, `${path.relative(frontend, filename)}:${line}`);
    } else if (ts.isConditionalExpression(expression)) {
      collect(expression.whenTrue, visited);
      collect(expression.whenFalse, visited);
    } else if (ts.isIdentifier(expression)) {
      collect(declarations.get(expression.text), visited);
    } else if (ts.isElementAccessExpression(expression)) {
      collect(expression.expression, visited);
    } else if (ts.isObjectLiteralExpression(expression)) {
      for (const property of expression.properties) {
        if (ts.isPropertyAssignment(property)) collect(property.initializer, visited);
      }
    } else if (ts.isParenthesizedExpression(expression) || ts.isAsExpression(expression)) {
      collect(expression.expression, visited);
    } else if (ts.isBinaryExpression(expression)) {
      collect(expression.left, visited);
      collect(expression.right, visited);
    }
  }

  function visit(node) {
    if (ts.isNewExpression(node) && node.expression.getText(source) === 'AppResponse') {
      collect(node.arguments?.[1]);
    } else if (ts.isPropertyAssignment(node) && node.name.getText(source).replace(/['"]/g, '') === 'message') {
      // Service-returned messages are forwarded by controllers as result.message.
      collect(node.initializer);
    } else if (ts.isVariableDeclaration(node) && /message/i.test(node.name.getText(source))) {
      collect(node.initializer);
    } else if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken && node.left.getText(source) === 'message') {
      // Error middleware maps library errors to public response keys.
      collect(node.right);
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
}

const catalogs = Object.fromEntries(['ar', 'en'].map(locale => [locale,
  JSON.parse(fs.readFileSync(path.join(frontend, `public/assets/i18n/${locale}.json`), 'utf8')).API_MESSAGES,
]));
const required = new Set([...keys.keys(), ...Object.keys(catalogs.ar), ...Object.keys(catalogs.en)]);
const failures = [];
for (const locale of ['ar', 'en']) {
  for (const key of [...required].sort()) {
    const value = catalogs[locale][key];
    if (typeof value !== 'string' || !value.trim() || (keys.has(key) && value === key)) {
      failures.push(`${locale}: API_MESSAGES.${key}${keys.has(key) ? ` (${keys.get(key)})` : ''}`);
    }
  }
}
if (failures.length) {
  console.error(`Missing or empty API translations:\n${failures.join('\n')}`);
  process.exitCode = 1;
} else {
  console.log(`Verified ${keys.size} backend response keys in Arabic and English (${required.size} API_MESSAGES entries per locale).`);
}
