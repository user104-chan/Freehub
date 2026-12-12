import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App.jsx'
import './index.css'

// Punto d'ingresso: router + applicazione
ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>,
)

// Service worker (PWA): solo in produzione, per non interferire con il
// ricaricamento a caldo di Vite durante lo sviluppo.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Se il servizio non si registra (per esempio su file://), il sito
      // continua a funzionare come sempre: è solo un potenziamento.
    })
  })
}
