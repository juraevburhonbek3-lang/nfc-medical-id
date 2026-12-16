const apiLoginForm = document.getElementById('apiLoginForm');
const apiSearchForm = document.getElementById('apiSearchForm');
const apiSearchControls = document.getElementById('apiSearchControls');
const apiResults = document.getElementById('apiResults');
const apiPatientDetail = document.getElementById('apiPatientDetail');
const apiAuthStatus = document.getElementById('apiAuthStatus');
const apiState = document.getElementById('apiState');
let apiSearchRequestVersion = 0;
let apiViewRequestVersion = 0;

function apiUrl(path) {
    const base = new URL(API_BASE_URL);
    const loopbackHosts = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);
    if (base.protocol !== 'https:' && !loopbackHosts.has(base.hostname)) {
        throw new Error('Для удалённого API требуется HTTPS.');
    }
    if (location.protocol === 'https:' && base.protocol !== 'https:') {
        throw new Error('Страница по HTTPS не может отправлять учётные данные в API по HTTP.');
    }
    return new URL(path, `${base.href.replace(/\/$/, '')}/`).href;
}

function setApiState(message, connected = false) {
    apiState.textContent = message;
    apiState.className = connected ? 'pill green' : 'pill blue-pill';
}

function setApiMessage(container, message, className = 'empty-data') {
    container.replaceChildren();
    const text = document.createElement('p');
    text.className = className;
    text.textContent = message;
    container.append(text);
}

function clearApiSession(message = '') {
    apiSessionVersion += 1;
    apiSearchRequestVersion += 1;
    apiViewRequestVersion += 1;
    apiToken = null;
    apiTokenExpiresAt = 0;
    apiSearchControls.disabled = true;
    document.getElementById('apiCreateControls').disabled = true;
    document.getElementById('apiRefreshButton').disabled = true;
    document.getElementById('apiLogoutButton').disabled = true;
    setApiState('Сеанс не активен');
    setApiMessage(apiResults, 'Войдите через API, чтобы искать пациентов.');
    setApiMessage(apiPatientDetail, 'Выберите результат, чтобы загрузить профиль с сервера.');
    if (message) apiAuthStatus.textContent = message;
}

function apiErrorMessage(error) {
    if (error instanceof TypeError) {
        return 'Не удалось связаться с API. Проверьте запуск backend и адрес в настройках.';
    }
    return error instanceof Error ? error.message : 'Не удалось выполнить запрос к API.';
}

async function readApiResponse(response) {
    try {
        return await response.json();
    } catch {
        throw new Error('Backend вернул ответ в неподдерживаемом формате.');
    }
}

async function verifyBackendTarget() {
    const response = await fetch(apiUrl('/health'), {
        cache: 'no-store',
        credentials: 'omit',
        redirect: 'error',
    });
    const health = await readApiResponse(response);
    if (!response.ok || health.service !== 'nfc-medical-id-api') {
        throw new Error('По указанному адресу не подтверждён NFC MEDICAL ID API; пароль не отправлен.');
    }
}

async function requestApi(path) {
    if (!apiToken || Date.now() >= apiTokenExpiresAt) {
        clearApiSession('Сеанс истёк. Войдите снова.');
        throw new Error('Сеанс истёк. Войдите снова.');
    }

    const requestVersion = apiSessionVersion;
    const response = await fetch(apiUrl(path), {
        headers: { Authorization: `Bearer ${apiToken}` },
        cache: 'no-store',
        credentials: 'omit',
        redirect: 'error',
    });
    const data = await readApiResponse(response);
    if (requestVersion !== apiSessionVersion) {
        throw new Error('Сеанс закрыт. Войдите снова.');
    }
    if (response.status === 401) {
        clearApiSession('Сеанс недействителен. Войдите снова.');
        throw new Error('Сеанс недействителен. Войдите снова.');
    }
    if (!response.ok) {
        throw new Error(typeof data.detail === 'string' ? data.detail : `Ошибка API (${response.status}).`);
    }
    return data;
}

function renderApiPatient(patient) {
    apiPatientDetail.replaceChildren();
    apiPatientDetail.className = 'api-patient-detail';
    const heading = document.createElement('h3');
    heading.textContent = 'Профиль из backend';
    apiPatientDetail.append(heading);

    const fields = [
        ['ID записи', patient.id],
        ['Фамилия', patient.family_name],
        ['Имя', patient.given_name],
        ['Отчество', patient.middle_name || 'Не указано'],
        ['Дата рождения', patient.birth_date || 'Не указана'],
        ['Пол', patient.sex || 'Не указан'],
    ];
    const list = document.createElement('dl');
    list.className = 'api-profile-fields';
    for (const [label, value] of fields) {
        const row = document.createElement('div');
        const term = document.createElement('dt');
        const description = document.createElement('dd');
        term.textContent = label;
        description.textContent = value;
        row.append(term, description);
        list.append(row);
    }
    apiPatientDetail.append(list);
}

async function openApiPatient(patientId, button) {
    const requestVersion = ++apiViewRequestVersion;
    button.disabled = true;
    setApiMessage(apiPatientDetail, 'Загружаем карточку из backend…');
    try {
        const patient = await requestApi(`/api/v1/patients/${encodeURIComponent(patientId)}`);
        if (requestVersion !== apiViewRequestVersion) return;
        renderApiPatient(patient);
    } catch (error) {
        setApiMessage(apiPatientDetail, apiErrorMessage(error), 'api-error');
    } finally {
        button.disabled = false;
    }
}

function renderApiPatients(patients) {
    apiResults.replaceChildren();
    apiResults.className = 'api-results';
    if (!patients.length) {
        setApiMessage(apiResults, 'В вашей организации совпадений нет.');
        return;
    }

    const heading = document.createElement('p');
    heading.className = 'api-result-count';
    heading.textContent = `Найдено записей: ${patients.length}`;
    apiResults.append(heading);

    for (const patient of patients) {
        const item = document.createElement('article');
        item.className = 'api-patient-result';
        const identity = document.createElement('div');
        const name = document.createElement('b');
        const id = document.createElement('small');
        const open = document.createElement('button');
        name.textContent = `${patient.family_name} ${patient.given_name}${patient.middle_name ? ` ${patient.middle_name}` : ''}`;
        id.textContent = `ID: ${patient.id}`;
        open.type = 'button';
        open.className = 'btn secondary';
        open.textContent = 'Открыть профиль';
        open.addEventListener('click', () => openApiPatient(patient.id, open));
        identity.append(name, id);
        item.append(identity, open);
        apiResults.append(item);
    }
}

apiLoginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const login = document.getElementById('apiLogin').value.trim();
    const passwordInput = document.getElementById('apiPassword');
    const loginButton = document.getElementById('apiLoginButton');
    loginButton.disabled = true;
    apiAuthStatus.textContent = 'Проверяем учётную запись в backend…';
    setApiState('Подключение…');

    try {
        await verifyBackendTarget();
        const response = await fetch(apiUrl('/api/v1/auth/login'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ login, password: passwordInput.value }),
            cache: 'no-store',
            credentials: 'omit',
            redirect: 'error',
        });
        const tokenData = await readApiResponse(response);
        if (!response.ok) {
            throw new Error(typeof tokenData.detail === 'string' ? tokenData.detail : `Ошибка входа (${response.status}).`);
        }
        if (typeof tokenData.access_token !== 'string' || !Number.isInteger(tokenData.expires_in) || tokenData.expires_in < 1) {
            throw new Error('Backend вернул некорректные данные сеанса.');
        }

        apiToken = tokenData.access_token;
        apiTokenExpiresAt = Date.now() + tokenData.expires_in * 1000;
        apiSessionVersion += 1;
        const staff = await requestApi('/api/v1/auth/me');
        apiSearchControls.disabled = false;
        document.getElementById('apiCreateControls').disabled = false;
        document.getElementById('apiRefreshButton').disabled = false;
        document.getElementById('apiLogoutButton').disabled = false;
        apiAuthStatus.textContent = `Вход выполнен: ${staff.login} · роль ${staff.role}. Токен действует до закрытия страницы или истечения срока.`;
        setApiState('Backend подключён', true);
        setApiMessage(apiResults, 'Введите имя или фамилию для поиска в своей организации.');
        setApiMessage(apiPatientDetail, 'Выберите результат, чтобы загрузить профиль с сервера.');
    } catch (error) {
        clearApiSession(apiErrorMessage(error));
        setApiState('Вход не выполнен');
    } finally {
        passwordInput.value = '';
        loginButton.disabled = false;
    }
});

apiSearchForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const query = document.getElementById('apiQuery').value.trim();
    const button = document.getElementById('apiSearchButton');
    const requestVersion = ++apiSearchRequestVersion;
    apiViewRequestVersion += 1;
    button.disabled = true;
    setApiMessage(apiResults, 'Ищем в пределах вашей организации…');
    try {
        const queryString = new URLSearchParams({ q: query });
        const patients = await requestApi(`/api/v1/patients?${queryString}`);
        if (requestVersion !== apiSearchRequestVersion) return;
        renderApiPatients(patients);
        setApiMessage(apiPatientDetail, 'Выберите результат, чтобы загрузить профиль с сервера.');
    } catch (error) {
        setApiMessage(apiResults, apiErrorMessage(error), 'api-error');
    } finally {
        button.disabled = false;
    }
});

document.getElementById('apiRefreshButton').addEventListener('click', async () => {
    const button = document.getElementById('apiRefreshButton');
    button.disabled = true;
    try {
        const response = await fetch(apiUrl('/api/v1/auth/refresh'), {
            method: 'POST',
            headers: { Authorization: `Bearer ${apiToken}` },
            cache: 'no-store',
            credentials: 'omit',
            redirect: 'error',
        });
        const data = await readApiResponse(response);
        if (!response.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'Не удалось продлить сеанс.');
        apiToken = data.access_token;
        apiTokenExpiresAt = Date.now() + data.expires_in * 1000;
        apiAuthStatus.textContent = 'Сеанс продлён сервером на новый срок доступа.';
    } catch (error) {
        clearApiSession(apiErrorMessage(error));
    } finally {
        if (apiToken) button.disabled = false;
    }
});

document.getElementById('apiCreateForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const status = document.getElementById('apiCreateStatus');
    status.textContent = 'Создаём синтетическую запись…';
    try {
        const response = await fetch(apiUrl('/api/v1/patients'), {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${apiToken}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                family_name: document.getElementById('apiCreateFamily').value.trim(),
                given_name: document.getElementById('apiCreateGiven').value.trim(),
            }),
            cache: 'no-store',
            credentials: 'omit',
            redirect: 'error',
        });
        const patient = await readApiResponse(response);
        if (!response.ok) throw new Error(typeof patient.detail === 'string' ? patient.detail : 'Не удалось создать запись.');
        status.textContent = `Создана запись в своей организации: ${patient.family_name} ${patient.given_name}.`;
        document.getElementById('apiCreateForm').reset();
    } catch (error) {
        status.textContent = apiErrorMessage(error);
    }
});

document.getElementById('apiLogoutButton').addEventListener('click', async () => {
    const token = apiToken;
    clearApiSession('Выходим: токен удаляется из вкладки…');
    if (token) {
        try {
            await fetch(apiUrl('/api/v1/auth/logout'), {
                method: 'POST',
                headers: { Authorization: `Bearer ${token}` },
                cache: 'no-store',
                credentials: 'omit',
                redirect: 'error',
            });
            apiAuthStatus.textContent = 'Вы вышли. Токен отозван на backend и удалён из памяти вкладки.';
        } catch {
            apiAuthStatus.textContent = 'Токен удалён из вкладки, но backend мог быть недоступен.';
        }
    }
    apiLoginForm.reset();
    apiSearchForm.reset();
    document.getElementById('apiCreateForm').reset();
});
