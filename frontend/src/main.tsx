import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import App from "./App.tsx";
import { AuthProvider } from "./auth/AuthProvider";
import "./index.css";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Retry when the server is down, but not when it answered "no" (401, 403, 404).
      retry: (count, error) => count < 2 && !(isAxiosError(error) && error.response && error.response.status < 500),
    },
  },
});

// Dark unless the person picked light with the button in the header.
document.documentElement.classList.toggle("dark", localStorage.getItem("theme") !== "light");

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </QueryClientProvider>
  </StrictMode>,
);
