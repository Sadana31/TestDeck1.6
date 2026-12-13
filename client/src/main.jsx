import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { startTheme } from './theme.js';
import './index.css';
startTheme(); // paint the remembered colours straight away
createRoot(document.getElementById('root')).render(<App />);
