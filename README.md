# NFC MEDICAL ID — MVP foundation

The project includes a responsive frontend prototype and a FastAPI backend foundation (v1.6). Seed records are synthetic; use only synthetic data. NFC interactions are explicitly simulated and do not read a physical card.

## Run
Open `frontend/index.html` for the UI-only local demo. To use the separate API panel, run the backend as described in `backend/README.md`, then serve `frontend/` locally (for example `python3 -m http.server 8765 --directory frontend`) and sign in with a staff account created for that backend. The API panel supports login, token refresh/revoke, hospital-scoped patient search/create, and demographic profile view.

## Structure
- `frontend/` — HTML, CSS, vanilla JavaScript prototype.
- `backend/` — FastAPI API, SQLAlchemy models, staff authentication, role checks, patient endpoints, audit events and PostgreSQL configuration.
- `database/` — PostgreSQL schema draft.
- `security/` — security baseline.
- `docs/` — architecture and FHIR mapping notes.
- `tests/` — Phase 1 manual acceptance checklist.

## Security boundaries
A card is not a bearer credential for a complete medical record. Production access must be authorized server-side for authenticated staff. Offline access is limited to a minimal encrypted emergency profile on an enrolled device, with local audit, expiry and later synchronization. Production deployment requires legal and security review for 152-ФЗ, 323-ФЗ, medical secrecy, data localization and applicable cryptographic controls.

**Current prototype boundary:** the API panel uses real backend authentication for its own login, search, and demographic view; other demo areas are not connected to the API and have no authentication. Their `localStorage` data is unencrypted, browser-local, and unsafe for real or confidential information. Existing browser data is not inspected or automatically cleared. NFC and offline behavior are simulations or design notes only; no physical card, reader, verified protocol, or offline cache is implemented.

## v0.6 — patient laboratory history
The patient card now has a direct “Добавить анализ” action that opens the physician form with the same patient selected. Saved laboratory orders are displayed in grouped history cards in both the patient card and physician workspace. Numeric CBC indicators (HGB, RBC, WBC and PLT) can be plotted as simple trends when at least two dated results exist for the same indicator. Laboratory orders/results are saved in browser localStorage and remain available after refreshing the same browser on the same device. The CBC template and additional templates for biochemistry, urinalysis, coagulation, hormones, immunology and other tests are retained.

**Important prototype limits:** localStorage is not a server database and does not synchronize between devices or users; there is no FastAPI/PostgreSQL persistence, PDF attachment, clinical interpretation engine, validated reference-range engine, role-based access enforcement, audit trail or real patient-data processing. Reference intervals must be copied from the performing laboratory's report and interpreted in the context of age, sex, method and laboratory. The interface does not diagnose disease. Use fictional data only.

## Версия 0.7 — медицинский профиль пациента
- В таблице ОАК и других шаблонах добавлены предварительно заполненные единицы измерения для известных показателей; врач может их изменить. Референсные интервалы остаются вводимыми вручную по бланку конкретной лаборатории.
- В кабинете врача добавлен отдельный блок «Медицинский профиль пациента»: группа крови, резус-фактор, аллергии и хронические заболевания.
- Медицинский профиль привязан к выбранному ID пациента и отображается в его электронной карте.
- Данные профиля сохраняются в LocalStorage вместе с демонстрационными лабораторными исследованиями.
- Это локальный демонстрационный прототип, не предназначенный для реальных медицинских данных. Серверная база данных, авторизация и аудит ещё не подключены.


## Обновление v0.9 — достоверная статистика администрирования

В административной панели удалены фиксированные демонстрационные значения (3 организации, 24 сотрудника, 128 карт, 56 событий). Вместо них отображается «Нет данных» с пояснением, что реестры и серверный аудит ещё не подключены. Статические примеры событий удалены из журнала, чтобы не создавать впечатление реальной активности. Подключение PostgreSQL и серверной аналитики остаётся отдельным следующим этапом.


## Версия 1.0 — история заболеваний
- В кабинете врача добавлена форма внесения перенесённых и текущих заболеваний.
- Запись содержит название, даты диагноза/выздоровления, тип, статус, лечение, медицинскую организацию, источник сведений и комментарий.
- История отображается в карте пациента и в кабинете врача для выбранного пациента.
- Данные демо-версии хранятся в LocalStorage браузера; серверная синхронизация не подключена.
- В черновую схему PostgreSQL добавлена таблица `disease_history`.


## Версия 1.2 — исправления надёжности демо-прототипа
- Добавленные в регистратуре пациенты и изменения их профилей теперь сохраняются в LocalStorage вместе с лабораторными исследованиями, медицинским профилем, историей заболеваний и вакцинацией. Это действует только в том же браузере и на том же устройстве.
- Исправлен черновик PostgreSQL: `vaccine_records.patient_id` теперь UUID и соответствует типу `patients.id`; ранее типы UUID/BIGINT конфликтовали и миграция не могла корректно создать внешний ключ.
- Проверка дат вакцинации и заболеваний остаётся на клиенте; она не заменяет серверную валидацию.
- Это всё ещё локальный UI-прототип: реальный backend, аутентификация, разграничение доступа, серверный аудит, резервное копирование, миграции и интеграция NFC не реализованы. Не использовать реальные медицинские данные.


## Версия 1.3 — первый backend

Добавлена первая рабочая серверная основа: FastAPI, SQLAlchemy, поддержка PostgreSQL и локального SQLite, создание администратора, вход сотрудников, короткоживущий подписанный токен, проверка ролей, регистрация/поиск/просмотр пациентов и журналирование основных событий доступа. Инструкция запуска находится в `backend/README.md`. API-документация после запуска доступна по `/docs`.

## Версия 1.4 — изоляция организаций и безопасное обновление схемы

Backend фильтрует поиск и просмотр пациента по организации сотрудника; межорганизационный просмотр по ID возвращает тот же 404, что и неизвестный ID. Новые записи получают организацию из учётной записи, внешние идентификаторы уникальны внутри организации. Добавлены Alembic-миграции: существующие пациенты сохраняются без автоматического назначения организации и остаются недоступны через API, пока ответственное лицо не сопоставит их корректно. Запуск API больше не выполняет `create_all`.

Добавлены проверки production-конфигурации (непустой сильный секрет, ограниченный срок токена, не SQLite, только HTTPS origins), аудит отказов без паролей/токенов/данных медицинских записей, и безопасные defaults в compose: обязательный пароль БД и loopback-only bind. Backend по-прежнему является прототипом; см. ограничения в `backend/README.md`.

## Версия 1.5 — подключённый API-сценарий

В «Регистратуре» появился отдельный блок для входа в FastAPI, поиска пациентов в организации сотрудника и просмотра демографической карточки через API. Токен хранится только в памяти вкладки, очищается при выходе и не записывается в localStorage. Остальные демонстрационные разделы и медицинские формы остаются несвязанными с API.

## Версия 1.6 — управление записями и учётными сеансами

- Добавлены tenant-scoped create/update/delete операции для демографических записей пациента.
- Администратор может просматривать и создавать сотрудников только внутри своей организации и менять их роль или активность.
- Токены имеют серверную версию отзыва; logout и сброс пароля инвалидируют существующие токены, refresh выдаёт новую короткоживущую сессию.
- Добавлены TOTP MFA setup/enable/disable и демо-сброс пароля с короткоживущим кодом; внешний email/SMS провайдер не интегрирован.
- API-контроль и интерфейс остаются ограниченными синтетическими данными. Настоящая офлайн-синхронизация, NFC-протокол, независимый security-аудит и юридическая проверка не реализованы.
