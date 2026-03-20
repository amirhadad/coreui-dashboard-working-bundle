window.DashboardSpa = (function () {
  var selectors = {
    viewLinks: '[data-view]',
    views: '.spa-view',
    dropdownToggles: '.c-sidebar-nav-dropdown-toggle',
    sidebar: '#sidebar',
    headerToggler: '.c-header-toggler',
    sidebarFoldToggler: '#sidebarFoldToggle'
  };

  var state = {
    currentView: 'dashboard'
  };

  function getElement(selector) {
    return document.querySelector(selector);
  }

  function getElements(selector) {
    return document.querySelectorAll(selector);
  }

  function forEachNode(nodeList, callback) {
    for (var i = 0; i < nodeList.length; i += 1) {
      callback(nodeList[i], i);
    }
  }

  function hideAllViews() {
    var views = getElements(selectors.views);
    forEachNode(views, function (view) {
      view.classList.remove('active');
    });
  }

  function updateActiveNav(viewId) {
    var links = getElements(selectors.viewLinks);
    forEachNode(links, function (link) {
      link.classList.remove('c-active');
      if (link.getAttribute('data-view') === viewId && link.classList.contains('c-sidebar-nav-link')) {
        link.classList.add('c-active');
      }
    });
  }

  function showView(viewId) {
    hideAllViews();
    var targetView = document.getElementById(viewId);
    if (!targetView) {
      return;
    }

    targetView.classList.add('active');
    state.currentView = viewId;
    updateActiveNav(viewId);

    if (viewId === 'geo-map' && window.GeoMapbox) {
      window.GeoMapbox.ensureReady();
      window.GeoMapbox.hardRefreshMapLayout();
    }

    var dropdowns = getElements('.c-sidebar-nav-dropdown');
    forEachNode(dropdowns, function (dd) {
      dd.classList.remove('show');
      var tgl = dd.querySelector('.c-sidebar-nav-dropdown-toggle');
      if (tgl) {
        tgl.setAttribute('aria-expanded', 'false');
      }
    });
    var triggerLink = document.querySelector('[data-view="' + viewId + '"]');
    if (triggerLink) {
      var parentDd = triggerLink.closest && triggerLink.closest('.c-sidebar-nav-dropdown');
      if (parentDd) {
        parentDd.classList.add('show');
        var pTgl = parentDd.querySelector('.c-sidebar-nav-dropdown-toggle');
        if (pTgl) {
          pTgl.setAttribute('aria-expanded', 'true');
        }
      }
    }
  }

  function bindViewNavigation() {
    var links = getElements(selectors.viewLinks);
    forEachNode(links, function (link) {
      link.addEventListener('click', function (event) {
        event.preventDefault();
        showView(this.getAttribute('data-view'));
      });
    });
  }

  function bindSidebarDropdowns() {
    var toggles = getElements(selectors.dropdownToggles);
    forEachNode(toggles, function (toggle) {
      toggle.addEventListener('click', function (event) {
        event.preventDefault();
        this.parentNode.classList.toggle('show');
      });
    });
  }

  function bindMobileSidebarToggle() {
    var toggler = getElement(selectors.headerToggler);
    var sidebar = getElement(selectors.sidebar);

    if (!toggler || !sidebar) {
      return;
    }

    toggler.addEventListener('click', function () {
      sidebar.classList.toggle('c-sidebar-show');
    });
  }

  function bindGeoMockTabs() {
    if (!document.getElementById('geo-map')) {
      return;
    }
    var tabs = [
      { btn: document.getElementById('geo-tab-map'), pane: document.getElementById('geo-pane-map') },
      { btn: document.getElementById('geo-tab-heatmap'), pane: document.getElementById('geo-pane-heatmap') },
      { btn: document.getElementById('geo-tab-zones'), pane: document.getElementById('geo-pane-zones') }
    ];
    function activate(i) {
      var t;
      for (t = 0; t < tabs.length; t += 1) {
        if (!tabs[t].btn || !tabs[t].pane) {
          continue;
        }
        if (t === i) {
          tabs[t].btn.classList.add('active');
          tabs[t].btn.setAttribute('aria-selected', 'true');
          tabs[t].pane.classList.add('geo-tab-pane--visible');
          if (i === 0 && window.GeoMapbox) {
            window.GeoMapbox.hardRefreshMapLayout();
          }
        } else {
          tabs[t].btn.classList.remove('active');
          tabs[t].btn.setAttribute('aria-selected', 'false');
          tabs[t].pane.classList.remove('geo-tab-pane--visible');
        }
      }
    }
    var k;
    for (k = 0; k < tabs.length; k += 1) {
      if (!tabs[k].btn) {
        continue;
      }
      (function (idx) {
        tabs[idx].btn.addEventListener('click', function (ev) {
          ev.preventDefault();
          activate(idx);
        });
      })(k);
    }
  }

  function bindGeoCorridorHighlight() {
    var pane = document.getElementById('geo-pane-map');
    if (!pane) {
      return;
    }
    var svg = pane.querySelector('.geo-world-svg');
    var items = pane.querySelectorAll('.geo-corridor-item[data-geo-hubs]');
    if (!svg || !items.length) {
      return;
    }

    function clearHubs() {
      var hubs = pane.querySelectorAll('.geo-hub.is-highlight');
      var h;
      for (h = 0; h < hubs.length; h += 1) {
        hubs[h].classList.remove('is-highlight');
      }
    }

    function clearFlows() {
      svg.classList.remove('is-route-focus');
      var paths = svg.querySelectorAll('.geo-world-flows path.is-flow-active');
      var p;
      for (p = 0; p < paths.length; p += 1) {
        paths[p].classList.remove('is-flow-active');
      }
    }

    function applyHighlight(item) {
      clearHubs();
      clearFlows();
      var raw = item.getAttribute('data-geo-hubs');
      if (raw) {
        var keys = raw.split(',');
        var i;
        for (i = 0; i < keys.length; i += 1) {
          var hub = pane.querySelector('.geo-hub[data-hub="' + keys[i].trim() + '"]');
          if (hub) {
            hub.classList.add('is-highlight');
          }
        }
      }
      var flowId = item.getAttribute('data-geo-flow');
      if (flowId) {
        var flowPath = svg.querySelector('.geo-world-flows path[data-flow="' + flowId + '"]');
        if (flowPath) {
          svg.classList.add('is-route-focus');
          flowPath.classList.add('is-flow-active');
        }
      }
      if (window.GeoMapbox && window.GeoMapbox.isActive()) {
        window.GeoMapbox.setCorridorHighlight(raw || '');
      }
    }

    function resetAll() {
      clearHubs();
      clearFlows();
      if (window.GeoMapbox) {
        window.GeoMapbox.clearCorridorHighlight();
      }
    }

    var j;
    for (j = 0; j < items.length; j += 1) {
      (function (el) {
        el.addEventListener('mouseenter', function () {
          applyHighlight(el);
        });
        el.addEventListener('mouseleave', resetAll);
        el.addEventListener('focus', function () {
          applyHighlight(el);
        });
        el.addEventListener('blur', resetAll);
      })(items[j]);
    }
  }

  function bindSidebarFoldToggle() {
    var foldToggler = getElement(selectors.sidebarFoldToggler);
    if (!foldToggler) {
      return;
    }

    foldToggler.addEventListener('click', function () {
      document.body.classList.toggle('sidebar-folded');
    });
  }

  function init() {
    bindViewNavigation();
    bindSidebarDropdowns();
    bindMobileSidebarToggle();
    bindSidebarFoldToggle();
    bindGeoMockTabs();
    bindGeoCorridorHighlight();
    showView(state.currentView);
  }

  return {
    init: init,
    showView: showView
  };
})();
