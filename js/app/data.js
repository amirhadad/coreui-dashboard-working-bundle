/**
 * Global transaction analytics sample (~4k rows generated in-browser).
 * Production mapping: multi-billion docs in Elasticsearch; this bundle is an offline slice.
 */
(function () {
  var SAMPLE_ROW_COUNT = 4000;

  var BANKS = [
    'JPMorgan Chase', 'HSBC Holdings', 'BNP Paribas', 'MUFG', 'Citi', 'Barclays',
    'Deutsche Bank', 'Banco Santander', 'Bank of America', 'Crédit Agricole',
    'UBS', 'ICBC', 'China Construction Bank', 'Wells Fargo', 'ING Group',
    'Mizuho Financial', 'SMBC', 'Standard Chartered', 'Société Générale', 'Royal Bank of Canada',
    'ANZ Banking', 'Commonwealth Bank', 'Itaú Unibanco', 'DBS', 'Nordea',
    'KB Financial', 'Raiffeisen Bank', 'UniCredit', 'KBC Group', 'HDFC Bank'
  ];

  var COUNTRIES = [
    'United States', 'United Kingdom', 'Germany', 'France', 'Japan', 'Australia',
    'Singapore', 'Canada', 'Switzerland', 'Netherlands', 'Brazil', 'India',
    'South Korea', 'Spain', 'Italy', 'Sweden', 'Mexico', 'UAE', 'New Zealand', 'Hong Kong SAR'
  ];

  var GIVEN = ['James', 'Maria', 'Wei', 'Amir', 'Sofia', 'Olivia', 'Yuki', 'Diego', 'Fatima', 'Emma', 'Lucas', 'Priya', 'Chen', 'Anna', 'Mohammed', 'Elena', 'Hannah', 'Raj', 'Giuseppe', 'Nina'];
  var FAMILY = ['Patel', 'Kowalski', 'Müller', 'Silva', 'Tanaka', 'Nakamura', 'Andersson', 'Rossi', 'Kim', 'García', 'Okafor', 'Larsson', 'Novak', 'Khan', 'Sato', 'Bianchi', 'Katz', 'Varga', 'Kumar', 'Lopez'];

  var CURRENCIES = ['USD', 'EUR', 'GBP', 'JPY', 'AUD', 'CAD', 'CHF', 'SGD', 'HKD', 'NZD', 'SEK', 'NOK'];

  var NETWORKS = ['SWIFT', 'FEDWIRE', 'TARGET2', 'CHAPS', 'MEPS', 'BOJ-NET', 'CHIPS', 'SEPA CT', 'FPS', 'NPP', 'IMPS', 'CIPS'];

  var STATUSES = ['SETTLED', 'SETTLED', 'SETTLED', 'PENDING', 'RETURNED', 'HELD_COMPLIANCE'];

  /** Rough country centroids [lat, lng] for mock origin geo + map scatter */
  var COUNTRY_CENTROID = {
    'United States': [39.8283, -98.5795],
    'United Kingdom': [54.0, -2.5],
    Germany: [51.1657, 10.4515],
    France: [46.2276, 2.2137],
    Japan: [36.2048, 138.2529],
    Australia: [-24.8721, 133.7751],
    Singapore: [1.3521, 103.8198],
    Canada: [56.1304, -106.3468],
    Switzerland: [46.8182, 8.2275],
    Netherlands: [52.1326, 5.2913],
    Brazil: [-14.235, -51.9253],
    India: [20.5937, 78.9629],
    'South Korea': [35.9078, 127.7669],
    Spain: [40.4637, -3.7492],
    Italy: [41.8719, 12.5674],
    Sweden: [60.1282, 18.6435],
    Mexico: [23.6345, -102.5528],
    UAE: [23.4241, 53.8478],
    'New Zealand': [-40.9006, 174.886],
    'Hong Kong SAR': [22.3193, 114.1694]
  };

  function detPick(arr, seed) {
    var x = ((seed + 1) * 1103515245 + 12345) >>> 0;
    return arr[x % arr.length];
  }

  function detNum(seed, min, max) {
    var x = ((seed + 1) * 1664525 + 1013904223) >>> 0;
    return min + (x % (max - min + 1));
  }

  function maskSuffix(seed) {
    return String(1000 + detNum(seed, 0, 8999)).slice(-4);
  }

  function countryLatLng(country, seed) {
    var c = COUNTRY_CENTROID[country] || [20, 0];
    var jLat = detNum(seed * 11 + 3, -350, 350) / 1000;
    var jLng = detNum(seed * 13 + 5, -350, 350) / 1000;
    return [c[0] + jLat, c[1] + jLng];
  }

  function buildOccurredAt(i) {
    var y = 2026;
    var mo = detNum(i * 3, 1, 12);
    var d = detNum(i * 7, 1, 28);
    var h = detNum(i * 11, 0, 23);
    var mi = detNum(i * 13, 0, 59);
    var s = detNum(i * 17, 0, 59);
    function z(n) { return (n < 10 ? '0' : '') + n; }
    return y + '-' + z(mo) + '-' + z(d) + 'T' + z(h) + ':' + z(mi) + ':' + z(s) + 'Z';
  }

  function buildRow(i) {
    var id = i;
    var fromC = detPick(COUNTRIES, i);
    var toC = detPick(COUNTRIES, i + 999);
    if (fromC === toC) toC = detPick(COUNTRIES, i + 5003);
    var frBank = detPick(BANKS, i * 2);
    var toBank = detPick(BANKS, i * 3 + 1);
    if (frBank === toBank) toBank = detPick(BANKS, i * 5);

    var amtInt = detNum(i * 19, 500, 250000000);
    var amount = Math.round((amtInt / 100) * 100) / 100;
    var fee = Math.round((detNum(i * 23, 50, 5000) / 100) * 100) / 100;
    var ccy = detPick(CURRENCIES, i);

    var fromLL = countryLatLng(fromC, i);
    var toLL = countryLatLng(toC, i + 333);

    return {
      id: id,
      txnId: 'TXN-' + buildOccurredAt(i).slice(0, 10).replace(/-/g, '') + '-' + ('0000000' + id).slice(-7),
      occurredAt: buildOccurredAt(i),
      fromParty: detPick(GIVEN, i) + ' ' + detPick(FAMILY, i + 4),
      toParty: detPick(GIVEN, i + 33) + ' ' + detPick(FAMILY, i + 8),
      fromAccountMasked: '····' + maskSuffix(i) + ' (' + ccy + ')',
      toAccountMasked: '····' + maskSuffix(i + 1000) + ' (' + ccy + ')',
      fromBank: frBank,
      toBank: toBank,
      fromCountry: fromC,
      toCountry: toC,
      fromLat: Math.round(fromLL[0] * 10000) / 10000,
      fromLng: Math.round(fromLL[1] * 10000) / 10000,
      toLat: Math.round(toLL[0] * 10000) / 10000,
      toLng: Math.round(toLL[1] * 10000) / 10000,
      amount: amount,
      currency: ccy,
      network: detPick(NETWORKS, i * 29),
      settlementStatus: detPick(STATUSES, i * 31),
      fee: fee,
      direction: detNum(i, 0, 1) === 1 ? 'CREDIT' : 'DEBIT'
    };
  }

  var rowData = [];
  for (var i = 1; i <= SAMPLE_ROW_COUNT; i += 1) {
    rowData.push(buildRow(i));
  }

  window.DashboardData = {
    /** ETL / index refresh metadata — illustrative for Elasticsearch at billion-row scale */
    loadStats: {
      lastLoadDisplay: '20 Mar 2026, 06:15 AEDT',
      lastLoadIso: '2026-03-20T06:15:00+11:00',
      newRecordsThisLoad: 4238917,
      updatedRecordsThisLoad: 812640,
      totalRecordsInWarehouse: 2847391284,
      /** System details: S3 → Spark → Elasticsearch */
      s3SampleLocation: 's3://insight-prod-lake/samples/bank-txns/curated/dt=2026-03-19/',
      sparkPipelineDescription: 'Apache Spark 3.5 (EMR Serverless) — job bank-txns-daily: ingest partitions, normalize, dedupe UETR, enrich party & BIC, compliance flags → bulk JSON for ES',
      elasticsearchSummary: 'Elasticsearch 8.13 · cluster es-analytics-prod · index pattern bank-txns-prod-* · bulk index API',
      /** Legacy labels (optional elsewhere) */
      sourceDescription: 'Sample pipeline: S3 curated zone → Spark batch → Elasticsearch',
      destinationSystem: 'Elasticsearch (see System details)',
      indexPatternDisplay: 'bank-txns-prod-*',
      loadDurationDisplay: '42m 18s',
      pipelineStatus: 'Success',
      nextScheduledLoadDisplay: '20 Mar 2026, 14:00 AEDT',
      rowsRejectedOrQuarantined: 14209,
      watermarkField: '@timestamp',
      watermarkDisplay: '19 Mar 2026, 23:58:04 UTC'
    },
    columnDefs: [
      {
        headerName: 'ID',
        field: 'id',
        checkboxSelection: true,
        headerCheckboxSelection: true,
        pinned: 'left',
        width: 90,
        enableValue: true,
        filter: true,
        filterType: 'number',
        floatingFilter: true
      },
      { headerName: 'Txn ID', field: 'txnId', filter: true, sortable: true, resizable: true, minWidth: 200 },
      {
        headerName: 'Occurred',
        field: 'occurredAt',
        filter: true,
        filterType: 'date',
        sortable: true,
        resizable: true,
        minWidth: 170,
        floatingFilter: true
      },
      { headerName: 'From party', field: 'fromParty', filter: true, sortable: true, resizable: true },
      { headerName: 'To party', field: 'toParty', filter: true, sortable: true, resizable: true },
      { headerName: 'From bank', field: 'fromBank', filter: true, sortable: true, resizable: true },
      { headerName: 'To bank', field: 'toBank', filter: true, sortable: true, resizable: true },
      { headerName: 'From country', field: 'fromCountry', filter: true, sortable: true, resizable: true },
      { headerName: 'To country', field: 'toCountry', filter: true, sortable: true, resizable: true },
      {
        headerName: 'Orig lat',
        field: 'fromLat',
        filter: true,
        filterType: 'number',
        sortable: true,
        resizable: true,
        width: 100,
        floatingFilter: true,
        valueFormatter: function (p) {
          if (p.value == null) return '';
          return Number(p.value).toFixed(4);
        }
      },
      {
        headerName: 'Orig lng',
        field: 'fromLng',
        filter: true,
        filterType: 'number',
        sortable: true,
        resizable: true,
        width: 100,
        floatingFilter: true,
        valueFormatter: function (p) {
          if (p.value == null) return '';
          return Number(p.value).toFixed(4);
        }
      },
      {
        headerName: 'Amount',
        field: 'amount',
        filter: true,
        filterType: 'number',
        sortable: true,
        resizable: true,
        enableValue: true,
        floatingFilter: true,
        allowedAggFuncs: ['sum', 'avg', 'min', 'max', 'count'],
        aggFunc: 'sum',
        valueFormatter: function (params) {
          if (params.value == null) return '';
          return Number(params.value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        }
      },
      { headerName: 'CCY', field: 'currency', filter: true, sortable: true, resizable: true, width: 90 },
      { headerName: 'Network', field: 'network', filter: true, sortable: true, resizable: true },
      { headerName: 'Status', field: 'settlementStatus', filter: true, sortable: true, resizable: true },
      {
        headerName: 'Fee',
        field: 'fee',
        filter: true,
        filterType: 'number',
        sortable: true,
        resizable: true,
        enableValue: true,
        floatingFilter: true,
        allowedAggFuncs: ['sum', 'avg', 'min', 'max', 'count'],
        aggFunc: 'sum',
        valueFormatter: function (params) {
          if (params.value == null) return '';
          return Number(params.value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        }
      },
      { headerName: 'Dir', field: 'direction', filter: true, sortable: true, resizable: true, width: 100 },
      { headerName: 'From acct', field: 'fromAccountMasked', filter: true, sortable: true, resizable: true, minWidth: 140 },
      { headerName: 'To acct', field: 'toAccountMasked', filter: true, sortable: true, resizable: true, minWidth: 140 }
    ],
    rowData: rowData
  };
})();
