# «will fit» — приложение команды на Lé.codes

Снимок проекта Lé.codes **zz0x8nqg** («will fit»): дизайн команды и наши экраны по промптам Сабрины.

- Опубликовано: https://zz0x8nqg.le.codes · QR: https://le.codes/qr/zz0x8nqg
- `main.ts` — точка входа: связывает экраны, расчёт, ИИ, 3D-сцену и историю.
- `views/` — экраны (ввод, проверка, результат, история) с примерами для доски «Экраны».
- `ui/`, `content/` — токены, кит, i18n RU/EN, единицы см/кг ↔ in/lb.
- `src/core`, `src/ai`, `app/history.ts`, `app/packScene.ts`, `vlezet.server.ts` — копии из корня репозитория (ветка core-ai). Меняете логику — меняйте в корне и копируйте сюда.
- `tests/willfit.flow.json` — полный flow-тест.

Работа с проектом (из этой папки):

```bash
npx lecodes-cli link zz0x8nqg
npx lecodes-cli test tests/willfit.flow.json
npx lecodes-cli push
```

Папка исключена из бандла корневого проекта SAMURYQ (`.lecodesignore`, `tsconfig.json`).
