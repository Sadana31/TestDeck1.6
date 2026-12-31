import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from './api.js';

const Ctx = createContext(null);
export const useStructure = () => useContext(Ctx);

// Applications, modules and sub modules, shared by every page.
export function StructureProvider({ children }) {
  const [data, setData] = useState({ projects: [], applications: [], modules: [] });
  const reload = useCallback(async () => setData(await api('/tree')), []);
  const [chosen, setChosen] = useState(() => { try { return Number(localStorage.getItem('testdeck.project')) || null; } catch { return null; } });
  const setProjectId = (id) => { setChosen(id); try { localStorage.setItem('testdeck.project', String(id || '')); } catch { /* ignore */ } };
  useEffect(() => { reload().catch(() => {}); }, [reload]);
  const value = useMemo(() => {
    const byId = Object.fromEntries(data.modules.map((m) => [m.id, m]));
    const appsOf = (projectId) => data.applications.filter((a) => a.project_id === projectId);
    const projectOf = (appId) => data.projects.find((p) => p.id === data.applications.find((a) => a.id === appId)?.project_id);
    const kids = (appId, parent) => data.modules.filter((m) => m.application_id === appId && m.parent_id === parent);
    const pathOf = (id) => { const p = []; for (let m = byId[id]; m; m = byId[m.parent_id]) p.unshift(m.name); return p; };
    const descendants = (id) => { const s = new Set([id]); for (let n = 0; n < s.size + 1; n++) data.modules.forEach((m) => s.has(m.parent_id) && s.add(m.id)); return s; };
    // One project: always that one. Several: the saved choice, or null until the person picks (the app then asks).
    const projectId = data.projects.length === 1 ? data.projects[0].id : data.projects.some((p) => p.id === chosen) ? chosen : null;
    const loaded = !!data.projects.length;
    return { ...data, projectId, setProjectId, loaded, reload, byId, appsOf, projectOf, kids, pathOf, descendants };
  }, [data, reload, chosen]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

// Text colours for the tree: application, module, sub module.
export const LEVEL_COLOR = { app: 'text-slate-900 font-semibold', mod: 'text-teal-700', sub: 'text-amber-700' };
