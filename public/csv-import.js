const MAX_LENGTHS = {
  title: 140,
  subtitle: 180,
  category: 80,
  description: 2000,
  notes: 1000,
  brand: 100
};

const HEADER_ALIASES = {
  title: ['titulo', 'title', 'nome', 'name', 'item', 'equipamento', 'servico', 'projeto'],
  subtitle: ['subtitulo', 'subtitle', 'resumo', 'chamada', 'tipo'],
  category: ['classificacao', 'categoria', 'category', 'categoryname', 'categoryslug', 'grupo'],
  description: ['descricao', 'description', 'detalhes', 'sobre'],
  notes: ['observacoes', 'observacoespublicas', 'observacao', 'notes', 'notas', 'obs', 'acompanha'],
  published: ['visivel', 'publicado', 'published', 'ativo', 'status', 'exibir'],
  photos: ['fotos', 'foto', 'photos', 'imagem', 'imagens', 'image', 'imageurl', 'urlfoto', 'urls'],
  brand: ['marca', 'cliente', 'brand', 'client'],
  brandVariant: ['variantemarca', 'variante', 'brandvariant', 'estilomarca']
};

const TRUTHY_VALUES = new Set(['sim', 's', 'yes', 'y', 'true', '1', 'visivel', 'publicado', 'ativo', 'on', 'x']);
const FALSY_VALUES = new Set(['nao', 'n', 'no', 'false', '0', 'oculto', 'inativo', 'off', 'rascunho']);

export function normalizeKey(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .trim();
}

export function normalizeComparableText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function decodeCsvBytes(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

export function detectDelimiter(text) {
  const clean = String(text || '').replace(/^\uFEFF/, '');
  const firstLineEnd = (() => {
    let inQuotes = false;
    for (let i = 0; i < clean.length; i += 1) {
      const ch = clean[i];
      if (ch === '"') {
        if (inQuotes && clean[i + 1] === '"') i += 1;
        else inQuotes = !inQuotes;
      } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
        return i;
      }
    }
    return clean.length;
  })();

  const headerLine = clean.slice(0, firstLineEnd);
  const candidates = [';', ',', '\t'];
  let best = ';';
  let bestCount = -1;

  for (const delim of candidates) {
    let count = 0;
    let inQuotes = false;
    for (let i = 0; i < headerLine.length; i += 1) {
      const ch = headerLine[i];
      if (ch === '"') {
        if (inQuotes && headerLine[i + 1] === '"') i += 1;
        else inQuotes = !inQuotes;
      } else if (ch === delim && !inQuotes) {
        count += 1;
      }
    }
    if (count > bestCount) {
      bestCount = count;
      best = delim;
    }
  }

  return bestCount > 0 ? best : ';';
}

export function parseCsvMatrix(rawText, forcedDelimiter = null) {
  const text = String(rawText || '').replace(/^\uFEFF/, '');
  if (!text.trim()) return { delimiter: ';', rows: [] };

  const delimiter = forcedDelimiter || detectDelimiter(text);
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      if (field.length === 0) {
        inQuotes = true;
      } else {
        field += '"';
      }
    } else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  const nonEmptyRows = rows.filter((r) => r.some((cell) => String(cell || '').trim() !== ''));
  return { delimiter, rows: nonEmptyRows };
}

function mapHeaders(headerCells) {
  const fieldToIndex = {};
  const recognized = [];
  const unknown = [];

  headerCells.forEach((rawHeader, idx) => {
    const norm = normalizeKey(rawHeader);
    if (!norm) return;
    let matchedField = null;
    for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
      if (aliases.includes(norm)) {
        matchedField = field;
        break;
      }
    }
    if (matchedField && fieldToIndex[matchedField] === undefined) {
      fieldToIndex[matchedField] = idx;
      recognized.push(String(rawHeader).trim());
    } else if (!matchedField) {
      unknown.push(String(rawHeader).trim());
    }
  });

  return { fieldToIndex, recognized, unknown };
}

function parsePublishedCell(rawValue, defaultValue) {
  const norm = normalizeKey(rawValue);
  if (!norm) return { value: Boolean(defaultValue), error: null };
  if (TRUTHY_VALUES.has(norm)) return { value: true, error: null };
  if (FALSY_VALUES.has(norm)) return { value: false, error: null };
  return { value: Boolean(defaultValue), error: `Valor inválido em "visivel": "${String(rawValue).trim()}"` };
}

function parseBrandVariant(rawValue) {
  const norm = normalizeKey(rawValue);
  if (!norm || norm === 'padrao' || norm === 'default') return { value: '', error: null };
  if (norm === 'netflix') return { value: 'netflix', error: null };
  if (norm === 'amazon') return { value: 'amazon', error: null };
  return { value: '', error: `Variante inválida: "${String(rawValue).trim()}" (use netflix, amazon ou vazio)` };
}

function isSafePhotoUrl(rawUrl) {
  if (!rawUrl) return false;
  if (/^assets\/[a-zA-Z0-9._\-\/]+$/.test(rawUrl)) return true;
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function parsePhotosCell(rawValue) {
  const text = String(rawValue || '').trim();
  if (!text) return { photos: [], invalidUrls: [] };

  const parts = text
    .split(/[|\r\n]+/)
    .flatMap((chunk) => (chunk.includes('http://') || chunk.includes('https://')) ? chunk.split(/\s*,\s*(?=https?:\/\/|assets\/)/i) : chunk.split(/\s*,\s*/))
    .map((item) => item.trim())
    .filter(Boolean);

  const photos = [];
  const invalidUrls = [];

  for (const part of parts) {
    if (isSafePhotoUrl(part)) {
      const normalizedUrl = part.startsWith('http://res.cloudinary.com/')
        ? 'https://' + part.slice('http://'.length)
        : part;
      photos.push({ url: normalizedUrl, publicId: '', caption: '' });
    } else {
      invalidUrls.push(part);
    }
  }

  return { photos, invalidUrls };
}

function clamp(value, maxLen) {
  const text = String(value || '').trim();
  if (text.length <= maxLen) return { text, truncated: false };
  return { text: text.slice(0, maxLen), truncated: true };
}

export function buildCategoryLookup(categories, catType) {
  const byName = new Map();
  const bySlug = new Map();
  (Array.isArray(categories) ? categories : [])
    .filter((c) => c && c.type === catType)
    .forEach((cat) => {
      if (cat.name) byName.set(normalizeComparableText(cat.name), cat);
      if (cat.slug) bySlug.set(normalizeKey(cat.slug), cat);
    });
  return { byName, bySlug };
}

export function findMatchingCategory(rawCategory, lookup) {
  const clean = String(rawCategory || '').trim();
  if (!clean) return null;
  return (
    lookup.byName.get(normalizeComparableText(clean)) ||
    lookup.bySlug.get(normalizeKey(clean)) ||
    null
  );
}

export function parseCatalogCsv({
  text,
  sectionKey,
  categoryRequired = false,
  catType,
  existingCategories = [],
  existingItems = [],
  defaultPublished = true,
  autoCreateCategories = true,
  skipDuplicates = true
}) {
  const { delimiter, rows } = parseCsvMatrix(text);
  if (rows.length === 0) {
    return {
      ok: false,
      error: 'O arquivo CSV está vazio.',
      delimiter,
      rows: [],
      newCategories: [],
      summary: { total: 0, valid: 0, errors: 0, skippedDuplicates: 0, newCategories: 0 }
    };
  }

  const headerInfo = mapHeaders(rows[0]);
  if (headerInfo.fieldToIndex.title === undefined) {
    return {
      ok: false,
      error: 'Coluna obrigatória "titulo" não encontrada no cabeçalho do CSV. Baixe o modelo CSV para ver o formato esperado.',
      delimiter,
      rows: [],
      newCategories: [],
      summary: { total: 0, valid: 0, errors: 0, skippedDuplicates: 0, newCategories: 0 }
    };
  }

  const dataRows = rows.slice(1);
  if (dataRows.length === 0) {
    return {
      ok: false,
      error: 'O CSV possui apenas o cabeçalho, sem linhas de dados para importar.',
      delimiter,
      rows: [],
      newCategories: [],
      summary: { total: 0, valid: 0, errors: 0, skippedDuplicates: 0, newCategories: 0 }
    };
  }

  const lookup = buildCategoryLookup(existingCategories, catType);
  const existingTitles = new Set(
    (Array.isArray(existingItems) ? existingItems : [])
      .map((item) => normalizeComparableText(item && item.title))
      .filter(Boolean)
  );
  const seenBatchTitles = new Set();
  const plannedNewCategories = new Map();

  const idx = headerInfo.fieldToIndex;
  const getCell = (cells, field) => (idx[field] !== undefined ? String(cells[idx[field]] ?? '').trim() : '');

  const parsedRows = dataRows.map((cells, rowOffset) => {
    const lineNumber = rowOffset + 2;
    const errors = [];
    const warnings = [];

    const titleRaw = getCell(cells, 'title');
    const titleRes = clamp(titleRaw, MAX_LENGTHS.title);
    if (!titleRes.text) errors.push('Título obrigatório');
    if (titleRes.truncated) warnings.push(`Título reduzido para ${MAX_LENGTHS.title} caracteres`);

    const subtitleRes = clamp(getCell(cells, 'subtitle'), MAX_LENGTHS.subtitle);
    if (subtitleRes.truncated) warnings.push(`Subtítulo reduzido para ${MAX_LENGTHS.subtitle} caracteres`);

    const descRes = clamp(getCell(cells, 'description'), MAX_LENGTHS.description);
    if (descRes.truncated) warnings.push(`Descrição reduzida para ${MAX_LENGTHS.description} caracteres`);

    const notesRes = clamp(getCell(cells, 'notes'), MAX_LENGTHS.notes);
    if (notesRes.truncated) warnings.push(`Observações reduzidas para ${MAX_LENGTHS.notes} caracteres`);

    const catRes = clamp(getCell(cells, 'category'), MAX_LENGTHS.category);
    let categoryId = '';
    let categoryName = catRes.text;
    let isNewCategory = false;

    if (!catRes.text) {
      if (categoryRequired) errors.push('Classificação obrigatória');
    } else {
      const existingCat = findMatchingCategory(catRes.text, lookup);
      if (existingCat) {
        categoryId = existingCat.id;
        categoryName = existingCat.name;
      } else if (autoCreateCategories) {
        const key = normalizeComparableText(catRes.text);
        if (!plannedNewCategories.has(key)) {
          plannedNewCategories.set(key, catRes.text);
        }
        categoryName = plannedNewCategories.get(key);
        isNewCategory = true;
      } else {
        errors.push(`Classificação "${catRes.text}" não existe`);
      }
    }

    const pubRes = parsePublishedCell(getCell(cells, 'published'), defaultPublished);
    if (pubRes.error) errors.push(pubRes.error);

    const photosRes = parsePhotosCell(getCell(cells, 'photos'));
    if (photosRes.invalidUrls.length > 0) {
      warnings.push(`URL(s) de foto ignorada(s): ${photosRes.invalidUrls.join(', ')}`);
    }

    let brand = '';
    let brandVariant = '';
    if (sectionKey === 'projects') {
      const brandRaw = getCell(cells, 'brand').replace(/\\n/g, '\n');
      const brandRes = clamp(brandRaw, MAX_LENGTHS.brand);
      brand = brandRes.text;
      if (brandRes.truncated) warnings.push(`Marca reduzida para ${MAX_LENGTHS.brand} caracteres`);

      const variantRes = parseBrandVariant(getCell(cells, 'brandVariant'));
      brandVariant = variantRes.value;
      if (variantRes.error) errors.push(variantRes.error);
    }

    const normTitle = normalizeComparableText(titleRes.text);
    const existsInCatalog = Boolean(normTitle && existingTitles.has(normTitle));
    const duplicateInCsv = Boolean(normTitle && seenBatchTitles.has(normTitle));
    const isDuplicate = existsInCatalog || duplicateInCsv;
    if (normTitle && errors.length === 0) seenBatchTitles.add(normTitle);

    let status = 'ready';
    if (errors.length > 0) status = 'error';
    else if (isDuplicate && skipDuplicates) status = 'skipped';

    return {
      lineNumber,
      title: titleRes.text,
      subtitle: subtitleRes.text,
      categoryName,
      categoryId,
      isNewCategory,
      description: descRes.text,
      notes: notesRes.text,
      published: pubRes.value,
      photos: photosRes.photos,
      brand,
      brandVariant,
      existsInCatalog,
      duplicateInCsv,
      isDuplicate,
      errors,
      warnings,
      status
    };
  });

  // Only count new categories that will actually be used by at least one row to be imported
  const usedNewCategoryKeys = new Set();
  parsedRows.forEach((r) => {
    if (r.status === 'ready' && r.isNewCategory && r.categoryName) {
      usedNewCategoryKeys.add(normalizeComparableText(r.categoryName));
    }
  });
  const newCategories = [...plannedNewCategories.entries()]
    .filter(([key]) => usedNewCategoryKeys.has(key))
    .map(([, name]) => name);

  const summary = {
    total: parsedRows.length,
    valid: parsedRows.filter((r) => r.status === 'ready').length,
    errors: parsedRows.filter((r) => r.status === 'error').length,
    skippedDuplicates: parsedRows.filter((r) => r.status === 'skipped').length,
    newCategories: newCategories.length
  };

  return {
    ok: true,
    delimiter,
    recognizedHeaders: headerInfo.recognized,
    unknownHeaders: headerInfo.unknown,
    rows: parsedRows,
    newCategories,
    summary
  };
}

function escapeCsvCell(val) {
  const str = String(val ?? '');
  if (/[;"\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsvTemplate(sectionKey) {
  if (sectionKey === 'equipment') {
    const header = ['titulo', 'subtitulo', 'classificacao', 'descricao', 'observacoes', 'visivel', 'fotos'];
    const examples = [
      [
        'Aputure 600d Pro',
        'LED daylight',
        'Iluminação COB',
        'Refletor LED daylight de alta potência para externas e estúdio.',
        'Acompanha case, controlador e refletor Hyper.',
        'sim',
        ''
      ],
      [
        'Astera Titan Tube (Kit 8)',
        'Tubos LED RGB',
        'Painéis e LEDs',
        'Kit com 8 tubos LED sem fio para cinema e publicidade.',
        'Com maleta de carregamento.',
        'sim',
        ''
      ]
    ];
    return '\uFEFF' + [header, ...examples].map((line) => line.map(escapeCsvCell).join(';')).join('\r\n');
  }

  if (sectionKey === 'services') {
    const header = ['titulo', 'subtitulo', 'classificacao', 'descricao', 'observacoes', 'visivel', 'fotos'];
    const examples = [
      [
        'Consultoria técnica de luz',
        'Planejamento prévio do set e orçamento de elétrica.',
        'Pré-produção',
        'Análise de planta baixa, lista de equipamentos e estratégia de energia antes da filmagem.',
        'Atendimento presencial ou remoto.',
        'sim',
        ''
      ],
      [
        'Operação de DMX',
        'Controle de cena em tempo real via tablet ou mesa.',
        'Operação',
        'Programação e operação de efeitos e intensidades durante a diária.',
        '',
        'sim',
        ''
      ]
    ];
    return '\uFEFF' + [header, ...examples].map((line) => line.map(escapeCsvCell).join(';')).join('\r\n');
  }

  const header = ['titulo', 'subtitulo', 'classificacao', 'marca', 'variante_marca', 'descricao', 'observacoes', 'visivel', 'fotos'];
  const examples = [
    [
      'Campanha Verão',
      'Filme publicitário 60s',
      'Publicidade',
      'nike',
      '',
      'Equipe de iluminação e locação de pacote LED e grip.',
      'Filmagem em 2 diárias no Rio de Janeiro.',
      'sim',
      ''
    ],
    [
      'Série Original',
      'Episódios 1 a 4',
      'Ficção',
      'NETFLIX',
      'netflix',
      'Direção de fotografia e gaffer para externas noturnas.',
      '',
      'sim',
      ''
    ]
  ];
  return '\uFEFF' + [header, ...examples].map((line) => line.map(escapeCsvCell).join(';')).join('\r\n');
}

export function getCsvTemplateFilename(sectionKey) {
  if (sectionKey === 'equipment') return 'modelo-equipamentos-action.csv';
  if (sectionKey === 'services') return 'modelo-servicos-action.csv';
  return 'modelo-projetos-action.csv';
}
