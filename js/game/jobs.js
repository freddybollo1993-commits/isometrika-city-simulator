/**
 * EMPLEO QUE FALTA
 * Sin empleo la felicidad baja del 50 % y dejan de llegar vecinos. Aquí se decide qué negocio lo arregla:
 * lo usan la guía, la barra del consejero y el botón «Sugerido».
 */

import { CONFIG } from './config.js';

// Negocios que llenan todos sus puestos aunque la ciudad sea pequeña, de menos a más empleo
// (la torre, la tecnológica o el mantenimiento contratan a tres personas hasta que hay demanda)
const EMPLOYERS = ['commercial_store', 'commercial_gastronomy', 'commercial_market', 'industrial_agro', 'commercial_super', 'industrial_mass'];

const jobsOf = (def) => (def.levels && def.levels[1] && def.levels[1].jobs) || def.jobs || 0;
const isEmployer = (def) => ['commercial', 'industrial', 'farm'].includes(def.category);

/** Puestos de los negocios de la ciudad. `building` son los que aún están en obras. */
export function privateJobs(grid) {
  const out = { open: 0, building: 0, site: null };
  for (const def of Object.values(CONFIG.BUILDINGS)) {
    if (!isEmployer(def)) continue;
    for (const { gx, gy } of grid.rootsOf(def.id)) {
      const b = grid.getTile(gx, gy).building;
      if (b.construction) {
        out.building += jobsOf(def);
        out.site = out.site || def;
      } else {
        out.open += ((def.levels && def.levels[b.level || 1]) || def).jobs || 0;
      }
    }
  }
  return out;
}

/**
 * Qué construir para dar trabajo a los vecinos que no tienen y a los que caben en las casas libres.
 * @returns {{missing:number, idle:number, pending:object, def:object|null, jobs:number}} def es null si ahora no se puede abrir ninguno
 */
export function jobsAdvice(sim) {
  const { grid } = sim;
  const pending = privateJobs(grid);
  const idle = sim.unemployed || 0;
  // casas libres: cuentan hasta la mitad de la población, para no pedir empleo para una ciudad que aún no existe
  const room = Math.min(Math.max(0, sim.housingCapacity - sim.population), Math.max(8, sim.population * 0.5));
  const missing = Math.max(0, Math.round(idle + room - pending.building));
  const open = EMPLOYERS.map((id) => CONFIG.BUILDINGS[id])
    .filter((def) => grid.checkPopulationThreshold(def.id).allowed && sim.canAffordBuilding(def).allowed);
  const def = open.find((d) => jobsOf(d) >= missing) || open[open.length - 1] || null;
  return { missing, idle, pending, def, jobs: def ? jobsOf(def) : 0 };
}
