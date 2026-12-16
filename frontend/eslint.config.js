import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  reactHooks.configs.flat.recommended,
  {
    // As telas só usam componentes de src/ui: é isso que permite trocar o design system sem mexer nelas.
    files: ['src/pages/**/*.tsx', 'src/App.tsx'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'JSXAttribute[name.name=/^(className|style)$/]',
          message: 'Telas não definem aparência. Use ou crie um componente em src/ui.',
        },
      ],
    },
  },
);
