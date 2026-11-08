// Local ESLint rules for Phase 2 B1 Stage 3 (finding R-4). No dependency; loaded by eslint.config.mjs.
// Patterns arrive through rule options, so this file contains no restricted string itself.
//
// What these rules can see: string values that are fully known when the file is read, meaning literals,
// templates whose parts are all known, `+` concatenation, `[...].join(...)`, `'a'.concat(...)` and `const`
// variables initialised with such values in the same file. What they cannot see (documented limits):
// values built at run time (function results, loops, imported constants, values from other files, JSON,
// environment data), property access through computed objects, `eval`/`new Function`, and code that is
// not linted (tests/, legacy/, generated output).

const MAX_DEPTH = 8;

/** Returns the string value of `node` if it is known when the file is read, otherwise null. */
export function staticString(node, context, depth = 0) {
  if (!node || depth > MAX_DEPTH) return null;
  switch (node.type) {
    case 'Literal':
      if (typeof node.value === 'string') return node.value;
      if (typeof node.value === 'number' || typeof node.value === 'boolean')
        return String(node.value);
      return null;
    case 'TemplateLiteral': {
      let out = '';
      for (let i = 0; i < node.quasis.length; i++) {
        const cooked = node.quasis[i].value.cooked;
        if (cooked == null) return null;
        out += cooked;
        if (i < node.expressions.length) {
          const v = staticString(node.expressions[i], context, depth + 1);
          if (v === null) return null;
          out += v;
        }
      }
      return out;
    }
    case 'BinaryExpression': {
      if (node.operator !== '+') return null;
      const l = staticString(node.left, context, depth + 1);
      const r = l === null ? null : staticString(node.right, context, depth + 1);
      return l === null || r === null ? null : l + r;
    }
    case 'CallExpression': {
      const callee = node.callee;
      if (
        callee.type !== 'MemberExpression' ||
        callee.computed ||
        callee.property.type !== 'Identifier'
      )
        return null;
      if (node.arguments.some((a) => a.type === 'SpreadElement')) return null;
      if (callee.property.name === 'join' && callee.object.type === 'ArrayExpression') {
        const parts = [];
        for (const el of callee.object.elements) {
          if (!el || el.type === 'SpreadElement') return null;
          const v = staticString(el, context, depth + 1);
          if (v === null) return null;
          parts.push(v);
        }
        if (node.arguments.length > 1) return null;
        const sep = node.arguments.length
          ? staticString(node.arguments[0], context, depth + 1)
          : ',';
        return sep === null ? null : parts.join(sep);
      }
      if (callee.property.name === 'concat') {
        const base = staticString(callee.object, context, depth + 1);
        if (base === null) return null;
        let out = base;
        for (const a of node.arguments) {
          const v = staticString(a, context, depth + 1);
          if (v === null) return null;
          out += v;
        }
        return out;
      }
      return null;
    }
    case 'Identifier': {
      if (!context) return null;
      const variable = findVariable(context, node);
      if (!variable || variable.defs.length !== 1) return null;
      const def = variable.defs[0];
      if (
        def.type !== 'Variable' ||
        def.parent.kind !== 'const' ||
        def.node.id.type !== 'Identifier'
      )
        return null;
      return staticString(def.node.init, context, depth + 1);
    }
    default:
      return null;
  }
}

function findVariable(context, node) {
  let scope = context.sourceCode.getScope(node);
  while (scope) {
    const v = scope.set.get(node.name);
    if (v) return v;
    scope = scope.upper;
  }
  return null;
}

const COMPOSITE = new Set(['TemplateLiteral', 'BinaryExpression', 'CallExpression']);
const toRegExps = (list) => (list || []).map((p) => new RegExp(p.source, p.flags || ''));

/** Flags composite string expressions whose combined value matches a restricted pattern. */
const noRestrictedStaticString = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Restricted text assembled from known parts (concatenation, join, templates, const variables).',
    },
    schema: [
      {
        type: 'object',
        properties: { patterns: { type: 'array' }, message: { type: 'string' } },
        additionalProperties: false,
      },
    ],
  },
  create(context) {
    const opts = context.options[0] || {};
    const res = toRegExps(opts.patterns);
    const message = opts.message || 'Restricted text.';
    const check = (node) => {
      if (node.type === 'TemplateLiteral' && node.expressions.length === 0) return; // plain text: core rule covers it
      const value = staticString(node, context);
      if (value === null || !res.some((re) => re.test(value))) return;
      // Report only the outermost known expression.
      const parent = node.parent;
      if (parent && COMPOSITE.has(parent.type) && staticString(parent, context) !== null) return;
      context.report({ node, message });
    };
    return { TemplateLiteral: check, BinaryExpression: check, CallExpression: check };
  },
};

function moduleSource(node) {
  if (node.type === 'ImportExpression') return node.source;
  if (
    node.type === 'CallExpression' &&
    node.callee.type === 'Identifier' &&
    node.callee.name === 'require'
  )
    return node.arguments[0] || null;
  return node.source || null; // ImportDeclaration, ExportNamedDeclaration, ExportAllDeclaration
}

/** Flags restricted module specifiers in static imports, re-exports, dynamic import() and require(). */
const noRestrictedModule = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Restricted modules, including dynamic import() and require(); optionally requires known specifiers.',
    },
    schema: [
      {
        type: 'object',
        properties: { groups: { type: 'array' }, requireStatic: { type: 'boolean' } },
        additionalProperties: false,
      },
    ],
  },
  create(context) {
    const opts = context.options[0] || {};
    const groups = (opts.groups || []).map((g) => ({
      res: toRegExps(g.patterns),
      message: g.message,
    }));
    const check = (node) => {
      const src = moduleSource(node);
      if (!src) return;
      const value = staticString(src, context);
      if (value === null) {
        if (opts.requireStatic && node.type !== 'ImportDeclaration')
          context.report({
            node,
            message:
              'Module specifier is not known when the file is read, so it cannot be checked. Application code must use a fixed specifier.',
          });
        return;
      }
      const spec = value.replace(/\\/g, '/');
      for (const g of groups) {
        if (g.res.some((re) => re.test(spec))) {
          context.report({ node, message: g.message });
          return;
        }
      }
    };
    return {
      ImportDeclaration: check,
      ExportNamedDeclaration: check,
      ExportAllDeclaration: check,
      ImportExpression: check,
      CallExpression(node) {
        if (node.callee.type === 'Identifier' && node.callee.name === 'require') check(node);
      },
    };
  },
};

const PROCESS_MODULES = new Set(['process', 'node:process']);
const GLOBAL_OBJECTS = new Set(['globalThis', 'global', 'window', 'self']);
const propName = (m) =>
  !m.computed && m.property.type === 'Identifier'
    ? m.property.name
    : m.computed && m.property.type === 'Literal'
      ? String(m.property.value)
      : null;

/** Application code may read only `process.env.NAME` or `process.env['NAME']` with a known name. */
const noDynamicEnv = {
  meta: {
    type: 'problem',
    docs: { description: 'Prohibits dynamic and bulk access to process.env in application code.' },
    schema: [],
  },
  create(context) {
    const report = (node, what) =>
      context.report({
        node,
        message: `${what} Application code may read only process.env.NAME with a fixed name (Stage 3 Decision 3).`,
      });
    return {
      MemberExpression(node) {
        if (
          node.object.type === 'Identifier' &&
          node.object.name === 'process' &&
          propName(node) === 'env'
        ) {
          const p = node.parent;
          if (p.type === 'MemberExpression' && p.object === node) {
            if (!p.computed || staticString(p.property, context) !== null) return;
            return report(p, 'Computed process.env name.');
          }
          if (p.type === 'ChainExpression' || (p.type === 'MemberExpression' && p.optional))
            return report(node, 'process.env used through optional chaining.');
          return report(
            node,
            'process.env used as a whole (spread, copied, passed, iterated or destructured).',
          );
        }
        if (
          node.object.type === 'Identifier' &&
          GLOBAL_OBJECTS.has(node.object.name) &&
          propName(node) === 'process'
        )
          report(node, 'process reached through a global object.');
      },
      Identifier(node) {
        if (node.name !== 'process') return;
        const p = node.parent;
        if (p.type === 'MemberExpression' && p.object === node) return;
        if (p.type === 'MemberExpression' && p.property === node && !p.computed) return;
        if (
          (p.type === 'Property' ||
            p.type === 'MethodDefinition' ||
            p.type === 'PropertyDefinition') &&
          p.key === node &&
          !p.computed &&
          !p.shorthand
        )
          return;
        if (
          p.type === 'ImportSpecifier' ||
          p.type === 'ImportDefaultSpecifier' ||
          p.type === 'ImportNamespaceSpecifier' ||
          p.type === 'ExportSpecifier'
        )
          return;
        if (p.type.startsWith('TS')) return;
        report(node, 'process used as a value (aliased, passed or destructured).');
      },
      ImportDeclaration(node) {
        if (PROCESS_MODULES.has(node.source.value))
          report(node, `Importing '${node.source.value}'.`);
      },
      ImportExpression(node) {
        const v = staticString(node.source, context);
        if (v !== null && PROCESS_MODULES.has(v)) report(node, `Importing '${v}'.`);
      },
      CallExpression(node) {
        if (
          node.callee.type !== 'Identifier' ||
          node.callee.name !== 'require' ||
          !node.arguments[0]
        )
          return;
        const v = staticString(node.arguments[0], context);
        if (v !== null && PROCESS_MODULES.has(v)) report(node, `Requiring '${v}'.`);
      },
    };
  },
};

const plugin = {
  meta: { name: 'ceempod', version: '0.0.0' },
  rules: {
    'no-restricted-static-string': noRestrictedStaticString,
    'no-restricted-module': noRestrictedModule,
    'no-dynamic-env': noDynamicEnv,
  },
};

export default plugin;
