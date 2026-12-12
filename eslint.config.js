import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['**/dist/**', '**/node_modules/**', '**/coverage/**', '**/cdk.out/**'] },
  ...tseslint.configs.recommended,
  {
    rules: {
      // Controles de seguridad del proyecto (CLAUDE.md): contenido solo como texto.
      'no-restricted-properties': [
        'error',
        {
          property: 'innerHTML',
          message: 'Usa textContent: el contenido se inserta solo como texto.',
        },
        { property: 'insertAdjacentHTML', message: 'Usa textContent.' },
        { property: 'createFromHTML', message: 'No uses createFromHTML con datos.' },
        { object: 'Math', property: 'random', message: 'Usa el PRNG con semilla (determinismo).' },
      ],
    },
  },
);
