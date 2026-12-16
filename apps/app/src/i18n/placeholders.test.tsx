import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { HashRouter } from 'react-router-dom';
import { ptBR } from './locales/pt-BR';
import { EmojiPicker } from '@/features/creator/components/EmojiPicker';
import { CreatePackSheet } from '@/features/packs/create/CreatePackSheet';

function collectKeysWithPlaceholders(
  obj: Record<string, unknown>,
  prefix = '',
  out = new Map<string, string[]>(),
): Map<string, string[]> {
  for (const [key, value] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') {
      const matches = Array.from(value.matchAll(/\{(\w+)\}/g)).map((m) => m[1]!);
      if (matches.length > 0) {
        out.set(full, matches);
      }
    } else if (value && typeof value === 'object') {
      collectKeysWithPlaceholders(value as Record<string, unknown>, full, out);
    }
  }
  return out;
}

function listSourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      listSourceFiles(full, out);
    } else if (
      /\.(ts|tsx)$/.test(entry.name) &&
      !/\.test\.(ts|tsx)$/.test(entry.name)
    ) {
      out.push(full);
    }
  }
  return out;
}

describe('placeholders de i18n ({...})', () => {
  it('nenhuma chamada estática de t("chave") omite parâmetros quando a tradução contém {placeholder}', () => {
    const srcDir = path.resolve(__dirname, '..');
    const placeholderKeys = collectKeysWithPlaceholders(ptBR as unknown as Record<string, unknown>);
    const files = listSourceFiles(srcDir);
    const violations: string[] = [];

    // Captura t('chave') sem segundo argumento (fechando direto com ')')
    const callWithoutParams = /\bt\(\s*['"]([a-zA-Z0-9_.]+)['"]\s*\)/g;

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      for (const match of content.matchAll(callWithoutParams)) {
        const key = match[1]!;
        const expectedParams = placeholderKeys.get(key);
        if (expectedParams && expectedParams.length > 0) {
          const rel = path.relative(srcDir, file);
          violations.push(`${rel}: t('${key}') faltando {${expectedParams.join(', ')}}`);
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it('componentes de criação não renderizam placeholders literais como "{max}"', () => {
    const emojiView = render(
      <EmojiPicker selected={['🔊']} onChange={() => undefined} />,
    );
    expect(emojiView.container.textContent).not.toContain('{');

    const packView = render(
      <HashRouter>
        <CreatePackSheet open={true} onClose={() => undefined} />
      </HashRouter>,
    );
    expect(packView.container.textContent).not.toContain('{');
  });
});
