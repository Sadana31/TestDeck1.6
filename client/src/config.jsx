import { createContext, useContext } from 'react';

// Company name, status colours, roles and test case code settings (from the Settings screens).
export const ConfigContext = createContext({ company_name: '', review: [], run: [], roles: [] });
export const useConfig = () => useContext(ConfigContext);
