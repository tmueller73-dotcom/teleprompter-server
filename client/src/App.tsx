import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { StudioProvider } from './context/StudioContext';
import { HubPage } from './pages/HubPage';
import { OperatorPage } from './pages/OperatorPage';
import { DisplayPage } from './pages/DisplayPage';
import { RemotePage } from './pages/RemotePage';

export const App: React.FC = () => {
  return (
    <StudioProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<HubPage />} />
          <Route path="/operator/:scriptId" element={<OperatorPage />} />
          <Route path="/display/:scriptId" element={<DisplayPage />} />
          <Route path="/remote/:scriptId" element={<RemotePage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </StudioProvider>
  );
};
