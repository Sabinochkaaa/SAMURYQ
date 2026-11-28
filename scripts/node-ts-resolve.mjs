// Импорты в проекте пишутся без расширения, как требует Lé.codes ('./pack').
// Node сам их не находит, поэтому для тестов и скриптов подставляем '.ts'.
// Подключается флагом: node --import ./scripts/node-ts-resolve.mjs …
import { registerHooks } from 'node:module';

const RELATIVE = /^\.\.?\//;
const HAS_EXT = /\.(?:[cm]?[jt]s|json)$/;

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (RELATIVE.test(specifier) && !HAS_EXT.test(specifier)) {
      try {
        return nextResolve(specifier + '.ts', context);
      } catch {
        // не .ts-файл — пусть Node решает сам
      }
    }
    return nextResolve(specifier, context);
  },
});
