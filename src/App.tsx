import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { AnimatePresence } from "framer-motion";
import { HMSRoomProvider } from "@100mslive/react-sdk";
import { ThemeProvider } from "@/hooks/use-theme";
import { PageTransition } from "@/components/PageTransition";
import { usePresenceChannel } from "@/hooks/use-presence-channel";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import ChatPage from "./pages/ChatPage";
import SettingsPage from "./pages/SettingsPage";
import QRLoginPage from "./pages/QRLoginPage";
import ContactsPage from "./pages/ContactsPage";
import NewsPage from "./pages/NewsPage";
import SuggestionPortalPage from "./pages/SuggestionPortalPage";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

function AnimatedRoutes() {
  const location = useLocation();
  // Subscribe to presence channel for online/offline tracking
  usePresenceChannel();
  return (
    <AnimatePresence mode="wait">
      <Routes location={location} key={location.pathname}>
        <Route path="/" element={<PageTransition><ProtectedRoute><ChatPage /></ProtectedRoute></PageTransition>} />
        <Route path="/login" element={<PageTransition><QRLoginPage /></PageTransition>} />
        <Route path="/settings" element={<PageTransition><ProtectedRoute><SettingsPage /></ProtectedRoute></PageTransition>} />
        <Route path="/contacts" element={<PageTransition><ProtectedRoute><ContactsPage /></ProtectedRoute></PageTransition>} />
        <Route path="/news" element={<PageTransition><ProtectedRoute><NewsPage /></ProtectedRoute></PageTransition>} />
        <Route path="/suggestions" element={<PageTransition><ProtectedRoute><SuggestionPortalPage /></ProtectedRoute></PageTransition>} />
        <Route path="*" element={<PageTransition><NotFound /></PageTransition>} />
      </Routes>
    </AnimatePresence>
  );
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <HMSRoomProvider>
      <ThemeProvider>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <BrowserRouter>
            <AnimatedRoutes />
          </BrowserRouter>
        </TooltipProvider>
      </ThemeProvider>
    </HMSRoomProvider>
  </QueryClientProvider>
);

export default App;
