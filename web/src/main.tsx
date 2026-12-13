import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, HashRouter } from 'react-router';
import { App } from './app';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('BookMyEvent could not find its application root.');

const Router = import.meta.env.MODE === 'pages' ? HashRouter : BrowserRouter;

createRoot(root).render(
  <StrictMode>
    <Router>
      <App />
    </Router>
  </StrictMode>,
);
