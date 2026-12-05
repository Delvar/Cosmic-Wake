import globals from 'globals';
import pluginJs from '@eslint/js';
import stylistic from '@stylistic/eslint-plugin';
import typescriptEslint from '@typescript-eslint/eslint-plugin';
import jsdoc from 'eslint-plugin-jsdoc';

const javascriptFiles = ['**/*.js', '**/*.mjs', '**/*.cjs'];

/** @type {import('eslint').Linter.Config[]} */
export default [
    { ignores: ['.kilo/**', 'POC/**'] },
    { ...pluginJs.configs.recommended, files: javascriptFiles },
    { ...jsdoc.configs['flat/recommended'], files: javascriptFiles },
    {
        files: ['src/**/*.js'],
        ignores: ['src/camera/starFieldWorkerWrapper.js'],
        languageOptions: { sourceType: 'module', globals: globals.browser }
    },
    {
        files: ['src/camera/starFieldWorkerWrapper.js'],
        languageOptions: { sourceType: 'module', globals: globals.worker }
    },
    {
        files: ['eslint.config.mjs'],
        languageOptions: { globals: globals.node }
    },
    {
        files: javascriptFiles,
        plugins: {
            '@stylistic': stylistic,
            '@typescript-eslint': typescriptEslint
        },
        rules: {
            '@stylistic/semi': ['error', 'always'],
            'no-var': 'error',
            'no-new-func': 'error',
            'no-unused-expressions': 'error',
            'no-unused-vars': 'off',
            '@typescript-eslint/no-unused-vars': ['error', {
                vars: 'all',
                args: 'after-used',
                ignoreRestSiblings: false,
                varsIgnorePattern: '^_',
                argsIgnorePattern: '^_',
                caughtErrors: 'none'
            }],
            'jsdoc/require-jsdoc': ['warn', {
                publicOnly: true,
                require: {
                    ClassDeclaration: true,
                    FunctionDeclaration: true
                }
            }],
            'jsdoc/valid-types': 'warn'
        }
    }
];
