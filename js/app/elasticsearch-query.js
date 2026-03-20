/**
 * Simplified client-side query behaviour inspired by Elasticsearch query_string / multi_match.
 * Supports: field:value, "quoted phrases", tokens (AND across fields), * wildcards.
 */
(function (global) {
  function escapeRegExp(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function wildcardToRegexPattern(token) {
    var p = '';
    for (var i = 0; i < token.length; i += 1) {
      var ch = token[i];
      if (ch === '*') p += '.*';
      else if (ch === '?') p += '.';
      else p += escapeRegExp(ch);
    }
    return p;
  }

  /**
   * Tokenize query respecting double quotes.
   */
  function tokenizeQuery(raw) {
    var s = (raw || '').trim();
    if (!s) return [];
    var tokens = [];
    var cur = '';
    var inQuote = false;
    for (var i = 0; i < s.length; i += 1) {
      var c = s[i];
      if (c === '"') {
        inQuote = !inQuote;
        continue;
      }
      if (!inQuote && /\s/.test(c)) {
        if (cur) {
          tokens.push(cur);
          cur = '';
        }
        continue;
      }
      cur += c;
    }
    if (cur) tokens.push(cur);
    return tokens;
  }

  function parseFieldToken(tok) {
    var idx = tok.indexOf(':');
    if (idx <= 0 || idx === tok.length - 1) return null;
    var field = tok.slice(0, idx).trim().toLowerCase();
    var value = tok.slice(idx + 1).trim();
    if (!field || !value) return null;
    return { field: field, value: value };
  }

  function rowFieldValue(row, fieldKey) {
    var fk = fieldKey.toLowerCase();
    for (var k in row) {
      if (Object.prototype.hasOwnProperty.call(row, k) && k.toLowerCase() === fk) {
        return row[k];
      }
    }
    return undefined;
  }

  function cellMatchesValue(cellStr, pattern) {
    var p = pattern.toLowerCase();
    if (pattern.indexOf('*') >= 0 || pattern.indexOf('?') >= 0) {
      try {
        var re = new RegExp('^' + wildcardToRegexPattern(p) + '$', 'i');
        return re.test(cellStr);
      } catch (e) {
        return cellStr.toLowerCase().indexOf(p.replace(/\*/g, '')) !== -1;
      }
    }
    return cellStr.toLowerCase().indexOf(p) !== -1;
  }

  function fullTextTokenMatchesRow(token, row, fieldNames) {
    var t = token.toLowerCase();
    for (var i = 0; i < fieldNames.length; i += 1) {
      var f = fieldNames[i];
      var v = row[f];
      if (v == null) continue;
      var cellStr = String(v);
      if (token.indexOf('*') >= 0 || token.indexOf('?') >= 0) {
        try {
          var re = new RegExp(wildcardToRegexPattern(t), 'i');
          if (re.test(cellStr)) return true;
        } catch (e2) {
          if (cellStr.toLowerCase().indexOf(t.replace(/\*/g, '')) !== -1) return true;
        }
      } else if (cellStr.toLowerCase().indexOf(t) !== -1) {
        return true;
      }
    }
    return false;
  }

  /**
   * @param {Array<object>} rows
   * @param {Array<string>} fieldNames - column field keys
   * @param {string} queryString
   * @returns {Array<object>}
   */
  function filterRowsByElasticsearchQuery(rows, fieldNames, queryString) {
    var q = (queryString || '').trim();
    if (!q) return rows.slice();

    var tokens = tokenizeQuery(q);
    var fieldFilters = [];
    var fullTextTokens = [];

    for (var t = 0; t < tokens.length; t += 1) {
      var parsed = parseFieldToken(tokens[t]);
      if (parsed) {
        fieldFilters.push(parsed);
      } else {
        fullTextTokens.push(tokens[t]);
      }
    }

    return rows.filter(function (row) {
      for (var f = 0; f < fieldFilters.length; f += 1) {
        var ff = fieldFilters[f];
        var val = rowFieldValue(row, ff.field);
        if (val == null) return false;
        if (!cellMatchesValue(String(val), ff.value)) return false;
      }
      for (var u = 0; u < fullTextTokens.length; u += 1) {
        if (!fullTextTokenMatchesRow(fullTextTokens[u], row, fieldNames)) return false;
      }
      return true;
    });
  }

  global.filterRowsByElasticsearchQuery = filterRowsByElasticsearchQuery;
})(window);
