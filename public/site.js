const equipment = {
  'nanlite-fc': 'Refletor LED bicolor para montar a luz principal do set e adaptar a temperatura de cor à cena.',
  amaran: 'Painel LED flexível RGB para criar uma fonte difusa em entrevistas, publicidade e sets com espaço limitado.',
  godox: 'Refletor LED RGB compacto para recortes, fundos e pontos de cor em cena.',
  'nanlite-fs': 'Refletor LED RGB para trabalhar com luz branca ou criar recortes e efeitos de cor.',
  century: 'Tripés Century, girafas e acessórios de grip para posicionar luzes, difusores e rebatedores.',
  aputure: 'Mini painel LED RGB para detalhes, contraluz e pontos de cor em espaços apertados.'
};

const config = window.ACTION_CONFIG || {};
const equipmentCatalog = new Map();
let servicesCatalog = [];
let projectsCatalog = [];
let leadSaver = null;
let leadInitError = '';
let leadInitDone = false;
let resolveLeadInit = null;
const leadInitPromise = new Promise((resolve) => {
  resolveLeadInit = resolve;
});

function hasRealConfigValue(val) {
  return typeof val === 'string' && val.trim() !== '' && val.trim() !== 'COLE_AQUI';
}

function isCloudinaryReady() {
  const cl = config.cloudinary;
  return Boolean(cl && hasRealConfigValue(cl.cloudName));
}

function resolveRawPhotoUrl(photo) {
  if (!photo) return '';
  if (typeof photo === 'string') return photo.trim();
  const raw = typeof photo.url === 'string'
    ? photo.url.trim()
    : (typeof photo.secure_url === 'string' ? photo.secure_url.trim() : '');
  if (raw.startsWith('http://res.cloudinary.com/')) {
    return 'https://' + raw.slice('http://'.length);
  }
  return raw;
}

function cloudinaryUrl(photo, width) {
  if (!photo) return '';
  const rawUrl = resolveRawPhotoUrl(photo);
  const publicId = typeof photo === 'object' && typeof photo.publicId === 'string' ? photo.publicId.trim() : '';
  if (publicId && isCloudinaryReady()) {
    const idx = rawUrl.indexOf('/image/upload/');
    if (idx !== -1) {
      return (
        rawUrl.slice(0, idx + '/image/upload/'.length) +
        `f_auto,q_auto,w_${width}/` +
        rawUrl.slice(idx + '/image/upload/'.length)
      );
    }
    return `https://res.cloudinary.com/${encodeURIComponent(config.cloudinary.cloudName.trim())}/image/upload/f_auto,q_auto,w_${width}/${publicId}`;
  }
  return rawUrl;
}

function getWhatsappDigits() {
  const raw = hasRealConfigValue(config.whatsappNumber) ? config.whatsappNumber : '5521999999999';
  const digits = String(raw).replace(/\D/g, '');
  return digits || '5521999999999';
}

function applyContactConfig() {
  const footerPhone = document.querySelector('#footer-phone');
  const waDigits = getWhatsappDigits();
  if (footerPhone) {
    footerPhone.href = 'tel:+' + waDigits;
    if (hasRealConfigValue(config.phoneDisplay)) {
      footerPhone.textContent = config.phoneDisplay.trim();
    }
  }
  if (hasRealConfigValue(config.instagramUrl)) {
    const igHref = config.instagramUrl.trim();
    document.querySelectorAll('a[href="https://www.instagram.com/actionn.film/"]').forEach((link) => {
      link.href = igHref;
    });
  }
}

applyContactConfig();

const navigation = document.querySelector('.main-nav');
const menuButton = document.querySelector('.menu-toggle');

function setMenu(open) {
  navigation.classList.toggle('open', open);
  menuButton.setAttribute('aria-expanded', String(open));
  menuButton.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
}

menuButton.addEventListener('click', () => setMenu(menuButton.getAttribute('aria-expanded') === 'false'));
navigation.addEventListener('click', (event) => {
  const link = event.target.closest('a');
  if (!link) return;
  setMenu(false);
  navigation.querySelectorAll('a').forEach((a) => a.classList.toggle('is-active', a === link));
});

const catalogSection = document.querySelector('#equipamentos');
const filterRow = document.querySelector('.filter-row');
const brandFilterRow = document.querySelector('#brand-filter-row');
const brandFilterGroup = document.querySelector('#brand-filter-group');
const mobileCategorySelect = document.querySelector('#mobile-category-select');
const mobileBrandSelect = document.querySelector('#mobile-brand-select');
const equipmentSearchInput = document.querySelector('#equipment-search');
const equipmentSearchClear = document.querySelector('#equipment-search-clear');
const equipmentEmptyState = document.querySelector('#equipment-empty-state');
const productGrid = document.querySelector('.product-grid');
const filterStatus = document.querySelector('#filter-status');
const equipmentRange = document.querySelector('#equipment-range');
const equipmentPagination = document.querySelector('#equipment-pagination');

const PAGE_SIZE = 5;
const EQUIPMENT_PAGE_SIZE = PAGE_SIZE;
let currentEquipmentFilter = 'all';
let currentBrandFilter = 'all';
let currentSearchQuery = '';
let currentServiceFilter = 'all';
let currentServiceSearchQuery = '';
let equipmentCurrentPage = 1;
let servicesCurrentPage = 1;
let projectsCurrentPage = 1;

const KNOWN_BRANDS = {
  amaran: 'amaran',
  aputure: 'Aputure',
  arri: 'ARRI',
  astera: 'Astera',
  avenger: 'Avenger',
  blackmagic: 'Blackmagic',
  canon: 'Canon',
  dedolight: 'Dedolight',
  dji: 'DJI',
  godox: 'Godox',
  hollyland: 'Hollyland',
  kino: 'Kino Flo',
  kupo: 'Kupo',
  litepanels: 'Litepanels',
  manfrotto: 'Manfrotto',
  matthews: 'Matthews',
  nanlite: 'Nanlite',
  nanlux: 'Nanlux',
  profoto: 'Profoto',
  quasar: 'Quasar',
  red: 'RED',
  sachtler: 'Sachtler',
  sennheiser: 'Sennheiser',
  smallrig: 'SmallRig',
  sony: 'Sony',
  teradek: 'Teradek',
  zeiss: 'ZEISS'
};

function normalizeSearchText(val) {
  return String(val || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function detectEquipmentBrand(item) {
  const explicit = item && typeof item.brand === 'string' ? item.brand.trim() : '';
  if (explicit) {
    return { slug: normalizeSearchText(explicit).replace(/[^a-z0-9]+/g, '-'), label: explicit };
  }
  const title = item && typeof item.title === 'string' ? item.title.trim() : '';
  const firstWord = normalizeSearchText(title.split(/[\s\-/]+/)[0] || '');
  if (firstWord && KNOWN_BRANDS[firstWord]) {
    return { slug: firstWord, label: KNOWN_BRANDS[firstWord] };
  }
  return { slug: '', label: '' };
}

function syncCategoryControls() {
  if (filterRow) {
    [...filterRow.querySelectorAll('button[data-filter]')].forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.filter === currentEquipmentFilter));
    });
  }
  if (mobileCategorySelect) {
    mobileCategorySelect.value = currentEquipmentFilter;
  }
}

function syncBrandControls() {
  if (brandFilterRow) {
    [...brandFilterRow.querySelectorAll('button[data-brand]')].forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.brand === currentBrandFilter));
    });
  }
  if (mobileBrandSelect) {
    mobileBrandSelect.value = currentBrandFilter;
  }
}

function rebuildBrandFiltersFromDom() {
  const brandMap = new Map();
  const products = [...productGrid.querySelectorAll('[data-product]')];
  products.forEach((product) => {
    const slug = (product.dataset.brand || '').trim();
    if (!slug) return;
    if (!brandMap.has(slug)) {
      const item = equipmentCatalog.get(product.dataset.product);
      const label = (item && item.brandLabel) || KNOWN_BRANDS[slug] || slug.charAt(0).toUpperCase() + slug.slice(1);
      brandMap.set(slug, label);
    }
  });

  const sortedBrands = [...brandMap.entries()].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'));

  if (brandFilterRow) {
    brandFilterRow.replaceChildren();
    const allBtn = document.createElement('button');
    allBtn.type = 'button';
    allBtn.dataset.brand = 'all';
    allBtn.setAttribute('aria-pressed', String(currentBrandFilter === 'all'));
    allBtn.textContent = 'Todas';
    brandFilterRow.append(allBtn);

    sortedBrands.forEach(([slug, label]) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.brand = slug;
      btn.setAttribute('aria-pressed', String(currentBrandFilter === slug));
      btn.textContent = label;
      brandFilterRow.append(btn);
    });
  }

  if (brandFilterGroup) {
    brandFilterGroup.hidden = sortedBrands.length === 0;
  }

  if (mobileBrandSelect) {
    mobileBrandSelect.replaceChildren();
    const defaultOpt = document.createElement('option');
    defaultOpt.value = 'all';
    defaultOpt.textContent = 'Marcas';
    mobileBrandSelect.append(defaultOpt);
    sortedBrands.forEach(([slug, label]) => {
      const opt = document.createElement('option');
      opt.value = slug;
      opt.textContent = label;
      mobileBrandSelect.append(opt);
    });
    mobileBrandSelect.hidden = sortedBrands.length === 0;
    mobileBrandSelect.value = brandMap.has(currentBrandFilter) ? currentBrandFilter : 'all';
  }
}

function syncMobileCategorySelectFromFilterRow() {
  if (!mobileCategorySelect || !filterRow) return;
  mobileCategorySelect.replaceChildren();
  const btns = [...filterRow.querySelectorAll('button[data-filter]')];
  btns.forEach((btn) => {
    const opt = document.createElement('option');
    opt.value = btn.dataset.filter || 'all';
    opt.textContent = opt.value === 'all' ? 'Categorias' : btn.textContent;
    mobileCategorySelect.append(opt);
  });
  mobileCategorySelect.value = currentEquipmentFilter;
}

function getPageTokens(current, total) {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const tokens = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) tokens.push('...');
  for (let p = start; p <= end; p += 1) tokens.push(p);
  if (end < total - 1) tokens.push('...');
  tokens.push(total);
  return tokens;
}

function scrollToSection(sectionEl) {
  if (!sectionEl || typeof sectionEl.scrollIntoView !== 'function') return;
  const reduceMotion = typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  sectionEl.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
}

function renderPaginationBar({
  navEl,
  rangeEl,
  footerEl = null,
  totalItems,
  pageSize = PAGE_SIZE,
  currentPage,
  totalPages,
  startIdx,
  endIdx,
  singular,
  plural,
  emptyText,
  onPageChange
}) {
  if (rangeEl) {
    if (totalItems === 0) {
      rangeEl.textContent = emptyText;
    } else if (totalItems <= pageSize) {
      rangeEl.textContent = totalItems === 1 ? `1 ${singular}` : `${totalItems} ${plural}`;
    } else {
      rangeEl.textContent = `Mostrando ${startIdx + 1}–${endIdx} de ${totalItems} ${plural}`;
    }
  }

  if (footerEl) {
    footerEl.hidden = totalPages <= 1;
  }

  if (!navEl) return;
  navEl.replaceChildren();
  if (totalPages <= 1) {
    navEl.hidden = true;
    return;
  }

  navEl.hidden = false;

  const makeBtn = (label, targetPage, { disabled = false, current = false, ariaLabel = '' } = {}) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'page-btn';
    btn.textContent = label;
    btn.disabled = disabled;
    if (current) btn.setAttribute('aria-current', 'page');
    if (ariaLabel) btn.setAttribute('aria-label', ariaLabel);
    if (!disabled && !current) {
      btn.addEventListener('click', () => onPageChange(targetPage));
    }
    return btn;
  };

  navEl.append(
    makeBtn('← Anterior', currentPage - 1, {
      disabled: currentPage <= 1,
      ariaLabel: 'Página anterior'
    })
  );

  getPageTokens(currentPage, totalPages).forEach((token) => {
    if (token === '...') {
      const span = document.createElement('span');
      span.className = 'page-ellipsis';
      span.setAttribute('aria-hidden', 'true');
      span.textContent = '…';
      navEl.append(span);
      return;
    }
    navEl.append(
      makeBtn(String(token), token, {
        current: token === currentPage,
        ariaLabel: `Página ${token}`
      })
    );
  });

  navEl.append(
    makeBtn('Próxima →', currentPage + 1, {
      disabled: currentPage >= totalPages,
      ariaLabel: 'Próxima página'
    })
  );
}

function applyEquipmentView({ announce = false, scrollToTop = false } = {}) {
  const products = [...productGrid.querySelectorAll('[data-product]')];
  const queryNorm = normalizeSearchText(currentSearchQuery);

  const matching = products.filter((product) => {
    if (currentEquipmentFilter !== 'all' && product.dataset.category !== currentEquipmentFilter) {
      return false;
    }
    if (currentBrandFilter !== 'all' && (product.dataset.brand || '') !== currentBrandFilter) {
      return false;
    }
    if (queryNorm) {
      const key = product.dataset.product;
      const item = equipmentCatalog.get(key);
      const titleEl = product.querySelector('h3');
      const typeEl = product.querySelector('.product-type');
      const haystack = normalizeSearchText([
        item ? item.title : (titleEl ? titleEl.textContent : ''),
        item ? item.subtitle : '',
        item ? item.categoryName : (typeEl ? typeEl.textContent : ''),
        item ? item.brandLabel : (product.dataset.brand || ''),
        item ? item.description : (equipment[key] || '')
      ].filter(Boolean).join(' '));
      if (!haystack.includes(queryNorm)) return false;
    }
    return true;
  });

  const totalItems = matching.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / EQUIPMENT_PAGE_SIZE));
  if (equipmentCurrentPage > totalPages) equipmentCurrentPage = totalPages;
  if (equipmentCurrentPage < 1) equipmentCurrentPage = 1;

  const startIdx = (equipmentCurrentPage - 1) * EQUIPMENT_PAGE_SIZE;
  const endIdx = Math.min(startIdx + EQUIPMENT_PAGE_SIZE, totalItems);
  const visibleSet = new Set(matching.slice(startIdx, endIdx));

  products.forEach((product) => {
    product.hidden = !visibleSet.has(product);
  });

  if (equipmentEmptyState) {
    equipmentEmptyState.hidden = totalItems > 0;
  }

  renderPaginationBar({
    navEl: equipmentPagination,
    rangeEl: equipmentRange,
    totalItems,
    pageSize: EQUIPMENT_PAGE_SIZE,
    currentPage: equipmentCurrentPage,
    totalPages,
    startIdx,
    endIdx,
    singular: 'equipamento',
    plural: 'equipamentos',
    emptyText: 'Nenhum equipamento encontrado.',
    onPageChange: (targetPage) => {
      equipmentCurrentPage = targetPage;
      applyEquipmentView({ scrollToTop: true });
    }
  });

  if (announce && filterStatus) {
    if (totalItems === 0) {
      filterStatus.textContent = 'Nenhum item exibido.';
    } else if (totalPages > 1) {
      filterStatus.textContent = `Mostrando ${startIdx + 1} a ${endIdx} de ${totalItems} itens (página ${equipmentCurrentPage} de ${totalPages}).`;
    } else {
      filterStatus.textContent = totalItems === 1 ? '1 item exibido.' : totalItems + ' itens exibidos.';
    }
  }

  if (scrollToTop) scrollToSection(catalogSection);
}

const servicesSectionEl = document.querySelector('#servicos');
const serviceFilterRow = document.querySelector('#service-filter-row');
const serviceFilterGroup = document.querySelector('#service-filter-group');
const mobileServiceCategorySelect = document.querySelector('#mobile-service-category-select');
const servicesMobileFilters = document.querySelector('#services-mobile-filters');
const servicesSearchInput = document.querySelector('#services-search');
const servicesSearchClear = document.querySelector('#services-search-clear');
const servicesEmptyState = document.querySelector('#services-empty-state');
const servicesFilterStatus = document.querySelector('#services-filter-status');
const servicesRangeEl = document.querySelector('#services-range');
const servicesPaginationEl = document.querySelector('#services-pagination');

const STATIC_SERVICES_DATA = {
  locacao: {
    categoryName: 'LOCAÇÃO',
    title: 'Locação',
    description: 'Iluminação, grip e elétrica montados em um pacote de acordo com o seu plano de filmagem.'
  },
  gaffer: {
    categoryName: 'EQUIPE DE SET',
    title: 'Gaffer e equipe de luz',
    description: 'Planejamento com a direção de fotografia, montagem e operação da iluminação durante a diária.'
  },
  'direcao-fotografia': {
    categoryName: 'DIREÇÃO',
    title: 'Direção de fotografia',
    description: 'Concepção visual, escolhas de câmera e iluminação, do briefing à captação.'
  }
};

function syncServiceCategoryControls() {
  if (serviceFilterRow) {
    [...serviceFilterRow.querySelectorAll('button[data-service-filter]')].forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.serviceFilter === currentServiceFilter));
    });
  }
  if (mobileServiceCategorySelect) {
    mobileServiceCategorySelect.value = currentServiceFilter;
  }
}

function syncMobileServiceCategorySelect() {
  if (!mobileServiceCategorySelect || !serviceFilterRow) return;
  mobileServiceCategorySelect.replaceChildren();
  const btns = [...serviceFilterRow.querySelectorAll('button[data-service-filter]')];
  btns.forEach((btn) => {
    const opt = document.createElement('option');
    opt.value = btn.dataset.serviceFilter || 'all';
    opt.textContent = opt.value === 'all' ? 'Categorias' : btn.textContent;
    mobileServiceCategorySelect.append(opt);
  });
  mobileServiceCategorySelect.value = currentServiceFilter;
  const hasCategories = btns.length > 1;
  if (servicesMobileFilters) servicesMobileFilters.hidden = !hasCategories;
  if (serviceFilterGroup) serviceFilterGroup.hidden = false;
}

function createServicePlaceholderSvg(title) {
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('width', '36');
  svg.setAttribute('height', '36');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.5');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  const norm = normalizeSearchText(title);
  const addPath = (tag, attrs) => {
    const el = document.createElementNS(svgNS, tag);
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
    svg.append(el);
  };

  if (norm.includes('gaffer') || norm.includes('luz') || norm.includes('iluminacao') || norm.includes('eletric')) {
    addPath('path', { d: 'M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5' });
    addPath('path', { d: 'M9 18h6' });
    addPath('path', { d: 'M10 22h4' });
  } else if (norm.includes('direcao') || norm.includes('fotografia') || norm.includes('camera') || norm.includes('video')) {
    addPath('path', { d: 'M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z' });
    addPath('circle', { cx: '12', cy: '13', r: '3' });
  } else {
    addPath('path', { d: 'm7.5 4.27 9 5.15' });
    addPath('path', { d: 'M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z' });
    addPath('path', { d: 'm3.3 7 8.7 5 8.7-5' });
    addPath('path', { d: 'M12 22V12' });
  }
  return svg;
}

function applyServicesView({ announce = false, scrollToTop = false } = {}) {
  const listEl = document.querySelector('.services-list');
  if (!listEl) return;
  const items = [...listEl.querySelectorAll('article')];
  const queryNorm = normalizeSearchText(currentServiceSearchQuery);

  const matching = items.filter((article) => {
    if (currentServiceFilter !== 'all' && (article.dataset.serviceCategory || '') !== currentServiceFilter) {
      return false;
    }
    if (queryNorm) {
      const idxAttr = article.dataset.serviceIndex;
      const svc = idxAttr !== undefined ? servicesCatalog[Number(idxAttr)] : null;
      const titleEl = article.querySelector('h3');
      const typeEl = article.querySelector('.product-type');
      const descEl = article.querySelector('.service-card-desc');
      const haystack = normalizeSearchText([
        svc ? svc.title : (titleEl ? titleEl.textContent : ''),
        svc ? svc.subtitle : '',
        svc ? svc.categoryName : (typeEl ? typeEl.textContent : ''),
        svc ? svc.description : (descEl ? descEl.textContent : ''),
        svc ? svc.notes : ''
      ].filter(Boolean).join(' '));
      if (!haystack.includes(queryNorm)) return false;
    }
    return true;
  });

  const totalItems = matching.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));
  if (servicesCurrentPage > totalPages) servicesCurrentPage = totalPages;
  if (servicesCurrentPage < 1) servicesCurrentPage = 1;

  const startIdx = (servicesCurrentPage - 1) * PAGE_SIZE;
  const endIdx = Math.min(startIdx + PAGE_SIZE, totalItems);
  const visibleSet = new Set(matching.slice(startIdx, endIdx));

  items.forEach((article) => {
    article.hidden = !visibleSet.has(article);
  });

  if (servicesEmptyState) {
    servicesEmptyState.hidden = totalItems > 0;
  }

  renderPaginationBar({
    navEl: servicesPaginationEl,
    rangeEl: servicesRangeEl,
    totalItems,
    pageSize: PAGE_SIZE,
    currentPage: servicesCurrentPage,
    totalPages,
    startIdx,
    endIdx,
    singular: 'serviço',
    plural: 'serviços',
    emptyText: 'Nenhum serviço encontrado.',
    onPageChange: (targetPage) => {
      servicesCurrentPage = targetPage;
      applyServicesView({ scrollToTop: true });
    }
  });

  if (announce && servicesFilterStatus) {
    if (totalItems === 0) {
      servicesFilterStatus.textContent = 'Nenhum serviço exibido.';
    } else if (totalPages > 1) {
      servicesFilterStatus.textContent = `Mostrando ${startIdx + 1} a ${endIdx} de ${totalItems} serviços (página ${servicesCurrentPage} de ${totalPages}).`;
    } else {
      servicesFilterStatus.textContent = totalItems === 1 ? '1 serviço exibido.' : `${totalItems} serviços exibidos.`;
    }
  }

  if (scrollToTop) scrollToSection(servicesSectionEl);
}

const projectsSectionEl = document.querySelector('#projetos');
const projectsFooterEl = document.querySelector('#projects-footer');
const projectsRangeEl = document.querySelector('#projects-range');
const projectsPaginationEl = document.querySelector('#projects-pagination');

function applyProjectsView({ scrollToTop = false } = {}) {
  const gridEl = document.querySelector('.project-grid');
  if (!gridEl) return;
  const items = [...gridEl.querySelectorAll('article')];
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));
  if (projectsCurrentPage > totalPages) projectsCurrentPage = totalPages;
  if (projectsCurrentPage < 1) projectsCurrentPage = 1;

  const startIdx = (projectsCurrentPage - 1) * PAGE_SIZE;
  const endIdx = Math.min(startIdx + PAGE_SIZE, totalItems);
  const visibleSet = new Set(items.slice(startIdx, endIdx));

  items.forEach((article) => {
    article.hidden = !visibleSet.has(article);
  });

  renderPaginationBar({
    navEl: projectsPaginationEl,
    rangeEl: projectsRangeEl,
    footerEl: projectsFooterEl,
    totalItems,
    pageSize: PAGE_SIZE,
    currentPage: projectsCurrentPage,
    totalPages,
    startIdx,
    endIdx,
    singular: 'projeto',
    plural: 'projetos',
    emptyText: 'Nenhum projeto encontrado.',
    onPageChange: (targetPage) => {
      projectsCurrentPage = targetPage;
      applyProjectsView({ scrollToTop: true });
    }
  });

  if (scrollToTop) scrollToSection(projectsSectionEl);
}

filterRow.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-filter]');
  if (!button) return;
  currentEquipmentFilter = button.dataset.filter || 'all';
  equipmentCurrentPage = 1;
  syncCategoryControls();
  applyEquipmentView({ announce: true });
});

if (brandFilterRow) {
  brandFilterRow.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-brand]');
    if (!button) return;
    currentBrandFilter = button.dataset.brand || 'all';
    equipmentCurrentPage = 1;
    syncBrandControls();
    applyEquipmentView({ announce: true });
  });
}

if (mobileCategorySelect) {
  mobileCategorySelect.addEventListener('change', () => {
    currentEquipmentFilter = mobileCategorySelect.value || 'all';
    equipmentCurrentPage = 1;
    syncCategoryControls();
    applyEquipmentView({ announce: true });
  });
}

if (mobileBrandSelect) {
  mobileBrandSelect.addEventListener('change', () => {
    currentBrandFilter = mobileBrandSelect.value || 'all';
    equipmentCurrentPage = 1;
    syncBrandControls();
    applyEquipmentView({ announce: true });
  });
}

if (equipmentSearchInput) {
  equipmentSearchInput.addEventListener('input', () => {
    currentSearchQuery = equipmentSearchInput.value || '';
    if (equipmentSearchClear) equipmentSearchClear.hidden = !currentSearchQuery;
    equipmentCurrentPage = 1;
    applyEquipmentView({ announce: true });
  });
}

if (equipmentSearchClear && equipmentSearchInput) {
  equipmentSearchClear.addEventListener('click', () => {
    equipmentSearchInput.value = '';
    currentSearchQuery = '';
    equipmentSearchClear.hidden = true;
    equipmentCurrentPage = 1;
    applyEquipmentView({ announce: true });
    equipmentSearchInput.focus();
  });
}

if (serviceFilterRow) {
  serviceFilterRow.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-service-filter]');
    if (!button) return;
    currentServiceFilter = button.dataset.serviceFilter || 'all';
    servicesCurrentPage = 1;
    syncServiceCategoryControls();
    applyServicesView({ announce: true });
  });
}

if (mobileServiceCategorySelect) {
  mobileServiceCategorySelect.addEventListener('change', () => {
    currentServiceFilter = mobileServiceCategorySelect.value || 'all';
    servicesCurrentPage = 1;
    syncServiceCategoryControls();
    applyServicesView({ announce: true });
  });
}

if (servicesSearchInput) {
  servicesSearchInput.addEventListener('input', () => {
    currentServiceSearchQuery = servicesSearchInput.value || '';
    if (servicesSearchClear) servicesSearchClear.hidden = !currentServiceSearchQuery;
    servicesCurrentPage = 1;
    applyServicesView({ announce: true });
  });
}

if (servicesSearchClear && servicesSearchInput) {
  servicesSearchClear.addEventListener('click', () => {
    servicesSearchInput.value = '';
    currentServiceSearchQuery = '';
    servicesSearchClear.hidden = true;
    servicesCurrentPage = 1;
    applyServicesView({ announce: true });
    servicesSearchInput.focus();
  });
}

rebuildBrandFiltersFromDom();
syncMobileCategorySelectFromFilterRow();
syncMobileServiceCategorySelect();
applyEquipmentView();
applyServicesView();
applyProjectsView();

const productDialog = document.querySelector('#product-dialog');
const quoteDialog = document.querySelector('#quote-dialog');
const detailDialog = document.querySelector('#detail-dialog');
const productTitle = document.querySelector('#product-title');
const productImage = document.querySelector('#product-image');
const productCategory = document.querySelector('#product-category');
const productDescription = document.querySelector('#product-description');
const addProduct = document.querySelector('#add-product');
const selected = new Set();
const quoteForm = document.querySelector('#quote-form');
const selection = document.querySelector('#quote-selection');
const selectedItems = document.querySelector('#selected-items');

// Inject gallery thumbs, caption, and notes containers inside #product-dialog (hidden by default)
const productThumbs = document.createElement('div');
productThumbs.className = 'dialog-gallery-thumbs';
productThumbs.hidden = true;
const productCaption = document.createElement('p');
productCaption.className = 'dialog-caption';
productCaption.hidden = true;
productImage.after(productThumbs, productCaption);

const productNotesBox = document.createElement('div');
productNotesBox.className = 'dialog-notes';
productNotesBox.hidden = true;
const productNotesTitle = document.createElement('p');
productNotesTitle.className = 'dialog-notes-title';
productNotesTitle.textContent = 'Observações';
const productNotesText = document.createElement('p');
productNotesText.className = 'dialog-notes-text';
productNotesBox.append(productNotesTitle, productNotesText);
productDescription.after(productNotesBox);

[productDialog, quoteDialog, detailDialog].filter(Boolean).forEach((dialog) => {
  dialog.querySelector('.dialog-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  });
});

function renderDialogGallery(imgEl, thumbsEl, captionEl, photos, altFallback) {
  const validPhotos = Array.isArray(photos) ? photos.filter((p) => p && p.url) : [];
  thumbsEl.replaceChildren();

  function selectPhoto(index) {
    const active = validPhotos[index];
    if (!active) return;
    imgEl.src = cloudinaryUrl(active, 1100);
    imgEl.alt = active.caption || altFallback || '';
    imgEl.hidden = false;

    if (active.caption) {
      captionEl.textContent = active.caption;
      captionEl.hidden = false;
    } else {
      captionEl.textContent = '';
      captionEl.hidden = true;
    }

    const thumbBtns = [...thumbsEl.querySelectorAll('.dialog-thumb')];
    thumbBtns.forEach((btn, i) => {
      if (i === index) btn.setAttribute('aria-current', 'true');
      else btn.removeAttribute('aria-current');
    });
  }

  if (validPhotos.length === 0) {
    imgEl.removeAttribute('src');
    imgEl.hidden = true;
    thumbsEl.hidden = true;
    captionEl.textContent = '';
    captionEl.hidden = true;
    return;
  }

  if (validPhotos.length > 1) {
    validPhotos.forEach((photo, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dialog-thumb';
      btn.setAttribute('aria-label', `Ver foto ${idx + 1}`);
      const img = document.createElement('img');
      img.src = cloudinaryUrl(photo, 240);
      img.alt = '';
      btn.append(img);
      btn.addEventListener('click', () => selectPhoto(idx));
      thumbsEl.append(btn);
    });
    thumbsEl.hidden = false;
  } else {
    thumbsEl.hidden = true;
  }

  selectPhoto(0);
}

productGrid.addEventListener('click', (event) => {
  const addBtn = event.target.closest('.quick-add-btn');
  if (addBtn) {
    const product = addBtn.closest('[data-product]');
    const name = addBtn.dataset.addName || (product && product.querySelector('h3') ? product.querySelector('h3').textContent : '');
    if (!name) return;
    if (selected.has(name)) selected.delete(name);
    else selected.add(name);
    renderSelection();
    return;
  }

  const trigger = event.target.closest('.product-trigger, .product-text-trigger');
  if (!trigger) return;
  const product = trigger.closest('[data-product]');
  if (!product) return;

  const key = product.dataset.product;
  const item = equipmentCatalog.get(key);
  const name = item ? item.title : product.querySelector('h3').textContent;
  const categoryLabel = item ? item.categoryName : product.querySelector('.product-type').textContent;
  const descriptionText = item ? item.description : equipment[key] || '';
  const notesText = item ? item.notes : '';
  const imgEl = product.querySelector('img');
  const imgSrc = imgEl ? imgEl.getAttribute('src') : '';
  const photos = item && Array.isArray(item.photos) && item.photos.length
    ? item.photos
    : (imgSrc ? [{ url: imgSrc, publicId: '', caption: '' }] : []);

  productTitle.textContent = name;
  productCategory.textContent = (categoryLabel || '').toUpperCase();
  productDescription.textContent = descriptionText;
  productDescription.hidden = !descriptionText;

  if (notesText && notesText.trim()) {
    productNotesText.textContent = notesText;
    productNotesBox.hidden = false;
  } else {
    productNotesText.textContent = '';
    productNotesBox.hidden = true;
  }

  renderDialogGallery(productImage, productThumbs, productCaption, photos, name);
  addProduct.firstChild.textContent = selected.has(name) ? 'Ver orçamento ' : 'Incluir no orçamento ';
  productDialog.showModal();
});

function openDetailDialog({ categoryLabel, title, description, notes, photos }) {
  if (!detailDialog) return;
  const dImg = document.querySelector('#detail-image');
  const dThumbs = document.querySelector('#detail-thumbs');
  const dCaption = document.querySelector('#detail-caption');
  const dCat = document.querySelector('#detail-category');
  const dTitle = document.querySelector('#detail-title');
  const dDesc = document.querySelector('#detail-description');
  const dNotesBox = document.querySelector('#detail-notes-box');
  const dNotes = document.querySelector('#detail-notes');

  if (categoryLabel) {
    dCat.textContent = categoryLabel.toUpperCase();
    dCat.hidden = false;
  } else {
    dCat.textContent = '';
    dCat.hidden = true;
  }

  dTitle.textContent = title || '';

  if (description) {
    dDesc.textContent = description;
    dDesc.hidden = false;
  } else {
    dDesc.textContent = '';
    dDesc.hidden = true;
  }

  if (notes && notes.trim()) {
    dNotes.textContent = notes;
    dNotesBox.hidden = false;
  } else {
    dNotes.textContent = '';
    dNotesBox.hidden = true;
  }

  renderDialogGallery(dImg, dThumbs, dCaption, photos, title);
  detailDialog.showModal();
}

const servicesListEl = document.querySelector('.services-list');
const projectGridEl = document.querySelector('.project-grid');

if (servicesListEl) {
  servicesListEl.addEventListener('click', (event) => {
    const addBtn = event.target.closest('.quick-add-btn');
    if (addBtn) {
      const card = addBtn.closest('article');
      const name = addBtn.dataset.addName || (card && card.querySelector('h3') ? card.querySelector('h3').textContent : '');
      if (!name) return;
      if (selected.has(name)) selected.delete(name);
      else selected.add(name);
      renderSelection();
      return;
    }

    const trigger = event.target.closest('.service-trigger, .service-text-trigger, .service-details-btn');
    if (!trigger) return;

    if (trigger.dataset.serviceIndex !== undefined) {
      const idx = Number(trigger.dataset.serviceIndex);
      const svc = servicesCatalog[idx];
      if (!svc) return;
      openDetailDialog({
        categoryLabel: svc.categoryName || 'SERVIÇOS',
        title: svc.title,
        description: svc.description || svc.subtitle || '',
        notes: svc.notes || '',
        photos: svc.photos || []
      });
      return;
    }

    const staticKey = trigger.dataset.serviceStatic;
    if (staticKey && STATIC_SERVICES_DATA[staticKey]) {
      const svc = STATIC_SERVICES_DATA[staticKey];
      openDetailDialog({
        categoryLabel: svc.categoryName,
        title: svc.title,
        description: svc.description,
        notes: '',
        photos: []
      });
    }
  });
}

if (projectGridEl) {
  projectGridEl.addEventListener('click', (event) => {
    const btn = event.target.closest('.project-trigger');
    if (!btn) return;
    const idx = Number(btn.dataset.projectIndex);
    const proj = projectsCatalog[idx];
    if (!proj) return;
    const brandClean = String(proj.brand || '').replace(/\n+/g, ' ').trim();
    openDetailDialog({
      categoryLabel: proj.categoryName || brandClean || 'PROJETOS',
      title: proj.title || brandClean,
      description: proj.description || proj.subtitle || '',
      notes: proj.notes || '',
      photos: proj.photos || []
    });
  });
}

const catalogQuoteBtn = document.querySelector('#catalog-quote-btn');
const catalogQuoteCount = document.querySelector('#catalog-quote-count');
const catalogQuoteBtnMobile = document.querySelector('#catalog-quote-btn-mobile');
const catalogQuoteCountMobile = document.querySelector('#catalog-quote-count-mobile');
const servicesQuoteBtn = document.querySelector('#services-quote-btn');
const servicesQuoteCount = document.querySelector('#services-quote-count');
const servicesQuoteBtnMobile = document.querySelector('#services-quote-btn-mobile');
const servicesQuoteCountMobile = document.querySelector('#services-quote-count-mobile');

function syncQuickAddButtons() {
  [...document.querySelectorAll('.quick-add-btn')].forEach((btn) => {
    const name = btn.dataset.addName || '';
    const isAdded = Boolean(name && selected.has(name));
    btn.setAttribute('aria-pressed', String(isAdded));
    btn.textContent = isAdded ? '✓' : '+';
    btn.setAttribute(
      'aria-label',
      isAdded ? `Remover ${name} do orçamento` : `Adicionar ${name} ao orçamento`
    );
  });
}

function syncQuoteButtons() {
  const count = selected.size;
  [catalogQuoteCount, catalogQuoteCountMobile, servicesQuoteCount, servicesQuoteCountMobile].forEach((el) => {
    if (!el) return;
    el.textContent = String(count);
    el.hidden = count === 0;
  });
  [catalogQuoteBtn, catalogQuoteBtnMobile, servicesQuoteBtn, servicesQuoteBtnMobile].forEach((btn) => {
    if (btn) btn.classList.toggle('has-items', count > 0);
  });
}

function renderSelection() {
  lastSavedLeadSignature = null;
  selection.hidden = selected.size === 0;
  selectedItems.replaceChildren();
  selected.forEach((name) => {
    const item = document.createElement('li');
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = '×';
    remove.setAttribute('aria-label', 'Remover ' + name);
    remove.addEventListener('click', () => {
      selected.delete(name);
      renderSelection();
      (selectedItems.querySelector('button') || quoteForm.elements.nome).focus({preventScroll:true});
    });
    item.append(name, remove);
    selectedItems.append(item);
  });
  syncQuickAddButtons();
  syncQuoteButtons();
}

addProduct.addEventListener('click', () => {
  selected.add(productTitle.textContent);
  renderSelection();
  productDialog.close();
  document.querySelector('#contato').scrollIntoView();
  quoteForm.elements.nome.focus({preventScroll:true});
});

const quotePreview = document.querySelector('#quote-preview');
const copyStatus = document.querySelector('#copy-status');
const whatsappQuoteLink = document.querySelector('#whatsapp-quote');
const quoteFormStatus = document.querySelector('#quote-form-status');
const quoteSubmitBtn = document.querySelector('#quote-submit-btn') || quoteForm.querySelector('button[type="submit"]');
const telInput = quoteForm.elements.telefone;

let isSubmittingQuote = false;
let lastSavedLeadSignature = null;

function setQuoteFormStatus(message = '', isError = false) {
  if (!quoteFormStatus) return;
  quoteFormStatus.textContent = message;
  quoteFormStatus.classList.toggle('is-error', Boolean(isError));
  quoteFormStatus.hidden = !message;
}

function setQuoteLoading(loading) {
  if (!quoteSubmitBtn) return;
  quoteSubmitBtn.disabled = loading;
  if (quoteSubmitBtn.firstChild && quoteSubmitBtn.firstChild.nodeType === Node.TEXT_NODE) {
    quoteSubmitBtn.firstChild.textContent = loading ? 'Registrando pedido... ' : 'Preparar mensagem ';
  } else {
    quoteSubmitBtn.textContent = loading ? 'Registrando pedido...' : 'Preparar mensagem ↗';
  }
}

if (telInput) {
  telInput.addEventListener('input', () => telInput.setCustomValidity(''));
}

quoteForm.addEventListener('input', () => {
  lastSavedLeadSignature = null;
  if (quoteFormStatus && quoteFormStatus.classList.contains('is-error')) {
    setQuoteFormStatus('');
  }
});

function normalizePhone(raw) {
  let digits = String(raw || '').replace(/\D/g, '');
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) {
    digits = digits.slice(2);
  }
  if ((digits.length === 11 || digits.length === 12) && digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  if ((digits.length !== 10 && digits.length !== 11) || digits.startsWith('0')) {
    return null;
  }
  return '55' + digits;
}

async function waitForLeadInit(timeoutMs = 10000) {
  if (leadInitDone) return;
  await Promise.race([
    leadInitPromise,
    new Promise((resolve) => setTimeout(resolve, timeoutMs))
  ]);
}

function formatLeadError(err) {
  if (err && err.code === 'permission-denied') {
    return 'Não foi possível registrar seu orçamento (permissão recusada pelo servidor). Confira os campos e tente novamente.';
  }
  if (err && err.code === 'unavailable') {
    return 'Serviço temporariamente indisponível. Verifique sua conexão e tente novamente.';
  }
  return 'Não foi possível registrar seu orçamento agora. Verifique sua conexão e tente novamente.';
}

quoteForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (isSubmittingQuote) return;

  setQuoteFormStatus('');
  const data = new FormData(quoteForm);
  const name = String(data.get('nome') || '').trim();
  const dates = String(data.get('data') || '').trim();
  const phoneRaw = String(data.get('telefone') || '').trim();
  const project = String(data.get('projeto') || '').trim();
  const honeypot = String(data.get('empresa_site') || '').trim();

  if (!name || !project) {
    const field = quoteForm.elements[name ? 'projeto' : 'nome'];
    field.value = '';
    field.reportValidity();
    return;
  }

  const telefoneE164 = normalizePhone(phoneRaw);
  if (!telefoneE164 && telInput) {
    telInput.setCustomValidity('Informe um telefone válido com DDD e 8 ou 9 dígitos (ex. (21) 99999-9999).');
    telInput.reportValidity();
    return;
  }

  const lines = ['Oi, ACTION! Aqui é ' + name + '. Gostaria de pedir um orçamento.'];
  if (phoneRaw) lines.push('Telefone (WhatsApp): ' + phoneRaw);
  if (dates) lines.push('Data ou período: ' + dates);
  if (selected.size) lines.push('Itens selecionados: ' + [...selected].join(', '));
  lines.push('Sobre o projeto: ' + project);

  const message = lines.join('\n\n');
  const openPreparedDialog = () => {
    quotePreview.value = message;
    if (whatsappQuoteLink) {
      whatsappQuoteLink.href = 'https://wa.me/' + getWhatsappDigits() + '?text=' + encodeURIComponent(message);
    }
    copyStatus.textContent = '';
    quoteDialog.showModal();
  };

  if (honeypot) {
    openPreparedDialog();
    return;
  }

  const payload = {
    nome: name,
    telefone: phoneRaw,
    telefoneE164,
    periodo: dates,
    projeto: project,
    equipamentos: [...selected]
  };
  const signature = JSON.stringify(payload);
  if (signature === lastSavedLeadSignature) {
    openPreparedDialog();
    return;
  }

  isSubmittingQuote = true;
  setQuoteLoading(true);
  try {
    await waitForLeadInit();
    if (typeof leadSaver !== 'function') {
      setQuoteFormStatus(
        leadInitError || 'Não foi possível conectar ao sistema de orçamentos. Tente novamente em instantes.',
        true
      );
      return;
    }

    await leadSaver(payload);
    lastSavedLeadSignature = signature;
    setQuoteFormStatus('');
    openPreparedDialog();
  } catch (err) {
    console.error('Erro ao gravar lead no Firestore:', err);
    setQuoteFormStatus(formatLeadError(err), true);
  } finally {
    isSubmittingQuote = false;
    setQuoteLoading(false);
  }
});

document.querySelector('#copy-quote').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(quotePreview.value);
    copyStatus.textContent = 'Mensagem copiada.';
  } catch {
    quotePreview.select();
    copyStatus.textContent = 'Texto selecionado. Use a opção de copiar do seu dispositivo.';
  }
});

function buildCategoriesMap(categories) {
  const map = new Map();
  if (Array.isArray(categories)) {
    categories.forEach((cat) => {
      if (cat && cat.id) map.set(cat.id, cat);
    });
  }
  return map;
}

window.ActionSite = {
  setLeadSaver(fn) {
    leadSaver = typeof fn === 'function' ? fn : null;
    leadInitError = '';
    leadInitDone = true;
    if (resolveLeadInit) resolveLeadInit();
  },

  setLeadInitError(message) {
    leadSaver = null;
    leadInitError = typeof message === 'string' ? message : '';
    leadInitDone = true;
    if (resolveLeadInit) resolveLeadInit();
  },

  setEquipment(items, categories) {
    equipmentCatalog.clear();
    const catMap = buildCategoriesMap(categories);

    const usedCategoryIds = new Set();
    const normalized = (Array.isArray(items) ? items : []).map((item) => {
      const cat = item.categoryId ? catMap.get(item.categoryId) : null;
      const categorySlug = cat ? cat.slug : (item.categorySlug || 'outros');
      const categoryName = cat ? cat.name : (item.categoryName || 'Equipamentos');
      const brandInfo = detectEquipmentBrand(item);
      if (cat) usedCategoryIds.add(cat.id);
      const entry = {
        ...item,
        categorySlug,
        categoryName,
        brandSlug: brandInfo.slug,
        brandLabel: brandInfo.label
      };
      equipmentCatalog.set(item.id, entry);
      return entry;
    });

    // Rebuild filter buttons: "Todos" always first, then categories with published items
    const activeCats = (Array.isArray(categories) ? categories : []).filter(
      (c) => c.type === 'equipment' && usedCategoryIds.has(c.id)
    );
    filterRow.replaceChildren();
    const allBtn = document.createElement('button');
    allBtn.type = 'button';
    allBtn.dataset.filter = 'all';
    allBtn.setAttribute('aria-pressed', 'true');
    allBtn.textContent = 'Todos';
    filterRow.append(allBtn);

    activeCats.forEach((cat) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.filter = cat.slug;
      btn.setAttribute('aria-pressed', 'false');
      btn.textContent = cat.name;
      filterRow.append(btn);
    });

    // Rebuild product grid with catalog card layout + quick-add '+' button
    productGrid.replaceChildren();
    normalized.forEach((item) => {
      const article = document.createElement('article');
      article.className = 'product';
      article.dataset.category = item.categorySlug;
      article.dataset.brand = item.brandSlug || '';
      article.dataset.product = item.id;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'product-trigger';
      btn.setAttribute('aria-label', 'Ver detalhes do ' + item.title);

      const imgWrap = document.createElement('div');
      imgWrap.className = 'product-image';
      const photoList = Array.isArray(item.photos) ? item.photos : [];
      const firstPhoto = photoList.find((p) => Boolean(cloudinaryUrl(p, 720)))
        || (item.imageUrl ? { url: item.imageUrl } : null)
        || (item.photoUrl ? { url: item.photoUrl } : null);
      const imageSrc = firstPhoto ? cloudinaryUrl(firstPhoto, 720) : '';
      const rawFallbackSrc = firstPhoto ? resolveRawPhotoUrl(firstPhoto) : '';

      const setEmptyImageState = () => {
        imgWrap.classList.add('is-empty');
        const label = document.createElement('span');
        label.className = 'product-image-empty';
        label.textContent = 'SEM FOTO';
        imgWrap.replaceChildren(label);
      };

      if (imageSrc) {
        const img = document.createElement('img');
        img.src = imageSrc;
        img.width = 720;
        img.height = 470;
        img.alt = '';
        img.decoding = 'async';
        let triedRawFallback = false;
        img.addEventListener('error', () => {
          if (!triedRawFallback && rawFallbackSrc && img.src !== rawFallbackSrc) {
            triedRawFallback = true;
            img.src = rawFallbackSrc;
            return;
          }
          setEmptyImageState();
        });
        imgWrap.append(img);
      } else {
        setEmptyImageState();
      }
      btn.append(imgWrap);

      const info = document.createElement('div');
      info.className = 'product-info';

      const textBtn = document.createElement('button');
      textBtn.type = 'button';
      textBtn.className = 'product-text-trigger';
      textBtn.setAttribute('aria-label', 'Ver detalhes do ' + item.title);
      const titleH3 = document.createElement('h3');
      titleH3.textContent = item.title || '';
      const typeP = document.createElement('p');
      typeP.className = 'product-type';
      typeP.textContent = (item.categoryName || '').toUpperCase();
      textBtn.append(titleH3, typeP);

      const quickAdd = document.createElement('button');
      quickAdd.type = 'button';
      quickAdd.className = 'quick-add-btn';
      quickAdd.dataset.addName = item.title || '';
      quickAdd.setAttribute('aria-pressed', 'false');
      quickAdd.setAttribute('aria-label', 'Adicionar ' + (item.title || '') + ' ao orçamento');
      quickAdd.textContent = '+';

      info.append(textBtn, quickAdd);
      article.append(btn, info);
      productGrid.append(article);
    });

    currentEquipmentFilter = 'all';
    currentBrandFilter = 'all';
    equipmentCurrentPage = 1;
    syncMobileCategorySelectFromFilterRow();
    rebuildBrandFiltersFromDom();
    syncQuickAddButtons();
    applyEquipmentView();
    filterStatus.textContent = '';
  },

  setServices(items, categories) {
    if (!servicesListEl) return;
    const catMap = buildCategoriesMap(categories);
    const usedCategoryIds = new Set();
    servicesCatalog = (Array.isArray(items) ? items : []).map((item) => {
      const cat = item.categoryId ? catMap.get(item.categoryId) : null;
      if (cat) usedCategoryIds.add(cat.id);
      const categorySlug = cat ? cat.slug : (item.categorySlug || 'outros');
      const categoryName = cat ? cat.name : (item.categoryName || 'Serviços');
      return { ...item, categorySlug, categoryName };
    });

    if (serviceFilterRow) {
      const activeCats = (Array.isArray(categories) ? categories : []).filter(
        (c) => c.type === 'service' && usedCategoryIds.has(c.id)
      );
      serviceFilterRow.replaceChildren();
      const allBtn = document.createElement('button');
      allBtn.type = 'button';
      allBtn.dataset.serviceFilter = 'all';
      allBtn.setAttribute('aria-pressed', 'true');
      allBtn.textContent = 'Todos';
      serviceFilterRow.append(allBtn);

      activeCats.forEach((cat) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.dataset.serviceFilter = cat.slug;
        btn.setAttribute('aria-pressed', 'false');
        btn.textContent = cat.name;
        serviceFilterRow.append(btn);
      });
    }

    servicesListEl.replaceChildren();
    servicesCatalog.forEach((item, idx) => {
      const article = document.createElement('article');
      article.className = 'product service-card';
      article.dataset.serviceCategory = item.categorySlug;
      article.dataset.serviceIndex = String(idx);

      const mediaBtn = document.createElement('button');
      mediaBtn.type = 'button';
      mediaBtn.className = 'product-trigger service-trigger';
      mediaBtn.dataset.serviceIndex = String(idx);
      mediaBtn.setAttribute('aria-label', 'Ver detalhes de ' + (item.title || 'serviço'));

      const mediaWrap = document.createElement('div');
      mediaWrap.className = 'product-image service-card-media';
      const photoList = Array.isArray(item.photos) ? item.photos : [];
      const firstPhoto = photoList.find((p) => Boolean(cloudinaryUrl(p, 720)))
        || (item.imageUrl ? { url: item.imageUrl } : null)
        || (item.photoUrl ? { url: item.photoUrl } : null);
      const imageSrc = firstPhoto ? cloudinaryUrl(firstPhoto, 720) : '';
      const rawFallbackSrc = firstPhoto ? resolveRawPhotoUrl(firstPhoto) : '';

      const setPlaceholderMedia = () => {
        mediaWrap.classList.add('is-placeholder');
        mediaWrap.replaceChildren(createServicePlaceholderSvg(item.title || ''));
      };

      if (imageSrc) {
        const img = document.createElement('img');
        img.src = imageSrc;
        img.width = 720;
        img.height = 470;
        img.alt = '';
        img.decoding = 'async';
        let triedRawFallback = false;
        img.addEventListener('error', () => {
          if (!triedRawFallback && rawFallbackSrc && img.src !== rawFallbackSrc) {
            triedRawFallback = true;
            img.src = rawFallbackSrc;
            return;
          }
          setPlaceholderMedia();
        });
        mediaWrap.append(img);
      } else {
        setPlaceholderMedia();
      }
      mediaBtn.append(mediaWrap);

      const info = document.createElement('div');
      info.className = 'product-info';

      const textBtn = document.createElement('button');
      textBtn.type = 'button';
      textBtn.className = 'product-text-trigger service-text-trigger';
      textBtn.dataset.serviceIndex = String(idx);
      textBtn.setAttribute('aria-label', 'Ver detalhes de ' + (item.title || 'serviço'));

      const titleH3 = document.createElement('h3');
      titleH3.textContent = item.title || '';
      const typeP = document.createElement('p');
      typeP.className = 'product-type';
      typeP.textContent = (item.categoryName || 'SERVIÇOS').toUpperCase();
      textBtn.append(titleH3, typeP);

      const shortDesc = (item.subtitle || item.description || '').trim();
      if (shortDesc) {
        const descP = document.createElement('p');
        descP.className = 'service-card-desc';
        descP.textContent = shortDesc;
        textBtn.append(descP);
      }

      const quickAdd = document.createElement('button');
      quickAdd.type = 'button';
      quickAdd.className = 'quick-add-btn';
      quickAdd.dataset.addName = item.title || '';
      quickAdd.setAttribute('aria-pressed', 'false');
      quickAdd.setAttribute('aria-label', 'Adicionar ' + (item.title || '') + ' ao orçamento');
      quickAdd.textContent = '+';

      info.append(textBtn, quickAdd);
      article.append(mediaBtn, info);
      servicesListEl.append(article);
    });

    currentServiceFilter = 'all';
    servicesCurrentPage = 1;
    syncMobileServiceCategorySelect();
    syncQuickAddButtons();
    applyServicesView();
  },

  setProjects(items, categories) {
    if (!projectGridEl) return;
    const catMap = buildCategoriesMap(categories);
    projectsCatalog = (Array.isArray(items) ? items : []).map((item) => {
      const cat = item.categoryId ? catMap.get(item.categoryId) : null;
      return { ...item, categoryName: cat ? cat.name : '' };
    });

    projectGridEl.replaceChildren();
    projectsCatalog.forEach((item, idx) => {
      const article = document.createElement('article');
      const brandSpan = document.createElement('span');
      brandSpan.className = 'project-brand';
      if (item.brandVariant === 'netflix') brandSpan.classList.add('netflix');
      else if (item.brandVariant === 'amazon') brandSpan.classList.add('amazon');

      const brandLines = String(item.brand || '').split('\n');
      brandLines.forEach((line, lineIdx) => {
        if (lineIdx > 0) brandSpan.append(document.createElement('br'));
        brandSpan.append(document.createTextNode(line));
      });

      const h3 = document.createElement('h3');
      h3.textContent = item.title || '';

      const firstPhoto = Array.isArray(item.photos) ? item.photos.find((photo) => photo && photo.url) : null;
      const hasDetails = Boolean(
        (item.subtitle && item.subtitle.trim()) ||
        (item.description && item.description.trim()) ||
        (item.notes && item.notes.trim())
      );

      if (firstPhoto && firstPhoto.url) {
        article.classList.add('has-photo');
        const cover = document.createElement('img');
        cover.className = 'project-cover';
        cover.src = cloudinaryUrl(firstPhoto, 720);
        cover.width = 720;
        cover.height = 470;
        cover.alt = '';
        cover.loading = 'lazy';

        const trigger = document.createElement('button');
        trigger.type = 'button';
        trigger.className = 'project-trigger';
        trigger.dataset.projectIndex = String(idx);
        trigger.setAttribute('aria-label', 'Ver detalhes do projeto ' + (item.title || ''));
        trigger.append(brandSpan, h3);

        article.append(cover, trigger);
      } else if (hasDetails) {
        article.classList.add('has-details');
        const trigger = document.createElement('button');
        trigger.type = 'button';
        trigger.className = 'project-trigger';
        trigger.dataset.projectIndex = String(idx);
        trigger.setAttribute('aria-label', 'Ver detalhes do projeto ' + (item.title || ''));
        trigger.append(brandSpan, h3);
        article.append(trigger);
      } else {
        article.append(brandSpan, h3);
      }

      projectGridEl.append(article);
    });
    projectsCurrentPage = 1;
    applyProjectsView();
  }
};

