// commitlint.config.mjs

const ticketPrefix = /^\[US-\d+\] /;

export default {
  extends: ['@commitlint/config-conventional'],
  defaultIgnores: false,
  parserPreset: {
    parserOpts: {
      headerPattern: /^(?:\[US-\d+\] )?(\w+)(?:\(([^()]+)\))?!?: (.*)$/,
      breakingHeaderPattern: /^(?:\[US-\d+\] )?(\w+)(?:\(([^()]+)\))?!: (.*)$/,
      headerCorrespondence: ['type', 'scope', 'subject'],
    },
  },
  plugins: [
    {
      rules: {
        'scope-or-ticket': ({ header, scope }) => [
          Boolean(scope) || ticketPrefix.test(header ?? ''),
          'include a kebab-case scope or a [US-123] ticket prefix',
        ],
      },
    },
  ],
  rules: {
    'type-enum': [
      2,
      'always',
      [
        'feat',
        'fix',
        'docs',
        'style',
        'refactor',
        'perf',
        'test',
        'build',
        'ci',
        'chore',
        'revert',
      ],
    ],
    'type-empty': [2, 'never'],
    'type-case': [2, 'always', 'lower-case'],
    'scope-or-ticket': [2, 'always'],
    'scope-case': [2, 'always', 'kebab-case'],
    'subject-empty': [2, 'never'],
    'subject-full-stop': [2, 'never', '.'],
    'header-max-length': [2, 'always', 100],
    'body-leading-blank': [2, 'always'],
    'footer-leading-blank': [2, 'always'],
  },
};
