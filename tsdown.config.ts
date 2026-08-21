/**
 * tsdown 预设：ESM node 半边（带类型声明）+ 浏览器半边（lib/client.js），
 * 后者包上 harness client-plugin loader 的包装器。
 * node 半边不打包 Schemastery/Cordis（Loader 校验 Config 需要自己的实例）；
 * 浏览器半边把平台模块表保持 external（React、Cordis、loader seeds），其余内联。
 */
import type { UserConfig } from 'tsdown'

const PLUGIN_ID = '@dsh-external/dsh-task-planner'

/** dsh web shell 冻结模块表里共享的模块说明符。 */
const PLATFORM_MODULES = [
  'react', 'react/jsx-runtime', 'react-dom', 'react-dom/client', '@deepseek-ai/cordis',
  '@deepseek-ai/dsh-client-ui-slots',
  '@deepseek-ai/dsh-client-web-react',
  '@deepseek-ai/dsh-client-ui-primitives',
  '@deepseek-ai/dsh-client-schema-form',
] as const

/** 从 loader 模块表解析的 external。 */
const CLIENT_EXTERNALS: readonly string[] = [...PLATFORM_MODULES, '@deepseek-ai/dsh-client-runtime/client']

export default [
  {
    entry: { index: 'src/index.ts' },
    outDir: 'lib',
    format: ['esm'],
    platform: 'node',
    target: 'es2024',
    fixedExtension: false,
    dts: true,
    clean: true,
    deps: {
      // Schemastery 保持不打进 bundle（Loader 校验插件 Config 时必须是同一个实例）；
      // zod 同样外部化（与 dsh-storage-domain 共享同一实例）；Cordis 仅作为类型。
      neverBundle: ['@deepseek-ai/schemastery', 'zod', '@deepseek-ai/cordis'],
    },
  },
  {
    // 浏览器 bundle：lib/client.js，由 harness 以 /plugins/<id>/client.js 提供。
    entry: { client: 'src/client/index.tsx' },
    outDir: 'lib',
    format: 'cjs',
    platform: 'browser',
    dts: false,
    clean: false,
    deps: { neverBundle: [...CLIENT_EXTERNALS] },
    define: {
      'process.env.NODE_ENV': JSON.stringify(process.env.NODE_ENV ?? 'production'),
    },
    outputOptions: {
      entryFileNames: 'client.js',
      banner: `window.__ModuleLoader__.load({ id: ${JSON.stringify(PLUGIN_ID)}, factory: (require) => {`,
      footer: `return module.exports; } });`,
      intro: 'var module = { exports: {} }; var exports = module.exports;',
    },
  },
] satisfies UserConfig[]
