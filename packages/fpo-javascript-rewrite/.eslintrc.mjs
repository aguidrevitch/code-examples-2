import baseConfig from '../../.eslintrc.mjs';

export default [
    // Glob patterns for files and directories to be ignored.
    {
        ignores: [
            'test/wp-meteor/static-server/**/*.js',
            'test/lazyload/static-server/**/*.js',
            'test/javascript-rewrite/static-server/**/*.js',
        ],
    },
    ...baseConfig,
];
