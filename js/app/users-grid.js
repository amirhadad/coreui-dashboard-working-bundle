window.DashboardUsersGrid = (function () {
  var selectors = {
    quickSearch: '#quickSearch',
    esQuery: '#esQuery',
    launchSearch: '#launchSearch',
    clearEsQuery: '#clearEsQuery',
    searchHitSummary: '#searchHitSummary',
    searchResultsShell: '#searchResultsShell',
    searchResultsSubline: '#searchResultsSubline',
    fieldSuggestions: '#fieldSuggestions',
    grid: '#myGrid',
    toggleColumnsPanel: '#toggleColumnsPanel',
    autoSizeColumns: '#autoSizeColumns',
    resetGridState: '#resetGridState',
    clearGridFilters: '#clearGridFilters',
    exportCsv: '#exportCsv',
    exportExcel: '#exportExcel',
    pageSizeSelect: '#pageSizeSelect'
  };

  var rowGroupDnDBound = false;

  var state = {
    gridApi: null,
    lastLaunchedEsQuery: '',
    gridResultsRevealed: false,
    suggestActiveIndex: -1,
    suggestItems: [],
    suggestBlurTimer: null
  };

  function getElement(selector) {
    return document.querySelector(selector);
  }

  function getColumnCatalog() {
    var defs = typeof DashboardData !== 'undefined' && DashboardData.columnDefs ? DashboardData.columnDefs : [];
    var out = [];
    for (var i = 0; i < defs.length; i += 1) {
      if (defs[i].field) {
        out.push({
          field: defs[i].field,
          headerName: defs[i].headerName || defs[i].field
        });
      }
    }
    return out;
  }

  var fieldUniquesCache = null;

  function getHeaderNameForField(fieldKey) {
    var catalog = getColumnCatalog();
    for (var i = 0; i < catalog.length; i += 1) {
      if (catalog[i].field === fieldKey) {
        return catalog[i].headerName;
      }
    }
    return fieldKey;
  }

  function resolveFieldKey(fieldRaw) {
    var fp = String(fieldRaw || '').trim().toLowerCase();
    if (!fp) {
      return null;
    }
    var catalog = getColumnCatalog();
    var i;
    for (i = 0; i < catalog.length; i += 1) {
      if (catalog[i].field.toLowerCase() === fp) {
        return catalog[i].field;
      }
    }
    for (i = 0; i < catalog.length; i += 1) {
      if (catalog[i].field.toLowerCase().indexOf(fp) === 0) {
        return catalog[i].field;
      }
    }
    for (i = 0; i < catalog.length; i += 1) {
      if (catalog[i].field.toLowerCase().indexOf(fp) >= 0) {
        return catalog[i].field;
      }
    }
    return null;
  }

  function getFieldUniquesMap() {
    if (fieldUniquesCache) {
      return fieldUniquesCache;
    }
    fieldUniquesCache = {};
    var rows = typeof DashboardData !== 'undefined' ? DashboardData.rowData : [];
    var fields = getColumnCatalog();
    var fi;
    for (fi = 0; fi < fields.length; fi += 1) {
      fieldUniquesCache[fields[fi].field] = {};
    }
    var r;
    for (r = 0; r < rows.length; r += 1) {
      var row = rows[r];
      for (fi = 0; fi < fields.length; fi += 1) {
        var fk = fields[fi].field;
        var val = row[fk];
        if (val == null) {
          continue;
        }
        var s = String(val);
        if (s.length > 160) {
          s = s.slice(0, 160);
        }
        fieldUniquesCache[fk][s] = true;
      }
    }
    return fieldUniquesCache;
  }

  function getValueSuggestions(fieldKey, partialRaw, limit) {
    var lim = limit || 15;
    var bucket = getFieldUniquesMap()[fieldKey];
    if (!bucket) {
      return [];
    }
    var raw = partialRaw == null ? '' : String(partialRaw);
    var normalized = raw.replace(/^"/, '').toLowerCase();
    var useWild = normalized.indexOf('*') >= 0 || normalized.indexOf('?') >= 0;
    var re = null;
    if (useWild) {
      try {
        var pat = normalized.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.');
        re = new RegExp('^' + pat, 'i');
      } catch (e1) {
        re = null;
      }
    }
    var results = [];
    var k;
    for (k in bucket) {
      if (Object.prototype.hasOwnProperty.call(bucket, k)) {
        var match = false;
        if (!normalized) {
          match = true;
        } else if (re) {
          match = re.test(k);
        } else {
          match = k.toLowerCase().indexOf(normalized) >= 0;
        }
        if (match) {
          results.push(k);
        }
      }
    }
    results.sort(function (a, b) {
      return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
    });
    return results.slice(0, lim);
  }

  function parseFieldValueParts(tok) {
    var ci = tok.indexOf(':');
    if (ci <= 0) {
      return null;
    }
    var fieldRaw = tok.slice(0, ci).trim();
    var valueRaw = tok.slice(ci + 1);
    if (!fieldRaw) {
      return null;
    }
    return { fieldRaw: fieldRaw, valuePrefix: valueRaw };
  }

  function formatQueryValue(val) {
    var s = String(val);
    if (/[\s"]/.test(s)) {
      return '"' + s.replace(/"/g, '\\"') + '"';
    }
    return s;
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function highlightMatch(text, partial) {
    var raw = String(text);
    var p = (partial || '').trim();
    if (!p) {
      return escapeHtml(raw);
    }
    var low = raw.toLowerCase();
    var pl = p.toLowerCase();
    var idx = low.indexOf(pl);
    if (idx === -1) {
      return escapeHtml(raw);
    }
    return (
      escapeHtml(raw.slice(0, idx)) +
      '<span class="search-panel-suggest__mark">' +
      escapeHtml(raw.slice(idx, idx + p.length)) +
      '</span>' +
      escapeHtml(raw.slice(idx + p.length))
    );
  }

  function scoreColumn(col, partial) {
    var pl = partial.toLowerCase();
    var f = col.field.toLowerCase();
    var h = String(col.headerName).toLowerCase();
    if (f === pl) return 0;
    if (f.indexOf(pl) === 0) return 1;
    if (h.indexOf(pl) === 0) return 2;
    if (f.indexOf(pl) >= 0) return 3;
    if (h.indexOf(pl) >= 0) return 4;
    return 99;
  }

  function filterColumnSuggestions(partialToken) {
    var catalog = getColumnCatalog();
    var p = (partialToken || '').trim();
    if (!p) {
      return catalog.slice(0, 12);
    }
    var matched = [];
    for (var i = 0; i < catalog.length; i += 1) {
      var c = catalog[i];
      var f = c.field.toLowerCase();
      var h = String(c.headerName).toLowerCase();
      if (f.indexOf(p.toLowerCase()) >= 0 || h.indexOf(p.toLowerCase()) >= 0) {
        matched.push(c);
      }
    }
    matched.sort(function (a, b) {
      var da = scoreColumn(a, p);
      var db = scoreColumn(b, p);
      if (da !== db) return da - db;
      return a.field.localeCompare(b.field);
    });
    return matched.slice(0, 10);
  }

  function getActiveTokenRange(input) {
    var v = input.value;
    var pos = typeof input.selectionStart === 'number' ? input.selectionStart : v.length;
    var start = pos;
    while (start > 0 && !/\s/.test(v[start - 1])) {
      start -= 1;
    }
    return {
      start: start,
      end: pos,
      token: v.slice(start, pos)
    };
  }

  function setQueryAriaExpanded(open) {
    var input = getElement(selectors.esQuery);
    if (input) {
      input.setAttribute('aria-expanded', open ? 'true' : 'false');
    }
  }

  function hideFieldSuggestions() {
    var panel = getElement(selectors.fieldSuggestions);
    if (panel) {
      var wrap = panel.closest('.search-panel-input-wrap');
      if (wrap) {
        wrap.classList.remove('search-panel-input-wrap--open');
      }
      panel.hidden = true;
      panel.innerHTML = '';
    }
    state.suggestActiveIndex = -1;
    state.suggestItems = [];
    setQueryAriaExpanded(false);
  }

  /**
   * After programmatic edits (pick from list), defer so focus is on #esQuery before refresh.
   */
  function scheduleRefreshFieldSuggestions() {
    window.setTimeout(function () {
      var input = getElement(selectors.esQuery);
      if (!input) {
        return;
      }
      input.focus();
      refreshFieldSuggestions();
    }, 0);
  }

  /**
   * @param {Array<{kind:'field',field:string,headerName:string}|{kind:'value',field:string,value:string}>} items
   */
  function renderSuggestions(items, partial, emptyMessage) {
    var panel = getElement(selectors.fieldSuggestions);
    if (!panel) {
      return;
    }
    panel.innerHTML = '';
    state.suggestItems = items;
    state.suggestActiveIndex = -1;

    var i;
    for (i = 0; i < items.length; i += 1) {
      (function (idx) {
        var item = items[idx];
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className =
          'search-panel-suggest__item' +
          (item.kind === 'value' ? ' search-panel-suggest__item--value' : ' search-panel-suggest__item--field');
        btn.setAttribute('role', 'option');
        btn.setAttribute('data-index', String(idx));
        btn.addEventListener('mousedown', function (ev) {
          ev.preventDefault();
        });
        if (item.kind === 'value') {
          btn.innerHTML =
            '<span class="search-panel-suggest__primary">' +
            highlightMatch(item.value, partial) +
            '</span><span class="search-panel-suggest__meta">' +
            escapeHtml(item.field) +
            '</span>';
          btn.addEventListener('click', function () {
            insertValueToken(item.field, item.value);
          });
        } else {
          btn.innerHTML =
            '<span class="search-panel-suggest__primary">' +
            highlightMatch(item.field, partial) +
            '</span><span class="search-panel-suggest__meta">' +
            escapeHtml(item.headerName) +
            '</span>';
          btn.addEventListener('click', function () {
            insertFieldAtCursor(item.field);
          });
        }
        panel.appendChild(btn);
      })(i);
    }

    if (!items.length) {
      var empty = document.createElement('div');
      empty.className = 'search-panel-suggest__empty';
      empty.textContent = emptyMessage || 'No suggestions.';
      panel.appendChild(empty);
      state.suggestActiveIndex = -1;
    }

    updateSuggestionSelection();
    panel.hidden = false;
    setQueryAriaExpanded(true);
    var wrapOpen = panel.closest('.search-panel-input-wrap');
    if (wrapOpen) {
      wrapOpen.classList.add('search-panel-input-wrap--open');
    }
  }

  function mapToFieldKind(cols) {
    var out = [];
    var j;
    for (j = 0; j < cols.length; j += 1) {
      out.push({ kind: 'field', field: cols[j].field, headerName: cols[j].headerName });
    }
    return out;
  }

  function mapToValueKind(fieldKey, values) {
    var out = [];
    var j;
    for (j = 0; j < values.length; j += 1) {
      out.push({ kind: 'value', field: fieldKey, value: values[j] });
    }
    return out;
  }

  function updateSuggestionSelection() {
    var panel = getElement(selectors.fieldSuggestions);
    if (!panel || panel.hidden) {
      return;
    }
    var buttons = panel.querySelectorAll('.search-panel-suggest__item[role="option"]');
    for (var i = 0; i < buttons.length; i += 1) {
      var on = i === state.suggestActiveIndex;
      buttons[i].setAttribute('aria-selected', on ? 'true' : 'false');
    }
  }

  function insertFieldAtCursor(field) {
    var input = getElement(selectors.esQuery);
    if (!input) {
      return;
    }
    var range = getActiveTokenRange(input);
    var v = input.value;
    var insert = field + ':';
    var next = v.slice(0, range.start) + insert + v.slice(range.end);
    input.value = next;
    var caret = range.start + insert.length;
    input.focus();
    if (typeof input.setSelectionRange === 'function') {
      input.setSelectionRange(caret, caret);
    }
    hideFieldSuggestions();
    scheduleRefreshFieldSuggestions();
  }

  function insertValueToken(fieldKey, value) {
    var input = getElement(selectors.esQuery);
    if (!input) {
      return;
    }
    var range = getActiveTokenRange(input);
    var v = input.value;
    var formatted = fieldKey + ':' + formatQueryValue(value);
    var next = v.slice(0, range.start) + formatted + v.slice(range.end);
    input.value = next;
    var caret = range.start + formatted.length;
    input.focus();
    if (typeof input.setSelectionRange === 'function') {
      input.setSelectionRange(caret, caret);
    }
    hideFieldSuggestions();
    scheduleRefreshFieldSuggestions();
  }

  function refreshFieldSuggestions() {
    var input = getElement(selectors.esQuery);
    if (!input || document.activeElement !== input) {
      return;
    }
    var range = getActiveTokenRange(input);
    var tok = range.token;
    var fv = parseFieldValueParts(tok);

    if (fv) {
      var fieldKey = resolveFieldKey(fv.fieldRaw);
      if (!fieldKey) {
        var unknownFieldSuggestions = filterColumnSuggestions(fv.fieldRaw);
        if (unknownFieldSuggestions.length) {
          renderSuggestions(
            mapToFieldKind(unknownFieldSuggestions),
            fv.fieldRaw,
            'No matching field name before ":"'
          );
        } else {
          renderSuggestions([], fv.fieldRaw, 'Unknown field — type a valid column name before ":"');
        }
        return;
      }
      var partialForHighlight = fv.valuePrefix.replace(/^"/, '');
      var vals = getValueSuggestions(fieldKey, fv.valuePrefix, 15);
      renderSuggestions(
        mapToValueKind(fieldKey, vals),
        partialForHighlight,
        'No matching values for ' + getHeaderNameForField(fieldKey)
      );
      return;
    }

    var items = filterColumnSuggestions(tok);
    if (tok.trim() === '' && items.length) {
      renderSuggestions(mapToFieldKind(items), '', 'No indexed fields');
      return;
    }
    if (tok.trim() !== '' && !items.length) {
      renderSuggestions(mapToFieldKind(items), tok, 'No matching fields — try another prefix or use free text');
      return;
    }
    if (tok.trim() !== '' && items.length) {
      renderSuggestions(mapToFieldKind(items), tok, 'No matching fields');
      return;
    }
    hideFieldSuggestions();
  }

  function suggestionPanelIsOpen() {
    var panel = getElement(selectors.fieldSuggestions);
    return !!(panel && !panel.hidden);
  }

  function applyActiveSuggestion() {
    if (!suggestionPanelIsOpen() || state.suggestActiveIndex < 0) {
      return false;
    }
    var item = state.suggestItems[state.suggestActiveIndex];
    if (!item) {
      return false;
    }
    if (item.kind === 'value') {
      insertValueToken(item.field, item.value);
    } else {
      insertFieldAtCursor(item.field);
    }
    return true;
  }

  function collapseResultsShell() {
    state.gridResultsRevealed = false;
    var shell = getElement(selectors.searchResultsShell);
    if (shell) {
      shell.classList.add('d-none');
      shell.setAttribute('hidden', 'hidden');
      shell.setAttribute('aria-hidden', 'true');
    }
  }

  function revealGridResults() {
    if (state.gridResultsRevealed) {
      return;
    }
    state.gridResultsRevealed = true;
    var shell = getElement(selectors.searchResultsShell);
    if (shell) {
      shell.classList.remove('d-none');
      shell.removeAttribute('hidden');
      shell.setAttribute('aria-hidden', 'false');
    }
    if (state.gridApi && typeof state.gridApi.refreshCells === 'function') {
      state.gridApi.refreshCells();
    }
    autoSizeAllColumns();
  }

  function updateResultsSubline() {
    var el = getElement(selectors.searchResultsSubline);
    if (!el || !state.gridResultsRevealed || !state.gridApi) {
      return;
    }
    var corpus = 0;
    var hits = 0;
    if (typeof state.gridApi.getCorpusSize === 'function') {
      corpus = state.gridApi.getCorpusSize();
    }
    if (typeof state.gridApi.getElasticsearchHitCount === 'function') {
      hits = state.gridApi.getElasticsearchHitCount();
    }
    if (state.lastLaunchedEsQuery) {
      el.textContent =
        'Match set: ' + hits + ' row(s) · corpus ' + corpus + ' sample rows in browser.';
    } else {
      el.textContent = 'Full sample: ' + corpus + ' rows loaded. Refine with the quick filter or column filters.';
    }
  }

  function createGridOptions() {
    return {
      columnDefs: DashboardData.columnDefs,
      rowData: DashboardData.rowData,
      treeData: true,
      treeDataFields: [],
      autoGroupColumnDef: {
        headerName: 'Grouped',
        minWidth: 300
      },
      defaultColDef: {
        sortable: true,
        filter: true,
        floatingFilter: true,
        resizable: true,
        flex: 1,
        minWidth: 130,
        enableRowGroup: true,
        enablePivot: true,
        enableValue: true
      },
      pagination: true,
      paginationPageSize: 10,
      rowSelection: 'multiple',
      animateRows: true,
      enableRangeSelection: true,
      cellSelection: true,
      sideBar: {
        toolPanels: ['columns', 'filters'],
        defaultToolPanel: ''
      },
      statusBar: {
        statusPanels: [
          { statusPanel: 'agTotalAndFilteredRowCountComponent', align: 'left' },
          { statusPanel: 'agTotalRowCountComponent', align: 'left' },
          { statusPanel: 'agFilteredRowCountComponent', align: 'center' },
          { statusPanel: 'agSelectedRowCountComponent', align: 'center' },
          { statusPanel: 'agAggregationComponent', align: 'right' }
        ]
      },
      suppressRowClickSelection: false
    };
  }

  function initializeGrid() {
    var gridElement = getElement(selectors.grid);
    if (!gridElement || typeof agGrid === 'undefined' || typeof agGrid.createGrid !== 'function') {
      return;
    }

    state.gridApi = agGrid.createGrid(gridElement, createGridOptions());
  }

  function getGridFieldLabel(fieldKey) {
    var defs = typeof DashboardData !== 'undefined' ? DashboardData.columnDefs : [];
    var i;
    for (i = 0; i < defs.length; i += 1) {
      if (defs[i].field === fieldKey) {
        return defs[i].headerName || fieldKey;
      }
    }
    return fieldKey;
  }

  function syncRowGroupChips() {
    var chipHost = getElement('#rowGroupChips');
    var hint = getElement('#rowGroupHint');
    if (!chipHost || !state.gridApi || typeof state.gridApi.getRowGroupColumns !== 'function') {
      return;
    }
    var order = state.gridApi.getRowGroupColumns();
    chipHost.innerHTML = '';
    var i;
    for (i = 0; i < order.length; i += 1) {
      var chip = document.createElement('span');
      chip.className = 'row-group-chip';
      chip.setAttribute('draggable', 'true');
      chip.setAttribute('data-chip-idx', String(i));
      chip.setAttribute('data-chip-field', order[i]);
      var grip = document.createElement('span');
      grip.className = 'row-group-chip__grip';
      grip.textContent = '⋮⋮';
      var lab = document.createElement('span');
      lab.textContent = getGridFieldLabel(order[i]);
      var rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'row-group-chip__remove';
      rm.setAttribute('data-remove-idx', String(i));
      rm.setAttribute('aria-label', 'Remove from row groups');
      rm.innerHTML = '&times;';
      chip.appendChild(grip);
      chip.appendChild(lab);
      chip.appendChild(rm);
      chipHost.appendChild(chip);
    }
    if (hint) {
      hint.style.display = order.length ? 'none' : '';
    }
  }

  function bindRowGroupDnD() {
    if (rowGroupDnDBound) {
      return;
    }
    var grid = getElement(selectors.grid);
    var dropZone = getElement('#rowGroupDropZone');
    var chipHost = getElement('#rowGroupChips');
    if (!grid || !dropZone || !chipHost) {
      return;
    }
    rowGroupDnDBound = true;

    grid.addEventListener('dragstart', function (e) {
      var h = e.target.closest && e.target.closest('.ag-header-drag-handle');
      if (!h) {
        return;
      }
      var f = h.getAttribute('data-dnd-field');
      if (!f) {
        return;
      }
      e.dataTransfer.setData('application/x-ag-field', f);
      e.dataTransfer.setData('text/plain', f);
      e.dataTransfer.effectAllowed = 'copyMove';
    });

    chipHost.addEventListener('dragstart', function (e) {
      var chip = e.target.closest && e.target.closest('.row-group-chip');
      if (!chip) {
        return;
      }
      if (e.target.closest && e.target.closest('.row-group-chip__remove')) {
        e.preventDefault();
        return;
      }
      e.dataTransfer.setData('application/x-chip-from', chip.getAttribute('data-chip-idx') || '');
      e.dataTransfer.effectAllowed = 'move';
    });

    chipHost.addEventListener('dragover', function (e) {
      var ch = e.target.closest && e.target.closest('.row-group-chip');
      var all = chipHost.querySelectorAll('.row-group-chip');
      var j;
      for (j = 0; j < all.length; j += 1) {
        all[j].classList.remove('row-group-chip--drop-before');
      }
      if (ch) {
        ch.classList.add('row-group-chip--drop-before');
      }
    });

    chipHost.addEventListener('dragleave', function (e) {
      if (!chipHost.contains(e.relatedTarget)) {
        var all = chipHost.querySelectorAll('.row-group-chip');
        var j;
        for (j = 0; j < all.length; j += 1) {
          all[j].classList.remove('row-group-chip--drop-before');
        }
      }
    });

    chipHost.addEventListener('click', function (e) {
      var btn = e.target.closest && e.target.closest('[data-remove-idx]');
      if (!btn || !state.gridApi || typeof state.gridApi.getRowGroupColumns !== 'function') {
        return;
      }
      e.preventDefault();
      var idx = parseInt(btn.getAttribute('data-remove-idx'), 10);
      var order = state.gridApi.getRowGroupColumns().slice();
      if (idx >= 0 && idx < order.length) {
        order.splice(idx, 1);
        state.gridApi.setRowGroupColumns(order);
        syncRowGroupChips();
      }
    });

    dropZone.addEventListener(
      'dragover',
      function (e) {
        if (dropZone.contains(e.target)) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
          dropZone.classList.add('row-group-drop-zone--active');
        }
      },
      true
    );

    dropZone.addEventListener('dragleave', function (e) {
      if (!dropZone.contains(e.relatedTarget)) {
        dropZone.classList.remove('row-group-drop-zone--active');
      }
    });

    function applyRowGroupDrop(e) {
      e.preventDefault();
      dropZone.classList.remove('row-group-drop-zone--active');
      var allC = chipHost.querySelectorAll('.row-group-chip');
      var j;
      for (j = 0; j < allC.length; j += 1) {
        allC[j].classList.remove('row-group-chip--drop-before');
      }

      if (!state.gridApi || typeof state.gridApi.getRowGroupColumns !== 'function') {
        return;
      }

      var field = e.dataTransfer.getData('application/x-ag-field');
      if (!field) {
        field = e.dataTransfer.getData('text/plain');
      }
      var chipFrom = e.dataTransfer.getData('application/x-chip-from');
      var order = state.gridApi.getRowGroupColumns().slice();
      var targetChip = e.target.closest && e.target.closest('.row-group-chip');
      var insertIdx = targetChip ? parseInt(targetChip.getAttribute('data-chip-idx'), 10) : order.length;

      if (field) {
        var ex = order.indexOf(field);
        if (ex >= 0) {
          order.splice(ex, 1);
          var adj = ex < insertIdx ? insertIdx - 1 : insertIdx;
          order.splice(adj, 0, field);
        } else {
          if (insertIdx > order.length) {
            insertIdx = order.length;
          }
          order.splice(insertIdx, 0, field);
        }
        state.gridApi.setRowGroupColumns(order);
        syncRowGroupChips();
        return;
      }

      if (chipFrom !== '') {
        var from = parseInt(chipFrom, 10);
        if (isNaN(from) || from < 0 || from >= order.length) {
          syncRowGroupChips();
          return;
        }
        var moved = order.splice(from, 1)[0];
        var ins = insertIdx;
        if (from < insertIdx) {
          ins -= 1;
        }
        if (ins < 0) {
          ins = 0;
        }
        if (ins > order.length) {
          ins = order.length;
        }
        order.splice(ins, 0, moved);
        state.gridApi.setRowGroupColumns(order);
        syncRowGroupChips();
      }
    }

    dropZone.addEventListener('drop', applyRowGroupDrop, true);

    var clearRg = getElement('#clearRowGroups');
    if (clearRg) {
      clearRg.addEventListener('click', function () {
        if (state.gridApi && typeof state.gridApi.setRowGroupColumns === 'function') {
          state.gridApi.setRowGroupColumns([]);
          syncRowGroupChips();
        }
      });
    }
  }

  function updateSearchSummary() {
    var el = getElement(selectors.searchHitSummary);
    if (!el || !state.gridApi) {
      return;
    }

    var nFields = getColumnCatalog().length;
    if (!state.gridResultsRevealed) {
      el.textContent =
        'Focus the search box to browse ' +
        nFields +
        ' indexed fields. Your query runs when you click Search — the results grid stays hidden until then.';
      return;
    }

    var corpus = 0;
    var hits = 0;
    if (typeof state.gridApi.getCorpusSize === 'function') {
      corpus = state.gridApi.getCorpusSize();
    }
    if (typeof state.gridApi.getElasticsearchHitCount === 'function') {
      hits = state.gridApi.getElasticsearchHitCount();
    }

    var esInput = getElement(selectors.esQuery);
    var q = esInput ? String(esInput.value).trim() : '';
    var launched = state.lastLaunchedEsQuery;

    if (!launched && !q) {
      el.textContent =
        'Showing full corpus (' +
        corpus +
        ' rows). Run a query from the box above, or use quick filter and column filters on the current set.';
    } else if (!launched && q) {
      el.textContent =
        'Draft query in the search box — click Search to apply. The grid below will refresh to match.';
    } else if (launched && q !== launched) {
      el.textContent =
        'Draft query (not applied). The grid reflects the last run (' +
        hits +
        ' of ' +
        corpus +
        ' rows). Search again to apply edits.';
    } else {
      el.textContent =
        'Active query matched ' + hits + ' of ' + corpus + ' rows. Edit the search box and run again to reload.';
    }

    updateResultsSubline();
  }

  function launchElasticsearchSearch() {
    if (!state.gridApi || typeof state.gridApi.applyElasticsearchQuery !== 'function') {
      return;
    }

    hideFieldSuggestions();

    var input = getElement(selectors.esQuery);
    var q = input ? input.value : '';
    revealGridResults();
    state.gridApi.applyElasticsearchQuery(q);
    state.lastLaunchedEsQuery = String(q).trim();
    updateSearchSummary();
  }

  function clearElasticsearchQuery() {
    var input = getElement(selectors.esQuery);
    if (input) {
      input.value = '';
    }

    if (state.gridApi && typeof state.gridApi.applyElasticsearchQuery === 'function') {
      state.gridApi.applyElasticsearchQuery('');
    }
    state.lastLaunchedEsQuery = '';
    updateSearchSummary();
  }

  function bindQuickSearch() {
    var quickSearch = getElement(selectors.quickSearch);
    if (!quickSearch) {
      return;
    }

    quickSearch.addEventListener('input', function () {
      if (!state.gridApi) {
        return;
      }

      if (typeof state.gridApi.setQuickFilter === 'function') {
        state.gridApi.setQuickFilter(this.value);
      } else if (typeof state.gridApi.setGridOption === 'function') {
        state.gridApi.setGridOption('quickFilterText', this.value);
      }
      updateSearchSummary();
    });
  }

  function bindSearchPanel() {
    var launchBtn = getElement(selectors.launchSearch);
    var clearBtn = getElement(selectors.clearEsQuery);
    var esInput = getElement(selectors.esQuery);
    var wrap = esInput ? esInput.closest('.search-panel-input-wrap') : null;

    if (launchBtn) {
      launchBtn.addEventListener('click', launchElasticsearchSearch);
    }
    if (clearBtn) {
      clearBtn.addEventListener('click', clearElasticsearchQuery);
    }

    if (esInput) {
      esInput.addEventListener('input', function () {
        window.clearTimeout(state.suggestBlurTimer);
        refreshFieldSuggestions();
      });

      esInput.addEventListener('focus', function () {
        refreshFieldSuggestions();
      });

      esInput.addEventListener('blur', function () {
        state.suggestBlurTimer = window.setTimeout(function () {
          hideFieldSuggestions();
        }, 180);
      });

      esInput.addEventListener('keydown', function (ev) {
        var panelOpen = suggestionPanelIsOpen();
        var itemsLen = state.suggestItems.length;

        if (ev.key === 'ArrowDown' && panelOpen && itemsLen) {
          ev.preventDefault();
          if (state.suggestActiveIndex < 0) {
            state.suggestActiveIndex = 0;
          } else {
            state.suggestActiveIndex = Math.min(state.suggestActiveIndex + 1, itemsLen - 1);
          }
          updateSuggestionSelection();
        } else if (ev.key === 'ArrowUp' && panelOpen && itemsLen) {
          ev.preventDefault();
          if (state.suggestActiveIndex < 0) {
            state.suggestActiveIndex = itemsLen - 1;
          } else {
            state.suggestActiveIndex = Math.max(state.suggestActiveIndex - 1, 0);
          }
          updateSuggestionSelection();
        } else if (ev.key === 'Enter') {
          if (panelOpen && applyActiveSuggestion()) {
            ev.preventDefault();
            return;
          }
          ev.preventDefault();
          launchElasticsearchSearch();
        } else if (ev.key === 'Escape') {
          if (panelOpen) {
            ev.preventDefault();
            hideFieldSuggestions();
          }
        }
      });
    }

    document.addEventListener('mousedown', function (ev) {
      if (!wrap || !esInput) {
        return;
      }
      var t = ev.target;
      if (wrap.contains(t)) {
        return;
      }
      hideFieldSuggestions();
    });
  }

  function bindPanelButtons() {
    var columnsButton = getElement(selectors.toggleColumnsPanel);

    if (columnsButton) {
      columnsButton.addEventListener('click', function () {
        if (state.gridApi && typeof state.gridApi.togglePanel === 'function') {
          state.gridApi.togglePanel('columns');
        }
      });
    }
  }

  function autoSizeAllColumns() {
    if (!state.gridApi || typeof state.gridApi.getColumns !== 'function' || typeof state.gridApi.autoSizeColumns !== 'function') {
      return;
    }

    var columns = state.gridApi.getColumns() || [];
    var columnIds = [];
    for (var i = 0; i < columns.length; i += 1) {
      columnIds.push(columns[i].getColId());
    }

    if (columnIds.length > 0) {
      state.gridApi.autoSizeColumns(columnIds, false);
    }
  }

  function clearGridFiltersAndSearch() {
    var quickSearch = getElement(selectors.quickSearch);
    if (quickSearch) {
      quickSearch.value = '';
    }

    if (!state.gridApi) {
      return;
    }

    if (typeof state.gridApi.setFilterModel === 'function') {
      state.gridApi.setFilterModel(null);
    }

    if (typeof state.gridApi.setQuickFilter === 'function') {
      state.gridApi.setQuickFilter('');
    } else if (typeof state.gridApi.setGridOption === 'function') {
      state.gridApi.setGridOption('quickFilterText', '');
    }
  }

  function resetGridState() {
    if (!state.gridApi) {
      return;
    }

    var esInput = getElement(selectors.esQuery);
    if (esInput) {
      esInput.value = '';
    }
    state.lastLaunchedEsQuery = '';
    if (typeof state.gridApi.applyElasticsearchQuery === 'function') {
      state.gridApi.applyElasticsearchQuery('');
    }

    if (typeof state.gridApi.resetColumnState === 'function') {
      state.gridApi.resetColumnState();
    }
    if (typeof state.gridApi.setPivotMode === 'function') {
      state.gridApi.setPivotMode(false);
    }
    if (typeof state.gridApi.setRowGroupColumns === 'function') {
      state.gridApi.setRowGroupColumns([]);
    }
    if (typeof state.gridApi.setValueColumns === 'function') {
      state.gridApi.setValueColumns([]);
    }

    clearGridFiltersAndSearch();
    autoSizeAllColumns();
    collapseResultsShell();
    syncRowGroupChips();
    updateSearchSummary();
  }

  function exportCsv() {
    if (!state.gridApi || typeof state.gridApi.exportDataAsCsv !== 'function') {
      return;
    }

    state.gridApi.exportDataAsCsv({
      fileName: 'search-results.csv',
      allColumns: false
    });
  }

  function exportExcelCompatible() {
    if (!state.gridApi) {
      return;
    }

    var rows = getSelectedRowsForExport();

    if (!rows.length) {
      window.alert('Select one or more rows to export to Excel.');
      return;
    }

    var cols = [];
    if (typeof state.gridApi.getAllDisplayedColumns === 'function') {
      cols = state.gridApi.getAllDisplayedColumns() || [];
    } else if (typeof state.gridApi.getColumns === 'function') {
      var allCols = state.gridApi.getColumns() || [];
      for (var idx = 0; idx < allCols.length; idx += 1) {
        var candidate = allCols[idx];
        if (!candidate || (typeof candidate.isVisible === 'function' && !candidate.isVisible())) {
          continue;
        }
        cols.push(candidate);
      }
    }

    var headers = [];
    var fields = [];
    for (var i = 0; i < cols.length; i += 1) {
      var colDef = typeof cols[i].getColDef === 'function' ? cols[i].getColDef() : {};
      var field = colDef.field;
      if (!field) {
        continue;
      }
      headers.push(colDef.headerName || field);
      fields.push(field);
    }

    if (!fields.length) {
      window.alert('No visible data columns available for export.');
      return;
    }

    var lines = [];
    lines.push(headers.join('\t'));
    for (var r = 0; r < rows.length; r += 1) {
      var rowValues = [];
      for (var c = 0; c < fields.length; c += 1) {
        var value = rows[r][fields[c]];
        if (value === null || typeof value === 'undefined') {
          value = '';
        }
        rowValues.push(String(value).replace(/\t/g, ' ').replace(/\n/g, ' '));
      }
      lines.push(rowValues.join('\t'));
    }

    var blob = new Blob([lines.join('\n')], { type: 'application/vnd.ms-excel;charset=utf-8;' });
    var url = window.URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = 'search-results.xls';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  }

  function getSelectedRowsForExport() {
    var rows = [];
    var rowIdMap = {};
    var rowIndexMap = {};

    function addRow(data) {
      if (!data) {
        return;
      }
      var key = String(data.id);
      if (!rowIdMap[key]) {
        rowIdMap[key] = true;
        rows.push(data);
      }
    }

    if (typeof state.gridApi.getSelectedRows === 'function') {
      var selectedRows = state.gridApi.getSelectedRows() || [];
      for (var i = 0; i < selectedRows.length; i += 1) {
        addRow(selectedRows[i]);
      }
    }

    if (!rows.length && typeof state.gridApi.getSelectedNodes === 'function') {
      var selectedNodes = state.gridApi.getSelectedNodes() || [];
      for (var n = 0; n < selectedNodes.length; n += 1) {
        if (selectedNodes[n] && selectedNodes[n].data) {
          addRow(selectedNodes[n].data);
        }
      }
    }

    if (!rows.length && typeof state.gridApi.forEachNode === 'function') {
      state.gridApi.forEachNode(function (node) {
        if (node && node.data) {
          if ((typeof node.isSelected === 'function' && node.isSelected()) || node.selected === true) {
            addRow(node.data);
          }
        }
      });
    }

    if (!rows.length) {
      var gridElement = getElement(selectors.grid);
      if (gridElement) {
        var checkedRows = gridElement.querySelectorAll('.ag-row.ag-row-selected, .ag-row .ag-selection-checkbox .ag-checkbox-input-wrapper.ag-checked');
        for (var c = 0; c < checkedRows.length; c += 1) {
          var rowElement = checkedRows[c].classList && checkedRows[c].classList.contains('ag-row')
            ? checkedRows[c]
            : checkedRows[c].closest('.ag-row');
          if (!rowElement) {
            continue;
          }
          var rowIndex = Number(rowElement.getAttribute('row-index'));
          if (Number.isNaN(rowIndex) || rowIndexMap[rowIndex]) {
            continue;
          }
          rowIndexMap[rowIndex] = true;

          if (typeof state.gridApi.getDisplayedRowAtIndex === 'function') {
            var rowNode = state.gridApi.getDisplayedRowAtIndex(rowIndex);
            if (rowNode && rowNode.data) {
              addRow(rowNode.data);
            }
          }
        }
      }
    }

    return rows;
  }

  function bindAnalystButtons() {
    var autoSizeButton = getElement(selectors.autoSizeColumns);
    var resetButton = getElement(selectors.resetGridState);
    var clearFiltersButton = getElement(selectors.clearGridFilters);
    var exportCsvButton = getElement(selectors.exportCsv);
    var exportExcelButton = getElement(selectors.exportExcel);
    var pageSizeSelect = getElement(selectors.pageSizeSelect);

    if (autoSizeButton) {
      autoSizeButton.addEventListener('click', autoSizeAllColumns);
    }
    if (resetButton) {
      resetButton.addEventListener('click', resetGridState);
    }
    if (clearFiltersButton) {
      clearFiltersButton.addEventListener('click', clearGridFiltersAndSearch);
    }
    if (exportCsvButton) {
      exportCsvButton.addEventListener('click', exportCsv);
    }
    if (exportExcelButton) {
      exportExcelButton.addEventListener('click', exportExcelCompatible);
    }
    if (pageSizeSelect) {
      pageSizeSelect.addEventListener('change', function () {
        if (!state.gridApi) {
          return;
        }
        var size = Number(this.value);
        if (typeof state.gridApi.paginationSetPageSize === 'function') {
          state.gridApi.paginationSetPageSize(size);
        } else if (typeof state.gridApi.setGridOption === 'function') {
          state.gridApi.setGridOption('paginationPageSize', size);
        }
      });
    }
  }

  function init() {
    state.gridResultsRevealed = false;
    initializeGrid();
    bindRowGroupDnD();
    bindQuickSearch();
    bindSearchPanel();
    bindPanelButtons();
    bindAnalystButtons();
    autoSizeAllColumns();
    syncRowGroupChips();
    collapseResultsShell();
    updateSearchSummary();
  }

  return {
    init: init
  };
})();
