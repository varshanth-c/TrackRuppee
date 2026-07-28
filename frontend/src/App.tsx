import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { MainLayout } from "@/components/MainLayout";
import { AuthGuard } from "@/components/AuthGuard";
 
// Page Imports
import Dashboard from "./pages/Dashboard";
import AddTransaction from "./pages/AddTransaction";
import Transactions from "./pages/Transactions";
import Budget from "./pages/Budget";
import Insights from "./pages/Insights";
import AIAssistant from "./pages/AIAssistant";
import Settings from "./pages/Settings";
import NotFound from "./pages/NotFound";

import Profile from "./pages/Profile";
import VerificationPage from './pages/VerificationPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import ForgetPasswordPage from './pages/ForgetPasswordPage';
const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <ThemeProvider>
    <LanguageProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <Routes>
            {/* --- Public route that does not require login --- */}
            <Route path="/verify-email/:token" element={<VerificationPage />} />
            <Route path="/forget-password" element={<ForgetPasswordPage/>}/>
            <Route path="/reset-password/:token" element={<ResetPasswordPage/>}/>
            {/* --- Protected routes that require login --- */}
            <Route path="/*" element={
              <AuthGuard>
                <MainLayout>
                  {/* FIX: Wrap the nested routes in a <Routes> component */}
                  <Routes>
                    <Route path="/" element={<Dashboard />} />
                    <Route path="/add-transaction" element={<AddTransaction />} />
                    <Route path="/transactions" element={<Transactions />} />
                    <Route path="/transactions/edit/:id" element={<Transactions />} />
                    <Route path="/budget" element={<Budget />} />
                    <Route path="/insights" element={<Insights />} />
                    <Route path="/ai-assistant" element={<AIAssistant />} />
                    <Route path="/settings" element={<Settings />} />
                    <Route path="/profile" element={<Profile />} />
                    <Route path="*" element={<NotFound />} />
                  </Routes>
                </MainLayout>
              </AuthGuard>
            } />
          </Routes>
        </BrowserRouter>
      </TooltipProvider>
    </LanguageProvider>
    </ThemeProvider>
  </QueryClientProvider>
);

export default App;