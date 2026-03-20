window.DashboardApp = (function () {
  function init() {
    if (window.DashboardSpa) {
      window.DashboardSpa.init();
    }

    if (window.DashboardUsersGrid) {
      window.DashboardUsersGrid.init();
    }
  }

  return {
    init: init
  };
})();

function showView(viewId) {
  if (window.DashboardSpa) {
    window.DashboardSpa.showView(viewId);
  }
}

document.addEventListener('DOMContentLoaded', function () {
  window.DashboardApp.init();
});
