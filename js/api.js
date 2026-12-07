// Базовый адрес картинок TMDB и ключ для хранения избранного в localStorage
const IMAGE_BASE_URL = 'https://image.tmdb.org/t/p';
const FAVORITES_KEY = 'ibwframe_favorites_v1';

// Ссылки на постер и фоновый кадр фильма
export function getPosterUrl(posterPath, size = 'w500') {
  return posterPath ? `${IMAGE_BASE_URL}/${size}${posterPath}` : null;
}

export function getBackdropUrl(backdropPath, size = 'w1280') {
  return backdropPath ? `${IMAGE_BASE_URL}/${size}${backdropPath}` : null;
}

// Общая функция запроса к серверной функции (/api/movies), чтобы скрыть API-ключ
async function requestMoviesApi(params, signal) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('Нет подключения к интернету. Проверьте сеть и попробуйте снова.');
  }

  const queryString = new URLSearchParams(params).toString();
  let response;

  try {
    response = await fetch(`/api/movies?${queryString}`, {
      headers: { Accept: 'application/json' },
      signal,
    });
  } catch (error) {
    if (error && error.name === 'AbortError') throw error;
    throw new Error('Не удалось связаться с сервером. Проверьте подключение к интернету.');
  }

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.message || 'Ошибка при загрузке данных о фильмах.');
  }

  return data;
}

// Получение популярных фильмов
export function fetchPopularMovies(page = 1, signal) {
  return requestMoviesApi({ type: 'popular', page: String(page) }, signal);
}

// Получение фильмов, которые сейчас идут в прокате
export function fetchNowPlayingMovies(page = 1, signal) {
  return requestMoviesApi({ type: 'now_playing', page: String(page) }, signal);
}

// Поиск фильмов по названию
export function searchMovies(query, page = 1, signal) {
  return requestMoviesApi(
    { type: 'search', query: query.trim(), page: String(page) },
    signal
  );
}

// Получение подробной информации о фильме по его ID
export function fetchMovieDetails(movieId, signal) {
  return requestMoviesApi({ type: 'details', id: String(movieId) }, signal);
}

// Работа с избранными фильмами через localStorage
export function getFavorites() {
  try {
    const raw = window.localStorage.getItem(FAVORITES_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveFavorites(list) {
  try {
    window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(list));
  } catch {
    // Если память браузера переполнена, просто обновляем интерфейс
  }
  // Сообщаем всем частям сайта, что список избранного изменился
  window.dispatchEvent(new CustomEvent('ibw:favorites-changed', { detail: { favorites: list } }));
}

export function isFavorite(movieId) {
  const id = Number(movieId);
  return getFavorites().some((item) => Number(item.id) === id);
}

export function toggleFavorite(movie) {
  const id = Number(movie.id);
  const current = getFavorites();
  const exists = current.some((item) => Number(item.id) === id);

  if (exists) {
    const next = current.filter((item) => Number(item.id) !== id);
    saveFavorites(next);
    return { added: false, favorites: next };
  }

  // Сохраняем только нужные поля для карточки избранного
  const compactMovie = {
    id,
    title: movie.title || 'Без названия',
    original_title: movie.original_title || '',
    poster_path: movie.poster_path || null,
    release_date: movie.release_date || '',
    vote_average: typeof movie.vote_average === 'number' ? movie.vote_average : 0,
  };

  const next = [compactMovie, ...current];
  saveFavorites(next);
  return { added: true, favorites: next };
}
