import { createBrowserRouter, Navigate } from "react-router";
import { MainLayout } from "./components/layout/MainLayout";
import { ProtectedRoute } from "./components/auth/ProtectedRoute";
import { Dashboard } from "./pages/Dashboard";
import { AIMagicInput } from "./pages/AIMagicInput";
import { PromptHistory } from "./pages/PromptHistory";
import { Clients } from "./pages/Clients";
import { Products } from "./pages/Products";
import { Quotes } from "./pages/Quotes";
import { DeliveryNotes } from "./pages/DeliveryNotes";
import { Invoices } from "./pages/Invoices";
import { Settings } from "./pages/Settings";
import { Profile } from "./pages/Profile";
import { Login } from "./pages/Login";

export const router = createBrowserRouter([
  { path: "/login", Component: Login },
  {
    element: <ProtectedRoute />,
    children: [
      {
        path: "/",
        Component: MainLayout,
        children: [
          { index: true, Component: Dashboard },
          { path: "ai-magic", Component: AIMagicInput },
          { path: "ai-history", Component: PromptHistory },
          { path: "clients", Component: Clients },
          { path: "products", Component: Products },
          { path: "quotes", Component: Quotes },
          { path: "delivery-notes", Component: DeliveryNotes },
          { path: "invoices", Component: Invoices },
          { path: "profile", Component: Profile },
          { path: "settings", Component: Settings },
        ],
      },
    ],
  },
  { path: "*", element: <Navigate to="/" replace /> },
]);
