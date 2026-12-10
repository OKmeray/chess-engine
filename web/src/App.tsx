import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Navbar } from './components/Navbar/Navbar'
import { HomePage } from './pages/HomePage/HomePage'
import { ModelsPage } from './pages/ModelsPage/ModelsPage'
import './App.css'

export function App() {
  return (
    <BrowserRouter>
      <div className="appLayout">
        <Navbar />
        <main className="mainContent">
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/models" element={<ModelsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  )
}
