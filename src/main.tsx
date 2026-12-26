import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './ui/App';
import './ui/app.css';
import './ui/hud.css';
import './ui/buildbar.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
