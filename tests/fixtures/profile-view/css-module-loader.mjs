import { registerHooks } from 'node:module';

registerHooks({
  load(url, context, nextLoad) {
    if (url.endsWith('.module.css')) {
      return {
        format: context.format === 'module' ? 'module' : 'commonjs',
        shortCircuit: true,
        source:
          context.format === 'module'
            ? 'export default new Proxy({}, { get: (_, prop) => String(prop) });'
            : 'const proxy = new Proxy({}, { get: (_, prop) => String(prop) }); module.exports = { __esModule: true, default: proxy };',
      };
    }
    return nextLoad(url, context);
  },
});
