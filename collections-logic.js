// ==================== COLLECTIONS PAGE JAVASCRIPT (OPTIMIZED) ====================

// Memoization and Normalization Utilities
if (typeof normCache === 'undefined') { var normCache = new Map(); }
if (typeof normalize === 'undefined') {
    var normalize = (str) => {
        if (str === null || str === undefined) return '';
        if (typeof str !== 'string') {
            if (Array.isArray(str)) return normalize(str.join(','));
            str = String(str);
        }
        const trimmed = str.trim();
        if (!trimmed) return '';
        if (normCache.has(trimmed)) return normCache.get(trimmed);

        let result = trimmed.toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[ -]/g, "");

        // Professional Mapping: 'teni guayo' -> 'tenis-guayos'
        if (result === 'teniguayo') result = 'tenisguayos';
        if (result === 'tenidiguayo') result = 'tenisguayos'; 

        normCache.set(trimmed, result);
        return result;
    };
}

// Global variables
if (typeof allProducts === 'undefined') { var allProducts = []; }
if (typeof filteredProducts === 'undefined') { var filteredProducts = []; }
if (typeof activeFilters === 'undefined') {
    var activeFilters = {
        category: null,
        brands: [],
        prices: [],
        sizes: [],
        discount: false,
        search: ''
    };
}

// Pagination / Infinite Scroll State
if (typeof currentPage === 'undefined') { var currentPage = 1; }
if (typeof itemsPerPage === 'undefined') {
    // En móvil arrancar con 8 productos, en desktop con 12
    var itemsPerPage = (typeof window !== 'undefined' && window.innerWidth <= 768) ? 8 : 12;
}
if (typeof observer === 'undefined') { var observer = null; }
if (typeof isLoading === 'undefined') { var isLoading = false; }
if (typeof isRendering === 'undefined') { var isRendering = false; }
if (typeof firstLoadComplete === 'undefined') { var firstLoadComplete = false; }

// Addi Configuration Fallback
window.addiAllySlug = window.addiAllySlug || "tennisymasco-ecommerce";

// Modal state
window.selectedModalSize = window.selectedModalSize || null;
window.selectedModalColor = window.selectedModalColor || null;
window.modalQty = window.modalQty || 1;
window.currentMainModalImage = window.currentMainModalImage || '';

// ==================== COL → EUR SIZE CONVERSION ====================
// EUR → COL size mapping (admin saves in EUR; this maps to Colombian equivalent)
const EUR_TO_COL = {
    '35': '34',
    '36': '35',
    '37': '36',
    '38': '37',
    '39': '37',
    '40': '38',
    '41': '39',
    '42': '40',
    '43': '41',
    '44': '42',
    '45': '43'
};
// Reverse: COL → EUR
const COL_TO_EUR = {};
Object.entries(EUR_TO_COL).forEach(([eur, col]) => { COL_TO_EUR[col] = COL_TO_EUR[col] || eur; });

function eurToCol(size) {
    const s = String(size).trim();
    return EUR_TO_COL[s] || s;
}
function colToEur(size) {
    const s = String(size).trim();
    return COL_TO_EUR[s] || s;
}

// Returns "39EUR/37COL" label for numeric sizes, or plain value for clothing sizes
function eurSizeLabel(size) {
    const s = String(size).trim();
    if (isNaN(parseFloat(s))) return s; // clothing (S/M/L/XL)
    const col = EUR_TO_COL[s];
    return col ? `${s}EUR/${col}COL` : `${s}EUR`;
}

// GLOBAL ERROR LOGGER (FOR MOBILE DEBUGGING)
window.onerror = function(msg, url, line) {
    console.error('Mobile Error:', msg, 'at', line);
    const sub = document.getElementById('categorySubtitle');
    if (sub) sub.textContent = 'Error: ' + msg.substring(0, 30);
};

// Initialize on page load
document.addEventListener('DOMContentLoaded', () => {
    // Purge obsolete product caches (v1..v12) so returning visitors never read slow/stale caches
    try {
        const keepCache = new Set(['productsCache_v13', 'productsCache_Time']);
        for (let i = localStorage.length - 1; i >= 0; i--) {
            const key = localStorage.key(i);
            if (key && /^productsCache_v\d+$/.test(key) && !keepCache.has(key)) {
                localStorage.removeItem(key);
            }
        }
    } catch(e) { /* ignore */ }

    try {
        console.log('🚀 Collections page loaded (Logic V3)');
        setupCollections();
    } catch(err) {
        console.error('INIT FAILED:', err);
    }
});

async function setupCollections() {
    // 1. Get category and brand immediately to ensure correct initial render
    const urlParams = new URLSearchParams(window.location.search);
    const categoryName = urlParams.get('category');
    const brandName = urlParams.get('brand');
    
    // Always reset filters from URL — never carry over state from a previous page visit
    activeFilters.category = categoryName || null;
    activeFilters.brands = brandName ? brandName.split(',').map(b => b.trim()) : [];
    activeFilters.prices = [];
    activeFilters.sizes = [];
    activeFilters.discount = false;
    
    const searchParam = urlParams.get('search');
    if (searchParam) {
        activeFilters.search = searchParam;
        const searchInput = document.getElementById('catalogSearch');
        if (searchInput) {
            searchInput.value = searchParam;
            const clearBtn = document.getElementById('clearSearch');
            if (clearBtn) clearBtn.style.display = 'flex';
        }
    }
    
    updateCategoryTitle(categoryName);
    
    // 2. Setup Intersection Observer for infinite scroll
    try {
        if (typeof IntersectionObserver !== 'undefined') {
            setupIntersectionObserver();
        }
    } catch(e) { console.warn('Observer failed', e); }

    // 3. Load Products (Non-blocking cache-first)
    loadProducts();

    // 4. Setup Event Listeners
    setupFilters();
    setupMobileFilters();
    setupSearch();
}

function setupSearch() {
    const searchInput = document.getElementById('catalogSearch');
    const clearBtn = document.getElementById('clearSearch');
    
    if (!searchInput) return;

    searchInput.addEventListener('input', (e) => {
        const value = e.target.value;
        activeFilters.search = value;
        
        if (clearBtn) {
            clearBtn.style.display = value ? 'flex' : 'none';
        }
        
        // Debounce is already handled in applyFilters()
        applyFilters(true); 
    });

    if (clearBtn) {
        clearBtn.addEventListener('click', () => {
            searchInput.value = '';
            activeFilters.search = '';
            clearBtn.style.display = 'none';
            applyFilters(true);
            searchInput.focus();
        });
    }
}

// Update category title
function updateCategoryTitle(category) {
    const urlParams = new URLSearchParams(window.location.search);
    const brand = urlParams.get('brand');
    
    const titles = {
        'tenis': { title: 'TENIS', subtitle: 'Comodidad y estilo para cada paso' },
        'guayos': { title: 'GUAYOS', subtitle: 'Domina el campo con el mejor calzado' },
        'futsal': { title: 'FÚTSAL', subtitle: 'Precisión y control en cancha' },
        'ninos': { title: 'NIÑOS', subtitle: 'Calidad para los campeones del futuro' },
        'uniformes': { title: 'UNIFORMES', subtitle: 'Viste como un profesional' },
        'max-sport': { title: 'MAX SPORT', subtitle: 'Distribuidores autorizados · Pereira' },
        'saprix': { title: 'SAPRIX ⭐', subtitle: 'Estilo, Calidad y Potencia' }
    };

    let info = titles[category];
    
    // Handle specific branding titles
    if (category === 'futsal' && brand && brand.toLowerCase().includes('joma')) {
        info = { title: 'FÚTSAL JOMA ORIGINAL', subtitle: 'Colección Original Exclusiva' };
    } else if (!info && category) {
        const displayTitle = category.replace(/[-,]/g, ' ').toUpperCase();
        info = { title: displayTitle, subtitle: 'Nuestra mejor selección' };
    } else if (!info) {
        info = { title: 'CATÁLOGO COMPLETO', subtitle: 'Toda nuestra colección' };
    }

    const titleEl = document.getElementById('categoryTitle');
    const subtitleEl = document.getElementById('categorySubtitle');

    if (titleEl) titleEl.textContent = info.title;
    if (subtitleEl) subtitleEl.textContent = info.subtitle;
}

// ==================== ULTRA-FAST PRODUCT LOADER ====================
// Strategy: Render local/cache first (instant), then update from network promise.
async function loadProducts() {
    if (isLoading) return;
    isLoading = true;

    // Show initial loading state
    updateResultsCount(-1);

    // STEP 1: Immediate First Paint — serve from cache in <50ms
    try {
        console.time('🚀 InstantPaint');

        ensureEssentialCollections();

        const cached = localStorage.getItem('productsCache_v13');
        if (cached) {
            try {
                const parsed = JSON.parse(cached);
                // Acepta tanto array directo como {timestamp, data} (formato de script.js)
                const data = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.data) ? parsed.data : null);
                if (data && data.length > 0) {
                    allProducts = data;
                    ensureEssentialCollections();
                    console.log('LOAD: Cache hit -', allProducts.length, 'products');
                }
            } catch(e) {
                console.warn('Cache parse failed, clearing:', e);
                try { localStorage.removeItem('productsCache_v13'); } catch(_) {}
            }
        }

        // Render immediately if we have data from cache
        if (allProducts.length > 0) {
            applyFilters();
            
            // Only hide skeletons if we actually have matches for the current category/filters
            if (filteredProducts.length > 0) {
                hideSkeletonLoaders();
            } else {
                // If cache has products but none for THIS category, stay in skeleton mode
                showSkeletonLoaders();
            }
        } else {
            // No cache at all: definitely show skeletons
            showSkeletonLoaders();
        }
        console.timeEnd('🚀 InstantPaint');
    } catch(e) { console.warn('Instant paint issue:', e); }

    // Safety: hide skeletons after 5s max (but never show empty state — only network response can do that)
    const skeletonTimeout = setTimeout(() => {
        hideSkeletonLoaders();
        // Do NOT set firstLoadComplete here — empty state only after real network response
    }, 5000);

    // STEP 2: Background Sync — wait for network data WITHOUT blocking the UI
    try {
        let freshData = null;

        if (window.productsLoaded) {
            // Race between network promise and a 6-second timeout
            freshData = await Promise.race([
                window.productsLoaded,
                new Promise(resolve => setTimeout(() => resolve(null), 6000))
            ]);
        } else {
            const client = (typeof supabaseClient !== 'undefined' && supabaseClient) ? supabaseClient : null;
            if (client) {
                console.log('LOAD: Manual fetch trigger...');
                const [prodRes, invRes] = await Promise.all([
                    client.from('products').select('*').order('created_at', { ascending: false }),
                    client.from('inventory').select('product_id, size, stock')
                ]);
                
                if (!prodRes.error && prodRes.data) {
                    freshData = prodRes.data;
                    const inventoryData = invRes.data || [];
                    // Index inventory by product_id for an O(N+M) join (previously O(N×M))
                    const invByProduct = new Map();
                    for (let i = 0; i < inventoryData.length; i++) {
                        const inv = inventoryData[i];
                        const arr = invByProduct.get(inv.product_id);
                        if (arr) arr.push(inv); else invByProduct.set(inv.product_id, [inv]);
                    }
                    freshData = freshData.map(p => ({
                        ...p,
                        inventory: invByProduct.get(p.id) || []
                    }));
                }
            }
        }

        if (freshData && freshData.length > 0) {
            // Normalize oldprice alias
            freshData = freshData.map(p => ({
                ...p,
                oldPrice: p.oldPrice || p.oldprice || null
            }));

            const hasChanged = allProducts.length !== freshData.length;
            allProducts = freshData;
            ensureEssentialCollections();

            if (hasChanged || !firstLoadComplete) {
                console.log('LOAD: UI Updated with fresh data -', freshData.length, 'products');
                applyFilters();
            }

            // Refresh cache (self-healing: clear stale product caches on quota error)
            const cachePayload = JSON.stringify({ timestamp: Date.now(), data: allProducts });
            try {
                localStorage.setItem('productsCache_v13', cachePayload);
                localStorage.setItem('productsCache_Time', String(Date.now()));
            } catch(_) {
                try {
                    for (let i = localStorage.length - 1; i >= 0; i--) {
                        const key = localStorage.key(i);
                        if (key && key.indexOf('productsCache_v') === 0) localStorage.removeItem(key);
                    }
                    localStorage.setItem('productsCache_v13', cachePayload);
                    localStorage.setItem('productsCache_Time', String(Date.now()));
                } catch(_2) {
                    // Still over quota: clear non-essential data (keep cart/orders) and retry
                    try {
                        const essential = new Set(['tm_cart', 'tm_last_customer', 'tm_discount', 'tm_last_order']);
                        for (let i = localStorage.length - 1; i >= 0; i--) {
                            const key = localStorage.key(i);
                            if (key && !essential.has(key) && key.indexOf('productsCache_v') !== 0) localStorage.removeItem(key);
                        }
                        localStorage.setItem('productsCache_v13', cachePayload);
                        localStorage.setItem('productsCache_Time', String(Date.now()));
                    } catch(_3) {
                        console.info('[COLLECTIONS] localStorage full/blocked. Caching disabled; site loads via network.');
                    }
                }
            }
        }
    } catch(err) {
        console.error('LOAD: Sync failed:', err);
    } finally {
        clearTimeout(skeletonTimeout);
        isLoading = false;
        firstLoadComplete = true;  // Network responded (success or fail) — safe to show empty state now
        hideSkeletonLoaders();
        if (allProducts.length > 0) {
            applyFilters(); // Re-render in case we hadn't yet
        } else {
            // Truly no products after network check
            renderProducts(true, false);
            updateResultsCount(0);
        }
    }
}

// Stubs kept for any legacy references (no-ops)
async function updateProductsInBackground() {}
async function fetchAndCacheProducts() {}


// Populate filters (Brand & Size)
function populateBrandFilters() {
    const brands = [...new Set(allProducts.map(p => p.brand || p.marca).filter(Boolean))];
    const container = document.getElementById('brandFilters');
    if (container) {
        container.innerHTML = brands.sort().map(brand => {
            const isJoma = brand.toLowerCase().includes('joma');
            const displayBrand = isJoma ? 'Joma ORIGINAL' : brand;
            return `
                <label class="filter-checkbox">
                <input type="checkbox" value="${brand}" data-filter="brand">
                    <span>${displayBrand}</span>
                </label>
            `;
        }).join('');
        // Re-attach listeners for new inputs
        attachFilterListeners();
    }
}

function populateSizeFilters() {
    const allSizes = new Set();
    allProducts.forEach(product => {
        let sizes = product.sizes || product.tallas || [];
        if (typeof sizes === 'string') {
            try {
                sizes = JSON.parse(sizes);
            } catch (e) {
                sizes = sizes.split(',').map(s => s.trim());
            }
        }
        if (Array.isArray(sizes)) {
            sizes.forEach(size => {
                const cleanSize = String(size).replace(/[\[\]"]/g, '').trim();
                if (cleanSize) allSizes.add(cleanSize);
            });
        }
    });

    // Feature: Clean up sizes for footwear context
    const urlParams = new URLSearchParams(window.location.search);
    let category = (urlParams.get('category') ? urlParams.get('category').toLowerCase() : '');

    // If no category in URL, try to guess from products being displayed
    if (!category && allProducts.length > 0) {
        const firstProd = allProducts[0];
        category = (firstProd.category || firstProd.categoria || '').toLowerCase();
    }

    const isClothesCategory = category.includes('petos') || category.includes('camisetas') || ['clothes', 'ropa'].includes(category);
    const isFootwearCategory = ['guayos', 'tenis-guayos', 'futsal', 'tenis', 'running', 'tenis-running', 'ninos', 'shoes', 'calzado'].includes(category);

    let sizesArray = [];

    if (isClothesCategory) {
        // ONLY show S, M, L, XL for clothes, STRICTLY removing any numbers
        sizesArray = Array.from(allSizes)
            .filter(s => ["S", "M", "L", "XL", "XXL", "XS"].includes(s.toUpperCase()))
            .sort((a, b) => {
                const order = { "XS": 0, "S": 1, "M": 2, "L": 3, "XL": 4, "XXL": 5 };
                const orderA = order[a.toUpperCase()] !== undefined ? order[a.toUpperCase()] : 99;
                const orderB = order[b.toUpperCase()] !== undefined ? order[b.toUpperCase()] : 99;
                return orderA - orderB;
            });
    } else if (isFootwearCategory) {
        // ONLY show numerical sizes for footwear
        sizesArray = Array.from(allSizes)
            .filter(s => !isNaN(parseFloat(s)))
            .sort((a, b) => parseFloat(a) - parseFloat(b));
    } else {
        // General fallback: remove numbers if clothing-like sizes dominate
        const hasLetters = Array.from(allSizes).some(s => isNaN(parseFloat(s)));
        const hasNumbers = Array.from(allSizes).some(s => !isNaN(parseFloat(s)));

        sizesArray = Array.from(allSizes).sort((a, b) => {
            const isANumber = !isNaN(parseFloat(a));
            const isBNumber = !isNaN(parseFloat(b));
            if (isANumber && isBNumber) return parseFloat(a) - parseFloat(b);
            if (isANumber) return -1;
            if (isBNumber) return 1;
            return a.localeCompare(b);
        });
    }

    const container = document.getElementById('sizeFilters');
    if (container) {
        const newHTML = sizesArray.map(size => {
            const label = eurSizeLabel(size);
            return `
            <label class="filter-checkbox">
                <input type="checkbox" value="${size}" data-filter="size" ${activeFilters.sizes.includes(size) ? 'checked' : ''}>
                <span>${label}</span>
            </label>
        `;}).join('');
        
        // Only update DOM if content actually changed to avoid layout thrashing
        if (container.getAttribute('data-last-html') !== newHTML) {
            container.innerHTML = newHTML;
            container.setAttribute('data-last-html', newHTML);
            attachFilterListeners();
        }
    }
}

function attachFilterListeners() {
    // 1. Remove old listeners (if they were attached directly)
    // Actually, better: Use Event Delegation.
}

function setupFilters() {
    // Use Event Delegation for better performance and to avoid listener leaks
    const sidebar = document.getElementById('filtersSidebar');
    if (sidebar) {
        sidebar.addEventListener('change', (e) => {
            const el = e.target;
            const filterType = el.getAttribute('data-filter');
            
            // Handle discount filter even if it has no data-filter
            if (el.id === 'discountFilter') {
                activeFilters.discount = el.checked;
                applyFilters(true); // User action: Scroll to top
                return;
            }

            if (!filterType) return;

            const val = String(el.value); // Always stringify
            if (filterType === 'brand') {
                el.checked ? activeFilters.brands.push(val) : activeFilters.brands = activeFilters.brands.filter(b => b !== val);
            } else if (filterType === 'size') {
                el.checked ? activeFilters.sizes.push(val) : activeFilters.sizes = activeFilters.sizes.filter(s => String(s) !== val);
            } else if (filterType === 'price') {
                el.checked ? activeFilters.prices.push(val) : activeFilters.prices = activeFilters.prices.filter(p => p !== val);
            }
            applyFilters(true); // User action: Scroll to top
        });
    }

    const clearBtn = document.getElementById('clearFilters');
    if (clearBtn) clearBtn.addEventListener('click', clearAllFilters);
}

// Utility definitions moved to top for safety


let applyFiltersTimeout = null;
function applyFilters(shouldScroll = false) {
    if (applyFiltersTimeout) clearTimeout(applyFiltersTimeout);
    applyFiltersTimeout = setTimeout(() => {
        executeApplyFilters(shouldScroll);
    }, 250); // Increased debounce for mobile stability
}


function executeApplyFilters(shouldScroll = false) {
    // 1. Reset Pagination
    currentPage = 1;

    // Pre-normalize category filter once
    const fCat = activeFilters.category ? normalize(activeFilters.category) : '';
    const isSpecialCat = fCat === 'todas-las-referencias';
    const allowedCats = fCat.split(',').map(c => c.trim()).filter(c => c);

    if (!Array.isArray(allProducts)) {
        console.warn('[FILTER] AllProducts is not an array, resetting to empty.');
        allProducts = [];
    }

    // 2. Filter correctly with all sub-filters
    filteredProducts = allProducts.filter(product => {
        if (!product) return false;
        
        // --- 0. Search Filter ---
        if (activeFilters.search) {
            const query = normalize(activeFilters.search);
            const pName = normalize(product.name || '');
            const pBrand = normalize(product.brand || product.marca || '');
            const pCat = normalize(product.category || product.categoria || '');
            
            const matchesQuery = pName.includes(query) || pBrand.includes(query) || pCat.includes(query);
            if (!matchesQuery) return false;
        }
        
        // --- 1. Category Filter ---
        if (fCat && !isSpecialCat) {
            const rawCat = product.category || product.categoria || '';
            const pCat = normalize(rawCat);
            
            // Check for exact matches first
            let matches = allowedCats.some(cat => pCat === cat);

            // TENIS: match exacto únicamente — nunca hacer match con tenis-guayos
            if (allowedCats.some(c => c === 'tenis')) {
                return pCat === 'tenis';
            }

            // GUAYOS: match exacto — nunca hacer match con tenis-guayos
            if (allowedCats.some(c => c === 'guayos')) {
                return pCat === 'guayos';
            }

            // EMERGENCY BYPASS & FLEXIBLE MATCH:
            // Si no hay match exacto pero estamos en Petos/Camisetas, buscamos coincidencia parcial
            const isTargetingPetos = fCat.includes('peto') || fCat.includes('camiseta');
            if (isTargetingPetos) {
                const search = ((product.name || '') + ' ' + rawCat).toLowerCase();
                if (search.includes('peto') || search.includes('camiseta')) {
                    matches = true;
                }
            }

            // MAX SPORT: los productos max-sport también aparecen en futsal
            const isTargetingFutsal = allowedCats.some(c => c === 'futsal');
            if (isTargetingFutsal && !matches) {
                if (pCat === 'maxsport' || pCat === 'max-sport' ||
                    normalize(product.brand || product.marca || '').includes('max') ||
                    normalize(product.name || '').includes('maxsport')) {
                    matches = true;
                }
            }

            // MAX SPORT: cuando se filtra por max-sport, incluir también por nombre/brand
            const isTargetingMaxSport = allowedCats.some(c => c === 'maxsport');
            if (isTargetingMaxSport && !matches) {
                const searchStr = normalize((product.name || '') + ' ' + (product.brand || product.marca || ''));
                if (searchStr.includes('max')) {
                    matches = true;
                }
            }

            // SAPRIX: cuando se filtra por saprix, incluir también por categoría, marca o nombre
            const isTargetingSaprix = allowedCats.some(c => c === 'saprix');
            if (isTargetingSaprix && !matches) {
                const searchStr = normalize((product.name || '') + ' ' + (product.brand || product.marca || '') + ' ' + (product.category || product.categoria || ''));
                if (searchStr.includes('saprix')) {
                    matches = true;
                }
            }

            if (!matches) return false;
        }

        // --- 2. Brand Filter ---
        if (activeFilters.brands.length > 0) {
            const pBrand = (product.brand || product.marca || '').toLowerCase();
            const pName = (product.name || '').toLowerCase();
            
            const match = activeFilters.brands.some(b => {
                const searchBrand = b.toLowerCase();

                // JOMA: muestra todos los productos de la marca Joma
                if (searchBrand === 'joma') {
                    return pBrand.includes('joma') || pName.includes('joma');
                }

                return pBrand.includes(searchBrand) || pName.includes(searchBrand);
            });
            
            if (!match) return false;
        }

        // --- 3. Price Filter ---
        if (activeFilters.prices.length > 0) {
            const price = parsePrice(product.price || product.precio);
            let match = false;
            activeFilters.prices.forEach(range => {
                const [min, max] = range.split('-').map(Number);
                if (price >= min && price <= max) match = true;
            });
            if (!match) return false;
        }

        // --- 4. Size Filter ---
        if (activeFilters.sizes.length > 0) {
            const rawSizes = product.sizes || product.tallas || [];
            let pSizes = [];
            if (Array.isArray(rawSizes)) {
                pSizes = rawSizes.map(s => String(s).replace(/[\[\]"]/g, '').trim());
            } else if (typeof rawSizes === 'string') {
                pSizes = rawSizes.replace(/[\[\]"]/g, '').split(',').map(s => s.trim());
            }
            if (!activeFilters.sizes.some(s => pSizes.includes(String(s)))) return false;
        }

        // --- 5. Discount Filter ---
        if (activeFilters.discount) {
            if (!product.discount && !product.descuento) return false;
        }

        return true;
    });

    // --- SORTING: 1° Con stock (más reciente primero) → 2° Agotados (más reciente primero) ---
    // Precompute the out-of-stock flag ONCE per product. Previously the flag was
    // recomputed inside the sort comparator (O(N log N) times, each doing an
    // inventory.reduce + size parse), making every filter change O(N log N · M).
    // Misma lógica exacta que createProductCardHTML usa para el badge AGOTADO.
    const __footwearCats = ['guayos','tenis-guayos','futsal','tenis','running','tenis-running','ninos',
                             'tenis-futbol','fútbol-sala','fútbol sala','futbol sala','max-sport'];
    const __oosCache = new Map();
    for (let __i = 0; __i < filteredProducts.length; __i++) {
        const __p = filteredProducts[__i];
        const inventory = __p.inventory || [];
        const totalStock = inventory.reduce((sum, inv) => sum + Number(inv.stock || 0), 0);

        const rawSizes = __p.sizes || __p.tallas;
        let hasSizes = false;
        if (rawSizes) {
            if (Array.isArray(rawSizes)) hasSizes = rawSizes.map(s => String(s).trim()).filter(Boolean).length > 0;
            else if (typeof rawSizes === 'string') {
                try {
                    const parsed = rawSizes.startsWith('[') ? JSON.parse(rawSizes) : rawSizes.split(',');
                    hasSizes = parsed.map(s => String(s).trim()).filter(Boolean).length > 0;
                } catch(e) { hasSizes = rawSizes.trim().length > 0; }
            }
        }

        const isFootwear = __footwearCats.includes((__p.category || __p.categoria || '').toLowerCase().trim());

        __oosCache.set(__p, (inventory.length > 0 && totalStock <= 0) || (isFootwear && !hasSizes));
    }

    filteredProducts.sort((a, b) => {
        const aOut = __oosCache.get(a) ? 1 : 0;
        const bOut = __oosCache.get(b) ? 1 : 0;

        // Primero disponibles, luego agotados
        if (aOut !== bOut) return aOut - bOut;

        // Dentro del mismo grupo: más reciente primero
        const aDate = a.created_at ? new Date(a.created_at).getTime() : 0;
        const bDate = b.created_at ? new Date(b.created_at).getTime() : 0;
        return bDate - aDate;
    });

    // 3. Populate Filters only on first substantial load to avoid wiping user selection during interaction?
    // Actually proper pattern is to populate based on ALL data, not filtered data, so that's fine.
    // We only populate once usually, or check if empty.
    // 3. Populate Filters
    const brandContainer = document.getElementById('brandFilters');
    if (brandContainer && brandContainer.children.length === 0) populateBrandFilters();

    // Always refresh size filters to match current category
    const sizeContainer = document.getElementById('sizeFilters');
    if (sizeContainer) populateSizeFilters();

    // 4. Render First Page
    renderProducts(true, shouldScroll);
    updateResultsCount();
}

function parsePrice(priceString) {
    if (typeof priceString === 'number') return priceString;
    if (!priceString) return 0;
    if (typeof priceString === 'string') {
        const clean = priceString.replace(/[^\d]/g, '');
        return parseInt(clean) || 0;
    }
    return 0;
}

function formatDisplayPrice(price) {
    if (!price || price === '0' || price === 0 || price === '$0' || price === '0.00') return '$0';
    
    if (typeof price === 'number') {
        return '$' + price.toLocaleString('es-CO');
    }
    
    // Si es un string con números, extraerlos y formatearlos
    if (typeof price === 'string') {
        const cleanDigits = price.replace(/[^\d]/g, '');
        if (cleanDigits) {
            return '$' + parseInt(cleanDigits, 10).toLocaleString('es-CO');
        }
    }
    
    return price;
}

// ==================== RENDERING (CHUNKED) ====================
function renderProducts(reset = true, shouldScroll = false) {
    if (isRendering) return;
    isRendering = true;

    const productsGrid = document.getElementById('productsGrid');
    const emptyState = document.getElementById('emptyState');
    const sentinelNodes = document.querySelectorAll('.scroll-sentinel');

    for (let i = 0; i < sentinelNodes.length; i++) {
        sentinelNodes[i].remove();
    }
    
    // Performance: Disconnect existing observer to prevent lag on rapid category switches
    if (reset && (typeof observer !== 'undefined' && observer)) {
        observer.disconnect();
    }

    if (filteredProducts.length === 0) {
        // Only show empty state if first network fetch is finished AND we still have 0 results
        if (firstLoadComplete) {
            productsGrid.style.display = 'none';
            emptyState.style.display = 'block';
            hideSkeletonLoaders(); // Final state, hide loaders
        } else {
            // Still loading or trying cache: keep grid hidden if empty, show skeletons
            productsGrid.style.display = 'none';
            emptyState.style.display = 'none';
            showSkeletonLoaders();
        }
        isRendering = false;
        return;
    }

    productsGrid.style.display = 'grid';
    emptyState.style.display = 'none';

    // If reset, clear innerHTML. Then append chunk 1.
    if (reset) {
        productsGrid.innerHTML = '';
        if (shouldScroll) window.scrollTo(0, 0);
    }

    const start = (currentPage - 1) * itemsPerPage;
    const end = start + itemsPerPage;
    const chunk = filteredProducts.slice(start, end);

    // Create HTML - pass index to optimize 'loading' attribute logic
    const html = chunk.map((product, idx) => createProductCardHTML(product, start + idx)).join('');

    // Append to Grid
    if (reset) {
        productsGrid.innerHTML = html;
    } else {
        productsGrid.insertAdjacentHTML('beforeend', html);
    }

    // Add Sentinel if there are more products to show
    if (end < filteredProducts.length) {
        const sentinel = document.createElement('div');
        sentinel.className = 'scroll-sentinel';
        sentinel.style.height = '10px';
        sentinel.style.width = '100%';
        productsGrid.appendChild(sentinel);

        // Observe it
        if (observer) observer.observe(sentinel);
    }
    
    isRendering = false;
}




function createProductCardHTML(product, absoluteIndex = 999) {
    // Defensive size parsing logic for rendering
    let currentSizes = [];
    const rawSizes = product.sizes || product.tallas;
    if (rawSizes) {
        if (Array.isArray(rawSizes)) {
            // Clean up elements that might still have brackets or quotes from previous bad imports
            currentSizes = rawSizes.map(s => String(s).replace(/[\[\]"]/g, '').trim()).filter(Boolean);
        } else if (typeof rawSizes === 'string') {
            try {
                if (rawSizes.startsWith('[') && rawSizes.endsWith(']')) {
                    currentSizes = JSON.parse(rawSizes).map(s => String(s).replace(/[\[\]"]/g, '').trim()).filter(Boolean);
                } else {
                    currentSizes = rawSizes.split(',').map(s => s.trim()).filter(Boolean);
                }
            } catch (e) {
                currentSizes = rawSizes.replace(/[\[\]"]/g, '').split(',').map(s => s.trim()).filter(Boolean);
            }
        }
    }

    const hasSizes = currentSizes.length > 0;
    const rawColors = product.colors || product.colores;
    const hasColors = rawColors && Array.isArray(rawColors) && rawColors.length > 0;
    const requiresSelection = hasSizes || hasColors;

    // DEBUG: Check category logic
    const category = (product.category || product.categoria || '').toLowerCase().trim();

    // PORTADA (Cover) = always product.image (uploaded/main photo)
    // GALERÍA (Gallery in modal) = product.image + extra links from product.images
    let coverImage = product.image || 'images/logo-tm.png';
    
    // Normalize Supabase URL if old bucket name is present
    if (typeof coverImage === 'string' && coverImage.includes('/public/products/')) {
        coverImage = coverImage.replace('/public/products/', '/public/product-images/');
    }
    
    let extraImages = [];
    if (product.images && Array.isArray(product.images) && product.images.length > 0) {
        extraImages = product.images;
    }
    
    // Full gallery: cover first, then extra photos (avoid duplicates)
    const images = [coverImage, ...extraImages.filter(img => img !== coverImage)];
    const hasMultipleImages = images.length > 1;
    // Optimization: Show max 2 images in catalog (cover + 1 hover). Full gallery opens in modal.
    const catalogImages = images.slice(0, 2);
    const mainImage = coverImage;

    // Determine correct selector type (Chips vs Dropdown)
    const isFootwear = ['guayos', 'tenis-guayos', 'futsal', 'tenis', 'running', 'tenis-running', 'ninos', 'tenis-futbol', 'fútbol-sala', 'fútbol sala', 'futbol sala', 'max-sport', 'saprix'].includes(category);

    const inventory = product.inventory || [];
    const totalStock = inventory.reduce((sum, inv) => sum + (inv.stock || 0), 0);
    const isOutOfStock = (inventory.length > 0 && totalStock <= 0) || (isFootwear && !hasSizes);

    return `
        <div class="product-card ${isOutOfStock ? 'out-of-stock' : ''}" data-id="${product.id}" data-category="${product.category}">
            ${isOutOfStock ? `<div class="product-badge out-of-stock-badge">AGOTADO</div>` : (() => {
                const isMaxSport = (product.category === 'max-sport') || 
                    ((product.brand || product.marca || '').toLowerCase().includes('max'));
                const isSaprix = (product.category === 'saprix') || 
                    ((product.brand || product.marca || '').toLowerCase().includes('saprix'));
                const badgeText = isMaxSport ? '⭐ MAX SPORT' : (isSaprix ? '⭐ SAPRIX' : (product.badge || product.etiqueta || ''));
                return badgeText ? `<div class="product-badge">${badgeText}</div>` : '';
            })()}
            <div class="product-image-container" data-product-id="${product.id}" onclick="if(!event.target.closest('.carousel-btn') && !event.target.closest('.carousel-dot') && !event.target.closest('.action-btn')) openProductModal('${product.id}')" style="cursor: pointer;">
                ${catalogImages.map((img, idx) => {
                    const optImg = (typeof window.optimizeImageUrl === 'function') ? window.optimizeImageUrl(img, 480) : img;
                    return `
                    <img ${idx === 0 ? `src="${optImg}"` : `src="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=" data-lazy="${optImg}"`} 
                         data-orig="${img}"
                         onerror="if(!this.dataset.fb){this.dataset.fb=1;this.src=this.dataset.orig||'images/logo-tm.png';}"
                         alt="${product.name}" 
                         class="product-image ${idx === 0 ? 'active' : ''} ${idx === 1 ? 'hover-img' : ''}" 
                         loading="${(absoluteIndex < 4 && idx === 0) ? 'eager' : 'lazy'}"
                         decoding="async"
                         width="300" 
                         height="300"
                         style="background: #111; aspect-ratio: 1/1; object-fit: cover;">
                `;
                }).join('')}
                <div class="product-actions">
                    <button class="action-btn quick-view" onclick="openQuickView('${product.id}')" aria-label="Vista Rápida">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                    </button>
                </div>
                ${hasMultipleImages ? `
                    <button class="carousel-btn carousel-prev" onclick="changeProductImage('${product.id}', -1)">
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <polyline points="15 18 9 12 15 6"></polyline>
                        </svg>
                    </button>
                    <button class="carousel-btn carousel-next" onclick="changeProductImage('${product.id}', 1)">
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <polyline points="9 18 15 12 9 6"></polyline>
                        </svg>
                    </button>
                    <div class="carousel-dots">
                        ${catalogImages.map((_, index) => `
                            <span class="carousel-dot ${index === 0 ? 'active' : ''}" onclick="goToProductImage('${product.id}', ${index})"></span>
                        `).join('')}
                    </div>
                ` : ''}
            </div>
            <div class="product-info" onclick="openProductModal('${product.id}')" style="cursor: pointer;">
                <h3 class="product-name">${product.name.replace(/joma/gi, 'Joma ORIGINAL')}</h3>
                <div class="product-price-container">
                    ${(function() {
                        const dbOld = product.oldPrice || product.oldprice || product.old_price || product.precio_anterior;
                        return (dbOld ? `<span class="product-old-price">${formatDisplayPrice(dbOld)}</span>` : '')
                             + `<span class="product-price">${formatDisplayPrice(product.price || product.precio)}</span>`;
                    })()}
                </div>

                <div class="view-details-tag">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
                        <circle cx="9" cy="21" r="1"></circle>
                        <circle cx="20" cy="21" r="1"></circle>
                        <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path>
                    </svg>
                    <span>Agregar al Carrito</span>
                </div>
            </div>
        </div>
    `;
}

// ==================== PROFESSIONAL MODAL LOGIC (Virtual RPM Engine) ====================
async function openProductModal(productId) {
    const product = allProducts.find(p => p.id == productId);
    if (!product) return;

    // Use the inventory already attached from the bulk fetch; only hit the network
    // if it was never attached (rare legacy cache). Avoids a per-modal Supabase call.
    let inventory = Array.isArray(product.inventory) ? product.inventory : [];
    if (!Array.isArray(product.inventory) && window.supabaseClient) {
        try {
            const { data, error } = await window.supabaseClient
                .from('inventory')
                .select('size, stock')
                .eq('product_id', productId);
            if (!error && data) inventory = data;
        } catch (err) { console.error('Error fetching stock:', err); }
    }


    const modal = document.getElementById('productModal');
    if (!modal) return;

    // Reset state
    selectedModalSize = null;
    selectedModalColor = null;
    modalQty = 1;
    const qtyValueDisplay = document.getElementById('modalQtyValue');
    if (qtyValueDisplay) qtyValueDisplay.textContent = '1';

    // Show Modal IMMEDIATELY with cached data to avoid 'stuck button' feel
    modal.classList.add('active');
    
    // iOS-Safe Scroll Lock
    const scrollY = window.scrollY;
    document.documentElement.style.setProperty('--scroll-y', `-${scrollY}px`);
    document.body.classList.add('modal-open');
    document.body.dataset.scrollY = scrollY;

    // Meta Pixel Tracking
    if (window.MetaEvents && typeof window.MetaEvents.viewContent === 'function') {
        window.MetaEvents.viewContent(product);
    }

    // Reset main image immediately to avoid showing previous product
    const mainImg = document.getElementById('currentModalImg');
    if (mainImg) {
        const previewSrc = product.image || (Array.isArray(product.images) && product.images[0]) || '';
        if (previewSrc) {
            mainImg.dataset.orig = previewSrc;
            mainImg.src = (typeof window.optimizeImageUrl === 'function') ? window.optimizeImageUrl(previewSrc, 480) : previewSrc;
            mainImg.alt = product.name;
            mainImg.style.opacity = '1';
        } else {
            mainImg.src = 'images/logo-tm.png';
            mainImg.alt = 'Cargando...';
            mainImg.style.opacity = '0.5';
        }
    }
    currentMainModalImage = '';

    // Set textual details
    const titleEl = document.getElementById('modalTitle');
    const categoryEl = document.getElementById('modalCategory');
    const priceEl = document.getElementById('modalPrice');
    
    if (titleEl) titleEl.textContent = product.name;
    if (categoryEl) categoryEl.textContent = product.category || product.categoria || 'Calzado';
    if (priceEl) {
        priceEl.textContent = formatDisplayPrice(product.price || product.precio);
    }

    // Update Addi Widget in Modal
    const addiContainer = document.getElementById('modalAddiContainer');
    if (addiContainer) {
        const addiPrice = (product.price || product.precio || '0').toString().replace(/[^0-9]/g, '') || '0';
        addiContainer.innerHTML = `<addi-widget price="${addiPrice}" ally-slug="${window.addiAllySlug || 'tennisymasco-ecommerce'}"></addi-widget>`;
    }

    if (mainImg) {
        mainImg.onerror = () => {
            if (mainImg.dataset.orig && !mainImg.dataset.fb) {
                mainImg.dataset.fb = '1';
                mainImg.src = mainImg.dataset.orig;
                return;
            }
            console.warn('[MODAL] Image failed to load, using logo as fallback');
            if (mainImg.src !== 'images/logo-tm.png') {
                mainImg.src = 'images/logo-tm.png';
            }
        };
    }
    
    const oldPrice = product.oldPrice || product.oldprice || product.old_price || product.precio_anterior;
    const oldPriceEl = document.getElementById('modalOldPrice');
    if (oldPrice && oldPriceEl) {
        oldPriceEl.textContent = formatDisplayPrice(oldPrice);
        oldPriceEl.style.display = 'block';
    } else if (oldPriceEl) {
        oldPriceEl.style.display = 'none';
    }

    // Initialize Images
    const modalThumbnails = document.getElementById('modalThumbnails');
    const modalMainImgContainer = document.getElementById('modalMainImage');
    modalThumbnails.innerHTML = '';
    
    // 1. Get initial images from product object: Portada first, then gallery
    let coverSrc = product.image || 'images/logo-tm.png';
    let extraSrcs = Array.isArray(product.images) ? product.images : [];
    
    // Normalize and Filter
    let images = [coverSrc, ...extraSrcs]
        .filter(img => img && typeof img === 'string')
        .map(img => img.includes('/public/products/') ? img.replace('/public/products/', '/public/product-images/') : img);
    
    // Dedup
    images = [...new Set(images)];

    // Set main image immediately using cached 480px preview while 640px loads
    if (mainImg && images[0]) {
        setModalMainImage(images[0], product.name);
        currentMainModalImage = images[0];
    }

    // Show initial data
    document.getElementById('modalTitle').textContent = product.name;
    renderModalThumbnails(images, product.name);
    
    // Now fetch extra images in the background if they exist
    if (product.folder && typeof window.getImagesFromFolder === 'function') {
        try {
            console.log('[DEBUG] Fetching extra images for:', product.folder);
            const extraImages = await window.getImagesFromFolder(product.folder);
            
            if (extraImages && extraImages.length > 0) {
                // Merge and dedup
                const allImages = [...new Set([...images, ...extraImages])];
                console.log('[DEBUG] Extra images found:', extraImages.length);
                renderModalThumbnails(allImages, product.name);
                
                // If it was just the logo before, update main image
                if (mainImg && mainImg.src.includes('logo-tm.png') && allImages[0]) {
                    setModalMainImage(allImages[0], product.name);
                    currentMainModalImage = allImages[0];
                }
            }
        } catch (err) {
            console.error('[ERROR] Failed to discover images:', err);
        }
    }

    // Continue modal initialization...
    // Populate Colors (Pills)
    const colorGroup = document.getElementById('modalColorGroup');
    const colorPills = document.getElementById('modalColorPills');
    const productColors = product.colors || product.colores || [];
    
    if (colorGroup && colorPills) {
        if (productColors.length > 0) {
            colorGroup.style.display = 'block';
            colorPills.innerHTML = productColors.map(color => `
                <div class="pill" onclick="selectModalColor('${color}', this)">${color}</div>
            `).join('');
        } else {
            colorGroup.style.display = 'none';
        }
    }

    // Populate Sizes (Pills)
    const sizeGroup = document.getElementById('modalSizeGroup');
    const sizePills = document.getElementById('modalSizePills');
    
    let productSizes = [];
    const rawSizes = product.sizes || product.tallas;
    if (rawSizes) {
        if (Array.isArray(rawSizes)) {
            productSizes = rawSizes.map(s => String(s).replace(/[\[\]"]/g, '').trim()).filter(Boolean);
        } else if (typeof rawSizes === 'string') {
            try {
                productSizes = JSON.parse(rawSizes).map(s => String(s).replace(/[\[\]"]/g, '').trim()).filter(Boolean);
            } catch (e) {
                productSizes = rawSizes.split(',').map(s => s.trim()).filter(Boolean);
            }
        }
    }

    if (sizeGroup && sizePills) {
        if (productSizes.length > 0) {
            sizeGroup.style.display = 'block';
            sizePills.innerHTML = productSizes.map(size => {
                // If inventory exists, check stock. If no inventory records at all, allow as 'managed but unknown' or 'not managed yet'
                // For better UX, if NO inventory records exist for THIS product, we allow all sizes (legacy mode)
                const stockItem = inventory.find(inv => String(inv.size) === String(size));
                const stockCount = stockItem ? stockItem.stock : (inventory.length === 0 ? 1 : 0);
                const isOutOfStock = stockCount <= 0;
                
                const label = eurSizeLabel(size);
                const displayLabel = isOutOfStock ? `${label} (Agotado)` : label;
                const disabledClass = isOutOfStock ? 'disabled out-of-stock' : '';
                const clickAction = isOutOfStock ? '' : `onclick="selectModalSize('${size}', this)" ontouchstart="selectModalSize('${size}', this)"`;
                
                return `<div class="pill ${disabledClass}" ${clickAction}>${displayLabel}</div>`;
            }).join('');
        } else {
            sizeGroup.style.display = 'none';
        }
    }

/** No-op to clean up the duplicated logic below **/

    // Setup Add to Cart Button
    const addToCartBtn = document.getElementById('modalAddToCartBtn');
    if (addToCartBtn) {
        addToCartBtn.onclick = () => {
            if (productSizes.length > 0 && !selectedModalSize) {
                showNotification('Por favor selecciona una talla 👟', 'error');
                return;
            }
            if (productColors.length > 0 && !selectedModalColor) {
                showNotification('Por favor selecciona un color 🎨', 'error');
                return;
            }

            if (typeof addToCart === 'function') {
                addToCart(product.id, selectedModalSize, selectedModalColor, modalQty);
                showNotification('✅ ¡Producto agregado al carrito!', 'success');
                closeProductModal();
            }
        };
    }

    // Setup Buy Now Button (Pasarela)
    const buyNowBtn = document.getElementById('modalBuyNowBtn');
    if (buyNowBtn) {
        // Update text as requested
        buyNowBtn.innerHTML = `
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"></path></svg>
            COMPRAR AHORA
        `;
        
        buyNowBtn.onclick = (e) => {
            if (e) e.preventDefault();
            
            if (productSizes.length > 0 && !selectedModalSize) {
                showNotification('⚠️ Por favor selecciona tu Talla primero', 'error');
                // Highlight size group and SHAKE it
                const sizeGroup = document.getElementById('modalSizeGroup');
                if (sizeGroup) {
                    sizeGroup.classList.add('shake');
                    setTimeout(() => sizeGroup.classList.remove('shake'), 600);
                }
                return;
            }
            if (productColors.length > 0 && !selectedModalColor) {
                showNotification('⚠️ Por favor selecciona un Color', 'error');
                return;
            }

            if (typeof addToCart === 'function') {
                addToCart(product.id, selectedModalSize, selectedModalColor, modalQty);
                closeProductModal();
                // Ya no redirige al checkout, se queda en el carrito como antes
            }
        };
    }

    // Note: Modal activated at the start of openProductModal for better UX
}

const preloadedModalUrls = new Set();

function preloadModalImage(imgUrl) {
    if (!imgUrl || typeof window.optimizeImageUrl !== 'function') return;
    const hiRes = window.optimizeImageUrl(imgUrl, 640);
    if (preloadedModalUrls.has(hiRes)) return;
    const pre = new Image();
    pre.onload = () => preloadedModalUrls.add(hiRes);
    pre.src = hiRes;
}

function setModalMainImage(imgUrl, productName) {
    const mainImg = document.getElementById('currentModalImg');
    if (!mainImg || !imgUrl) return;
    delete mainImg.dataset.fb;
    mainImg.dataset.orig = imgUrl;
    if (productName) mainImg.alt = productName;
    mainImg.style.opacity = '1';
    currentMainModalImage = imgUrl;

    const hiRes = (typeof window.optimizeImageUrl === 'function') ? window.optimizeImageUrl(imgUrl, 640) : imgUrl;
    if (preloadedModalUrls.has(hiRes) || hiRes === imgUrl) {
        mainImg.src = hiRes;
        return;
    }

    // Show already-cached thumbnail (160px) immediately while 640px finishes (avoids extra network request)
    const instantSrc = (typeof window.optimizeImageUrl === 'function') ? window.optimizeImageUrl(imgUrl, 160) : imgUrl;
    if (mainImg.src !== instantSrc && !mainImg.src.includes('&w=480')) {
        mainImg.src = instantSrc;
    }

    const loader = new Image();
    loader.onload = () => {
        preloadedModalUrls.add(hiRes);
        if (currentMainModalImage === imgUrl) {
            mainImg.src = hiRes;
        }
    };
    loader.src = hiRes;
}

function renderModalThumbnails(images, productName) {
    const modalThumbnails = document.getElementById('modalThumbnails');
    if (!modalThumbnails) return;

    modalThumbnails.innerHTML = '';
    // Filter out invalid/empty URLs
    const validImages = images.filter(url => url && typeof url === 'string' && url.trim().length > 5);
    
    validImages.forEach((imgUrl, idx) => {
        const thumb = document.createElement('div');
        thumb.className = `thumb-item ${idx === 0 ? 'active' : ''}`;
        const optThumb = (typeof window.optimizeImageUrl === 'function') ? window.optimizeImageUrl(imgUrl, 160) : imgUrl;
        thumb.innerHTML = `<img src="${optThumb}" data-orig="${imgUrl}" onerror="if(!this.dataset.fb){this.dataset.fb=1;this.src=this.dataset.orig||'images/logo-tm.png';}" alt="${productName}" decoding="async">`;
        thumb.onclick = () => {
            document.querySelectorAll('.thumb-item').forEach(t => t.classList.remove('active'));
            thumb.classList.add('active');
            setModalMainImage(imgUrl, productName);
        };
        modalThumbnails.appendChild(thumb);
        preloadModalImage(imgUrl);
    });

    // Set main image if container exists and not already set
    const mainImg = document.getElementById('currentModalImg');
    if (mainImg && images.length > 0) {
        const currentSrc = mainImg.getAttribute('src');
        // If empty, broken, placeholder, or just weird - set the first image
        if (!currentSrc || currentSrc === '' || currentSrc.includes('placeholder') || currentSrc.includes('logo-tm') || currentSrc.length < 5) {
            setModalMainImage(images[0], productName);
        }
    }
}

function selectModalSize(size, element) {
    if (window.lastSizeClick && Date.now() - window.lastSizeClick < 100) return;
    // Guard: do not allow selecting unavailable sizes
    if (element.classList.contains('disabled') || element.classList.contains('out-of-stock')) return;
    window.lastSizeClick = Date.now();

    selectedModalSize = size;
    // Usar la referencia directa al contenedor padre ya conocido para evitar búsquedas lentas en mobile
    const pills = element.parentElement.children;
    for (let i = 0; i < pills.length; i++) pills[i].classList.remove('active');
    element.classList.add('active');
}

function selectModalColor(color, element) {
    selectedModalColor = color;
    element.parentElement.querySelectorAll('.pill').forEach(p => p.classList.remove('active'));
    element.classList.add('active');
}

function closeProductModal() {
    const modal = document.getElementById('productModal');
    if (modal) {
        modal.classList.remove('active');
        
        // Restore scroll position
        const scrollY = parseInt(document.body.dataset.scrollY || '0');
        document.body.classList.remove('modal-open');
        document.body.style.top = '';
        document.body.style.overflow = '';
        document.documentElement.style.removeProperty('--scroll-y');
        window.scrollTo(0, scrollY);

        // Reset state para el próximo producto (evita bugs de talla y cantidad residuales)
        selectedModalSize = null;
        selectedModalColor = null;
        modalQty = 1;
        const qtyDisplay = document.getElementById('modalQtyValue');
        if (qtyDisplay) qtyDisplay.textContent = '1';
    }
}
function openSizeGuide() {
    const modal = document.getElementById('sizeGuideModal');
    if (modal) modal.classList.add('active');
    // Body overflow is already locked by modal-open class from openProductModal
    // No need to set overflow independently here
}

function closeSizeGuide() {
    const modal = document.getElementById('sizeGuideModal');
    if (modal) modal.classList.remove('active');
    
    // Only restore body scroll if the product modal is also closed
    const productModal = document.getElementById('productModal');
    if (productModal && !productModal.classList.contains('active')) {
        document.body.classList.remove('modal-open');
        document.body.style.overflow = '';
        document.body.style.top = '';
        document.documentElement.style.removeProperty('--scroll-y');
    }
}


function updateModalQty(change) {
    modalQty += change;
    if (modalQty < 1) modalQty = 1;
    const qtyDisplay = document.getElementById('modalQtyValue');
    if (qtyDisplay) qtyDisplay.textContent = modalQty;
}

window.openProductModal = openProductModal;
window.closeProductModal = closeProductModal;
window.selectModalSize = selectModalSize;
window.selectModalColor = selectModalColor;
window.updateModalQty = updateModalQty;

// Update original functions to link to modal
function openQuickView(productId) {
    openProductModal(productId);
}

// Global touch/swipe support for modal images? 
// (Optional, can be added later)

// ==================== IMAGE CAROUSEL FUNCTIONS ====================
function changeProductImage(productId, direction) {
    const container = document.querySelector(`.product-image-container[data-product-id="${productId}"]`);
    if (!container) return;

    const images = container.querySelectorAll('.product-image');
    if (images.length === 0) return;
    const dots = container.querySelectorAll('.carousel-dot');
    
    // Find active index
    let currentIndex = -1;
    images.forEach((img, index) => {
        if (img.classList.contains('active')) currentIndex = index;
    });
    if (currentIndex === -1) currentIndex = 0; // fallback

    let newIndex = currentIndex + direction;
    if (newIndex < 0) newIndex = images.length - 1;
    if (newIndex >= images.length) newIndex = 0;

    // Load lazy image if needed
    const newImg = images[newIndex];
    if (newImg.getAttribute('data-lazy') && (newImg.getAttribute('src') === '' || newImg.getAttribute('src').startsWith('data:'))) {
        newImg.setAttribute('src', newImg.getAttribute('data-lazy'));
        newImg.removeAttribute('data-lazy');
    }

    images[currentIndex].classList.remove('active');
    newImg.classList.add('active');

    if (dots.length > 0) {
        if (dots[currentIndex]) dots[currentIndex].classList.remove('active');
        if (dots[newIndex]) dots[newIndex].classList.add('active');
    }
}

function goToProductImage(productId, index) {
    const container = document.querySelector(`.product-image-container[data-product-id="${productId}"]`);
    if (!container) return;

    const images = container.querySelectorAll('.product-image');
    if (images.length === 0 || index >= images.length) return;
    const dots = container.querySelectorAll('.carousel-dot');
    
    let currentIndex = -1;
    images.forEach((img, idx) => {
        if (img.classList.contains('active')) currentIndex = idx;
    });
    if (currentIndex === -1) currentIndex = 0;

    if (currentIndex !== index) {
        // Load lazy image if needed
        const newImg = images[index];
        if (newImg.getAttribute('data-lazy') && (newImg.getAttribute('src') === '' || newImg.getAttribute('src').startsWith('data:'))) {
            newImg.setAttribute('src', newImg.getAttribute('data-lazy'));
            newImg.removeAttribute('data-lazy');
        }

        images[currentIndex].classList.remove('active');
        newImg.classList.add('active');

        if (dots.length > 0) {
            if (dots[currentIndex]) dots[currentIndex].classList.remove('active');
            if (dots[index]) dots[index].classList.add('active');
        }
    }
}

// Add touch/swipe support
document.addEventListener('DOMContentLoaded', () => {
    let touchStartX = 0;
    let touchEndX = 0;

    document.addEventListener('touchstart', (e) => {
        if (e.target.closest('.product-image-container')) {
            touchStartX = e.changedTouches[0].screenX;
        }
    }, { passive: true });

    document.addEventListener('touchend', (e) => {
        const container = e.target.closest('.product-image-container');
        if (container) {
            touchEndX = e.changedTouches[0].screenX;
            const productId = container.dataset.productId;

            if (touchEndX < touchStartX - 50) {
                // Swipe left - next image
                changeProductImage(productId, 1);
            }
            if (touchEndX > touchStartX + 50) {
                // Swipe right - previous image
                changeProductImage(productId, -1);
            }
        }
    }, { passive: true });
});

// ==================== SIZE & COLOR SELECTION HANDLER ====================
function handleAddToCart(productId, requiresSize, requiresColor, btnElement) {
    let selectedSize = null;
    let selectedColor = null;
    let hasError = false;

    // Get the product card context
    const sizeEl = document.getElementById(`size-${productId}`);
    const productCard = btnElement ? btnElement.closest('.product-card') : (sizeEl ? sizeEl.closest('.product-card') : null);
    
    if (!productCard) {
        console.error("No se encontró el contenedor del producto");
        return;
    }

    // Validate Size
    if (requiresSize) {
        const sizeSelector = productCard.querySelector(`[id="size-${productId}"]`) || productCard.querySelector('.size-selector') || productCard.querySelector('input[type="hidden"]');
        selectedSize = sizeSelector ? sizeSelector.value : '';

        // Helper to find the visual container (dropdown or grid)
        const sizeGrid = productCard.querySelector(`.size-chips-grid`) || productCard.querySelector(`#size-grid-${productId}`);
        const visualElement = sizeGrid || sizeSelector;

        if (!selectedSize) {
            hasError = true;
            if (visualElement) visualElement.style.border = '2px solid #ff3333';
            if (sizeGrid) visualElement.style.borderRadius = '8px'; // Add radius for grid border

            const errorMsg = document.createElement('div');
            errorMsg.textContent = 'Por favor selecciona una talla';
            errorMsg.style.cssText = 'color: #ff3333; font-size: 12px; margin-top: 5px; font-weight: bold;';
            errorMsg.className = 'selection-error-msg';

            const container = visualElement ? visualElement.parentElement : productCard.querySelector('.size-selector-container');
            const existingError = container.querySelector('.selection-error-msg');
            if (existingError) existingError.remove();

            if (container) container.appendChild(errorMsg);

            setTimeout(() => {
                if (visualElement) visualElement.style.border = '';
                errorMsg.remove();
            }, 3000);
        } else {
            if (visualElement) visualElement.style.border = '';
        }
    }

    // Validate Color
    if (requiresColor) {
        const colorSelector = productCard.querySelector(`[id="color-${productId}"]`) || productCard.querySelector('.color-selector');
        selectedColor = colorSelector ? colorSelector.value : '';

        if (!selectedColor) {
            hasError = true;
            if (colorSelector) colorSelector.style.border = '2px solid #ff3333';

            const errorMsg = document.createElement('div');
            errorMsg.textContent = 'Por favor selecciona un color';
            errorMsg.style.cssText = 'color: #ff3333; font-size: 12px; margin-top: 5px; font-weight: bold;';
            errorMsg.className = 'selection-error-msg';

            const container = colorSelector ? colorSelector.parentElement : productCard.querySelector('.color-selector-container');
            const existingError = container.querySelector('.selection-error-msg');
            if (existingError) existingError.remove();

            if (container) container.appendChild(errorMsg);

            setTimeout(() => {
                if (colorSelector) colorSelector.style.border = '';
                errorMsg.remove();
            }, 3000);
        } else {
            if (colorSelector) colorSelector.style.border = '';
        }
    }

    // If there are errors, stop here
    if (hasError) {
        return;
    }

    // Call addToCart with size and color
    if (typeof addToCart === 'function') {
        addToCart(productId, selectedSize, selectedColor);

        // Reset selectors after adding
        if (requiresSize) {
            const sizeSelector = productCard.querySelector(`[id="size-${productId}"]`) || productCard.querySelector('.size-selector') || productCard.querySelector('input[type="hidden"]');
            if (sizeSelector) sizeSelector.value = '';

            const grid = productCard.querySelector('.size-chips-grid');
            if (grid) {
                grid.querySelectorAll('.size-chip').forEach(chip => chip.classList.remove('selected'));
            }
        }
        if (requiresColor) {
            const colorSelector = productCard.querySelector(`[id="color-${productId}"]`) || productCard.querySelector('.color-selector');
            if (colorSelector) colorSelector.value = '';
        }
    }
}

// Global function (moved out of handleAddToCart)
function selectSize(productId, size, element) {
    // Guard: do not allow selecting unavailable sizes
    if (element.classList.contains('disabled') || element.classList.contains('out-of-stock')) return;

    // 1. Update hidden input
    const productCard = element.closest('.product-card');
    if (!productCard) return;

    const input = productCard.querySelector(`input[type="hidden"]`) || productCard.querySelector(`#size-${productId}`);
    if (input) input.value = size;

    // 2. Update visuals
    const grid = element.closest('.size-chips-grid');
    if (grid) {
        // Remove active class from all chips
        grid.querySelectorAll('.size-chip').forEach(chip => chip.classList.remove('selected'));
        // Add active class to clicked chip
        element.classList.add('selected');

        // Remove error border if it exists
        grid.style.border = '';
        const container = grid.parentElement;
        if (container) {
            const errorMsg = container.querySelector('.selection-error-msg');
            if (errorMsg) errorMsg.remove();
        }
    }
}

// ==================== INFINITE SCROLL ====================
function setupIntersectionObserver() {
    const options = {
        root: null,
        rootMargin: '50px', // Pre-load before user hits bottom
        threshold: 0.1
    };

    observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting && !isRendering) {
                // Remove sentinel from observer to prevent double firing
                observer.unobserve(entry.target);
                entry.target.remove();

                // Load next page
                currentPage++;
                renderProducts(false, false); // Append
            }
        });
    }, options);
}

// ==================== UTILS ====================
function updateResultsCount(count = null) {
    const resultsCount = document.getElementById('resultsCount');
    if (!resultsCount) return;

    if (count === -1) {
        resultsCount.innerHTML = '<span style="opacity: 0.7;">⌛ Cargando...</span>';
        return;
    }

    const total = count !== null ? count : filteredProducts.length;

    // If first load isn't complete and we have no products, keep showing 'Cargando'
    if (!firstLoadComplete && total === 0) {
        resultsCount.innerHTML = '<span style="opacity: 0.7;">⌛ Cargando...</span>';
        return;
    }

    resultsCount.textContent = `${total} ${total === 1 ? 'producto' : 'productos'}`;
}

function clearAllFilters(shouldScroll = false) {
    activeFilters = {
        category: activeFilters.category,
        brands: [],
        prices: [],
        sizes: [],
        discount: false,
        search: ''
    };
    
    // Clear Search Input
    const searchInput = document.getElementById('catalogSearch');
    if (searchInput) searchInput.value = '';
    
    const clearSearchBtn = document.getElementById('clearSearch');
    if (clearSearchBtn) clearSearchBtn.style.display = 'none';

    const checkboxes = document.querySelectorAll('input[type="checkbox"]');
    for (let i = 0; i < checkboxes.length; i++) {
        checkboxes[i].checked = false;
    }
    applyFilters(shouldScroll);
}

function showEmptyState() {
    document.getElementById('productsGrid').style.display = 'none';
    document.getElementById('emptyState').style.display = 'block';
}

function setupMobileFilters() {
    const mobileBtn = document.getElementById('mobileFiltersBtn');
    const sidebar = document.getElementById('filtersSidebar');
    const overlay = document.getElementById('cartOverlay');
    const closeBtn = document.getElementById('closeFilters');

    if (mobileBtn) {
        mobileBtn.addEventListener('click', () => {
            sidebar.classList.add('active');
            if (overlay) overlay.classList.add('active');
            document.body.style.overflow = 'hidden'; // Prevent scroll
        });
    }

    const closeSidebar = () => {
        sidebar.classList.remove('active');
        if (overlay && !document.getElementById('cartDrawer').classList.contains('active')) {
            overlay.classList.remove('active');
        }
        document.body.style.overflow = ''; // Restore scroll
    };

    if (closeBtn) closeBtn.addEventListener('click', closeSidebar);
    if (overlay) overlay.addEventListener('click', closeSidebar);
}

function ensureEssentialCollections() {
    if (!Array.isArray(allProducts)) {
        allProducts = [];
    }
    // Dedup: Ensure we don't duplicate existing products if sync runs multiple times on same array
    const petosExist = allProducts.filter(p => p && normalize(p.category || p.categoria).includes('petos'));
    const camisetasExist = allProducts.filter(p => p && normalize(p.category || p.categoria).includes('camisetas'));

    // Inject missing Petos (Expected: 2 collections at $65.000)
    if (petosExist.length < 2) {
        const hasCalidosos = petosExist.some(p => p.name.includes('Calidosos'));
        const hasPesada = petosExist.some(p => p.name.includes('Pesada'));

        if (!hasCalidosos && !allProducts.some(p => p.id === 'v-petos-1')) {
            console.log('[DEBUG] Injecting virtual Petos: Los Calidosos...');
            allProducts.push({
                id: 'v-petos-1',
                name: 'Colección Los Calidosos',
                category: 'petos',
                price: '$65.000',
                image: 'images/uniformes-main.png',
                sizes: ["S", "M", "L", "XL"],
                colors: ["NEGRO", "MORADO", "ROSADO"],
                images: [
                    'images/uniformes-main.png',
                    'images/collecionpeto1.1.jpeg',
                    'images/collecionpeto1.2.jpeg'
                ]
            });
        }

        if (!hasPesada && !allProducts.some(p => p.id === 'v-petos-2')) {
            console.log('[DEBUG] Injecting virtual Petos: La Pesada...');
            allProducts.push({
                id: 'v-petos-2',
                name: 'Colección La Pesada',
                category: 'petos',
                price: '$65.000',
                image: 'images/petos2_portada.jpg',
                sizes: ["S", "M", "L", "XL"],
                colors: ["BLANCO-AZUL", "NEGRO", "BLANCO-VERDE"],
                images: [
                    'images/petos2_portada.jpg',
                    'images/petos2_blanco_azul_frente.jpg',
                    'images/petos2_blanco_azul_atras.jpg',
                    'images/petos2_negro_verde.jpg',
                    'images/petos2_comparacion.jpg'
                ]
            });
        }
    }

    // Inject Busos Marca Propia
    const busosExist = allProducts.filter(p => p && normalize(p.category || p.categoria).includes('busos'));
    if (busosExist.length < 1 && !allProducts.some(p => p.id === 'v-busos-1')) {
        console.log('[DEBUG] Injecting virtual Busos Marca Propia...');
        allProducts.push({
            id: 'v-busos-1',
            name: '🫠 Buso Marca Propia TENNISYMAS',
            category: 'busos',
            price: '$120.000',
            badge: '⚡ NUEVO',
            image: 'images/buso1.jpeg',
            sizes: ['S', 'M', 'L', 'XL', '2XL'],
            colors: ['BLANCO', 'NEGRO'],
            images: [
                'images/buso1.jpeg',
                'images/buso2.jpeg',
                'images/buso3.jpeg',
                'images/buso4.jpeg',
                'images/buso5.jpeg',
                'images/buso6.jpeg',
                'images/buso7.jpeg',
                'images/buso8.jpeg',
                'images/buso9.jpeg',
                'images/buso10.jpeg',
                'images/buso11.jpeg'
            ]
        });
    }

    // Inject missing Camisetas (Expected: 1 collection at $75.000)
    if (camisetasExist.length < 1) {
        const hasGrasa = camisetasExist.some(p => p.name.includes('Grasa'));

        if (!hasGrasa && !allProducts.some(p => p.id === 'v-camisetas-1')) {
            console.log('[DEBUG] Injecting virtual Camisetas: La Grasa...');
            allProducts.push({
                id: 'v-camisetas-1',
                name: 'Colección La Grasa',
                category: 'camisetas',
                price: '$75.000',
                image: 'images/camisetas_portada.jpg',
                sizes: ["S", "M", "L", "XL"],
                colors: ["BLANCO-AZUL", "NEGRO", "BLANCO-VERDE"],
                images: [
                    'images/camisetas_portada.jpg',
                    'images/camisetas_foto1.jpg',
                    'images/camisetas_foto2.jpg',
                    'images/camisetas_foto3.jpg',
                    'images/camisetas_foto4.jpg'
                ]
            });
        }
    }
}

function showSkeletonLoaders() {
    const skeleton = document.getElementById('skeletonLoader');
    if (skeleton) skeleton.classList.remove('hidden');
}

function hideSkeletonLoaders() {
    const skeleton = document.getElementById('skeletonLoader');
    if (skeleton) skeleton.classList.add('hidden');
}

window.clearAllFilters = clearAllFilters;

// CUSTOM NOTIFICATION SYSTEM
if (typeof showNotification === 'undefined') {
    var showNotification = (message, type = 'info') => {
        let container = document.getElementById('tm-notification-container');
        if (!container) {
            container = document.createElement('div');
            container.id = 'tm-notification-container';
            container.style.cssText = 'position: fixed; top: 20px; right: 20px; z-index: 10001; pointer-events: none;';
            document.body.appendChild(container);
        }

        const toast = document.createElement('div');
        toast.className = `tm-notification ${type}`;
        
        toast.innerHTML = '<span class="message">' + message + '</span>';
        container.appendChild(toast);

        // Slide in
        setTimeout(() => toast.classList.add('active'), 100);

        // Slide out and remove
        setTimeout(() => {
            toast.classList.remove('active');
            setTimeout(() => toast.remove(), 500);
        }, 3500);
    };
    window.showNotification = showNotification;
}

window.openSizeGuide = openSizeGuide;
window.closeSizeGuide = closeSizeGuide;

// SPA Routing for Category Links within collections.html
document.addEventListener('click', (e) => {
    const link = e.target.closest('a');
    if (!link) return;
    
    // Check if link goes to collections.html with a category
    const href = link.getAttribute('href');
    if (href && href.includes('collections.html?category=')) {
        // Intercept it!
        e.preventDefault();
        
        let newCategory = '';
        try {
            const urlParams = new URLSearchParams(href.split('?')[1]);
            newCategory = urlParams.get('category') || '';
        } catch(err) { return; }
        
        // Update URL
        window.history.pushState({ category: newCategory }, '', href);
        
        // Update State
        activeFilters.category = newCategory;
        updateCategoryTitle(newCategory);
        
        // Reset subfilters if transitioning to new main category
        activeFilters.brands = [];
        activeFilters.sizes = [];
        document.querySelectorAll('input[data-filter="size"], input[data-filter="brand"]').forEach(cb => cb.checked = false);
        
        // Filter Memory Array
        applyFilters();
        
        // Close Mobile Menu if open
        const navMenu = document.getElementById('navMenu');
        const menuToggle = document.getElementById('menuToggle');
        if (navMenu && navMenu.classList.contains('active')) {
            navMenu.classList.remove('active');
            if (menuToggle) menuToggle.classList.remove('active');
        }
        
        window.scrollTo({ top: 0, behavior: 'auto' });
    }
});

// Also handle Browser Back Button
window.addEventListener('popstate', (e) => {
    const urlParams = new URLSearchParams(window.location.search);
    activeFilters.category = urlParams.get('category');
    updateCategoryTitle(activeFilters.category);
    applyFilters();
});


console.log('✅ Collections logic V3 ready');



