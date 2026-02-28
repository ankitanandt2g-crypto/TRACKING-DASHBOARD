import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import "leaflet/dist/leaflet.css";
import "antd/dist/reset.css";

createRoot(document.getElementById('root')).render(
    <App />
)
