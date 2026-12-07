// Серверная функция Vercel для безопасного проксирования запросов к TMDB API
const TMDB_BASE_URL = 'https://api.themoviedb.org/3';

function parsePage(raw) {
  const page = Number.parseInt(String(raw || '1'), 10);
  return page >= 1 && page <= 500 ? String(page) : '1';
}

module.exports = async function handler(req, res) {
  const apiKey = (process.env.TMDB_API_KEY || process.env.TMDB_READ_TOKEN || '').trim();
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

  // Определяем нужный эндпоинт TMDB
  if (type === 'now_playing') {
    endpoint = '/movie/now_playing';
    params.page = parsePage(req.query?.page);
  } else if (type === 'search') {
    const query = String(req.query?.query || '').trim();
    if (!query) {
      res.status(400).json({ error: 'EMPTY_QUERY', message: 'Введите название фильма для поиска.' });
      return;
    }
    endpoint = '/search/movie';
    params.query = query.slice(0, 120);
    params.page = parsePage(req.query?.page);
  } else if (type === 'details') {
    const id = String(req.query?.id || '');
    if (!/^\d{1,10}$/.test(id)) {
      res.status(400).json({ error: 'INVALID_MOVIE_ID', message: 'Некорректный ID фильма.' });
      return;
    }
    endpoint = `/movie/${id}`;
  } else {
    params.page = parsePage(req.query?.page);
  }

  const url = new URL(`${TMDB_BASE_URL}${endpoint}`);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }

  const headers = { Accept: 'application/json' };
  if (apiKey.startsWith('eyJ')) {
    headers.Authorization = `Bearer ${apiKey}`;
  } else {
    url.searchParams.set('api_key', apiKey);
  }

  try {
    const response = await fetch(url.toString(), {
      headers,
      signal: AbortSignal.timeout(10000),
    });
    const data = await response.json().catch(() => null);

    if (!response.ok) {
      res.status(response.status).json({
        error: 'TMDB_API_ERROR',
        message: data?.status_message || 'Ошибка при получении данных от TMDB.',
      });
      return;
    }

    res.status(200).json(data);
  } catch {
    res.status(502).json({
      error: 'TMDB_NETWORK_ERROR',
      message: 'Не удалось подключиться к серверу TMDB.',
    });
  }
};
