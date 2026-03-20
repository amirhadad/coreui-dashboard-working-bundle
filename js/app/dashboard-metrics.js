(function () {
  function text(id, value) {
    var el = document.getElementById(id);
    if (el) el.textContent = value == null ? '—' : String(value);
  }

  function formatInt(n) {
    if (n == null || n === '') return '—';
    return Number(n).toLocaleString();
  }

  /** Readable scale for very large totals (analysts). */
  function formatLargeTotal(n) {
    if (n == null || n === '') return '—';
    var x = Number(n);
    if (Number.isNaN(x)) return '—';
    if (x >= 1e9) {
      var b = x / 1e9;
      var s = b >= 10 ? b.toFixed(1) : b.toFixed(2);
      s = s.replace(/\.?0+$/, '');
      return '≈ ' + s + ' billion';
    }
    if (x >= 1e6) {
      var m = x / 1e6;
      var sm = m >= 10 ? m.toFixed(1) : m.toFixed(2);
      sm = sm.replace(/\.?0+$/, '');
      return '≈ ' + sm + ' million';
    }
    return formatInt(x);
  }

  document.addEventListener('DOMContentLoaded', function () {
    var D = window.DashboardData;
    if (!D || !D.loadStats) return;

    var s = D.loadStats;
    var rows = D.rowData || [];

    text('statLastLoad', s.lastLoadDisplay);
    text('statWatermark', s.watermarkDisplay);
    text('statLastLoadIso', s.lastLoadIso || '');

    text('statNewRecords', formatInt(s.newRecordsThisLoad));
    text('statUpdatedRecords', formatInt(s.updatedRecordsThisLoad));

    var totalEl = document.getElementById('statTotalWarehouse');
    if (totalEl) {
      totalEl.textContent = formatLargeTotal(s.totalRecordsInWarehouse);
      totalEl.setAttribute('title', 'Exact count: ' + formatInt(s.totalRecordsInWarehouse));
    }

    text('statS3Location', s.s3SampleLocation || '');
    text('statSparkPipeline', s.sparkPipelineDescription || '');
    text('statElasticsearch', s.elasticsearchSummary || '');

    text('statDuration', s.loadDurationDisplay);

    var badge = document.getElementById('statPipelineBadge');
    if (badge) {
      var ok = (s.pipelineStatus || '').toLowerCase() === 'success';
      badge.textContent = ok ? 'Completed successfully' : (s.pipelineStatus || '—');
      badge.className = 'badge analyst-status-badge ' + (ok ? 'analyst-status-badge--ok' : 'analyst-status-badge--warn');
    }

    text('statNextLoad', s.nextScheduledLoadDisplay);

    text('statSampleRowCount', formatInt(rows.length));
  });
})();
