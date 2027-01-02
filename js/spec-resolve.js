(function (global) {
    let dictionary = null;
    let specsByKey = {};
    let pathIndex = {};
    let loadPromise = null;

    const UNIT_ALIASES = {
        in: 'in', ft: 'ft', mm: 'mm', cm: 'cm', m: 'm',
        lbs: 'lbs', lb: 'lbs', kg: 'kg', lbf: 'lbf',
        gal: 'gal', l: 'l', liters: 'l',
        psi: 'psi', kgcm2: 'kgcm2', psf: 'psf',
        mph: 'mph', kmh: 'kmh', fpm: 'fpm',
        hp: 'hp', kw: 'kw',
        sec: 'sec', seconds: 'sec', hours: 'hours', hr: 'hours',
        deg: 'deg', degrees: 'deg', percent: 'percent',
        cy: 'cy', cu_yd: 'cy', gpm: 'gpm',
        cu_in: 'cu_in', cc: 'cc', qt: 'qt',
        ah: 'ah', kwh: 'kwh', rpm: 'rpm',
        lbft: 'lbft', ftlbs: 'lbft', nm: 'nm',
        amps: 'amps', a: 'amps', cca: 'cca', v: 'v',
        db: 'db', usd: 'usd', year: 'year'
    };

    function escapeHtml(value) {
        return String(value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function normalizeUnit(unit) {
        if (!unit) return null;
        return UNIT_ALIASES[unit] || unit;
    }

    function isUsable(value) {
        if (value === null || value === undefined || value === '') return false;
        if (Array.isArray(value)) return value.length > 0;
        if (typeof value === 'object') return false;
        return true;
    }

    function parseNumeric(value) {
        if (typeof value === 'number' && Number.isFinite(value)) return value;
        if (typeof value === 'string' && value.trim() !== '' && /^-?\d+(\.\d+)?$/.test(value.trim())) {
            return Number(value.trim());
        }
        return null;
    }

    function readPath(model, path) {
        if (!model || !path) return undefined;
        const dot = path.indexOf('.');
        if (dot < 0) return undefined;
        const location = path.slice(0, dot);
        const name = path.slice(dot + 1);
        if (location === 'column') return model[name];
        const container = model[location];
        if (!container || typeof container !== 'object' || Array.isArray(container)) return undefined;
        return container[name];
    }

    function convertBetween(value, fromUnit, toUnit) {
        const from = normalizeUnit(fromUnit);
        const to = normalizeUnit(toUnit);
        if (!from || !to || from === to) return value;
        if ((from === 'lbs' && to === 'lbf') || (from === 'lbf' && to === 'lbs')) return value;
        if (from === 'deg' && to === 'percent') return 100 * Math.tan(value * Math.PI / 180);
        if (from === 'percent' && to === 'deg') return Math.atan(value / 100) * 180 / Math.PI;
        const units = dictionary && dictionary.units ? dictionary.units : null;
        if (units) {
            const fromMeta = units[fromUnit] || units[from];
            const toMeta = units[toUnit] || units[to];
            if (fromMeta && toMeta && fromMeta.quantity === toMeta.quantity && fromMeta.factor && toMeta.factor) {
                return value * fromMeta.factor / toMeta.factor;
            }
        }
        return value;
    }

    function dictionaryUrl() {
        const path = global.location && global.location.pathname ? global.location.pathname : '';
        if (path.indexOf('/brands/') !== -1 && /\/brands\/[^/]+\/?$/.test(path)) return '../../data/spec_dictionary.json';
        if (path.indexOf('/brands/') !== -1) return '../data/spec_dictionary.json';
        return 'data/spec_dictionary.json';
    }

    function buildIndex(data) {
        dictionary = data;
        specsByKey = {};
        pathIndex = {};
        (data.specs || []).forEach(function (spec) {
            specsByKey[spec.canonical_key] = spec;
            (spec.members || []).forEach(function (member) {
                if (member && member.path) pathIndex[member.path] = spec;
            });
        });
    }

    function load() {
        if (loadPromise) return loadPromise;
        loadPromise = fetch(dictionaryUrl())
            .then(function (response) {
                if (!response.ok) throw new Error('dictionary fetch failed');
                return response.json();
            })
            .then(function (data) {
                buildIndex(data);
                return data;
            })
            .catch(function () {
                dictionary = null;
                specsByKey = {};
                pathIndex = {};
                return null;
            });
        return loadPromise;
    }

    function findSpec(canonicalKey) {
        if (specsByKey[canonicalKey]) return specsByKey[canonicalKey];
        const candidates = ['specs.' + canonicalKey, 'dimensions.' + canonicalKey, 'column.' + canonicalKey];
        for (let i = 0; i < candidates.length; i++) {
            if (pathIndex[candidates[i]]) return pathIndex[candidates[i]];
        }
        return null;
    }

    function canonicalPaths(spec) {
        const key = spec.canonical_key;
        const paths = [];
        ['specs.' + key, 'dimensions.' + key, 'column.' + key].forEach(function (path) {
            paths.push(path);
        });
        return paths;
    }

    function memberForPath(spec, path) {
        const members = spec.members || [];
        for (let i = 0; i < members.length; i++) {
            if (members[i].path === path) return members[i];
        }
        return { path: path, unit: spec.unit || null };
    }

    function pickMember(model, spec) {
        const ordered = [];
        const seen = {};
        canonicalPaths(spec).forEach(function (path) {
            if (!seen[path]) {
                ordered.push(memberForPath(spec, path));
                seen[path] = true;
            }
        });
        (spec.members || []).forEach(function (member) {
            if (member && member.path && !seen[member.path]) {
                ordered.push(member);
                seen[member.path] = true;
            }
        });

        const usable = ordered.filter(function (member) {
            return isUsable(readPath(model, member.path));
        });
        if (!usable.length) return null;
        const primary = usable.filter(function (member) { return !member.fallback_only; });
        const pool = primary.length ? primary : usable;
        const usPool = pool.filter(function (member) { return !member.metric; });
        const chosen = usPool.length ? usPool : pool;
        for (let i = 0; i < ordered.length; i++) {
            if (chosen.indexOf(ordered[i]) !== -1) return ordered[i];
        }
        return chosen[0];
    }

    function resolve(model, canonicalKey) {
        const spec = findSpec(canonicalKey);
        if (!spec) {
            const fallbackPaths = ['specs.' + canonicalKey, 'dimensions.' + canonicalKey, 'column.' + canonicalKey];
            for (let i = 0; i < fallbackPaths.length; i++) {
                const value = readPath(model, fallbackPaths[i]);
                if (isUsable(value)) {
                    return { key: canonicalKey, value: value, unit: null, path: fallbackPaths[i], label: canonicalKey };
                }
            }
            return null;
        }
        const member = pickMember(model, spec);
        if (!member) return null;
        let value = readPath(model, member.path);
        if (Array.isArray(value)) value = value.join(', ');
        const numeric = parseNumeric(value);
        const storedUnit = normalizeUnit(member.unit);
        const canonicalUnit = normalizeUnit(spec.unit);
        if (numeric != null && canonicalUnit) {
            value = convertBetween(numeric, storedUnit || canonicalUnit, canonicalUnit);
        }
        return {
            key: spec.canonical_key,
            value: value,
            unit: canonicalUnit,
            path: member.path,
            label: spec.label,
            section: spec.section
        };
    }

    function number(model, canonicalKey, fallback) {
        const resolved = resolve(model, canonicalKey);
        if (!resolved) return fallback == null ? 0 : fallback;
        const numeric = parseNumeric(resolved.value);
        if (numeric == null) return fallback == null ? 0 : fallback;
        return numeric;
    }

    function firstNumber(model, canonicalKeys, fallback) {
        for (let i = 0; i < canonicalKeys.length; i++) {
            const resolved = resolve(model, canonicalKeys[i]);
            if (!resolved) continue;
            const numeric = parseNumeric(resolved.value);
            if (numeric != null && numeric !== 0) return numeric;
            if (numeric === 0) return 0;
        }
        return fallback == null ? 0 : fallback;
    }

    function text(model, canonicalKey, fallback) {
        const resolved = resolve(model, canonicalKey);
        if (!resolved || !isUsable(resolved.value)) return fallback == null ? '' : fallback;
        return String(resolved.value);
    }

    function formatPlainNumber(value, canonicalKey) {
        const numeric = parseNumeric(value);
        if (numeric == null) return String(value);
        const key = String(canonicalKey || '').toLowerCase();
        if (key === 'year' || /(^|_)(year|id|serial)(_|$)/.test(key)) return String(numeric);
        return String(numeric);
    }

    function isForklift(model) {
        return !!(model && model.subcategory && String(model.subcategory).indexOf('Forklift') !== -1);
    }

    function resolvedNumber(model, canonicalKey) {
        const resolved = resolve(model, canonicalKey);
        if (!resolved) return null;
        return parseNumeric(resolved.value);
    }

    function lengthToForkFaceIn(model) {
        const direct = resolvedNumber(model, 'length_to_fork_face_in');
        if (direct != null) return direct;
        if (!isForklift(model)) return null;
        const cardLength = parseNumeric(model && model.dimension_length);
        if (cardLength != null) return cardLength;
        return resolvedNumber(model, 'overall_length_in');
    }

    function overallLengthWithForksIn(model) {
        const direct = resolvedNumber(model, 'overall_length_with_forks_in');
        if (direct != null) return direct;
        if (!isForklift(model)) return null;
        const cardLength = parseNumeric(model && model.dimension_length);
        const overall = resolvedNumber(model, 'overall_length_in');
        if (overall != null && cardLength != null && (overall - cardLength) >= 8) return overall;
        return null;
    }

    function pageSizeFromQuery() {
        try {
            const params = new URLSearchParams(global.location && global.location.search ? global.location.search : '');
            const requested = Number(params.get('pageSize'));
            if (Number.isFinite(requested) && requested >= 1 && requested <= 1000) return Math.floor(requested);
        } catch (error) {}
        return 1000;
    }

    async function fetchAll(queryFactory, pageSize) {
        const size = pageSize || pageSizeFromQuery();
        let from = 0;
        const all = [];
        while (true) {
            const result = await queryFactory(from, from + size - 1);
            if (result && result.error) throw result.error;
            const data = result && result.data ? result.data : [];
            for (let i = 0; i < data.length; i++) all.push(data[i]);
            if (data.length < size) break;
            from += size;
        }
        return all;
    }

    function syntheticLengthRow(model, key, label, value) {
        return {
            key: key,
            value: value,
            unit: 'in',
            path: 'derived.' + key,
            label: label,
            section: 'Dimensions'
        };
    }

    function applyForkliftLengths(model, rows) {
        if (!isForklift(model)) return rows;
        const face = lengthToForkFaceIn(model);
        const withForks = overallLengthWithForksIn(model);
        const next = rows.filter(function (row) {
            if (row.key !== 'overall_length_in') return true;
            const value = parseNumeric(row.value);
            if (value == null) return true;
            if (face != null && Math.abs(value - face) < 0.15) return false;
            if (withForks != null && Math.abs(value - withForks) < 0.15) return false;
            return true;
        });
        const hasFace = next.some(function (row) { return row.key === 'length_to_fork_face_in'; });
        const hasWithForks = next.some(function (row) { return row.key === 'overall_length_with_forks_in'; });
        if (face != null && !hasFace) next.push(syntheticLengthRow(model, 'length_to_fork_face_in', 'Length to Fork Face', face));
        if (withForks != null && !hasWithForks) next.push(syntheticLengthRow(model, 'overall_length_with_forks_in', 'Overall Length (with Forks)', withForks));
        return next;
    }

    function listResolvedSpecs(model) {
        const rows = [];
        const seenPaths = {};
        (dictionary && dictionary.specs ? dictionary.specs : []).forEach(function (spec) {
            if (!spec || spec.hidden) return;
            const resolved = resolve(model, spec.canonical_key);
            if (!resolved) return;
            rows.push(resolved);
            (spec.members || []).forEach(function (member) {
                if (member && member.path) seenPaths[member.path] = true;
            });
            canonicalPaths(spec).forEach(function (path) { seenPaths[path] = true; });
        });
        function addUnknown(path, key, value) {
            if (seenPaths[path] || pathIndex[path] || !isUsable(value)) return;
            rows.push({
                key: key,
                value: Array.isArray(value) ? value.join(', ') : value,
                unit: null,
                path: path,
                label: key.replace(/_/g, ' ').replace(/\b\w/g, function (letter) { return letter.toUpperCase(); })
            });
        }
        const specs = model && model.specs && typeof model.specs === 'object' ? model.specs : {};
        const dimensions = model && model.dimensions && typeof model.dimensions === 'object' ? model.dimensions : {};
        Object.keys(specs).forEach(function (key) { addUnknown('specs.' + key, key, specs[key]); });
        Object.keys(dimensions).forEach(function (key) { addUnknown('dimensions.' + key, key, dimensions[key]); });
        return applyForkliftLengths(model, rows);
    }

    function isNumericList(value) {
        if (typeof value !== 'string' || value.indexOf(',') < 0) return false;
        const parts = value.split(',').map(function (part) { return part.trim(); }).filter(Boolean);
        if (parts.length < 2) return false;
        return parts.every(function (part) { return parseNumeric(part) != null; });
    }

    function displayValue(resolved) {
        if (!resolved) return '';
        const value = resolved.value;
        if (typeof value === 'boolean') return value ? 'Yes' : 'No';
        const text = String(value);
        if (resolved.unit && isNumericList(text)) {
            const meta = dictionary && dictionary.units ? dictionary.units[resolved.unit] : null;
            const label = meta && meta.label ? meta.label : resolved.unit;
            return text + ' ' + label;
        }
        return text;
    }

    function inchText(value) {
        return value == null ? '—' : String(value);
    }

    function materialHandlingDimensionsHtml(model) {
        const cells = [];
        if (isForklift(model)) {
            cells.push(['Length to Fork Face', lengthToForkFaceIn(model)]);
            cells.push(['Overall Length (with Forks)', overallLengthWithForksIn(model)]);
        } else {
            cells.push(['Overall Length', resolvedNumber(model, 'overall_length_in')]);
        }
        cells.push(['Overall Width', resolvedNumber(model, 'overall_width_in')]);
        cells.push(['Overall Height', resolvedNumber(model, 'overall_height_in')]);
        const cols = cells.length > 3 ? 'md:grid-cols-4' : 'md:grid-cols-3';
        return '<div class="grid grid-cols-1 ' + cols + ' gap-6">' + cells.map(function (cell) {
            return '<div><div class="text-xs text-slate-400">' + escapeHtml(cell[0]) + '</div><div class="text-3xl font-bold text-[#f97316] mt-1">' + escapeHtml(inchText(cell[1])) + '</div><div class="text-xs text-slate-500">in</div></div>';
        }).join('') + '</div>';
    }

    function specListHtml(model, rowClass) {
        const rows = listResolvedSpecs(model).filter(function (row) {
            return row.key !== 'notes' && row.label !== 'Notes';
        });
        if (!rows.length) return '<p class="text-slate-400">No additional specifications available.</p>';
        return rows.map(function (row) {
            const label = escapeHtml(row.label || row.key);
            const value = escapeHtml(displayValue(row));
            return '<div class="' + (rowClass || 'flex justify-between py-2 border-b border-slate-800') + '"><span class="text-slate-400">' + label + '</span><span class="font-medium text-white">' + value + '</span></div>';
        }).join('');
    }

    global.SwipeIronSpecs = {
        load: load,
        resolve: resolve,
        number: number,
        firstNumber: firstNumber,
        text: text,
        listResolvedSpecs: listResolvedSpecs,
        specListHtml: specListHtml,
        escapeHtml: escapeHtml,
        isForklift: isForklift,
        lengthToForkFaceIn: lengthToForkFaceIn,
        overallLengthWithForksIn: overallLengthWithForksIn,
        fetchAll: fetchAll,
        pageSizeFromQuery: pageSizeFromQuery,
        formatPlainNumber: formatPlainNumber,
        materialHandlingDimensionsHtml: materialHandlingDimensionsHtml,
        isReady: function () { return !!dictionary; }
    };
})(window);
