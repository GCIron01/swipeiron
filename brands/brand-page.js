/* Brand pages load live models from equipment_models.
   Brand photos: upload 3 or 4 images to the public Supabase Storage bucket images,
   in the folder brand_images/<brand-slug>/ .
   Use image files such as .jpg, .jpeg, .png, or .webp.
   The gallery stays hidden when that folder is empty, missing, or cannot be read. */

(function () {
    const SUPABASE_URL = 'https://kffjahvpapxekbjfhinm.supabase.co';
    const SUPABASE_ANON_KEY = 'sb_publishable_8jEfhEqfTx71HPiyUcybYg_A3mGzlm0';
    const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

    const brandName = document.body.getAttribute('data-brand');
    const brandSlug = document.body.getAttribute('data-brand-slug');

    let equipmentDatabase = [];
    let filteredData = [];
    let currentFilter = null;
    let currentUnit = 'us';
    let currentOpenModelId = null;

    function escapeHtml(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function specInfoMarkup(ariaLabel, text) {
        return `<span class="dimensions-info"><button type="button" class="dimensions-info-btn" aria-label="${ariaLabel}" aria-expanded="false"><i class="fa-solid fa-circle-info" aria-hidden="true"></i></button><span class="dimensions-info-popover" role="tooltip">${text}</span></span>`;
    }

    function dimensionsInfoMarkup() {
        return specInfoMarkup('About dimensions', 'Dimensions may vary based on options, attachments, and machine configuration. See the manufacturer\'s spec sheet for exact figures.');
    }

    function weightInfoMarkup() {
        return specInfoMarkup('About weight', 'Weights may vary based on options, attachments, and machine configuration. See the manufacturer\'s spec sheet for exact figures.');
    }

    function isWeightSpec(labelOrKey) {
        return /weight/i.test(String(labelOrKey || ''));
    }

    function specLabelHtml(label) {
        if (!isWeightSpec(label)) return escapeHtml(label);
        return `<span class="inline-flex items-center gap-1">${escapeHtml(label)} ${weightInfoMarkup()}</span>`;
    }

    function dimensionsInfoIsShown(wrap) {
        if (!wrap) return false;
        if (wrap.classList.contains('is-open') || wrap.classList.contains('is-hover')) return true;
        const btn = wrap.querySelector('.dimensions-info-btn');
        if (btn && btn.matches(':focus-visible')) return true;
        return window.matchMedia('(hover: hover) and (pointer: fine)').matches && wrap.matches(':hover');
    }

    function placeDimensionsInfoPopover(wrap) {
        const pop = wrap && wrap.querySelector('.dimensions-info-popover');
        if (!pop) return;
        pop.style.left = '0px';
        pop.style.right = 'auto';
        if (!dimensionsInfoIsShown(wrap)) return;
        const pad = 12;
        const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
        let maxRight = viewportWidth - pad;
        let minLeft = pad;
        let node = wrap.parentElement;
        while (node && node !== document.body) {
            const style = window.getComputedStyle(node);
            if (/(auto|scroll|hidden|clip)/.test(style.overflowX) || /(auto|scroll|hidden|clip)/.test(style.overflowY) || /(auto|scroll|hidden|clip)/.test(style.overflow)) {
                const box = node.getBoundingClientRect();
                maxRight = Math.min(maxRight, box.right - pad);
                minLeft = Math.max(minLeft, box.left + pad);
            }
            node = node.parentElement;
        }
        const rect = pop.getBoundingClientRect();
        if (rect.right > maxRight) {
            pop.style.left = `${Math.min(0, maxRight - rect.right)}px`;
        }
        const adjusted = pop.getBoundingClientRect();
        if (adjusted.left < minLeft) {
            pop.style.left = `${minLeft - wrap.getBoundingClientRect().left}px`;
        }
    }

    function syncDimensionsInfo(wrap) {
        if (!wrap) return;
        const btn = wrap.querySelector('.dimensions-info-btn');
        if (btn) btn.setAttribute('aria-expanded', dimensionsInfoIsShown(wrap) ? 'true' : 'false');
        placeDimensionsInfoPopover(wrap);
    }

    function closeAllDimensionsInfo() {
        document.querySelectorAll('.dimensions-info').forEach(function (wrap) {
            wrap.classList.remove('is-open', 'is-hover');
            syncDimensionsInfo(wrap);
        });
        const active = document.activeElement;
        if (active && active.classList && active.classList.contains('dimensions-info-btn')) active.blur();
    }

    function initDimensionsInfo() {
        if (window.__swipeironDimensionsInfoBound) return;
        window.__swipeironDimensionsInfoBound = true;
        let lastPointerType = 'mouse';

        document.addEventListener('pointerdown', function (event) {
            lastPointerType = event.pointerType || 'mouse';
        }, true);

        document.addEventListener('click', function (event) {
            const btn = event.target.closest('.dimensions-info-btn');
            if (btn) {
                event.preventDefault();
                event.stopPropagation();
                const wrap = btn.closest('.dimensions-info');
                const open = !wrap.classList.contains('is-open');
                document.querySelectorAll('.dimensions-info.is-open').forEach(function (other) {
                    if (other !== wrap) other.classList.remove('is-open');
                });
                wrap.classList.toggle('is-open', open);
                if (!open) {
                    wrap.classList.remove('is-hover');
                    btn.blur();
                }
                document.querySelectorAll('.dimensions-info').forEach(syncDimensionsInfo);
                return;
            }
            if (!event.target.closest('.dimensions-info-popover')) {
                closeAllDimensionsInfo();
            }
        });

        document.addEventListener('keydown', function (event) {
            if (event.key === 'Escape') closeAllDimensionsInfo();
        });

        document.addEventListener('mouseover', function (event) {
            const wrap = event.target.closest('.dimensions-info');
            if (!wrap || lastPointerType === 'touch') return;
            wrap.classList.add('is-hover');
            syncDimensionsInfo(wrap);
        });

        document.addEventListener('mouseout', function (event) {
            const wrap = event.target.closest('.dimensions-info');
            if (!wrap) return;
            const next = event.relatedTarget;
            if (next && wrap.contains(next)) return;
            wrap.classList.remove('is-hover');
            syncDimensionsInfo(wrap);
        });

        document.addEventListener('focusin', function (event) {
            const wrap = event.target.closest('.dimensions-info');
            if (wrap) syncDimensionsInfo(wrap);
        });

        document.addEventListener('focusout', function (event) {
            const wrap = event.target.closest('.dimensions-info');
            if (!wrap) return;
            const next = event.relatedTarget;
            if (next && wrap.contains(next)) return;
            syncDimensionsInfo(wrap);
        });
    }

    function powerBadgeHtml(subcategory, large) {
        const name = String(subcategory || '').toLowerCase();
        const size = large ? 'px-4 py-1.5 text-sm gap-2' : 'px-3 py-1 text-xs gap-1';
        if (name.includes('electric')) {
            return `<span class="${size} rounded-full font-semibold bg-emerald-900 text-emerald-400 flex items-center"><i class="fa-solid fa-bolt"></i> Electric</span>`;
        }
        if (name.includes('hybrid')) {
            return `<span class="${size} rounded-full font-semibold bg-purple-900 text-purple-400 flex items-center"><i class="fa-solid fa-sync"></i> Hybrid</span>`;
        }
        if (name.includes('engine')) {
            return `<span class="${size} rounded-full font-semibold bg-amber-900 text-amber-400 flex items-center"><i class="fa-solid fa-gas-pump"></i> Engine</span>`;
        }
        return '';
    }

    function showLogin() {
        alert('Login feature coming soon.');
    }
    window.showLogin = showLogin;

    function renderFilters() {
        const container = document.getElementById('filter-container');
        container.innerHTML = '';
        const subcategories = [...new Set(equipmentDatabase.map(function (m) { return m.subcategory; }).filter(Boolean))];

        const allBtn = document.createElement('button');
        allBtn.type = 'button';
        allBtn.className = 'filter-btn px-4 py-2 rounded-full text-sm border border-slate-700 hover:bg-slate-800 active bg-[#f97316] text-white border-[#f97316]';
        allBtn.textContent = 'All ' + brandName;
        allBtn.onclick = function () {
            currentFilter = null;
            filteredData = equipmentDatabase.slice();
            updateActiveFilter(allBtn);
            renderEquipmentCards();
            updateResultsCount();
        };
        container.appendChild(allBtn);

        subcategories.forEach(function (sub) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'filter-btn px-4 py-2 rounded-full text-sm border border-slate-700 hover:bg-slate-800';
            btn.textContent = sub;
            btn.onclick = function () {
                currentFilter = sub;
                filteredData = equipmentDatabase.filter(function (m) { return m.subcategory === sub; });
                updateActiveFilter(btn);
                renderEquipmentCards();
                updateResultsCount();
            };
            container.appendChild(btn);
        });
    }

    function updateActiveFilter(activeBtn) {
        document.querySelectorAll('#filter-container .filter-btn').forEach(function (btn) {
            btn.classList.remove('active', 'bg-[#f97316]', 'text-white', 'border-[#f97316]');
            btn.classList.add('border-slate-700');
        });
        activeBtn.classList.add('active', 'bg-[#f97316]', 'text-white', 'border-[#f97316]');
    }

    function resetFilters() {
        currentFilter = null;
        filteredData = equipmentDatabase.slice();
        document.querySelectorAll('#filter-container .filter-btn').forEach(function (btn) {
            btn.classList.remove('active', 'bg-[#f97316]', 'text-white', 'border-[#f97316]');
        });
        const allBtn = document.querySelector('#filter-container .filter-btn');
        if (allBtn) allBtn.classList.add('active', 'bg-[#f97316]', 'text-white', 'border-[#f97316]');
        renderEquipmentCards();
        updateResultsCount();
    }
    window.resetFilters = resetFilters;

    function updateResultsCount() {
        const countEl = document.getElementById('results-count');
        if (countEl) countEl.textContent = filteredData.length + ' machines shown';
    }

    function renderEquipmentCards() {
        const container = document.getElementById('equipment-grid');
        const staticList = document.getElementById('static-model-list');
        container.innerHTML = '';
        if (staticList) {
            staticList.hidden = true;
            staticList.classList.add('hidden');
            staticList.style.display = 'none';
        }

        filteredData.forEach(function (model) {
            const specs = model.specs || {};
            const subcategory = model.subcategory || '';
            let weight = specs.operating_weight_lbs || 0;
            let platformHeight = specs.platform_height_elevated_ft || specs.platform_height_ft || 0;
            let capacity = specs.platform_capacity_lbs || specs.lift_capacity_lbs || specs.rated_capacity_lbs || 0;

            if (currentUnit === 'metric') {
                weight = Math.round(weight * 0.4536);
                platformHeight = platformHeight > 0 ? (platformHeight * 0.3048).toFixed(1) : 0;
                capacity = Math.round(capacity * 0.4536);
            }

            const card = document.createElement('div');
            card.className = 'equipment-card bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-3xl p-6 cursor-pointer';
            card.onclick = function () { showModelDetail(model.id); };
            card.innerHTML = `
                <div class="flex justify-between items-start mb-4">
                    <div>
                        <div class="flex items-center gap-2 mb-2 flex-wrap">
                            <span class="px-3 py-1 rounded-full text-xs font-semibold bg-slate-700 text-slate-200">${escapeHtml(subcategory)}</span>
                            ${powerBadgeHtml(subcategory, false)}
                        </div>
                        <div class="font-bold text-xl">${escapeHtml(model.brand)} ${escapeHtml(model.model)}</div>
                    </div>
                </div>
                <div class="grid grid-cols-3 gap-4 text-center mt-6">
                    <div>
                        <div class="text-xs text-slate-500">Platform Height</div>
                        <div class="text-2xl font-bold text-[#f97316]">${platformHeight}</div>
                    </div>
                    <div>
                        <div class="text-xs text-slate-500">Capacity</div>
                        <div class="text-2xl font-bold text-[#f97316]">${capacity}</div>
                    </div>
                    <div>
                        <div class="text-xs text-slate-500 flex items-center justify-center gap-1">${specLabelHtml('Weight')}</div>
                        <div class="text-2xl font-bold text-[#f97316]">${weight}</div>
                    </div>
                </div>
                <div class="mt-6 pt-4 border-t border-slate-800">
                    <span class="text-xs text-slate-400">Click for full specs →</span>
                </div>
            `;
            container.appendChild(card);
        });
    }

    function setUnit(unit) {
        currentUnit = unit;
        const btnUs = document.getElementById('btn-us');
        const btnMetric = document.getElementById('btn-metric');
        if (unit === 'us') {
            btnUs.classList.add('bg-slate-700', 'text-white');
            btnUs.classList.remove('text-slate-400');
            btnMetric.classList.remove('bg-slate-700', 'text-white');
            btnMetric.classList.add('text-slate-400');
        } else {
            btnMetric.classList.add('bg-slate-700', 'text-white');
            btnMetric.classList.remove('text-slate-400');
            btnUs.classList.remove('bg-slate-700', 'text-white');
            btnUs.classList.add('text-slate-400');
        }
        if (currentOpenModelId !== null && document.getElementById('equipment-grid')) {
            showModelDetail(currentOpenModelId);
        } else if (document.getElementById('equipment-grid')) {
            renderEquipmentCards();
        } else if (equipmentDatabase.length) {
            renderCategorySections(equipmentDatabase);
        }
    }
    window.setUnit = setUnit;

    function showModelDetail(id) {
        const model = equipmentDatabase.find(function (m) { return m.id === id; });
        if (!model) return;
        currentOpenModelId = id;

        const specs = model.specs || {};
        const subcategory = model.subcategory || '';
        const container = document.getElementById('brand-main');

        let height = specs.platform_height_elevated_ft || specs.platform_height_ft || 0;
        let capacity = specs.platform_capacity_lbs || specs.lift_capacity_lbs || specs.rated_capacity_lbs || 0;
        let weight = specs.operating_weight_lbs || 0;
        if (currentUnit === 'metric') {
            height = height > 0 ? (height * 0.3048).toFixed(1) : 0;
            capacity = capacity > 0 ? Math.round(capacity * 0.4536) : 0;
            weight = weight > 0 ? Math.round(weight * 0.4536) : 0;
        }

        const hUnit = currentUnit === 'us' ? 'ft' : 'm';
        const cUnit = currentUnit === 'us' ? 'lbs' : 'kg';
        const wUnit = currentUnit === 'us' ? 'lbs' : 'kg';

        let overallLength = model.dimensions && model.dimensions.overall_length_in || 0;
        let overallWidth = model.dimensions && model.dimensions.overall_width_in || 0;
        let overallHeight = model.dimensions && model.dimensions.overall_height_in || 0;
        let dimUnit = currentUnit === 'us' ? 'in' : 'cm';
        if (currentUnit === 'metric') {
            overallLength = overallLength > 0 ? Math.round(overallLength * 2.54) : 0;
            overallWidth = overallWidth > 0 ? Math.round(overallWidth * 2.54) : 0;
            overallHeight = overallHeight > 0 ? Math.round(overallHeight * 2.54) : 0;
        }

        const specRows = Object.entries(specs).map(function (entry) {
            const key = entry[0];
            const value = entry[1];
            if (key === 'notes') return '';
            const label = key.replace(/_/g, ' ').replace(/\b\w/g, function (l) { return l.toUpperCase(); });
            return `
                <div class="flex justify-between border-b border-slate-700 pb-2 gap-4">
                    <span class="text-slate-400">${specLabelHtml(label)}</span>
                    <span class="font-medium text-white text-right">${escapeHtml(value)}</span>
                </div>
            `;
        }).join('');

        container.innerHTML = `
            <div class="max-w-5xl mx-auto">
                <button type="button" id="back-to-brand-models" class="mb-6 flex items-center gap-2 text-slate-400 hover:text-white transition-colors">
                    <i class="fa-solid fa-arrow-left"></i>
                    <span>Back to ${escapeHtml(brandName)} models</span>
                </button>
                <div class="bg-slate-900 rounded-3xl p-8">
                    <div class="flex justify-between items-start mb-8 gap-4">
                        <div>
                            <div class="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-slate-700 text-slate-200 mb-3">${escapeHtml(subcategory)}</div>
                            <h2 class="text-4xl md:text-5xl font-bold tracking-tight">${escapeHtml(model.brand)} ${escapeHtml(model.model)}</h2>
                        </div>
                        ${powerBadgeHtml(subcategory, true)}
                    </div>
                    <div class="grid grid-cols-1 md:grid-cols-3 gap-4 mb-10">
                        <div class="bg-slate-800 rounded-2xl p-6">
                            <div class="text-xs text-slate-400 mb-1">Platform Height</div>
                            <div class="text-5xl font-bold text-[#f97316]">${height}</div>
                            <div class="text-sm text-slate-400 mt-1">${hUnit}</div>
                        </div>
                        <div class="bg-slate-800 rounded-2xl p-6">
                            <div class="text-xs text-slate-400 mb-1">Capacity</div>
                            <div class="text-5xl font-bold text-[#f97316]">${Number(capacity).toLocaleString()}</div>
                            <div class="text-sm text-slate-400 mt-1">${cUnit}</div>
                        </div>
                        <div class="bg-slate-800 rounded-2xl p-6">
                            <div class="text-xs text-slate-400 mb-1">${specLabelHtml('Operating Weight')}</div>
                            <div class="text-5xl font-bold text-[#f97316]">${Number(weight).toLocaleString()}</div>
                            <div class="text-sm text-slate-400 mt-1">${wUnit}</div>
                        </div>
                    </div>
                    <h3 class="text-xl font-semibold mb-4">Full Specifications</h3>
                    <div class="bg-slate-800 rounded-2xl p-6 mb-10">
                        <div class="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4 text-sm">${specRows}</div>
                    </div>
                    <h3 class="text-xl font-semibold mb-4 flex items-center gap-2">Dimensions ${dimensionsInfoMarkup()}</h3>
                    <div class="bg-slate-800 rounded-2xl p-6 mb-10">
                        <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div>
                                <div class="text-xs text-slate-400">Overall Length</div>
                                <div class="text-2xl font-bold text-[#f97316]">${overallLength}</div>
                                <div class="text-sm text-slate-400">${dimUnit}</div>
                            </div>
                            <div>
                                <div class="text-xs text-slate-400">Overall Width</div>
                                <div class="text-2xl font-bold text-[#f97316]">${overallWidth}</div>
                                <div class="text-sm text-slate-400">${dimUnit}</div>
                            </div>
                            <div>
                                <div class="text-xs text-slate-400">Overall Height</div>
                                <div class="text-2xl font-bold text-[#f97316]">${overallHeight}</div>
                                <div class="text-sm text-slate-400">${dimUnit}</div>
                            </div>
                        </div>
                    </div>
                    <h3 class="text-xl font-semibold mb-4">Standard Equipment</h3>
                    <div class="bg-slate-800 rounded-2xl p-6 mb-10">
                        <div class="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2 text-sm">
                            ${(model.standard_equipment || []).map(function (item) {
                                return `<div class="flex items-start gap-2 py-1"><i class="fa-solid fa-check text-emerald-400 mt-1"></i><span>${escapeHtml(item)}</span></div>`;
                            }).join('')}
                        </div>
                    </div>
                    <h3 class="text-xl font-semibold mb-4">Options & Accessories</h3>
                    <div class="bg-slate-800 rounded-2xl p-6">
                        <div class="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2 text-sm">
                            ${(model.options_accessories || []).map(function (item) {
                                return `<div class="flex items-start gap-2 py-1"><i class="fa-solid fa-plus text-orange-400 mt-1"></i><span>${escapeHtml(item)}</span></div>`;
                            }).join('')}
                        </div>
                    </div>
                </div>
            </div>
        `;

        document.getElementById('back-to-brand-models').addEventListener('click', function () {
            currentOpenModelId = null;
            restoreBrandList();
        });
        window.scrollTo(0, 0);
    }

    function restoreBrandList() {
        const categories = uniqueCategories(equipmentDatabase);
        if (!(categories.length === 1 && categories[0] === 'Aerial')) {
            renderCategorySections(equipmentDatabase);
            return;
        }
        const container = document.getElementById('brand-main');
        container.innerHTML = `
            <div class="flex items-center justify-between mb-4 gap-4 flex-wrap">
                <div id="results-count" class="text-sm text-slate-400"></div>
                <button type="button" onclick="resetFilters()" class="text-sm text-orange-400 hover:text-orange-300 flex items-center gap-2">
                    <i class="fa-solid fa-times"></i> Clear Filters
                </button>
            </div>
            <div id="equipment-grid" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"></div>
        `;
        renderEquipmentCards();
        updateResultsCount();
        if (currentFilter) {
            const buttons = Array.from(document.querySelectorAll('#filter-container .filter-btn'));
            const active = buttons.find(function (btn) { return btn.textContent === currentFilter; });
            if (active) updateActiveFilter(active);
        }
    }

    function updateJsonLd(models) {
        const script = document.getElementById('brand-jsonld');
        if (!script) return;
        const data = {
            '@context': 'https://schema.org',
            '@graph': [
                {
                    '@type': 'Brand',
                    name: brandName,
                    url: 'https://swipeiron.com/brands/' + brandSlug + '/'
                },
                {
                    '@type': 'ItemList',
                    name: brandName + ' models',
                    numberOfItems: models.length,
                    itemListElement: models.map(function (model, index) {
                        return {
                            '@type': 'ListItem',
                            position: index + 1,
                            name: model.brand + ' ' + model.model,
                            description: model.subcategory || ''
                        };
                    })
                }
            ]
        };
        script.textContent = JSON.stringify(data);
    }

    async function loadGallery() {
        const gallery = document.getElementById('brand-gallery');
        const grid = document.getElementById('brand-gallery-grid');
        if (!gallery || !grid) return;
        gallery.hidden = true;
        grid.innerHTML = '';
        try {
            const folder = 'brand_images/' + brandSlug;
            const { data, error } = await supabaseClient.storage.from('images').list(folder, { limit: 8, sortBy: { column: 'name', order: 'asc' } });
            if (error || !data) return;
            const files = data.filter(function (file) {
                return file && file.name && file.name !== '.emptyFolderPlaceholder' && /\.(jpe?g|png|webp|gif)$/i.test(file.name);
            }).slice(0, 4);
            if (!files.length) return;

            const images = files.map(function (file) {
                return 'https://kffjahvpapxekbjfhinm.supabase.co/storage/v1/object/public/images/' + folder + '/' + encodeURIComponent(file.name);
            });

            images.forEach(function (src, index) {
                const img = document.createElement('img');
                img.src = src;
                img.alt = brandName + ' photo ' + (index + 1);
                img.className = 'w-full h-36 object-cover rounded-2xl border border-slate-800 bg-slate-900';
                img.loading = 'lazy';
                img.onerror = function () {
                    img.remove();
                    if (!grid.querySelector('img')) gallery.hidden = true;
                };
                grid.appendChild(img);
            });
            gallery.hidden = false;
        } catch (err) {
            gallery.hidden = true;
        }
    }

    async function loadBrandModels() {
        const countEl = document.getElementById('results-count');
        if (countEl) countEl.textContent = 'Loading ' + brandName + ' models...';
        try {
            const { data, error } = await supabaseClient
                .from('equipment_models')
                .select('*')
                .eq('brand', brandName)
                .order('model', { ascending: true });
            if (error) throw error;
            equipmentDatabase = data || [];
            const categories = uniqueCategories(equipmentDatabase);
            if (categories.length === 1 && categories[0] === 'Aerial') {
                filteredData = equipmentDatabase.slice();
                renderFilters();
                renderEquipmentCards();
                updateResultsCount();
            } else {
                renderCategorySections(equipmentDatabase);
            }
            updateJsonLd(equipmentDatabase);
        } catch (err) {
            if (countEl) countEl.textContent = 'Live model list could not be loaded. The model names below are the saved list.';
        }
    }

    function uniqueCategories(models) {
        const order = ['Aerial', 'Construction', 'Material Handling'];
        return order.filter(function (category) {
            return models.some(function (model) { return model.category === category; });
        });
    }

    function renderCategorySections(models) {
        const filterContainer = document.getElementById('filter-container');
        const brandMain = document.getElementById('brand-main');
        const staticList = document.getElementById('static-model-list');
        if (filterContainer) filterContainer.innerHTML = '';
        if (staticList) {
            staticList.hidden = true;
            staticList.classList.add('hidden');
            staticList.style.display = 'none';
        }
        if (!brandMain) return;

        const categories = uniqueCategories(models);
        brandMain.innerHTML = categories.map(function (category) {
            const key = categoryKey(category);
            return `
                <section class="mb-12" data-category="${escapeHtml(category)}">
                    <h2 class="text-2xl font-semibold mb-4">${escapeHtml(category)}</h2>
                    <div id="filter-${key}" class="flex flex-wrap gap-2 mb-4"></div>
                    <div class="flex items-center justify-between mb-4 gap-4 flex-wrap">
                        <div id="count-${key}" class="text-sm text-slate-400"></div>
                    </div>
                    <div id="grid-${key}" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"></div>
                </section>
            `;
        }).join('');

        categories.forEach(function (category) {
            renderCategoryFilters(category, models.filter(function (model) { return model.category === category; }));
            renderCategoryCards(category, models.filter(function (model) { return model.category === category; }));
        });
    }

    function categoryKey(category) {
        return String(category || '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    }

    function renderCategoryFilters(category, models) {
        const key = categoryKey(category);
        const container = document.getElementById('filter-' + key);
        if (!container) return;
        container.innerHTML = '';
        const subcategories = [];
        models.forEach(function (model) {
            if (model.subcategory && subcategories.indexOf(model.subcategory) === -1) subcategories.push(model.subcategory);
        });

        const allBtn = document.createElement('button');
        allBtn.type = 'button';
        allBtn.className = 'filter-btn px-4 py-2 rounded-full text-sm border bg-[#f97316] text-white border-[#f97316]';
        allBtn.textContent = 'All ' + category;
        allBtn.onclick = function () {
            setCategoryFilterActive(container, allBtn);
            renderCategoryCards(category, models);
        };
        container.appendChild(allBtn);

        subcategories.forEach(function (sub) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'filter-btn px-4 py-2 rounded-full text-sm border border-slate-700 hover:bg-slate-800';
            btn.textContent = sub;
            btn.onclick = function () {
                setCategoryFilterActive(container, btn);
                renderCategoryCards(category, models.filter(function (model) { return model.subcategory === sub; }));
            };
            container.appendChild(btn);
        });
    }

    function setCategoryFilterActive(container, activeBtn) {
        container.querySelectorAll('.filter-btn').forEach(function (btn) {
            btn.classList.remove('bg-[#f97316]', 'text-white', 'border-[#f97316]');
            btn.classList.add('border-slate-700');
        });
        activeBtn.classList.add('bg-[#f97316]', 'text-white', 'border-[#f97316]');
        activeBtn.classList.remove('border-slate-700');
    }

    function renderCategoryCards(category, models) {
        const key = categoryKey(category);
        const grid = document.getElementById('grid-' + key);
        const count = document.getElementById('count-' + key);
        if (!grid) return;
        grid.innerHTML = '';
        if (count) count.textContent = models.length + ' machines shown';
        models.forEach(function (model) {
            const card = document.createElement('div');
            card.className = 'equipment-card bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-3xl p-6 cursor-pointer';
            card.onclick = function () { showBrandModelDetail(model.id); };
            if (category === 'Aerial') card.innerHTML = aerialCardHtml(model);
            else if (category === 'Construction') card.innerHTML = constructionCardHtml(model);
            else card.innerHTML = materialHandlingCardHtml(model);
            grid.appendChild(card);
        });
    }

    function showBrandModelDetail(id) {
        const model = equipmentDatabase.find(function (item) { return item.id === id; });
        if (!model) return;
        if (model.category === 'Aerial') {
            showModelDetail(id);
            return;
        }
        if (model.category === 'Construction') {
            showConstructionDetail(model);
            return;
        }
        showMaterialHandlingDetail(model);
    }

    function aerialCardHtml(model) {
        const specs = model.specs || {};
        const subcategory = model.subcategory || '';
        let weight = specs.operating_weight_lbs || 0;
        let platformHeight = specs.platform_height_elevated_ft || specs.platform_height_ft || 0;
        let capacity = specs.platform_capacity_lbs || specs.lift_capacity_lbs || specs.rated_capacity_lbs || 0;
        if (currentUnit === 'metric') {
            weight = Math.round(weight * 0.4536);
            platformHeight = platformHeight > 0 ? (platformHeight * 0.3048).toFixed(1) : 0;
            capacity = Math.round(capacity * 0.4536);
        }
        return `
            <div class="flex justify-between items-start mb-4">
                <div>
                    <div class="flex items-center gap-2 mb-2 flex-wrap">
                        <span class="px-3 py-1 rounded-full text-xs font-semibold bg-slate-700 text-slate-200">${escapeHtml(subcategory)}</span>
                        ${powerBadgeHtml(subcategory, false)}
                    </div>
                    <div class="font-bold text-xl">${escapeHtml(model.brand)} ${escapeHtml(model.model)}</div>
                </div>
            </div>
            <div class="grid grid-cols-3 gap-4 text-center mt-6">
                <div><div class="text-xs text-slate-500">Platform Height</div><div class="text-2xl font-bold text-[#f97316]">${platformHeight}</div></div>
                <div><div class="text-xs text-slate-500">Capacity</div><div class="text-2xl font-bold text-[#f97316]">${capacity}</div></div>
                <div><div class="text-xs text-slate-500 flex items-center justify-center gap-1">${specLabelHtml('Weight')}</div><div class="text-2xl font-bold text-[#f97316]">${weight}</div></div>
            </div>
            <div class="mt-6 pt-4 border-t border-slate-800"><span class="text-xs text-slate-400">Click for full specs →</span></div>
        `;
    }

    function constructionPowerBadge(subcategory, large) {
        const name = String(subcategory || '').toLowerCase();
        const size = large ? 'px-4 py-1.5 text-sm gap-2' : 'px-3 py-1 text-xs gap-1';
        if (name.includes('electric')) return `<span class="${size} rounded-full font-semibold bg-emerald-900 text-emerald-400 flex items-center"><i class="fa-solid fa-bolt"></i> Electric</span>`;
        if (name.includes('hybrid')) return `<span class="${size} rounded-full font-semibold bg-purple-900 text-purple-400 flex items-center"><i class="fa-solid fa-sync"></i> Hybrid</span>`;
        return `<span class="${size} rounded-full font-semibold bg-amber-900 text-amber-400 flex items-center"><i class="fa-solid fa-gas-pump"></i> Engine</span>`;
    }

    function isRollerSubcategory(subcategory) {
        const rollerSubcategories = ['Rollers', 'Asphalt Tandem Rollers', 'Pneumatic Tire Rollers', 'Trench Rollers', 'Walk Behind Rollers', 'Landfill Compactors'];
        const name = String(subcategory || '');
        if (rollerSubcategories.includes(name)) return true;
        const baseName = name.replace(/^(Electric Powered|Hybrid Powered)\s+/i, '');
        return baseName !== name && rollerSubcategories.includes(baseName);
    }

    function isDozerSubcategory(subcategory) {
        return String(subcategory || '').includes('Bulldozer') || String(subcategory || '').includes('Wheel Dozer');
    }

    function isBackhoeSubcategory(subcategory) {
        return String(subcategory || '').includes('Backhoe');
    }

    function isExcavatorSubcategory(subcategory) {
        const name = String(subcategory || '').toLowerCase();
        return name.includes('mini excavator') || name.includes('mid-size excavator') || name.includes('large excavator') || name.includes('wheeled excavator');
    }

    function isWheelLoaderSubcategory(subcategory) {
        return subcategory === 'Wheel Loader';
    }

    function formatStoredNumber(raw) {
        if (raw === null || raw === undefined || raw === '') return '—';
        const value = Number(raw);
        if (Number.isNaN(value)) return '—';
        return value;
    }

    function formatStoredWeight(raw) {
        const value = formatStoredNumber(raw);
        if (value === '—') return '—';
        if (currentUnit === 'metric') return Math.round(value * 0.4536);
        return value;
    }

    function formatDrumSize(raw) {
        const value = formatStoredNumber(raw);
        if (value === '—' || value === 0) return { value: '—', unit: '' };
        const rounded = Math.round(value);
        if (rounded === 0) return { value: '—', unit: '' };
        return { value: rounded, unit: '"' };
    }

    function formatDrumSizeCard(raw) {
        const drum = formatDrumSize(raw);
        if (drum.value === '—') return '—';
        return drum.value + drum.unit;
    }

    function formatRollerType(raw) {
        if (raw === null || raw === undefined) return '—';
        const value = String(raw).trim();
        return value ? value : '—';
    }

    function formatRollerTypeCard(raw) {
        const value = formatRollerType(raw);
        return value === '—' ? '—' : escapeHtml(value);
    }

    function rollerTypeCardClass(raw) {
        const value = formatRollerType(raw);
        if (value !== '—' && value.length > 9) return 'text-xs font-bold text-[#f97316] leading-tight';
        if (value !== '—' && value.length > 6) return 'text-sm font-bold text-[#f97316] leading-tight';
        return 'text-2xl font-bold text-[#f97316]';
    }

    function getWheelLoaderBucketCapacityText(specs) {
        const raw = specs ? specs.bucket_capacity_cu_yd : null;
        if (raw === null || raw === undefined) return '';
        return String(raw).trim();
    }

    function getWheelLoaderBucketCapacityCardParts(specs) {
        const text = getWheelLoaderBucketCapacityText(specs) || '—';
        if (text === '—') return { value: '—', unit: '' };
        const match = text.match(/^(.*?)\s+(cu\.?\s*yd)$/i);
        if (match) return { value: match[1].trim(), unit: match[2] };
        return { value: text, unit: 'cu yd' };
    }

    function constructionCardHtml(model) {
        const specs = model.specs || {};
        const subcategory = model.subcategory || '';
        const isExcavator = isExcavatorSubcategory(subcategory);
        const isSkidOrCTL = subcategory.includes('Skid Steer') || subcategory.includes('Compact Track');
        const isRoller = isRollerSubcategory(subcategory);
        const isDozer = isDozerSubcategory(subcategory);
        const isBackhoe = isBackhoeSubcategory(subcategory);
        const isWheelLoader = isWheelLoaderSubcategory(subcategory);
        let weight = specs.operating_weight_lbs || 0;
        let hp = specs.gross_hp || specs.net_hp || 0;
        let capacity = specs.rated_operating_capacity_lbs || specs.rated_operating_capacity_35_lbs || 0;
        let digDepth = specs.max_dig_depth_ft || 0;
        if (currentUnit === 'metric') {
            weight = Math.round(weight * 0.4536);
            capacity = Math.round(capacity * 0.4536);
            digDepth = digDepth > 0 ? (digDepth * 0.3048).toFixed(1) : 0;
        }
        let statsHTML = '';
        if (isRoller) {
            statsHTML = `<div class="grid grid-cols-3 gap-4 text-center mt-6">
                <div><div class="text-xs text-slate-500 flex items-center justify-center gap-1">${specLabelHtml('Weight')}</div><div class="text-2xl font-bold text-[#f97316]">${formatStoredWeight(model.keyattribute_weight)}</div></div>
                <div><div class="text-xs text-slate-500">Drum Size</div><div class="text-2xl font-bold text-[#f97316]">${formatDrumSizeCard(specs.drum_width_in)}</div></div>
                <div><div class="text-xs text-slate-500">Type</div><div class="${rollerTypeCardClass(specs.roller_type)}">${formatRollerTypeCard(specs.roller_type)}</div></div>
            </div>`;
        } else if (isDozer) {
            statsHTML = `<div class="grid grid-cols-2 gap-4 text-center mt-6">
                <div><div class="text-xs text-slate-500 flex items-center justify-center gap-1">${specLabelHtml('Weight')}</div><div class="text-2xl font-bold text-[#f97316]">${formatStoredWeight(model.keyattribute_weight)}</div></div>
                <div><div class="text-xs text-slate-500">HP</div><div class="text-2xl font-bold text-[#f97316]">${formatStoredNumber(model.keyattribute_hp)}</div></div>
            </div>`;
        } else if (isBackhoe) {
            statsHTML = `<div class="grid grid-cols-3 gap-4 text-center mt-6">
                <div><div class="text-xs text-slate-500 flex items-center justify-center gap-1">${specLabelHtml('Weight')}</div><div class="text-2xl font-bold text-[#f97316]">${formatStoredWeight(model.keyattribute_weight)}</div></div>
                <div><div class="text-xs text-slate-500">Dig Depth</div><div class="text-2xl font-bold text-[#f97316]">—</div></div>
                <div><div class="text-xs text-slate-500">HP</div><div class="text-2xl font-bold text-[#f97316]">${formatStoredNumber(model.keyattribute_hp)}</div></div>
            </div>`;
        } else if (isExcavator) {
            statsHTML = `<div class="grid grid-cols-3 gap-4 text-center mt-6">
                <div><div class="text-xs text-slate-500 flex items-center justify-center gap-1">${specLabelHtml('Operating Weight')}</div><div class="text-2xl font-bold text-[#f97316]">${weight}</div></div>
                <div><div class="text-xs text-slate-500">Max Dig Depth</div><div class="text-2xl font-bold text-[#f97316]">${digDepth}</div></div>
                <div><div class="text-xs text-slate-500">Net Power</div><div class="text-2xl font-bold text-[#f97316]">${hp}</div></div>
            </div>`;
        } else if (isSkidOrCTL) {
            statsHTML = `<div class="grid grid-cols-3 gap-4 text-center mt-6">
                <div><div class="text-xs text-slate-500 flex items-center justify-center gap-1">${specLabelHtml('Operating Weight')}</div><div class="text-2xl font-bold text-[#f97316]">${weight}</div></div>
                <div><div class="text-xs text-slate-500">Operating Capacity</div><div class="text-2xl font-bold text-[#f97316]">${capacity}</div></div>
                <div><div class="text-xs text-slate-500">Gross Power</div><div class="text-2xl font-bold text-[#f97316]">${hp}</div></div>
            </div>`;
        } else if (isWheelLoader) {
            const bucketParts = getWheelLoaderBucketCapacityCardParts(specs);
            statsHTML = `<div class="grid grid-cols-2 gap-4 text-center mt-6">
                <div><div class="text-xs text-slate-500 flex items-center justify-center gap-1">${specLabelHtml('Weight')}</div><div class="text-2xl font-bold text-[#f97316]">${weight}</div></div>
                <div><div class="text-xs text-slate-500">HP</div><div class="text-2xl font-bold text-[#f97316]">${hp}</div></div>
            </div>
            <div class="text-center mt-4">
                <div class="text-xs text-slate-500">Bucket Capacity</div>
                <div class="text-2xl font-bold text-[#f97316] leading-snug">${escapeHtml(bucketParts.value)}</div>
                ${bucketParts.unit ? `<div class="text-xs text-slate-500">${escapeHtml(bucketParts.unit)}</div>` : ''}
            </div>`;
        } else {
            statsHTML = `<div class="grid grid-cols-3 gap-4 text-center mt-6">
                <div><div class="text-xs text-slate-500 flex items-center justify-center gap-1">${specLabelHtml('Weight')}</div><div class="text-2xl font-bold text-[#f97316]">${weight}</div></div>
                <div><div class="text-xs text-slate-500">HP</div><div class="text-2xl font-bold text-[#f97316]">${hp}</div></div>
                <div><div class="text-xs text-slate-500">Capacity</div><div class="text-2xl font-bold text-[#f97316]">${capacity}</div></div>
            </div>`;
        }
        return `
            <div class="flex justify-between items-start mb-4">
                <div>
                    <div class="flex items-center gap-2 mb-2 flex-wrap">
                        <span class="px-3 py-1 rounded-full text-xs font-semibold bg-slate-700 text-slate-200">${escapeHtml(subcategory)}</span>
                        ${constructionPowerBadge(subcategory, false)}
                    </div>
                    <div class="font-bold text-xl">${escapeHtml(model.brand)} ${escapeHtml(model.model)}</div>
                </div>
            </div>
            ${statsHTML}
            <div class="mt-6 pt-4 border-t border-slate-800"><span class="text-xs text-slate-400">Click for full specs →</span></div>
        `;
    }

    function materialHandlingCardHtml(model) {
        const specs = model.specs || {};
        const subcategory = model.subcategory || '';
        const isRotating = subcategory.includes('Rotating');
        const isElectric = subcategory.toLowerCase().includes('electric');
        const isForklift = subcategory.includes('Forklift');
        const powerBadge = isElectric
            ? '<span class="px-3 py-1 rounded-full text-xs font-semibold bg-emerald-900 text-emerald-400 flex items-center gap-1"><i class="fa-solid fa-bolt"></i> Electric</span>'
            : '<span class="px-3 py-1 rounded-full text-xs font-semibold bg-amber-900 text-amber-400 flex items-center gap-1"><i class="fa-solid fa-gas-pump"></i> Engine</span>';
        const rotatingBadge = isRotating ? '<span class="px-3 py-1 rounded-full text-xs font-semibold bg-violet-600 text-white flex items-center gap-1"><i class="fa-solid fa-sync fa-spin-pulse"></i> 360°</span>' : '';
        let statsHTML = '';
        if (isForklift) {
            let capacity = specs.rated_capacity_lbs || 0;
            const tireType = specs.tire_type || '—';
            const power = model.power_source || '—';
            if (currentUnit === 'metric') capacity = Math.round(capacity * 0.4536);
            statsHTML = `<div class="grid grid-cols-3 gap-4 text-center mt-6">
                <div><div class="text-xs text-slate-500">Capacity</div><div class="text-2xl font-bold text-[#f97316]">${capacity}</div><div class="text-xs text-slate-500">${currentUnit === 'us' ? 'lbs' : 'kg'}</div></div>
                <div><div class="text-xs text-slate-500">Tire Type</div><div class="text-2xl font-bold text-[#f97316]">${escapeHtml(tireType)}</div></div>
                <div><div class="text-xs text-slate-500">Power</div><div class="text-2xl font-bold text-[#f97316]">${escapeHtml(power)}</div></div>
            </div>`;
        } else {
            let weight = specs.operating_weight_lbs || 0;
            let liftHeight = specs.max_lift_height_ft || 0;
            let capacity = specs.rated_capacity_lbs || 0;
            if (currentUnit === 'metric') {
                weight = Math.round(weight * 0.4536);
                liftHeight = liftHeight > 0 ? (liftHeight * 0.3048).toFixed(1) : 0;
                capacity = Math.round(capacity * 0.4536);
            }
            statsHTML = `<div class="grid grid-cols-3 gap-4 text-center mt-6">
                <div><div class="text-xs text-slate-500">Max Lift Height</div><div class="text-2xl font-bold text-[#f97316]">${liftHeight}</div></div>
                <div><div class="text-xs text-slate-500">Capacity</div><div class="text-2xl font-bold text-[#f97316]">${capacity}</div></div>
                <div><div class="text-xs text-slate-500 flex items-center justify-center gap-1">${specLabelHtml('Weight')}</div><div class="text-2xl font-bold text-[#f97316]">${weight}</div></div>
            </div>`;
        }
        return `
            <div class="flex justify-between items-start mb-4">
                <div>
                    <div class="flex items-center gap-2 mb-2 flex-wrap">
                        <span class="px-3 py-1 rounded-full text-xs font-semibold bg-slate-700 text-slate-200">${escapeHtml(subcategory)}</span>
                        ${powerBadge}
                        ${rotatingBadge}
                    </div>
                    <div class="font-bold text-xl">${escapeHtml(model.brand)} ${escapeHtml(model.model)}</div>
                </div>
            </div>
            ${statsHTML}
            <div class="mt-6 pt-4 border-t border-slate-800"><span class="text-xs text-slate-400">Click for full specs →</span></div>
        `;
    }

    function createQuickStat(label, value, unit) {
        if (!value) return '';
        return `<div class="bg-slate-800 rounded-2xl p-4"><div class="text-xs text-slate-400">${specLabelHtml(label)}</div><div class="text-3xl font-bold text-[#f97316] mt-1">${Number(value).toLocaleString()}</div><div class="text-xs text-slate-500">${escapeHtml(unit)}</div></div>`;
    }

    function createRollerQuickStat(label, value, unit) {
        const isText = value !== '—' && Number.isNaN(Number(value));
        const display = value === '—' ? '—' : (isText ? escapeHtml(String(value)) : Number(value).toLocaleString());
        const valueClass = isText && String(value).length > 12 ? 'text-xl font-bold text-[#f97316] mt-1 leading-tight break-words' : 'text-3xl font-bold text-[#f97316] mt-1';
        return `<div class="bg-slate-800 rounded-2xl p-4"><div class="text-xs text-slate-400">${specLabelHtml(label)}</div><div class="${valueClass}">${display}</div><div class="text-xs text-slate-500">${escapeHtml(unit)}</div></div>`;
    }

    function renderConstructionSpecRows(specs) {
        let html = '';
        const priorityKeys = ['gross_hp', 'net_hp', 'operating_weight_lbs', 'rated_operating_capacity_lbs', 'tipping_load_lbs', 'max_dig_depth_ft', 'bucket_breakout_force_lbs', 'lift_arm_breakout_force_lbs', 'bucket_capacity_cu_yd', 'engine_model', 'fuel_type'];
        priorityKeys.forEach(function (key) {
            if (specs[key]) {
                const label = key === 'bucket_capacity_cu_yd' ? 'Bucket Capacity' : key.replace(/_/g, ' ').replace(/\b\w/g, function (l) { return l.toUpperCase(); });
                html += `<div class="flex justify-between py-2 border-b border-slate-800"><span class="text-slate-400">${specLabelHtml(label)}</span><span class="font-medium text-white">${escapeHtml(specs[key])}</span></div>`;
            }
        });
        Object.keys(specs).forEach(function (key) {
            if (!priorityKeys.includes(key) && specs[key]) {
                const label = key === 'bucket_capacity_cu_yd' ? 'Bucket Capacity' : key.replace(/_/g, ' ').replace(/\b\w/g, function (l) { return l.toUpperCase(); });
                html += `<div class="flex justify-between py-2 border-b border-slate-800"><span class="text-slate-400">${specLabelHtml(label)}</span><span class="font-medium text-white">${escapeHtml(specs[key])}</span></div>`;
            }
        });
        return html || '<p class="text-slate-400">No additional specifications available.</p>';
    }

    function renderMaterialHandlingSpecRows(specs) {
        let html = '';
        const priorityKeys = ['max_lift_height_ft', 'rated_capacity_lbs', 'operating_weight_lbs', 'gross_hp', 'net_hp', 'engine_model', 'fuel_type'];
        priorityKeys.forEach(function (key) {
            if (specs[key]) {
                const label = key.replace(/_/g, ' ').replace(/\b\w/g, function (l) { return l.toUpperCase(); });
                html += `<div class="flex justify-between py-2 border-b border-slate-800"><span class="text-slate-400">${specLabelHtml(label)}</span><span class="font-medium text-white">${escapeHtml(specs[key])}</span></div>`;
            }
        });
        Object.keys(specs).forEach(function (key) {
            if (!priorityKeys.includes(key) && specs[key]) {
                const label = key.replace(/_/g, ' ').replace(/\b\w/g, function (l) { return l.toUpperCase(); });
                html += `<div class="flex justify-between py-2 border-b border-slate-800"><span class="text-slate-400">${specLabelHtml(label)}</span><span class="font-medium text-white">${escapeHtml(specs[key])}</span></div>`;
            }
        });
        return html || '<p class="text-slate-400">No additional specifications available.</p>';
    }

    function showConstructionDetail(model) {
        const specs = model.specs || {};
        const subcategory = model.subcategory || '';
        const isExcavator = isExcavatorSubcategory(subcategory);
        const isSkidOrCTL = subcategory.includes('Skid Steer') || subcategory.includes('Compact Track');
        const isRoller = isRollerSubcategory(subcategory);
        const isDozer = isDozerSubcategory(subcategory);
        const isBackhoe = isBackhoeSubcategory(subcategory);
        const isWheelLoader = isWheelLoaderSubcategory(subcategory);
        const hpValue = specs.net_hp || specs.gross_hp || null;
        const hpLabel = specs.net_hp ? 'Net Power' : (specs.gross_hp ? 'Gross Power' : 'Horsepower');
        let quickStatsHTML = '';
        if (isRoller) {
            const rollerWeight = formatStoredWeight(model.keyattribute_weight);
            const weightUnit = rollerWeight === '—' ? '' : (currentUnit === 'metric' ? 'kg' : 'lbs');
            const drumSize = formatDrumSize(specs.drum_width_in);
            quickStatsHTML = createRollerQuickStat('Weight', rollerWeight, weightUnit) + createRollerQuickStat('Drum Size', drumSize.value, drumSize.unit) + createRollerQuickStat('Type', formatRollerType(specs.roller_type), '');
        } else if (isDozer) {
            const dozerWeight = formatStoredWeight(model.keyattribute_weight);
            const dozerHp = formatStoredNumber(model.keyattribute_hp);
            quickStatsHTML = createRollerQuickStat('Weight', dozerWeight, dozerWeight === '—' ? '' : (currentUnit === 'metric' ? 'kg' : 'lbs')) + createRollerQuickStat('HP', dozerHp, dozerHp === '—' ? '' : 'hp');
        } else if (isBackhoe) {
            const backhoeWeight = formatStoredWeight(model.keyattribute_weight);
            const backhoeHp = formatStoredNumber(model.keyattribute_hp);
            quickStatsHTML = createRollerQuickStat('Weight', backhoeWeight, backhoeWeight === '—' ? '' : (currentUnit === 'metric' ? 'kg' : 'lbs')) + createRollerQuickStat('Dig Depth', '—', '') + createRollerQuickStat('HP', backhoeHp, backhoeHp === '—' ? '' : 'hp');
        } else if (isExcavator) {
            quickStatsHTML = createQuickStat('Operating Weight', specs.operating_weight_lbs, 'lbs') + createQuickStat('Max Dig Depth', specs.max_dig_depth_ft, 'ft') + createQuickStat(hpLabel, hpValue, 'hp');
        } else if (isSkidOrCTL) {
            quickStatsHTML = createQuickStat('Operating Weight', specs.operating_weight_lbs, 'lbs') + createQuickStat('Operating Capacity', specs.rated_operating_capacity_lbs || specs.rated_operating_capacity_35_lbs, 'lbs') + createQuickStat(hpLabel, hpValue, 'hp');
        } else if (isWheelLoader) {
            const bucket = getWheelLoaderBucketCapacityText(specs) || '—';
            quickStatsHTML = createQuickStat('Operating Weight', specs.operating_weight_lbs, 'lbs') + createQuickStat(hpLabel, hpValue, 'hp') + `<div class="bg-slate-800 rounded-2xl p-4"><div class="text-xs text-slate-400">Bucket Capacity</div><div class="text-3xl font-bold text-[#f97316] mt-1 break-words">${escapeHtml(bucket)}</div></div>`;
        } else {
            quickStatsHTML = createQuickStat('Operating Weight', specs.operating_weight_lbs, 'lbs') + createQuickStat(hpLabel, hpValue, 'hp') + createQuickStat('Capacity', specs.rated_operating_capacity_lbs, 'lbs');
        }
        const dimensions = model.dimensions || {};
        openDetailModal(model, constructionPowerBadge(subcategory, true), quickStatsHTML, renderConstructionSpecRows(specs), dimensions, false);
    }

    function showMaterialHandlingDetail(model) {
        const specs = model.specs || {};
        const subcategory = model.subcategory || '';
        const isForklift = subcategory.includes('Forklift');
        const isElectric = subcategory.toLowerCase().includes('electric');
        const isRotating = subcategory.includes('Rotating');
        const powerBadge = (isElectric
            ? '<span class="px-3 py-1 rounded-full text-xs font-semibold bg-emerald-900 text-emerald-400 flex items-center gap-1"><i class="fa-solid fa-bolt"></i> Electric</span>'
            : '<span class="px-3 py-1 rounded-full text-xs font-semibold bg-amber-900 text-amber-400 flex items-center gap-1"><i class="fa-solid fa-gas-pump"></i> Engine</span>')
            + (isRotating ? '<span class="px-3 py-1 rounded-full text-xs font-semibold bg-violet-600 text-white flex items-center gap-1"><i class="fa-solid fa-sync fa-spin-pulse"></i> 360°</span>' : '');
        let quickStatsHTML = '';
        if (isForklift) {
            quickStatsHTML = `
                <div class="bg-slate-800 rounded-2xl p-4"><div class="text-xs text-slate-400">Capacity</div><div class="text-3xl font-bold text-[#f97316] mt-1">${Number(specs.rated_capacity_lbs || 0).toLocaleString()}</div><div class="text-xs text-slate-500">lbs</div></div>
                <div class="bg-slate-800 rounded-2xl p-4"><div class="text-xs text-slate-400">Tire Type</div><div class="text-3xl font-bold text-[#f97316] mt-1">${escapeHtml(specs.tire_type || '—')}</div></div>
                <div class="bg-slate-800 rounded-2xl p-4"><div class="text-xs text-slate-400">Power</div><div class="text-3xl font-bold text-[#f97316] mt-1">${escapeHtml(model.power_source || '—')}</div></div>`;
        } else {
            quickStatsHTML = `
                <div class="bg-slate-800 rounded-2xl p-4"><div class="text-xs text-slate-400">Max Lift Height</div><div class="text-3xl font-bold text-[#f97316] mt-1">${specs.max_lift_height_ft || '—'}</div><div class="text-xs text-slate-500">ft</div></div>
                <div class="bg-slate-800 rounded-2xl p-4"><div class="text-xs text-slate-400">Capacity</div><div class="text-3xl font-bold text-[#f97316] mt-1">${specs.rated_capacity_lbs || '—'}</div><div class="text-xs text-slate-500">lbs</div></div>
                <div class="bg-slate-800 rounded-2xl p-4"><div class="text-xs text-slate-400">${specLabelHtml('Operating Weight')}</div><div class="text-3xl font-bold text-[#f97316] mt-1">${specs.operating_weight_lbs || '—'}</div><div class="text-xs text-slate-500">lbs</div></div>`;
        }
        openDetailModal(model, powerBadge, quickStatsHTML, renderMaterialHandlingSpecRows(specs), model.dimensions || {}, true);
    }

    function openDetailModal(model, powerBadge, quickStatsHTML, specRows, dimensions, materialHandling) {
        const existing = document.querySelector('.brand-detail-modal');
        if (existing) existing.remove();
        const hasDimensions = dimensions.overall_length_in || dimensions.overall_width_in || dimensions.overall_height_in;
        const modal = document.createElement('div');
        modal.className = 'brand-detail-modal fixed inset-0 bg-black/70 flex items-center justify-center z-[100] p-4';
        modal.innerHTML = `
            <div class="bg-slate-900 border border-slate-700 rounded-3xl w-full max-w-4xl max-h-[92vh] overflow-hidden flex flex-col">
                <div class="flex items-center justify-between px-8 py-6 border-b border-slate-700">
                    <div>
                        <div class="flex items-center gap-3 flex-wrap">
                            <span class="px-4 py-1.5 rounded-full text-sm font-semibold bg-slate-700 text-slate-200">${escapeHtml(model.subcategory || '')}</span>
                            ${powerBadge}
                        </div>
                        <h2 class="text-4xl font-bold mt-3">${escapeHtml(model.brand)} ${escapeHtml(model.model)}</h2>
                    </div>
                    <button type="button" class="close-detail text-slate-400 hover:text-white text-3xl leading-none">&times;</button>
                </div>
                <div class="p-8 overflow-y-auto flex-1">
                    <div class="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">${quickStatsHTML}</div>
                    <h3 class="text-xl font-semibold mb-4 text-slate-300">Full Specifications</h3>
                    <div class="bg-slate-950 border border-slate-800 rounded-2xl p-6 mb-8"><div class="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4 text-sm">${specRows}</div></div>
                    ${(!materialHandling || hasDimensions) ? `
                    <h3 class="text-xl font-semibold mb-4 text-slate-300 flex items-center gap-2">Dimensions ${dimensionsInfoMarkup()}</h3>
                    <div class="bg-slate-950 border border-slate-800 rounded-2xl p-6 mb-8">
                        <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
                            <div><div class="text-xs text-slate-400">Overall Length${materialHandling ? ' <span class="text-orange-400">*</span>' : ''}</div><div class="text-3xl font-bold text-[#f97316] mt-1">${dimensions.overall_length_in || (materialHandling ? '—' : 0)}</div><div class="text-xs text-slate-500">in</div></div>
                            <div><div class="text-xs text-slate-400">Overall Width</div><div class="text-3xl font-bold text-[#f97316] mt-1">${dimensions.overall_width_in || (materialHandling ? '—' : 0)}</div><div class="text-xs text-slate-500">in</div></div>
                            <div><div class="text-xs text-slate-400">Overall Height</div><div class="text-3xl font-bold text-[#f97316] mt-1">${dimensions.overall_height_in || (materialHandling ? '—' : 0)}</div><div class="text-xs text-slate-500">in</div></div>
                        </div>
                        ${materialHandling ? '<div class="mt-4 pt-4 border-t border-slate-800"><p class="text-xs text-slate-400"><span class="text-orange-400">*</span> Overall Length does not include forks</p></div>' : ''}
                    </div>` : ''}
                    ${(model.standard_equipment && model.standard_equipment.length) ? `<h3 class="text-xl font-semibold mb-4 text-slate-300">Standard Equipment</h3><div class="bg-slate-950 border border-slate-800 rounded-2xl p-6 mb-8"><div class="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2 text-sm">${model.standard_equipment.map(function (item) { return `<div class="flex items-start gap-2 py-1"><i class="fa-solid fa-check text-emerald-400 mt-1"></i><span>${escapeHtml(item)}</span></div>`; }).join('')}</div></div>` : ''}
                    ${(model.options_accessories && model.options_accessories.length) ? `<h3 class="text-xl font-semibold mb-4 text-slate-300">Options & Accessories</h3><div class="bg-slate-950 border border-slate-800 rounded-2xl p-6"><div class="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2 text-sm">${model.options_accessories.map(function (item) { return `<div class="flex items-start gap-2 py-1"><i class="fa-solid fa-plus text-orange-400 mt-1"></i><span>${escapeHtml(item)}</span></div>`; }).join('')}</div></div>` : ''}
                </div>
                <div class="px-8 py-5 border-t border-slate-700 bg-slate-950 flex justify-end">
                    <button type="button" class="close-detail px-6 py-2.5 rounded-2xl bg-slate-700 hover:bg-slate-600 text-sm font-medium">Close</button>
                </div>
            </div>
        `;
        modal.querySelectorAll('.close-detail').forEach(function (btn) {
            btn.addEventListener('click', function () { modal.remove(); });
        });
        document.body.appendChild(modal);
    }

    async function init() {
        initDimensionsInfo();
        await Promise.all([loadBrandModels(), loadGallery()]);
    }

    window.addEventListener('load', init);
})();
