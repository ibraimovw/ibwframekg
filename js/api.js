// Адрес картинок TMDB и ключ для хранения избранного в localStorage
const IMAGE_BASE_URL = 'https://image.tmdb.org/t/p';
const FAVORITES_KEY = 'ibwframe_favorites';

// Получаем ссылку на постер фильма
export function getPosterUrl(posterPath, size = 'w500') {
  return posterPath ? `${IMAGE_BASE_URL}/${size}${posterPath}` : null;
}

// Получаем ссылку на фоновый кадр для главного баннера
export function getBackdropUrl(backdropPath, size = 'w1280') {
  return backdropPath ? `${IMAGE_BASE_URL}/${size}${backdropPath}` : null;
}

// Отправляем запрос на наш сервер (/api/movies), чтобы скрыть API-ключ TMDB
async function requestMovies(params) {
  if (!navigator.onLine) {
    throw new Error('Нет подключения к интернету. Проверьте сеть и попробуйте снова.');
  }

  const query = new URLSearchParams(params).toString();
  let response;

  try {
    response = await fetch(`/api/movies?${query}`);
  } catch {
    throw new Error('Не удалось связаться с сервером. Попробуйте позже.');
  }

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.message || 'Ошибка при загрузке фильмов.');
  }

  return data;
}

// Популярные фильмы
export function fetchPopularMovies(page = 1) {
  return requestMovies({ type: 'popular', page });
}

// Фильмы в прокате
export function fetchNowPlayingMovies(page = 1) {
  return requestMovies({ type: 'now_playing', page });
}

// Поиск фильмов по названию
export function searchMovies(query, page = 1) {
  return requestMovies({ type: 'search', query: query.trim(), page });
}

// Подробная информация о фильме по его ID
export function fetchMovieDetails(movieId) {
  return requestMovies({ type: 'details', id: movieId });
}

// Получаем список избранных фильмов из localStorage
export function getFavorites() {
  try {
    const data = localStorage.getItem(FAVORITES_KEY);
    const list = data ? JSON.parse(data) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

// Проверяем, есть ли фильм в избранном
export function isFavorite(movieId) {
  const id = Number(movieId);
  return getFavorites().some((movie) => Number(movie.id) === id);
}

// Добавляем или удаляем фильм из избранного
export function toggleFavorite(movie) {
  const id = Number(movie.id);
  const favorites = getFavorites();
  const exists = favorites.some((item) => Number(item.id) === id);

  let nextList;
  let added;

  if (exists) {
    nextList = favorites.filter((item) => Number(item.id) !== id);
    added = false;
  } else {
    const savedMovie = {
      id,
      title: movie.title || 'Без названия',
      original_title: movie.original_title || '',
      poster_path: movie.poster_path || null,
      release_date: movie.release_date || '',
      vote_average: Number(movie.vote_average) || 0,
    };
    nextList = [savedMovie, ...favorites];
    added = true;
  }

  try {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(nextList));
  } catch {
    // Если память браузера заполнена, просто продолжаем работу
  }

  return { added, favorites: nextList };
}
