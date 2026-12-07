import {
  fetchMovieDetails,
  fetchNowPlayingMovies,
  fetchPopularMovies,
  getBackdropUrl,
  getFavorites,
  getPosterUrl,
  isFavorite,
  searchMovies,
  toggleFavorite,
} from './api.js';

const ROUTES = ['home', 'search', 'favorites'];
const PAGE_STEP = 10;

// Набор простых SVG-иконок для интерфейса
const ICONS = {
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  heart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19.5 12.57 12 20l-7.5-7.43A5 5 0 1 1 12 6.01a5 5 0 1 1 7.5 6.56Z"/></svg>',
  heartFilled: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 21.35 10.55 20.03C5.4 15.36 2 12.28 2 8.5A5.5 5.5 0 0 1 7.5 3c1.74 0 3.41.81 4.5 2.09A5.99 5.99 0 0 1 16.5 3 5.5 5.5 0 0 1 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35Z"/></svg>',
  info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>',
  film: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16"/><path d="M17 4v16"/><path d="M3 8h4"/><path d="M3 16h4"/><path d="M17 8h4"/><path d="M17 16h4"/></svg>',
};

let currentRoute = 'home';
let routeAbortController = null;
let closeActiveModal = null;

// Вспомогательные функции для форматирования года, рейтинга и длительности
function formatYear(releaseDate) {
  if (!releaseDate || typeof releaseDate !== 'string') return '—';
  const year = releaseDate.slice(0, 4);
  return /^\d{4}$/.test(year) ? year : '—';
}

function formatRating(voteAverage) {
  if (typeof voteAverage !== 'number' || Number.isNaN(voteAverage) || voteAverage <= 0) {
    return '—';
  }
  return voteAverage.toFixed(1);
}

function formatRuntime(minutes) {
  if (typeof minutes !== 'number' || minutes <= 0) return 'Не указано';
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return hours === 0 ? `${mins} мин` : `${minutes} мин (${hours} ч ${mins} мин)`;
}

function showToast(message) {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = message;
  root.appendChild(toast);
  window.setTimeout(() => toast.remove(), 2500);
}

function hidePreloader() {
  const preloader = document.getElementById('preloader');
  if (!preloader || preloader.classList.contains('is-hidden')) return;
  preloader.classList.add('is-hidden');
  window.setTimeout(() => {
    preloader.hidden = true;
  }, 420);
}

// Заглушка вместо сломанного постера
function createPosterFallback(title) {
  const box = document.createElement('div');
  box.className = 'poster-fallback';
  box.innerHTML = ICONS.film;

  const caption = document.createElement('span');
  caption.className = 'poster-fallback-title';
  caption.textContent = title || 'Постер отсутствует';
  box.appendChild(caption);
  return box;
}

function createPosterMedia(posterPath, title, size = 'w500', className = 'movie-card-poster') {
  const url = getPosterUrl(posterPath, size);
  if (!url) return createPosterFallback(title);

  const img = document.createElement('img');
  img.className = className;
  img.src = url;
  img.alt = title ? `Постер фильма «${title}»` : 'Постер фильма';
  img.loading = 'lazy';
  img.referrerPolicy = 'no-referrer';
  img.addEventListener('error', () => img.replaceWith(createPosterFallback(title)));
  return img;
}

function createStatePanel({ title, text, isError = false, actionLabel = '', onAction = null }) {
  const panel = document.createElement('div');
  panel.className = isError ? 'state-panel state-panel--error' : 'state-panel';

  const heading = document.createElement('h3');
  heading.className = 'state-panel-title';
  heading.textContent = title;
  panel.appendChild(heading);

  if (text) {
    const desc = document.createElement('p');
    desc.className = 'state-panel-text';
    desc.textContent = text;
    panel.appendChild(desc);
  }

  if (actionLabel && typeof onAction === 'function') {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn--primary';
    btn.textContent = actionLabel;
    btn.addEventListener('click', onAction);
    panel.appendChild(btn);
  }

  return panel;
}

function createSkeletonGrid(count = PAGE_STEP) {
  const grid = document.createElement('div');
  grid.className = 'movies-grid';

  for (let i = 0; i < count; i += 1) {
    const card = document.createElement('div');
    card.className = 'movie-card';

    const poster = document.createElement('div');
    poster.className = 'skeleton skeleton-poster';
    const line1 = document.createElement('div');
    line1.className = 'skeleton skeleton-line';
    const line2 = document.createElement('div');
    line2.className = 'skeleton skeleton-line skeleton-line--short';

    card.append(poster, line1, line2);
    grid.appendChild(card);
  }

  return grid;
}

function updateFavButtonVisual(button, active) {
  button.classList.toggle('is-active', active);
  button.setAttribute('aria-pressed', active ? 'true' : 'false');
  button.setAttribute('aria-label', active ? 'Удалить из избранного' : 'Добавить в избранное');
  button.innerHTML = active ? ICONS.heartFilled : ICONS.heart;
}

// Создаём карточку фильма с кнопкой избранного и открытием модалки
function createMovieCard(movie) {
  const card = document.createElement('article');
  card.className = 'movie-card';
  card.dataset.movieId = String(movie.id);

  const posterWrap = document.createElement('div');
  posterWrap.className = 'movie-card-poster-wrap';
  posterWrap.appendChild(createPosterMedia(movie.poster_path, movie.title));

  const openTrigger = document.createElement('button');
  openTrigger.type = 'button';
  openTrigger.className = 'movie-card-open';
  openTrigger.setAttribute('aria-label', `Подробнее о фильме «${movie.title || 'Фильм'}»`);
  openTrigger.addEventListener('click', () => openMovieModal(movie.id, movie));
  posterWrap.appendChild(openTrigger);

  const favBtn = document.createElement('button');
  favBtn.type = 'button';
  favBtn.className = 'card-fav-btn';
  updateFavButtonVisual(favBtn, isFavorite(movie.id));
  favBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    const { added } = toggleFavorite(movie);
    updateFavButtonVisual(favBtn, added);
    showToast(added ? 'Добавлено в избранное' : 'Удалено из избранного');
  });
  posterWrap.appendChild(favBtn);

  const body = document.createElement('div');
  body.className = 'movie-card-body';

  const titleBtn = document.createElement('button');
  titleBtn.type = 'button';
  titleBtn.className = 'movie-card-title';
  titleBtn.textContent = movie.title || 'Без названия';
  titleBtn.addEventListener('click', () => openMovieModal(movie.id, movie));

  const meta = document.createElement('div');
  meta.className = 'movie-card-meta';

  const yearSpan = document.createElement('span');
  yearSpan.className = 'tabular-nums';
  yearSpan.textContent = formatYear(movie.release_date);

  const dot = document.createElement('span');
  dot.setAttribute('aria-hidden', 'true');
  dot.textContent = '·';

  const ratingSpan = document.createElement('span');
  ratingSpan.className = 'movie-card-rating tabular-nums';
  const ratingText = formatRating(movie.vote_average);
  ratingSpan.textContent = ratingText === '—' ? 'Нет оценки' : `★ ${ratingText}`;

  meta.append(yearSpan, dot, ratingSpan);
  body.append(titleBtn, meta);
  card.append(posterWrap, body);
  return card;
}

// Модальное окно с полной информацией о фильме
async function openMovieModal(movieId, previewMovie = null) {
  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return;

  if (typeof closeActiveModal === 'function') {
    closeActiveModal();
  }

  const prevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const controller = new AbortController();

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-label', previewMovie?.title || 'Информация о фильме');

  const dialog = document.createElement('div');
  dialog.className = 'modal-dialog';

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'modal-close';
  closeBtn.setAttribute('aria-label', 'Закрыть окно');
  closeBtn.innerHTML = ICONS.close;

  const contentWrap = document.createElement('div');
  dialog.append(closeBtn, contentWrap);
  backdrop.appendChild(dialog);
  modalRoot.innerHTML = '';
  modalRoot.appendChild(backdrop);

  const prevOverflow = document.body.style.overflow;
  document.body.style.overflow = 'hidden';

  const closeModal = () => {
    controller.abort();
    document.removeEventListener('keydown', onKeyDown);
    document.body.style.overflow = prevOverflow;
    modalRoot.innerHTML = '';
    closeActiveModal = null;
    if (prevFocus && prevFocus.isConnected) prevFocus.focus();
  };

  const onKeyDown = (event) => {
    if (event.key === 'Escape') closeModal();
  };

  closeActiveModal = closeModal;
  closeBtn.addEventListener('click', closeModal);
  backdrop.addEventListener('click', (event) => {
    if (event.target === backdrop) closeModal();
  });
  document.addEventListener('keydown', onKeyDown);
  closeBtn.focus();

  const renderDetails = (movie) => {
    contentWrap.innerHTML = '';
    const layout = document.createElement('div');
    layout.className = 'modal-layout';

    const posterWrap = document.createElement('div');
    posterWrap.className = 'modal-poster-wrap';
    posterWrap.appendChild(createPosterMedia(movie.poster_path, movie.title, 'w500', ''));

    const info = document.createElement('div');
    info.className = 'modal-info';

    const title = document.createElement('h2');
    title.className = 'modal-title';
    title.textContent = movie.title || 'Без названия';
    info.appendChild(title);

    if (movie.original_title && movie.original_title !== movie.title) {
      const orig = document.createElement('p');
      orig.className = 'modal-original-title';
      orig.textContent = movie.original_title;
      info.appendChild(orig);
    }

    const facts = document.createElement('div');
    facts.className = 'modal-facts';

    const yearEl = document.createElement('span');
    yearEl.className = 'tabular-nums';
    yearEl.textContent = `Год: ${formatYear(movie.release_date)}`;

    const sep1 = document.createElement('span');
    sep1.textContent = '·';

    const ratingEl = document.createElement('span');
    ratingEl.className = 'modal-rating tabular-nums';
    const ratingVal = formatRating(movie.vote_average);
    ratingEl.textContent = ratingVal === '—' ? 'TMDB: —' : `TMDB ★ ${ratingVal}`;

    const sep2 = document.createElement('span');
    sep2.textContent = '·';

    const runtimeEl = document.createElement('span');
    runtimeEl.className = 'tabular-nums';
    runtimeEl.textContent = formatRuntime(movie.runtime);

    facts.append(yearEl, sep1, ratingEl, sep2, runtimeEl);
    info.appendChild(facts);

    const genresList = Array.isArray(movie.genres)
      ? movie.genres.map((g) => g.name).filter(Boolean)
      : [];
    const genresEl = document.createElement('p');
    genresEl.className = 'modal-genres';
    genresEl.textContent =
      genresList.length > 0 ? `Жанры: ${genresList.join(' · ')}` : 'Жанры: не указаны';
    info.appendChild(genresEl);

    const overviewEl = document.createElement('p');
    overviewEl.className = 'modal-overview';
    overviewEl.textContent =
      movie.overview && movie.overview.trim()
        ? movie.overview
        : 'Описание фильма на русском языке отсутствует.';
    info.appendChild(overviewEl);

    const favBtn = document.createElement('button');
    favBtn.type = 'button';
    favBtn.className = 'btn btn--secondary';

    const syncModalFavBtn = (active) => {
      favBtn.classList.toggle('is-favorited', active);
      favBtn.innerHTML = `${active ? ICONS.heartFilled : ICONS.heart}<span>${
        active ? 'В избранном' : 'В избранное'
      }</span>`;
    };

    syncModalFavBtn(isFavorite(movie.id));
    favBtn.addEventListener('click', () => {
      const { added } = toggleFavorite(movie);
      syncModalFavBtn(added);
      showToast(added ? 'Добавлено в избранное' : 'Удалено из избранного');
    });

    info.appendChild(favBtn);
    layout.append(posterWrap, info);
    contentWrap.appendChild(layout);
  };

  const loadDetails = async () => {
    contentWrap.innerHTML =
      '<div class="search-spinner-wrap"><div class="spinner"></div><span>Загрузка информации о фильме...</span></div>';
    try {
      const details = await fetchMovieDetails(movieId, controller.signal);
      if (!controller.signal.aborted) renderDetails(details);
    } catch (error) {
      if (error && error.name === 'AbortError') return;
      contentWrap.innerHTML = '';
      contentWrap.appendChild(
        createStatePanel({
          title: 'Не удалось загрузить информацию о фильме',
          text: error?.message || 'Проверьте соединение и повторите попытку.',
          isError: true,
          actionLabel: 'Повторить',
          onAction: loadDetails,
        })
      );
    }
  };

  loadDetails();
}

// Главный баннер на главной странице
function createHeroBanner(movie, signal) {
  const wrapper = document.createElement('section');
  wrapper.className = 'hero-wrapper';
  wrapper.setAttribute('aria-label', 'Рекомендуемый фильм');

  const backdropUrl = getBackdropUrl(movie.backdrop_path, 'w1280');
  if (backdropUrl) {
    const ambient = document.createElement('div');
    ambient.className = 'hero-ambient';
    ambient.style.backgroundImage = `url("${backdropUrl}")`;
    wrapper.appendChild(ambient);
  }

  const banner = document.createElement('div');
  banner.className = 'hero-banner';

  if (backdropUrl) {
    const img = document.createElement('img');
    img.className = 'hero-backdrop';
    img.src = backdropUrl;
    img.alt = movie.title || 'Главный баннер';
    img.referrerPolicy = 'no-referrer';
    img.addEventListener('error', () => img.remove());
    banner.appendChild(img);
  }

  const scrim = document.createElement('div');
  scrim.className = 'hero-scrim';
  banner.appendChild(scrim);

  const content = document.createElement('div');
  content.className = 'hero-content';

  const kicker = document.createElement('p');
  kicker.className = 'hero-kicker';
  kicker.textContent = 'ВЫБОР ДНЯ';

  const title = document.createElement('h1');
  title.className = 'hero-title';
  title.textContent = movie.title || 'Без названия';

  const meta = document.createElement('div');
  meta.className = 'hero-meta';
  const year = document.createElement('span');
  year.className = 'tabular-nums';
  year.textContent = formatYear(movie.release_date);
  const dot = document.createElement('span');
  dot.textContent = '·';
  const rating = document.createElement('span');
  rating.className = 'hero-rating tabular-nums';
  const ratingVal = formatRating(movie.vote_average);
  rating.textContent = ratingVal === '—' ? 'Нет оценки' : `TMDB ★ ${ratingVal}`;
  meta.append(year, dot, rating);

  const overview = document.createElement('p');
  overview.className = 'hero-overview';
  overview.textContent =
    movie.overview && movie.overview.trim()
      ? movie.overview
      : 'Откройте карточку фильма, чтобы узнать жанры, длительность и описание.';

  const actions = document.createElement('div');
  actions.className = 'hero-actions';

  const detailsBtn = document.createElement('button');
  detailsBtn.type = 'button';
  detailsBtn.className = 'btn btn--primary';
  detailsBtn.innerHTML = `${ICONS.info}<span>Подробнее</span>`;
  detailsBtn.addEventListener('click', () => openMovieModal(movie.id, movie));

  const favBtn = document.createElement('button');
  favBtn.type = 'button';
  favBtn.className = 'btn btn--secondary';

  const syncHeroFav = () => {
    const active = isFavorite(movie.id);
    favBtn.classList.toggle('is-favorited', active);
    favBtn.innerHTML = `${active ? ICONS.heartFilled : ICONS.heart}<span>${
      active ? 'В избранном' : 'В избранное'
    }</span>`;
  };

  syncHeroFav();
  favBtn.addEventListener('click', () => {
    const { added } = toggleFavorite(movie);
    syncHeroFav();
    showToast(added ? 'Добавлено в избранное' : 'Удалено из избранного');
  });

  window.addEventListener('ibw:favorites-changed', syncHeroFav, { signal });

  actions.append(detailsBtn, favBtn);
  content.append(kicker, title, meta, overview, actions);
  banner.appendChild(content);
  wrapper.appendChild(banner);
  return wrapper;
}

// Секция фильмов с выводом по 10 штук и кнопкой «Показать ещё»
function createCatalogSection({ title, fetchPage, signal, initialData }) {
  const section = document.createElement('section');
  section.className = 'catalog-section';

  const header = document.createElement('div');
  header.className = 'section-header';

  const heading = document.createElement('h2');
  heading.className = 'section-title';
  heading.textContent = title;

  const counter = document.createElement('span');
  counter.className = 'section-meta tabular-nums';
  header.append(heading, counter);

  const body = document.createElement('div');
  section.append(header, body);

  const items = [];
  let visibleCount = 0;
  let apiPage = 0;
  let totalPages = 1;
  let loadingMore = false;

  const grid = document.createElement('div');
  grid.className = 'movies-grid';

  const moreWrap = document.createElement('div');
  moreWrap.className = 'section-more';

  const moreBtn = document.createElement('button');
  moreBtn.type = 'button';
  moreBtn.className = 'btn btn--ghost';
  moreBtn.textContent = 'Показать ещё';
  moreWrap.appendChild(moreBtn);

  const appendPayload = (payload) => {
    const incoming = Array.isArray(payload?.results) ? payload.results : [];
    const seen = new Set(items.map((m) => m.id));
    incoming.forEach((m) => {
      if (m && m.id && !seen.has(m.id)) {
        seen.add(m.id);
        items.push(m);
      }
    });
    apiPage = payload?.page || apiPage + 1;
    totalPages = payload?.total_pages || 1;
  };

  const renderGrid = () => {
    const slice = items.slice(0, visibleCount);
    grid.innerHTML = '';
    slice.forEach((movie) => grid.appendChild(createMovieCard(movie)));

    counter.textContent = slice.length > 0 ? `Показано ${slice.length}` : '';
    const hasMore = visibleCount < items.length || apiPage < totalPages;
    moreWrap.hidden = !hasMore;
    moreBtn.disabled = loadingMore;
    moreBtn.textContent = loadingMore ? 'Загрузка...' : 'Показать ещё';
  };

  moreBtn.addEventListener('click', async () => {
    if (loadingMore) return;
    if (visibleCount + PAGE_STEP <= items.length || apiPage >= totalPages) {
      visibleCount = Math.min(visibleCount + PAGE_STEP, items.length);
      renderGrid();
      return;
    }

    loadingMore = true;
    renderGrid();

    try {
      const nextPayload = await fetchPage(apiPage + 1, signal);
      if (signal.aborted) return;
      appendPayload(nextPayload);
      visibleCount = Math.min(visibleCount + PAGE_STEP, items.length);
    } catch (error) {
      if (error && error.name === 'AbortError') return;
      showToast(error?.message || 'Не удалось загрузить дополнительные фильмы');
    } finally {
      loadingMore = false;
      renderGrid();
    }
  });

  appendPayload(initialData);
  if (items.length === 0) {
    body.appendChild(
      createStatePanel({
        title: 'Фильмы не найдены',
        text: 'В этой подборке пока нет доступных фильмов.',
      })
    );
  } else {
    visibleCount = Math.min(PAGE_STEP, items.length);
    body.append(grid, moreWrap);
    renderGrid();
  }

  return section;
}

// Страница «Главная»
async function renderHomePage(container, signal) {
  container.innerHTML = '';
  const pageWrap = document.createElement('div');
  pageWrap.className = 'container';

  // Сначала показываем скелетоны на время запроса
  pageWrap.innerHTML = '<div class="skeleton skeleton-hero"></div>';
  const skelSection = document.createElement('section');
  skelSection.className = 'catalog-section';
  skelSection.innerHTML = '<div class="section-header"><h2 class="section-title">Популярные фильмы</h2></div>';
  skelSection.appendChild(createSkeletonGrid(PAGE_STEP));
  pageWrap.appendChild(skelSection);
  container.appendChild(pageWrap);

  try {
    // Загружаем популярные фильмы и фильмы в прокате параллельно
    const [popularRes, nowPlayingRes] = await Promise.all([
      fetchPopularMovies(1, signal),
      fetchNowPlayingMovies(1, signal),
    ]);
    if (signal.aborted) return;

    const popularList = Array.isArray(popularRes?.results) ? popularRes.results : [];
    const nowList = Array.isArray(nowPlayingRes?.results) ? nowPlayingRes.results : [];
    const heroMovie =
      nowList.find((m) => m.backdrop_path) ||
      popularList.find((m) => m.backdrop_path) ||
      nowList[0] ||
      popularList[0];

    pageWrap.innerHTML = '';
    if (heroMovie) {
      pageWrap.appendChild(createHeroBanner(heroMovie, signal));
    }

    pageWrap.appendChild(
      createCatalogSection({
        title: 'Популярные фильмы',
        fetchPage: fetchPopularMovies,
        signal,
        initialData: popularRes,
      })
    );

    pageWrap.appendChild(
      createCatalogSection({
        title: 'Фильмы в прокате',
        fetchPage: fetchNowPlayingMovies,
        signal,
        initialData: nowPlayingRes,
      })
    );
  } catch (error) {
    if (error && error.name === 'AbortError') return;
    pageWrap.innerHTML = '';
    pageWrap.appendChild(
      createStatePanel({
        title: 'Не удалось загрузить главную страницу',
        text: error?.message || 'Проверьте подключение к сети и попробуйте снова.',
        isError: true,
        actionLabel: 'Повторить',
        onAction: () => renderHomePage(container, signal),
      })
    );
  } finally {
    hidePreloader();
  }
}

// Страница «Поиск»
function renderSearchPage(container, signal) {
  container.innerHTML = '';
  const pageWrap = document.createElement('div');
  pageWrap.className = 'container';

  const header = document.createElement('div');
  header.className = 'page-header';
  header.innerHTML =
    '<h1 class="page-title">Поиск фильмов</h1><p class="page-subtitle">Найдите любой фильм по названию и откройте подробную информацию.</p>';

  const searchBoxWrap = document.createElement('div');
  searchBoxWrap.className = 'search-box-wrap';

  const form = document.createElement('form');
  form.className = 'search-form';
  form.setAttribute('role', 'search');

  const icon = document.createElement('span');
  icon.className = 'search-icon';
  icon.innerHTML = ICONS.search;

  const input = document.createElement('input');
  input.type = 'search';
  input.className = 'search-input';
  input.placeholder = 'Введите название фильма...';
  input.setAttribute('aria-label', 'Название фильма');
  input.autocomplete = 'off';

  const clearBtn = document.createElement('button');
  clearBtn.type = 'button';
  clearBtn.className = 'search-clear-btn';
  clearBtn.setAttribute('aria-label', 'Очистить поиск');
  clearBtn.innerHTML = ICONS.close;
  clearBtn.hidden = true;

  const submitBtn = document.createElement('button');
  submitBtn.type = 'submit';
  submitBtn.className = 'btn btn--primary search-submit-btn';
  submitBtn.textContent = 'Поиск';

  form.append(icon, input, clearBtn, submitBtn);

  const suggestionsBox = document.createElement('div');
  suggestionsBox.className = 'search-suggestions';
  suggestionsBox.hidden = true;

  searchBoxWrap.append(form, suggestionsBox);
  const resultsArea = document.createElement('div');
  pageWrap.append(header, searchBoxWrap, resultsArea);
  container.appendChild(pageWrap);

  let activeController = null;
  let debounceTimer = null;
  let currentQuery = '';
  let currentPage = 1;
  let totalPages = 1;
  let totalResults = 0;
  let resultsList = [];
  let loadingMore = false;

  const hideSuggestions = () => {
    suggestionsBox.hidden = true;
    suggestionsBox.innerHTML = '';
  };

  const renderPrompt = (text = 'Введите название фильма, чтобы увидеть подсказки и результаты.') => {
    resultsArea.innerHTML = '';
    resultsArea.appendChild(createStatePanel({ title: 'Начните поиск', text }));
  };

  const renderSuggestions = (movies) => {
    if (!input.value.trim()) {
      hideSuggestions();
      return;
    }

    suggestionsBox.innerHTML = '';
    const topItems = movies.slice(0, 6);

    if (topItems.length === 0) {
      suggestionsBox.innerHTML = '<div class="suggestion-status">Подсказки не найдены</div>';
      suggestionsBox.hidden = false;
      return;
    }

    topItems.forEach((movie) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'suggestion-item';

      const thumb = document.createElement('div');
      thumb.className = 'suggestion-thumb';
      thumb.appendChild(createPosterMedia(movie.poster_path, movie.title, 'w154', ''));

      const info = document.createElement('div');
      info.className = 'suggestion-info';

      const movieTitle = document.createElement('p');
      movieTitle.className = 'suggestion-title';
      movieTitle.textContent = movie.title || 'Без названия';

      const meta = document.createElement('div');
      meta.className = 'suggestion-meta tabular-nums';
      const parts = [formatYear(movie.release_date)];
      const ratingVal = formatRating(movie.vote_average);
      if (ratingVal !== '—') parts.push(`★ ${ratingVal}`);
      if (movie.original_title && movie.original_title !== movie.title) parts.push(movie.original_title);
      meta.textContent = parts.join(' · ');

      info.append(movieTitle, meta);
      item.append(thumb, info);
      item.addEventListener('click', () => {
        hideSuggestions();
        openMovieModal(movie.id, movie);
      });
      suggestionsBox.appendChild(item);
    });

    suggestionsBox.hidden = false;
  };

  const renderResults = () => {
    resultsArea.innerHTML = '';
    if (resultsList.length === 0) {
      resultsArea.appendChild(
        createStatePanel({
          title: 'Ничего не найдено',
          text: `По запросу «${currentQuery}» фильмы не найдены. Попробуйте изменить написание.`,
        })
      );
      return;
    }

    const meta = document.createElement('p');
    meta.className = 'search-results-meta tabular-nums';
    meta.textContent = `Найдено фильмов: ${totalResults}`;

    const grid = document.createElement('div');
    grid.className = 'movies-grid';
    resultsList.forEach((movie) => grid.appendChild(createMovieCard(movie)));
    resultsArea.append(meta, grid);

    if (currentPage < totalPages) {
      const moreWrap = document.createElement('div');
      moreWrap.className = 'section-more';

      const moreBtn = document.createElement('button');
      moreBtn.type = 'button';
      moreBtn.className = 'btn btn--ghost';
      moreBtn.disabled = loadingMore;
      moreBtn.textContent = loadingMore ? 'Загрузка...' : 'Показать ещё';

      moreBtn.addEventListener('click', async () => {
        if (loadingMore) return;
        loadingMore = true;
        moreBtn.disabled = true;
        moreBtn.textContent = 'Загрузка...';

        try {
          const payload = await searchMovies(currentQuery, currentPage + 1, signal);
          if (signal.aborted) return;
          const next = Array.isArray(payload?.results) ? payload.results : [];
          const seen = new Set(resultsList.map((m) => m.id));
          next.forEach((m) => {
            if (m && m.id && !seen.has(m.id)) {
              seen.add(m.id);
              resultsList.push(m);
            }
          });
          currentPage = payload?.page || currentPage + 1;
          totalPages = payload?.total_pages || totalPages;
        } catch (error) {
          if (error && error.name === 'AbortError') return;
          showToast(error?.message || 'Ошибка при подгрузке результатов');
        } finally {
          loadingMore = false;
          renderResults();
        }
      });

      moreWrap.appendChild(moreBtn);
      resultsArea.appendChild(moreWrap);
    }
  };

  const executeSearch = async (rawQuery, { showDropdown = false } = {}) => {
    const trimmed = rawQuery.trim();
    clearBtn.hidden = !rawQuery;

    if (!trimmed) {
      if (activeController) activeController.abort();
      currentQuery = '';
      resultsList = [];
      hideSuggestions();
      renderPrompt();
      return;
    }

    if (activeController) activeController.abort();
    activeController = new AbortController();
    const combinedSignal = AbortSignal.any
      ? AbortSignal.any([signal, activeController.signal])
      : activeController.signal;

    currentQuery = trimmed;
    resultsArea.innerHTML =
      '<div class="search-spinner-wrap"><div class="spinner"></div><span>Ищем фильмы...</span></div>';

    if (showDropdown) {
      suggestionsBox.innerHTML = '<div class="suggestion-status">Поиск подсказок...</div>';
      suggestionsBox.hidden = false;
    }

    try {
      const payload = await searchMovies(trimmed, 1, combinedSignal);
      if (signal.aborted || combinedSignal.aborted) return;

      resultsList = Array.isArray(payload?.results) ? payload.results : [];
      currentPage = payload?.page || 1;
      totalPages = payload?.total_pages || 1;
      totalResults = payload?.total_results ?? resultsList.length;

      if (showDropdown && document.activeElement === input) {
        renderSuggestions(resultsList);
      } else {
        hideSuggestions();
      }
      renderResults();
    } catch (error) {
      if (error && error.name === 'AbortError') return;
      hideSuggestions();
      resultsArea.innerHTML = '';
      resultsArea.appendChild(
        createStatePanel({
          title: 'Ошибка поиска',
          text: error?.message || 'Не удалось выполнить поиск фильмов.',
          isError: true,
          actionLabel: 'Повторить',
          onAction: () => executeSearch(trimmed, { showDropdown: false }),
        })
      );
    }
  };

  // Задержка ввода (debounce), чтобы не отправлять запрос на каждую букву
  input.addEventListener('input', () => {
    clearBtn.hidden = !input.value;
    window.clearTimeout(debounceTimer);
    if (!input.value.trim()) {
      executeSearch('', { showDropdown: false });
      return;
    }
    debounceTimer = window.setTimeout(() => executeSearch(input.value, { showDropdown: true }), 320);
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    window.clearTimeout(debounceTimer);
    const val = input.value.trim();
    if (!val) {
      hideSuggestions();
      renderPrompt('Поисковый запрос пуст. Введите название фильма и нажмите «Поиск».');
      input.focus();
      return;
    }
    hideSuggestions();
    executeSearch(val, { showDropdown: false });
  });

  clearBtn.addEventListener('click', () => {
    window.clearTimeout(debounceTimer);
    input.value = '';
    clearBtn.hidden = true;
    hideSuggestions();
    renderPrompt();
    input.focus();
  });

  document.addEventListener(
    'click',
    (event) => {
      if (!searchBoxWrap.contains(event.target)) hideSuggestions();
    },
    { signal }
  );

  renderPrompt();
  window.setTimeout(() => input.focus(), 60);
}

// Страница «Избранное»
function renderFavoritesPage(container, signal) {
  const draw = () => {
    const favorites = getFavorites();
    container.innerHTML = '';

    const pageWrap = document.createElement('div');
    pageWrap.className = 'container';

    const header = document.createElement('div');
    header.className = 'page-header';

    const title = document.createElement('h1');
    title.className = 'page-title';
    title.textContent = 'Избранное';

    const subtitle = document.createElement('p');
    subtitle.className = 'page-subtitle tabular-nums';
    subtitle.textContent =
      favorites.length > 0 ? `Сохранено фильмов: ${favorites.length}` : 'Ваша личная подборка фильмов';

    header.append(title, subtitle);
    pageWrap.appendChild(header);

    if (favorites.length === 0) {
      const emptyPanel = createStatePanel({
        title: 'Список избранного пуст',
        text: 'Добавляйте понравившиеся фильмы с главной страницы или из поиска, чтобы быстро возвращаться к ним.',
      });

      const actions = document.createElement('div');
      actions.className = 'favorites-actions';

      const toHomeBtn = document.createElement('button');
      toHomeBtn.type = 'button';
      toHomeBtn.className = 'btn btn--primary';
      toHomeBtn.textContent = 'На главную';
      toHomeBtn.addEventListener('click', () => navigate('home'));

      const toSearchBtn = document.createElement('button');
      toSearchBtn.type = 'button';
      toSearchBtn.className = 'btn btn--secondary';
      toSearchBtn.textContent = 'Перейти к поиску';
      toSearchBtn.addEventListener('click', () => navigate('search'));

      actions.append(toHomeBtn, toSearchBtn);
      emptyPanel.appendChild(actions);
      pageWrap.appendChild(emptyPanel);
    } else {
      const grid = document.createElement('div');
      grid.className = 'movies-grid';
      favorites.forEach((movie) => grid.appendChild(createMovieCard(movie)));
      pageWrap.appendChild(grid);
    }

    container.appendChild(pageWrap);
  };

  draw();
  window.addEventListener('ibw:favorites-changed', draw, { signal });
}

// Навигация и шапка сайта
function navigate(route) {
  const target = ROUTES.includes(route) ? route : 'home';
  if (window.location.hash !== `#${target}`) {
    window.location.hash = `#${target}`;
  } else {
    renderCurrentRoute();
  }
}

function renderNavigation() {
  const favCount = getFavorites().length;
  const header = document.getElementById('site-header');
  const mobileNav = document.getElementById('mobile-nav');

  if (header) {
    header.innerHTML = '';
    const inner = document.createElement('div');
    inner.className = 'container header-inner';

    const brand = document.createElement('a');
    brand.href = '#home';
    brand.className = 'brand-lockup';
    brand.innerHTML = `
      <span class="brand-mark"><img src="/assets/logo.png" alt="" class="brand-logo-img" /></span>
      <span class="brand-wordmark">IBW<span class="brand-accent">Frame</span></span>
    `;

    const nav = document.createElement('nav');
    nav.className = 'desktop-nav';
    nav.setAttribute('aria-label', 'Основная навигация');

    [
      { id: 'home', label: 'Главная' },
      { id: 'search', label: 'Поиск' },
      { id: 'favorites', label: 'Избранное', count: favCount },
    ].forEach((item) => {
      const link = document.createElement('a');
      link.href = `#${item.id}`;
      link.className = `nav-link${currentRoute === item.id ? ' is-active' : ''}`;
      link.textContent = item.label;
      if (item.count > 0) {
        const countEl = document.createElement('span');
        countEl.className = 'nav-count';
        countEl.textContent = `· ${item.count}`;
        link.appendChild(countEl);
      }
      nav.appendChild(link);
    });

    const ctaWrap = document.createElement('div');
    ctaWrap.className = 'header-cta';
    const ctaBtn = document.createElement('button');
    ctaBtn.type = 'button';
    ctaBtn.className = 'btn btn--primary';
    ctaBtn.innerHTML = `${ICONS.search}<span>Найти фильм</span>`;
    ctaBtn.addEventListener('click', () => navigate('search'));
    ctaWrap.appendChild(ctaBtn);

    inner.append(brand, nav, ctaWrap);
    header.appendChild(inner);
  }

  if (mobileNav) {
    mobileNav.innerHTML = '';
    [
      { id: 'home', label: 'Главная', icon: ICONS.home },
      { id: 'search', label: 'Поиск', icon: ICONS.search },
      { id: 'favorites', label: favCount > 0 ? `Избранное (${favCount})` : 'Избранное', icon: ICONS.heart },
    ].forEach((item) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `mobile-nav-btn${currentRoute === item.id ? ' is-active' : ''}`;
      btn.innerHTML = `${item.icon}<span>${item.label}</span>`;
      btn.addEventListener('click', () => navigate(item.id));
      mobileNav.appendChild(btn);
    });
  }
}

function renderCurrentRoute() {
  const main = document.getElementById('main-content');
  if (!main) return;

  if (routeAbortController) routeAbortController.abort();
  routeAbortController = new AbortController();

  const hash = window.location.hash.replace(/^#\/?/, '').trim();
  currentRoute = ROUTES.includes(hash) ? hash : 'home';

  renderNavigation();
  window.scrollTo({ top: 0, behavior: 'auto' });

  const signal = routeAbortController.signal;
  if (currentRoute === 'search') {
    renderSearchPage(main, signal);
    hidePreloader();
  } else if (currentRoute === 'favorites') {
    renderFavoritesPage(main, signal);
    hidePreloader();
  } else {
    renderHomePage(main, signal);
  }
}

// Инициализация SPA при загрузке страницы
document.addEventListener('DOMContentLoaded', () => {
  const offlineBanner = document.getElementById('offline-banner');
  const syncNetwork = () => {
    if (offlineBanner) offlineBanner.hidden = navigator.onLine !== false;
  };
  syncNetwork();
  window.addEventListener('online', syncNetwork);
  window.addEventListener('offline', syncNetwork);

  // Страховка на случай медленной сети, чтобы прелоадер не зависал
  window.setTimeout(hidePreloader, 2500);

  window.addEventListener('hashchange', renderCurrentRoute);
  window.addEventListener('ibw:favorites-changed', () => {
    renderNavigation();
    document.querySelectorAll('.movie-card[data-movie-id]').forEach((card) => {
      const id = card.getAttribute('data-movie-id');
      const btn = card.querySelector('.card-fav-btn');
      if (id && btn) updateFavButtonVisual(btn, isFavorite(id));
    });
  });

  if (!window.location.hash) {
    window.location.replace('#home');
  }
  renderCurrentRoute();
});
