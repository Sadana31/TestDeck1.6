import { useEffect, useState } from 'react';
import { api } from './api.js';

// Drop-down values for environment, operating system and device (Settings > Environments & devices).
export function useLookups() {
  const [v, setV] = useState({ environments: [], os: [], devices: [], types: [] });
  useEffect(() => { api('/lookups').then(setV).catch(() => {}); }, []);
  return v;
}
