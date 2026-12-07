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

// SVG-иконки интерфейса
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
let routeVersion = 0;
let modalVersion = 0;

// Защита от спецсимволов при вставке текста в HTML
function escapeHtml(text) {
  return String(text || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatYear(date) {
  if (!date || typeof date !== 'string') return '—';
  const year = date.slice(0, 4);
  return /^\d{4}$/.test(year) ? year : '—';
}

function formatRating(vote) {
  return typeof vote === 'number' && vote > 0 ? vote.toFixed(1) : '—';
}

function formatRuntime(minutes) {
  if (typeof minutes !== 'number' || minutes <= 0) return 'Не указано';
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return hours === 0 ? `${mins} мин` : `${minutes} мин (${hours} ч ${mins} мин)`;
}

// Всплывающее уведомление в углу экрана
function showToast(message) {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = message;
  root.appendChild(toast);
  setTimeout(() => toast.remove(), 2500);
}

// Скрываем экран загрузки после готовности главной страницы
function hidePreloader() {
  const preloader = document.getElementById('preloader');
  if (!preloader || preloader.classList.contains('is-hidden')) return;
  preloader.classList.add('is-hidden');
  setTimeout(() => {
    preloader.hidden = true;
  }, 400);
}

// Создаём постер с заглушкой на случай ошибки загрузки картинки
function createPosterFallback(title) {
  const box = document.createElement('div');
  box.className = 'poster-fallback';
  box.innerHTML = `${ICONS.film}<span class="poster-fallback-title">${escapeHtml(title || 'Постер отсутствует')}</span>`;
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
  img.onerror = () => img.replaceWith(createPosterFallback(title));
  return img;
}

// Блок для отображения ошибок и пустых состояний
function createStatePanel({ title, text, isError = false, actionLabel = '', onAction = null }) {
  const panel = document.createElement('div');
  panel.className = isError ? 'state-panel state-panel--error' : 'state-panel';
  panel.innerHTML = `
    <h3 class="state-panel-title">${escapeHtml(title)}</h3>
    ${text ? `<p class="state-panel-text">${escapeHtml(text)}</p>` : ''}
  `;

  if (actionLabel && onAction) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn--primary';
    btn.textContent = actionLabel;
    btn.onclick = onAction;
    panel.appendChild(btn);
  }

  return panel;
}

function createSkeletonGrid(count = PAGE_STEP) {
  const grid = document.createElement('div');
  grid.className = 'movies-grid';
  for (let i = 0; i < count; i += 1) {
    grid.insertAdjacentHTML(
      'beforeend',
      '<div class="movie-card"><div class="skeleton skeleton-poster"></div><div class="skeleton skeleton-line"></div><div class="skeleton skeleton-line skeleton-line--short"></div></div>'
    );
  }
  return grid;
}

function updateFavIcon(button, active) {
  button.classList.toggle('is-active', active);
  button.setAttribute('aria-pressed', active ? 'true' : 'false');
  button.setAttribute('aria-label', active ? 'Удалить из избранного' : 'Добавить в избранное');
  button.innerHTML = active ? ICONS.heartFilled : ICONS.heart;
}

// Синхронизируем состояние кнопок избранного и счётчик в меню
function syncFavoritesUI() {
  renderNavigation();

  document.querySelectorAll('.card-fav-btn[data-movie-id]').forEach((btn) => {
    const id = btn.getAttribute('data-movie-id');
    updateFavIcon(btn, isFavorite(id));
  });

  const heroFav = document.querySelector('.hero-fav-btn[data-movie-id]');
  if (heroFav) {
    const active = isFavorite(heroFav.getAttribute('data-movie-id'));
    heroFav.classList.toggle('is-favorited', active);
    heroFav.innerHTML = `${active ? ICONS.heartFilled : ICONS.heart}<span>${active ? 'В избранном' : 'В избранное'}</span>`;
  }

  if (currentRoute === 'favorites') {
    const main = document.getElementById('main-content');
    if (main) renderFavoritesPage(main);
  }
}

// Карточка фильма для всех разделов
function createMovieCard(movie) {
  const card = document.createElement('article');
  card.className = 'movie-card';

  const posterWrap = document.createElement('div');
  posterWrap.className = 'movie-card-poster-wrap';
  posterWrap.appendChild(createPosterMedia(movie.poster_path, movie.title));

  const openBtn = document.createElement('button');
  openBtn.type = 'button';
  openBtn.className = 'movie-card-open';
  openBtn.setAttribute('aria-label', `Подробнее о фильме «${movie.title || 'Фильм'}»`);
  openBtn.onclick = () => openMovieModal(movie.id);

  const favBtn = document.createElement('button');
  favBtn.type = 'button';
  favBtn.className = 'card-fav-btn';
  favBtn.setAttribute('data-movie-id', String(movie.id));
  updateFavIcon(favBtn, isFavorite(movie.id));
  favBtn.onclick = (event) => {
    event.stopPropagation();
    const { added } = toggleFavorite(movie);
    syncFavoritesUI();
    showToast(added ? 'Добавлено в избранное' : 'Удалено из избранного');
  };

  posterWrap.append(openBtn, favBtn);

  const rating = formatRating(movie.vote_average);
  const body = document.createElement('div');
  body.className = 'movie-card-body';

  const titleBtn = document.createElement('button');
  titleBtn.type = 'button';
  titleBtn.className = 'movie-card-title';
  titleBtn.textContent = movie.title || 'Без названия';
  titleBtn.onclick = () => openMovieModal(movie.id);

  const meta = document.createElement('div');
  meta.className = 'movie-card-meta';
  meta.innerHTML = `
    <span class="tabular-nums">${escapeHtml(formatYear(movie.release_date))}</span>
    <span aria-hidden="true">·</span>
    <span class="movie-card-rating tabular-nums">${rating === '—' ? 'Нет оценки' : `★ ${rating}`}</span>
  `;

  body.append(titleBtn, meta);
  card.append(posterWrap, body);
  return card;
}

// Модальное окно с информацией о фильме
async function openMovieModal(movieId) {
  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return;

  modalVersion += 1;
  const currentModalId = modalVersion;

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');

  const dialog = document.createElement('div');
  dialog.className = 'modal-dialog';

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'modal-close';
  closeBtn.setAttribute('aria-label', 'Закрыть окно');
  closeBtn.innerHTML = ICONS.close;

  const content = document.createElement('div');
  dialog.append(closeBtn, content);
  backdrop.appendChild(dialog);
  modalRoot.innerHTML = '';
  modalRoot.appendChild(backdrop);

  document.body.style.overflow = 'hidden';

  const closeModal = () => {
    modalVersion += 1;
    document.removeEventListener('keydown', onEsc);
    document.body.style.overflow = '';
    modalRoot.innerHTML = '';
  };

  const onEsc = (event) => {
    if (event.key === 'Escape') closeModal();
  };

  closeBtn.onclick = closeModal;
  backdrop.onclick = (event) => {
    if (event.target === backdrop) closeModal();
  };
  document.addEventListener('keydown', onEsc);
  closeBtn.focus();

  const loadDetails = async () => {
    content.innerHTML =
      '<div class="search-spinner-wrap"><div class="spinner"></div><span>Загрузка информации о фильме...</span></div>';

    try {
      const movie = await fetchMovieDetails(movieId);
      if (modalVersion !== currentModalId) return;

      const genres = Array.isArray(movie.genres)
        ? movie.genres.map((g) => g.name).filter(Boolean).join(' · ')
        : '';
      const rating = formatRating(movie.vote_average);
      const active = isFavorite(movie.id);

      content.innerHTML = `
        <div class="modal-layout">
          <div class="modal-poster-wrap"></div>
          <div class="modal-info">
            <h2 class="modal-title">${escapeHtml(movie.title || 'Без названия')}</h2>
            ${
              movie.original_title && movie.original_title !== movie.title
                ? `<p class="modal-original-title">${escapeHtml(movie.original_title)}</p>`
                : ''
            }
            <div class="modal-facts">
              <span class="tabular-nums">Год: ${escapeHtml(formatYear(movie.release_date))}</span>
              <span>·</span>
              <span class="modal-rating tabular-nums">${rating === '—' ? 'TMDB: —' : `TMDB ★ ${rating}`}</span>
              <span>·</span>
              <span class="tabular-nums">${escapeHtml(formatRuntime(movie.runtime))}</span>
            </div>
            <p class="modal-genres">${genres ? `Жанры: ${escapeHtml(genres)}` : 'Жанры: не указаны'}</p>
            <p class="modal-overview">${escapeHtml(movie.overview?.trim() || 'Описание фильма на русском языке отсутствует.')}</p>
            <button type="button" class="btn btn--secondary modal-fav-btn ${active ? 'is-favorited' : ''}">
              ${active ? ICONS.heartFilled : ICONS.heart}
              <span>${active ? 'В избранном' : 'В избранное'}</span>
            </button>
          </div>
        </div>
      `;

      content.querySelector('.modal-poster-wrap').appendChild(createPosterMedia(movie.poster_path, movie.title, 'w500', ''));

      const favBtn = content.querySelector('.modal-fav-btn');
      favBtn.onclick = () => {
        const { added } = toggleFavorite(movie);
        favBtn.classList.toggle('is-favorited', added);
        favBtn.innerHTML = `${added ? ICONS.heartFilled : ICONS.heart}<span>${added ? 'В избранном' : 'В избранное'}</span>`;
        syncFavoritesUI();
        showToast(added ? 'Добавлено в избранное' : 'Удалено из избранного');
      };
    } catch (error) {
      if (modalVersion !== currentModalId) return;
      content.innerHTML = '';
      content.appendChild(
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
function createHeroBanner(movie) {
  const wrapper = document.createElement('section');
  wrapper.className = 'hero-wrapper';
  wrapper.setAttribute('aria-label', 'Рекомендуемый фильм');

  const backdropUrl = getBackdropUrl(movie.backdrop_path, 'w1280');
  const rating = formatRating(movie.vote_average);
  const active = isFavorite(movie.id);

  wrapper.innerHTML = `
    ${backdropUrl ? `<div class="hero-ambient" style="background-image: url('${backdropUrl}')"></div>` : ''}
    <div class="hero-banner">
      ${backdropUrl ? `<img class="hero-backdrop" src="${backdropUrl}" alt="${escapeHtml(movie.title)}" referrerpolicy="no-referrer" />` : ''}
      <div class="hero-scrim"></div>
      <div class="hero-content">
        <p class="hero-kicker">ВЫБОР ДНЯ</p>
        <h1 class="hero-title">${escapeHtml(movie.title || 'Без названия')}</h1>
        <div class="hero-meta">
          <span class="tabular-nums">${escapeHtml(formatYear(movie.release_date))}</span>
          <span>·</span>
          <span class="hero-rating tabular-nums">${rating === '—' ? 'Нет оценки' : `TMDB ★ ${rating}`}</span>
        </div>
        <p class="hero-overview">${escapeHtml(movie.overview?.trim() || 'Откройте карточку фильма, чтобы узнать жанры, длительность и описание.')}</p>
        <div class="hero-actions">
          <button type="button" class="btn btn--primary hero-details-btn">${ICONS.info}<span>Подробнее</span></button>
          <button type="button" class="btn btn--secondary hero-fav-btn ${active ? 'is-favorited' : ''}" data-movie-id="${movie.id}">
            ${active ? ICONS.heartFilled : ICONS.heart}
            <span>${active ? 'В избранном' : 'В избранное'}</span>
          </button>
        </div>
      </div>
    </div>
  `;

  const img = wrapper.querySelector('.hero-backdrop');
  if (img) img.onerror = () => img.remove();

  wrapper.querySelector('.hero-details-btn').onclick = () => openMovieModal(movie.id);
  wrapper.querySelector('.hero-fav-btn').onclick = () => {
    const { added } = toggleFavorite(movie);
    syncFavoritesUI();
    showToast(added ? 'Добавлено в избранное' : 'Удалено из избранного');
  };

  return wrapper;
}

// Секция фильмов с выводом по 10 штук и кнопкой «Показать ещё»
function createCatalogSection({ title, fetchPage, initialData }) {
  const section = document.createElement('section');
  section.className = 'catalog-section';
  section.innerHTML = `
    <div class="section-header">
      <h2 class="section-title">${escapeHtml(title)}</h2>
      <span class="section-meta tabular-nums"></span>
    </div>
    <div class="section-body"></div>
  `;

  const counter = section.querySelector('.section-meta');
  const body = section.querySelector('.section-body');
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

  const addMovies = (payload) => {
    const list = Array.isArray(payload?.results) ? payload.results : [];
    list.forEach((movie) => {
      if (movie?.id && !items.some((m) => m.id === movie.id)) {
        items.push(movie);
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

    moreWrap.hidden = !(visibleCount < items.length || apiPage < totalPages);
    moreBtn.disabled = loadingMore;
    moreBtn.textContent = loadingMore ? 'Загрузка...' : 'Показать ещё';
  };

  moreBtn.onclick = async () => {
    if (loadingMore) return;
    if (visibleCount + PAGE_STEP <= items.length || apiPage >= totalPages) {
      visibleCount = Math.min(visibleCount + PAGE_STEP, items.length);
      renderGrid();
      return;
    }

    loadingMore = true;
    renderGrid();
    try {
      const nextPayload = await fetchPage(apiPage + 1);
      addMovies(nextPayload);
      visibleCount = Math.min(visibleCount + PAGE_STEP, items.length);
    } catch (error) {
      showToast(error?.message || 'Не удалось загрузить дополнительные фильмы');
    } finally {
      loadingMore = false;
      renderGrid();
    }
  };

  addMovies(initialData);
  if (items.length === 0) {
    body.appendChild(createStatePanel({ title: 'Фильмы не найдены', text: 'В этой подборке пока нет доступных фильмов.' }));
  } else {
    visibleCount = Math.min(PAGE_STEP, items.length);
    body.append(grid, moreWrap);
    renderGrid();
  }

  return section;
}

// Страница «Главная»
async function renderHomePage(container, version) {
  container.innerHTML = '<div class="container"></div>';
  const pageWrap = container.firstElementChild;

  // Сначала показываем скелетоны на время загрузки
  pageWrap.innerHTML = '<div class="skeleton skeleton-hero"></div><section class="catalog-section"><div class="section-header"><h2 class="section-title">Популярные фильмы</h2></div></section>';
  pageWrap.querySelector('.catalog-section').appendChild(createSkeletonGrid(PAGE_STEP));

  try {
    // Загружаем популярные фильмы и фильмы в прокате одновременно
    const [popularRes, nowPlayingRes] = await Promise.all([
      fetchPopularMovies(1),
      fetchNowPlayingMovies(1),
    ]);
    if (routeVersion !== version) return;

    const popularList = popularRes?.results || [];
    const nowList = nowPlayingRes?.results || [];
    const heroMovie = nowList.find((m) => m.backdrop_path) || popularList.find((m) => m.backdrop_path) || nowList[0] || popularList[0];

    pageWrap.innerHTML = '';
    if (heroMovie) pageWrap.appendChild(createHeroBanner(heroMovie));

    pageWrap.appendChild(createCatalogSection({ title: 'Популярные фильмы', fetchPage: fetchPopularMovies, initialData: popularRes }));
    pageWrap.appendChild(createCatalogSection({ title: 'Фильмы в прокате', fetchPage: fetchNowPlayingMovies, initialData: nowPlayingRes }));
  } catch (error) {
    if (routeVersion !== version) return;
    pageWrap.innerHTML = '';
    pageWrap.appendChild(
      createStatePanel({
        title: 'Не удалось загрузить главную страницу',
        text: error?.message || 'Проверьте подключение к сети и попробуйте снова.',
        isError: true,
        actionLabel: 'Повторить',
        onAction: () => renderHomePage(container, version),
      })
    );
  } finally {
    hidePreloader();
  }
}

// Страница «Поиск»
function renderSearchPage(container, version) {
  container.innerHTML = `
    <div class="container">
      <div class="page-header">
        <h1 class="page-title">Поиск фильмов</h1>
        <p class="page-subtitle">Найдите любой фильм по названию и откройте подробную информацию.</p>
      </div>
      <div class="search-box-wrap">
        <form class="search-form" role="search">
          <span class="search-icon">${ICONS.search}</span>
          <input type="search" class="search-input" placeholder="Введите название фильма..." aria-label="Название фильма" autocomplete="off" />
          <button type="button" class="search-clear-btn" aria-label="Очистить поиск" hidden>${ICONS.close}</button>
          <button type="submit" class="btn btn--primary search-submit-btn">Поиск</button>
        </form>
        <div class="search-suggestions" hidden></div>
      </div>
      <div class="search-results"></div>
    </div>
  `;

  const form = container.querySelector('.search-form');
  const input = container.querySelector('.search-input');
  const clearBtn = container.querySelector('.search-clear-btn');
  const suggestionsBox = container.querySelector('.search-suggestions');
  const resultsArea = container.querySelector('.search-results');

  let debounceTimer = null;
  let searchCounter = 0;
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

      const parts = [formatYear(movie.release_date)];
      const rating = formatRating(movie.vote_average);
      if (rating !== '—') parts.push(`★ ${rating}`);
      if (movie.original_title && movie.original_title !== movie.title) parts.push(movie.original_title);

      item.innerHTML = `
        <div class="suggestion-thumb"></div>
        <div class="suggestion-info">
          <p class="suggestion-title">${escapeHtml(movie.title || 'Без названия')}</p>
          <div class="suggestion-meta tabular-nums">${escapeHtml(parts.join(' · '))}</div>
        </div>
      `;
      item.querySelector('.suggestion-thumb').appendChild(createPosterMedia(movie.poster_path, movie.title, 'w154', ''));
      item.onclick = () => {
        hideSuggestions();
        openMovieModal(movie.id);
      };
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

      moreBtn.onclick = async () => {
        if (loadingMore) return;
        loadingMore = true;
        moreBtn.disabled = true;
        moreBtn.textContent = 'Загрузка...';

        try {
          const payload = await searchMovies(currentQuery, currentPage + 1);
          if (routeVersion !== version) return;
          (payload?.results || []).forEach((m) => {
            if (m?.id && !resultsList.some((x) => x.id === m.id)) resultsList.push(m);
          });
          currentPage = payload?.page || currentPage + 1;
          totalPages = payload?.total_pages || totalPages;
        } catch (error) {
          showToast(error?.message || 'Ошибка при подгрузке результатов');
        } finally {
          loadingMore = false;
          renderResults();
        }
      };

      moreWrap.appendChild(moreBtn);
      resultsArea.appendChild(moreWrap);
    }
  };

  const executeSearch = async (rawQuery, showDropdown) => {
    const trimmed = rawQuery.trim();
    clearBtn.hidden = !rawQuery;
    searchCounter += 1;
    const requestId = searchCounter;

    if (!trimmed) {
      currentQuery = '';
      resultsList = [];
      hideSuggestions();
      renderPrompt();
      return;
    }

    currentQuery = trimmed;
    resultsArea.innerHTML = '<div class="search-spinner-wrap"><div class="spinner"></div><span>Ищем фильмы...</span></div>';

    if (showDropdown) {
      suggestionsBox.innerHTML = '<div class="suggestion-status">Поиск подсказок...</div>';
      suggestionsBox.hidden = false;
    }

    try {
      const payload = await searchMovies(trimmed, 1);
      // Игнорируем устаревший ответ, если пользователь уже ввёл другой запрос
      if (routeVersion !== version || searchCounter !== requestId) return;

      resultsList = payload?.results || [];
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
      if (routeVersion !== version || searchCounter !== requestId) return;
      hideSuggestions();
      resultsArea.innerHTML = '';
      resultsArea.appendChild(
        createStatePanel({
          title: 'Ошибка поиска',
          text: error?.message || 'Не удалось выполнить поиск фильмов.',
          isError: true,
          actionLabel: 'Повторить',
          onAction: () => executeSearch(trimmed, false),
        })
      );
    }
  };

  // Задержка ввода, чтобы не отправлять лишние запросы на сервер
  input.oninput = () => {
    clearBtn.hidden = !input.value;
    clearTimeout(debounceTimer);
    if (!input.value.trim()) {
      executeSearch('', false);
      return;
    }
    debounceTimer = setTimeout(() => executeSearch(input.value, true), 320);
  };

  form.onsubmit = (event) => {
    event.preventDefault();
    clearTimeout(debounceTimer);
    const val = input.value.trim();
    if (!val) {
      hideSuggestions();
      renderPrompt('Поисковый запрос пуст. Введите название фильма и нажмите «Поиск».');
      input.focus();
      return;
    }
    hideSuggestions();
    executeSearch(val, false);
  };

  clearBtn.onclick = () => {
    clearTimeout(debounceTimer);
    input.value = '';
    clearBtn.hidden = true;
    hideSuggestions();
    renderPrompt();
    input.focus();
  };

  document.addEventListener('click', (event) => {
    if (!container.querySelector('.search-box-wrap')?.contains(event.target)) {
      hideSuggestions();
    }
  });

  renderPrompt();
  setTimeout(() => input.focus(), 60);
}

// Страница «Избранное»
function renderFavoritesPage(container) {
  const favorites = getFavorites();
  container.innerHTML = `
    <div class="container">
      <div class="page-header">
        <h1 class="page-title">Избранное</h1>
        <p class="page-subtitle tabular-nums">${
          favorites.length > 0 ? `Сохранено фильмов: ${favorites.length}` : 'Ваша личная подборка фильмов'
        }</p>
      </div>
      <div class="favorites-body"></div>
    </div>
  `;

  const body = container.querySelector('.favorites-body');
  if (favorites.length === 0) {
    const emptyPanel = createStatePanel({
      title: 'Список избранного пуст',
      text: 'Добавляйте понравившиеся фильмы с главной страницы или из поиска, чтобы быстро возвращаться к ним.',
    });

    const actions = document.createElement('div');
    actions.className = 'favorites-actions';
    actions.innerHTML = `
      <button type="button" class="btn btn--primary" data-go="home">На главную</button>
      <button type="button" class="btn btn--secondary" data-go="search">Перейти к поиску</button>
    `;
    actions.querySelectorAll('button').forEach((btn) => {
      btn.onclick = () => navigate(btn.getAttribute('data-go'));
    });

    emptyPanel.appendChild(actions);
    body.appendChild(emptyPanel);
  } else {
    const grid = document.createElement('div');
    grid.className = 'movies-grid';
    favorites.forEach((movie) => grid.appendChild(createMovieCard(movie)));
    body.appendChild(grid);
  }
}

// Навигация между разделами сайта
function navigate(route) {
  const target = ROUTES.includes(route) ? route : 'home';
  if (location.hash !== `#${target}`) {
    location.hash = `#${target}`;
  } else {
    renderCurrentRoute();
  }
}

function renderNavigation() {
  const favCount = getFavorites().length;
  const header = document.getElementById('site-header');
  const mobileNav = document.getElementById('mobile-nav');

  if (header) {
    header.innerHTML = `
      <div class="container header-inner">
        <a href="#home" class="brand-lockup">
          <span class="brand-mark"><img src="/logo.png" alt="" class="brand-logo-img" /></span>
          <span class="brand-wordmark">IBW<span class="brand-accent">Frame</span></span>
        </a>
        <nav class="desktop-nav" aria-label="Основная навигация">
          <a href="#home" class="nav-link ${currentRoute === 'home' ? 'is-active' : ''}">Главная</a>
          <a href="#search" class="nav-link ${currentRoute === 'search' ? 'is-active' : ''}">Поиск</a>
          <a href="#favorites" class="nav-link ${currentRoute === 'favorites' ? 'is-active' : ''}">
            Избранное${favCount > 0 ? `<span class="nav-count">· ${favCount}</span>` : ''}
          </a>
        </nav>
        <div class="header-cta">
          <button type="button" class="btn btn--primary header-search-btn">${ICONS.search}<span>Найти фильм</span></button>
        </div>
      </div>
    `;
    header.querySelector('.header-search-btn').onclick = () => navigate('search');
  }

  if (mobileNav) {
    mobileNav.innerHTML = `
      <button type="button" class="mobile-nav-btn ${currentRoute === 'home' ? 'is-active' : ''}" data-route="home">${ICONS.home}<span>Главная</span></button>
      <button type="button" class="mobile-nav-btn ${currentRoute === 'search' ? 'is-active' : ''}" data-route="search">${ICONS.search}<span>Поиск</span></button>
      <button type="button" class="mobile-nav-btn ${currentRoute === 'favorites' ? 'is-active' : ''}" data-route="favorites">${ICONS.heart}<span>${favCount > 0 ? `Избранное (${favCount})` : 'Избранное'}</span></button>
    `;
    mobileNav.querySelectorAll('.mobile-nav-btn').forEach((btn) => {
      btn.onclick = () => navigate(btn.getAttribute('data-route'));
    });
  }
}

function renderCurrentRoute() {
  const main = document.getElementById('main-content');
  if (!main) return;

  routeVersion += 1;
  const hash = location.hash.replace(/^#\/?/, '').trim();
  currentRoute = ROUTES.includes(hash) ? hash : 'home';

  renderNavigation();
  window.scrollTo(0, 0);

  if (currentRoute === 'search') {
    renderSearchPage(main, routeVersion);
    hidePreloader();
  } else if (currentRoute === 'favorites') {
    renderFavoritesPage(main);
    hidePreloader();
  } else {
    renderHomePage(main, routeVersion);
  }
}

// Запуск приложения при загрузке страницы
document.addEventListener('DOMContentLoaded', () => {
  const offlineBanner = document.getElementById('offline-banner');
  const syncNetwork = () => {
    if (offlineBanner) offlineBanner.hidden = navigator.onLine;
  };
  syncNetwork();
  window.addEventListener('online', syncNetwork);
  window.addEventListener('offline', syncNetwork);

  // Страховка на случай медленного ответа API, чтобы прелоадер не висел бесконечно
  setTimeout(hidePreloader, 2500);

  window.addEventListener('hashchange', renderCurrentRoute);

  if (!location.hash) {
    location.replace('#home');
  }
  renderCurrentRoute();
});
