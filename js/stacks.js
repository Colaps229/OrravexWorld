'use strict';
// Після завантаження всіх предметів збільшуємо лише ті, що вже складаються в стаки.
(function () {
  for (const d of Object.values(RW.D.items)) if (d.stack > 1) d.stack = Math.max(500, d.stack);
})();
