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

    const UNIT_LABELS = {
        us: {
            in: 'in', ft: 'ft', mm: 'in', cm: 'in', m: 'ft',
            lbs: 'lbs', kg: 'lbs', lbf: 'lbf',
            gal: 'gal', l: 'gal',
            psi: 'psi', kgcm2: 'psi', psf: 'psf',
            mph: 'mph', kmh: 'mph', fpm: 'fpm',
            hp: 'hp', kw: 'hp',
            sec: 'sec', hours: 'hr',
            deg: 'deg', percent: '%',
            cy: 'cu yd', gpm: 'gpm',
            cu_in: 'cu in', cc: 'cu in', qt: 'qt',
            ah: 'Ah', kwh: 'kWh', rpm: 'rpm',
            lbft: 'lb-ft', nm: 'lb-ft',
            amps: 'A', cca: 'CCA', v: 'V', db: 'dB',
            usd: 'USD', year: ''
        },
        metric: {
            in: 'mm', ft: 'm', mm: 'mm', cm: 'cm', m: 'm',
            lbs: 'kg', kg: 'kg', lbf: 'kN',
            gal: 'L', l: 'L',
            psi: 'kPa', kgcm2: 'kg/cm²', psf: 'kPa',
            mph: 'km/h', kmh: 'km/h', fpm: 'm/min',
            hp: 'kW', kw: 'kW',
            sec: 'sec', hours: 'hr',
            deg: 'deg', percent: '%',
            cy: 'm³', gpm: 'L/min',
            cu_in: 'cm³', cc: 'cc', qt: 'L',
            ah: 'Ah', kwh: 'kWh', rpm: 'rpm',
            lbft: 'N·m', nm: 'N·m',
            amps: 'A', cca: 'CCA', v: 'V', db: 'dB',
            usd: 'USD', year: ''
        }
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

    function usableCardHorsepower(value) {
        const numeric = parseNumeric(value);
        if (numeric == null || numeric === 0) return null;
        return numeric;
    }

    function cardHorsepower(model, canonicalKeys) {
        const keys = canonicalKeys && canonicalKeys.length
            ? canonicalKeys
            : ['keyattribute_hp', 'motor_power_hp', 'net_hp', 'gross_hp'];
        for (let i = 0; i < keys.length; i++) {
            const key = keys[i];
            if (key === 'keyattribute_hp') {
                const stored = usableCardHorsepower(model && model.keyattribute_hp);
                if (stored != null) return stored;
            }
            const resolved = resolve(model, key);
            if (!resolved) continue;
            const numeric = usableCardHorsepower(resolved.value);
            if (numeric != null) return numeric;
        }
        return null;
    }

    function formatCardHorsepower(model, canonicalKeys) {
        const value = cardHorsepower(model, canonicalKeys);
        return value == null ? '—' : value;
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

    function parseNumericList(value) {
        if (Array.isArray(value)) {
            if (!value.length) return null;
            const nums = value.map(parseNumeric);
            return nums.every(function (n) { return n != null; }) ? nums : null;
        }
        if (typeof value !== 'string' || value.indexOf(',') < 0) return null;
        const parts = value.split(',').map(function (part) { return part.trim(); }).filter(Boolean);
        if (parts.length < 2) return null;
        const nums = parts.map(parseNumeric);
        return nums.every(function (n) { return n != null; }) ? nums : null;
    }

    function isNumericList(value) {
        return parseNumericList(value) != null;
    }

    function convertDisplayValue(value, unit, system) {
        if (unit == null) return { value: value, unit: null };
        const n = parseNumeric(value);
        if (n == null) return { value: value, unit: unit };

        if (system === 'us') {
            if (unit === 'm') return { value: n / 0.3048, unit: 'ft' };
            if (unit === 'mm') return { value: n / 25.4, unit: 'in' };
            if (unit === 'cm') return { value: n / 2.54, unit: 'in' };
            if (unit === 'kg') return { value: n / 0.45359237, unit: 'lbs' };
            if (unit === 'l') return { value: n / 3.785411784, unit: 'gal' };
            if (unit === 'kmh') return { value: n / 1.609344, unit: 'mph' };
            if (unit === 'kw') return { value: n, unit: 'kw' };
            if (unit === 'kgcm2') return { value: n * 14.223343307, unit: 'psi' };
            if (unit === 'nm') return { value: n / 1.3558179483, unit: 'lbft' };
            if (unit === 'cc') return { value: n / 16.387064, unit: 'cu_in' };
            return { value: n, unit: unit };
        }

        if (unit === 'in') return { value: n * 25.4, unit: 'mm' };
        if (unit === 'ft') return { value: n * 0.3048, unit: 'm' };
        if (unit === 'lbs') return { value: n * 0.45359237, unit: 'kg' };
        if (unit === 'lbf') return { value: n * 0.0044482216153, unit: 'kn' };
        if (unit === 'gal') return { value: n * 3.785411784, unit: 'l' };
        if (unit === 'psi') return { value: n * 6.8947572932, unit: 'kpa' };
        if (unit === 'psf') return { value: n * 0.047880259, unit: 'kpa' };
        if (unit === 'mph') return { value: n * 1.609344, unit: 'kmh' };
        if (unit === 'hp') return { value: n * 0.745699872, unit: 'kw' };
        if (unit === 'cy') return { value: n * 0.764554858, unit: 'm3' };
        if (unit === 'gpm') return { value: n * 3.785411784, unit: 'lmin' };
        if (unit === 'cu_in') return { value: n * 16.387064, unit: 'cm3' };
        if (unit === 'qt') return { value: n * 0.946352946, unit: 'l' };
        if (unit === 'lbft') return { value: n * 1.3558179483, unit: 'nm' };
        if (unit === 'fpm') return { value: n * 0.3048, unit: 'mpm' };
        return { value: n, unit: unit };
    }

    function isIdLikeEntry(entry) {
        if (!entry) return false;
        if (entry.unit === 'year') return true;
        const key = String(entry.key || '').toLowerCase();
        return key === 'year' || /(^|_)(year|id|serial)(_|$)/.test(key);
    }

    function formatNumber(value, unit, entry) {
        if (!Number.isFinite(value)) return String(value);
        if (unit === 'year' || isIdLikeEntry(entry)) return String(Math.round(value));
        let digits = 0;
        const abs = Math.abs(value);
        if (unit === 'm' || unit === 'm3' || unit === 'kn') digits = abs >= 10 ? 2 : 2;
        else if (unit === 'mm' || unit === 'cm3' || unit === 'kpa') digits = abs >= 100 ? 0 : 1;
        else if (unit === 'kg' || unit === 'l' || unit === 'lmin' || unit === 'kw' || unit === 'nm' || unit === 'mpm') digits = abs >= 100 ? 0 : 1;
        else if (Number.isInteger(value)) digits = 0;
        else if (abs >= 100) digits = 1;
        else digits = 2;
        const rounded = Number(value.toFixed(digits));
        return rounded.toLocaleString(undefined, { maximumFractionDigits: digits, minimumFractionDigits: 0 });
    }

    function displayUnitLabel(unit, system) {
        if (!unit) return '';
        if (unit === 'year') return '';
        if (unit === 'kn') return 'kN';
        if (unit === 'kpa') return 'kPa';
        if (unit === 'm3') return 'm³';
        if (unit === 'lmin') return 'L/min';
        if (unit === 'cm3') return 'cm³';
        if (unit === 'mpm') return 'm/min';
        const labels = UNIT_LABELS[system] || UNIT_LABELS.us;
        if (Object.prototype.hasOwnProperty.call(labels, unit)) return labels[unit];
        return unit;
    }

    function escapeRegExp(value) {
        return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    function textAlreadyHasUnit(raw, unit, label) {
        if (typeof raw !== 'string') return false;
        const text = raw.trim();
        if (!text) return false;
        const tokens = [];
        if (label) tokens.push(String(label));
        if (unit && tokens.indexOf(String(unit)) === -1) tokens.push(String(unit));
        const meta = dictionary && dictionary.units && unit ? dictionary.units[unit] : null;
        if (meta && meta.label && tokens.indexOf(String(meta.label)) === -1) tokens.push(String(meta.label));
        return tokens.some(function (token) {
            if (!token) return false;
            const pattern = new RegExp('(?:^|\\s)' + escapeRegExp(token) + '$', 'i');
            return pattern.test(text);
        });
    }

    function appendUnit(numberText, label, raw, unit) {
        if (!label) return numberText;
        if (textAlreadyHasUnit(raw, unit, label) || textAlreadyHasUnit(numberText, unit, label)) {
            return numberText;
        }
        if (label === '%') return numberText + '%';
        return numberText + ' ' + label;
    }

    function formatSpecValue(entry, system) {
        if (!entry) return '—';
        const raw = entry.value;
        if (typeof raw === 'boolean') return raw ? 'Yes' : 'No';
        const numeric = parseNumeric(raw);
        const numericList = parseNumericList(raw);
        const displaySystem = system || 'us';
        if (numericList && entry.unit) {
            const converted = numericList.map(function (n) { return convertDisplayValue(n, entry.unit, displaySystem); });
            const label = displayUnitLabel(converted[0].unit, displaySystem);
            const joined = converted.map(function (item) { return formatNumber(item.value, item.unit, entry); }).join(', ');
            return appendUnit(joined, label, raw, converted[0].unit);
        }
        // Stored 0 is a real value, including inside turning radius on pivot-steer scissors.
        if (numeric == null || !entry.unit) {
            return String(raw);
        }
        const converted = convertDisplayValue(numeric, entry.unit, displaySystem);
        const label = displayUnitLabel(converted.unit, displaySystem);
        const numberText = formatNumber(converted.value, converted.unit, entry);
        return appendUnit(numberText, label, raw, converted.unit);
    }

    function displayValue(resolved) {
        if (!resolved) return '';
        return formatSpecValue(resolved, 'us');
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
        cardHorsepower: cardHorsepower,
        formatCardHorsepower: formatCardHorsepower,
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
        formatSpecValue: formatSpecValue,
        materialHandlingDimensionsHtml: materialHandlingDimensionsHtml,
        isReady: function () { return !!dictionary; }
    };
})(window);
