// Единая серверная функция Vercel для безопасных запросов к TMDB API
const TMDB_BASE_URL = 'https://api.themoviedb.org/3';

function getTmdbKey() {
  return (process.env.TMDB_API_KEY || process.env.TMDB_READ_TOKEN || '').trim();
}

function parsePage(raw) {
  const page = Number.parseInt(String(raw ?? '1'), 10);
  return Number.isFinite(page) && page >= 1 && page <= 500 ? String(page) : '1';
}

module.exports = async function handler(req, res) {
  const apiKey = getTmdbKey();
  if (!apiKey) {
    res.status(503).json({
      error: 'TMDB_API_KEY_MISSING',
      message: 'Ключ TMDB API не настроен на сервере. Добавьте TMDB_API_KEY в переменные окружения.',
    });
    return;
  }

  const type = String(req.query?.type || 'popular');
  let endpoint = '/movie/popular';
  const params = {
    language: 'ru-RU',
    include_adult: 'false',
  };

  // Выбираем нужный метод TMDB в зависимости от параметра type
  if (type === 'now_playing') {
    endpoint = '/movie/now_playing';
    params.page = parsePage(req.query?.page);
  } else if (type === 'search') {
    const query = typeof req.query?.query === 'string' ? req.query.query.trim() : '';
    if (!query) {
      res.status(400).json({ error: 'EMPTY_QUERY', message: 'Введите название фильма для поиска.' });
      return;
    }
    endpoint = '/search/movie';
    params.query = query.slice(0, 120);
    params.page = parsePage(req.query?.page);
  } else if (type === 'details') {
    const rawId = String(req.query?.id || '');
    if (!/^\d{1,10}$/.test(rawId)) {
      res.status(400).json({ error: 'INVALID_MOVIE_ID', message: 'Некорректный ID фильма.' });
      return;
    }
    endpoint = `/movie/${rawId}`;
  } else {
    params.page = parsePage(req.query?.page);
  }

  const url = new URL(`${TMDB_BASE_URL}${endpoint}`);
  Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, value));

  const headers = { Accept: 'application/json' };
  if (apiKey.startsWith('eyJ')) {
    headers.Authorization = `Bearer ${apiKey}`;
  } else {
    url.searchParams.set('api_key', apiKey);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);

  try {
    const response = await fetch(url.toString(), { headers, signal: controller.signal });
    const data = await response.json().catch(() => null);

    if (!response.ok) {
      res.status(response.status).json({
        error: 'TMDB_API_ERROR',
        message: (data && data.status_message) || 'Ошибка при получении данных от TMDB.',
      });
      return;
    }

    res.status(200).json(data);
  } catch (error) {
    const isTimeout = error && error.name === 'AbortError';
    res.status(502).json({
      error: isTimeout ? 'TMDB_TIMEOUT' : 'TMDB_NETWORK_ERROR',
      message: isTimeout
        ? 'Превышено время ожидания ответа от TMDB.'
        : 'Не удалось подключиться к серверу TMDB.',
    });
  } finally {
    clearTimeout(timeout);
  }
};
